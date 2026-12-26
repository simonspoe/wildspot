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

  async function fetchWeatherAtSighting(lat, lng, dtObj) {
    try {
      if (!dtObj || Number.isNaN(dtObj.getTime())) return null;
      const yyyy = dtObj.getFullYear();
      const mm = String(dtObj.getMonth() + 1).padStart(2, "0");
      const dd = String(dtObj.getDate()).padStart(2, "0");
      const dateStr = `${yyyy}-${mm}-${dd}`;
      const hour = dtObj.getHours();
      const ageDays = (Date.now() - dtObj.getTime()) / 86400000;
      // Open-Meteo Archive works cleanly for dates >= 5 days ago; Forecast API covers recent/today!
      let url = "";
      if (ageDays >= 5 && ageDays <= 365 * 40) {
        url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&start_date=${dateStr}&end_date=${dateStr}&hourly=temperature_2m,precipitation,wind_speed_10m,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto`;
      } else if (ageDays >= -1 && ageDays < 5) {
        url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&start_date=${dateStr}&end_date=${dateStr}&hourly=temperature_2m,precipitation,wind_speed_10m,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto`;
      } else {
        return null;
      }
      const res = await fetch(url);
      if (!res.ok) return null;
      const json = await res.json();
      const h = json?.hourly;
      if (!h || !Array.isArray(h.temperature_2m)) return null;
      const idx = Math.max(0, Math.min(h.temperature_2m.length - 1, hour));
      return {
        tempF: Number(h.temperature_2m[idx]),
        precipMm: Number(h.precipitation?.[idx] || 0),
        windMph: Number(h.wind_speed_10m?.[idx] || 0),
        code: Number(h.weather_code?.[idx] || 0)
      };
    } catch {
      return null;
    }
  }

  function computeDifficultyScore(sighting) {
    const t = `${sighting.commonName || ""} ${sighting.scientificName || ""} ${sighting.kingdom || ""} ${sighting.taxClass || ""} ${sighting.order || ""} ${sighting.group || ""} ${sighting.family || ""}`.toLowerCase();
    // Higher difficulty = genuinely elusive, cryptic, pelagic, nocturnal, or marine wildlife
    if (/sea turtle|cheloniidae|dermochelyidae|cetacea|whale|dolphin|manatee|trichechus|indigo snake|drymarchon|panther|puma concolor|lynx|bobcat|badger|taxidea|otter|lontra|pelagic|albatross|petrel|shearwater|shark|manta/.test(t)) {
      return { pts: 8, note: "Elusive / marine / apex wildlife (+8 diff.)" };
    }
    if (/rattlesnake|crotalus|coral snake|micrurus|copperhead|cottonmouth|viper|elapid|serpentes|snake|cornsnake|rat snake|owl|strigiformes|bat\b|chiroptera|fox\b|vulpes|urocyon|elk\b|cervus|bear\b|ursus|beaver|castor|kingfisher|rail\b|bittern|salamander|newt|amphiuma|octopus|squid/.test(t)) {
      return { pts: 6, note: "Shy / cryptic / nocturnal wildlife (+6 diff.)" };
    }
    if (/luna moth|actias luna|imperial moth|cecropia|regal moth|hawk|falcon|eagle|osprey|accipitriformes|bunting|warbler|tanager|woodpecker|hummingbird|heron|egret|stork|spoonbill|crane|coyote|canis latrans|box turtle|tortoise|turtle|skink|gecko|glass lizard|toad|frog|hyla|anura|mantis|widow|morel|lion.?s mane|chanterelle/.test(t)) {
      return { pts: 4, note: "Moderately challenging to spot (+4 diff.)" };
    }
    if (/roof rat|rattus|norway rat|house mouse|mus musculus|armadillo|leaf-footed bug|acanthocephala|stink bug|squash bug|aphid|cardinal|robin|crow|blue jay|mockingbird|sparrow|pigeon|dove|starling|grackle|mallard|gull|squirrel|raccoon|rabbit|opossum|anole|dandelion|clover|oak|pine|palm|fire ant|honey bee|house fly|mosquito|cockroach/.test(t)) {
      return { pts: 0, note: "Commonly encountered / approachable (+0 diff.)" };
    }
    return { pts: 2, note: "Typical field finding difficulty (+2 diff.)" };
  }

  async function computeContextualRarity(sighting, coords) {
    const dt = sighting.datetime ? new Date(sighting.datetime) : null;
    const validDt = dt && !Number.isNaN(dt.getTime());
    const month = validDt ? dt.getMonth() + 1 : new Date().getMonth() + 1;
    const hour = validDt ? dt.getHours() : 12;
    const day = validDt ? dt.getDate() : 1;
    const yr = validDt ? dt.getFullYear() : new Date().getFullYear();
    const lat = Number(coords?.[0] ?? 30.2455);
    const lng = Number(coords?.[1] ?? -85.6483);

    const sciClean = String(sighting.scientificName || "").trim();
    const sciParts = sciClean.split(/\s+/);
    const parentBinomial = sciParts.length >= 3 ? `${sciParts[0]} ${sciParts[1]}` : "";

    const cacheKey = `v3|${(sciClean || sighting.commonName).toLowerCase()}|${lat.toFixed(1)},${lng.toFixed(1)}|${yr}-${month}-${day}|h${hour}|${sighting.conservation || "DD"}`;
    if (rarityCache[cacheKey]) return rarityCache[cacheKey];

    const taxonInfo = await resolveTaxonId(sciClean, sighting.commonName);

    let localMonthCount = null;
    let localYearCount = null;
    let globalCount = null;
    let hourSharePct = null;
    let usedParentSpecies = false;

    const fetchInatWithRetry = async (url) => {
      let res = await fetch(url);
      if (res.status === 429 || res.status === 503) {
        await new Promise((r) => setTimeout(r, 1800));
        res = await fetch(url);
      }
      return res;
    };

    const queryLocalCounts = async (tId) => {
      const base = `https://api.inaturalist.org/v1/observations?taxon_id=${tId}&lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}&radius=80&per_page=0`;
      const gUrl = `https://api.inaturalist.org/v1/observations?taxon_id=${tId}&verifiable=true&per_page=0`;
      const monthRes = await fetchInatWithRetry(`${base}&month=${month}`);
      const yearRes = await fetchInatWithRetry(base);
      const globalRes = await fetchInatWithRetry(gUrl);
      const mCount = monthRes.ok ? Number((await monthRes.json()).total_results ?? 0) : null;
      const yCount = yearRes.ok ? Number((await yearRes.json()).total_results ?? 0) : null;
      const gCount = globalRes.ok ? Number((await globalRes.json()).total_results ?? 0) : null;
      return { mCount, yCount, gCount };
    };

    const weatherPromise = fetchWeatherAtSighting(lat, lng, validDt ? dt : null);

    if (taxonInfo?.id) {
      try {
        let activeTaxonId = taxonInfo.id;
        const { mCount, yCount, gCount } = await queryLocalCounts(taxonInfo.id);
        localMonthCount = mCount;
        localYearCount = yCount;
        globalCount = gCount;

        // Fall back to parent binomial if subspecies has fewer than 5 local yr-round records so common species aren't inflated.
        if (parentBinomial && (localYearCount === null || localYearCount < 5)) {
          const parentInfo = await resolveTaxonId(parentBinomial, "");
          if (parentInfo?.id && parentInfo.id !== taxonInfo.id) {
            const pCounts = await queryLocalCounts(parentInfo.id);
            if (pCounts.yCount !== null && pCounts.yCount > (localYearCount || 0)) {
              localMonthCount = pCounts.mCount;
              localYearCount = pCounts.yCount;
              globalCount = pCounts.gCount ?? globalCount;
              activeTaxonId = parentInfo.id;
              usedParentSpecies = true;
            }
          }
        }

        const hourRes = await fetchInatWithRetry(`https://api.inaturalist.org/v1/observations/histogram?taxon_id=${activeTaxonId}&date_field=observed&interval=hour_of_day`);
        if (hourRes.ok) {
          const hj = await hourRes.json();
          const buckets = hj?.results?.hour_of_day || {};
          const total = Object.values(buckets).reduce((sum, v) => sum + Number(v || 0), 0);
          if (total >= 25) {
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

    const weather = await weatherPromise;

    // 1. Location Scarcity (0–28 pts) — blends yr-round (65%) + monthly (35%) so winter alone can't over-inflate common backyard species!
    let placePts = 12;
    let placeNote = "Offline / taxon lookup unavailable — estimated from species profile.";
    if (localYearCount !== null && localMonthCount !== null) {
      const yPts = localYearCount === 0 ? 28 : localYearCount <= 5 ? 25 : localYearCount <= 20 ? 21 : localYearCount <= 60 ? 17 : localYearCount <= 150 ? 12 : localYearCount <= 400 ? 7 : localYearCount <= 1000 ? 3 : 1;
      const mPts = localMonthCount === 0 ? 28 : localMonthCount <= 2 ? 23 : localMonthCount <= 6 ? 18 : localMonthCount <= 20 ? 13 : localMonthCount <= 60 ? 8 : localMonthCount <= 200 ? 3 : 1;
      placePts = Math.round(yPts * 0.65 + mPts * 0.35);
      placeNote = `${localMonthCount.toLocaleString()} iNat obs. within 80 km in ${MONTH_NAMES[month - 1]} (${localYearCount.toLocaleString()} yr-round)`;
      if (usedParentSpecies && parentBinomial) placeNote += ` [parent: ${parentBinomial}]`;
    }

    // 2. Global / Overall Species Rarity (0–14 pts)
    let globalPts = 4;
    let globalNote = "Global rarity estimated";
    if (globalCount !== null) {
      if (globalCount < 500) globalPts = 14;
      else if (globalCount < 2500) globalPts = 12;
      else if (globalCount < 10000) globalPts = 9;
      else if (globalCount < 30000) globalPts = 6;
      else if (globalCount < 100000) globalPts = 3;
      else if (globalCount < 300000) globalPts = 1;
      else globalPts = 0;
      globalNote = `${globalCount.toLocaleString()} global verifiable obs. (+${globalPts} rarity)`;
    }

    // 3. Time of Year / Off-Season Bonus (0–10 pts)
    let seasonPts = 0;
    let seasonNote = "Peak / typical season";
    if (localYearCount !== null && localMonthCount !== null) {
      if (localYearCount === 0) {
        seasonPts = 10;
        seasonNote = "Zero local records — potential vagrant (+10)!";
      } else {
        const expectedMonthShare = 1 / 12;
        const actualShare = localMonthCount / Math.max(1, localYearCount);
        const ratio = actualShare / expectedMonthShare;
        if (ratio < 0.15) {
          seasonPts = 9;
          seasonNote = `Rare off-season find in ${MONTH_NAMES[month - 1]} (+9)`;
        } else if (ratio < 0.45) {
          seasonPts = 6;
          seasonNote = `Uncommon month (${MONTH_NAMES[month - 1]}) (+6)`;
        } else if (ratio < 0.8) {
          seasonPts = 3;
          seasonNote = `Quiet shoulder season (${MONTH_NAMES[month - 1]}) (+3)`;
        } else if (ratio > 1.35) {
          seasonPts = 0;
          seasonNote = `Peak season in ${MONTH_NAMES[month - 1]}`;
        } else {
          seasonPts = 1;
          seasonNote = `In-season for ${MONTH_NAMES[month - 1]} (+1)`;
        }
      }
    }

    // 4. Time of Day Score (0–10 pts)
    let timePts = 0;
    const hourLabel = formatHourLabel(hour);
    let timeNote = `${hourLabel} — typical activity window`;
    if (hourSharePct !== null) {
      if (hourSharePct < 1.5) {
        timePts = 10;
        timeNote = `${hourLabel} — VERY unusual hour (${hourSharePct.toFixed(1)}% of obs., +10)`;
      } else if (hourSharePct < 4.5) {
        timePts = 7;
        timeNote = `${hourLabel} — uncommon hour (${hourSharePct.toFixed(1)}% of obs., +7)`;
      } else if (hourSharePct < 8.5) {
        timePts = 3;
        timeNote = `${hourLabel} — slightly off-peak (${hourSharePct.toFixed(1)}% of obs., +3)`;
      } else {
        timePts = 0;
        timeNote = `${hourLabel} — active peak hour (${hourSharePct.toFixed(1)}% of obs.)`;
      }
    } else {
      const g = `${sighting.group || ""} ${sighting.taxClass || ""}`.toLowerCase();
      const isNight = hour < 5 || hour >= 21;
      if (g.includes("bird") && isNight) {
        timePts = 8;
        timeNote = `${hourLabel} — unusual night sighting for most birds (+8)`;
      } else if ((g.includes("amphib") || g.includes("moth")) && hour >= 10 && hour <= 16) {
        timePts = 7;
        timeNote = `${hourLabel} — unusual midday sighting for typically nocturnal taxon (+7)`;
      }
    }

    // 5. Weather Difficulty Bonus (0–10 pts — real Open-Meteo weather at that date/hour/spot!)
    let weatherPts = 0;
    let weatherNote = "Mild / clear weather (+0)";
    if (weather && Number.isFinite(weather.tempF)) {
      const isEctotherm = /reptil|amphib|snake|turtle|tortoise|lizard|frog|toad|salamander|insect|butterfl|spider/.test(`${sighting.group || ""} ${sighting.taxClass || ""} ${sighting.commonName || ""}`.toLowerCase());
      const parts = [`${Math.round(weather.tempF)}°F`];
      if (weather.precipMm >= 2.5 || weather.code >= 95) {
        weatherPts += 6;
        parts.push(weather.code >= 95 ? "storm" : "heavy rain");
      } else if (weather.precipMm >= 0.3 || (weather.code >= 51 && weather.code <= 86)) {
        weatherPts += 3;
        parts.push("rain/precip");
      }
      if (weather.windMph >= 20) {
        weatherPts += 3;
        parts.push(`${Math.round(weather.windMph)} mph wind`);
      } else if (weather.windMph >= 13) {
        weatherPts += 1;
        parts.push(`${Math.round(weather.windMph)} mph breeze`);
      }
      if (weather.tempF <= 40 || (isEctotherm && weather.tempF <= 55)) {
        weatherPts += isEctotherm && weather.tempF <= 48 ? 5 : 3;
        parts.push("cold snap");
      } else if (weather.tempF >= 95) {
        weatherPts += 3;
        parts.push("extreme heat");
      }
      weatherPts = Math.min(10, weatherPts);
      weatherNote = `${parts.join(", ")} (+${weatherPts} weather)`;
    } else {
      weatherNote = "Historical weather unavailable (+0)";
    }

    // 6. Difficulty to Find (0–10 pts)
    const diff = computeDifficultyScore(sighting);
    const difficultyPts = diff.pts;
    const difficultyNote = diff.note;

    // 7. IUCN Conservation Rating Bonus (0–28 pts — strong reward for threatened wildlife!)
    const consCode = String(sighting.conservation || "LC").toUpperCase();
    const consBonusMap = { CR: 28, EN: 22, VU: 16, NT: 10, DD: 6, INV: 4, LC: 0 };
    const consPts = consBonusMap[consCode] ?? 0;

    const totalScore = Math.max(0, Math.min(100, Math.round(placePts + globalPts + seasonPts + timePts + weatherPts + difficultyPts + consPts)));
    const meta = getRarityTier(totalScore);

    const rarity = {
      v: 3,
      score: totalScore,
      tier: meta.tier,
      badgeClass: meta.badgeClass,
      color: meta.color,
      taxonId: taxonInfo?.id || null,
      localMonthCount,
      localYearCount,
      globalCount,
      monthName: MONTH_NAMES[month - 1],
      hourLabel,
      placePts,
      globalPts,
      seasonPts,
      timePts,
      weatherPts,
      difficultyPts,
      consPts,
      placeNote,
      globalNote,
      seasonNote,
      timeNote,
      weatherNote,
      difficultyNote,
      computedAt: new Date().toISOString()
    };

    if (localMonthCount !== null && localYearCount !== null) {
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
