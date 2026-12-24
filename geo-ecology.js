/* ==========================================================================
   WildSpot — Multi-Source Range Maps, Migration Paths & Contextual Rarity
   (Combines iNaturalist + GBIF / eBird / Museums + OBIS Marine — Zero Keys!)
   ========================================================================== */

window.WILDSPOT_ECO = (() => {
  "use strict";

  const TAXON_CACHE_KEY = "wildspot_eco_taxon_cache_v1";
  const GBIF_CACHE_KEY = "wildspot_eco_gbif_cache_v1";
  const OBIS_CACHE_KEY = "wildspot_eco_obis_cache_v1";
  const MIGRATION_CACHE_KEY = "wildspot_migration_cache_v2";
  const RARITY_CACHE_KEY = "wildspot_rarity_cache_v2";

  const SEASONS = [
    { key: "winter", short: "W", label: "Winter (Dec–Feb)", months: "12,1,2", color: "#38bdf8" },
    { key: "spring", short: "Sp", label: "Spring (Mar–May)", months: "3,4,5", color: "#10b981" },
    { key: "summer", short: "Su", label: "Summer (Jun–Aug)", months: "6,7,8", color: "#f59e0b" },
    { key: "fall", short: "F", label: "Fall (Sep–Nov)", months: "9,10,11", color: "#fb7185" }
  ];

  const RARITY_TIERS = [
    { min: 90, tier: "Mythic", badgeClass: "badge-mythic", color: "#e879f9" },
    { min: 75, tier: "Very Rare", badgeClass: "badge-very-rare", color: "#f43f5e" },
    { min: 60, tier: "Rare", badgeClass: "badge-rare", color: "#f97316" },
    { min: 40, tier: "Uncommon", badgeClass: "badge-uncommon", color: "#fbbf24" },
    { min: 20, tier: "Common", badgeClass: "badge-common", color: "#38bdf8" },
    { min: 0, tier: "Abundant", badgeClass: "badge-abundant", color: "#10b981" }
  ];

  const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function readCache(key) {
    try {
      const val = JSON.parse(localStorage.getItem(key) || "{}");
      return val && typeof val === "object" ? val : {};
    } catch {
      return {};
    }
  }

  function writeCache(key, obj) {
    try {
      // Keep caches bounded
      const entries = Object.entries(obj);
      const trimmed = entries.length > 160 ? Object.fromEntries(entries.slice(-160)) : obj;
      localStorage.setItem(key, JSON.stringify(trimmed));
    } catch {
      // ignore storage limits
    }
  }

  const taxonCache = readCache(TAXON_CACHE_KEY);
  const gbifCache = readCache(GBIF_CACHE_KEY);
  const obisCache = readCache(OBIS_CACHE_KEY);
  const migrationCache = readCache(MIGRATION_CACHE_KEY);
  const rarityCache = readCache(RARITY_CACHE_KEY);

  async function resolveGbifTaxon(scientificName, commonName) {
    const sci = String(scientificName || "").trim();
    const common = cleanCommonName(commonName);
    const key = `${sci.toLowerCase()}|${common.toLowerCase()}`;
    if (gbifCache[key]) return gbifCache[key];

    const parts = sci.split(/\s+/);
    const parentBinomial = parts.length >= 3 ? `${parts[0]} ${parts[1]}` : "";
    const query = sci || parentBinomial || common;
    if (!query || query.length < 2) return null;

    try {
      let res = await fetch(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(query)}&strict=false`);
      if (!res.ok) return null;
      let match = await res.json();
      if (!match?.usageKey && parentBinomial && parentBinomial !== query) {
        res = await fetch(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(parentBinomial)}&strict=false`);
        if (res.ok) match = await res.json();
      }
      if (!match?.usageKey || match.matchType === "NONE") return null;

      let totalCount = 0;
      try {
        const cntRes = await fetch(`https://api.gbif.org/v1/occurrence/count?taxonKey=${encodeURIComponent(match.usageKey)}`);
        if (cntRes.ok) totalCount = Number(await cntRes.text()) || 0;
      } catch {}

      const found = {
        key: match.usageKey,
        name: match.canonicalName || match.scientificName || query,
        count: totalCount
      };
      gbifCache[key] = found;
      writeCache(GBIF_CACHE_KEY, gbifCache);
      return found;
    } catch {
      return null;
    }
  }

  async function fetchObisCount(scientificName) {
    const sci = String(scientificName || "").trim();
    if (!sci || sci.length < 3) return null;
    const parts = sci.split(/\s+/);
    const binomial = parts.length >= 2 ? `${parts[0]} ${parts[1]}` : sci;
    const key = binomial.toLowerCase();
    if (obisCache[key] !== undefined) return obisCache[key];
    try {
      const res = await fetch(`https://api.obis.org/v3/occurrence?scientificname=${encodeURIComponent(binomial)}&size=0`);
      if (!res.ok) return null;
      const json = await res.json();
      const total = Number(json?.total) || 0;
      const out = total > 0 ? { name: binomial, count: total } : null;
      obisCache[key] = out;
      writeCache(OBIS_CACHE_KEY, obisCache);
      return out;
    } catch {
      return null;
    }
  }

  function getGbifDensityTileUrl(gbifKey) {
    return `https://api.gbif.org/v2/map/occurrence/density/{z}/{x}/{y}@1x.png?taxonKey=${encodeURIComponent(gbifKey)}&style=purpleYellow.point&bin=hex&hexPerTile=42`;
  }

  async function fetchMultiSourceBundle(scientificName, commonName) {
    const [inatRes, gbifRes, obisRes] = await Promise.allSettled([
      resolveTaxonId(scientificName, commonName),
      resolveGbifTaxon(scientificName, commonName),
      fetchObisCount(scientificName)
    ]);
    return {
      inat: inatRes.status === "fulfilled" ? inatRes.value : null,
      gbif: gbifRes.status === "fulfilled" ? gbifRes.value : null,
      obis: obisRes.status === "fulfilled" ? obisRes.value : null
    };
  }

  function buildSmoothCurve(lat1, lng1, lat2, lng2, steps = 16) {
    // Handles anti-meridian cleanly and curves slightly north/south for clear directional migration arcs
    let dLng = lng2 - lng1;
    if (Math.abs(dLng) > 180) dLng = dLng > 0 ? dLng - 360 : dLng + 360;
    const dLat = lat2 - lat1;
    const dist = Math.hypot(dLat, dLng);
    const arcScale = Math.min(0.18, Math.max(0.06, dist * 0.008));
    const nx = -dLng;
    const ny = dLat;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const bend = Math.sin(Math.PI * t) * arcScale;
      const lat = lat1 + dLat * t + ny * bend;
      let lng = lng1 + dLng * t + nx * bend;
      if (lng > 180) lng -= 360;
      if (lng < -180) lng += 360;
      pts.push([lat, lng]);
    }
    return pts;
  }

  function getRarityTier(score) {
    const s = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
    return RARITY_TIERS.find((t) => s >= t.min) || RARITY_TIERS[RARITY_TIERS.length - 1];
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function median(nums) {
    if (!nums.length) return null;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  }

  function cleanCommonName(name) {
    return String(name || "").replace(/\([^)]*\)/g, "").trim();
  }

  async function resolveTaxonId(scientificName, commonName) {
    const sci = String(scientificName || "").trim();
    const common = cleanCommonName(commonName);
    const cacheKey = `${sci.toLowerCase()}|${common.toLowerCase()}`;
    if (taxonCache[cacheKey]) return taxonCache[cacheKey];

    const tryQuery = async (q) => {
      if (!q || q.length < 2) return null;
      const res = await fetch(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(q)}&per_page=1&is_active=true`);
      if (!res.ok) return null;
      const json = await res.json();
      const t = json.results?.[0];
      return t ? { id: t.id, name: t.name, commonName: t.preferred_common_name || common, obsCount: t.observations_count || 0 } : null;
    };

    const parts = sci.split(/\s+/);
    const parentBinomial = parts.length >= 3 ? `${parts[0]} ${parts[1]}` : "";

    let found = null;
    if (sci) found = await tryQuery(sci);
    if (!found && parentBinomial) found = await tryQuery(parentBinomial);
    if (!found && common) found = await tryQuery(common);

    if (found) {
      taxonCache[cacheKey] = found;
      writeCache(TAXON_CACHE_KEY, taxonCache);
    }
    return found;
  }

  function getRangeTileUrl(taxonId, color = "orange") {
    return `https://api.inaturalist.org/v1/colored_heatmap/{z}/{x}/{y}.png?taxon_id=${encodeURIComponent(taxonId)}&quality_grade=research&color=${encodeURIComponent(color)}`;
  }

  async function computeSeasonalMigration(taxonId, signal, extraMeta = {}) {
    const gbifKey = extraMeta?.gbifKey || null;
    const key = `${taxonId || 0}|g${gbifKey || 0}`;
    if (migrationCache[key] && migrationCache[key].centroids) {
      return migrationCache[key];
    }

    const centroids = [];

    const seasonResults = await Promise.all(
      SEASONS.map(async (season) => {
        const monthsArr = season.months.split(",").map((m) => Number(m));
        const inatPromise = taxonId
          ? fetch(`https://api.inaturalist.org/v1/observations?taxon_id=${encodeURIComponent(taxonId)}&month=${season.months}&quality_grade=research&per_page=80&mappable=true&order=desc&order_by=votes`, { signal })
              .then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null);

        const gbifPromise = gbifKey
          ? Promise.all(
              monthsArr.map((m) =>
                fetch(`https://api.gbif.org/v1/occurrence/search?taxonKey=${encodeURIComponent(gbifKey)}&month=${m}&hasCoordinate=true&hasGeospatialIssue=false&limit=65`, { signal })
                  .then((r) => (r.ok ? r.json() : null)).catch(() => null)
              )
            )
          : Promise.resolve([]);

        const [inatJson, gbifJsons] = await Promise.all([inatPromise, gbifPromise]);

        const inatPts = (inatJson?.results || [])
          .map((obs) => {
            const coords = obs.geojson?.coordinates;
            if (!Array.isArray(coords) || coords.length < 2) return null;
            return { lat: Number(coords[1]), lng: Number(coords[0]) };
          })
          .filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));

        const gbifPts = [];
        let gbifTotal = 0;
        (gbifJsons || []).forEach((gj) => {
          if (!gj) return;
          gbifTotal += Number(gj.count) || 0;
          (gj.results || []).forEach((rec) => {
            const la = Number(rec.decimalLatitude);
            const lo = Number(rec.decimalLongitude);
            if (Number.isFinite(la) && Number.isFinite(lo)) gbifPts.push({ lat: la, lng: lo });
          });
        });

        const allPts = [...inatPts, ...gbifPts];
        if (allPts.length < 3) return null;

        // Robust median centroid rejects stray vagrants
        const medLat = median(allPts.map((p) => p.lat));
        const medLng = median(allPts.map((p) => p.lng));

        // 65th-percentile spread radius (in km, capped) for core seasonal range halo
        const dists = allPts
          .map((p) => haversineKm(medLat, medLng, p.lat, p.lng))
          .sort((a, b) => a - b);
        const p65 = dists[Math.min(dists.length - 1, Math.floor(dists.length * 0.65))] || 0;
        const spreadKm = Math.round(Math.min(1800, Math.max(40, p65)));

        const totalInat = Number(inatJson?.total_results) || inatPts.length;
        const sources = [];
        if (inatPts.length) sources.push(`iNat ${totalInat.toLocaleString()}`);
        if (gbifPts.length) sources.push(`GBIF ${gbifTotal.toLocaleString()}`);

        return {
          ...season,
          lat: Number(medLat.toFixed(4)),
          lng: Number(medLng.toFixed(4)),
          spreadKm,
          sampleCount: allPts.length,
          inatCount: inatPts.length,
          gbifCount: gbifPts.length,
          totalResults: totalInat + gbifTotal,
          sourceSummary: sources.join(" + ")
        };
      })
    );

    seasonResults.forEach((s) => {
      if (s) centroids.push(s);
    });

    // Calculate max seasonal centroid shift
    let maxShiftKm = 0;
    for (let i = 0; i < centroids.length; i++) {
      for (let j = i + 1; j < centroids.length; j++) {
        const d = haversineKm(centroids[i].lat, centroids[i].lng, centroids[j].lat, centroids[j].lng);
        if (d > maxShiftKm) maxShiftKm = d;
      }
    }

    const maxShiftMi = Math.round(maxShiftKm * 0.621371);
    let pattern = "Resident / Sedentary";
    if (maxShiftKm > 1500) pattern = "Long-Distance Migrant";
    else if (maxShiftKm > 450) pattern = "Medium-Distance Migrant";
    else if (maxShiftKm > 80) pattern = "Regional / Short Migrant";

    const result = {
      taxonId: taxonId ? Number(taxonId) : null,
      gbifKey: gbifKey ? Number(gbifKey) : null,
      centroids,
      maxShiftKm: Math.round(maxShiftKm),
      maxShiftMi,
      pattern,
      multiSource: Boolean(gbifKey && taxonId),
      computedAt: new Date().toISOString()
    };

    if (centroids.length) {
      migrationCache[key] = result;
      writeCache(MIGRATION_CACHE_KEY, migrationCache);
    }
    return result;
  }

  function formatHourLabel(hour) {
    if (!Number.isFinite(hour)) return "Unknown time";
    const h = ((hour % 24) + 24) % 24;
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    if (h >= 5 && h < 8) return `Dawn (${h12} ${ampm})`;
    if (h >= 8 && h < 12) return `Morning (${h12} ${ampm})`;
    if (h >= 12 && h < 17) return `Afternoon (${h12} ${ampm})`;
    if (h >= 17 && h < 20) return `Dusk / Evening (${h12} ${ampm})`;
    return `Night (${h12} ${ampm})`;
  }

  async function computeContextualRarity(sighting, coords) {
    const dt = sighting.datetime ? new Date(sighting.datetime) : null;
    const validDt = dt && !Number.isNaN(dt.getTime());
    const month = validDt ? dt.getMonth() + 1 : new Date().getMonth() + 1;
    const hour = validDt ? dt.getHours() : 12;
    const lat = Number(coords?.[0] ?? 30.2455);
    const lng = Number(coords?.[1] ?? -85.6483);

    const sciClean = String(sighting.scientificName || "").trim();
    const sciParts = sciClean.split(/\s+/);
    const parentBinomial = sciParts.length >= 3 ? `${sciParts[0]} ${sciParts[1]}` : "";

    const cacheKey = `v2|${(sciClean || sighting.commonName).toLowerCase()}|${lat.toFixed(1)},${lng.toFixed(1)}|m${month}|h${hour}|${sighting.conservation || "DD"}`;
    if (rarityCache[cacheKey]) return rarityCache[cacheKey];

    const taxonInfo = await resolveTaxonId(sciClean, sighting.commonName);

    let localMonthCount = null;
    let localYearCount = null;
    let hourSharePct = null;
    let usedParentSpecies = false;

    const queryLocalCounts = async (tId) => {
      const base = `https://api.inaturalist.org/v1/observations?taxon_id=${tId}&lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}&radius=80&per_page=0`;
      const [monthRes, yearRes] = await Promise.all([
        fetch(`${base}&month=${month}`),
        fetch(base)
      ]);
      const mCount = monthRes.ok ? Number((await monthRes.json()).total_results ?? 0) : null;
      const yCount = yearRes.ok ? Number((await yearRes.json()).total_results ?? 0) : null;
      return { mCount, yCount };
    };

    if (taxonInfo?.id) {
      try {
        let activeTaxonId = taxonInfo.id;
        const { mCount, yCount } = await queryLocalCounts(taxonInfo.id);
        localMonthCount = mCount;
        localYearCount = yCount;

        // Many observers log subspecies at the parent species level (e.g. Cardinalis cardinalis vs floridanus).
        // Fall back to parent binomial if subspecies has fewer than 5 local yr-round records so common species aren't inflated.
        if (parentBinomial && (localYearCount === null || localYearCount < 5)) {
          const parentInfo = await resolveTaxonId(parentBinomial, "");
          if (parentInfo?.id && parentInfo.id !== taxonInfo.id) {
            const pCounts = await queryLocalCounts(parentInfo.id);
            if (pCounts.yCount !== null && pCounts.yCount > (localYearCount || 0)) {
              localMonthCount = pCounts.mCount;
              localYearCount = pCounts.yCount;
              activeTaxonId = parentInfo.id;
              usedParentSpecies = true;
            }
          }
        }

        const hourRes = await fetch(`https://api.inaturalist.org/v1/observations/histogram?taxon_id=${activeTaxonId}&date_field=observed&interval=hour_of_day`);
        if (hourRes.ok) {
          const hj = await hourRes.json();
          const buckets = hj?.results?.hour_of_day || {};
          const total = Object.values(buckets).reduce((sum, v) => sum + Number(v || 0), 0);
          if (total >= 25) {
            // Smooth with adjacent hours (+/-1 hr) to avoid harsh cliff
            const windowCount =
              Number(buckets[hour] || 0) +
              Number(buckets[(hour + 23) % 24] || 0) +
              Number(buckets[(hour + 1) % 24] || 0);
            hourSharePct = (windowCount / total) * 100;
          }
        }
      } catch {
        // graceful offline fallback below
      }
    }

    // 1. Local Place & Month Scarcity Score (0–55 pts)
    let placePts = 22;
    let placeNote = "Offline / taxon lookup unavailable — estimated from conservation status.";
    if (localMonthCount !== null) {
      if (localMonthCount === 0) placePts = 55;
      else if (localMonthCount <= 2) placePts = 48;
      else if (localMonthCount <= 6) placePts = 39;
      else if (localMonthCount <= 15) placePts = 30;
      else if (localMonthCount <= 40) placePts = 21;
      else if (localMonthCount <= 100) placePts = 13;
      else if (localMonthCount <= 250) placePts = 7;
      else placePts = 3;

      placeNote = `${localMonthCount.toLocaleString()} iNat obs. within 80 km in ${MONTH_NAMES[month - 1]}`;
      if (localYearCount !== null) {
        placeNote += ` (${localYearCount.toLocaleString()} yr-round)`;
      }
      if (usedParentSpecies && parentBinomial) {
        placeNote += ` [parent: ${parentBinomial}]`;
      }
    }

    // 2. Seasonal Vagrant / Off-Season Score (0–20 pts)
    let seasonPts = 0;
    let seasonNote = "Peak / typical season";
    if (localYearCount !== null && localMonthCount !== null) {
      if (localYearCount === 0) {
        seasonPts = 20;
        seasonNote = "Zero local records — potential vagrant or rare find!";
      } else {
        const expectedMonthShare = 1 / 12;
        const actualShare = localMonthCount / Math.max(1, localYearCount);
        const ratio = actualShare / expectedMonthShare;
        if (ratio < 0.15) {
          seasonPts = 19;
          seasonNote = `Rare off-season find in ${MONTH_NAMES[month - 1]}`;
        } else if (ratio < 0.45) {
          seasonPts = 12;
          seasonNote = `Uncommon month (${MONTH_NAMES[month - 1]}) for this area`;
        } else if (ratio < 0.8) {
          seasonPts = 5;
          seasonNote = `Shoulder / slightly quiet season (${MONTH_NAMES[month - 1]})`;
        } else if (ratio > 1.35) {
          seasonPts = 0;
          seasonNote = `Peak season in ${MONTH_NAMES[month - 1]}`;
        } else {
          seasonPts = 2;
          seasonNote = `In-season for ${MONTH_NAMES[month - 1]}`;
        }
      }
    }

    // 3. Time-of-Day Activity Score (0–15 pts)
    let timePts = 0;
    const hourLabel = formatHourLabel(hour);
    let timeNote = `${hourLabel} — typical activity window`;
    if (hourSharePct !== null) {
      // Average 3-hour window share would be 12.5%
      if (hourSharePct < 1.5) {
        timePts = 15;
        timeNote = `${hourLabel} — VERY unusual hour (${hourSharePct.toFixed(1)}% of obs.)`;
      } else if (hourSharePct < 4.5) {
        timePts = 10;
        timeNote = `${hourLabel} — uncommon hour (${hourSharePct.toFixed(1)}% of obs.)`;
      } else if (hourSharePct < 8.5) {
        timePts = 4;
        timeNote = `${hourLabel} — slightly off-peak (${hourSharePct.toFixed(1)}% of obs.)`;
      } else {
        timePts = 0;
        timeNote = `${hourLabel} — active peak hour (${hourSharePct.toFixed(1)}% of obs.)`;
      }
    } else {
      // Ecological heuristic fallback
      const g = `${sighting.group || ""} ${sighting.taxClass || ""}`.toLowerCase();
      const isNight = hour < 5 || hour >= 21;
      if (g.includes("bird") && isNight) {
        timePts = 12;
        timeNote = `${hourLabel} — unusual night sighting for most birds`;
      } else if ((g.includes("amphib") || g.includes("moth")) && hour >= 10 && hour <= 16) {
        timePts = 10;
        timeNote = `${hourLabel} — unusual midday sighting for typically nocturnal taxon`;
      }
    }

    // 4. Conservation Bonus (0–15 pts)
    const consBonusMap = { CR: 15, EN: 12, VU: 8, NT: 5, INV: 4, DD: 2, LC: 0 };
    const consPts = consBonusMap[String(sighting.conservation || "LC").toUpperCase()] || 0;

    const totalScore = Math.max(0, Math.min(100, Math.round(placePts + seasonPts + timePts + consPts)));
    const meta = getRarityTier(totalScore);

    const rarity = {
      v: 2,
      score: totalScore,
      tier: meta.tier,
      badgeClass: meta.badgeClass,
      color: meta.color,
      taxonId: taxonInfo?.id || null,
      localMonthCount,
      localYearCount,
      monthName: MONTH_NAMES[month - 1],
      hourLabel,
      placeNote,
      seasonNote,
      timeNote,
      consPts,
      computedAt: new Date().toISOString()
    };

    if (localMonthCount !== null) {
      rarityCache[cacheKey] = rarity;
      writeCache(RARITY_CACHE_KEY, rarityCache);
    }
    return rarity;
  }

  return {
    SEASONS,
    RARITY_TIERS,
    getRarityTier,
    resolveTaxonId,
    resolveGbifTaxon,
    fetchObisCount,
    fetchMultiSourceBundle,
    getRangeTileUrl,
    getGbifDensityTileUrl,
    buildSmoothCurve,
    computeSeasonalMigration,
    computeContextualRarity
  };
})();
