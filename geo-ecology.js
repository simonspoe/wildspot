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
    // Higher difficulty = genuinely elusive, cryptic, pelagic, nocturnal, or apex wildlife
    if (/sea turtle|cheloniidae|dermochelyidae|cetacea|whale|dolphin|manatee|trichechus|indigo snake|drymarchon|panther|puma concolor|black bear|ursus americanus floridanus|grizzly|lynx|bobcat|badger|taxidea|otter|lontra|pelagic|albatross|petrel|shearwater|shark|manta/.test(t)) {
      return { pts: 8, note: "Elusive / marine / apex wildlife (+8 diff.)" };
    }
    if (/rattlesnake|crotalus|coral snake|micrurus|copperhead|cottonmouth|viper|elapid|serpentes|snake|cornsnake|rat snake|owl|strigiformes|bat\b|chiroptera|fox\b|vulpes|urocyon|elk\b|cervus|bear\b|ursus|beaver|castor|kingfisher|rail\b|bittern|salamander|newt|amphiuma|octopus|squid/.test(t)) {
      return { pts: 6, note: "Shy / cryptic / nocturnal wildlife (+6 diff.)" };
    }
    if (/luna moth|actias luna|imperial moth|cecropia|regal moth|hawk|falcon|eagle|osprey|accipitriformes|bunting|warbler|tanager|woodpecker|hummingbird|heron|egret|stork|spoonbill|crane|coyote|canis latrans|box turtle|tortoise|turtle|skink|gecko|glass lizard|toad|frog|hyla|anura|mantis|widow|morel|lion.?s mane|chanterelle/.test(t)) {
      return { pts: 4, note: "Moderately challenging to spot (+4 diff.)" };
    }
    if (/roof rat|rattus|norway rat|house mouse|mus musculus|armadillo|leaf-footed bug|acanthocephala|stink bug|squash bug|aphid|paper wasp|polistes|cardinal|robin|crow|blue jay|mockingbird|sparrow|pigeon|dove|starling|grackle|mallard|canada goose|branta canadensis|gull|squirrel|raccoon|rabbit|opossum|anole|dandelion|clover|oak|pine|palm|fire ant|honey bee|house fly|mosquito|cockroach/.test(t)) {
      return { pts: 0, note: "Commonly encountered / approachable (+0 diff.)" };
    }
    return { pts: 2, note: "Typical field finding difficulty (+2 diff.)" };
  }

  function detectLifeStage(sighting) {
    // 1. Prefer structured AI trait Stage / Approx Age from notes (avoids false positives like "Kit Fox" or "Pupfish"!)
    const notes = String(sighting.notes || "");
    const common = String(sighting.commonName || sighting.common_name || "");
    const explicit = String(sighting.lifeStage || sighting.stage || sighting.ageStage || "").trim();
    const stageMatch = notes.match(/Stage:\s*([^|\n]+)/i);
    const ageMatch = notes.match(/Approx Age:\s*([^|\n]+)/i);
    const hay = `${explicit} ${stageMatch ? stageMatch[1] : ""} ${ageMatch ? ageMatch[1] : ""} ${common}`.toLowerCase();

    // Check Fungi / Plants first — mushroom "young fruiting body" or plant "seedling" is NOT an off-season baby animal
    const taxonText = `${sighting.kingdom || ""} ${sighting.taxClass || ""} ${sighting.group || ""} ${sighting.scientificName || ""} ${common}`.toLowerCase();
    if (/fungi|fungus|mushroom|parasol|stereum|panaeolus|leucocoprinus|chlorophyllum|agaric|bolete|polypore|plantae|plant|vine|tree|flower|fern|moss|grass|clover|dandelion|oak|pine|palm/.test(taxonText)) {
      return { kind: "non_animal", label: "" };
    }

    // Check most-specific very-young stages first (duckling/hatchling/larva/caterpillar/fawn/cub/tadpole/newborn)
    if (/\b(hatchling|duckling|gosling|cygnet|chick|nestling|fledgling|squab|newborn|neonate|fawn|cub|joey|tadpole|polliwog|caterpillar|larva|larval|pupa|pupal|chrysalis|nymph|fry|fingerling|elver|larvae|puparia|puparial|baby)\b/.test(hay)) {
      const m = hay.match(/\b(hatchling|duckling|gosling|cygnet|chick|nestling|fledgling|squab|newborn|neonate|fawn|cub|joey|tadpole|polliwog|caterpillar|larva|larval|pupa|pupal|chrysalis|nymph|fry|fingerling|elver|larvae|puparia|puparial|baby)\b/);
      const lbl = m ? m[1].replace(/larval/, "larva").replace(/pupal|puparia|puparial/, "pupa").replace(/larvae/, "larva") : "young";
      return { kind: "very_young", label: lbl.charAt(0).toUpperCase() + lbl.slice(1) };
    }

    // Check safe parenthetical / explicit stage words for juveniles (avoids matching "Kit Fox" or "Pupfish" in species name)
    const stageOnly = `${explicit} ${stageMatch ? stageMatch[1] : ""} ${ageMatch ? ageMatch[1] : ""} ${(common.match(/\(([^)]+)\)/g) || []).join(" ")}`.toLowerCase();
    if (/\b(juvenile|juv\.?|kit|kitten|pup|puppy|calf|foal|froglet|toadlet|metamorph|young)\b/.test(stageOnly)) {
      return { kind: "juvenile", label: "Juvenile" };
    }
    if (/\b(subadult|sub-adult|immature|yearling|first[- ]winter|first[- ]year)\b/.test(stageOnly)) {
      return { kind: "subadult", label: "Subadult / Immature" };
    }
    return { kind: "adult", label: "" };
  }

  function computeAgeSeasonBonus(sighting, month, lat, popAdj) {
    // Year-round cosmopolitan pests breed constantly — don't award off-season young bonuses to House Flies or Roof Rats
    if (popAdj?.tier === "pest") return { pts: 0, note: "", stage: "" };
    const st = detectLifeStage(sighting);
    if (st.kind === "non_animal" || st.kind === "adult") return { pts: 0, note: "", stage: "" };

    // Flip months for Southern Hemisphere (lat < 0) so winter/summer breeding seasons align correctly!
    const nhMonth = lat < 0 ? ((month + 5) % 12) + 1 : month;
    const t = `${sighting.group || ""} ${sighting.taxClass || ""} ${sighting.order || ""} ${sighting.commonName || ""} ${sighting.scientificName || ""}`.toLowerCase();

    let rawPts = 0;
    let groupLabel = "wildlife";
    if (/bird|aves|duck|goose|swan|mallard|shoveler|heron|egret|owl|hawk|eagle|cardinal|sparrow|waterfowl|anseriformes|passeriformes/.test(t)) {
      groupLabel = "bird";
      if ([4, 5, 6, 7].includes(nhMonth)) rawPts = 0;
      else if ([3, 8].includes(nhMonth)) rawPts = 4;
      else if ([2, 9, 10].includes(nhMonth)) rawPts = 8;
      else rawPts = 12; // Nov, Dec, Jan
    } else if (/reptil|snake|turtle|tortoise|cooter|slider|lizard|skink|gecko|alligator|crocodile|squamata|testudines/.test(t)) {
      groupLabel = "reptile";
      if ([5, 6, 7, 8, 9].includes(nhMonth)) rawPts = 0;
      else if ([4, 10].includes(nhMonth)) rawPts = 4;
      else if ([3, 11].includes(nhMonth)) rawPts = 8;
      else rawPts = st.kind === "very_young" ? 12 : 10; // Dec, Jan, Feb
    } else if (/amphib|frog|toad|salamander|newt|anura|caudata/.test(t)) {
      groupLabel = "amphibian";
      if ([3, 4, 5, 6, 7, 8].includes(nhMonth)) rawPts = 0;
      else if ([2, 9, 10].includes(nhMonth)) rawPts = 4;
      else rawPts = 10; // Nov, Dec, Jan
    } else if (/butterfl|moth|lepidoptera|insect|beetle|mantis|dragonfl|damselfl|grasshopper|cicada|bug|wasp|bee/.test(t)) {
      groupLabel = "insect";
      if ([4, 5, 6, 7, 8, 9].includes(nhMonth)) rawPts = 0;
      else if ([3, 10].includes(nhMonth)) rawPts = 4;
      else if ([2, 11].includes(nhMonth)) rawPts = 8;
      else rawPts = 10; // Dec, Jan
    } else if (/mammal|mammalia|deer|bear|fox|coyote|raccoon|squirrel|rabbit|bobcat|badger|otter|elk|bat|whale|dolphin/.test(t)) {
      groupLabel = "mammal";
      if ([3, 4, 5, 6, 7, 8].includes(nhMonth)) rawPts = 0;
      else if ([2, 9, 10].includes(nhMonth)) rawPts = 4;
      else rawPts = 9; // Nov, Dec, Jan
    } else {
      if ([4, 5, 6, 7, 8, 9].includes(nhMonth)) rawPts = 0;
      else if ([3, 10].includes(nhMonth)) rawPts = 4;
      else rawPts = 8;
    }

    if (rawPts <= 0) {
      return { pts: 0, note: `${st.label} in typical ${MONTH_NAMES[month - 1]} breeding/growth window (+0)`, stage: st.label };
    }

    // Scale gently for subadults/immatures (linger into fall/winter more often than newborns) and mild tropics/Deep South
    const absLat = Math.abs(Number(lat) || 30);
    const stageMult = st.kind === "subadult" ? 0.5 : 1;
    const climateMult = absLat < 23.5 ? 0.5 : (absLat < 30 ? 0.75 : 1);
    const pts = Math.max(1, Math.round(rawPts * stageMult * climateMult));
    const timingLabel = rawPts >= 10 ? "rare off-season" : (rawPts >= 8 ? "unusual out-of-season" : "early/late shoulder-season");
    return {
      pts,
      stage: st.label,
      note: `${st.label} ${timingLabel} ${groupLabel} in ${MONTH_NAMES[month - 1]} (+${pts} age/season)`
    };
  }

  let inatCooldownUntil = 0;

  function computePopulationBiasAdjust(sighting) {
    const t = `${sighting.commonName || ""} ${sighting.scientificName || ""} ${sighting.genus || ""} ${sighting.family || ""}`.toLowerCase();
    // Tier 1: Extreme-density cosmopolitan pests — NEVER let sparse app logs turn a House Fly into a "vagrant"!
    if (/roof rat|rattus|norway rat|house mouse|mus musculus|cockroach|periplaneta|blattella|house fly|musca domestica|mosquito|aedes\b|culex\b|fire ant|solenopsis invicta|bed bug|termite/.test(t)) {
      return { pts: -10, tier: "pest", maxScore: 15, capPlace: 6, capGlobal: 0, capSeason: 0, note: "Cosmopolitan pest — extreme real-world density (capped Abundant ≤15)" };
    }
    // Tier 2: Very common under-logged backyard invertebrates, fungi, weeds & ornamentals
    if (/greenhouse slug|ambigolimax|deroceras|arion\b|limax\b|flowerpot parasol|leucocoprinus birnbaumii|brown lawn mushroom|panaeolus foenisecii|false parasol|chlorophyllum molybdites|false turkey-tail|stereum ostrea|cutworm|agrotis ipsilon|paper wasp|polistes|bleeding heart vine|clerodendrum thomsoniae|cabbage white|pieris rapae|dandelion|taraxacum|white clover|trifolium repens/.test(t)) {
      return { pts: -6, tier: "underlogged", maxScore: 22, capPlace: 8, capGlobal: 2, capSeason: 2, note: "Abundant in real life, under-logged on apps (density-capped)" };
    }
    // Tier 3: Widespread high-density birds, mammals & bugs
    if (/european starling|sturnus vulgaris|house sparrow|passer domesticus|rock pigeon|columba livia|canada goose|branta canadensis|mallard|anas platyrhynchos|nine-banded armadillo|dasypus novemcinctus|leaf-footed bug|acanthocephala|stink bug|squash bug|aphid|brown anole|anolis sagrei|eastern gray squirrel|sciurus carolinensis|opossum|didelphis/.test(t)) {
      return { pts: -4, tier: "widespread", maxScore: 26, capPlace: 10, capGlobal: 3, capSeason: 2, note: "Widespread high-density species (density-capped)" };
    }
    // Naturally low-density wildlife with large home ranges (apex/large mammals, marine megafauna, specialist snakes)
    if (/black bear|ursus|american badger|taxidea|bobcat|lynx\b|panther|puma concolor|indigo snake|drymarchon|sea turtle|cheloniidae|dermochelyidae|manatee|trichechus|white pelican|pelecanus erythrorhynchos|peregrine|golden eagle/.test(t)) {
      return { pts: 6, tier: "low_density", maxScore: 100, capPlace: 28, capGlobal: 14, capSeason: 10, note: "Naturally low population density / wide home range (+6 density)" };
    }
    return { pts: 0, tier: "normal", maxScore: 100, capPlace: 28, capGlobal: 14, capSeason: 10, note: "" };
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

    const cacheKey = `v6|${(sciClean || sighting.commonName).toLowerCase()}|${lat.toFixed(1)},${lng.toFixed(1)}|${yr}-${month}-${day}|h${hour}|${sighting.conservation || "DD"}|${String(sighting.notes || "").match(/Stage:\s*([^|\n]+)/i)?.[1]?.trim().toLowerCase() || ""}`;
    if (rarityCache[cacheKey]) return rarityCache[cacheKey];

    // Query iNaturalist + GBIF (eBird, museums, USFWS/NPS surveys) + OBIS (marine) + Open-Meteo in parallel!
    const dLat = 0.72; // ~80 km radius box
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const dLng = Math.min(2.5, dLat / cosLat);
    const minLat = Math.max(-90, lat - dLat).toFixed(3);
    const maxLat = Math.min(90, lat + dLat).toFixed(3);
    const minLng = Math.max(-180, lng - dLng).toFixed(3);
    const maxLng = Math.min(180, lng + dLng).toFixed(3);
    const areaKm2 = 20106; // pi * 80^2

    const fetchInatWithRetry = async (url) => {
      if (Date.now() < inatCooldownUntil) return { ok: false, status: 429 };
      let res = await fetch(url);
      if (res.status === 429 || res.status === 503) {
        await new Promise((r) => setTimeout(r, 1500));
        res = await fetch(url);
        if (res.status === 429 || res.status === 503) {
          inatCooldownUntil = Date.now() + 30000;
        }
      }
      return res;
    };

    const queryInatLocal = async (tId) => {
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

    const queryGbifLocal = async (gbifKey) => {
      try {
        const base = `https://api.gbif.org/v1/occurrence/search?taxonKey=${encodeURIComponent(gbifKey)}&decimalLatitude=${minLat},${maxLat}&decimalLongitude=${minLng},${maxLng}&limit=0`;
        const [yRes, mRes] = await Promise.all([
          fetch(base),
          fetch(`${base}&month=${month}`)
        ]);
        const yCount = yRes.ok ? Number((await yRes.json()).count ?? 0) : null;
        const mCount = mRes.ok ? Number((await mRes.json()).count ?? 0) : null;
        return { yCount, mCount };
      } catch {
        return { yCount: null, mCount: null };
      }
    };

    const queryObisLocal = async (sciName) => {
      try {
        const parts = String(sciName || "").trim().split(/\s+/);
        const binomial = parts.length >= 2 ? `${parts[0]} ${parts[1]}` : sciName;
        if (!binomial || binomial.length < 3) return null;
        const wkt = `POLYGON((${minLng} ${minLat},${maxLng} ${minLat},${maxLng} ${maxLat},${minLng} ${maxLat},${minLng} ${minLat}))`;
        const res = await fetch(`https://api.obis.org/v3/occurrence?scientificname=${encodeURIComponent(binomial)}&geometry=${encodeURIComponent(wkt)}&size=0`);
        if (!res.ok) return null;
        const j = await res.json();
        return Number(j?.total ?? 0);
      } catch {
        return null;
      }
    };

    const weatherPromise = fetchWeatherAtSighting(lat, lng, validDt ? dt : null);
    const [taxonInfo, gbifInfo, obisInfo] = await Promise.all([
      resolveTaxonId(sciClean, sighting.commonName).catch(() => null),
      resolveGbifTaxon(sciClean, sighting.commonName).catch(() => null),
      fetchObisCount(sciClean).catch(() => null)
    ]);

    let inatLocalM = null;
    let inatLocalY = null;
    let inatGlobal = null;
    let gbifLocalM = null;
    let gbifLocalY = null;
    let gbifGlobal = gbifInfo?.count ?? null;
    let obisLocalY = null;
    let obisGlobal = obisInfo?.count ?? null;
    let hourSharePct = null;
    let usedParentSpecies = false;

    const inatTask = (async () => {
      if (!taxonInfo?.id) return;
      try {
        let activeTaxonId = taxonInfo.id;
        const { mCount, yCount, gCount } = await queryInatLocal(taxonInfo.id);
        inatLocalM = mCount;
        inatLocalY = yCount;
        inatGlobal = gCount;

        if (parentBinomial && (inatLocalY === null || inatLocalY < 5)) {
          const parentInfo = await resolveTaxonId(parentBinomial, "");
          if (parentInfo?.id && parentInfo.id !== taxonInfo.id) {
            const pCounts = await queryInatLocal(parentInfo.id);
            if (pCounts.yCount !== null && pCounts.yCount > (inatLocalY || 0)) {
              inatLocalM = pCounts.mCount;
              inatLocalY = pCounts.yCount;
              inatGlobal = pCounts.gCount ?? inatGlobal;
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
        // other sources still cover us!
      }
    })();

    const gbifTask = (async () => {
      if (!gbifInfo?.key) return;
      const gLoc = await queryGbifLocal(gbifInfo.key);
      gbifLocalY = gLoc.yCount;
      gbifLocalM = gLoc.mCount;
      if (parentBinomial && (gbifLocalY === null || gbifLocalY < 5)) {
        const pGbif = await resolveGbifTaxon(parentBinomial, "");
        if (pGbif?.key && pGbif.key !== gbifInfo.key) {
          const pLoc = await queryGbifLocal(pGbif.key);
          if (pLoc.yCount !== null && pLoc.yCount > (gbifLocalY || 0)) {
            gbifLocalY = pLoc.yCount;
            gbifLocalM = pLoc.mCount;
            gbifGlobal = Math.max(gbifGlobal || 0, pGbif.count || 0);
            usedParentSpecies = true;
          }
        }
      }
    })();

    const obisTask = (async () => {
      // Only query local marine polygon if OBIS actually knows this species has marine records!
      if (!obisGlobal || obisGlobal <= 0) return;
      obisLocalY = await queryObisLocal(sciClean);
    })();

    const [weather] = await Promise.all([weatherPromise, inatTask, gbifTask, obisTask]);

    // Combine multi-source local & global abundance using max across databases (avoids under-counting from any single app!)
    const localYVals = [inatLocalY, gbifLocalY, obisLocalY].filter((v) => v !== null && Number.isFinite(v));
    const localMVals = [inatLocalM, gbifLocalM].filter((v) => v !== null && Number.isFinite(v));
    const globalVals = [inatGlobal, gbifGlobal, obisGlobal].filter((v) => v !== null && Number.isFinite(v));

    const localYearCount = localYVals.length ? Math.max(...localYVals) : null;
    const localMonthCount = localMVals.length ? Math.max(...localMVals) : null;
    const globalCount = globalVals.length ? Math.max(...globalVals) : null;
    const activeSources = [];
    if (inatLocalY !== null) activeSources.push("iNat");
    if (gbifLocalY !== null) activeSources.push("GBIF/eBird");
    if (obisLocalY !== null && obisGlobal > 0) activeSources.push("OBIS");
    const densityPer1kKm2 = localYearCount !== null ? (localYearCount / (areaKm2 / 1000)) : null;

    // 1. Multi-Source Local Density & Scarcity (0–28 pts) — yr-round (65%) + monthly (35%)
    let placePts = 12;
    let placeNote = "Offline / all biodiversity lookups unavailable — estimated from species profile.";
    if (localYearCount !== null) {
      const yPts = localYearCount === 0 ? 28 : localYearCount <= 5 ? 25 : localYearCount <= 25 ? 21 : localYearCount <= 80 ? 17 : localYearCount <= 220 ? 12 : localYearCount <= 600 ? 7 : localYearCount <= 2000 ? 3 : 1;
      const effM = localMonthCount !== null ? localMonthCount : Math.round(localYearCount / 12);
      const mPts = effM === 0 ? 28 : effM <= 2 ? 23 : effM <= 8 ? 18 : effM <= 30 ? 13 : effM <= 100 ? 8 : effM <= 350 ? 3 : 1;
      placePts = Math.round(yPts * 0.65 + mPts * 0.35);
      const srcBits = [];
      if (inatLocalY !== null) srcBits.push(`iNat ${inatLocalM ?? "?"}/${inatLocalY}`);
      if (gbifLocalY !== null) srcBits.push(`GBIF ${gbifLocalM ?? "?"}/${gbifLocalY}`);
      if (obisLocalY !== null && obisGlobal > 0) srcBits.push(`OBIS ${obisLocalY}`);
      placeNote = `~${densityPer1kKm2.toFixed(1)} rec/1,000 km² (${srcBits.join(" • ")} in ${MONTH_NAMES[month - 1]}/yr)`;
      if (usedParentSpecies && parentBinomial) placeNote += ` [parent: ${parentBinomial}]`;
    }

    // 2. Multi-Source Global Population / Abundance (0–14 pts)
    let globalPts = 4;
    let globalNote = "Global abundance estimated";
    if (globalCount !== null) {
      if (globalCount < 1000) globalPts = 14;
      else if (globalCount < 5000) globalPts = 12;
      else if (globalCount < 20000) globalPts = 9;
      else if (globalCount < 75000) globalPts = 6;
      else if (globalCount < 250000) globalPts = 3;
      else if (globalCount < 1000000) globalPts = 1;
      else globalPts = 0;
      const gBits = [];
      if (inatGlobal !== null) gBits.push(`iNat ${inatGlobal.toLocaleString()}`);
      if (gbifGlobal !== null) gBits.push(`GBIF ${gbifGlobal.toLocaleString()}`);
      if (obisGlobal !== null && obisGlobal > 0) gBits.push(`OBIS ${obisGlobal.toLocaleString()}`);
      globalNote = `${gBits.join(" • ")} global (+${globalPts} rarity)`;
    }

    // 3. Time of Year / Off-Season Bonus (0–10 pts)
    let seasonPts = 0;
    let seasonNote = "Peak / typical season";
    if (localYearCount !== null && localMonthCount !== null) {
      if (localYearCount === 0) {
        seasonPts = 10;
        seasonNote = "Zero local records across sources — potential vagrant (+10)!";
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

    // 8. Real-World Population / Observer-Bias Adjustment & Density Caps (prevents common pests/slugs from getting fake vagrant scores!)
    const popAdj = computePopulationBiasAdjust(sighting);
    const effPlacePts = Math.min(placePts, popAdj.capPlace);
    const effGlobalPts = Math.min(globalPts, popAdj.capGlobal);
    const effSeasonPts = Math.min(seasonPts, popAdj.capSeason);
    const popPts = popAdj.pts;
    const popNote = popAdj.note;

    // 9. Life-Stage × Season Bonus (e.g., winter duckling / hatchling / caterpillar scores higher even when adults are common!)
    const ageSeason = computeAgeSeasonBonus(sighting, month, lat, popAdj);
    const ageSeasonPts = ageSeason.pts;
    const ageSeasonNote = ageSeason.note;
    const detectedStage = ageSeason.stage;

    const rawTotal = effPlacePts + effGlobalPts + effSeasonPts + timePts + weatherPts + difficultyPts + consPts + popPts + ageSeasonPts;
    const totalScore = Math.max(0, Math.min(popAdj.maxScore, Math.round(rawTotal)));
    const meta = getRarityTier(totalScore);

    const rarity = {
      v: 6,
      score: totalScore,
      tier: meta.tier,
      badgeClass: meta.badgeClass,
      color: meta.color,
      taxonId: taxonInfo?.id || null,
      gbifKey: gbifInfo?.key || null,
      localMonthCount,
      localYearCount,
      globalCount,
      densityPer1kKm2: densityPer1kKm2 !== null ? Number(densityPer1kKm2.toFixed(2)) : null,
      sources: {
        active: activeSources,
        inatLocalM,
        inatLocalY,
        inatGlobal,
        gbifLocalM,
        gbifLocalY,
        gbifGlobal,
        obisLocalY,
        obisGlobal
      },
      monthName: MONTH_NAMES[month - 1],
      hourLabel,
      placePts: effPlacePts,
      globalPts: effGlobalPts,
      seasonPts: effSeasonPts,
      timePts,
      weatherPts,
      difficultyPts,
      consPts,
      popPts,
      ageSeasonPts,
      detectedStage,
      placeNote,
      globalNote,
      seasonNote,
      timeNote,
      weatherNote,
      difficultyNote,
      popNote,
      ageSeasonNote,
      computedAt: new Date().toISOString()
    };

    if (localYearCount !== null) {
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
