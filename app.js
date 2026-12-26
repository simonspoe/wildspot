/* ==========================================================================
   WildSpot — Main Application Logic
   ========================================================================== */

(() => {
  "use strict";

  const DATA = window.WILDSPOT_DATA;
  const ECO = window.WILDSPOT_ECO;
  const AI = window.WILDSPOT_AI;
  const CLOUD = window.WILDSPOT_CLOUD;
  const FRIENDS = window.WILDSPOT_FRIENDS;
  const SOUNDSCAPE = window.WILDSPOT_SOUNDSCAPE;
  const RECORDS = window.WILDSPOT_RECORDS || null;
  const HEALTH = window.WILDSPOT_HEALTH || null;
  const {
    STORAGE_KEYS,
    DEFAULT_LOCATION,
    CONSERVATION_META,
    CONDITION_OPTIONS,
    TAXON_RANKS,
    PRELOADED_SIGHTINGS,
    LOCAL_SPECIES_DB,
    GLOBAL_SPECIES_COUNTS,
    RANK_FALLBACK_COUNTS,
    CITY_COORDS,
    SIMULATED_NEARBY_POOL,
    getGroupIcon
  } = DATA;

  // ---------- Application State ----------
  const state = {
    sightings: [],
    viewMode: "cards", // "cards" | "table"
    selectedTaxonFilter: null, // { rank, value } | null
    taxonomyRankTab: "all",
    trophyRankTab: "all",
    alertPrefs: {
      enabled: true,
      mode: "in_app", // "off" | "in_app" (default) | "device"
      deviceEnabled: false, // STRICTLY OFF BY DEFAULT — user must opt in!
      friendCats: { sighting: true, badge: true, star: true, wishlist: true, message: true, social: true },
      rankings: { CR: true, EN: true, VU: true, NT: true, LC: false, INV: true, DD: false }
    },
    alertFeed: [],
    unreadAlerts: 0,
    geocodeCache: {},
    pendingGeocodes: new Set(),
    currentPhotoDataUrl: "",
    currentCoordSource: "",
    mapFilters: {
      kingdom: "all",
      phylum: "all",
      taxClass: "all",
      order: "all",
      group: "all",
      family: "all",
      genus: "all",
      deadlinePreset: "all", // "all" | "1" | "7" | "30" | "90" | "365" | "custom"
      deadlineDate: "", // YYYY-MM-DD
      pinSort: "newest" // "newest" | "oldest" | "rank" | "name"
    },
    lastAutoLookupKey: "",
    autoScoredRank: false,
    backupSavedTimer: null
  };

  let map = null;
  let markersLayer = null;
  let rangeTileLayer = null;
  let migrationLayer = null;
  let encycMiniMap = null;
  let rangeLayerEnabled = false;
  let migrationLayerEnabled = false;
  let showFriendsOnMap = true;
  let ecoSelectedSpeciesKey = "";
  let rarityRefreshInFlight = false;
  let pinPickerMap = null;
  let pinPickerMarker = null;
  let searchAbortController = null;
  let searchDebounceTimer = null;
  let lastDeletedBackup = null;
  let lastFittedOnce = false;
  let activeDragState = null; // { sightingId, marker, lat, lng }
  let inatLookupAbortController = null;
  let aiAbortController = null;
  let aiContext = {
    photoDataUrl: "",
    location: "",
    datetime: "",
    notes: "",
    sourceMode: "standalone", // "standalone" | "logForm" | "card"
    sightingId: "",
    selectedTags: new Set(),
    lastResult: null,
    lastCandidates: [],
    pendingExif: null
  };

  // ---------- DOM Helper ----------
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function nowDatetimeLocal() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatDisplayDate(iso) {
    if (!iso) return "Unknown date";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function generateId() {
    return `ws-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function getConditionMeta(val) {
    return CONDITION_OPTIONS.find((c) => c.value === val) || { value: "other_sign", label: val || "Other", fullLabel: val || "Other Sign", badgeClass: "badge-sign" };
  }

  function getConservationMeta(code) {
    const key = String(code || "DD").toUpperCase();
    return CONSERVATION_META[key] || CONSERVATION_META.DD;
  }

  function formatPct(pct) {
    if (pct >= 100) return "100%";
    if (pct >= 10) return `${pct.toFixed(1)}%`;
    if (pct >= 1) return `${pct.toFixed(2)}%`;
    if (pct >= 0.01) return `${pct.toFixed(2)}%`;
    if (pct > 0) return "<0.01%";
    return "0%";
  }

  function getApproxSpeciesTotal(rankKey, value) {
    if (!value) return RANK_FALLBACK_COUNTS[rankKey] || 100;
    if (GLOBAL_SPECIES_COUNTS[value]) return GLOBAL_SPECIES_COUNTS[value];
    const matchKey = Object.keys(GLOBAL_SPECIES_COUNTS).find((k) => k.toLowerCase() === value.toLowerCase());
    if (matchKey) return GLOBAL_SPECIES_COUNTS[matchKey];
    return RANK_FALLBACK_COUNTS[rankKey] || 100;
  }

  // ---------- Toast Notification System (no alert/confirm) ----------
  function showToast(title, message = "", type = "success", options = {}) {
    const container = $("toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;

    const body = document.createElement("div");
    body.className = "toast-body";
    const tEl = document.createElement("div");
    tEl.className = "toast-title";
    tEl.textContent = title;
    body.appendChild(tEl);

    if (message) {
      const mEl = document.createElement("div");
      mEl.className = "toast-msg";
      mEl.textContent = message;
      body.appendChild(mEl);
    }

    toast.appendChild(body);

    if (options.actionLabel && typeof options.onAction === "function") {
      const actBtn = document.createElement("button");
      actBtn.type = "button";
      actBtn.className = "toast-action";
      actBtn.textContent = options.actionLabel;
      actBtn.addEventListener("click", () => {
        options.onAction();
        toast.remove();
      });
      toast.appendChild(actBtn);
    }

    container.appendChild(toast);

    const duration = options.duration || 4200;
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(16px)";
      toast.style.transition = "opacity 0.2s, transform 0.2s";
      setTimeout(() => toast.remove(), 220);
    }, duration);
  }

  // ---------- Persistence & Pre-Loaded Merging ----------
  const DISMISSED_SEEDS_KEY = "wildspot_dismissed_seeds_v1";
  const SEED_IDS = new Set(PRELOADED_SIGHTINGS.map((s) => s.id));

  function getDismissedSeeds() {
    try {
      const raw = JSON.parse(localStorage.getItem(DISMISSED_SEEDS_KEY) || "[]");
      return new Set(Array.isArray(raw) ? raw : []);
    } catch {
      return new Set();
    }
  }

  function saveDismissedSeeds(set) {
    try {
      localStorage.setItem(DISMISSED_SEEDS_KEY, JSON.stringify(Array.from(set)));
    } catch {
      // ignore
    }
    if (typeof schedulePrefsCloudSync === "function") schedulePrefsCloudSync();
  }

  function speciesIdentityKey(s) {
    return String(s.scientificName || s.commonName || "").trim().toLowerCase();
  }

  function isMilkweedAssassinBug(s) {
    const common = String(s.commonName || "").trim().toLowerCase();
    const sci = String(s.scientificName || "").trim().toLowerCase();
    return sci === "zelus longipes" || common === "milkweed assassin bug";
  }

  const KNOWN_SEED_IDS = new Set([
    "seed-red-shouldered-hawk",
    "seed-milkweed-assassin-bug",
    ...PRELOADED_SIGHTINGS.map((s) => s.id)
  ]);

  function mergeWithPreloaded(records) {
    const dismissed = getDismissedSeeds();
    let list = Array.isArray(records) ? records.map(normalizeSighting) : [];
    const beforeLen = list.length;

    // Never auto-inject starter sightings for new users or friends.
    // Also clean up any photoless legacy auto-seeded records while ALWAYS keeping any sighting that has a photo!
    list = list.filter((s) => {
      if (KNOWN_SEED_IDS.has(s.id) && !s.photo) {
        dismissed.add(s.id);
        return false;
      }
      if (isMilkweedAssassinBug(s) && !s.photo) {
        dismissed.add("seed-milkweed-assassin-bug");
        return false;
      }
      return true;
    });

    if (list.length !== beforeLen) {
      saveDismissedSeeds(dismissed);
    }
    return list;
  }

  function normalizeSighting(s) {
    return {
      id: String(s.id || generateId()),
      commonName: String(s.commonName || "Unknown Species").trim(),
      scientificName: String(s.scientificName || "").trim(),
      kingdom: String(s.kingdom || "").trim(),
      phylum: String(s.phylum || "").trim(),
      taxClass: String(s.taxClass || "").trim(),
      order: String(s.order || "").trim(),
      group: String(s.group || "").trim(),
      family: String(s.family || "").trim(),
      genus: String(s.genus || "").trim(),
      location: String(s.location || DEFAULT_LOCATION).trim() || DEFAULT_LOCATION,
      lat: Number.isFinite(Number(s.lat)) && s.lat !== "" && s.lat !== null && s.lat !== undefined ? Number(s.lat) : null,
      lng: Number.isFinite(Number(s.lng)) && s.lng !== "" && s.lng !== null && s.lng !== undefined ? Number(s.lng) : null,
      coordSource: typeof s.coordSource === "string" ? s.coordSource : "",
      datetime: String(s.datetime || nowDatetimeLocal()).trim(),
      notes: String(s.notes || "").trim(),
      origin: s.origin === "domestic" ? "domestic" : "wild",
      condition: CONDITION_OPTIONS.some((c) => c.value === s.condition) ? s.condition : "alive",
      variant: typeof s.variant === "string" && s.variant ? s.variant : "standard",
      conservation: CONSERVATION_META[String(s.conservation || "").toUpperCase()]
        ? String(s.conservation).toUpperCase()
        : "DD",
      status: ["native", "invasive", "domestic"].includes(s.status) ? s.status : "native",
      photo: typeof s.photo === "string" ? s.photo : "",
      videoPath: typeof s.videoPath === "string" ? s.videoPath : (typeof s.video_path === "string" ? s.video_path : ""),
      audioPath: typeof s.audioPath === "string" ? s.audioPath : (typeof s.audio_path === "string" ? s.audio_path : ""),
      rarity: s.rarity && typeof s.rarity === "object" ? s.rarity : null,
      updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : (typeof s.updated_at === "string" ? s.updated_at : "")
    };
  }

  function loadAllStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.sightings);
      const parsed = raw ? JSON.parse(raw) : [];
      state.sightings = mergeWithPreloaded(parsed);
    } catch {
      state.sightings = mergeWithPreloaded([]);
    }

    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_KEYS.alertPrefs) || "null");
      if (prefs && typeof prefs === "object") {
        state.alertPrefs.enabled = Boolean(prefs.enabled);
        if (["off", "in_app", "device"].includes(prefs.mode)) {
          state.alertPrefs.mode = prefs.mode;
        }
        state.alertPrefs.deviceEnabled = Boolean(prefs.deviceEnabled === true && prefs.mode === "device");
        if (prefs.friendCats && typeof prefs.friendCats === "object") {
          ["sighting", "badge", "star", "wishlist", "message", "social"].forEach((k) => {
            if (typeof prefs.friendCats[k] === "boolean") state.alertPrefs.friendCats[k] = prefs.friendCats[k];
          });
        }
        Object.keys(CONSERVATION_META).forEach((code) => {
          if (typeof prefs.rankings?.[code] === "boolean") {
            state.alertPrefs.rankings[code] = prefs.rankings[code];
          }
        });
      }
    } catch {
      // Keep defaults
    }

    try {
      const feed = JSON.parse(localStorage.getItem(STORAGE_KEYS.alertFeed) || "[]");
      state.alertFeed = Array.isArray(feed) ? feed.slice(0, 30) : [];
    } catch {
      state.alertFeed = [];
    }

    try {
      const geo = JSON.parse(localStorage.getItem(STORAGE_KEYS.geocodeCache) || "{}");
      if (geo && typeof geo === "object") state.geocodeCache = geo;
    } catch {
      state.geocodeCache = {};
    }

    try {
      const savedKey = localStorage.getItem(STORAGE_KEYS.mapKey) || "";
      if (savedKey) $("mapApiKeyInput").value = savedKey;
    } catch {
      // ignore
    }

    try {
      const savedMapFilters = JSON.parse(localStorage.getItem("wildspot_map_filters_v1") || "null");
      if (savedMapFilters && typeof savedMapFilters === "object") {
        Object.keys(state.mapFilters).forEach((k) => {
          if (typeof savedMapFilters[k] === "string") {
            state.mapFilters[k] = savedMapFilters[k];
          }
        });
      }
    } catch {
      // ignore
    }

    // Ensure initial merged state is migrated safely without bloating localStorage
    writeSlimLocalBackup(state.sightings);
  }

  // ---------- High-Capacity IndexedDB Storage (eliminates 5MB localStorage limit) ----------
  const IDB_NAME = "wildspot_idb_v1";
  const IDB_STORE = "kv";
  const IDB_SIGHTINGS_KEY = "sightings";
  let idbPromise = null;
  let idbAvailable = false;

  function openWildSpotIdb() {
    if (idbPromise) return idbPromise;
    if (typeof indexedDB === "undefined") {
      idbAvailable = false;
      return Promise.resolve(null);
    }
    idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => {
          idbAvailable = true;
          resolve(req.result);
        };
        req.onerror = () => {
          idbAvailable = false;
          resolve(null);
        };
      } catch {
        idbAvailable = false;
        resolve(null);
      }
    });
    return idbPromise;
  }

  async function idbSaveSightings(list) {
    const db = await openWildSpotIdb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(list, IDB_SIGHTINGS_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async function idbLoadSightings() {
    const db = await openWildSpotIdb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(IDB_SIGHTINGS_KEY);
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  function writeSlimLocalBackup(list) {
    // Only keep full JSON in localStorage if comfortably under ~1.8 MB; otherwise store metadata-only
    // so photos NEVER trigger QuotaExceededError and auth/cache keys always have room.
    try {
      const full = JSON.stringify(list);
      if (full.length <= 1800000) {
        localStorage.setItem(STORAGE_KEYS.sightings, full);
        return "full";
      }
    } catch {
      // fall through to slim metadata backup
    }
    try {
      const slim = list.map((s) => ({ ...s, photo: "" }));
      localStorage.setItem(STORAGE_KEYS.sightings, JSON.stringify(slim));
      return "slim";
    } catch {
      // If localStorage is still tight, remove old sightings copy so IndexedDB carries the full dataset
      try { localStorage.removeItem(STORAGE_KEYS.sightings); } catch {}
      return "idb-only";
    }
  }

  function estimateTotalLocalStorageBytes() {
    let total = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || "";
        const v = localStorage.getItem(k) || "";
        total += k.length + v.length;
      }
    } catch {}
    return total;
  }

  function estimateSightingsPhotoBytes(list) {
    return (list || []).reduce((sum, s) => sum + (typeof s.photo === "string" ? s.photo.length : 0), 0);
  }

  function saveSightings(showSavedIndicator = true) {
    // 1. Always save full sightings + photos into high-capacity IndexedDB
    const idbOkPromise = idbSaveSightings(state.sightings);

    // 2. Keep a tiny safe fallback in localStorage (auto-strips photos past 1.8 MB so quota never hits!)
    const mode = writeSlimLocalBackup(state.sightings);

    if (showSavedIndicator) flashBackupSaved();

    idbOkPromise.then((savedIdb) => {
      if (!savedIdb && mode === "idb-only") {
        showToast("Storage Limit Reached", "Browser blocked both IndexedDB and localStorage. Download a JSON backup or click Optimize Photos.", "error", { duration: 6500 });
      }
    });
    return true;
  }

  async function hydrateSightingsFromIdb() {
    const idbRows = await idbLoadSightings();
    if (idbRows && idbRows.length) {
      // Merge so photos stored in IndexedDB populate any slim localStorage rows without losing newer items
      const byId = new Map();
      state.sightings.forEach((s) => byId.set(s.id, s));
      idbRows.forEach((raw) => {
        const norm = normalizeSighting(raw);
        if (!norm.id) return;
        const existing = byId.get(norm.id);
        if (!existing) {
          byId.set(norm.id, norm);
        } else if (!existing.photo && norm.photo) {
          byId.set(norm.id, { ...existing, photo: norm.photo });
        }
      });
      state.sightings = mergeWithPreloaded(Array.from(byId.values()));
      writeSlimLocalBackup(state.sightings);
      renderAll();
    } else if (state.sightings.length) {
      // First-time seamless migration: move existing localStorage sightings & photos into IndexedDB!
      const saved = await idbSaveSightings(state.sightings);
      if (saved) writeSlimLocalBackup(state.sightings);
    }
  }

  function flashBackupSaved() {
    const pill = $("backupStatusPill");
    const text = $("backupStatusText");
    text.textContent = "Local Backup Saved";
    pill.classList.add("saved");
    clearTimeout(state.backupSavedTimer);
    state.backupSavedTimer = setTimeout(() => {
      pill.classList.remove("saved");
      text.textContent = "Local Backup Ready";
    }, 3000);
  }

  function saveAlertPrefs() {
    try {
      localStorage.setItem(STORAGE_KEYS.alertPrefs, JSON.stringify(state.alertPrefs));
    } catch {
      // ignore
    }
    if (typeof schedulePrefsCloudSync === "function") schedulePrefsCloudSync();
  }

  function saveAlertFeed() {
    try {
      localStorage.setItem(STORAGE_KEYS.alertFeed, JSON.stringify(state.alertFeed.slice(0, 30)));
    } catch {
      // ignore
    }
  }

  function saveGeocodeCache() {
    try {
      localStorage.setItem(STORAGE_KEYS.geocodeCache, JSON.stringify(state.geocodeCache));
    } catch {
      // ignore
    }
  }

  function saveMapFilters() {
    try {
      localStorage.setItem("wildspot_map_filters_v1", JSON.stringify(state.mapFilters));
    } catch {
      // ignore
    }
    if (typeof schedulePrefsCloudSync === "function") schedulePrefsCloudSync();
  }

  const RANK_SEVERITY = { CR: 0, EN: 1, VU: 2, NT: 3, INV: 4, LC: 5, DD: 6 };

  const MAP_RANK_DEFAULT_LABELS = {
    kingdom: "All Kingdoms",
    phylum: "All Phyla",
    taxClass: "All Classes",
    order: "All Orders",
    group: "All Groups",
    family: "All Families",
    genus: "All Genera"
  };

  function getMapCutoffTimestamp() {
    const preset = state.mapFilters.deadlinePreset;
    if (preset === "all") return null;
    if (preset === "custom") {
      if (!state.mapFilters.deadlineDate) return null;
      const d = new Date(`${state.mapFilters.deadlineDate}T00:00:00`);
      return Number.isNaN(d.getTime()) ? null : d.getTime();
    }
    const days = Number(preset);
    if (!Number.isFinite(days) || days <= 0) return null;
    return Date.now() - days * 86400000;
  }

  function hasActiveMapFilters() {
    const f = state.mapFilters;
    return (
      TAXON_RANKS.some((r) => f[r.key] !== "all") ||
      (f.deadlinePreset !== "all" && (f.deadlinePreset !== "custom" || Boolean(f.deadlineDate)))
    );
  }

  function applyMapFilters(baseSightings) {
    const f = state.mapFilters;
    const cutoffTs = getMapCutoffTimestamp();
    let hiddenOld = 0;

    // 1. Taxonomic filters
    const taxFiltered = baseSightings.filter((s) =>
      TAXON_RANKS.every(({ key }) => {
        const selected = f[key];
        if (!selected || selected === "all") return true;
        return String(s[key] || "").trim().toLowerCase() === selected.toLowerCase();
      })
    );

    // 2. Date cutoff / custom deadline ("hide older than cutoff")
    const dateFiltered = cutoffTs === null
      ? taxFiltered
      : taxFiltered.filter((s) => {
          const ts = new Date(s.datetime).getTime();
          if (Number.isNaN(ts)) return true;
          if (ts < cutoffTs) {
            hiddenOld++;
            return false;
          }
          return true;
        });

    // 3. Pin drawing / stacking order (Leaflet draws later items on top!)
    const sorted = [...dateFiltered].sort((a, b) => {
      if (f.pinSort === "oldest") {
        // Draw newest first so oldest ends up ON TOP
        return String(b.datetime || "").localeCompare(String(a.datetime || ""));
      }
      if (f.pinSort === "rank") {
        // Draw DD/LC first so CR/EN ends up ON TOP
        const ra = RANK_SEVERITY[a.conservation] ?? 99;
        const rb = RANK_SEVERITY[b.conservation] ?? 99;
        return rb - ra;
      }
      if (f.pinSort === "name") {
        return String(b.commonName || "").localeCompare(String(a.commonName || ""));
      }
      // Default: "newest" -> draw oldest first so newest ends up ON TOP
      return String(a.datetime || "").localeCompare(String(b.datetime || ""));
    });

    return { items: sorted, totalTaxMatched: taxFiltered.length, hiddenOld };
  }

  function populateMapFilterControls(baseSightings) {
    const f = state.mapFilters;

    TAXON_RANKS.forEach(({ key }) => {
      const sel = document.querySelector(`[data-map-rank="${key}"]`);
      if (!sel) return;

      // Cascade options based on all OTHER active taxonomic dropdowns
      const matchingPool = baseSightings.filter((s) =>
        TAXON_RANKS.every((other) => {
          if (other.key === key) return true;
          const val = f[other.key];
          if (!val || val === "all") return true;
          return String(s[other.key] || "").trim().toLowerCase() === val.toLowerCase();
        })
      );

      const counts = new Map();
      matchingPool.forEach((s) => {
        const val = String(s[key] || "").trim();
        if (!val) return;
        counts.set(val, (counts.get(val) || 0) + 1);
      });

      // Keep currently selected value visible even if count drops to 0
      if (f[key] !== "all" && !Array.from(counts.keys()).some((k) => k.toLowerCase() === f[key].toLowerCase())) {
        counts.set(f[key], 0);
      }

      const sortedVals = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
      const opts = [`<option value="all">${MAP_RANK_DEFAULT_LABELS[key]}</option>`];
      sortedVals.forEach(([name, count]) => {
        const selectedAttr = name.toLowerCase() === f[key].toLowerCase() ? " selected" : "";
        opts.push(`<option value="${escapeHtml(name)}"${selectedAttr}>${escapeHtml(name)} (${count})</option>`);
      });

      sel.innerHTML = opts.join("");
      sel.classList.toggle("active-filter", f[key] !== "all");
    });

    // Deadline controls
    $("mapDeadlinePreset").value = f.deadlinePreset;
    $("mapDeadlinePreset").classList.toggle("active-filter", f.deadlinePreset !== "all");
    $("mapCustomDateWrap").classList.toggle("hidden", f.deadlinePreset !== "custom");
    $("mapDeadlineDate").value = f.deadlineDate || "";
    $("mapDeadlineDate").classList.toggle("active-filter", f.deadlinePreset === "custom" && Boolean(f.deadlineDate));
    $("mapPinSort").value = f.pinSort || "newest";
    $("resetMapFiltersBtn").classList.toggle("hidden", !hasActiveMapFilters());
  }

  function resetMapFilters() {
    state.mapFilters = {
      kingdom: "all",
      phylum: "all",
      taxClass: "all",
      order: "all",
      group: "all",
      family: "all",
      genus: "all",
      deadlinePreset: "all",
      deadlineDate: "",
      pinSort: state.mapFilters.pinSort || "newest"
    };
    saveMapFilters();
    renderFeedAndMap();
    fitMapToBounds();
  }

  // ---------- Conservation Ranking Auto-Score Engine ----------
  function scoreConservationFromTaxon(taxon) {
    if (!taxon) return "DD";

    // Check if invasive / introduced
    const est = taxon.establishment_means;
    if (
      est === "introduced" ||
      (est && typeof est === "object" && String(est.establishment_means || "").toLowerCase() === "introduced") ||
      taxon.introduced === true
    ) {
      return "INV";
    }

    const cs = taxon.conservation_status || taxon.conservation_statuses?.[0];
    if (cs) {
      const code = String(cs.status || cs.code || "").toUpperCase().trim();
      const iucn = Number(cs.iucn);
      if (iucn === 60 || ["CR", "CE", "CRITICALLY ENDANGERED"].includes(code)) return "CR";
      if (iucn === 50 || ["EN", "E", "FE", "SE", "ENDANGERED"].includes(code)) return "EN";
      if (iucn === 40 || ["VU", "V", "T", "FT", "ST", "VULNERABLE", "THREATENED"].includes(code)) return "VU";
      if (iucn === 30 || ["NT", "LR/NT", "NEAR THREATENED"].includes(code)) return "NT";
      if (iucn === 20 || ["LC", "LR/LC", "LEAST CONCERN", "S5", "G5"].includes(code)) return "LC";
      if (iucn === 10 || ["DD", "DATA DEFICIENT"].includes(code)) return "DD";
      if (code.startsWith("G4") || code.startsWith("S4")) return "LC";
      if (code.startsWith("G3") || code.startsWith("S3")) return "NT";
      if (code.startsWith("G2") || code.startsWith("S2")) return "VU";
      if (code.startsWith("G1") || code.startsWith("S1")) return "CR";
    }

    return "DD";
  }

  function mapIconicGroup(iconicName, taxClass) {
    const map = {
      Aves: "Birds",
      Mammalia: "Mammals",
      Reptilia: "Reptiles",
      Amphibia: "Amphibians",
      Actinopterygii: "Fish",
      Insecta: "Insects",
      Arachnida: "Arachnids",
      Mollusca: "Mollusks",
      Plantae: "Plants",
      Fungi: "Fungi",
      Animalia: "Animals",
      Protozoa: "Protozoa",
      Chromista: "Chromista"
    };
    if (iconicName && map[iconicName]) return map[iconicName];
    if (taxClass && map[taxClass]) return map[taxClass];
    if (taxClass === "Elasmobranchii") return "Fish";
    if (taxClass === "Magnoliopsida" || taxClass === "Liliopsida") return "Plants";
    return iconicName || taxClass || "";
  }

  function extractTaxonomyFromInat(taxon) {
    const ancestors = Array.isArray(taxon.ancestors) ? taxon.ancestors : [];
    const byRank = {};
    ancestors.forEach((a) => {
      if (a && a.rank && a.name) byRank[a.rank] = a.name;
    });
    if (taxon.rank && taxon.name) byRank[taxon.rank] = taxon.name;

    const sciName = taxon.name || "";
    const genusFromSci = sciName.includes(" ") ? sciName.split(/\s+/)[0] : "";

    const taxClass = byRank.class || "";
    return {
      commonName: taxon.preferred_common_name || taxon.english_common_name || taxon.name || "",
      scientificName: sciName,
      kingdom: byRank.kingdom || "",
      phylum: byRank.phylum || "",
      taxClass,
      order: byRank.order || "",
      group: mapIconicGroup(taxon.iconic_taxon_name, taxClass),
      family: byRank.family || "",
      genus: byRank.genus || genusFromSci,
      conservation: scoreConservationFromTaxon(taxon),
      status: scoreConservationFromTaxon(taxon) === "INV" ? "invasive" : "native",
      origin: "wild"
    };
  }

  async function fetchFullInatTaxon(id) {
    const res = await fetch(`https://api.inaturalist.org/v1/taxa/${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error("Failed to fetch taxon details");
    const json = await res.json();
    return json.results?.[0] || null;
  }

  // ---------- Universal Species Search (Local + iNaturalist API) ----------
  function searchLocalDb(query) {
    const q = query.trim().toLowerCase();
    if (!q) return LOCAL_SPECIES_DB.slice(0, 8);
    return LOCAL_SPECIES_DB.filter((s) =>
      s.commonName.toLowerCase().includes(q) ||
      s.scientificName.toLowerCase().includes(q) ||
      s.group.toLowerCase().includes(q) ||
      s.family.toLowerCase().includes(q)
    );
  }

  function renderSearchDropdown(query, localResults, inatResults, loadingInat, inatError) {
    const dd = $("globalSearchDropdown");
    const input = $("globalSearchInput");

    const parts = [];

    if (localResults.length) {
      parts.push(`<div class="search-group-label"><span>Florida Panhandle Quick DB</span><span>${localResults.length}</span></div>`);
      localResults.forEach((s, idx) => {
        const cm = getConservationMeta(s.conservation);
        parts.push(`
          <button type="button" class="search-item" role="option" data-search-source="local" data-search-idx="${idx}">
            <img class="search-thumb" src="${escapeHtml(s.thumb)}" alt="" />
            <div class="search-item-meta">
              <div class="search-item-common">${escapeHtml(s.commonName)}</div>
              <div class="search-item-sci">${escapeHtml(s.scientificName)}</div>
            </div>
            <span class="badge ${cm.badgeClass}">${cm.code}</span>
          </button>
        `);
      });
    }

    if (query.trim().length >= 2) {
      const statusLabel = loadingInat ? "Searching..." : inatError ? "Offline" : `${inatResults.length}`;
      parts.push(`<div class="search-group-label"><span>iNaturalist Global Taxa</span><span>${statusLabel}</span></div>`);

      if (loadingInat && !inatResults.length) {
        parts.push(`<div class="search-empty-row">Querying all described species on iNaturalist...</div>`);
      } else if (inatError && !inatResults.length) {
        parts.push(`<div class="search-empty-row">iNaturalist search unavailable right now. Local results shown above.</div>`);
      } else if (inatResults.length) {
        inatResults.forEach((t, idx) => {
          const common = t.preferred_common_name || t.name || "Unknown";
          const sci = t.name || "";
          const score = scoreConservationFromTaxon(t);
          const cm = getConservationMeta(score);
          const fallbackThumb = getGroupIcon(t.iconic_taxon_name, "");
          const thumb = t.default_photo?.square_url || fallbackThumb;
          parts.push(`
            <button type="button" class="search-item" role="option" data-search-source="inat" data-search-idx="${idx}">
              <img class="search-thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" data-fallback="${escapeHtml(fallbackThumb)}" />
              <div class="search-item-meta">
                <div class="search-item-common">${escapeHtml(common)}</div>
                <div class="search-item-sci">${escapeHtml(sci)}</div>
              </div>
              <span class="badge ${cm.badgeClass}">${cm.code}</span>
            </button>
          `);
        });
      } else if (!loadingInat) {
        parts.push(`<div class="search-empty-row">No species found on iNaturalist for "${escapeHtml(query)}".</div>`);
      }
    } else if (!localResults.length) {
      parts.push(`<div class="search-empty-row">Type at least 2 characters to search all described species.</div>`);
    }

    dd.innerHTML = parts.join("");
    dd.classList.remove("hidden");
    input.setAttribute("aria-expanded", "true");

    // Image error fallback
    dd.querySelectorAll("img[data-fallback]").forEach((img) => {
      img.addEventListener("error", () => {
        if (img.dataset.fallback && img.src !== img.dataset.fallback) {
          img.src = img.dataset.fallback;
        }
      }, { once: true });
    });

    // Click handlers
    dd.querySelectorAll(".search-item").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const src = btn.dataset.searchSource;
        const idx = Number(btn.dataset.searchIdx);
        closeSearchDropdown();

        if (src === "local") {
          const species = localResults[idx];
          if (species) openLogModalWithPrefill(species, true);
        } else if (src === "inat") {
          const taxon = inatResults[idx];
          if (!taxon) return;
          const initial = extractTaxonomyFromInat(taxon);
          openLogModalWithPrefill(initial, true);

          // Fetch full ancestor chain to guarantee Kingdom -> Genus populated
          try {
            setLookupStatus("Loading full taxonomic hierarchy from iNaturalist...", "info");
            const fullTaxon = await fetchFullInatTaxon(taxon.id);
            if (fullTaxon) {
              const enriched = extractTaxonomyFromInat(fullTaxon);
              applyTaxonomyFields(enriched, true);
              setLookupStatus("Full taxonomy & conservation ranking auto-filled from iNaturalist.", "success");
            }
          } catch {
            setLookupStatus("Partial taxonomy filled (could not fetch full ancestors).", "warn");
          }
        }
      });
    });
  }

  function closeSearchDropdown() {
    $("globalSearchDropdown").classList.add("hidden");
    $("globalSearchInput").setAttribute("aria-expanded", "false");
  }

  function handleGlobalSearchInput() {
    const input = $("globalSearchInput");
    const q = input.value;
    $("globalSearchClear").classList.toggle("hidden", !q);

    const localResults = searchLocalDb(q);

    if (searchAbortController) {
      searchAbortController.abort();
      searchAbortController = null;
    }
    clearTimeout(searchDebounceTimer);

    if (q.trim().length < 2) {
      renderSearchDropdown(q, localResults, [], false, false);
      return;
    }

    renderSearchDropdown(q, localResults, [], true, false);

    searchDebounceTimer = setTimeout(async () => {
      const controller = new AbortController();
      searchAbortController = controller;
      try {
        const url = `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(q.trim())}&rank=species,subspecies&per_page=10&is_active=true`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error("API error");
        const data = await res.json();
        const inatResults = Array.isArray(data.results) ? data.results : [];
        if (input.value === q) {
          renderSearchDropdown(q, localResults, inatResults, false, false);
        }
      } catch (err) {
        if (err.name === "AbortError") return;
        if (input.value === q) {
          renderSearchDropdown(q, localResults, [], false, true);
        }
      }
    }, 280);
  }

  // ---------- Condition Quick-Select Pills ----------
  function buildConditionPills() {
    const wrap = $("conditionPills");
    wrap.innerHTML = CONDITION_OPTIONS.map((opt) =>
      `<button type="button" class="cond-pill" data-condition="${opt.value}" title="${escapeHtml(opt.fullLabel)}">${escapeHtml(opt.label)}</button>`
    ).join("");

    wrap.querySelectorAll(".cond-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        setConditionValue(pill.dataset.condition);
      });
    });
  }

  function setConditionValue(val) {
    $("inputCondition").value = val;
    $("conditionPills").querySelectorAll(".cond-pill").forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.condition === val);
    });
  }

  // ---------- Log / Edit Sighting Modal ----------
  function setLookupStatus(msg, variant = "info") {
    const bar = $("lookupStatusBar");
    if (!msg) {
      bar.classList.add("hidden");
      bar.textContent = "";
      return;
    }
    bar.textContent = msg;
    bar.className = `lookup-status ${variant}`;
  }

  function setAutoScoredBadge(mode) {
    // mode: "auto" | "manual" | "hidden"
    const badge = $("autoScoredBadge");
    if (mode === "hidden") {
      badge.classList.add("hidden");
      state.autoScoredRank = false;
    } else if (mode === "auto") {
      badge.textContent = "AUTO-SCORED";
      badge.className = "auto-badge";
      state.autoScoredRank = true;
    } else {
      badge.textContent = "MANUAL";
      badge.className = "auto-badge manual";
      state.autoScoredRank = false;
    }
  }

  function applyTaxonomyFields(data, isAutoScored = false) {
    if (data.commonName) $("inputCommonName").value = data.commonName;
    if (data.scientificName) $("inputScientificName").value = data.scientificName;
    if (data.kingdom !== undefined) $("inputKingdom").value = data.kingdom || "";
    if (data.phylum !== undefined) $("inputPhylum").value = data.phylum || "";
    if (data.taxClass !== undefined) $("inputTaxClass").value = data.taxClass || "";
    if (data.order !== undefined) $("inputOrder").value = data.order || "";
    if (data.group !== undefined) $("inputGroup").value = data.group || "";
    if (data.family !== undefined) $("inputFamily").value = data.family || "";
    if (data.genus !== undefined) $("inputGenus").value = data.genus || "";
    if (data.conservation && CONSERVATION_META[data.conservation]) {
      $("inputConservation").value = data.conservation;
      if (isAutoScored) setAutoScoredBadge("auto");
    }
    if (data.status && ["native", "invasive", "domestic"].includes(data.status)) {
      $("inputStatus").value = data.status;
    }
    if (data.origin && ["wild", "domestic"].includes(data.origin)) {
      $("inputOrigin").value = data.origin;
    }
    state.lastAutoLookupKey = `${$("inputCommonName").value.trim().toLowerCase()}|${$("inputScientificName").value.trim().toLowerCase()}`;
  }

  function resetSightingForm() {
    $("sightingForm").reset();
    $("editingSightingId").value = "";
    $("inputLocation").value = DEFAULT_LOCATION;
    $("inputDatetime").value = nowDatetimeLocal();
    $("inputOrigin").value = "wild";
    $("inputStatus").value = "native";
    if ($("inputVariant")) $("inputVariant").value = "standard";
    $("inputConservation").value = "LC";
    clearFormCoords(false);
    hidePinPicker();
    setConditionValue("alive");
    setAutoScoredBadge("hidden");
    setLookupStatus("");
    $("manualRefGalleryWrap")?.classList.add("hidden");
    if ($("manualRefGalleryWrap")) $("manualRefGalleryWrap").innerHTML = "";
    setPhotoPreview("");
    clearVideoPreviewState();
    clearLogAudioState();
    $("exifStatusMsg").classList.add("hidden");
    $("exifStatusMsg").textContent = "";
    state.lastAutoLookupKey = "";
  }

  function openLogModalNew() {
    resetSightingForm();
    $("logModalTitle").textContent = "Log Sighting";
    $("saveSightingBtn").textContent = "Save Sighting";
    openModal("logModal");
    const formEl = $("sightingForm");
    if (formEl) formEl.scrollTop = 0;
  }

  function openLogModalWithPrefill(prefill, autoScored = true) {
    resetSightingForm();
    $("logModalTitle").textContent = "Log Sighting";
    $("saveSightingBtn").textContent = "Save Sighting";
    applyTaxonomyFields(prefill, autoScored);
    if (prefill.location) $("inputLocation").value = prefill.location;
    if (prefill.notes) $("inputNotes").value = prefill.notes;
    if ($("inputSameIndividual")) $("inputSameIndividual").checked = /\[same\s+individual\]/i.test(prefill.notes || "");
    setLookupStatus("Species pre-filled with taxonomy & auto-scored conservation ranking.", "success");
    openModal("logModal");
    const formEl = $("sightingForm");
    if (formEl) formEl.scrollTop = 0;
  }

  function openLogModalEdit(id, openPicker = false) {
    const s = state.sightings.find((item) => item.id === id);
    if (!s) return;
    resetSightingForm();
    $("logModalTitle").textContent = "Edit Sighting";
    $("saveSightingBtn").textContent = "Update Sighting";
    $("editingSightingId").value = s.id;
    $("inputCommonName").value = s.commonName;
    $("inputScientificName").value = s.scientificName;
    $("inputKingdom").value = s.kingdom;
    $("inputPhylum").value = s.phylum;
    $("inputTaxClass").value = s.taxClass;
    $("inputOrder").value = s.order;
    $("inputGroup").value = s.group;
    $("inputFamily").value = s.family;
    $("inputGenus").value = s.genus;
    $("inputLocation").value = s.location;
    if (hasValidCoords(s.lat, s.lng)) {
      setFormCoords(s.lat, s.lng, s.coordSource || "manual", false);
    } else {
      const parsed = parseCoordsString(s.location);
      if (parsed) setFormCoords(parsed[0], parsed[1], "manual", false);
    }
    $("inputDatetime").value = s.datetime;
    $("inputNotes").value = s.notes;
    if ($("inputSameIndividual")) $("inputSameIndividual").checked = /\[same\s+individual\]/i.test(s.notes || "");
    $("inputOrigin").value = s.origin;
    if ($("inputVariant")) $("inputVariant").value = s.variant || "standard";
    $("inputStatus").value = s.status;
    $("inputConservation").value = s.conservation;
    setConditionValue(s.condition);
    setPhotoPreview(s.photo || "");
    state.currentVideoPath = s.videoPath || "";
    state.currentAudioPath = s.audioPath || "";
    if (s.audioPath) {
      $("logAudioPreviewWrap")?.classList.remove("hidden");
      if (CLOUD?.createSignedVideoUrl) {
        CLOUD.createSignedVideoUrl(s.audioPath).then((url) => {
          const ap = $("logAudioPreview");
          if (url && ap && state.currentAudioPath === s.audioPath && !state.currentAudioBlob) {
            ap.src = url;
          }
        }).catch(() => {});
      }
    }
    if (s.videoPath) {
      $("photoPreviewVideoTag")?.classList.remove("hidden");
      $("photoPreviewWrap")?.classList.remove("hidden");
      if (CLOUD?.createSignedVideoUrl) {
        CLOUD.createSignedVideoUrl(s.videoPath).then((url) => {
          if (url && state.currentVideoPath === s.videoPath && !state.currentVideoFile) {
            const vid = $("photoPreviewVideo");
            const img = $("photoPreviewImg");
            if (vid) { vid.src = url; vid.classList.remove("hidden"); }
            if (img) img.classList.add("hidden");
          }
        }).catch(() => {});
      }
    }
    state.lastAutoLookupKey = `${s.commonName.trim().toLowerCase()}|${s.scientificName.trim().toLowerCase()}`;
    openModal("logModal");
    if (openPicker) {
      setTimeout(() => showPinPicker(), 60);
    }
  }

  // Non-Aggressive Manual Lookup (Triggered ONLY on Enter or blur/change!)
  async function runManualSpeciesLookup(sourceField, force = false) {
    const commonVal = $("inputCommonName").value.trim();
    const sciVal = $("inputScientificName").value.trim();
    const query = sourceField === "sci" ? (sciVal || commonVal) : (commonVal || sciVal);
    if (!query || query.length < 3) return;

    const currentKey = `${commonVal.toLowerCase()}|${sciVal.toLowerCase()}`;
    if (!force && currentKey === state.lastAutoLookupKey) return;

    const qLower = query.toLowerCase();

    // 1. Exact match in local DB first
    const localExact = LOCAL_SPECIES_DB.find(
      (s) => s.commonName.toLowerCase() === qLower || s.scientificName.toLowerCase() === qLower
    );
    if (localExact) {
      applyTaxonomyFields(localExact, true);
      setLookupStatus(`Auto-filled "${localExact.commonName}" from local Florida Panhandle DB.`, "success");
      return;
    }

    // 2. Query iNaturalist Taxa API
    if (inatLookupAbortController) inatLookupAbortController.abort();
    inatLookupAbortController = new AbortController();

    setLookupStatus(`Looking up "${query}" on iNaturalist...`, "info");
    try {
      const url = `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(query)}&rank=species,subspecies&per_page=5&is_active=true`;
      const res = await fetch(url, { signal: inatLookupAbortController.signal });
      if (!res.ok) throw new Error("API error");
      const json = await res.json();
      const results = Array.isArray(json.results) ? json.results : [];

      if (!results.length) {
        setLookupStatus(`No exact match found for "${query}". You can fill taxonomy manually.`, "warn");
        return;
      }

      // Prefer exact match; on explicit Enter accept best result
      const exact = results.find((t) =>
        (t.preferred_common_name || "").toLowerCase() === qLower ||
        (t.name || "").toLowerCase() === qLower
      );
      const chosen = exact || (force ? results[0] : null);

      if (!chosen) {
        setLookupStatus(`Did not auto-fill partial name "${query}". Press Enter or use top search for full matches.`, "warn");
        return;
      }

      let full = chosen;
      try {
        const detailed = await fetchFullInatTaxon(chosen.id);
        if (detailed) full = detailed;
      } catch {
        // Proceed with summary taxon if detail fails
      }

      const extracted = extractTaxonomyFromInat(full);
      applyTaxonomyFields(extracted, true);
      setLookupStatus(`Auto-filled "${extracted.commonName || extracted.scientificName}" from iNaturalist.`, "success");
    } catch (err) {
      if (err.name === "AbortError") return;
      setLookupStatus("Taxonomy lookup unavailable (offline). Enter details manually.", "warn");
    }
  }

  // ---------- Photo & Video Upload, EXIF Parsing & Canvas Compression ----------
  function isVideoFile(file) {
    if (!file) return false;
    const t = String(file.type || "").toLowerCase();
    if (t.startsWith("video/")) return true;
    return /\.(mp4|webm|mov|m4v|3gp|3gpp)$/i.test(String(file.name || ""));
  }

  function formatVideoDuration(sec) {
    const n = Number(sec);
    if (!Number.isFinite(n) || n <= 0) return "";
    const mins = Math.floor(n / 60);
    const rem = Math.round(n % 60);
    return `${mins}:${String(rem).padStart(2, "0")}`;
  }

  function extractVideoPosterAndMeta(file, maxDim = 720) {
    return new Promise((resolve, reject) => {
      if (!file) { reject(new Error("No video file selected.")); return; }
      if (file.size && file.size > 25 * 1024 * 1024) {
        reject(new Error("Video is over 25 MB. Trim the clip slightly or pick a shorter video."));
        return;
      }
      const objUrl = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.crossOrigin = "anonymous";

      let done = false;
      const cleanup = () => {
        clearTimeout(timer);
        video.onloadedmetadata = null;
        video.onseeked = null;
        video.onloadeddata = null;
        video.onerror = null;
        try { video.pause(); } catch {}
        video.removeAttribute("src");
        try { video.load(); } catch {}
        URL.revokeObjectURL(objUrl);
      };

      const finishWithFrame = () => {
        if (done) return;
        done = true;
        try {
          const w = video.videoWidth || 640;
          const h = video.videoHeight || 360;
          const canvas = document.createElement("canvas");
          const scale = Math.min(1, maxDim / Math.max(w, h));
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext("2d");
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const mime = supportsCanvasWebp() ? "image/webp" : "image/jpeg";
          const posterDataUrl = canvas.toDataURL(mime, 0.72);
          canvas.width = 0;
          canvas.height = 0;
          const dur = Number.isFinite(video.duration) ? video.duration : 0;
          cleanup();
          resolve({ posterDataUrl, durationSec: dur });
        } catch (err) {
          cleanup();
          reject(err || new Error("Could not grab a thumbnail frame from that video."));
        }
      };

      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error("Video took too long to load (try a shorter MP4 or WebM clip)."));
      }, 9000);

      video.onerror = () => {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error("Your browser could not play this video format (try MP4 or WebM)."));
      };

      video.onloadedmetadata = () => {
        const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
        const target = dur > 0 ? Math.min(0.6, Math.max(0.05, dur * 0.1)) : 0.1;
        try {
          video.currentTime = target;
        } catch {
          finishWithFrame();
        }
      };
      video.onseeked = finishWithFrame;
      video.onloadeddata = () => {
        // Fallback if seeking doesn't fire on some mobile codecs
        setTimeout(() => { if (!done && video.videoWidth > 0) finishWithFrame(); }, 400);
      };

      video.src = objUrl;
    });
  }

  function clearVideoPreviewState() {
    if (state.currentVideoObjectUrl) {
      URL.revokeObjectURL(state.currentVideoObjectUrl);
      state.currentVideoObjectUrl = "";
    }
    state.currentVideoFile = null;
    state.currentVideoPath = "";
    const vid = $("photoPreviewVideo");
    if (vid) {
      try { vid.pause(); } catch {}
      vid.removeAttribute("src");
      vid.classList.add("hidden");
    }
    $("photoPreviewVideoTag")?.classList.add("hidden");
    $("photoPreviewImg")?.classList.remove("hidden");
  }

  function setPhotoPreview(dataUrl) {
    state.currentPhotoDataUrl = dataUrl || "";
    const wrap = $("photoPreviewWrap");
    const img = $("photoPreviewImg");
    if (dataUrl) {
      img.src = dataUrl;
      if (!state.currentVideoFile) {
        img.classList.remove("hidden");
      }
      wrap.classList.remove("hidden");
    } else {
      img.src = "";
      if (!state.currentVideoFile && !state.currentVideoPath) {
        wrap.classList.add("hidden");
      }
    }
  }

  function formatExifDate(d) {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  let _webpSupported = null;
  function supportsCanvasWebp() {
    if (_webpSupported !== null) return _webpSupported;
    try {
      const c = document.createElement("canvas");
      c.width = 4; c.height = 4;
      _webpSupported = c.toDataURL("image/webp").startsWith("data:image/webp");
    } catch {
      _webpSupported = false;
    }
    return _webpSupported;
  }

  function withTimeoutReject(promise, ms, errMsg) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(errMsg || "Operation timed out.")), ms);
      promise.then(
        (val) => { clearTimeout(timer); resolve(val); },
        (err) => { clearTimeout(timer); reject(err); }
      );
    });
  }

  function encodeCanvasCompact(img, maxDim = 720, quality = 0.70, maxBytes = 68000) {
    const mime = supportsCanvasWebp() ? "image/webp" : "image/jpeg";
    const attempts = [
      { dim: maxDim, q: quality },
      { dim: Math.min(maxDim, 640), q: 0.60 },
      { dim: Math.min(maxDim, 540), q: 0.50 }
    ];
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable on this device.");
    let out = "";
    const srcW = img.width || img.naturalWidth || 1;
    const srcH = img.height || img.naturalHeight || 1;
    try {
      for (const step of attempts) {
        let width = srcW;
        let height = srcH;
        if (width > step.dim || height > step.dim) {
          if (width >= height) {
            height = Math.round((height * step.dim) / width);
            width = step.dim;
          } else {
            width = Math.round((width * step.dim) / height);
            height = step.dim;
          }
        }
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        out = canvas.toDataURL(mime, step.q);
        if (out && out.length > 20 && out.length <= maxBytes) break;
      }
    } finally {
      // Release GPU canvas backing buffer immediately (prevents mobile WebView black-screen OOM!)
      canvas.width = 0;
      canvas.height = 0;
    }
    if (!out || out === "data:," || out.length < 24) {
      throw new Error("Could not encode compressed photo.");
    }
    return out;
  }

  async function compressImageToDataUrl(file, maxDim = 720, quality = 0.70) {
    if (!file) throw new Error("No image file selected.");
    if (file.size && file.size > 40 * 1024 * 1024) {
      throw new Error("That file is over 40 MB. Try taking a screenshot or saving a smaller JPEG/WebP copy.");
    }
    const timeoutMsg = "Photo took too long to load (on Pixel/Android or iPhone, if it's stored in Google Photos/iCloud, tap Download first or attach a screenshot).";

    // 1. Fast streaming decode via createImageBitmap — bail IMMEDIATELY to ObjectURL if it times out
    //    (prevents 3× nested waits on Pixel Ultra HDR / cloud-backed photos!)
    if (typeof createImageBitmap === "function") {
      let bmp = null;
      let timedOut = false;
      const TIMED_OUT_ERR = "__WS_BMP_TIMEOUT__";
      const raceBmp = (p, ms) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => { timedOut = true; reject(new Error(TIMED_OUT_ERR)); }, ms);
        p.then(
          (val) => { clearTimeout(timer); resolve(val); },
          (err) => { clearTimeout(timer); reject(err); }
        );
      });

      try {
        const t0 = Date.now();
        try {
          // Downsample during decode so a 50 MP Pixel photo doesn't allocate ~200 MB of RAM
          bmp = await raceBmp(
            createImageBitmap(file, { imageOrientation: "from-image", resizeWidth: 1024, resizeQuality: "medium" }),
            4000
          );
        } catch (firstErr) {
          // Only retry plain createImageBitmap if options failed FAST (<250ms, e.g. unsupported browser option)
          if (!timedOut && firstErr?.message !== TIMED_OUT_ERR && (Date.now() - t0) < 250) {
            bmp = await raceBmp(createImageBitmap(file), 3500);
          }
        }
        if (bmp) {
          try {
            return encodeCanvasCompact(bmp, maxDim, quality);
          } finally {
            if (typeof bmp.close === "function") bmp.close();
          }
        }
      } catch {
        // fall through cleanly to Object URL path below
      }
    }

    // 2. Cross-platform fallback: Object URL + async Image decode (works cleanly on Android Chrome, iOS Safari, Firefox, Edge!)
    const objUrl = URL.createObjectURL(file);
    let el = null;
    try {
      const img = await withTimeoutReject(
        new Promise((resolve, reject) => {
          el = new Image();
          el.decoding = "async";
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("Could not decode image format (if it's .HEIC/RAW, save as JPEG or paste a screenshot)."));
          el.src = objUrl;
        }),
        6000,
        timeoutMsg
      );
      return encodeCanvasCompact(img, maxDim, quality);
    } finally {
      if (el) {
        el.onload = null;
        el.onerror = null;
        el.src = "";
      }
      URL.revokeObjectURL(objUrl);
    }
  }

  function recompressDataUrlPhoto(dataUrl, maxDim = 720, quality = 0.68) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
        resolve(dataUrl || "");
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const optimized = encodeCanvasCompact(img, maxDim, quality, 64000);
        // Only keep the new version if it actually saves space
        resolve(optimized && optimized.length < dataUrl.length ? optimized : dataUrl);
      };
      img.src = dataUrl;
    });
  }

  function hasValidCoords(lat, lng) {
    return (
      lat !== null && lat !== undefined && lat !== "" &&
      lng !== null && lng !== undefined && lng !== "" &&
      Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) &&
      Number(lat) >= -90 && Number(lat) <= 90 &&
      Number(lng) >= -180 && Number(lng) <= 180
    );
  }

  function dmsToDecimal(dms, ref) {
    if (!Array.isArray(dms) || dms.length < 3) return null;
    const deg = Number(dms[0]);
    const min = Number(dms[1]);
    const sec = Number(dms[2]);
    if (![deg, min, sec].every(Number.isFinite)) return null;
    let dec = Math.abs(deg) + min / 60 + sec / 3600;
    const r = String(ref || "").toUpperCase();
    if (r === "S" || r === "W" || deg < 0) dec = -Math.abs(dec);
    return dec;
  }

  async function reverseGeocodeCoords(lat, lng) {
    if (!hasValidCoords(lat, lng)) return null;
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=16&addressdetails=1`;
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!res.ok) return null;
      const json = await res.json();
      const addr = json?.address || {};
      const spot = addr.leisure || addr.park || addr.beach || addr.natural || addr.tourism || addr.amenity || "";
      const city = addr.city || addr.town || addr.village || addr.municipality || addr.hamlet || addr.suburb || addr.county || "";
      const stateCode = addr.state || "";
      const country = addr.country_code ? addr.country_code.toUpperCase() : (addr.country || "");

      const stateAbbrMap = {
        "florida": "FL", "alabama": "AL", "georgia": "GA", "texas": "TX", "california": "CA",
        "new york": "NY", "north carolina": "NC", "south carolina": "SC", "louisiana": "LA",
        "mississippi": "MS", "tennessee": "TN", "virginia": "VA", "colorado": "CO", "washington": "WA"
      };
      const stDisplay = stateAbbrMap[stateCode.toLowerCase()] || stateCode;

      const parts = [];
      if (spot && spot.toLowerCase() !== city.toLowerCase()) parts.push(spot);
      if (city) parts.push(city);
      if (stDisplay) parts.push(stDisplay);
      if (country) parts.push(country);

      if (parts.length) return parts.join(", ");
      return json?.display_name ? json.display_name.split(",").slice(0, 3).map((s) => s.trim()).join(", ") : null;
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function applyExifCoordsToForm(lat, lng, statusEl) {
    if (!hasValidCoords(lat, lng)) return;
    setFormCoords(lat, lng, "exif", true);
    const coordFallback = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    // Always replace blank, default, or previous coordinate string so a new beach photo never stays labeled "Lynn Haven"
    $("inputLocation").value = coordFallback;

    const placeName = await reverseGeocodeCoords(lat, lng);
    // Only overwrite if user hasn't typed a custom place name while waiting
    if (placeName && $("inputLocation").value.trim() === coordFallback) {
      $("inputLocation").value = placeName;
      if (statusEl) {
        statusEl.textContent = `${statusEl.textContent} • Place: ${placeName}`;
      }
    }
  }

  function parseIso6709(str) {
    if (!str) return null;
    const m = String(str).trim().match(/^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/);
    if (!m) return null;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    return hasValidCoords(lat, lng) ? [lat, lng] : null;
  }

  function withTimeout(promise, ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), ms);
      promise.then(
        (val) => { clearTimeout(timer); resolve(val); },
        () => { clearTimeout(timer); resolve(null); }
      );
    });
  }

  async function extractExifGpsAndDate(file) {
    const result = { datetime: null, lat: null, lng: null };
    if (!window.exifr || !file) return result;
    // Guard against huge RAW files (>40 MB) or formats that never contain EXIF GPS
    if (file.size && file.size > 40 * 1024 * 1024) return result;
    const typeLower = String(file.type || "").toLowerCase();
    if (typeLower === "image/png" || typeLower === "image/gif" || typeLower === "image/svg+xml") {
      return result;
    }

    // Read only the first 1 MB so exifr never loads an entire 15–30 MB cloud/camera file into mobile RAM
    const headerSlice = (typeof file.slice === "function" && file.size > 1024 * 1024)
      ? file.slice(0, 1024 * 1024)
      : file;

    const TIMED_OUT = Symbol("exif_timeout");
    const parseWithFlag = (p, ms) => new Promise((resolve) => {
      const timer = setTimeout(() => resolve(TIMED_OUT), ms);
      p.then(
        (val) => { clearTimeout(timer); resolve(val); },
        () => { clearTimeout(timer); resolve(null); }
      );
    });

    // 1. Parse once with a strict 3.5s timeout guard so odd camera files can NEVER freeze mobile browsers
    let parseTimedOut = false;
    if (typeof window.exifr.parse === "function") {
      try {
        const meta = await parseWithFlag(
          window.exifr.parse(headerSlice, {
            tiff: true, exif: true, gps: true, xmp: true, iptc: true, ifd0: true, translateValues: false
          }),
          3500
        );
        if (meta === TIMED_OUT) {
          parseTimedOut = true;
        } else if (meta) {
          const dt = meta.DateTimeOriginal || meta.CreateDate || meta.ModifyDate;
          if (dt) {
            const parsedDate = dt instanceof Date ? dt : new Date(dt);
            const formatted = formatExifDate(parsedDate);
            if (formatted) result.datetime = formatted;
          }
          if (hasValidCoords(meta.latitude, meta.longitude)) {
            result.lat = Number(meta.latitude);
            result.lng = Number(meta.longitude);
          } else if (meta.GPSLatitude && meta.GPSLongitude) {
            const dLat = dmsToDecimal(meta.GPSLatitude, meta.GPSLatitudeRef);
            const dLng = dmsToDecimal(meta.GPSLongitude, meta.GPSLongitudeRef);
            if (hasValidCoords(dLat, dLng)) {
              result.lat = dLat;
              result.lng = dLng;
            }
          } else if (meta.ISO6709 || meta["location.ISO6709"]) {
            const parsed = parseIso6709(meta.ISO6709 || meta["location.ISO6709"]);
            if (parsed) {
              result.lat = parsed[0];
              result.lng = parsed[1];
            }
          }
        }
      } catch {
        // Non-fatal if photo has no EXIF tags
      }
    }

    // 2. Fallback to exifr.gps() ONLY if primary parse finished (didn't time out) and had no coords
    if (!parseTimedOut && !hasValidCoords(result.lat, result.lng) && typeof window.exifr.gps === "function") {
      try {
        const gps = await withTimeout(window.exifr.gps(headerSlice), 2000);
        if (gps && hasValidCoords(gps.latitude, gps.longitude)) {
          result.lat = Number(gps.latitude);
          result.lng = Number(gps.longitude);
        }
      } catch {
        // ignore
      }
    }

    return result;
  }

  function updateCoordSourceBadge() {
    const badge = $("coordSourceBadge");
    const clearBtn = $("clearCoordsBtn");
    const lat = $("inputLat").value.trim();
    const lng = $("inputLng").value.trim();
    const has = hasValidCoords(lat, lng);

    clearBtn.classList.toggle("hidden", !has);
    if (!has) {
      badge.textContent = "Approx. city";
      badge.className = "coord-source-badge";
      return;
    }

    const labels = {
      exif: "EXIF GPS",
      pin: "Exact Pin",
      device: "Device GPS",
      manual: "Manual GPS"
    };
    badge.textContent = labels[state.currentCoordSource] || "Exact GPS";
    badge.className = "coord-source-badge exact";
  }

  function setFormCoords(lat, lng, source = "manual", syncPicker = true) {
    if (!hasValidCoords(lat, lng)) return;
    const latNum = Number(lat);
    const lngNum = Number(lng);
    $("inputLat").value = latNum.toFixed(6);
    $("inputLng").value = lngNum.toFixed(6);
    state.currentCoordSource = source;
    updateCoordSourceBadge();

    if (syncPicker && pinPickerMap) {
      if (pinPickerMarker) {
        pinPickerMarker.setLatLng([latNum, lngNum]);
      } else {
        pinPickerMarker = L.marker([latNum, lngNum], { draggable: true }).addTo(pinPickerMap);
        pinPickerMarker.on("dragend", () => {
          const ll = pinPickerMarker.getLatLng();
          setFormCoords(ll.lat, ll.lng, "pin", false);
        });
      }
      pinPickerMap.setView([latNum, lngNum], Math.max(pinPickerMap.getZoom(), 15));
    }
  }

  function clearFormCoords(syncPicker = true) {
    $("inputLat").value = "";
    $("inputLng").value = "";
    state.currentCoordSource = "";
    updateCoordSourceBadge();
    if (syncPicker && pinPickerMap && pinPickerMarker) {
      pinPickerMap.removeLayer(pinPickerMarker);
      pinPickerMarker = null;
    }
  }

  function hidePinPicker() {
    $("pinPickerWrap").classList.add("hidden");
    $("togglePinPickerBtn").textContent = "Pick on Map";
  }

  function showPinPicker() {
    if (typeof window.L === "undefined") {
      showToast("Map Unavailable", "Leaflet could not load while offline.", "warn");
      return;
    }
    const wrap = $("pinPickerWrap");
    wrap.classList.remove("hidden");
    $("togglePinPickerBtn").textContent = "Hide Map";

    const latVal = $("inputLat").value.trim();
    const lngVal = $("inputLng").value.trim();
    const existing = hasValidCoords(latVal, lngVal)
      ? [Number(latVal), Number(lngVal)]
      : (resolveExactCityCoords($("inputLocation").value) || CITY_COORDS[DEFAULT_LOCATION.toLowerCase()]);
    const zoom = hasValidCoords(latVal, lngVal) ? 16 : 12;

    if (!pinPickerMap) {
      pinPickerMap = L.map("pinPickerMap", { center: existing, zoom });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 19,
        className: "dark-osm-tiles"
      }).addTo(pinPickerMap);

      pinPickerMap.on("click", (ev) => {
        setFormCoords(ev.latlng.lat, ev.latlng.lng, "pin", true);
      });
    } else {
      pinPickerMap.setView(existing, zoom);
    }

    if (hasValidCoords(latVal, lngVal)) {
      if (pinPickerMarker) {
        pinPickerMarker.setLatLng(existing);
      } else {
        pinPickerMarker = L.marker(existing, { draggable: true }).addTo(pinPickerMap);
        pinPickerMarker.on("dragend", () => {
          const ll = pinPickerMarker.getLatLng();
          setFormCoords(ll.lat, ll.lng, "pin", false);
        });
      }
    } else if (pinPickerMarker) {
      pinPickerMap.removeLayer(pinPickerMarker);
      pinPickerMarker = null;
    }

    setTimeout(() => {
      if (pinPickerMap) pinPickerMap.invalidateSize();
    }, 80);
  }

  function useDeviceGps() {
    if (!navigator.geolocation) {
      showToast("GPS Unavailable", "Your browser does not support device geolocation.", "warn");
      return;
    }
    showToast("Locating...", "Requesting high-accuracy GPS position.", "info", { duration: 2500 });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormCoords(pos.coords.latitude, pos.coords.longitude, "device", true);
        showToast("GPS Applied", `Pinned at ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`, "success");
      },
      (err) => {
        showToast("GPS Failed", err.message || "Permission denied or unavailable.", "warn");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  let logPhotoSeq = 0;

  async function handleGpsOnlyUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const exifEl = $("exifStatusMsg");
    exifEl.classList.remove("hidden");
    exifEl.textContent = "Reading EXIF GPS from original photo (keeping your saved image)...";

    try {
      const exifData = await extractExifGpsAndDate(file);
      const notes = [];
      if (exifData.datetime) {
        $("inputDatetime").value = exifData.datetime;
        notes.push("Date & Time");
      }
      if (hasValidCoords(exifData.lat, exifData.lng)) {
        notes.push(`Exact GPS (${exifData.lat.toFixed(6)}, ${exifData.lng.toFixed(6)})`);
        exifEl.textContent = `Applied from original photo (image unchanged): ${notes.join(" & ")}`;
        // Non-blocking: set exact coords immediately & reverse-geocode in background with 4s timeout
        applyExifCoordsToForm(exifData.lat, exifData.lng, exifEl).catch(() => {});
        showToast("GPS Extracted", `Updated ${notes.join(" & ")} without replacing your photo.`, "success");
      } else if (notes.length) {
        exifEl.textContent = `Date & Time updated from photo, but no GPS tags were embedded — pick the exact spot on the map.`;
        showToast("No EXIF GPS Found", "Date applied, but no GPS coordinates were in that file.", "warn");
      } else {
        exifEl.textContent = "No EXIF GPS/date found in that file — try Pick on Map or paste coordinates.";
        showToast("No EXIF GPS Found", "That file does not contain embedded GPS coordinates.", "warn");
      }
    } catch (err) {
      exifEl.textContent = err?.message || "Could not read EXIF metadata from that file.";
    } finally {
      e.target.value = "";
    }
  }

  async function processSightingPhotoFile(file, sourceLabel = "Photo") {
    if (!file) return;
    const mySeq = ++logPhotoSeq;
    const dropzone = $("logPhotoDropzone");
    const exifEl = $("exifStatusMsg");
    exifEl.classList.remove("hidden");
    if (dropzone) dropzone.classList.add("is-processing");

    // Video attachment path (extracts crisp thumbnail frame + keeps playable video for upload!)
    if (isVideoFile(file)) {
      exifEl.textContent = "Processing video & grabbing thumbnail frame...";
      try {
        clearVideoPreviewState();
        const { posterDataUrl, durationSec } = await extractVideoPosterAndMeta(file, 720);
        if (mySeq !== logPhotoSeq) return;
        state.currentVideoFile = file;
        state.currentVideoObjectUrl = URL.createObjectURL(file);
        setPhotoPreview(posterDataUrl);
        const vid = $("photoPreviewVideo");
        const img = $("photoPreviewImg");
        if (vid) {
          vid.src = state.currentVideoObjectUrl;
          vid.classList.remove("hidden");
        }
        if (img) img.classList.add("hidden");
        const tag = $("photoPreviewVideoTag");
        const durText = formatVideoDuration(durationSec);
        if (tag) {
          tag.textContent = durText ? `▶ ${durText}` : "▶ VIDEO";
          tag.classList.remove("hidden");
        }
        const mb = (file.size / (1024 * 1024)).toFixed(1);
        exifEl.textContent = `${sourceLabel === "Photo" ? "Video" : sourceLabel} ready (${mb} MB${durText ? ` • ${durText}` : ""}). Click "Pick on Map" below to set the exact spot.`;
        showToast("Video Attached!", `Grabbed thumbnail frame${durText ? ` (${durText})` : ""}. Save to upload privately to your account & friends.`, "success");
      } catch (err) {
        if (mySeq !== logPhotoSeq) return;
        exifEl.textContent = err?.message || "Could not process that video file.";
        showToast("Video Error", err?.message || "Could not read the selected video.", "error", { duration: 7000 });
      } finally {
        if (mySeq === logPhotoSeq && dropzone) dropzone.classList.remove("is-processing");
      }
      return;
    }

    clearVideoPreviewState();
    exifEl.textContent = "Processing photo & reading EXIF metadata...";

    try {
      // Run compression & EXIF extraction IN PARALLEL so preview never stalls behind metadata/network!
      const [compressedRes, exifRes] = await Promise.allSettled([
        compressImageToDataUrl(file, 720, 0.70),
        extractExifGpsAndDate(file)
      ]);

      if (mySeq !== logPhotoSeq) return; // user already picked a newer photo

      const exifData = exifRes.status === "fulfilled" && exifRes.value ? exifRes.value : { datetime: null, lat: null, lng: null };
      const appliedParts = [];

      if (exifData.datetime) {
        $("inputDatetime").value = exifData.datetime;
        appliedParts.push("Date & Time");
      }

      const hasExifGps = hasValidCoords(exifData.lat, exifData.lng);
      if (hasExifGps) {
        appliedParts.push(`Exact GPS (${exifData.lat.toFixed(5)}, ${exifData.lng.toFixed(5)})`);
      }

      if (compressedRes.status === "rejected") {
        throw compressedRes.reason || new Error("Could not read or compress the selected image.");
      }

      const compressed = compressedRes.value;
      setPhotoPreview(compressed);
      const kb = Math.round((compressed.length * 0.75) / 1024);
      const fmt = compressed.startsWith("data:image/webp") ? "WebP" : "JPEG";

      if (hasExifGps) {
        exifEl.textContent = `${sourceLabel} EXIF applied: ${appliedParts.join(" & ")} • ~${kb} KB ${fmt}`;
        // Non-blocking: apply exact GPS immediately, resolve place name asynchronously with 4s timeout
        applyExifCoordsToForm(exifData.lat, exifData.lng, exifEl).catch(() => {});
        showToast("EXIF Location & Metadata Applied", `Pinned exact spot from photo (${exifData.lat.toFixed(5)}, ${exifData.lng.toFixed(5)}).`, "success");
      } else if (appliedParts.length) {
        exifEl.textContent = `${sourceLabel} EXIF applied: ${appliedParts.join(" & ")} (no GPS in photo — tap Pick on Map below if needed) • ~${kb} KB ${fmt}`;
        showToast("No GPS in Photo", "Date applied, but no GPS tags found — click Pick on Map below to set the exact spot.", "warn");
      } else {
        exifEl.textContent = `${sourceLabel} ready (~${kb} KB ${fmt}). No EXIF GPS found — tap Pick on Map below if you want an exact pin.`;
        showToast(`${sourceLabel} Attached`, "No GPS metadata found — you can pin the exact spot with Pick on Map below.", "info");
      }
    } catch (err) {
      if (mySeq !== logPhotoSeq) return;
      exifEl.textContent = err?.message || "Failed to process image file.";
      showToast("Image Error", err?.message || "Could not read or compress the selected image.", "error", { duration: 7000 });
    } finally {
      if (mySeq === logPhotoSeq && dropzone) dropzone.classList.remove("is-processing");
    }
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    await processSightingPhotoFile(file, "Photo");
    e.target.value = "";
  }

  // ---------- Save Sighting Form Submit ----------
  function handleSightingSubmit(e) {
    e.preventDefault();
    const active = document.activeElement;
    if (!e.submitter && (active === $("inputCommonName") || active === $("inputScientificName"))) {
      runManualSpeciesLookup(active === $("inputScientificName") ? "sci" : "common", true);
      return;
    }
    const commonName = $("inputCommonName").value.trim();
    if (!commonName) {
      showToast("Common Name Required", "Please enter a common name before saving.", "warn");
      $("inputCommonName").focus();
      return;
    }

    const editingId = $("editingSightingId").value.trim();
    const sciName = $("inputScientificName").value.trim();
    const genusVal = $("inputGenus").value.trim() || (sciName.includes(" ") ? sciName.split(/\s+/)[0] : "");

    const rawLat = $("inputLat").value.trim();
    const rawLng = $("inputLng").value.trim();
    let finalLat = null;
    let finalLng = null;
    let finalCoordSource = "";

    if (hasValidCoords(rawLat, rawLng)) {
      finalLat = Number(rawLat);
      finalLng = Number(rawLng);
      finalCoordSource = state.currentCoordSource || "manual";
    } else {
      const parsedFromLoc = parseCoordsString($("inputLocation").value);
      if (parsedFromLoc) {
        finalLat = parsedFromLoc[0];
        finalLng = parsedFromLoc[1];
        finalCoordSource = "manual";
      }
    }

    const record = normalizeSighting({
      id: editingId || generateId(),
      commonName,
      scientificName: sciName,
      kingdom: $("inputKingdom").value,
      phylum: $("inputPhylum").value,
      taxClass: $("inputTaxClass").value,
      order: $("inputOrder").value,
      group: $("inputGroup").value || mapIconicGroup("", $("inputTaxClass").value),
      family: $("inputFamily").value,
      genus: genusVal,
      location: $("inputLocation").value || DEFAULT_LOCATION,
      lat: finalLat,
      lng: finalLng,
      coordSource: finalCoordSource,
      datetime: $("inputDatetime").value || nowDatetimeLocal(),
      notes: (() => {
        let rawNotes = String($("inputNotes").value || "");
        const wantsSame = Boolean($("inputSameIndividual")?.checked);
        const hasTag = /\[same\s+individual\]/i.test(rawNotes);
        if (wantsSame && !hasTag) {
          rawNotes = rawNotes.trim() ? `${rawNotes.trim()}\n[Same Individual]` : "[Same Individual]";
        } else if (!wantsSame && hasTag) {
          rawNotes = rawNotes.replace(/\n?\[same\s+individual\]\n?/gi, "\n").trim();
        }
        return rawNotes;
      })(),
      origin: $("inputOrigin").value,
      condition: $("inputCondition").value,
      variant: $("inputVariant")?.value || "standard",
      conservation: $("inputConservation").value,
      status: $("inputStatus").value,
      photo: state.currentPhotoDataUrl,
      videoPath: state.currentVideoPath || "",
      audioPath: state.currentAudioPath || "",
      updatedAt: new Date().toISOString()
    });

    const pendingVideoFile = state.currentVideoFile || null;
    const pendingAudioBlob = state.currentAudioBlob || null;

    const badgeNotifyKey = (b) => `${b.rankKey}::${String(b.name || "").toLowerCase()}::${b.medalTier || "100"}`;
    const prevBadgeKeys = new Set(computeFirstDiscoveryBadges().map(badgeNotifyKey));

    const isNew = !editingId;
    if (isNew) {
      // Duplicate Sighting Guard: warn if same species logged within ±20 min and close location
      const targetTime = new Date(record.datetime).getTime();
      const dup = state.sightings.find((ex) => {
        if ((ex.commonName || "").toLowerCase() !== (record.commonName || "").toLowerCase()) return false;
        const exTime = new Date(ex.datetime).getTime();
        if (Number.isFinite(targetTime) && Number.isFinite(exTime) && Math.abs(targetTime - exTime) > 20 * 60 * 1000) return false;
        if (hasValidCoords(ex.lat, ex.lng) && hasValidCoords(record.lat, record.lng)) {
          const dLat = (ex.lat - record.lat) * 111;
          const dLng = (ex.lng - record.lng) * 96;
          return Math.hypot(dLat, dLng) < 0.35;
        }
        return (ex.location || "").toLowerCase() === (record.location || "").toLowerCase();
      });
      if (dup && !window.confirm(`Possible duplicate sighting!\n\nYou already logged "${dup.commonName}" at ${dup.location} around ${formatDisplayDate(dup.datetime)}.\n\nSave this one too?`)) {
        return;
      }

      // Active Field Trip auto-tagging
      if (activeTrip && activeTrip.id) {
        record.tripId = activeTrip.id;
        const tripTag = `[Trip: ${activeTrip.name}]`;
        if (!String(record.notes || "").includes(tripTag)) {
          record.notes = record.notes ? `${record.notes}\n${tripTag}` : tripTag;
        }
      }
    }

    if (editingId) {
      const idx = state.sightings.findIndex((s) => s.id === editingId);
      if (idx >= 0) state.sightings[idx] = record;
      else state.sightings.unshift(record);
    } else {
      state.sightings.unshift(record);
    }

    saveSightings(true);
    closeModal("logModal");
    if (isNew && typeof markWishListFoundIfMatched === "function") markWishListFoundIfMatched(record);
    if (typeof updateActiveTripBanner === "function") updateActiveTripBanner();
    renderAll();
    const earnedNewBadges = computeFirstDiscoveryBadges().filter(
      (b) => !prevBadgeKeys.has(badgeNotifyKey(b))
    );
    earnedNewBadges.forEach((b) => {
      const mIcon = b.medalIcon || "🏆";
      const mTitle = b.medalLabel ? `${mIcon} ${b.medalLabel} Medal Earned!` : "🏆 Badge Earned!";
      const mBody = b.detail ? `${b.name} (${b.rankLabel}) — ${b.detail}` : `Completed ${b.name} (${b.rankLabel})!`;
      deliverAlertNotification({
        title: mTitle,
        body: mBody,
        toastKind: "success",
        category: "badge",
        tag: `ws-badge-${badgeNotifyKey(b)}`,
        duration: 6500
      });
      if (FRIENDS && CLOUD?.getCurrentUser()) {
        FRIENDS.notifyFriendsOfBadge(b);
      }
    });

    // Also notify on newly earned Regional Badges (or tier upgrades: Bronze -> Silver -> Gold -> Diamond)
    if (typeof computeAllEarnedRegionalBadges === "function") {
      try {
        const REG_NOTIF_KEY = "wildspot_notified_reg_badges_v2";
        const rawPrevReg = localStorage.getItem(REG_NOTIF_KEY);
        const { earned: regEarned } = computeAllEarnedRegionalBadges();
        const regKeyOf = (rb) => `${rb.mode}::${rb.region}::${rb.cat.key}::${rb.tier.key}`;
        if (rawPrevReg === null) {
          // Seed existing badges silently on first run so users aren't spammed with old badges
          localStorage.setItem(REG_NOTIF_KEY, JSON.stringify(regEarned.map(regKeyOf)));
        } else {
          const prevRegSet = new Set(JSON.parse(rawPrevReg || "[]"));
          const freshReg = regEarned.filter((rb) => !prevRegSet.has(regKeyOf(rb)));
          if (freshReg.length) {
            freshReg.forEach((rb) => {
              prevRegSet.add(regKeyOf(rb));
              const scopeLabel = rb.mode === "country" ? "Country Badge" : "State/Territory Badge";
              const payload = {
                rankKey: rb.mode === "country" ? "regional_country" : "regional_state",
                rankLabel: `${scopeLabel} • ${rb.tier.icon} ${rb.tier.label}`,
                medalTier: rb.tier.key,
                medalLabel: rb.tier.label,
                medalIcon: rb.tier.icon,
                name: `${rb.cat.label} in ${rb.region}`,
                detail: `${rb.pct.toFixed(1)}% (${rb.found}/${rb.total} species)`
              };
              deliverAlertNotification({
                title: `${rb.tier.icon} Regional ${rb.tier.label} Badge!`,
                body: `${payload.name} — ${payload.detail}`,
                toastKind: "success",
                category: "badge",
                tag: `ws-reg-${regKeyOf(rb)}`,
                duration: 7000
              });
              if (FRIENDS && CLOUD?.getCurrentUser()) {
                FRIENDS.notifyFriendsOfBadge(payload);
              }
            });
            localStorage.setItem(REG_NOTIF_KEY, JSON.stringify(Array.from(prevRegSet)));
          }
        }
      } catch {
        // non-fatal regional badge check
      }
    }

    // Also notify on newly earned Real-Life Recordholder Species Badges
    if (RECORDS?.computeUserRecordBadges) {
      try {
        const REC_NOTIF_KEY = "wildspot_notified_record_badges_v1";
        const rawPrevRec = localStorage.getItem(REC_NOTIF_KEY);
        const { earned: recEarned } = RECORDS.computeUserRecordBadges(state.sightings);
        if (rawPrevRec === null) {
          localStorage.setItem(REC_NOTIF_KEY, JSON.stringify(recEarned.map((x) => x.id)));
        } else {
          const prevRecSet = new Set(JSON.parse(rawPrevRec || "[]"));
          const freshRec = recEarned.filter((x) => !prevRecSet.has(x.id));
          if (freshRec.length) {
            freshRec.forEach((x) => {
              prevRecSet.add(x.id);
              const payload = {
                rankKey: "recordholder",
                rankLabel: `Recordholder • ${x.icon} ${RECORDS.SCOPE_META?.[x.scope]?.label || "Record"}`,
                medalTier: "gold",
                medalLabel: "Recordholder",
                medalIcon: x.icon || "🏅",
                name: x.title,
                detail: `${x.foundName} (${x.stat})`
              };
              deliverAlertNotification({
                title: `${x.icon || "🏅"} Recordholder Badge: ${x.title}!`,
                body: `${x.foundName} — ${x.stat}`,
                toastKind: "success",
                category: "badge",
                tag: `ws-rec-${x.id}`,
                duration: 7500
              });
              if (FRIENDS && CLOUD?.getCurrentUser()) {
                FRIENDS.notifyFriendsOfBadge(payload);
              }
            });
            localStorage.setItem(REC_NOTIF_KEY, JSON.stringify(Array.from(prevRecSet)));
          }
        }
      } catch {
        // non-fatal recordholder badge check
      }
    }

    if (isNew && countsAsWildLiving(record) && FRIENDS && CLOUD?.getCurrentUser()) {
      // Wait briefly for rarity scoring so the friend notification includes accurate tier & +pts!
      refreshRarityForSighting(record.id, false).then(() => {
        const latest = state.sightings.find((s) => s.id === record.id) || record;
        FRIENDS.notifyFriendsOfSighting(latest);
      }).catch(() => {
        FRIENDS.notifyFriendsOfSighting(record);
      });
    } else {
      refreshRarityForSighting(record.id, false);
    }
    if (typeof cloudUpsertSightingBg === "function") cloudUpsertSightingBg(record);

    // Upload attached video privately to Supabase Storage (owner + accepted friends only)
    if (pendingVideoFile) {
      if (CLOUD?.getCurrentUser() && typeof CLOUD.uploadSightingVideo === "function") {
        showToast("Uploading Video...", `Saving "${record.commonName}" clip (${(pendingVideoFile.size / (1024 * 1024)).toFixed(1)} MB) to cloud.`, "info", { duration: 4000 });
        CLOUD.uploadSightingVideo(record.id, pendingVideoFile).then((uploadedPath) => {
          const target = state.sightings.find((s) => s.id === record.id);
          if (target) {
            target.videoPath = uploadedPath;
            saveSightings(true);
            renderAll();
            cloudUpsertSightingBg(target);
          }
          showToast("Video Synced!", `"${record.commonName}" video is now playable on your devices & friends.`, "success");
        }).catch((err) => {
          showToast("Video Upload Failed", err?.message || "Saved thumbnail frame locally; try uploading a shorter clip while online.", "warn", { duration: 7000 });
        });
      } else {
        showToast("Sign In to Sync Video", "Thumbnail saved locally — sign in online to upload and play videos across devices & friends.", "warn", { duration: 6000 });
      }
    }

    // Upload attached sound/call recording privately to Supabase Storage (owner + accepted friends only)
    if (pendingAudioBlob) {
      if (CLOUD?.getCurrentUser() && typeof CLOUD.uploadSightingAudio === "function") {
        showToast("Uploading Sound...", `Saving "${record.commonName}" audio recording to cloud.`, "info", { duration: 3500 });
        CLOUD.uploadSightingAudio(record.id, pendingAudioBlob).then((uploadedAudioPath) => {
          const target = state.sightings.find((s) => s.id === record.id);
          if (target) {
            target.audioPath = uploadedAudioPath;
            saveSightings(true);
            renderAll();
            cloudUpsertSightingBg(target);
          }
          showToast("Sound Synced!", `"${record.commonName}" recording is now playable across your devices & friends.`, "success");
        }).catch((err) => {
          showToast("Audio Upload Failed", err?.message || "Try recording a shorter clip while online.", "warn", { duration: 6500 });
        });
      } else {
        showToast("Sign In to Sync Audio", "Sign in online to save and play sound recordings across devices & friends.", "warn", { duration: 5500 });
      }
    }

    // Gently pan to the newly saved exact pin so the user immediately sees it on the map
    if (isNew && hasValidCoords(record.lat, record.lng) && map) {
      map.setView([record.lat, record.lng], Math.max(map.getZoom(), 13));
    }

    if (isNew && record.photo && !hasValidCoords(record.lat, record.lng) && record.location.toLowerCase() === DEFAULT_LOCATION.toLowerCase()) {
      showToast(
        "Sighting Logged (Approx. Location)",
        `"${record.commonName}" had no photo GPS — tap Move Pin if it was taken somewhere else (e.g. the beach).`,
        "warn",
        {
          duration: 6500,
          actionLabel: "Move Pin",
          onAction: () => openLogModalEdit(record.id, true)
        }
      );
    } else {
      showToast(
        isNew ? "Sighting Logged" : "Sighting Updated",
        `${record.commonName} (${record.conservation}) saved locally.`,
        "success"
      );
    }

    // Check Nearby Sighting Alert preferences for newly saved sighting
    if (isNew && state.alertPrefs.enabled && state.alertPrefs.rankings[record.conservation]) {
      const cm = getConservationMeta(record.conservation);
      pushNearbyAlert({
        id: `alt-${Date.now()}`,
        commonName: record.commonName,
        scientificName: record.scientificName,
        conservation: record.conservation,
        location: record.location,
        distance: "Logged now",
        timestamp: nowDatetimeLocal(),
        source: "personal",
        speciesData: record
      }, false);
      showToast(
        `Alert Match: ${cm.code} — ${cm.label}`,
        `${record.commonName} logged at ${record.location}.`,
        "alert",
        { duration: 5500 }
      );
    }
  }

  function deleteSighting(id) {
    const idx = state.sightings.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const removed = state.sightings[idx];
    lastDeletedBackup = { item: removed, index: idx };
    state.sightings.splice(idx, 1);

    // Remember deleted starter records so they do not come back on reload
    if (SEED_IDS.has(removed.id)) {
      const dismissed = getDismissedSeeds();
      dismissed.add(removed.id);
      saveDismissedSeeds(dismissed);
    }

    // Remove deleted sighting from local starred cache
    if (typeof removeLocalStarForSighting === "function") removeLocalStarForSighting(removed.id);

    saveSightings(true);
    renderAll();
    if (typeof cloudDeleteSightingBg === "function") cloudDeleteSightingBg(removed.id, removed.videoPath || "", removed.audioPath || "");

    showToast(
      "Sighting Deleted",
      `Removed "${removed.commonName}".`,
      "warn",
      {
        duration: 6000,
        actionLabel: "Undo",
        onAction: () => {
          if (!lastDeletedBackup) return;
          if (SEED_IDS.has(lastDeletedBackup.item.id)) {
            const dismissed = getDismissedSeeds();
            dismissed.delete(lastDeletedBackup.item.id);
            saveDismissedSeeds(dismissed);
          }
          state.sightings.splice(lastDeletedBackup.index, 0, lastDeletedBackup.item);
          const restored = lastDeletedBackup.item;
          lastDeletedBackup = null;
          saveSightings(true);
          renderAll();
          if (typeof cloudUpsertSightingBg === "function") cloudUpsertSightingBg(restored);
          showToast("Restored", `"${removed.commonName}" restored to your list.`, "success");
        }
      }
    );
  }

  const FEED_RANK_CONTROLS = [
    { key: "kingdom", id: "filterKingdom", allLabel: "All Kingdoms" },
    { key: "phylum", id: "filterPhylum", allLabel: "All Phyla" },
    { key: "taxClass", id: "filterTaxClass", allLabel: "All Classes" },
    { key: "order", id: "filterOrder", allLabel: "All Orders" },
    { key: "group", id: "filterGroup", allLabel: "All Groups" },
    { key: "family", id: "filterFamily", allLabel: "All Families" },
    { key: "genus", id: "filterGenus", allLabel: "All Genera" }
  ];

  function getFeedRankFilters() {
    const out = {};
    FEED_RANK_CONTROLS.forEach((c) => {
      out[c.key] = $(c.id)?.value || "all";
    });
    return out;
  }

  function populateFeedTaxonFilters() {
    const allSightings = state.sightings || [];
    const curVals = getFeedRankFilters();

    // 1. Render quick Kingdom chips (All Life, Animals Only, Plants Only, Fungi Only, + any others found!)
    const chipBar = $("feedKingdomChips");
    if (chipBar) {
      const kCounts = new Map();
      allSightings.forEach((s) => {
        const k = String(s.kingdom || "").trim();
        if (k) kCounts.set(k, (kCounts.get(k) || 0) + 1);
      });
      const prettyKingdom = (k) => {
        const low = k.toLowerCase();
        if (low === "animalia") return "🐾 Animals Only";
        if (low === "plantae") return "🌿 Plants Only";
        if (low === "fungi") return "🍄 Fungi Only";
        if (low === "chromista") return "🪸 Chromista Only";
        if (low === "protista") return "🦠 Protists Only";
        if (low === "bacteria") return "🧫 Bacteria Only";
        return `${k} Only`;
      };
      // Always show core Animalia, Plantae, Fungi chips first + any extra kingdoms
      const ordered = [];
      ["Animalia", "Plantae", "Fungi"].forEach((k) => {
        if (kCounts.has(k) || k === "Animalia" || k === "Plantae") ordered.push(k);
      });
      Array.from(kCounts.keys()).sort().forEach((k) => {
        if (!ordered.some((o) => o.toLowerCase() === k.toLowerCase())) ordered.push(k);
      });

      const activeK = curVals.kingdom || "all";
      chipBar.innerHTML = [
        `<button type="button" class="kingdom-chip-btn ${activeK === "all" ? "active" : ""}" data-kingdom-chip="all">All Life<span class="chip-cnt">(${allSightings.length})</span></button>`,
        ...ordered.map((k) => {
          const cnt = Array.from(kCounts.entries()).find(([ek]) => ek.toLowerCase() === k.toLowerCase())?.[1] || 0;
          const isAct = activeK.toLowerCase() === k.toLowerCase();
          return `<button type="button" class="kingdom-chip-btn ${isAct ? "active" : ""}" data-kingdom-chip="${escapeHtml(k)}">${escapeHtml(prettyKingdom(k))}<span class="chip-cnt">(${cnt})</span></button>`;
        })
      ].join("");

      chipBar.querySelectorAll("[data-kingdom-chip]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const sel = $("filterKingdom");
          if (sel) sel.value = btn.dataset.kingdomChip;
          // Reset lower ranks if they no longer fit the chosen kingdom
          FEED_RANK_CONTROLS.slice(1).forEach((rc) => {
            const el = $(rc.id);
            if (el) el.value = "all";
          });
          renderFeedAndMap();
        });
      });
    }

    // 2. Populate cascading Kingdom -> Phylum -> Class -> Order -> Group -> Family -> Genus selects
    FEED_RANK_CONTROLS.forEach((ctrl, idx) => {
      const sel = $(ctrl.id);
      if (!sel) return;
      const subset = allSightings.filter((s) => {
        for (let i = 0; i < idx; i++) {
          const pk = FEED_RANK_CONTROLS[i].key;
          const pv = curVals[pk];
          if (pv && pv !== "all" && String(s[pk] || "").toLowerCase() !== pv.toLowerCase()) return false;
        }
        return true;
      });
      const counts = new Map();
      subset.forEach((s) => {
        const val = String(s[ctrl.key] || "").trim();
        if (val) counts.set(val, (counts.get(val) || 0) + 1);
      });
      const sortedVals = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));
      const wanted = curVals[ctrl.key] || "all";
      const validWanted = wanted === "all" || sortedVals.some((v) => v.toLowerCase() === wanted.toLowerCase()) ? wanted : "all";
      sel.innerHTML = `<option value="all">${escapeHtml(ctrl.allLabel)}</option>` +
        sortedVals.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)} (${counts.get(v)})</option>`).join("");
      sel.value = validWanted;
      curVals[ctrl.key] = validWanted;
    });
  }

  // ---------- Filtering ----------
  function getFilteredSightings() {
    const q = $("feedSearchInput").value.trim().toLowerCase();
    const cond = $("filterCondition").value;
    const cons = $("filterConservation").value;
    const status = $("filterStatus").value;
    const rarityFilter = $("filterRarity")?.value || "all";
    const sortMode = $("feedSortSelect")?.value || "newest";
    const taxon = state.selectedTaxonFilter;
    const rankFilters = getFeedRankFilters();

    return state.sightings
      .filter((s) => {
        if (cond !== "all" && s.condition !== cond) return false;
        if (cons !== "all" && s.conservation !== cons) return false;
        if (status !== "all" && s.status !== status) return false;
        if (rarityFilter !== "all" && s.rarity?.tier !== rarityFilter) return false;
        for (const rk of Object.keys(rankFilters)) {
          const rv = rankFilters[rk];
          if (rv && rv !== "all" && String(s[rk] || "").toLowerCase() !== rv.toLowerCase()) return false;
        }
        if (taxon && String(s[taxon.rank] || "").toLowerCase() !== taxon.value.toLowerCase()) return false;
        if (q) {
          const hay = [
            s.commonName, s.scientificName, s.location, s.notes,
            s.kingdom, s.phylum, s.taxClass, s.order, s.group, s.family, s.genus
          ].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === "oldest") return String(a.datetime || "").localeCompare(String(b.datetime || ""));
        if (sortMode === "rarity_desc") return (b.rarity?.score ?? -1) - (a.rarity?.score ?? -1);
        if (sortMode === "points_desc") {
          const ptsA = FRIENDS ? FRIENDS.getSightingPoints(a) : 0;
          const ptsB = FRIENDS ? FRIENDS.getSightingPoints(b) : 0;
          if (ptsB !== ptsA) return ptsB - ptsA;
          const rDiff = (b.rarity?.score ?? -1) - (a.rarity?.score ?? -1);
          if (rDiff !== 0) return rDiff;
          return String(b.datetime || "").localeCompare(String(a.datetime || ""));
        }
        if (["kingdom", "phylum", "taxClass", "order", "group", "family", "genus"].includes(sortMode)) {
          const va = String(a[sortMode] || "\uffff").trim().toLowerCase();
          const vb = String(b[sortMode] || "\uffff").trim().toLowerCase();
          if (va !== vb) return va.localeCompare(vb);
          return String(a.commonName || "").localeCompare(String(b.commonName || ""));
        }
        if (sortMode === "related") {
          // True taxonomic tree ordering: Kingdom > Phylum > Class > Order > Group > Family > Genus > Species
          const ranks = ["kingdom", "phylum", "taxClass", "order", "group", "family", "genus", "scientificName", "commonName"];
          for (const rk of ranks) {
            const va = String(a[rk] || "\uffff").trim().toLowerCase();
            const vb = String(b[rk] || "\uffff").trim().toLowerCase();
            if (va !== vb) return va.localeCompare(vb);
          }
          return 0;
        }
        if (sortMode === "name") return String(a.commonName || "").localeCompare(String(b.commonName || ""));
        return String(b.datetime || "").localeCompare(String(a.datetime || ""));
      });
  }

  function hasActiveFilters() {
    const rankFilters = getFeedRankFilters();
    return (
      Boolean($("feedSearchInput").value.trim()) ||
      $("filterCondition").value !== "all" ||
      $("filterConservation").value !== "all" ||
      $("filterStatus").value !== "all" ||
      (($("filterRarity")?.value || "all") !== "all") ||
      Object.values(rankFilters).some((v) => v && v !== "all") ||
      Boolean(state.selectedTaxonFilter)
    );
  }

  function isAliveSighting(s) {
    return String(s?.condition || "alive").toLowerCase() === "alive";
  }

  function isDomesticSighting(s) {
    return (
      String(s?.origin || "").toLowerCase() === "domestic" ||
      String(s?.status || "").toLowerCase() === "domestic"
    );
  }

  // Domestic animals only count for what animal signs/remains count for (0 pts, excluded from Life List, badges & challenges).
  function countsAsWildLiving(s) {
    return isAliveSighting(s) && !isDomesticSighting(s);
  }

  // ---------- Taxonomic Completion & 100% Group Badges ----------
  function computeCompletionEntries() {
    // ONLY wild living native sightings count toward taxonomic completion %
    const eligible = state.sightings.filter(
      (s) => countsAsWildLiving(s) && s.origin === "wild" && s.status === "native"
    );
    const buckets = new Map(); // key = `${rank}::${value}`

    eligible.forEach((s) => {
      const speciesKey = (s.scientificName || s.commonName).trim().toLowerCase();
      if (!speciesKey) return;

      TAXON_RANKS.forEach(({ key, label }) => {
        const val = (s[key] || "").trim();
        if (!val) return;
        const bucketKey = `${key}::${val.toLowerCase()}`;
        if (!buckets.has(bucketKey)) {
          buckets.set(bucketKey, {
            rankKey: key,
            rankLabel: label,
            name: val,
            speciesSet: new Set(),
            ranks: { kingdom: new Set(), phylum: new Set(), taxClass: new Set(), order: new Set(), group: new Set(), family: new Set(), genus: new Set() }
          });
        }
        const bk = buckets.get(bucketKey);
        bk.speciesSet.add(speciesKey);
        if (s.kingdom) bk.ranks.kingdom.add(String(s.kingdom).trim());
        if (s.phylum) bk.ranks.phylum.add(String(s.phylum).trim());
        if (s.taxClass) bk.ranks.taxClass.add(String(s.taxClass).trim());
        if (s.order) bk.ranks.order.add(String(s.order).trim());
        if (s.group) bk.ranks.group.add(String(s.group).trim());
        if (s.family) bk.ranks.family.add(String(s.family).trim());
        if (s.genus) bk.ranks.genus.add(String(s.genus).trim());
      });
    });

    const entries = Array.from(buckets.values()).map((b) => {
      const seen = b.speciesSet.size;
      const total = getApproxSpeciesTotal(b.rankKey, b.name);
      const pct = Math.min(100, (seen / Math.max(1, total)) * 100);
      return {
        rankKey: b.rankKey,
        rankLabel: b.rankLabel,
        name: b.name,
        seen,
        total,
        pct,
        ranks: {
          kingdom: Array.from(b.ranks.kingdom),
          phylum: Array.from(b.ranks.phylum),
          taxClass: Array.from(b.ranks.taxClass),
          order: Array.from(b.ranks.order),
          group: Array.from(b.ranks.group),
          family: Array.from(b.ranks.family),
          genus: Array.from(b.ranks.genus)
        }
      };
    });

    // Sort closest to 100% down to lowest
    entries.sort((a, b) => {
      if (b.pct !== a.pct) return b.pct - a.pct;
      if (b.seen !== a.seen) return b.seen - a.seen;
      return a.name.localeCompare(b.name);
    });

    return entries;
  }

  function computeChallengeBadges() {
    const out = [];
    const challenges = friendsCache?.challenges || [];
    const myId = CLOUD?.getCurrentUser()?.id;
    if (!challenges.length || !myId || !FRIENDS) return out;

    const scoreRows = friendsCache.friendScoreSightings?.length
      ? friendsCache.friendScoreSightings
      : friendsCache.friendSightings;
    const byUser = {};
    byUser[myId] = state.sightings || [];
    (scoreRows || []).forEach((s) => {
      if (!s?.user_id || s.user_id === myId) return;
      if (!byUser[s.user_id]) byUser[s.user_id] = [];
      byUser[s.user_id].push(s);
    });

    challenges.forEach((ch) => {
      const partIds = ch.participantIds || [];
      if (ch.creator_id !== myId && !partIds.includes(myId)) return;
      const goal = Math.max(1, Number(ch.goal_count) || 1);
      const myScore = FRIENDS.scoreParticipantForChallenge(ch, byUser[myId] || []);
      if (myScore < goal) return;

      let bestScore = myScore;
      partIds.forEach((uid) => {
        if (uid === myId) return;
        const sc = FRIENDS.scoreParticipantForChallenge(ch, byUser[uid] || []);
        if (sc > bestScore) bestScore = sc;
      });
      const isWinner = myScore >= bestScore;
      const rules = ch.rules && typeof ch.rules === "object" ? ch.rules : {};
      const ruleTag = ch.target_type === "count_domestic"
        ? "Domestic Challenge"
        : (ch.target_type === "count_signs"
          ? "Signs & Remains Challenge"
          : (rules.includeDomestic || rules.includeSigns ? "Custom Rules Challenge" : "Wild Challenge"));

      out.push({
        type: "challenge",
        rankKey: "challenge",
        rankLabel: isWinner ? "Challenge Champion" : "Challenge Finisher",
        name: ch.title,
        targetType: ch.target_type,
        targetValue: ch.target_value || "",
        detail: `${ruleTag} • ${myScore} / ${goal} (${ch.end_date})`,
        isWinner
      });
    });
    return out;
  }

  // ---------- Completion-Based Medal System (v96: Bronze 10%, Silver 50%, Gold 100%) ----------
  const MEDAL_TIERS = {
    bronze: { key: "bronze", label: "BRONZE", icon: "🥉", minPct: 10, rim1: "#9a5b25", rim2: "#f5cfa0", glow: "#d97706" },
    silver: { key: "silver", label: "SILVER", icon: "🥈", minPct: 50, rim1: "#64748b", rim2: "#f1f5f9", glow: "#cbd5e1" },
    gold:   { key: "gold",   label: "GOLD",   icon: "🥇", minPct: 100, rim1: "#b45309", rim2: "#fef08a", glow: "#f59e0b" }
  };

  function getMedalForPct(pct) {
    const p = Number(pct) || 0;
    if (p >= 100) return MEDAL_TIERS.gold;
    if (p >= 50) return MEDAL_TIERS.silver;
    if (p >= 10) return MEDAL_TIERS.bronze;
    return null;
  }

  function computeFirstDiscoveryBadges() {
    // 1 medal per taxonomic group (Wild Native), tiered purely by %: Bronze 10%, Silver 50%, Gold 100% + Challenge badges
    const badges = [];
    const seenGroups = new Set();

    const completionEntries = computeCompletionEntries();
    completionEntries.forEach((e) => {
      const medal = getMedalForPct(e.pct);
      if (medal && e.total > 0) {
        const key = `${e.rankKey}::${e.name.toLowerCase()}`;
        if (seenGroups.has(key)) return;
        seenGroups.add(key);
        badges.push({
          type: "category",
          rankKey: e.rankKey,
          rankLabel: `${e.rankLabel} • ${medal.icon} ${medal.label}`,
          medalTier: medal.key,
          medalLabel: medal.label,
          medalIcon: medal.icon,
          pct: e.pct,
          seen: e.seen,
          total: e.total,
          name: e.name,
          detail: `${formatPct(e.pct)} (${e.seen.toLocaleString()} / ${e.total.toLocaleString()} species)`
        });
      }
    });

    computeChallengeBadges().forEach((cb) => badges.push(cb));
    return badges;
  }

  // ---------- Rendering: KPIs, Sidebar, Feed, Trophy Case ----------
  function renderKPIs(badges) {
    const livingSightings = state.sightings.filter(countsAsWildLiving);
    const otherSightings = state.sightings.filter((s) => !countsAsWildLiving(s));
    const domesticCount = otherSightings.filter(isDomesticSighting).length;
    const signOnlyCount = otherSightings.length - domesticCount;

    const uniqueLivingSpecies = new Set(
      livingSightings.map((s) => (s.scientificName || s.commonName).trim().toLowerCase())
    );
    const wildNativeSpecies = new Set(
      livingSightings
        .filter((s) => s.origin === "wild" && s.status === "native")
        .map((s) => (s.scientificName || s.commonName).trim().toLowerCase())
    );
    const groups = new Set(
      livingSightings.map((s) => s.group || s.taxClass).filter(Boolean)
    );
    const notable = state.sightings.filter((s) =>
      !isDomesticSighting(s) && ["CR", "EN", "VU", "NT", "INV"].includes(s.conservation)
    ).length;

    const extraParts = [`${signOnlyCount} sign${signOnlyCount === 1 ? "" : "s"}`];
    if (domesticCount > 0) extraParts.push(`${domesticCount} domestic`);

    $("kpiTotalSightings").textContent = String(livingSightings.length);
    $("kpiUniqueSpecies").textContent = `${uniqueLivingSpecies.size} wild species • ${extraParts.join(" • ")}`;
    $("kpiWildNative").textContent = String(wildNativeSpecies.size);
    $("kpiGroupsCount").textContent = `Across ${groups.size} taxonomic groups`;
    $("kpiBadges").textContent = String(badges.length);
    $("trophyCountBadge").textContent = String(badges.length);
    $("kpiNotable").textContent = String(notable);

    if (FRIENDS && $("kpiTotalPoints")) {
      const score = FRIENDS.computeUserScoreSummary(state.sightings);
      $("kpiTotalPoints").textContent = score.totalPoints.toLocaleString();
      const subParts = [`${score.avgPoints.toFixed(1)} avg/sighting`];
      if (score.mutationCount > 0) subParts.push(`${score.mutationCount} variant${score.mutationCount === 1 ? "" : "s"}`);
      else if (score.bestFind) subParts.push(`Best: ${score.bestFind.points.toLocaleString()}`);
      else subParts.push("Wild living only");
      const cdTotal = (score.repeatZeroCount || 0) + (score.repeatReducedCount || 0);
      if (cdTotal > 0) subParts.push(`${cdTotal} repeat cooldown${cdTotal === 1 ? "" : "s"}`);
      $("kpiPointsSub").textContent = subParts.join(" • ");
    }
  }

  function populatePctFilterSelect(sel, values, allLabel, currentVal) {
    if (!sel) return "all";
    const sorted = Array.from(new Set(values.filter(Boolean))).sort();
    const keep = sorted.includes(currentVal) ? currentVal : "all";
    sel.innerHTML = [`<option value="all">${escapeHtml(allLabel)}</option>`]
      .concat(sorted.map((v) => `<option value="${escapeHtml(v)}"${v === keep ? " selected" : ""}>${escapeHtml(v)}</option>`))
      .join("");
    return keep;
  }

  const PCT_RANK_DEFS = [
    { key: "kingdom", label: "All Kingdoms" },
    { key: "phylum", label: "All Phyla" },
    { key: "taxClass", label: "All Classes" },
    { key: "order", label: "All Orders" },
    { key: "group", label: "All Groups" },
    { key: "family", label: "All Families" },
    { key: "genus", label: "All Genera" }
  ];

  function filterAndSortPctEntries(entries, { rankSels, sortSel }) {
    let cur = entries.slice();
    PCT_RANK_DEFS.forEach(({ key, label }) => {
      const sel = rankSels?.[key];
      if (!sel) return;
      const pool = [];
      cur.forEach((e) => (e.ranks?.[key] || []).forEach((v) => pool.push(v)));
      const chosen = populatePctFilterSelect(sel, pool, label, sel.value || "all");
      if (chosen !== "all") {
        cur = cur.filter((e) => (e.ranks?.[key] || []).includes(chosen));
      }
    });
    const sortMode = sortSel?.value || "pct_desc";
    cur.sort((a, b) => {
      if (sortMode === "pct_asc") return a.pct - b.pct || a.name.localeCompare(b.name);
      if (sortMode === "seen_desc") return b.seen - a.seen || b.pct - a.pct;
      if (sortMode === "total_asc") return a.total - b.total || b.pct - a.pct;
      if (sortMode === "alpha") return a.name.localeCompare(b.name);
      return b.pct - a.pct || b.seen - a.seen || a.name.localeCompare(b.name);
    });
    return cur;
  }

  function renderTaxonomySidebar() {
    const listEl = $("taxonomyCompletionList");
    const entries = computeCompletionEntries();
    const tab = state.taxonomyRankTab;
    const byRank = tab === "all" ? entries : entries.filter((e) => e.rankKey === tab);
    const filtered = filterAndSortPctEntries(byRank, {
      rankSels: {
        kingdom: $("taxPctKingdomFilter"),
        phylum: $("taxPctPhylumFilter"),
        taxClass: $("taxPctClassFilter"),
        order: $("taxPctOrderFilter"),
        group: $("taxPctGroupFilter"),
        family: $("taxPctFamilyFilter"),
        genus: $("taxPctGenusFilter")
      },
      sortSel: $("taxPctSortSelect")
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state"><h4>No matching wild native taxa</h4>Try switching Kingdom/Group filters or log a living Wild Native sighting.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((e) => {
      const isSelected = state.selectedTaxonFilter &&
        state.selectedTaxonFilter.rank === e.rankKey &&
        state.selectedTaxonFilter.value.toLowerCase() === e.name.toLowerCase();
      const barWidth = Math.max(e.pct > 0 ? 1.8 : 0, Math.min(100, e.pct));
      return `
        <button type="button" class="taxon-row ${isSelected ? "selected" : ""}" data-rank="${e.rankKey}" data-name="${escapeHtml(e.name)}" title="Filter feed by ${escapeHtml(e.rankLabel)}: ${escapeHtml(e.name)}">
          <div class="taxon-row-top">
            <span class="taxon-name-wrap">
              <span class="taxon-rank-tag">${escapeHtml(e.rankLabel)}</span>
              <span class="taxon-name">${escapeHtml(e.name)}</span>
            </span>
            <span class="taxon-pct">${formatPct(e.pct)}</span>
          </div>
          <div class="taxon-bar-track">
            <div class="taxon-bar-fill" style="width:${barWidth}%"></div>
          </div>
          <div class="taxon-counts">
            <span>${e.seen.toLocaleString()} / ~${e.total.toLocaleString()} species</span>
            <span>${isSelected ? "Filtered" : "Click to filter"}</span>
          </div>
        </button>
      `;
    }).join("");

    listEl.querySelectorAll(".taxon-row").forEach((row) => {
      row.addEventListener("click", () => {
        const rank = row.dataset.rank;
        const name = row.dataset.name;
        if (state.selectedTaxonFilter && state.selectedTaxonFilter.rank === rank && state.selectedTaxonFilter.value === name) {
          state.selectedTaxonFilter = null;
        } else {
          state.selectedTaxonFilter = { rank, value: name };
        }
        renderTaxonomySidebar();
        renderFeedAndMap();
      });
    });
  }

  function buildSightingTableHtml(items) {
    const rowsHtml = items.map((s) => {
      const cm = getConservationMeta(s.conservation);
      const cond = getConditionMeta(s.condition);
      const icon = getGroupIcon(s.group, s.taxClass);
      const hasPhoto = Boolean(s.photo);
      const statusBadge = `badge-${s.status}`;
      const myOwnerId = getMyStarOwnerId();
      const starred = isSightingStarred(myOwnerId, s.id);
      return `
        <tr class="clickable-encyc-row" data-open-encyc-id="${escapeHtml(s.id)}" title="Click to open full Encyclopedia dossier for ${escapeHtml(s.commonName)}">
          <td>
            <div class="table-species-cell">
              <button type="button" class="star-btn-inline ${starred ? "is-starred" : ""}" data-star-owner="${escapeHtml(myOwnerId)}" data-star-id="${escapeHtml(s.id)}" data-star-label="${escapeHtml(s.commonName)}" title="${starred ? "Unstar sighting" : "Star favorite sighting"}" aria-label="${starred ? "Unstar" : "Star"} ${escapeHtml(s.commonName)}">${starred ? "&#9733;" : "&#9734;"}</button>
              <img
                class="table-thumb ${hasPhoto ? "" : "no-zoom"}"
                src="${escapeHtml(hasPhoto ? s.photo : icon)}"
                alt="${escapeHtml(s.commonName)}"
                ${hasPhoto ? `data-lightbox-id="${escapeHtml(s.id)}"` : ""}
              />
              <div>
                <div style="font-weight:600;">${escapeHtml(s.commonName)}</div>
                <div class="table-sci">${escapeHtml(s.scientificName || "—")}</div>
              </div>
            </div>
          </td>
          <td><span class="badge ${cm.badgeClass}">${cm.code}</span></td>
          <td>${isDomesticSighting(s) ? `<span class="mono-inline" style="font-size:0.66rem;color:var(--text-muted);">Domestic · 0 pts</span>` : (s.rarity ? (() => { const rv = Number(s.rarity.v) || 0; const tag = rv < 6 ? ` (old v${rv || 2})` : (s.rarity.localYearCount === null || s.rarity.localYearCount === undefined ? ` (est.)` : ""); return `<span class="badge ${escapeHtml(s.rarity.badgeClass)} badge-rarity" data-rarity-id="${escapeHtml(s.id)}" title="${escapeHtml(tag ? (tag.includes("old") ? "Older score — upgrading to v6 (life-stage × season + multi-source density)" : "Estimated offline — retries automatically on next refresh") : s.rarity.placeNote)}">${escapeHtml(s.rarity.tier)} · ${s.rarity.score}${tag}</span>`; })() : `<span class="mono-inline" style="font-size:0.66rem;color:var(--text-muted);">Scoring...</span>`)}</td>
          <td><span class="badge ${cond.badgeClass}">${escapeHtml(cond.label)}</span></td>
          <td><span class="badge ${statusBadge}">${escapeHtml(s.status)}</span></td>
          <td style="white-space:nowrap;color:var(--text-secondary);">${escapeHtml(s.location)}</td>
          <td style="white-space:nowrap;font-family:var(--font-mono);font-size:0.75rem;color:var(--text-muted);">${escapeHtml(formatDisplayDate(s.datetime))}</td>
          <td style="text-align:right;white-space:nowrap;">
            <button type="button" class="card-action-btn" data-edit-id="${escapeHtml(s.id)}">Edit</button>
            <button type="button" class="card-action-btn danger" data-delete-id="${escapeHtml(s.id)}">Delete</button>
          </td>
        </tr>
      `;
    }).join("");

    return `
      <div class="table-wrap">
        <table class="sightings-table">
          <thead>
            <tr>
              <th>Species</th>
              <th>Rank</th>
              <th>Rarity</th>
              <th>Condition</th>
              <th>Status</th>
              <th>Location</th>
              <th>Date</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  function buildSightingCardsHtml(items, isSignSection = false) {
    const cardsHtml = items.map((s) => {
      const cm = getConservationMeta(s.conservation);
      const cond = getConditionMeta(s.condition);
      const icon = getGroupIcon(s.group, s.taxClass);
      const hasPhoto = Boolean(s.photo);
      const taxTrail = [s.taxClass, s.order, s.family, s.genus].filter(Boolean).join(" › ");

      const mediaHtml = hasPhoto
        ? `<img src="${escapeHtml(s.photo)}" alt="${escapeHtml(s.commonName)}" data-lightbox-id="${escapeHtml(s.id)}" />`
        : `<div class="card-media-placeholder"><img src="${escapeHtml(icon)}" alt="" /><span style="font-family:var(--font-mono);font-size:0.68rem;">${escapeHtml(s.group || s.taxClass || "Wildlife")}</span></div>`;

      const myOwnerId = getMyStarOwnerId();
      const starred = isSightingStarred(myOwnerId, s.id);

      return `
        <article class="sighting-card clickable-encyc-card ${isSignSection ? "sign-card" : ""}" data-open-encyc-id="${escapeHtml(s.id)}" title="Click to open full Encyclopedia dossier for ${escapeHtml(s.commonName)}">
          <div class="card-media">
            ${mediaHtml}
            ${s.videoPath ? `<span class="video-pill-badge">&#9654; VIDEO</span>` : (s.audioPath ? `<button type="button" class="audio-pill-badge" data-play-audio-path="${escapeHtml(s.audioPath)}" title="Play recorded wildlife sound">&#9834; AUDIO</button>` : "")}
            ${hasPhoto ? buildPhotoCreditPillHtml("mine", "Your Photo", `Original photo by ${getMyPhotoAuthorName()} — not pulled from online!`) : ""}
            <button type="button" class="star-btn ${starred ? "is-starred" : ""}" data-star-owner="${escapeHtml(myOwnerId)}" data-star-id="${escapeHtml(s.id)}" data-star-label="${escapeHtml(s.commonName)}" title="${starred ? "Remove from Starred" : "Add to Starred"}" aria-label="${starred ? "Unstar" : "Star"} ${escapeHtml(s.commonName)}" aria-pressed="${starred ? "true" : "false"}">${starred ? "&#9733;" : "&#9734;"}</button>
            <div class="card-media-overlay">
              <span class="badge ${cm.badgeClass}" title="${escapeHtml(cm.label)}">${cm.code}</span>
              <span class="badge ${cond.badgeClass}">${escapeHtml(cond.label)}</span>
            </div>
          </div>
          <div class="card-body">
            <div class="card-title-row">
              <div>
                ${hasPhoto ? `<div class="card-owner-tag">&#10003; Original by ${escapeHtml(getMyPhotoAuthorName())}</div>` : ""}
                <h3 class="card-common">${escapeHtml(s.commonName)}</h3>
                <div class="card-sci">${escapeHtml(s.scientificName || "Scientific name unspecified")}</div>
              </div>
            </div>

            <div class="card-badges">
              ${isSignSection ? `<span class="badge badge-remains">${isDomesticSighting(s) ? "Domestic Only" : "Sign Only"}</span>` : ""}
              ${!isDomesticSighting(s) && s.rarity ? (() => { const rv = Number(s.rarity.v) || 0; const tag = rv < 6 ? ` (old v${rv || 2})` : (s.rarity.localYearCount === null || s.rarity.localYearCount === undefined ? ` (est.)` : ""); return `<button type="button" class="badge ${escapeHtml(s.rarity.badgeClass)} badge-rarity" data-rarity-id="${escapeHtml(s.id)}" title="${escapeHtml(tag ? (tag.includes("old") ? "Older score — upgrading to v6 (life-stage × season + multi-source density)" : "Estimated offline — retries automatically") : "Click for multi-source rarity, density & life-stage breakdown")}">${escapeHtml(s.rarity.tier)} &middot; ${s.rarity.score}${tag}</button>`; })() : ""}
              ${(() => {
                if (!FRIENDS || isSignSection || isDomesticSighting(s)) return "";
                const bd = FRIENDS.getSightingPointsBreakdown(s);
                const cdInfo = FRIENDS.evaluateSameIndividualCooldowns ? FRIENDS.evaluateSameIndividualCooldowns(state.sightings).get(String(s.id)) : null;
                const adjPts = cdInfo ? cdInfo.points : bd.total;
                const vBadge = bd.variantBonus >= 150
                  ? `<span class="badge ${escapeHtml(bd.variant.badgeClass)}" title="${escapeHtml(bd.variant.label)} (+${bd.variantBonus.toLocaleString()} pts)">&#10024; ${escapeHtml(bd.variant.label.split("(")[0].trim())} +${bd.variantBonus.toLocaleString()}</span>`
                  : (bd.variantBonus > 0 ? `<span class="badge badge-sign" title="${escapeHtml(bd.variant.label)} (+${bd.variantBonus} pts)">${escapeHtml(bd.variant.label.split("(")[0].trim())} +${bd.variantBonus}</span>` : "");
                const pStyle = cdInfo && cdInfo.multiplier === 0
                  ? `color:#a1a1aa;border-color:rgba(161,161,170,0.35);background:rgba(161,161,170,0.08);font-size:0.65rem;`
                  : cdInfo && cdInfo.multiplier < 1
                    ? `color:#fdba74;border-color:rgba(249,115,22,0.4);background:rgba(249,115,22,0.1);font-size:0.65rem;`
                    : `color:#fcd34d;border-color:rgba(245,158,11,0.32);background:rgba(245,158,11,0.09);font-size:0.65rem;`;
                const pSuffix = cdInfo && cdInfo.reason === "manual"
                  ? " • same indiv."
                  : cdInfo && cdInfo.reason === "cooldown_24h"
                    ? " • 24h repeat"
                    : cdInfo && cdInfo.reason === "cooldown_7d"
                      ? " • 25% repeat"
                      : "";
                const pBadge = `<span class="mono-pill" style="${pStyle}" title="${escapeHtml(cdInfo?.note || "Full wild living points")}">+${adjPts.toLocaleString()} pts${pSuffix}</span>`;
                return `${vBadge}${pBadge}`;
              })()}
              <span class="badge badge-${escapeHtml(s.status)}">${escapeHtml(s.status)}</span>
              <span class="badge badge-domestic">${escapeHtml(s.origin)}</span>
              ${s.group ? `<span class="badge badge-dd">${escapeHtml(s.group)}</span>` : ""}
            </div>

            ${taxTrail ? `<div class="card-taxonomy">${escapeHtml(taxTrail)}</div>` : ""}

            <div class="card-meta-list">
              <div class="card-meta-item" title="${escapeHtml(s.location)}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                <span>${escapeHtml(s.location)}</span>
                ${hasValidCoords(s.lat, s.lng) ? `<span class="badge badge-alive" style="margin-left:auto;font-size:0.6rem;padding:1px 5px;" title="${s.lat.toFixed(6)}, ${s.lng.toFixed(6)}">GPS</span>` : ""}
              </div>
              <div class="card-meta-item">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg>
                <span>${escapeHtml(formatDisplayDate(s.datetime))}</span>
              </div>
            </div>

            ${s.notes ? `<div class="card-notes">${escapeHtml(s.notes)}</div>` : ""}

            <div class="card-footer">
              <span class="mono-inline" style="font-size:0.68rem;color:var(--text-muted);">${escapeHtml(cm.label)}</span>
              <div class="card-actions-right">
                <button type="button" class="card-action-btn" data-share-card-id="${escapeHtml(s.id)}" title="Generate &amp; share a trading-card image">Card</button>
                <button type="button" class="card-action-btn" data-range-card-id="${escapeHtml(s.id)}" title="Show range map &amp; seasonal migration path">Range</button>
                <button type="button" class="card-action-btn" data-encyc-card-id="${escapeHtml(s.id)}" title="Open full species encyclopedia">Info</button>
                ${hasPhoto ? `<button type="button" class="card-action-btn" data-ai-card-id="${escapeHtml(s.id)}" title="Smart AI Identify this photo">AI ID</button>` : ""}
                <button type="button" class="card-action-btn" data-edit-id="${escapeHtml(s.id)}">Edit</button>
                <button type="button" class="card-action-btn danger" data-delete-id="${escapeHtml(s.id)}">Delete</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join("");

    return `<div class="sightings-grid">${cardsHtml}</div>`;
  }

  // ---------- Starred Sightings State (Own + Friends', Local + Supabase Sync) ----------
  const STARRED_STORAGE_KEY = "wildspot_starred_v1";
  let activeFeedSection = "all"; // "all" | "living" | "signs" | "starred"
  let activeStarredScope = "all"; // "all" | "mine" | "friends"
  let showOnlyStarredFriends = false;
  let starredKeysMap = {}; // { "ownerId::sightingId": createdAtIso }
  let starredExtraFriendSightings = []; // fetched when a starred friend sighting is older than the latest 60
  let starredLoadedFromCloud = false;

  function loadLocalStarred() {
    try {
      const raw = localStorage.getItem(STARRED_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        starredKeysMap = parsed;
      } else if (Array.isArray(parsed)) {
        const m = {};
        parsed.forEach((k) => { if (typeof k === "string") m[k] = new Date().toISOString(); });
        starredKeysMap = m;
      }
    } catch {
      starredKeysMap = {};
    }
  }

  function saveLocalStarred() {
    try {
      localStorage.setItem(STARRED_STORAGE_KEY, JSON.stringify(starredKeysMap));
    } catch {
      // ignore storage quota errors
    }
  }

  function getMyStarOwnerId() {
    return CLOUD?.getCurrentUser?.()?.id || "local";
  }

  function starKey(ownerId, sightingId) {
    return `${String(ownerId || "local")}::${String(sightingId || "")}`;
  }

  function isSightingStarred(ownerId, sightingId) {
    const id = String(sightingId || "");
    if (!id) return false;
    const owner = String(ownerId || "local");
    if (starredKeysMap[starKey(owner, id)]) return true;
    // Match pre-sign-in local stars on user's own sightings seamlessly
    const myId = CLOUD?.getCurrentUser?.()?.id || "";
    if (myId && (owner === myId || owner === "local")) {
      return Boolean(starredKeysMap[starKey(myId, id)] || starredKeysMap[starKey("local", id)]);
    }
    return false;
  }

  function removeLocalStarForSighting(sightingId) {
    const id = String(sightingId || "");
    const myId = CLOUD?.getCurrentUser?.()?.id || "";
    let changed = false;
    [starKey("local", id), ...(myId ? [starKey(myId, id)] : [])].forEach((k) => {
      if (k in starredKeysMap) {
        delete starredKeysMap[k];
        changed = true;
      }
    });
    if (changed) saveLocalStarred();
  }

  function getCombinedStarredItems(searchQuery = "") {
    const myId = CLOUD?.getCurrentUser?.()?.id || "";
    const q = String(searchQuery || "").trim().toLowerCase();
    const seen = new Set();
    const ownItems = [];
    const friendItems = [];

    // 1. Own sightings
    const myMap = new Map(state.sightings.map((s) => [String(s.id), s]));
    Object.keys(starredKeysMap).forEach((k) => {
      const idx = k.indexOf("::");
      if (idx === -1) return;
      const ownerId = k.slice(0, idx);
      const sigId = k.slice(idx + 2);
      if (ownerId === "local" || (myId && ownerId === myId)) {
        const s = myMap.get(sigId);
        if (!s || seen.has(`mine::${sigId}`)) return;
        seen.add(`mine::${sigId}`);
        ownItems.push({ ...s, _starredAt: starredKeysMap[k] || "", _isMine: true, _ownerId: myId || "local" });
      }
    });

    // 2. Friends' sightings (latest 60 + any extra fetched starred rows)
    const frPool = new Map();
    (starredExtraFriendSightings || []).forEach((r) => {
      if (r && r.user_id && r.id) frPool.set(`${r.user_id}::${r.id}`, r);
    });
    (friendsCache.friendSightings || []).forEach((r) => {
      if (r && r.user_id && r.id) frPool.set(`${r.user_id}::${r.id}`, r);
    });

    Object.keys(starredKeysMap).forEach((k) => {
      const idx = k.indexOf("::");
      if (idx === -1) return;
      const ownerId = k.slice(0, idx);
      const sigId = k.slice(idx + 2);
      if (ownerId === "local" || (myId && ownerId === myId)) return;
      const row = frPool.get(`${ownerId}::${sigId}`);
      if (!row || seen.has(`${ownerId}::${sigId}`)) return;
      seen.add(`${ownerId}::${sigId}`);
      friendItems.push({ ...row, _starredAt: starredKeysMap[k] || "", _isMine: false, _ownerId: ownerId });
    });

    const matchesQ = (item) => {
      if (!q) return true;
      const prof = item._isMine ? null : (friendsCache.profileMap?.[item._ownerId] || {});
      const hay = [
        item.commonName, item.common_name,
        item.scientificName, item.scientific_name,
        item.location, item.notes,
        item.taxClass, item.tax_class, item.group, item.tax_group,
        item.family, item.genus,
        prof?.display_name, prof?.username
      ].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(q);
    };

    const byStarredDesc = (a, b) => String(b._starredAt || "").localeCompare(String(a._starredAt || ""));
    return {
      own: ownItems.filter(matchesQ).sort(byStarredDesc),
      friends: friendItems.filter(matchesQ).sort(byStarredDesc),
      totalAll: ownItems.length + friendItems.length,
      totalOwn: ownItems.length,
      totalFriends: friendItems.length
    };
  }

  function updateStarredTabCount() {
    const el = $("feedTabStarredCount");
    if (!el) return;
    const { totalAll } = getCombinedStarredItems("");
    el.textContent = String(totalAll);
  }

  async function syncStarredFromCloud() {
    if (!FRIENDS || !CLOUD?.getCurrentUser?.()) return;
    try {
      const myId = CLOUD.getCurrentUser().id;
      const rows = await FRIENDS.fetchStarredSightings();
      const cloudMap = {};
      const missingFriendRefs = [];
      const frIds = new Set((friendsCache.friendSightings || []).map((r) => `${r.user_id}::${r.id}`));

      (rows || []).forEach((r) => {
        const k = starKey(r.owner_id, r.sighting_id);
        cloudMap[k] = r.created_at || new Date().toISOString();
        if (r.owner_id !== myId && !frIds.has(`${r.owner_id}::${r.sighting_id}`)) {
          missingFriendRefs.push({ owner_id: r.owner_id, sighting_id: r.sighting_id });
        }
      });

      // Keep any offline "local::" stars that belong to user's own sightings & migrate them up silently
      const mySightingIds = new Set(state.sightings.map((s) => String(s.id)));
      Object.entries(starredKeysMap).forEach(([k, ts]) => {
        if (k.startsWith("local::")) {
          const sigId = k.slice(7);
          if (mySightingIds.has(sigId)) {
            const targetK = starKey(myId, sigId);
            if (!cloudMap[targetK]) {
              cloudMap[targetK] = ts;
              FRIENDS.starSighting(myId, sigId).catch(() => {});
            }
          }
        }
      });

      starredKeysMap = cloudMap;
      starredLoadedFromCloud = true;
      saveLocalStarred();

      if (missingFriendRefs.length) {
        try {
          starredExtraFriendSightings = await FRIENDS.fetchSightingsByRefs(missingFriendRefs);
        } catch {
          starredExtraFriendSightings = [];
        }
      } else {
        starredExtraFriendSightings = [];
      }

      updateStarredTabCount();
      renderFeed(getFilteredSightings());
      if (activePageTab === "friends") renderFriendsSightingsOnly();
    } catch {
      // keep existing local stars gracefully if offline
    }
  }

  async function toggleStarSighting(ownerId, sightingId, label = "Sighting") {
    const id = String(sightingId || "");
    if (!id) return;
    const myId = CLOUD?.getCurrentUser?.()?.id || "";
    const normalizedOwner = String(ownerId || myId || "local");
    const wasStarred = isSightingStarred(normalizedOwner, id);

    // Optimistic local update
    if (wasStarred) {
      delete starredKeysMap[starKey(normalizedOwner, id)];
      if (myId && (normalizedOwner === myId || normalizedOwner === "local")) {
        delete starredKeysMap[starKey("local", id)];
        delete starredKeysMap[starKey(myId, id)];
      }
    } else {
      starredKeysMap[starKey(myId ? normalizedOwner : "local", id)] = new Date().toISOString();
    }
    saveLocalStarred();
    updateStarredTabCount();
    renderFeed(getFilteredSightings());
    if (activePageTab === "friends") renderFriendsSightingsOnly();

    if (myId && FRIENDS) {
      const cloudOwner = normalizedOwner === "local" ? myId : normalizedOwner;
      try {
        if (wasStarred) {
          await FRIENDS.unstarSighting(cloudOwner, id);
        } else {
          await FRIENDS.starSighting(cloudOwner, id);
          if (cloudOwner !== myId && typeof FRIENDS.notifyOwnerOfStar === "function") {
            FRIENDS.notifyOwnerOfStar(cloudOwner, id, label).catch(() => {});
          }
        }
      } catch (err) {
        showToast("Star Sync Issue", err?.message || "Saved locally; sign in & reconnect to sync.", "warn");
      }
    }

    showToast(
      wasStarred ? "Removed from Starred" : "Added to Starred",
      wasStarred ? `Unstarred "${label}".` : `★ Starred "${label}" in your favorites list!`,
      wasStarred ? "info" : "success",
      { duration: 2400 }
    );
  }

  function buildFriendCardHtml(s, showStarBtn = true) {
    const prof = friendsCache.profileMap?.[s.user_id] || { display_name: "Friend", username: "" };
    const cm = getConservationMeta(s.conservation);
    const cond = getConditionMeta(s.condition);
    const icon = getGroupIcon(s.tax_group, s.tax_class);
    const hasPhoto = Boolean(s.photo);
    const starred = isSightingStarred(s.user_id, s.id);
    const ownerName = prof.display_name || prof.username || "Friend";
    const media = hasPhoto
      ? `<img src="${escapeHtml(s.photo)}" alt="${escapeHtml(s.common_name)}" data-friend-lightbox="${escapeHtml(s.user_id)}::${escapeHtml(s.id)}" style="width:100%;height:145px;object-fit:cover;display:block;border-bottom:1px solid var(--border);cursor:zoom-in;" />`
      : `<div class="card-media-placeholder" style="height:120px;"><img src="${escapeHtml(icon)}" alt="" style="width:58px;height:58px;" /></div>`;
    return `
      <article class="sighting-card friend-starred-card clickable-encyc-card" data-open-friend-encyc="${escapeHtml(s.user_id)}::${escapeHtml(s.id)}" title="Click to open full Encyclopedia dossier for ${escapeHtml(s.common_name)}">
        <div style="position:relative;">
          ${media}
          ${s.video_path ? `<span class="video-pill-badge">&#9654; VIDEO</span>` : (s.audio_path ? `<button type="button" class="audio-pill-badge" data-play-audio-path="${escapeHtml(s.audio_path)}" title="Play friend's sound recording">&#9834; AUDIO</button>` : "")}
          ${hasPhoto ? buildPhotoCreditPillHtml("friend", `${ownerName}'s Photo`, `Original field photo shared by your friend ${ownerName}`) : ""}
          ${showStarBtn ? `<button type="button" class="star-btn ${starred ? "is-starred" : ""}" data-star-owner="${escapeHtml(s.user_id)}" data-star-id="${escapeHtml(s.id)}" data-star-label="${escapeHtml(s.common_name)}" title="${starred ? "Remove from Starred" : "Star friend's sighting"}" aria-label="${starred ? "Unstar" : "Star"} ${escapeHtml(s.common_name)}" aria-pressed="${starred ? "true" : "false"}">${starred ? "&#9733;" : "&#9734;"}</button>` : ""}
          <div class="card-media-overlay">
            <span class="badge ${cm.badgeClass}">${cm.code}</span>
            <span class="badge ${cond.badgeClass}">${escapeHtml(cond.label)}</span>
          </div>
        </div>
        <div class="card-body">
          <div class="encyc-item-sci" style="color:var(--sky);font-style:normal;">Spotted by <strong>${escapeHtml(ownerName)}</strong></div>
          <h3 class="card-common">${escapeHtml(s.common_name)}</h3>
          <div class="card-sci">${escapeHtml(s.scientific_name || "")}</div>
          <div class="card-meta-list">
            <div class="card-meta-item"><span>${escapeHtml(s.location || "")}</span></div>
            <div class="card-meta-item"><span>${escapeHtml(formatDisplayDate(s.datetime))}</span></div>
          </div>
          ${(() => {
            const bd = FRIENDS ? FRIENDS.getSightingPointsBreakdown(s) : null;
            const hasVar = bd && bd.variantBonus >= 150;
            const countable = countsAsWildLiving(s);
            const dom = isDomesticSighting(s);
            const rv = Number(s.rarity?.v) || 0;
            const legacyTag = s.rarity && rv < 6 ? ` (old v${rv || 2})` : "";
            const rBadge = !dom && s.rarity ? `<span class="badge ${escapeHtml(s.rarity.badgeClass)}" title="${legacyTag ? "Older score — updates automatically when your friend updates to v123!" : "Scored with v6 (multi-source density + life-stage × season)"}">${escapeHtml(s.rarity.tier)} · ${s.rarity.score}${legacyTag}</span>` : (dom ? `<span class="badge badge-remains">Domestic Only</span>` : "");
            const vBadge = countable && hasVar ? `<span class="badge ${escapeHtml(bd.variant.badgeClass)}" title="${escapeHtml(bd.variant.label)} (+${bd.variantBonus} pts)">&#10024; ${escapeHtml(bd.variant.label.split("(")[0].trim())} +${bd.variantBonus}</span>` : "";
            const pBadge = countable && bd ? `<span class="mono-pill" style="color:#fcd34d;border-color:rgba(245,158,11,0.35);background:rgba(245,158,11,0.1);">+${bd.total.toLocaleString()} pts</span>` : "";
            return (rBadge || vBadge || pBadge) ? `<div style="display:flex;gap:0.35rem;flex-wrap:wrap;align-items:center;">${rBadge}${vBadge}${pBadge}</div>` : "";
          })()}
        </div>
      </article>
    `;
  }

  function openFriendPhotoLightbox(ownerId, sightingId) {
    const row = (friendsCache.friendSightings || []).find((r) => r.user_id === ownerId && String(r.id) === String(sightingId))
      || (starredExtraFriendSightings || []).find((r) => r.user_id === ownerId && String(r.id) === String(sightingId));
    if (!row || (!row.photo && !row.video_path)) return;
    const prof = friendsCache.profileMap?.[ownerId] || { display_name: "Friend", username: "" };
    openLightboxGallery([{
      url: row.photo || "",
      fullUrl: row.photo || "",
      videoPath: row.video_path || "",
      creditType: "friend",
      creditLabel: `FRIEND'S ORIGINAL PHOTO • By ${prof.display_name || prof.username}`,
      caption: `${row.common_name} (${row.scientific_name || "unknown"}) — Spotted by ${prof.display_name || prof.username} • ${row.location || ""} • ${formatDisplayDate(row.datetime)}`
    }], 0);
  }

  function renderFeed(filtered) {
    const container = $("sightingsFeedContainer");
    const livingItems = filtered.filter(countsAsWildLiving);
    const signItems = filtered.filter((s) => !countsAsWildLiving(s));
    const starredData = getCombinedStarredItems($("feedSearchInput")?.value || "");

    $("feedCountBadge").textContent = String(activeFeedSection === "starred" ? (starredData.own.length + starredData.friends.length) : filtered.length);
    if ($("feedTabAllCount")) $("feedTabAllCount").textContent = String(filtered.length);
    if ($("feedTabLivingCount")) $("feedTabLivingCount").textContent = String(livingItems.length);
    if ($("feedTabSignsCount")) $("feedTabSignsCount").textContent = String(signItems.length);
    if ($("feedTabStarredCount")) $("feedTabStarredCount").textContent = String(starredData.totalAll);
    $("clearFiltersBtn").classList.toggle("hidden", !hasActiveFilters());

    const chip = $("activeTaxonChip");
    if (state.selectedTaxonFilter) {
      const rankLabel = TAXON_RANKS.find((r) => r.key === state.selectedTaxonFilter.rank)?.label || state.selectedTaxonFilter.rank;
      $("activeTaxonChipText").textContent = `${rankLabel}: ${state.selectedTaxonFilter.value}`;
      chip.classList.remove("hidden");
    } else {
      chip.classList.add("hidden");
    }

    const renderGroup = (items, isSignSection) =>
      state.viewMode === "table"
        ? buildSightingTableHtml(items)
        : buildSightingCardsHtml(items, isSignSection);

    const sectionsHtml = [];

    const sortMode = $("feedSortSelect")?.value || "newest";
    const subHint = sortMode === "related"
      ? "Grouped by Kingdom › Phylum › Class › Order › Family › Genus"
      : (sortMode === "points_desc" ? "Ordered highest → lowest points (rarity + mutations)" : "Counted toward Life List & 100% Badges");

    if (activeFeedSection === "all" || activeFeedSection === "living") {
      if (livingItems.length) {
        sectionsHtml.push(`
          <div class="feed-subsection">
            <div class="feed-subsection-header">
              <h3 class="feed-subsection-title">
                <span class="sec-dot sec-dot-living"></span>
                <span>Living Animals &amp; Organisms</span>
                <span class="mono-pill">${livingItems.length}</span>
              </h3>
              <span style="font-family:var(--font-mono);font-size:0.7rem;color:var(--emerald);">${subHint}</span>
            </div>
            ${renderGroup(livingItems, false)}
          </div>
        `);
      } else if (activeFeedSection === "living") {
        sectionsHtml.push(`<div class="empty-state"><h4>No living sightings match</h4>Try clearing your filters or switch to Animal Signs &amp; Remains.</div>`);
      }
    }

    if (activeFeedSection === "all" || activeFeedSection === "signs") {
      if (signItems.length) {
        sectionsHtml.push(`
          <div class="feed-subsection">
            <div class="feed-subsection-header">
              <h3 class="feed-subsection-title">
                <span class="sec-dot sec-dot-sign"></span>
                <span>Animal Signs, Remains &amp; Domestic</span>
                <span class="mono-pill">${signItems.length}</span>
              </h3>
              <span class="feed-subsection-note">Not counted toward wild Life List, badges, points, or challenges</span>
            </div>
            ${renderGroup(signItems, true)}
          </div>
        `);
      } else if (activeFeedSection === "signs") {
        sectionsHtml.push(`<div class="empty-state"><h4>No animal signs, shells, fossils, or remains logged</h4>Log tracks, shed skin, shells, eggs, nests, fossils, feathers, or scat to see them tracked separately here.</div>`);
      }
    }

    if (activeFeedSection === "starred") {
      const showOwn = activeStarredScope === "all" || activeStarredScope === "mine";
      const showFr = activeStarredScope === "all" || activeStarredScope === "friends";
      const filterBar = `
        <div class="feed-subsection-header" style="margin-bottom:0.55rem;">
          <h3 class="feed-subsection-title">
            <span style="color:#fbbf24;font-size:1rem;">&#9733;</span>
            <span>Starred Sightings</span>
            <span class="mono-pill">${starredData.totalAll}</span>
          </h3>
          <div class="starred-subfilters" role="group" aria-label="Filter starred sightings">
            <button type="button" class="starred-pill-btn ${activeStarredScope === "all" ? "active" : ""}" data-starred-scope="all">All (${starredData.totalAll})</button>
            <button type="button" class="starred-pill-btn ${activeStarredScope === "mine" ? "active" : ""}" data-starred-scope="mine">Mine (${starredData.totalOwn})</button>
            <button type="button" class="starred-pill-btn ${activeStarredScope === "friends" ? "active" : ""}" data-starred-scope="friends">Friends' (${starredData.totalFriends})</button>
          </div>
        </div>
      `;
      const parts = [];
      if (showOwn && starredData.own.length) {
        parts.push(`
          <div class="feed-subsection">
            <div class="feed-subsection-header">
              <h4 class="feed-subsection-title" style="font-size:0.86rem;">
                <span class="sec-dot sec-dot-living"></span>
                <span>Your Starred Sightings</span>
                <span class="mono-pill">${starredData.own.length}</span>
              </h4>
            </div>
            ${renderGroup(starredData.own, false)}
          </div>
        `);
      }
      if (showFr && starredData.friends.length) {
        parts.push(`
          <div class="feed-subsection">
            <div class="feed-subsection-header">
              <h4 class="feed-subsection-title" style="font-size:0.86rem;">
                <span style="color:var(--sky);">&#9679;</span>
                <span>Friends' Starred Sightings</span>
                <span class="mono-pill">${starredData.friends.length}</span>
              </h4>
              <span class="feed-subsection-note">Read-only favorites from accepted friends</span>
            </div>
            <div class="friend-sightings-grid">${starredData.friends.map((fr) => buildFriendCardHtml(fr, true)).join("")}</div>
          </div>
        `);
      }
      sectionsHtml.push(
        parts.length
          ? `${filterBar}${parts.join("")}`
          : `${filterBar}<div class="empty-state"><h4>No starred sightings yet</h4>Tap the <strong>&#9734;</strong> star on any of your own sightings or your friends' sightings in the <strong>Friends</strong> tab to save your favorites here.</div>`
      );
    }

    if (!sectionsHtml.length) {
      container.innerHTML = `
        <div class="empty-state">
          <h4>No matching sightings</h4>
          <p>Try clearing your filters or log a new sighting to grow your life list.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = sectionsHtml.join("");

    // Bind starred sub-filter pills & star toggle buttons
    container.querySelectorAll("[data-starred-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeStarredScope = btn.dataset.starredScope || "all";
        renderFeed(getFilteredSightings());
      });
    });
    container.querySelectorAll("[data-star-id]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        toggleStarSighting(btn.dataset.starOwner, btn.dataset.starId, btn.dataset.starLabel || "Sighting");
      });
    });
    container.querySelectorAll("[data-friend-lightbox]").forEach((img) => {
      img.addEventListener("click", () => {
        const raw = img.dataset.friendLightbox || "";
        const idx = raw.indexOf("::");
        if (idx !== -1) openFriendPhotoLightbox(raw.slice(0, idx), raw.slice(idx + 2));
      });
    });

    // Bind edit/delete/lightbox/AI/encyclopedia/rarity/range listeners
    container.querySelectorAll("[data-rarity-id]").forEach((el) => {
      el.addEventListener("click", () => showRarityBreakdownToast(el.dataset.rarityId));
    });
    container.querySelectorAll("[data-share-card-id]").forEach((btn) => {
      btn.addEventListener("click", () => generateAndShareSightingCard(btn.dataset.shareCardId));
    });
    container.querySelectorAll("[data-range-card-id]").forEach((btn) => {
      btn.addEventListener("click", () => openRangeForSighting(btn.dataset.rangeCardId));
    });
    container.querySelectorAll("[data-encyc-card-id]").forEach((btn) => {
      btn.addEventListener("click", () => openEncyclopediaForSighting(btn.dataset.encycCardId));
    });
    container.querySelectorAll("[data-ai-card-id]").forEach((btn) => {
      btn.addEventListener("click", () => openAiModalForSighting(btn.dataset.aiCardId));
    });
    container.querySelectorAll("[data-edit-id]").forEach((btn) => {
      btn.addEventListener("click", () => openLogModalEdit(btn.dataset.editId));
    });
    container.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", () => deleteSighting(btn.dataset.deleteId));
    });
    container.querySelectorAll("[data-lightbox-id]").forEach((img) => {
      img.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openLightbox(img.dataset.lightboxId);
      });
    });
    // Clicking anywhere on a sighting card or table row (outside buttons/links/photo zoom) opens full Encyclopedia info
    container.querySelectorAll("[data-open-encyc-id]").forEach((el) => {
      el.addEventListener("click", (ev) => {
        if (ev.target.closest("button, a, input, select, [data-lightbox-id], [data-friend-lightbox]")) return;
        openEncyclopediaForSighting(el.dataset.openEncycId);
      });
    });
    container.querySelectorAll("[data-open-friend-encyc]").forEach((el) => {
      el.addEventListener("click", (ev) => {
        if (ev.target.closest("button, a, input, select, [data-lightbox-id], [data-friend-lightbox], audio")) return;
        const raw = el.dataset.openFriendEncyc || "";
        const idx = raw.indexOf("::");
        if (idx !== -1) openEncyclopediaForFriendSighting(raw.slice(0, idx), raw.slice(idx + 2));
      });
    });
    bindAudioPlayButtons(container);
  }

  // ---------- Unique Procedural SVG Badge Generator (Rank Frame Shape + Medal Color by %: 10% Bronze, 50% Silver, 100% Gold) ----------
  const BADGE_RANK_THEMES = {
    genus:     { shape: "shield",    rim1: "#9a5b25", rim2: "#f5cfa0", glow: "#d97706", tier: "GENUS" },
    family:    { shape: "hex",       rim1: "#64748b", rim2: "#f1f5f9", glow: "#94a3b8", tier: "FAMILY" },
    order:     { shape: "octagon",   rim1: "#047857", rim2: "#a7f3d0", glow: "#10b981", tier: "ORDER" },
    group:     { shape: "diamond",   rim1: "#b45309", rim2: "#fef08a", glow: "#f59e0b", tier: "GROUP" },
    taxClass:  { shape: "starburst", rim1: "#0369a1", rim2: "#bae6fd", glow: "#38bdf8", tier: "CLASS" },
    phylum:    { shape: "crown",     rim1: "#800000", rim2: "#fda4af", glow: "#e11d48", tier: "PHYLUM" },
    kingdom:   { shape: "laurel",    rim1: "#991b1b", rim2: "#fde047", glow: "#ef4444", tier: "KINGDOM" },
    challenge: { shape: "laurel",    rim1: "#0284c7", rim2: "#fde047", glow: "#38bdf8", tier: "CHALLENGE" }
  };

  function hashStringSeed(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function pickTaxonBadgeGlyph(name, rankKey) {
    const n = String(name || "").toLowerCase();
    // Specific families, genera & orders
    if (/strig|owl|tyto/.test(n)) return "🦉";
    if (/accipitr|buteo|falcon|eagle|hawk|osprey|pandion|bird.*prey|raptor|cathart|vulture/.test(n)) return "🦅";
    if (/corv|jay|crow|raven|cyanocitta/.test(n)) return "🐦";
    if (/anat|duck|goose|swan|spatula|anas|branta/.test(n)) return "🦆";
    if (/ardea|heron|egret|stork|ibis|pelican|pelecan/.test(n)) return "🦩";
    if (/columb|dove|pigeon|zenaida/.test(n)) return "🕊️";
    if (/psittac|ara|macaw|parrot|parakeet/.test(n)) return "🦜";
    if (/peacock|phasian|chicken|turkey|gallif/.test(n)) return "🦚";
    if (/trochil|hummingbird/.test(n)) return "🐦";
    if (/aves|bird|passer|cardinal|lanius|turdus|mimidae|sparrow|sitta/.test(n)) return "🐦";
    if (/crocod|alligator|gator|caiman/.test(n)) return "🐊";
    if (/testud|tortoise|turtle|terrapin|pseudemys|gopherus|chelonia|trachemys|emydid/.test(n)) return "🐢";
    if (/serpent|snake|viper|elapid|naja|cobra|colubr|boa|python|crotal|agkistrodon|thamnophis|nerodia/.test(n)) return "🐍";
    if (/scinc|plestiodon|lizard|skink|anolis|anole|iguana|sceloporus|gecko|hemidactylus|squamat|reptil/.test(n)) return "🦎";
    if (/anura|frog|toad|hyla|bufo|rana|lithobates|amphib/.test(n)) return "🐸";
    if (/caudat|salamander|newt|amphib/.test(n)) return "🦎";
    if (/lepidopt|nymphal|danaus|monarch|butterfly|moth|noctuid|hesperid|papilio|saturn/.test(n)) return "🦋";
    if (/hymenopt|apidae|xylocopa|bee|bombus|vespid|polistes|wasp|evani|ant|formic/.test(n)) return "🐝";
    if (/coleopt|cerambyc|beetle|scarab|coccinell|ladybug|weevil|firefly/.test(n)) return "🪲";
    if (/odonat|dragonfly|damselfly|anax|libellul/.test(n)) return "🪰";
    if (/mantod|mantid|stagmomantis|mantis/.test(n)) return "🦗";
    if (/orthopt|cricket|grasshopper|locust|katydid/.test(n)) return "🦗";
    if (/diptera|musc|fly|mosquito|culicid/.test(n)) return "🪰";
    if (/hemipt|reduvi|zelus|lygae|oncopelt|cicad|assassin|stink|bug/.test(n)) return "🐞";
    if (/insect|hexapod|arthropod/.test(n)) return "🐛";
    if (/arane|spider|argiope|nephila|salticid|arachn/.test(n)) return "🕷️";
    if (/scorp/.test(n)) return "🦂";
    if (/decapod|crab|shrimp|lobster|crustac/.test(n)) return "🦀";
    if (/cephalopod|octopus|squid|cuttlefish/.test(n)) return "🐙";
    if (/gastropod|snail|slug|conch/.test(n)) return "🐌";
    if (/bivalv|clam|oyster|scallop|mussel|mollusc/.test(n)) return "🐚";
    if (/carchar|shark|elasmobranch|selach/.test(n)) return "🦈";
    if (/batoidea|stingray|manta|ray/.test(n)) return "🦈";
    if (/actinopt|mugil|mullet|bass|perch|trout|fish|pisces|teleost|cyprin|centrarch/.test(n)) return "🐟";
    if (/cetac|dolphin|whale|tursiops/.test(n)) return "🐬";
    if (/ursid|ursus|bear/.test(n)) return "🐻";
    if (/canid|canis|wolf|fox|coyote|dog/.test(n)) return "🦊";
    if (/felid|felis|lynx|panther|cat|bobcat/.test(n)) return "🐆";
    if (/cervid|odocoileus|deer|elk|moose/.test(n)) return "🦌";
    if (/procyon|raccoon/.test(n)) return "🦝";
    if (/sciur|squirrel|chipmunk/.test(n)) return "🐿️";
    if (/rodent|mouse|rat|beaver|vole/.test(n)) return "🐭";
    if (/chiropter|bat/.test(n)) return "🦇";
    if (/mammal|chordat/.test(n)) return "🐾";
    if (/pin|conifer|cypress|oak|quercus|tree|palms?|arecac|sabal/.test(n)) return "🌲";
    if (/aster|rosac|orchid|lily|flower|magnoliop|flora|angiosperm|milkweed|asclep/.test(n)) return "🌺";
    if (/poac|grass|fern|polypod|moss|bryophyt|plant/.test(n)) return "🌿";
    if (/fungi|basidiomyc|ascomyc|mushroom|agaric/.test(n)) return "🍄";
    if (/animalia/.test(n)) return "🦁";
    if (rankKey === "challenge") return "🏆";
    if (rankKey === "genus") return "✦";
    return "🧬";
  }

  function findMatchingSightingsForTaxon(rankKey, name) {
    const target = String(name || "").trim().toLowerCase();
    if (!target) return [];
    return state.sightings.filter(
      (s) => countsAsWildLiving(s) && String(s[rankKey] || "").trim().toLowerCase() === target
    );
  }

  function findBestLocalPhotoForTaxon(rankKey, name) {
    const matches = findMatchingSightingsForTaxon(rankKey, name);
    const withPhoto = matches.find((s) => Boolean(s.photo));
    return withPhoto ? withPhoto.photo : "";
  }

  function getTaxonRepresentativeLabel(rankKey, name) {
    const matches = findMatchingSightingsForTaxon(rankKey, name);
    const uniqueCommon = Array.from(new Set(matches.map((s) => String(s.commonName || "").trim()).filter(Boolean)));
    if (uniqueCommon.length === 1) return uniqueCommon[0];
    if (uniqueCommon.length > 1) return `${uniqueCommon[0]} +${uniqueCommon.length - 1}`;
    return "";
  }

  const badgePhotoCache = new Map();
  async function hydrateBadgeTaxonPhotos(targets, renderToken) {
    for (const t of targets) {
      if (renderToken !== trophyRenderToken) return;
      const cacheKey = `${t.rankKey}::${t.name.toLowerCase()}`;
      let url = badgePhotoCache.has(cacheKey) ? badgePhotoCache.get(cacheKey) : null;
      if (url === null) {
        try {
          const res = await fetch(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(t.query || t.name)}&per_page=1&is_active=true`);
          if (res.ok) {
            const json = await res.json();
            const tax = json.results?.[0];
            const photos = Array.isArray(tax?.taxon_photos) ? tax.taxon_photos.map((tp) => tp?.photo?.medium_url).filter(Boolean) : [];
            if (photos.length) {
              // Pick a slightly different angle for family/order if multiple photos exist so badges look distinct yet species-accurate!
              const pickIdx = t.photoVariant && photos.length > t.photoVariant ? t.photoVariant : 0;
              url = photos[pickIdx] || photos[0];
            } else {
              url = tax?.default_photo?.medium_url || "";
            }
          } else {
            url = "";
          }
        } catch {
          url = "";
        }
        badgePhotoCache.set(cacheKey, url || "");
      }

      if (!url || renderToken !== trophyRenderToken) continue;
      const imgEl = document.getElementById(t.imgId);
      if (imgEl) {
        imgEl.setAttribute("href", url);
        imgEl.setAttributeNS("http://www.w3.org/1999/xlink", "href", url);
        imgEl.classList.remove("hidden");
        const fallbackEl = document.getElementById(t.fallbackId);
        if (fallbackEl) fallbackEl.classList.add("hidden");
      }
    }
  }

  let trophyRenderToken = 0;

  function buildUniqueBadgeSvg(rankKey, name, { size = 72, locked = false, photoUrl = "", imgId = "", fallbackId = "", medalTier = "" } = {}) {
    const baseTheme = BADGE_RANK_THEMES[rankKey] || BADGE_RANK_THEMES.genus;
    const medalObj = medalTier && MEDAL_TIERS[medalTier] ? MEDAL_TIERS[medalTier] : null;
    const theme = medalObj ? { ...baseTheme, rim1: medalObj.rim1, rim2: medalObj.rim2, glow: medalObj.glow, tier: medalObj.label } : baseTheme;
    const seed = hashStringSeed(`${rankKey}::${name}`);
    const innerHue = seed % 360;
    const innerHue2 = (innerHue + 42 + (seed % 50)) % 360;
    const dotCount = 3 + (seed % 4); // 3 to 6 unique rim pips
    const uid = `${seed.toString(36)}_${size}_${locked ? "l" : "u"}_${Math.abs(hashStringSeed(imgId || "x")) % 997}`;
    const gradId = `bg_${uid}`;
    const rimId = `rm_${uid}`;
    const clipId = `cp_${uid}`;

    let outerPath = "";
    if (theme.shape === "shield") {
      outerPath = `<path d="M50 5 L88 18 L84 58 Q75 81 50 95 Q25 81 16 58 L12 18 Z" fill="url(#${gradId})" stroke="url(#${rimId})" stroke-width="5" stroke-linejoin="round"/>`;
    } else if (theme.shape === "hex") {
      outerPath = `<polygon points="50,4 91,27 91,73 50,96 9,73 9,27" fill="url(#${gradId})" stroke="url(#${rimId})" stroke-width="5" stroke-linejoin="round"/>`;
    } else if (theme.shape === "octagon") {
      outerPath = `<polygon points="32,5 68,5 95,32 95,68 68,95 32,95 5,68 5,32" fill="url(#${gradId})" stroke="url(#${rimId})" stroke-width="5" stroke-linejoin="round"/>`;
    } else if (theme.shape === "diamond") {
      outerPath = `<polygon points="50,4 96,50 50,96 4,50" fill="url(#${gradId})" stroke="url(#${rimId})" stroke-width="5" stroke-linejoin="round"/>`;
    } else if (theme.shape === "starburst") {
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const r = i % 2 === 0 ? 46 : 38;
        const a = (Math.PI * 2 * i) / 16 - Math.PI / 2;
        pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`);
      }
      outerPath = `<polygon points="${pts.join(" ")}" fill="url(#${gradId})" stroke="url(#${rimId})" stroke-width="4" stroke-linejoin="round"/>`;
    } else if (theme.shape === "crown") {
      outerPath = `<path d="M10 73 L15 25 L36 42 L50 12 L64 42 L85 25 L90 73 Q50 95 10 73 Z" fill="url(#${gradId})" stroke="url(#${rimId})" stroke-width="4.5" stroke-linejoin="round"/>`;
    } else {
      outerPath = `<circle cx="50" cy="50" r="44" fill="url(#${gradId})" stroke="url(#${rimId})" stroke-width="5.5"/><circle cx="50" cy="50" r="37" fill="none" stroke="url(#${rimId})" stroke-width="2" stroke-dasharray="6 4"/>`;
    }

    // Subtle unique constellation pips inside badge rim
    let pips = "";
    for (let i = 0; i < dotCount; i++) {
      const angle = ((Math.PI * 2) / dotCount) * i + ((seed % 60) * Math.PI) / 180;
      const px = (50 + 35 * Math.cos(angle)).toFixed(1);
      const py = (50 + 35 * Math.sin(angle)).toFixed(1);
      pips += `<circle cx="${px}" cy="${py}" r="1.6" fill="${theme.rim2}" opacity="${locked ? "0.25" : "0.78"}"/>`;
    }

    const glyph = pickTaxonBadgeGlyph(name, rankKey);
    const shortMonogram = String(name || "?").replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase();
    const centerMark = glyph === "✦"
      ? `<text id="${fallbackId}" class="${photoUrl ? "hidden" : ""}" x="50" y="58" text-anchor="middle" font-family="JetBrains Mono, monospace" font-weight="800" font-size="25" fill="${theme.rim2}">${escapeHtml(shortMonogram)}</text>`
      : `<text id="${fallbackId}" class="${photoUrl ? "hidden" : ""}" x="50" y="61" text-anchor="middle" font-size="31">${glyph}</text>`;

    return `
      <svg class="unique-badge-svg ${locked ? "is-locked" : ""}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <radialGradient id="${gradId}" cx="35%" cy="28%" r="75%">
            <stop offset="0%" stop-color="hsl(${innerHue}, 62%, ${locked ? "22%" : "36%"})"/>
            <stop offset="65%" stop-color="hsl(${innerHue2}, 48%, ${locked ? "12%" : "18%"})"/>
            <stop offset="100%" stop-color="#0b0b10"/>
          </radialGradient>
          <linearGradient id="${rimId}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${theme.rim2}"/>
            <stop offset="100%" stop-color="${theme.rim1}"/>
          </linearGradient>
          <clipPath id="${clipId}">
            <circle cx="50" cy="50" r="28"/>
          </clipPath>
        </defs>
        ${outerPath}
        ${pips}
        <circle cx="50" cy="50" r="29" fill="rgba(9,9,11,0.75)" stroke="url(#${rimId})" stroke-width="2.4"/>
        ${centerMark}
        <image id="${imgId}" class="${photoUrl ? "" : "hidden"}" href="${escapeHtml(photoUrl || "")}" x="21" y="21" width="58" height="58" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>
      </svg>
    `;
  }

  function renderTrophyCase() {
    const token = ++trophyRenderToken;
    const badges = computeFirstDiscoveryBadges();
    const tab = state.trophyRankTab;
    const filtered = tab === "all"
      ? badges
      : badges.filter((b) => b.rankKey === tab);

    $("trophySummaryText").textContent =
      `${badges.length} ${badges.length === 1 ? "badge" : "badges"} unlocked — each crest displays the real matching species photo inside its rank frame.`;

    const grid = $("trophyGrid");
    const hydrateTargets = [];

    if (!filtered.length) {
      if (tab === "challenge") {
        const myId = CLOUD?.getCurrentUser()?.id;
        const activeCh = (friendsCache?.challenges || []).filter((ch) =>
          myId && (ch.creator_id === myId || (ch.participantIds || []).includes(myId))
        );
        const chPreviews = activeCh.length ? activeCh.slice(0, 6).map((ch, idx) => {
          const goal = Math.max(1, Number(ch.goal_count) || 1);
          const sc = FRIENDS ? FRIENDS.scoreParticipantForChallenge(ch, state.sightings) : 0;
          const pct = Math.min(100, (sc / goal) * 100);
          return `
            <div class="trophy-card locked-preview">
              <div class="trophy-emblem-wrap">
                ${buildUniqueBadgeSvg("challenge", ch.title, { size: 68, locked: true, imgId: `chp_i_${token}_${idx}`, fallbackId: `chp_f_${token}_${idx}` })}
              </div>
              <span class="trophy-rank">Active Challenge &bull; CHALLENGE</span>
              <div class="trophy-name">${escapeHtml(ch.title)}</div>
              <div class="taxon-bar-track" style="margin:0.15rem 0;">
                <div class="taxon-bar-fill lb-bar-fill-avg" style="width:${Math.max(4, pct)}%;"></div>
              </div>
              <div class="trophy-origin">${sc} / ${goal} &bull; Ends ${escapeHtml(ch.end_date)}</div>
            </div>
          `;
        }).join("") : `<div class="empty-state" style="grid-column:1/-1;padding:1rem;">Join or create a challenge in the <strong>Friends</strong> tab to earn unique Challenge Badges!</div>`;

        grid.innerHTML = `
          <div class="trophy-progress-hint">
            <h4>No Challenge Badges unlocked yet</h4>
            <p>Complete your goal in any <strong>Wildlife Challenge</strong> to unlock a unique Sky-Gold Laurel Challenge Crest!</p>
          </div>
          ${chPreviews}
        `;
        renderRegionalTrophiesSection();
        renderRecordTrophiesSection();
        return;
      }

      const closestCats = computeCompletionEntries()
        .filter((e) => tab === "all" || e.rankKey === tab)
        .slice(0, 6);

      const previewCards = closestCats.length
        ? closestCats.map((c, idx) => {
            const theme = BADGE_RANK_THEMES[c.rankKey] || BADGE_RANK_THEMES.genus;
            const localPhoto = findBestLocalPhotoForTaxon(c.rankKey, c.name);
            const imgId = `bdg_img_p_${token}_${idx}`;
            const fallbackId = `bdg_fb_p_${token}_${idx}`;
            if (!localPhoto) {
              hydrateTargets.push({ rankKey: c.rankKey, name: c.name, query: c.name, imgId, fallbackId, photoVariant: 0 });
            }
            return `
              <div class="trophy-card locked-preview">
                <div class="trophy-emblem-wrap">
                  ${buildUniqueBadgeSvg(c.rankKey, c.name, { size: 68, locked: true, photoUrl: localPhoto, imgId, fallbackId })}
                </div>
                <span class="trophy-rank">${escapeHtml(c.rankLabel)} &bull; ${theme.tier}</span>
                <div class="trophy-name">${escapeHtml(c.name)}</div>
                <div class="taxon-bar-track" style="margin:0.15rem 0;">
                  <div class="taxon-bar-fill" style="width:${Math.max(4, c.pct)}%;"></div>
                </div>
                <div class="trophy-origin">${formatPct(c.pct)} (${c.seen.toLocaleString()} / ${c.total.toLocaleString()})</div>
              </div>
            `;
          }).join("")
        : `<div class="empty-state" style="grid-column:1/-1;padding:1rem;">Log Wild Native sightings in this rank to unlock unique badges!</div>`;

      grid.innerHTML = `
        <div class="trophy-progress-hint">
          <h4>No medals unlocked yet${tab !== "all" ? " in this rank" : ""}</h4>
          <p>Reach <strong>10% (&#129353; Bronze)</strong>, <strong>50% (&#129352; Silver)</strong>, or <strong>100% (&#129351; Gold)</strong> in any Wild Native taxonomic group to earn its medal! Each group keeps its own frame shape while its medal metal reflects your completion %.</p>
        </div>
        ${previewCards}
      `;
      if (hydrateTargets.length) hydrateBadgeTaxonPhotos(hydrateTargets, token);
      renderRegionalTrophiesSection();
      renderRecordTrophiesSection();
      return;
    }

    grid.innerHTML = filtered.map((b, idx) => {
      const baseTheme = BADGE_RANK_THEMES[b.rankKey] || BADGE_RANK_THEMES.genus;
      const medalObj = b.medalTier && MEDAL_TIERS[b.medalTier] ? MEDAL_TIERS[b.medalTier] : null;
      const theme = medalObj ? { ...baseTheme, glow: medalObj.glow, tier: medalObj.label } : baseTheme;
      const localPhoto = b.rankKey === "challenge"
        ? (b.targetValue ? findBestLocalPhotoForTaxon("group", b.targetValue) || findBestLocalPhotoForTaxon("family", b.targetValue) : "")
        : findBestLocalPhotoForTaxon(b.rankKey, b.name);
      const repLabel = b.rankKey === "challenge"
        ? (b.isWinner ? "🏆 1st Place" : "Completed")
        : getTaxonRepresentativeLabel(b.rankKey, b.name);
      const imgId = `bdg_img_u_${token}_${idx}`;
      const fallbackId = `bdg_fb_u_${token}_${idx}`;
      if (b.rankKey !== "challenge" && (!localPhoto || b.rankKey !== "genus")) {
        const rankVariantIdx = b.rankKey === "family" ? 1 : (b.rankKey === "order" ? 2 : 0);
        hydrateTargets.push({ rankKey: b.rankKey, name: b.name, query: b.name, imgId, fallbackId, photoVariant: rankVariantIdx });
      } else if (b.rankKey === "challenge" && b.targetValue && !localPhoto) {
        hydrateTargets.push({ rankKey: b.rankKey, name: b.targetValue, query: b.targetValue, imgId, fallbackId, photoVariant: 0 });
      }
      return `
        <div class="trophy-card category-badge" style="--badge-glow:${theme.glow};">
          <div class="trophy-emblem-wrap unlocked">
            ${buildUniqueBadgeSvg(b.rankKey, b.name, { size: 84, locked: false, photoUrl: localPhoto, imgId, fallbackId, medalTier: b.medalTier || "" })}
          </div>
          <span class="trophy-rank">${escapeHtml(b.rankLabel)}</span>
          <div class="trophy-name">${escapeHtml(b.name)}</div>
          ${repLabel ? `<div style="font-size:0.75rem;color:#e4e4e7;font-weight:600;">${escapeHtml(repLabel)}</div>` : ""}
          <div class="trophy-origin">${escapeHtml(b.detail)}</div>
        </div>
      `;
    }).join("");

    if (hydrateTargets.length) hydrateBadgeTaxonPhotos(hydrateTargets, token);
    renderRegionalTrophiesSection();
    renderRecordTrophiesSection();
  }

  let recordTrophyCat = "all";
  let recordTrophyControlsBound = false;
  function renderRecordTrophiesSection() {
    const grid = $("recordTrophyGrid");
    const pill = $("recordTrophyCountPill");
    const tabsEl = $("recordTrophyCatTabs");
    if (!grid || !RECORDS?.computeUserRecordBadges) return;

    if (!recordTrophyControlsBound) {
      recordTrophyControlsBound = true;
      $("recordTrophySearchInput")?.addEventListener("input", () => renderRecordTrophiesSection());
      $("recordTrophyEarnedOnly")?.addEventListener("change", () => renderRecordTrophiesSection());
    }

    if (tabsEl && !tabsEl.dataset.built) {
      tabsEl.dataset.built = "1";
      tabsEl.innerHTML = (RECORDS.RECORD_CATEGORIES || []).map((c) =>
        `<button type="button" class="rank-tab${c.key === recordTrophyCat ? " active" : ""}" data-rec-cat="${escapeHtml(c.key)}">${escapeHtml(c.label)}</button>`
      ).join("");
      tabsEl.querySelectorAll("[data-rec-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          recordTrophyCat = btn.dataset.recCat || "all";
          tabsEl.querySelectorAll("[data-rec-cat]").forEach((b) => b.classList.toggle("active", b === btn));
          renderRecordTrophiesSection();
        });
      });
    }

    const { earned, locked, total } = RECORDS.computeUserRecordBadges(state.sightings);
    if (pill) pill.textContent = `${earned.length} / ${total} earned`;

    const query = String($("recordTrophySearchInput")?.value || "").trim().toLowerCase();
    const earnedOnly = Boolean($("recordTrophyEarnedOnly")?.checked);
    const pool = earnedOnly ? earned : [...earned, ...locked];
    const filtered = pool.filter((r) => {
      if (recordTrophyCat !== "all" && r.category !== recordTrophyCat) return false;
      if (query) {
        const hay = `${r.title} ${r.speciesName} ${r.scientificName} ${r.stat} ${r.fact}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;padding:1rem;">${earnedOnly ? "No recordholder badges earned in this filter yet — keep exploring!" : "No records match that search."}</div>`;
      return;
    }

    grid.innerHTML = filtered.slice(0, 120).map((r, idx) => {
      const scMeta = RECORDS.SCOPE_META?.[r.scope] || { label: "Record", cls: "scope-world" };
      const media = r.unlocked && r.sightingPhoto
        ? `<img class="record-trophy-thumb" src="${escapeHtml(r.sightingPhoto)}" alt="${escapeHtml(r.foundName || r.speciesName)}" />`
        : `<div class="record-trophy-icon">${r.icon || "🏅"}</div>`;
      const onWish = !r.unlocked && wishList.some((w) => !w.found && String(w.commonName || "").toLowerCase() === r.speciesName.toLowerCase());
      return `
        <div class="record-trophy-card ${r.unlocked ? "is-unlocked" : "is-locked"}" data-rec-idx="${idx}" title="${escapeHtml(r.fact)}">
          ${media}
          <span class="record-scope-pill ${scMeta.cls}">${escapeHtml(scMeta.label)}</span>
          <div class="trophy-name" style="font-size:0.8rem;">${escapeHtml(r.title)}</div>
          <div style="font-size:0.74rem;font-weight:700;color:${r.unlocked ? "#fef08a" : "#e4e4e7"};">${escapeHtml(r.unlocked ? r.foundName : r.speciesName)}</div>
          <div class="record-stat-pill">${escapeHtml(r.stat)}</div>
          <div class="trophy-origin" style="font-size:0.64rem;line-height:1.3;">${escapeHtml(r.fact)}</div>
          ${!r.unlocked ? `<button type="button" class="record-wish-btn" data-rec-wish="${idx}"${onWish ? " disabled style=\"opacity:0.6;\"" : ""}>${onWish ? "✓ On Wish List" : "+ Add to Wish List"}</button>` : `<div style="font-size:0.62rem;color:#6ee7b7;font-family:var(--font-mono);">✓ Discovered${r.foundDate ? ` • ${escapeHtml(formatDisplayDate(r.foundDate))}` : ""}</div>`}
        </div>
      `;
    }).join("");

    grid.querySelectorAll("[data-rec-wish]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const r = filtered[Number(btn.dataset.recWish)];
        if (!r) return;
        const exists = wishList.some((w) => String(w.commonName || "").toLowerCase() === r.speciesName.toLowerCase());
        if (!exists) {
          wishList.unshift({ commonName: r.speciesName, season: `${r.title} (${r.stat})`, found: false, createdAt: new Date().toISOString() });
          saveWishList();
          showToast("🎯 Added to Wish List", `"${r.speciesName}" (${r.title}) saved to your Wish List!`, "success");
          renderRecordTrophiesSection();
        }
      });
    });

    grid.querySelectorAll("[data-rec-idx]").forEach((card) => {
      card.addEventListener("click", () => {
        const r = filtered[Number(card.dataset.recIdx)];
        if (!r) return;
        closeModal("trophyModal");
        openEncyclopediaForSpeciesObject({
          commonName: r.unlocked ? (r.foundName || r.speciesName) : r.speciesName,
          scientificName: r.unlocked ? (r.foundSci || r.scientificName) : r.scientificName,
          photo: r.unlocked ? (r.sightingPhoto || "") : ""
        });
      });
    });
  }

  let rankHofFilter = "all";
  let rankHofBound = false;
  let lastRankHofRows = [];
  const TAXON_FRIENDLY_NAMES = {
    animalia: "Animals", plantae: "Plants", fungi: "Fungi", chromista: "Algae & Kelp", protista: "Protists",
    chordata: "Vertebrates & Kin", arthropoda: "Arthropods", mollusca: "Mollusks & Shells", cnidaria: "Jellies & Corals",
    echinodermata: "Starfish & Urchins", annelida: "Segmented Worms", tracheophyta: "Vascular Plants",
    bryophyta: "Mosses", basidiomycota: "Mushrooms & Shelf Fungi", ascomycota: "Sac Fungi & Morels",
    aves: "Birds", mammalia: "Mammals", reptilia: "Reptiles", amphibia: "Amphibians",
    actinopterygii: "Ray-finned Fishes", chondrichthyes: "Sharks & Rays", insecta: "Insects",
    arachnida: "Spiders & Scorpions", malacostraca: "Crabs, Shrimp & Lobsters", merostomata: "Horseshoe Crabs",
    bivalvia: "Clams, Oysters & Scallops", gastropoda: "Snails & Slugs", cephalopoda: "Octopuses & Squid",
    magnoliopsida: "Flowering Plants", liliopsida: "Palms, Grasses & Orchids", pinopsida: "Conifers",
    polypodiopsida: "Ferns", agaricomycetes: "Gilled & Shelf Mushrooms",
    // Bird Orders
    psittaciformes: "Parrots, Macaws & Cockatoos", accipitriformes: "Hawks, Eagles & Osprey",
    falconiformes: "Falcons & Caracaras", strigiformes: "Owls", passeriformes: "Perching / Songbirds",
    piciformes: "Woodpeckers & Toucans", anseriformes: "Ducks, Geese & Swans",
    pelecaniformes: "Pelicans, Herons & Ibises", suliformes: "Cormorants, Anhingas & Boobies",
    charadriiformes: "Gulls, Terns & Shorebirds", apodiformes: "Hummingbirds & Swifts",
    columbiformes: "Pigeons & Doves", gruiformes: "Cranes, Rails & Coots",
    galliformes: "Turkeys, Quail & Pheasants", cathartiformes: "New World Vultures",
    caprimulgiformes: "Nighthawks & Whip-poor-wills", coraciiformes: "Kingfishers",
    cuculiformes: "Cuckoos & Roadrunners", ciconiiformes: "Storks", podicipediformes: "Grebes",
    gaviiformes: "Loons", procellariiformes: "Albatrosses & Shearwaters", sphenisciformes: "Penguins",
    // Reptile & Amphibian Orders
    squamata: "Snakes & Lizards", testudines: "Turtles & Tortoises", crocodilia: "Alligators & Crocodiles",
    anura: "Frogs & Toads", urodela: "Salamanders & Newts", caudata: "Salamanders & Newts",
    // Mammal Orders
    carnivora: "Carnivores (Cats, Dogs, Bears)", cetacea: "Whales & Dolphins", artiodactyla: "Deer, Pigs, Cattle & Whales",
    sirenia: "Manatees & Dugongs", rodentia: "Rodents (Squirrels, Mice, Beavers)", lagomorpha: "Rabbits & Hares",
    chiroptera: "Bats", didelphimorphia: "Opossums", cingulata: "Armadillos", eulipotyphla: "Shrews & Moles",
    primates: "Primates", perissodactyla: "Horses, Rhinos & Tapirs",
    // Invertebrate Orders
    lepidoptera: "Butterflies & Moths", hymenoptera: "Bees, Wasps & Ants", coleoptera: "Beetles",
    odonata: "Dragonflies & Damselflies", hemiptera: "True Bugs & Cicadas", diptera: "Flies & Mosquitoes",
    orthoptera: "Grasshoppers & Crickets", mantodea: "Mantises", blattodea: "Cockroaches & Termites",
    neuroptera: "Lacewings & Antlions", araneae: "Spiders", scorpiones: "Scorpions",
    decapoda: "Crabs, Lobsters & Shrimp", xiphosura: "Horseshoe Crabs",
    // Popular Families
    psittacidae: "True Parrots & Macaws", cacatuidae: "Cockatoos", psittaculidae: "Old World Parrots & Lorikeets",
    accipitridae: "Hawks, Eagles & Kites", pandionidae: "Ospreys", strigidae: "True Owls", tytonidae: "Barn Owls",
    trochilidae: "Hummingbirds", cardinalidae: "Cardinals, Grosbeaks & Buntings", corvidae: "Crows, Jays & Ravens",
    ardeidae: "Herons & Egrets", pelecanidae: "Pelicans", threskiornithidae: "Ibises & Spoonbills",
    picidae: "Woodpeckers", mimidae: "Mockingbirds & Thrashers", turdidae: "Thrushes & Bluebirds",
    anatidae: "Ducks, Geese & Swans", laridae: "Gulls & Terns", columbidae: "Doves & Pigeons",
    troglodytidae: "Wrens", parulidae: "New World Warblers", hirundinidae: "Swallows & Martins",
    alligatoridae: "Alligators & Caimans", crocodylidae: "Crocodiles", colubridae: "Harmless / Colubrid Snakes",
    viperidae: "Vipers & Rattlesnakes", elapidae: "Cobras & Coral Snakes", pythonidae: "Pythons", boidae: "Boas",
    emydidae: "Pond & Box Turtles", testudinidae: "Tortoises", cheloniidae: "Hard-Shelled Sea Turtles",
    dermochelyidae: "Leatherback Sea Turtles", chelydridae: "Snapping Turtles", trionychidae: "Softshell Turtles",
    dactyloidae: "Anoles", scincidae: "Skinks", gekkonidae: "Geckos", iguanidae: "Iguanas",
    hylidae: "Tree Frogs", ranidae: "True Frogs", bufonidae: "True Toads",
    felidae: "Cats", canidae: "Dogs, Foxes & Coyotes", ursidae: "Bears", procyonidae: "Raccoons",
    mustelidae: "Otters, Weasels & Badgers", mephitidae: "Skunks", cervidae: "Deer & Elk",
    sciuridae: "Squirrels & Chipmunks", delphinidae: "Ocean Dolphins", trichechidae: "Manatees",
    nymphalidae: "Brush-footed Butterflies", papilionidae: "Swallowtail Butterflies", saturniidae: "Giant Silk Moths",
    apidae: "Honey & Bumble Bees", vespidae: "Wasps & Hornets", formicidae: "Ants",
    araneidae: "Orb-weaver Spiders", theridiidae: "Cobweb & Widow Spiders", lycosidae: "Wolf Spiders",
    salticidae: "Jumping Spiders", portunidae: "Swimming Crabs",
    fagaceae: "Oaks & Beeches", pinaceae: "Pines, Spruces & Firs", cupressaceae: "Cypresses & Redwoods",
    arecaceae: "Palms", magnoliaceae: "Magnolias", cactaceae: "Cacti", bromeliaceae: "Bromeliads & Spanish Moss",
    apocynaceae: "Milkweeds", polypodiaceae: "Polypody & Resurrection Ferns"
  };

  function getTaxonFriendlyName(val) {
    const clean = String(val || "").trim().toLowerCase();
    return TAXON_FRIENDLY_NAMES[clean] || "";
  }

  function renderRankHallOfFame(allRows) {
    const sec = $("communityRankHallOfFame");
    const container = $("rankHofContainer");
    const pill = $("rankHofCountPill");
    if (!sec || !container) return;

    lastRankHofRows = Array.isArray(allRows) ? allRows : [];
    if (!rankHofBound) {
      rankHofBound = true;
      $("rankHofSearchInput")?.addEventListener("input", () => renderRankHallOfFame(lastRankHofRows));
      $("rankHofModeSelect")?.addEventListener("change", () => renderRankHallOfFame(lastRankHofRows));
      $("rankHofTabs")?.querySelectorAll("[data-hof-rank]").forEach((btn) => {
        btn.addEventListener("click", () => {
          rankHofFilter = btn.dataset.hofRank || "all";
          $("rankHofTabs").querySelectorAll("[data-hof-rank]").forEach((b) => b.classList.toggle("active", b === btn));
          renderRankHallOfFame(lastRankHofRows);
        });
      });
    }

    const mode = $("rankHofModeSelect")?.value || "living";
    const q = String($("rankHofSearchInput")?.value || "").trim().toLowerCase();
    const consRank = { CR: 7, EN: 6, VU: 5, NT: 4, INV: 3, LC: 2, DD: 1 };

    const eligibleRows = lastRankHofRows.filter((r) => {
      if (r.origin === "domestic") return false;
      if (mode === "living") return (Number(r.living_count) || 0) > 0;
      if (mode === "signs") return (Number(r.sign_count) || 0) > 0;
      return (Number(r.living_count) || 0) > 0 || (Number(r.sign_count) || 0) > 0;
    });

    if (!eligibleRows.length) {
      sec.classList.add("hidden");
      return;
    }

    const getScore = (r) => {
      if (mode === "signs") return Number(r.best_sign_rarity_score ?? -1);
      if (mode === "living") return Number(r.best_rarity_score ?? -1);
      return Math.max(Number(r.best_rarity_score ?? -1), Number(r.best_sign_rarity_score ?? -1));
    };
    const isSignWin = (r) => {
      if (mode === "signs") return true;
      if (mode === "living") return false;
      return Number(r.best_sign_rarity_score ?? -1) > Number(r.best_rarity_score ?? -1);
    };

    const rankOrder = [
      { key: "kingdom", label: "Kingdom", defaultOpen: true },
      { key: "phylum", label: "Phylum", defaultOpen: true },
      { key: "taxClass", label: "Class", defaultOpen: true },
      { key: "order", label: "Order", defaultOpen: true },
      { key: "group", label: "Group", defaultOpen: true },
      { key: "family", label: "Family", defaultOpen: false },
      { key: "genus", label: "Genus", defaultOpen: false }
    ];

    const groupedSections = [];
    let totalTaxaCards = 0;

    rankOrder.forEach((rk) => {
      if (rankHofFilter !== "all" && rankHofFilter !== rk.key) return;
      const bucket = new Map();
      eligibleRows.forEach((r) => {
        const rawVal = getCollectiveRankValue(r, rk.key);
        if (!rawVal) return;
        const bKey = rawVal.toLowerCase();
        if (!bucket.has(bKey)) bucket.set(bKey, { name: rawVal, rows: [] });
        bucket.get(bKey).rows.push(r);
      });

      const winners = [];
      bucket.forEach(({ name, rows }) => {
        const nick = getTaxonFriendlyName(name);
        const top = rows.slice().sort((a, b) => {
          const sa = getScore(a);
          const sb = getScore(b);
          if (sb !== sa) return sb - sa;
          return (consRank[b.conservation] || 0) - (consRank[a.conservation] || 0);
        })[0];
        if (!top) return;
        if (q) {
          const hay = `${rk.label} ${name} ${nick} ${top.common_name || ""} ${top.scientific_name || ""} ${top.best_finder_name || ""} ${top.best_location || ""}`.toLowerCase();
          if (!hay.includes(q)) return;
        }
        winners.push({
          rankKey: rk.key,
          rankLabel: rk.label,
          taxonName: name,
          nick,
          row: top,
          countInTaxon: rows.length,
          score: getScore(top),
          signWin: isSignWin(top)
        });
      });

      winners.sort((a, b) => (b.score - a.score) || a.taxonName.localeCompare(b.taxonName));
      if (winners.length) {
        totalTaxaCards += winners.length;
        groupedSections.push({ ...rk, winners });
      }
    });

    sec.classList.remove("hidden");
    if (pill) pill.textContent = `${totalTaxaCards} rank${totalTaxaCards === 1 ? "" : "s"}`;

    if (!groupedSections.length) {
      container.innerHTML = `<div class="empty-state" style="padding:1rem;">No taxonomic rank leaders match "${escapeHtml(q)}".</div>`;
      return;
    }

    const clickRows = [];
    const renderCard = (w) => {
      const idx = clickRows.length;
      clickRows.push(w.row);
      const r = w.row;
      const rcm = getConservationMeta(r.conservation);
      const rIcon = getGroupIcon(r.tax_group, r.tax_class);
      const rTier = (w.signWin ? r.best_sign_rarity_tier : r.best_rarity_tier) || rcm.label;
      const rFinder = (w.signWin ? r.best_sign_finder_name : r.best_finder_name) || "WildSpot Explorer";
      const rLoc = (w.signWin ? r.best_sign_location : r.best_location) || "";
      return `
        <button type="button" class="rank-hof-card" data-hof-idx="${idx}" title="Click to open Encyclopedia dossier">
          <img class="comm-record-thumb" src="${escapeHtml(r.sample_photo || rIcon)}" alt="${escapeHtml(r.common_name)}" />
          <div style="min-width:0;flex:1;">
            <div class="comm-record-kicker">${escapeHtml(w.rankLabel)} &bull; ${escapeHtml(w.taxonName)}${w.nick ? ` <span class="rank-hof-taxon-nick">(${escapeHtml(w.nick)})</span>` : ""}</div>
            <div class="comm-record-name">${escapeHtml(r.common_name)}</div>
            <div class="comm-record-meta">
              <span class="badge ${rcm.badgeClass}" style="font-size:0.55rem;padding:1px 5px;">${rcm.code}</span>
              <span class="comm-record-pill finder">&#128100; ${escapeHtml(rFinder)}</span>
              ${rLoc ? `<span class="comm-record-pill loc">&#128205; ${escapeHtml(rLoc)}</span>` : ""}
              <span class="comm-record-pill">#1 of ${w.countInTaxon}</span>
            </div>
          </div>
          <div class="rank-hof-score">
            <strong>${w.score >= 0 ? w.score : rcm.code}</strong>
            <span>${escapeHtml(rTier)}</span>
          </div>
        </button>
      `;
    };

    const forceFlat = rankHofFilter !== "all" || Boolean(q);
    container.innerHTML = groupedSections.map((secGrp) => {
      if (forceFlat) {
        return `<div class="rank-hof-details" style="border-color:rgba(251,191,36,0.3);">
          <div class="rank-hof-summary" style="cursor:default;">
            <span>&#128081; ${escapeHtml(secGrp.label)} (${secGrp.winners.length})</span>
            <span style="font-size:0.68rem;color:#a1a1aa;">Click any card for Encyclopedia</span>
          </div>
          <div class="rank-hof-grid">${secGrp.winners.map(renderCard).join("")}</div>
        </div>`;
      }
      return `<details class="rank-hof-details"${secGrp.defaultOpen ? " open" : ""}>
        <summary class="rank-hof-summary">
          <span>&#128081; Rarest by ${escapeHtml(secGrp.label)} <span style="color:#fde68a;">(${secGrp.winners.length})</span></span>
          <span style="font-size:0.68rem;color:#a1a1aa;">Toggle to view &#9662;</span>
        </summary>
        <div class="rank-hof-grid">${secGrp.winners.map(renderCard).join("")}</div>
      </details>`;
    }).join("");

    container.querySelectorAll("[data-hof-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const r = clickRows[Number(btn.dataset.hofIdx)];
        if (!r) return;
        openEncyclopediaForSpeciesObject({
          commonName: r.common_name,
          scientificName: r.scientific_name || "",
          kingdom: r.kingdom || "",
          phylum: r.phylum || "",
          taxClass: r.tax_class || "",
          order: r.tax_order || "",
          group: r.tax_group || "",
          family: r.family || "",
          genus: r.genus || "",
          conservation: r.conservation || "DD",
          status: r.status || "native",
          origin: r.origin || "wild",
          photo: r.sample_photo || "",
          datetime: r.last_sighted_at || r.first_sighted_at || ""
        });
      });
    });
  }

  let commVoteScope = "month"; // "month" | "season" | "year"
  let commVotePeriod = "";
  let commVoteNominees = [];
  let commVoteBound = false;
  let commVoteLoading = false;
  let commVoteInitToken = "";

  function getCommunityVotePeriodOptions(scope) {
    const now = new Date();
    const set = new Set();
    const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const curSeason = getSeasonKeyForDate(now);
    const curYear = String(now.getFullYear());

    if (scope === "month") set.add(curMonth);
    else if (scope === "season") set.add(curSeason);
    else set.add(curYear);

    // Harvest additional active periods from community rows & own sightings
    const dates = [];
    (collectiveRows || []).forEach((r) => {
      if (r.last_sighted_at) dates.push(r.last_sighted_at);
      if (r.first_sighted_at) dates.push(r.first_sighted_at);
    });
    (state.sightings || []).forEach((s) => { if (s.datetime) dates.push(s.datetime); });

    dates.forEach((dt) => {
      const d = new Date(dt);
      if (Number.isNaN(d.getTime())) return;
      if (scope === "month") set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
      else if (scope === "season") set.add(getSeasonKeyForDate(d));
      else set.add(String(d.getFullYear()));
    });

    if (scope === "month") {
      return Array.from(set).sort().reverse().map((val) => {
        const [y, m] = val.split("-").map(Number);
        return { value: val, label: `${FULL_MONTH_NAMES[m - 1]} ${y}` };
      });
    }
    if (scope === "season") {
      const rank = { winter: 4, fall: 3, summer: 2, spring: 1 };
      return Array.from(set).sort((a, b) => {
        const [ya, sa] = a.split("-");
        const [yb, sb] = b.split("-");
        return (Number(yb) - Number(ya)) || ((rank[sb] || 0) - (rank[sa] || 0));
      }).map((val) => ({ value: val, label: formatSeasonLabel(val) }));
    }
    return Array.from(set).sort().reverse().map((val) => ({ value: val, label: val }));
  }

  function ensureCommunityVoteInit() {
    if (!commVoteBound) {
      commVoteBound = true;
      $("commVoteScopeTabs")?.querySelectorAll("[data-vote-scope]").forEach((btn) => {
        btn.addEventListener("click", () => {
          commVoteScope = btn.dataset.voteScope || "month";
          $("commVoteScopeTabs").querySelectorAll("[data-vote-scope]").forEach((b) => b.classList.toggle("active", b === btn));
          populateCommVotePeriods();
          loadAndRenderCommunityVotes();
        });
      });
      $("commVotePeriodSelect")?.addEventListener("change", (e) => {
        commVotePeriod = e.target.value;
        loadAndRenderCommunityVotes();
      });
      $("commVoteSearchInput")?.addEventListener("input", () => renderCommunityVoteCards());
    }
    const signedIn = Boolean(CLOUD?.getCurrentUser?.());
    const token = `${signedIn ? "in" : "out"}::${(collectiveRows || []).length}`;
    if (token !== commVoteInitToken) {
      commVoteInitToken = token;
      populateCommVotePeriods();
      loadAndRenderCommunityVotes();
    }
  }

  function populateCommVotePeriods() {
    const sel = $("commVotePeriodSelect");
    const opts = getCommunityVotePeriodOptions(commVoteScope);
    if (!opts.some((o) => o.value === commVotePeriod)) {
      commVotePeriod = opts[0]?.value || "";
    }
    if (sel) {
      sel.innerHTML = opts.map((o) => `<option value="${escapeHtml(o.value)}"${o.value === commVotePeriod ? " selected" : ""}>${escapeHtml(o.label)}</option>`).join("");
    }
  }

  async function loadAndRenderCommunityVotes() {
    const grid = $("commVoteGrid");
    const leader = $("commVoteLeaderBanner");
    if (!grid) return;
    const signedIn = Boolean(CLOUD?.getCurrentUser?.());
    if (!signedIn || !FRIENDS?.fetchCommunityVoteNominees) {
      leader?.classList.add("hidden");
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;padding:1rem;">Sign in to vote for Community Find of the Month, Season &amp; Year!</div>`;
      return;
    }
    if (!commVotePeriod) populateCommVotePeriods();
    commVoteLoading = true;
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;padding:1rem;">Loading nominees &amp; live votes...</div>`;
    try {
      const rows = await FRIENDS.fetchCommunityVoteNominees(commVoteScope, commVotePeriod);
      commVoteNominees = Array.isArray(rows) ? rows : [];
      renderCommunityVoteCards();
    } catch (err) {
      leader?.classList.add("hidden");
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;padding:1rem;">Could not load voting nominees: ${escapeHtml(err?.message || "network error")}</div>`;
    } finally {
      commVoteLoading = false;
    }
  }

  function renderCommunityVoteCards() {
    const grid = $("commVoteGrid");
    const leaderEl = $("commVoteLeaderBanner");
    const statusPill = $("commVoteStatusPill");
    if (!grid) return;

    const myId = CLOUD?.getCurrentUser?.()?.id || "";
    const totalVotes = commVoteNominees.reduce((acc, r) => acc + (Number(r.vote_count) || 0), 0);
    const myVote = commVoteNominees.find((r) => r.voted_by_me);
    const scopeLabel = commVoteScope === "month" ? "Month" : (commVoteScope === "season" ? "Season" : "Year");
    if (statusPill) {
      statusPill.textContent = myVote
        ? `✓ You voted • ${totalVotes} total vote${totalVotes === 1 ? "" : "s"}`
        : `${totalVotes} vote${totalVotes === 1 ? "" : "s"} • Cast yours!`;
    }

    const top = commVoteNominees.find((r) => Number(r.vote_count) > 0);
    if (leaderEl) {
      if (top) {
        const icon = getGroupIcon(top.tax_group, top.tax_class);
        const vCount = Number(top.vote_count) || 0;
        leaderEl.innerHTML = `
          <img class="comm-vote-leader-thumb" src="${escapeHtml(top.photo || icon)}" alt="${escapeHtml(top.common_name)}" />
          <div style="min-width:0;flex:1;">
            <div class="comm-record-kicker">&#128081; Leading Find of the ${scopeLabel}</div>
            <div style="font-size:0.96rem;font-weight:800;color:#fff;">${escapeHtml(top.common_name)}</div>
            <div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:0.2rem;">
              <span class="comm-record-pill finder">&#128100; ${escapeHtml(top.finder_name || "Explorer")}</span>
              ${top.safe_location ? `<span class="comm-record-pill loc">&#128205; ${escapeHtml(top.safe_location)}</span>` : ""}
              <span class="comm-record-pill" style="color:#fde68a;border-color:rgba(253,224,71,0.5);">&#128499;&#65039; ${vCount} vote${vCount === 1 ? "" : "s"}</span>
            </div>
          </div>
        `;
        leaderEl.classList.remove("hidden");
        leaderEl.onclick = () => openEncyclopediaForSpeciesObject({
          commonName: top.common_name, scientificName: top.scientific_name || "",
          kingdom: top.kingdom || "", phylum: top.phylum || "", taxClass: top.tax_class || "",
          order: top.tax_order || "", group: top.tax_group || "", family: top.family || "",
          genus: top.genus || "", conservation: top.conservation || "DD", photo: top.photo || ""
        });
      } else {
        leaderEl.classList.add("hidden");
      }
    }

    const q = String($("commVoteSearchInput")?.value || "").trim().toLowerCase();
    const filtered = commVoteNominees.filter((n) => {
      if (!q) return true;
      return `${n.common_name || ""} ${n.scientific_name || ""} ${n.finder_name || ""} ${n.safe_location || ""}`.toLowerCase().includes(q);
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;padding:1rem;">${commVoteNominees.length ? "No nominees match your search." : "No wild community sightings logged in this period yet!"}</div>`;
      return;
    }

    grid.innerHTML = filtered.map((n, idx) => {
      const icon = getGroupIcon(n.tax_group, n.tax_class);
      const rcm = getConservationMeta(n.conservation);
      const vCount = Number(n.vote_count) || 0;
      const isMine = n.owner_id === myId;
      return `
        <div class="comm-vote-card ${n.voted_by_me ? "is-voted" : ""}">
          <div class="comm-vote-top" data-vote-info="${idx}" title="Click to open Encyclopedia dossier">
            <img class="comm-record-thumb" src="${escapeHtml(n.photo || icon)}" alt="${escapeHtml(n.common_name)}" />
            <div style="min-width:0;flex:1;">
              <div class="comm-record-name">${escapeHtml(n.common_name)}</div>
              <div class="comm-record-meta">
                <span class="badge ${rcm.badgeClass}" style="font-size:0.54rem;padding:1px 5px;">${rcm.code}</span>
                ${n.rarity_score !== null && n.rarity_score !== undefined ? `<span class="comm-record-pill" style="color:#fde68a;">&#10024; ${escapeHtml(n.rarity_tier || "Rarity")} ${n.rarity_score}</span>` : ""}
              </div>
              <div class="comm-record-meta">
                <span class="comm-record-pill finder">&#128100; ${escapeHtml(isMine ? "Your Find" : (n.finder_name || "Explorer"))}</span>
                ${n.safe_location ? `<span class="comm-record-pill loc">&#128205; ${escapeHtml(n.safe_location)}</span>` : ""}
              </div>
            </div>
          </div>
          <div class="comm-vote-footer">
            <span class="comm-vote-tally">&#128499;&#65039; ${vCount} vote${vCount === 1 ? "" : "s"}</span>
            ${isMine
              ? `<span class="comm-record-pill" style="opacity:0.78;padding:4px 10px;" title="You can't vote for your own find!">Your Find</span>`
              : `<button type="button" class="comm-vote-btn ${n.voted_by_me ? "is-voted" : ""}" data-vote-cast="${idx}">${n.voted_by_me ? "&#10003; Voted" : "&#9650; Vote"}</button>`}
          </div>
        </div>
      `;
    }).join("");

    grid.querySelectorAll("[data-vote-info]").forEach((el) => {
      el.addEventListener("click", () => {
        const n = filtered[Number(el.dataset.voteInfo)];
        if (!n) return;
        openEncyclopediaForSpeciesObject({
          commonName: n.common_name, scientificName: n.scientific_name || "",
          kingdom: n.kingdom || "", phylum: n.phylum || "", taxClass: n.tax_class || "",
          order: n.tax_order || "", group: n.tax_group || "", family: n.family || "",
          genus: n.genus || "", conservation: n.conservation || "DD", photo: n.photo || ""
        });
      });
    });

    grid.querySelectorAll("[data-vote-cast]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const n = filtered[Number(btn.dataset.voteCast)];
        if (!n) return;
        btn.disabled = true;
        try {
          if (n.voted_by_me) {
            await FRIENDS.removeCommunityVote(commVoteScope, commVotePeriod);
            showToast("Vote Removed", `Cleared your Find of the ${scopeLabel} vote.`, "info", { duration: 2800 });
          } else {
            await FRIENDS.castCommunityVote(commVoteScope, commVotePeriod, n.owner_id, n.sighting_id);
            showToast("Vote Recorded!", `You voted for ${n.common_name} as Find of the ${scopeLabel}!`, "success", { duration: 3500 });
          }
          await loadAndRenderCommunityVotes();
        } catch (err) {
          showToast("Vote Failed", err?.message || "Could not save vote.", "warn");
          btn.disabled = false;
        }
      });
    });
  }

  let commRecordsCat = "all";
  let commRecordsControlsBound = false;
  let lastCommunityRecordsRows = [];
  function renderCommunityRecordsSection(allRows) {
    const sec = $("communityRecordsSection");
    const grid = $("communityRecordsGrid");
    const pill = $("commRecordsCountPill");
    const sub = $("commRecordsSubText");
    const leadersEl = $("communityRecordLeaders");
    if (!sec || !grid || !RECORDS?.computeCommunityRecords) return;

    lastCommunityRecordsRows = Array.isArray(allRows) ? allRows : [];
    if (!commRecordsControlsBound) {
      commRecordsControlsBound = true;
      $("commRecordsSearchInput")?.addEventListener("input", () => renderCommunityRecordsSection(lastCommunityRecordsRows));
      $("commRecordsCatTabs")?.querySelectorAll("[data-comm-rec-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          commRecordsCat = btn.dataset.commRecCat || "all";
          $("commRecordsCatTabs").querySelectorAll("[data-comm-rec-cat]").forEach((b) => b.classList.toggle("active", b === btn));
          renderCommunityRecordsSection(lastCommunityRecordsRows);
        });
      });
    }

    const { slots, matchedCount, totalRows, leaders } = RECORDS.computeCommunityRecords(lastCommunityRecordsRows);
    if (!slots.length) {
      sec.classList.add("hidden");
      return;
    }
    sec.classList.remove("hidden");
    if (pill) pill.textContent = `${slots.length} active records`;
    if (sub) {
      sub.textContent = `Out of ${totalRows} community species (${matchedCount} matched to real-life trait estimates) — click any card for its full Encyclopedia dossier!`;
    }

    if (leadersEl) {
      if (leaders.length) {
        leadersEl.innerHTML = `<span style="font-weight:700;color:#fff;">&#127942; Most Community Records:</span>` +
          leaders.map((l, i) => `<span class="comm-leader-chip">${i === 0 ? "👑 " : ""}${escapeHtml(l.name)}: ${l.count}</span>`).join("");
        leadersEl.classList.remove("hidden");
      } else {
        leadersEl.classList.add("hidden");
      }
    }

    const q = String($("commRecordsSearchInput")?.value || "").trim().toLowerCase();
    const filtered = slots.filter((s) => {
      if (commRecordsCat !== "all" && s.category !== commRecordsCat) return false;
      if (q) {
        const hay = `${s.title} ${s.statText} ${s.row.common_name || ""} ${s.row.scientific_name || ""} ${s.finderName || ""} ${s.location || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;padding:1rem;">No community records match that filter yet.</div>`;
      return;
    }

    grid.innerHTML = filtered.map((s, idx) => {
      const r = s.row;
      const rIcon = getGroupIcon(r.tax_group, r.tax_class);
      return `
        <button type="button" class="comm-record-card" data-comm-rec-idx="${idx}" title="Click to open Encyclopedia dossier">
          <img class="comm-record-thumb" src="${escapeHtml(r.sample_photo || rIcon)}" alt="${escapeHtml(r.common_name)}" />
          <div style="min-width:0;flex:1;">
            <div class="comm-record-kicker">${s.icon} ${escapeHtml(s.title)}</div>
            <div class="comm-record-name">${escapeHtml(r.common_name)}</div>
            <div class="comm-record-stat">${escapeHtml(s.statText)}</div>
            <div class="comm-record-meta">
              <span class="comm-record-pill finder">&#128100; ${escapeHtml(s.finderName)}</span>
              ${s.location ? `<span class="comm-record-pill loc">&#128205; ${escapeHtml(s.location)}</span>` : ""}
              <span class="comm-record-pill">${escapeHtml(s.sourceLabel)}</span>
            </div>
          </div>
        </button>
      `;
    }).join("");

    grid.querySelectorAll("[data-comm-rec-idx]").forEach((card) => {
      card.addEventListener("click", () => {
        const r = filtered[Number(card.dataset.commRecIdx)]?.row;
        if (!r) return;
        openEncyclopediaForSpeciesObject({
          commonName: r.common_name,
          scientificName: r.scientific_name || "",
          kingdom: r.kingdom || "",
          phylum: r.phylum || "",
          taxClass: r.tax_class || "",
          order: r.tax_order || "",
          group: r.tax_group || "",
          family: r.family || "",
          genus: r.genus || "",
          conservation: r.conservation || "LC",
          photo: r.sample_photo || ""
        });
      });
    });
  }

  // ---------- Live Global Map (Leaflet + CartoDB Dark + Nominatim) ----------
  function initMap() {
    if (typeof window.L === "undefined") {
      $("worldMap").innerHTML = `<div class="empty-state" style="padding-top:110px;"><h4>Map library unavailable offline</h4>Connect to the internet to load Leaflet dark tiles.</div>`;
      return;
    }

    map = L.map("worldMap", {
      center: [30.2455, -85.6483],
      zoom: 6,
      worldCopyJump: true
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
      className: "dark-osm-tiles"
    }).addTo(map);

    markersLayer = L.layerGroup().addTo(map);

    // Re-run screen-pixel clustering smoothly when zoom level changes
    let clusterZoomTimer = null;
    map.on("zoomend", () => {
      clearTimeout(clusterZoomTimer);
      clusterZoomTimer = setTimeout(() => {
        if (lastRenderedMapSightings) renderMapPins(lastRenderedMapSightings);
      }, 90);
    });

    // Keep tiles full-bleed across viewport resizes
    window.addEventListener("resize", () => {
      if (map) map.invalidateSize();
    });
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => {
        if (map) map.invalidateSize();
      });
      ro.observe($("worldMap"));
    }
  }

  function parseCoordsString(loc) {
    if (!loc) return null;
    const str = String(loc).trim();
    // Google Maps "@lat,lng" URL pattern
    const gmapAt = str.match(/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/);
    if (gmapAt) {
      const lat = Number(gmapAt[1]);
      const lng = Number(gmapAt[2]);
      if (hasValidCoords(lat, lng)) return [lat, lng];
    }
    // Query param pattern: q=lat,lng or ll=lat,lng
    const gmapQ = str.match(/[?&](?:q|ll|query)=(-?\d{1,2}\.\d+)(?:%2C|,)\s*(-?\d{1,3}\.\d+)/i);
    if (gmapQ) {
      const lat = Number(gmapQ[1]);
      const lng = Number(gmapQ[2]);
      if (hasValidCoords(lat, lng)) return [lat, lng];
    }
    // Decimal degrees: "30.245512, -85.648319" or "30.2455 -85.6483"
    const dec = str.match(/(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)/);
    if (dec) {
      const lat = Number(dec[1]);
      const lng = Number(dec[2]);
      if (hasValidCoords(lat, lng)) return [lat, lng];
    }
    // DMS format: 30°14'43.8"N 85°38'53.9"W
    const dms = str.match(/(\d{1,2})°\s*(\d{1,2})['′]\s*(\d{1,2}(?:\.\d+)?)["″]?\s*([NS])[\s,]+(\d{1,3})°\s*(\d{1,2})['′]\s*(\d{1,2}(?:\.\d+)?)["″]?\s*([EW])/i);
    if (dms) {
      const lat = dmsToDecimal([dms[1], dms[2], dms[3]], dms[4]);
      const lng = dmsToDecimal([dms[5], dms[6], dms[7]], dms[8]);
      if (hasValidCoords(lat, lng)) return [lat, lng];
    }
    return null;
  }

  function resolveExactCityCoords(location) {
    if (!location) return null;
    const key = location.trim().toLowerCase().replace(/\s+/g, " ");
    if (CITY_COORDS[key]) return CITY_COORDS[key];
    // Handle optional ", usa" / ", united states" suffix strictly without swallowing parks/addresses
    const withoutCountry = key.replace(/,\s*(usa|united states|us)$/i, "").trim();
    if (CITY_COORDS[withoutCountry]) return CITY_COORDS[withoutCountry];
    return null;
  }

  function resolveSightingCoords(s) {
    // 1. Exact numeric coordinates saved on the sighting (EXIF GPS / Pin Picker / Device / Manual)
    if (hasValidCoords(s.lat, s.lng)) {
      const src = String(s.coordSource || s.coord_source || "").toLowerCase();
      if (src === "geocoded" || src === "place" || src === "approx") {
        return {
          coords: [Number(s.lat), Number(s.lng)],
          accuracy: "geocoded",
          label: "Auto-placed from Location"
        };
      }
      const srcLabelMap = {
        exif: "EXIF GPS",
        pin: "Exact Pin",
        device: "Device GPS",
        manual: "Manual GPS"
      };
      return {
        coords: [Number(s.lat), Number(s.lng)],
        accuracy: "exact",
        label: srcLabelMap[src] || "Exact GPS"
      };
    }

    // 2. Direct coordinates typed inside Location label
    const direct = parseCoordsString(s.location);
    if (direct) {
      return { coords: direct, accuracy: "exact", label: "Exact GPS" };
    }

    const loc = String(s.location || "").trim();
    const key = loc.toLowerCase().replace(/\s+/g, " ");

    // 3. Cached Nominatim / Open-Meteo geocode (exact parks, trails, street addresses, towns)
    if (state.geocodeCache[key]) {
      return { coords: state.geocodeCache[key], accuracy: "geocoded", label: "Auto-placed from Location" };
    }

    // 4. Exact bare city name in built-in dictionary (NO greedy partial match!)
    const exactCity = resolveExactCityCoords(loc);
    if (exactCity) {
      return { coords: exactCity, accuracy: "city", label: "Approx. City Center" };
    }

    // 5. Unknown park/address/city -> queue progressive geocode
    return null;
  }

  const geocodeFailedKeys = new Set();
  const geocodeInFlightPromises = new Map();
  let geocodeQueueTail = Promise.resolve();
  let geocodeRerenderTimer = null;

  function scheduleGeocodeMapRefresh() {
    if (geocodeRerenderTimer) return;
    geocodeRerenderTimer = setTimeout(() => {
      geocodeRerenderTimer = null;
      renderFeedAndMap();
    }, 180);
  }

  function buildGeocodeCandidates(rawLocation) {
    const clean = String(rawLocation || "").trim().replace(/\s+/g, " ");
    if (!clean || /^unknown\s*location$/i.test(clean)) return [];
    const out = [];
    const pushUnique = (s) => {
      const t = String(s || "").trim().replace(/^[,;\s]+|[,;\s]+$/g, "");
      if (t.length >= 2 && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    };

    // Original text + gentle spelling fix (e.g. Waikaloa -> Waikoloa)
    pushUnique(clean);
    const fixedSpell = clean.replace(/\bwaikaloa\b/gi, "Waikoloa");
    if (fixedSpell !== clean) pushUnique(fixedSpell);

    // Strip informal descriptor words ("Boulevard Buffs neighborhood, Everett, WA" -> "Everett, WA")
    const stripped = fixedSpell.replace(/\b(neighborhood|neighbourhood|subdivision|district|vicinity|area|near|beach\s+at)\b/gi, "").replace(/\s+,/g, ",").replace(/\s{2,}/g, " ");
    pushUnique(stripped);

    const parts = stripped.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 3) {
      pushUnique(parts.slice(-2).join(", "));
      pushUnique(parts.slice(1).join(", "));
    } else if (parts.length === 2) {
      // Handle "Salina ks" / "City, ST" or "Neighborhood, City"
      pushUnique(parts[0]);
      pushUnique(parts[1]);
    }
    return out.slice(0, 5);
  }

  async function tryGeocodeNominatim(query) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const json = await res.json();
      if (Array.isArray(json) && json[0]) {
        const lat = Number(json[0].lat);
        const lng = Number(json[0].lon);
        if (hasValidCoords(lat, lng)) return [lat, lng];
      }
    } catch {}
    return null;
  }

  async function tryGeocodeOpenMeteo(query) {
    try {
      // Open-Meteo works best with the bare city/town name
      const town = String(query || "").split(",")[0].trim();
      if (town.length < 2) return null;
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(town)}&count=5&language=en&format=json`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const json = await res.json();
      const results = Array.isArray(json?.results) ? json.results : [];
      if (!results.length) return null;
      const ql = String(query || "").toLowerCase();
      // Prefer a match whose state/country appears in the original query
      const best = results.find((r) => {
        const adm = String(r.admin1 || "").toLowerCase();
        const ctry = String(r.country || "").toLowerCase();
        const cc = String(r.country_code || "").toLowerCase();
        return (adm && ql.includes(adm)) || (ctry && ql.includes(ctry)) || (cc && new RegExp(`\\b${cc}\\b`).test(ql));
      }) || results[0];
      const lat = Number(best?.latitude);
      const lng = Number(best?.longitude);
      if (hasValidCoords(lat, lng)) return [lat, lng];
    } catch {}
    return null;
  }

  function geocodeUnknownLocation(location) {
    const raw = String(location || "").trim();
    const key = raw.toLowerCase().replace(/\s+/g, " ");
    if (!key || /^unknown\s*location$/i.test(key)) return Promise.resolve(null);
    if (state.geocodeCache[key]) return Promise.resolve(state.geocodeCache[key]);
    if (geocodeFailedKeys.has(key)) return Promise.resolve(null);
    if (geocodeInFlightPromises.has(key)) return geocodeInFlightPromises.get(key);

    state.pendingGeocodes.add(key);
    const task = geocodeQueueTail.then(async () => {
      if (state.geocodeCache[key]) return state.geocodeCache[key];
      const candidates = buildGeocodeCandidates(raw);
      let found = null;
      for (const cand of candidates) {
        found = await tryGeocodeNominatim(cand);
        if (found) break;
        await new Promise((r) => setTimeout(r, 180));
      }
      if (!found) {
        for (const cand of candidates) {
          found = await tryGeocodeOpenMeteo(cand);
          if (found) break;
        }
      }
      if (found) {
        state.geocodeCache[key] = found;
        saveGeocodeCache();
        scheduleGeocodeMapRefresh();
      } else {
        geocodeFailedKeys.add(key);
      }
      return found;
    }).catch(() => null).finally(() => {
      state.pendingGeocodes.delete(key);
      geocodeInFlightPromises.delete(key);
    });

    geocodeInFlightPromises.set(key, task);
    geocodeQueueTail = task.then(() => new Promise((r) => setTimeout(r, 180)));
    return task;
  }

  let lastRenderedMapSightings = null;

  function renderMapPins(sightings) {
    if (!map || !markersLayer) return;
    lastRenderedMapSightings = Array.isArray(sightings) ? sightings : [];
    markersLayer.clearLayers();

    const exactBuckets = new Map();
    const cityBuckets = new Map();
    const bounds = [];
    let exactCount = 0;
    let pinned = 0;

    // Zero-dependency screen-pixel clustering when zoomed out (< 14) with 2+ nearby pins
    // Paused automatically while dragging a pin so far-range drags work effortlessly at ANY zoom!
    const curZoom = typeof map.getZoom === "function" ? map.getZoom() : 10;
    const enableClustering = !activeDragState && curZoom < 14 && lastRenderedMapSightings.length > 8;
    const pendingClusterItems = [];

    sightings.forEach((s) => {
      const resolved = resolveSightingCoords(s);
      if (!resolved) {
        geocodeUnknownLocation(s.location);
        return;
      }

      let lat = resolved.coords[0];
      let lng = resolved.coords[1];

      if (resolved.accuracy === "exact") {
        exactCount++;
        // NEVER jitter distinct exact GPS points! Only tiny ~12m nudge if two pins are literally identical (~1m)
        const bKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
        const countAtSpot = exactBuckets.get(bKey) || 0;
        exactBuckets.set(bKey, countAtSpot + 1);
        if (countAtSpot > 0) {
          const angle = countAtSpot * 2.39996;
          const radius = 0.00012 * Math.sqrt(countAtSpot);
          lat += Math.sin(angle) * radius;
          lng += Math.cos(angle) * radius;
        }
      } else {
        // Gentle ~220m spread ONLY for multiple sightings sharing the exact same city/place center
        const bKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
        const countAtSpot = cityBuckets.get(bKey) || 0;
        cityBuckets.set(bKey, countAtSpot + 1);
        if (countAtSpot > 0) {
          const angle = countAtSpot * 2.39996;
          const radius = 0.002 * Math.sqrt(countAtSpot);
          lat += Math.sin(angle) * radius;
          lng += Math.cos(angle) * radius;
        }
      }

      const cm = getConservationMeta(s.conservation);
      const cond = getConditionMeta(s.condition);
      const thumb = s.photo || getGroupIcon(s.group, s.taxClass);
      const accClass = resolved.accuracy === "exact" ? "exact" : (resolved.accuracy === "geocoded" ? "geocoded" : "approx");
      const coordsText = `${resolved.coords[0].toFixed(5)}, ${resolved.coords[1].toFixed(5)}`;
      const isCountable = countsAsWildLiving(s);
      const isDomestic = isDomesticSighting(s);
      const bd = FRIENDS ? FRIENDS.getSightingPointsBreakdown(s) : null;
      // Only show the rainbow holographic ring + ✨ star for TRUE rare morphs/mutations (+150+ pts),
      // not normal seasonal breeding plumage on ducks like Mallards & Northern Shovelers!
      const hasMutation = isCountable && bd && bd.variantBonus >= 150;
      const rarityTier = String(s.rarity?.tier || "");
      const isHighRarity = isCountable && ["Mythic", "Very Rare", "Rare"].includes(rarityTier);
      const pinColor = isDomestic ? "#94a3b8" : (!isCountable ? "#f59e0b" : cm.color);
      const glyph = pickTaxonBadgeGlyph(s.commonName || s.scientificName || s.family || s.group, "family");

      const innerMedia = s.photo
        ? `<img src="${escapeHtml(s.photo)}" alt="" loading="lazy" />`
        : `<span class="ws-pin-glyph">${glyph}</span>`;

      const pinHtml = `
        <div class="ws-map-pin ${isCountable ? "is-wild" : "is-sign"} ${isHighRarity ? "is-rare" : ""} ${hasMutation ? "is-mutation" : ""} ${resolved.accuracy === "exact" ? "is-exact" : "is-approx"}" style="--pin-color:${pinColor};" title="${escapeHtml(s.commonName)}">
          ${isHighRarity ? `<span class="ws-pin-pulse"></span>` : ""}
          <div class="ws-pin-head">
            <div class="ws-pin-inner">${innerMedia}</div>
            ${hasMutation ? `<span class="ws-pin-spark" title="Rare Variant / Mutation">&#10024;</span>` : ""}
          </div>
          <div class="ws-pin-tip"></div>
        </div>
      `;

      const marker = L.marker([lat, lng], {
        icon: L.divIcon({
          className: "ws-pin-wrapper",
          html: pinHtml,
          iconSize: [44, 52],
          iconAnchor: [22, 50],
          popupAnchor: [0, -46]
        }),
        zIndexOffset: isHighRarity ? 300 : (isCountable ? 100 : 0)
      });

      const popupHtml = `
        <div class="map-popup">
          <div class="map-popup-top clickable-popup-encyc" data-popup-encyc="${escapeHtml(s.id)}" title="Click for full Encyclopedia dossier">
            <img class="map-popup-thumb" src="${escapeHtml(thumb)}" alt="" />
            <div>
              <div class="map-popup-common">${escapeHtml(s.commonName)}</div>
              <div class="map-popup-sci">${escapeHtml(s.scientificName)}</div>
            </div>
          </div>
          <span class="popup-acc-tag ${accClass}">${escapeHtml(resolved.label)}</span>
          <div class="map-popup-meta">
            <span>${escapeHtml(s.location)}</span>
            <span style="font-family:var(--font-mono);font-size:0.67rem;color:var(--text-muted);">${escapeHtml(coordsText)}</span>
            <span>${escapeHtml(formatDisplayDate(s.datetime))}</span>
          </div>
          <div class="map-popup-actions">
            <div>
              <span class="badge ${cm.badgeClass}">${cm.code}</span>
              ${s.rarity ? `<span class="badge ${escapeHtml(s.rarity.badgeClass)}">${escapeHtml(s.rarity.tier)} · ${s.rarity.score}</span>` : ""}
              <span class="badge ${cond.badgeClass}">${escapeHtml(cond.label)}</span>
            </div>
            <div style="display:flex;gap:0.3rem;flex-wrap:wrap;">
              <button type="button" class="card-action-btn" data-popup-encyc="${escapeHtml(s.id)}" title="Open full Encyclopedia dossier for this species">Info</button>
              <button type="button" class="card-action-btn" data-popup-drag="${escapeHtml(s.id)}" title="Unlock & drag this pin right on the map">Drag Pin</button>
              <button type="button" class="card-action-btn" data-popup-edit="${escapeHtml(s.id)}">Edit</button>
            </div>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on("popupopen", (ev) => {
        const el = ev.popup.getElement();
        el?.querySelectorAll("[data-popup-encyc]").forEach((node) => {
          node.addEventListener("click", () => openEncyclopediaForSighting(node.dataset.popupEncyc));
        });
        const dragBtn = el?.querySelector("[data-popup-drag]");
        if (dragBtn) {
          dragBtn.addEventListener("click", () => startInlinePinDrag(dragBtn.dataset.popupDrag, [lat, lng]));
        }
        const editBtn = el?.querySelector("[data-popup-edit]");
        if (editBtn) {
          editBtn.addEventListener("click", () => openLogModalEdit(editBtn.dataset.popupEdit, resolved.accuracy !== "exact"));
        }
      });

      if (enableClustering) {
        pendingClusterItems.push({ marker, lat, lng, s });
      } else {
        marker.addTo(markersLayer);
      }
      bounds.push([lat, lng]);
      pinned++;
    });

    if (enableClustering && pendingClusterItems.length) {
      const clusters = [];
      const radiusPx = 44;
      pendingClusterItems.forEach((item) => {
        const pt = map.latLngToLayerPoint([item.lat, item.lng]);
        let found = null;
        for (const cl of clusters) {
          if (Math.hypot(cl.pt.x - pt.x, cl.pt.y - pt.y) <= radiusPx) {
            found = cl;
            break;
          }
        }
        if (found) {
          found.items.push(item);
          found.latSum += item.lat;
          found.lngSum += item.lng;
        } else {
          clusters.push({ pt, items: [item], latSum: item.lat, lngSum: item.lng });
        }
      });

      clusters.forEach((cl) => {
        if (cl.items.length === 1) {
          cl.items[0].marker.addTo(markersLayer);
        } else {
          const cLat = cl.latSum / cl.items.length;
          const cLng = cl.lngSum / cl.items.length;
          const clusterMarker = L.marker([cLat, cLng], {
            icon: L.divIcon({
              className: "ws-pin-wrapper",
              html: `<div class="wildspot-cluster-pin" title="${cl.items.length} sightings — click to zoom in">${cl.items.length}</div>`,
              iconSize: [42, 42],
              iconAnchor: [21, 21]
            }),
            zIndexOffset: 420
          });
          clusterMarker.on("click", () => {
            const cBounds = cl.items.map((x) => [x.lat, x.lng]);
            map.fitBounds(cBounds, { padding: [52, 52], maxZoom: Math.min(16, curZoom + 3) });
          });
          clusterMarker.addTo(markersLayer);
        }
      });
    }

    // Render accepted friends' sightings on the map (read-only sky-blue pins)
    let friendPinned = 0;
    if (showFriendsOnMap && friendsCache?.friendSightings?.length) {
      const normalizedFriends = friendsCache.friendSightings.map((fr) => ({
        id: `fr-${fr.id}`,
        user_id: fr.user_id,
        commonName: fr.common_name || "Unknown Species",
        scientificName: fr.scientific_name || "",
        kingdom: fr.kingdom || "",
        phylum: fr.phylum || "",
        taxClass: fr.tax_class || "",
        order: fr.tax_order || "",
        group: fr.tax_group || "",
        family: fr.family || "",
        genus: fr.genus || "",
        location: fr.location || "Unknown location",
        lat: fr.lat === null || fr.lat === undefined ? null : Number(fr.lat),
        lng: fr.lng === null || fr.lng === undefined ? null : Number(fr.lng),
        coordSource: fr.coord_source || "",
        datetime: fr.datetime || "",
        origin: fr.origin || "wild",
        status: fr.status || "native",
        condition: fr.condition || "alive",
        variant: fr.variant || "standard",
        conservation: fr.conservation || "DD",
        photo: fr.photo || "",
        rarity: fr.rarity || null
      }));

      const { items: friendMapItems } = applyMapFilters(normalizedFriends);
      friendMapItems.forEach((s) => {
        const resolved = resolveSightingCoords(s);
        if (!resolved) {
          if (s.location && !/^unknown\s*location$/i.test(String(s.location).trim())) {
            geocodeUnknownLocation(s.location);
          }
          return;
        }
        let [lat, lng] = resolved.coords;
        if (resolved.accuracy === "exact") {
          const bk = `${lat.toFixed(5)},${lng.toFixed(5)}`;
          const count = exactBuckets.get(bk) || 0;
          exactBuckets.set(bk, count + 1);
          if (count > 0) {
            const angle = (count * 2.39996) % (Math.PI * 2);
            const radius = 0.00018 * Math.sqrt(count);
            lat += Math.sin(angle) * radius;
            lng += Math.cos(angle) * radius;
          }
        } else {
          const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
          const count = cityBuckets.get(key) || 0;
          cityBuckets.set(key, count + 1);
          if (count > 0) {
            const angle = (count * 2.39996) % (Math.PI * 2);
            const radius = 0.0042 * Math.sqrt(count);
            lat += Math.sin(angle) * radius;
            lng += Math.cos(angle) * radius;
          }
        }

        const prof = friendsCache.profileMap?.[s.user_id] || { display_name: "Friend", username: "" };
        const friendName = prof.display_name || prof.username || "Friend";
        const friendInitial = friendName.slice(0, 1).toUpperCase();
        const cm = getConservationMeta(s.conservation);
        const cond = getConditionMeta(s.condition);
        const thumb = s.photo || getGroupIcon(s.group, s.taxClass);
        const isCountable = countsAsWildLiving(s);
        const bd = FRIENDS ? FRIENDS.getSightingPointsBreakdown(s) : null;
        const glyph = pickTaxonBadgeGlyph(s.commonName || s.scientificName || s.group, "family");
        const innerMedia = s.photo
          ? `<img src="${escapeHtml(s.photo)}" alt="" loading="lazy" />`
          : `<span class="ws-pin-glyph">${glyph}</span>`;

        const pinHtml = `
          <div class="ws-map-pin is-friend ${isCountable ? "is-wild" : "is-sign"} ${resolved.accuracy === "exact" ? "is-exact" : "is-approx"}" style="--pin-color:#38bdf8;" title="${escapeHtml(friendName)}: ${escapeHtml(s.commonName)}">
            <div class="ws-pin-head">
              <div class="ws-pin-inner">${innerMedia}</div>
              <span class="ws-pin-friend-tag" title="Spotted by ${escapeHtml(friendName)}">${escapeHtml(friendInitial)}</span>
            </div>
            <div class="ws-pin-tip"></div>
          </div>
        `;

        const marker = L.marker([lat, lng], {
          icon: L.divIcon({
            className: "ws-pin-wrapper",
            html: pinHtml,
            iconSize: [44, 52],
            iconAnchor: [22, 50],
            popupAnchor: [0, -46]
          }),
          zIndexOffset: 220
        });

        const rawFriendId = String(s.id || "").replace(/^fr-/, "");
        marker.bindPopup(`
          <div class="map-popup">
            <div style="font-family:var(--font-mono);font-size:0.68rem;color:#7dd3fc;font-weight:700;margin-bottom:0.25rem;">Spotted by ${escapeHtml(friendName)}</div>
            <div class="map-popup-top clickable-popup-encyc" data-popup-fr-owner="${escapeHtml(s.user_id)}" data-popup-fr-id="${escapeHtml(rawFriendId)}" title="Click for full Encyclopedia dossier">
              <img class="map-popup-thumb" src="${escapeHtml(thumb)}" alt="" />
              <div>
                <div class="map-popup-common">${escapeHtml(s.commonName)}</div>
                <div class="map-popup-sci">${escapeHtml(s.scientificName)}</div>
              </div>
            </div>
            <div class="map-popup-meta">
              <span>${escapeHtml(s.location)}</span>
              <span>${escapeHtml(formatDisplayDate(s.datetime))}</span>
            </div>
            <div class="map-popup-actions" style="margin-top:0.35rem;">
              <div style="display:flex;gap:0.3rem;flex-wrap:wrap;">
                <span class="badge ${cm.badgeClass}">${cm.code}</span>
                ${isCountable && bd ? `<span class="mono-pill" style="color:#fcd34d;border-color:rgba(245,158,11,0.35);background:rgba(245,158,11,0.1);">+${bd.total.toLocaleString()} pts</span>` : ""}
                <span class="badge ${cond.badgeClass}">${escapeHtml(cond.label)}</span>
              </div>
              <button type="button" class="card-action-btn" data-popup-fr-owner="${escapeHtml(s.user_id)}" data-popup-fr-id="${escapeHtml(rawFriendId)}">Info</button>
            </div>
          </div>
        `);
        marker.on("popupopen", (ev) => {
          const el = ev.popup.getElement();
          el?.querySelectorAll("[data-popup-fr-owner]").forEach((node) => {
            node.addEventListener("click", () => openEncyclopediaForFriendSighting(node.dataset.popupFrOwner, node.dataset.popupFrId));
          });
        });

        marker.addTo(markersLayer);
        bounds.push([lat, lng]);
        friendPinned++;
      });
    }

    const basePinText = hasActiveMapFilters()
      ? `${pinned} / ${state.sightings.length} Pins`
      : `${pinned} ${pinned === 1 ? "Pin" : "Pins"}`;
    $("mapPinCount").textContent = friendPinned > 0
      ? `${basePinText} (+${friendPinned} friend${friendPinned === 1 ? "" : "s"})`
      : basePinText;

    if (bounds.length && !lastFittedOnce) {
      fitMapToBounds(bounds, exactCount > 0);
      lastFittedOnce = true;
    }
  }

  function cancelInlinePinDrag() {
    if (activeDragState?.marker && map) {
      map.removeLayer(activeDragState.marker);
    }
    if (activeDragState?.mapClickHandler && map) {
      map.off("click", activeDragState.mapClickHandler);
    }
    const hadDrag = Boolean(activeDragState);
    activeDragState = null;
    document.querySelector(".map-panel")?.classList.remove("map-is-dragging");
    $("mapDragBanner").classList.add("hidden");
    if (hadDrag && lastRenderedMapSightings) {
      renderMapPins(lastRenderedMapSightings);
    }
  }

  function startInlinePinDrag(sightingId, startCoords) {
    if (!map) return;
    cancelInlinePinDrag();
    const s = state.sightings.find((item) => item.id === sightingId);
    if (!s) return;

    map.closePopup();
    // Keep the user's current zoom level (never force-zoom in!) and uncluster pins for easy far-range dragging
    const draggable = L.marker(startCoords, {
      draggable: true,
      zIndexOffset: 2000,
      icon: L.divIcon({
        className: "ws-pin-wrapper",
        html: `<div class="ws-drag-pin-dot" title="Drag me or click anywhere on the map to drop!"></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      })
    }).addTo(map);

    const updateBanner = () => {
      if (!activeDragState) return;
      $("mapDragLabel").textContent = `Drag "${s.commonName}" pin (or click anywhere):`;
      $("mapDragCoords").textContent = `${activeDragState.lat.toFixed(6)}, ${activeDragState.lng.toFixed(6)}`;
    };

    const mapClickHandler = (ev) => {
      if (!activeDragState || !ev?.latlng) return;
      draggable.setLatLng(ev.latlng);
      activeDragState.lat = ev.latlng.lat;
      activeDragState.lng = ev.latlng.lng;
      updateBanner();
    };

    activeDragState = {
      sightingId: s.id,
      marker: draggable,
      lat: startCoords[0],
      lng: startCoords[1],
      mapClickHandler
    };

    // Uncluster all pins temporarily so you can see where you're dropping across any distance
    if (lastRenderedMapSightings) renderMapPins(lastRenderedMapSightings);
    document.querySelector(".map-panel")?.classList.add("map-is-dragging");
    updateBanner();
    $("mapDragBanner").classList.remove("hidden");

    draggable.on("drag", () => {
      const ll = draggable.getLatLng();
      activeDragState.lat = ll.lat;
      activeDragState.lng = ll.lng;
      updateBanner();
    });
    draggable.on("dragend", () => {
      const ll = draggable.getLatLng();
      activeDragState.lat = ll.lat;
      activeDragState.lng = ll.lng;
      updateBanner();
    });
    map.on("click", mapClickHandler);

    showToast("Pin Unlocked", `Drag "${s.commonName}" or click anywhere on the map at any zoom level — then hit Save Position!`, "info", { duration: 5000 });
  }

  function saveInlinePinDrag() {
    if (!activeDragState) return;
    const s = state.sightings.find((item) => item.id === activeDragState.sightingId);
    if (!s) {
      cancelInlinePinDrag();
      return;
    }
    s.lat = Number(activeDragState.lat.toFixed(6));
    s.lng = Number(activeDragState.lng.toFixed(6));
    s.coordSource = "pin";
    cancelInlinePinDrag();
    saveSightings(true);
    renderFeedAndMap();
    refreshRarityForSighting(s.id, true);
    if (typeof cloudUpsertSightingBg === "function") cloudUpsertSightingBg(s);
    showToast("Pin Saved", `"${s.commonName}" moved to ${s.lat.toFixed(6)}, ${s.lng.toFixed(6)} — recalculating rarity for this spot.`, "success");
  }

  // ---------- Contextual Rarity Scoring (Time of Year × Time of Day × Place) ----------
  function showRarityBreakdownToast(id) {
    const s = state.sightings.find((item) => item.id === id);
    if (!s?.rarity) return;
    const r = s.rarity;
    const bits = [];
    if (r.placeNote) bits.push(`📍 ${r.placeNote}`);
    if (r.globalNote) bits.push(`🌍 ${r.globalNote}`);
    if (r.seasonNote) bits.push(`📅 ${r.seasonNote}`);
    if (r.ageSeasonNote) bits.push(`🐣 ${r.ageSeasonNote}`);
    if (r.timeNote) bits.push(`🕒 ${r.timeNote}`);
    if (r.weatherNote) bits.push(`🌦️ ${r.weatherNote}`);
    if (r.difficultyNote) bits.push(`🕵️ ${r.difficultyNote}`);
    if (r.popNote) bits.push(`📊 ${r.popNote}`);
    if (r.consPts) bits.push(`🛡️ IUCN ${s.conservation || ""}: +${r.consPts}`);
    const srcLabel = r.sources?.active?.length ? ` [${r.sources.active.join(" + ")}]` : "";
    showToast(`${r.tier} (${r.score}/100)${srcLabel} — ${s.commonName}`, bits.join(" • "), "info", { duration: 11000 });
  }

  async function refreshRarityForSighting(id, notify = false) {
    if (!ECO) return;
    const s = state.sightings.find((item) => item.id === id);
    if (!s) return;
    let resolved = resolveSightingCoords(s);
    if (!resolved && s.location && !/^unknown\s*location$/i.test(String(s.location).trim())) {
      const geoCoords = await geocodeUnknownLocation(s.location);
      if (geoCoords) {
        resolved = { coords: geoCoords, accuracy: "geocoded", label: "Auto-placed from Location" };
        if (!hasValidCoords(s.lat, s.lng)) {
          s.lat = geoCoords[0];
          s.lng = geoCoords[1];
          s.coordSource = "geocoded";
        }
      }
    }
    const coords = resolved?.coords || CITY_COORDS[DEFAULT_LOCATION.toLowerCase()];
    const rarity = await ECO.computeContextualRarity(s, coords);
    s.rarity = rarity;
    s.updatedAt = new Date().toISOString();
    saveSightings(false);
    renderKPIs(computeFirstDiscoveryBadges());
    renderFeedAndMap();
    if (typeof cloudUpsertSightingBg === "function") cloudUpsertSightingBg(s);
    if (notify) {
      showToast(`Rarity Scored: ${rarity.tier} (${rarity.score}/100)`, `${s.commonName} — ${rarity.placeNote}`, "info", { duration: 5000 });
    }
  }

  async function refreshAllRarityRankings(forceAll = false) {
    if (!ECO || rarityRefreshInFlight) return;
    rarityRefreshInFlight = true;
    const btn = $("recalcRarityBtn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Scoring...";
    }

    let updated = 0;
    let sinceLastSync = 0;
    const pendingBatch = [];
    const needsScore = (s) => forceAll
      || !s.rarity
      || (Number(s.rarity.v) || 0) < 6
      || !s.rarity.computedAt
      || s.rarity.localYearCount === null
      || s.rarity.localYearCount === undefined;
    const targets = state.sightings.filter(needsScore);

    try {
      for (let i = 0; i < targets.length; i++) {
        const s = targets[i];
        if (btn) btn.textContent = `Scoring ${i + 1}/${targets.length}...`;
        const t0 = Date.now();
        let resolved = resolveSightingCoords(s);
        if (!resolved && s.location && !/^unknown\s*location$/i.test(String(s.location).trim())) {
          const geoCoords = await geocodeUnknownLocation(s.location);
          if (geoCoords) {
            resolved = { coords: geoCoords, accuracy: "geocoded", label: "Auto-placed from Location" };
            if (!hasValidCoords(s.lat, s.lng)) {
              s.lat = geoCoords[0];
              s.lng = geoCoords[1];
              s.coordSource = "geocoded";
            }
          }
        }
        const coords = resolved?.coords || CITY_COORDS[DEFAULT_LOCATION.toLowerCase()];
        const rarity = await ECO.computeContextualRarity(s, coords);
        s.rarity = rarity;
        s.updatedAt = new Date().toISOString();
        updated++;
        sinceLastSync++;
        pendingBatch.push(s);

        // Save & sync progressively every 6 sightings so a refresh never loses progress
        if (sinceLastSync >= 6) {
          saveSightings(false);
          renderKPIs(computeFirstDiscoveryBadges());
          renderFeedAndMap();
          if (CLOUD?.getCurrentUser()) {
            const batchCopy = pendingBatch.splice(0, pendingBatch.length);
            CLOUD.upsertAllSightings(batchCopy).catch(() => {});
          } else {
            pendingBatch.length = 0;
          }
          sinceLastSync = 0;
        }

        // Politely pace live iNaturalist lookups to avoid 429 rate-limit fallbacks
        const elapsed = Date.now() - t0;
        if (elapsed > 150 && i < targets.length - 1) {
          await new Promise((r) => setTimeout(r, 850));
        }
      }
      if (updated > 0) {
        saveSightings(false);
        renderKPIs(computeFirstDiscoveryBadges());
        renderFeedAndMap();
        if (CLOUD?.getCurrentUser() && pendingBatch.length) {
          CLOUD.upsertAllSightings(pendingBatch.splice(0, pendingBatch.length)).catch(() => {});
        }
        if (forceAll) {
          showToast("Rarity Rankings Updated", `Recalculated ${updated} sightings with v6 (iNat + GBIF/eBird + OBIS + Weather + Density Caps + Age/Life-Stage × Season)!`, "success");
        }
      }
    } finally {
      rarityRefreshInFlight = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Score Rarity";
      }
    }
  }

  // ---------- Main Map Range Heatmap & Seasonal Migration Overlay ----------
  function populateRangeSpeciesSelect() {
    const sel = $("mapRangeSpeciesSelect");
    if (!sel) return;
    const speciesList = getDiscoveredSpeciesList();
    const curVal = ecoSelectedSpeciesKey || sel.value;
    const opts = [`<option value="">Select species...</option>`];
    speciesList.forEach((sp) => {
      const selectedAttr = sp.key === curVal ? " selected" : "";
      opts.push(`<option value="${escapeHtml(sp.key)}"${selectedAttr}>${escapeHtml(sp.commonName)}</option>`);
    });
    sel.innerHTML = opts.join("");
    if (!ecoSelectedSpeciesKey && speciesList.length) {
      // keep unselected until user chooses or clicks Range
    }
  }

  function clearEcoMapOverlays() {
    if (map && rangeTileLayer) {
      map.removeLayer(rangeTileLayer);
      rangeTileLayer = null;
    }
    if (map && migrationLayer) {
      map.removeLayer(migrationLayer);
      migrationLayer = null;
    }
  }

  async function renderEcoMapOverlays(shouldFit = false) {
    if (!map || !ECO) return;
    clearEcoMapOverlays();

    const pill = $("mapEcoStatusPill");
    $("toggleRangeLayerBtn").classList.toggle("range-active", rangeLayerEnabled);
    $("toggleMigrationLayerBtn").classList.toggle("active", migrationLayerEnabled);

    if ((!rangeLayerEnabled && !migrationLayerEnabled) || !ecoSelectedSpeciesKey) {
      pill.classList.add("hidden");
      return;
    }

    const sp = getDiscoveredSpeciesList().find((x) => x.key === ecoSelectedSpeciesKey);
    if (!sp) {
      pill.classList.add("hidden");
      return;
    }

    pill.textContent = `Loading multi-source range & migration (iNat + GBIF + OBIS) for ${sp.commonName}...`;
    pill.classList.remove("hidden");

    const bundle = ECO.fetchMultiSourceBundle
      ? await ECO.fetchMultiSourceBundle(sp.scientificName, sp.commonName)
      : { inat: await ECO.resolveTaxonId(sp.scientificName, sp.commonName), gbif: null, obis: null };

    const taxonInfo = bundle.inat;
    const gbifInfo = bundle.gbif;
    const obisInfo = bundle.obis;

    if (!taxonInfo?.id && !gbifInfo?.key) {
      pill.textContent = `No range data found across iNaturalist or GBIF for ${sp.commonName}`;
      return;
    }

    const sourceTags = [];
    if (taxonInfo?.obsCount) sourceTags.push(`iNat ${taxonInfo.obsCount.toLocaleString()}`);
    if (gbifInfo?.count) sourceTags.push(`GBIF ${gbifInfo.count.toLocaleString()}`);
    if (obisInfo?.count) sourceTags.push(`OBIS ${obisInfo.count.toLocaleString()}`);
    const sourceText = sourceTags.length ? ` • ${sourceTags.join(" + ")}` : "";

    if (rangeLayerEnabled) {
      const layers = [];
      if (gbifInfo?.key && ECO.getGbifDensityTileUrl) {
        layers.push(L.tileLayer(ECO.getGbifDensityTileUrl(gbifInfo.key), {
          opacity: 0.62,
          maxZoom: 18,
          attribution: "Range &copy; GBIF (eBird/Museums)"
        }));
      }
      if (taxonInfo?.id) {
        layers.push(L.tileLayer(ECO.getRangeTileUrl(taxonInfo.id, "orange"), {
          opacity: 0.68,
          maxZoom: 18,
          attribution: "Range &copy; iNaturalist"
        }));
      }
      rangeTileLayer = L.layerGroup(layers).addTo(map);
    }

    if (migrationLayerEnabled) {
      const mig = await ECO.computeSeasonalMigration(taxonInfo?.id || null, undefined, { gbifKey: gbifInfo?.key || null });
      if (mig && mig.centroids.length) {
        migrationLayer = L.layerGroup().addTo(map);
        const pathPts = mig.centroids.map((c) => [c.lat, c.lng]);

        // Core seasonal spread halos (shows regional range, not just a single dot!)
        mig.centroids.forEach((c) => {
          if (c.spreadKm > 0) {
            L.circle([c.lat, c.lng], {
              radius: c.spreadKm * 1000,
              color: c.color,
              weight: 1.2,
              fillColor: c.color,
              fillOpacity: 0.1,
              opacity: 0.45,
              interactive: false
            }).addTo(migrationLayer);
          }
        });

        // Curved seasonal migration arcs (W -> Sp -> Su -> F -> W)
        if (pathPts.length >= 2) {
          for (let i = 0; i < pathPts.length; i++) {
            const a = pathPts[i];
            const b = pathPts[(i + 1) % pathPts.length];
            if (pathPts.length === 2 && i === 1) continue;
            const curve = ECO.buildSmoothCurve ? ECO.buildSmoothCurve(a[0], a[1], b[0], b[1], 18) : [a, b];
            L.polyline(curve, {
              color: mig.centroids[i]?.color || "#38bdf8",
              weight: 2.8,
              dashArray: "7 5",
              opacity: 0.92
            }).addTo(migrationLayer);
          }
        }

        mig.centroids.forEach((c) => {
          const icon = L.divIcon({
            className: "",
            html: `<div class="season-marker-dot" style="background:${c.color};">${c.short}</div>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13]
          });
          L.marker([c.lat, c.lng], { icon })
            .bindPopup(`
              <div class="map-popup">
                <div class="map-popup-common">${escapeHtml(sp.commonName)} — ${escapeHtml(c.label)}</div>
                <div class="map-popup-meta">
                  <span>Multi-source median centroid (core ~${Math.round((c.spreadKm || 0) * 0.621371)} mi)</span>
                  <span style="font-family:var(--font-mono);font-size:0.68rem;">${c.lat.toFixed(3)}, ${c.lng.toFixed(3)}</span>
                  <span>${escapeHtml(c.sourceSummary || `${c.totalResults.toLocaleString()} records`)}</span>
                </div>
              </div>
            `)
            .addTo(migrationLayer);
        });

        pill.textContent = `${sp.commonName}: ${mig.pattern} (~${mig.maxShiftMi.toLocaleString()} mi shift)${sourceText}`;
        if (shouldFit && pathPts.length >= 1) {
          map.fitBounds(L.latLngBounds(pathPts), { padding: [55, 55], maxZoom: 6 });
        }
      } else {
        pill.textContent = `${sp.commonName}: Multi-source range active${sourceText}`;
      }
    } else {
      pill.textContent = `${sp.commonName}: Multi-source range${sourceText}`;
      if (shouldFit) {
        map.setView([30.2455, -85.6483], 3);
      }
    }
  }

  function openRangeForSighting(id) {
    const s = state.sightings.find((item) => item.id === id);
    if (!s) return;
    switchPageTab("dashboard");
    ecoSelectedSpeciesKey = (s.scientificName || s.commonName).trim().toLowerCase();
    populateRangeSpeciesSelect();
    $("mapRangeSpeciesSelect").value = ecoSelectedSpeciesKey;
    rangeLayerEnabled = true;
    migrationLayerEnabled = true;
    renderEcoMapOverlays(true);
    $("worldMap").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function fitMapToBounds(explicitBounds, hasExact = true) {
    if (!map) return;
    let pts = explicitBounds;
    if (!pts) {
      pts = [];
      markersLayer.eachLayer((layer) => {
        if (layer.getLatLng) {
          const ll = layer.getLatLng();
          pts.push([ll.lat, ll.lng]);
        }
      });
    }
    if (!pts.length) {
      map.setView([30.2455, -85.6483], 5);
      return;
    }
    if (pts.length === 1) {
      map.setView(pts[0], hasExact ? 15 : 11);
    } else {
      map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 15 });
    }
  }

  // ---------- Alerts & Device Notifications System ----------
  function isFriendNotifCategoryEnabled(type) {
    const cats = state.alertPrefs.friendCats || {};
    if (type === "sighting") return cats.sighting !== false;
    if (type === "badge") return cats.badge !== false;
    if (type === "star_received") return cats.star !== false;
    if (type === "wishlist") return cats.wishlist !== false;
    if (type === "message") return cats.message !== false;
    return cats.social !== false; // friend_request, friend_accepted, challenge_invite, challenge_progress
  }

  async function showDeviceOsNotification(title, body, tag = "wildspot-alert") {
    if (!state.alertPrefs.deviceEnabled || state.alertPrefs.mode !== "device") return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

    const opts = {
      body: String(body || ""),
      icon: "./icons/icon-192.png?v=cobra2",
      badge: "./icons/icon-192.png?v=cobra2",
      tag: String(tag || "wildspot-alert")
    };

    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === "function") {
          await reg.showNotification(title, opts);
          return;
        }
      }
      new Notification(title, opts);
    } catch {
      // non-fatal if OS/browser suppresses popup
    }
  }

  function deliverAlertNotification({ title, body = "", toastKind = "info", category = "", tag = "wildspot-alert", duration = 5800 }) {
    const mode = state.alertPrefs.mode || "in_app";
    if (mode === "off") return;
    if (category && !isFriendNotifCategoryEnabled(category)) return;

    // 1. In-app toast notification
    showToast(title, body, toastKind, { duration });

    // 2. Optional Device / OS notification (ONLY if user explicitly enabled it!)
    if (mode === "device" && state.alertPrefs.deviceEnabled) {
      showDeviceOsNotification(title, body, tag);
    }
  }

  async function setNotificationMode(nextMode) {
    const statusLine = $("deviceNotifStatusLine");
    if (nextMode === "device") {
      if (typeof Notification === "undefined") {
        state.alertPrefs.mode = "in_app";
        state.alertPrefs.deviceEnabled = false;
        saveAlertPrefs();
        renderAlertsModal();
        showToast("Not Supported", "This browser doesn't support device notifications — staying in In-App Only mode.", "warn");
        return;
      }
      let perm = Notification.permission;
      if (perm === "default") {
        try {
          perm = await Notification.requestPermission();
        } catch {
          perm = "denied";
        }
      }
      if (perm !== "granted") {
        state.alertPrefs.mode = "in_app";
        state.alertPrefs.deviceEnabled = false;
        saveAlertPrefs();
        renderAlertsModal();
        if (statusLine) {
          statusLine.innerHTML = `Device permission was <strong>blocked/dismissed</strong>. Allow notifications in your browser settings to enable OS popups.`;
        }
        showToast("Permission Needed", "Device notifications stay OFF until allowed in your browser.", "warn");
        return;
      }
      state.alertPrefs.mode = "device";
      state.alertPrefs.deviceEnabled = true;
      saveAlertPrefs();
      renderAlertsModal();
      showDeviceOsNotification("WildSpot Device Alerts Enabled", "You'll now receive device alerts for matching sightings, badges & messages.", "wildspot-enabled");
      showToast("Device Notifications On", "Alerts will appear both in-app and on your device.", "success");
      return;
    }

    state.alertPrefs.mode = nextMode === "off" ? "off" : "in_app";
    state.alertPrefs.deviceEnabled = false;
    saveAlertPrefs();
    renderAlertsModal();
    if (nextMode === "off") {
      showToast("Notifications Silenced", "Popup alerts turned off. You can still view inbox items in Friends.", "info");
    }
  }

  function renderAlertsModal() {
    const mode = state.alertPrefs.mode || "in_app";
    $("alertsMasterToggle").checked = state.alertPrefs.enabled;
    if ($("deviceNotifToggle")) {
      $("deviceNotifToggle").checked = Boolean(mode === "device" && state.alertPrefs.deviceEnabled);
    }

    $("notifModeGroup")?.querySelectorAll("[data-notif-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.notifMode === mode);
    });

    const statusLine = $("deviceNotifStatusLine");
    if (statusLine) {
      if (mode === "off") {
        statusLine.innerHTML = `All popup &amp; device notifications are <strong>OFF</strong>. Your Friends inbox still updates quietly.`;
      } else if (mode === "device" && state.alertPrefs.deviceEnabled) {
        statusLine.innerHTML = `Active: <strong>In-App + Device Popups</strong> (toggle off anytime to silence OS popups).`;
      } else if (typeof Notification !== "undefined" && Notification.permission === "denied") {
        statusLine.innerHTML = `In-App Only. Device notifications are blocked in your browser site settings.`;
      } else {
        statusLine.innerHTML = `Active: <strong>In-App Only</strong>. Device popups are <strong>OFF by default</strong>.`;
      }
    }

    $("friendNotifTypeToggles")?.querySelectorAll("input[data-fn-cat]").forEach((cb) => {
      const k = cb.dataset.fnCat;
      cb.checked = state.alertPrefs.friendCats?.[k] !== false;
      cb.onchange = () => {
        if (!state.alertPrefs.friendCats) state.alertPrefs.friendCats = {};
        state.alertPrefs.friendCats[k] = cb.checked;
        saveAlertPrefs();
      };
    });

    const grid = $("alertRankToggles");
    grid.innerHTML = Object.values(CONSERVATION_META).map((m) => `
      <label class="alert-rank-item">
        <span class="badge ${m.badgeClass}">${m.code}</span>
        <span style="font-size:0.72rem;color:var(--text-secondary);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(m.label)}</span>
        <input type="checkbox" data-alert-rank="${m.code}" ${state.alertPrefs.rankings[m.code] ? "checked" : ""} />
      </label>
    `).join("");

    grid.querySelectorAll("input[data-alert-rank]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.alertPrefs.rankings[cb.dataset.alertRank] = cb.checked;
        saveAlertPrefs();
      });
    });

    renderAlertFeed();
  }

  function renderAlertFeed() {
    const list = $("alertFeedList");
    const matching = state.alertFeed.filter((item) => state.alertPrefs.rankings[item.conservation]);

    if (!matching.length) {
      list.innerHTML = `<div class="empty-state" style="padding:1rem;">No recent alerts match your enabled rankings. Click <strong>Simulate Nearby Sighting</strong> to test.</div>`;
      return;
    }

    list.innerHTML = matching.map((item, idx) => {
      const cm = getConservationMeta(item.conservation);
      return `
        <div class="alert-feed-item">
          <div class="alert-feed-info">
            <div class="alert-feed-name">
              <span class="badge ${cm.badgeClass}" style="margin-right:0.35rem;">${cm.code}</span>
              ${escapeHtml(item.commonName)}
            </div>
            <div class="alert-feed-meta">${escapeHtml(item.location)} &bull; ${escapeHtml(item.distance || "Nearby")} &bull; ${escapeHtml(formatDisplayDate(item.timestamp))}</div>
          </div>
          ${item.source === "simulated" ? `<button type="button" class="btn-secondary btn-sm" data-log-alert-idx="${idx}">Log</button>` : `<span class="mono-pill">Logged</span>`}
        </div>
      `;
    }).join("");

    list.querySelectorAll("[data-log-alert-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = matching[Number(btn.dataset.logAlertIdx)];
        if (!item) return;
        closeModal("alertsModal");
        openLogModalWithPrefill({
          ...item.speciesData,
          location: item.location
        }, true);
      });
    });
  }

  function updateAlertBadge() {
    const badge = $("alertUnreadBadge");
    if (state.unreadAlerts > 0) {
      badge.textContent = String(state.unreadAlerts);
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }

  function pushNearbyAlert(alertObj, incrementBadge = true) {
    state.alertFeed.unshift(alertObj);
    state.alertFeed = state.alertFeed.slice(0, 30);
    saveAlertFeed();

    if (incrementBadge && $("alertsModal").classList.contains("hidden")) {
      state.unreadAlerts++;
      updateAlertBadge();
    }
    if (!$("alertsModal").classList.contains("hidden")) {
      renderAlertFeed();
    }
  }

  function simulateNearbySighting() {
    if (!state.alertPrefs.enabled) {
      showToast("Alerts Disabled", "Turn on Enable Nearby Notifications to receive alert toasts.", "warn");
      return;
    }

    const enabledPool = SIMULATED_NEARBY_POOL.filter((s) => state.alertPrefs.rankings[s.conservation]);
    const pool = enabledPool.length ? enabledPool : SIMULATED_NEARBY_POOL;
    const pick = pool[Math.floor(Math.random() * pool.length)];

    const alertObj = {
      id: `sim-${Date.now()}`,
      commonName: pick.commonName,
      scientificName: pick.scientificName,
      conservation: pick.conservation,
      location: pick.location,
      distance: pick.distance,
      timestamp: nowDatetimeLocal(),
      source: "simulated",
      speciesData: { ...pick }
    };

    const matches = Boolean(state.alertPrefs.rankings[pick.conservation]);
    pushNearbyAlert(alertObj, false);

    if (matches) {
      showToast(
        `Nearby ${pick.conservation} Alert: ${pick.commonName}`,
        `${pick.distance} near ${pick.location}`,
        "alert",
        {
          duration: 6500,
          actionLabel: "Log It",
          onAction: () => {
            closeModal("alertsModal");
            openLogModalWithPrefill({ ...pick, location: pick.location }, true);
          }
        }
      );
    } else {
      showToast("No Matching Ranks Enabled", `Simulated ${pick.commonName} (${pick.conservation}), which is currently toggled off.`, "warn");
    }
  }

  // ---------- Smart AI Identification Modal Logic ----------
  function buildAiTraitTags() {
    const wrap = $("aiTraitTagList");
    if (!wrap || !AI) return;
    wrap.innerHTML = AI.TRAIT_HINT_TAGS.map((tag) =>
      `<button type="button" class="cond-pill" data-ai-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`
    ).join("");

    wrap.querySelectorAll("[data-ai-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tag = btn.dataset.aiTag;
        if (aiContext.selectedTags.has(tag)) {
          aiContext.selectedTags.delete(tag);
          btn.classList.remove("active");
        } else {
          aiContext.selectedTags.add(tag);
          btn.classList.add("active");
        }
      });
    });
  }

  function populateAiModelOptions(models, selectedId) {
    const sel = $("aiModelSelect");
    const list = Array.isArray(models) && models.length ? models : (AI ? AI.DEFAULT_MODELS : []);
    sel.innerHTML = list.map((m) =>
      `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label)}</option>`
    ).join("");
    const target = selectedId || (AI ? AI.getModel() : "gemini-flash-latest");
    if (Array.from(sel.options).some((o) => o.value === target)) {
      sel.value = target;
    } else if (sel.options.length) {
      sel.value = sel.options[0].value;
      if (AI) AI.saveModel(sel.value);
    }
  }

  function updateAiKeyStatusUI() {
    if (!AI) return;
    const key = AI.getApiKey();
    const pill = $("aiKeyStatusPill");
    const banner = $("aiKeyHelpBanner");
    if (key) {
      pill.textContent = "Key Ready — Vision AI";
      pill.classList.add("ready");
      banner?.classList.add("hidden");
    } else {
      pill.textContent = "No Key — Clue Mode";
      pill.classList.remove("ready");
      banner?.classList.remove("hidden");
    }
    $("aiApiKeyInput").value = key;
    const currentModel = AI.getModel();
    if (!Array.from($("aiModelSelect").options).some((o) => o.value === currentModel)) {
      const merged = [...AI.DEFAULT_MODELS, { id: currentModel, label: currentModel }];
      populateAiModelOptions(merged, currentModel);
    } else {
      $("aiModelSelect").value = currentModel;
    }
  }

  async function refreshLiveAiModels() {
    if (!AI) return;
    const key = $("aiApiKeyInput").value.trim() || AI.getApiKey();
    if (!key) {
      setAiStatus("Paste your Gemini API key first, then click Refresh Live List.", "warn");
      $("aiApiKeyInput").focus();
      return;
    }
    const btn = $("refreshAiModelsBtn");
    btn.textContent = "Loading...";
    btn.disabled = true;
    try {
      const models = await AI.fetchAvailableModels(key);
      populateAiModelOptions(models, AI.getModel());
      setAiStatus(`Loaded ${models.length} active Gemini models for your API key.`, "success");
    } catch (err) {
      setAiStatus(`Could not load live models: ${err.message}`, "warn");
    } finally {
      btn.textContent = "Refresh Live List";
      btn.disabled = false;
    }
  }

  function renderAiMultiPhotoStrip() {
    const strip = $("aiMultiPhotoStrip");
    const clearBtn = $("clearAiPhotosBtn");
    const list = Array.isArray(aiContext.photoDataUrls) ? aiContext.photoDataUrls : [];
    if (clearBtn) clearBtn.classList.toggle("hidden", list.length === 0);
    if (!strip) return;
    if (list.length <= 1) {
      strip.classList.add("hidden");
      strip.innerHTML = "";
      return;
    }
    strip.classList.remove("hidden");
    const activeIdx = Math.max(0, Math.min(list.length - 1, Number(aiContext.activePhotoIdx) || 0));
    strip.innerHTML = list.map((url, idx) => `
      <div class="ai-multi-thumb ${idx === activeIdx ? "active" : ""}" data-ai-thumb-idx="${idx}" title="Angle ${idx + 1}${idx === 0 ? " (Primary photo saved to sighting)" : ""}">
        <img src="${escapeHtml(url)}" alt="Angle ${idx + 1}" />
        <span class="ai-multi-badge">#${idx + 1}</span>
        <button type="button" class="ai-multi-remove" data-ai-remove-idx="${idx}" title="Remove angle #${idx + 1}" aria-label="Remove angle ${idx + 1}">&times;</button>
      </div>
    `).join("");
    strip.querySelectorAll("[data-ai-thumb-idx]").forEach((el) => {
      el.addEventListener("click", (ev) => {
        if (ev.target.closest("[data-ai-remove-idx]")) return;
        const i = Number(el.dataset.aiThumbIdx);
        aiContext.activePhotoIdx = i;
        const img = $("aiPreviewImg");
        if (img && aiContext.photoDataUrls[i]) img.src = aiContext.photoDataUrls[i];
        renderAiMultiPhotoStrip();
      });
    });
    strip.querySelectorAll("[data-ai-remove-idx]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const i = Number(btn.dataset.aiRemoveIdx);
        aiContext.photoDataUrls.splice(i, 1);
        aiContext.photoDataUrl = aiContext.photoDataUrls[0] || "";
        aiContext.activePhotoIdx = Math.min(aiContext.activePhotoIdx, Math.max(0, aiContext.photoDataUrls.length - 1));
        const img = $("aiPreviewImg");
        const placeholder = $("aiNoPhotoPlaceholder");
        const label = $("aiUploadBtnLabel");
        if (aiContext.photoDataUrls.length) {
          if (img) { img.src = aiContext.photoDataUrls[aiContext.activePhotoIdx]; img.classList.remove("hidden"); }
          if (placeholder) placeholder.classList.add("hidden");
          if (label) label.textContent = aiContext.photoDataUrls.length < 6 ? `+ Add Angle (${aiContext.photoDataUrls.length}/6)` : "Max 6 Angles";
        } else {
          setAiPhoto("");
        }
        renderAiMultiPhotoStrip();
      });
    });
  }

  function setAiPhoto(dataUrl, videoObjectUrl = "", { append = false } = {}) {
    if (!Array.isArray(aiContext.photoDataUrls)) aiContext.photoDataUrls = [];
    const img = $("aiPreviewImg");
    const vid = $("aiPreviewVideo");
    const placeholder = $("aiNoPhotoPlaceholder");
    const label = $("aiUploadBtnLabel");
    if (aiContext.videoObjectUrl && aiContext.videoObjectUrl !== videoObjectUrl) {
      URL.revokeObjectURL(aiContext.videoObjectUrl);
      aiContext.videoObjectUrl = "";
    }
    if (videoObjectUrl) {
      aiContext.videoObjectUrl = videoObjectUrl;
      aiContext.photoDataUrl = dataUrl || "";
      aiContext.photoDataUrls = dataUrl ? [dataUrl] : [];
      aiContext.activePhotoIdx = 0;
      if (vid) { vid.src = videoObjectUrl; vid.classList.remove("hidden"); }
      img.classList.add("hidden");
      placeholder.classList.add("hidden");
      label.textContent = "Change Photo / Video";
      renderAiMultiPhotoStrip();
    } else if (dataUrl) {
      if (vid) { try { vid.pause(); } catch {} vid.removeAttribute("src"); vid.classList.add("hidden"); }
      if (append && aiContext.photoDataUrls.length < 6 && !aiContext.videoFile) {
        aiContext.photoDataUrls.push(dataUrl);
        aiContext.activePhotoIdx = aiContext.photoDataUrls.length - 1;
      } else if (!append) {
        aiContext.photoDataUrls = [dataUrl];
        aiContext.activePhotoIdx = 0;
      }
      aiContext.photoDataUrl = aiContext.photoDataUrls[0] || dataUrl;
      img.src = aiContext.photoDataUrls[aiContext.activePhotoIdx] || dataUrl;
      img.classList.remove("hidden");
      placeholder.classList.add("hidden");
      const n = aiContext.photoDataUrls.length;
      label.textContent = n < 6 ? `+ Add Angle (${n}/6)` : "Max 6 Angles";
      renderAiMultiPhotoStrip();
    } else {
      aiContext.photoDataUrl = "";
      aiContext.photoDataUrls = [];
      aiContext.activePhotoIdx = 0;
      if (vid) { try { vid.pause(); } catch {} vid.removeAttribute("src"); vid.classList.add("hidden"); }
      img.src = "";
      img.classList.add("hidden");
      placeholder.classList.remove("hidden");
      label.textContent = "Upload Photos / Video";
      renderAiMultiPhotoStrip();
    }
  }

  function setAiStatus(msg, variant = "info") {
    const el = $("aiStatusBanner");
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.className = `lookup-status ${variant}`;
  }

  let aiRefineFeedback = [];
  let aiExcludedSpecies = [];

  function resetAiRefinementState() {
    aiRefineFeedback = [];
    aiExcludedSpecies = [];
  }

  function resetAiResults() {
    aiContext.lastResult = null;
    aiContext.lastCandidates = [];
    resetAiRefinementState();
    $("aiResultsContainer").innerHTML = "";
    $("aiResultsContainer").classList.add("hidden");
  }

  function openAiModal({ photoDataUrl = "", location = "", datetime = "", notes = "", sourceMode = "standalone", sightingId = "", hint = "" } = {}) {
    updateAiKeyStatusUI();
    aiContext.sourceMode = sourceMode;
    aiContext.sightingId = sightingId;
    aiContext.location = location || "";
    aiContext.datetime = datetime || "";
    aiContext.notes = notes || "";
    aiContext.pendingExif = null;
    aiContext.videoFile = null;
    aiContext.selectedTags.clear();
    $("aiTraitTagList").querySelectorAll("[data-ai-tag]").forEach((b) => b.classList.remove("active"));
    $("aiHintInput").value = hint || "";
    setAiPhoto(photoDataUrl);
    setAiStatus("");
    resetAiResults();
    $("aiSettingsPanel").classList.add("hidden");
    $("toggleAiSettingsBtn").textContent = "Configure Key";
    openModal("aiIdModal");
  }

  function openAiModalFromLogForm() {
    openAiModal({
      photoDataUrl: state.currentPhotoDataUrl || "",
      location: $("inputLocation").value.trim(),
      datetime: $("inputDatetime").value.trim(),
      notes: $("inputNotes").value.trim(),
      sourceMode: "logForm",
      sightingId: $("editingSightingId").value.trim(),
      hint: $("inputCommonName").value.trim()
    });
  }

  function openAiModalForSighting(id) {
    const s = state.sightings.find((item) => item.id === id);
    if (!s) return;
    openAiModal({
      photoDataUrl: s.photo || "",
      location: s.location || "",
      datetime: s.datetime || "",
      notes: s.notes || "",
      sourceMode: "card",
      sightingId: s.id,
      hint: s.commonName || ""
    });
  }

  let aiResultsRenderToken = 0;
  const refPhotoCache = new Map();
  const refTaxonMetaCache = new Map();
  const refTaxonInflight = new Map();
  const refGalleryCache = new Map();
  let lightboxState = { items: [], index: 0 };

  const REF_VARIANT_TABS = [
    { key: "all", label: "All" },
    { key: "morph", label: "Morphs & Mutations", isMutation: true },
    { key: "melanistic", label: "Melanistic", isMutation: true, inatQ: "melanistic", wmQ: "melanistic black morph" },
    { key: "albino", label: "Albino", isMutation: true, inatQ: "albino", wmQ: "albino albinism" },
    { key: "leucistic", label: "Leucistic", isMutation: true, inatQ: "leucistic", wmQ: "leucistic leucism" },
    { key: "piebald", label: "Piebald / Pied", isMutation: true, inatQ: "piebald", wmQ: "piebald pied" },
    { key: "erythristic", label: "Erythristic / Red", isMutation: true, inatQ: "erythristic", wmQ: "erythristic red morph" },
    { key: "axanthic", label: "Axanthic / Blue", isMutation: true, inatQ: "axanthic", wmQ: "axanthic blue morph" },
    { key: "xanthic", label: "Xanthic / Golden", isMutation: true, inatQ: "xanthic", wmQ: "xanthic lutino yellow morph" },
    { key: "chimera", label: "Calico / Chimera", isMutation: true, inatQ: "gynandromorph", wmQ: "gynandromorph chimera calico" },
    { key: "seasonal", label: "Seasonal / Breeding", isMutation: true, inatQ: "breeding plumage", wmQ: "breeding winter plumage morph" },
    { key: "subspecies", label: "Hybrid / Subspecies", isMutation: true, inatQ: "hybrid", wmQ: "subspecies hybrid race breed" },
    { key: "adult", label: "Adult", term: [1, 2] },
    { key: "subadult", label: "Subadult / Immature", inatQ: "subadult", wmQ: "subadult immature" },
    { key: "juvenile", label: "Juvenile", term: [1, 8] },
    { key: "young", label: "Young / Chick / Baby", inatQ: "chick", wmQ: "chick fledgling hatchling cub pup fawn duckling tadpole young" },
    { key: "larva", label: "Larva / Caterpillar", term: [1, 6] },
    { key: "pupa", label: "Pupa / Chrysalis", term: [1, 4] },
    { key: "nymph", label: "Nymph", term: [1, 5] },
    { key: "egg", label: "Egg", term: [1, 7], altTerm: [22, 30] },
    { key: "male", label: "Male", term: [9, 11], inatQ: "male", wmQ: "male" },
    { key: "female", label: "Female", term: [9, 10], inatQ: "female", wmQ: "female" },
    { key: "signs", label: "All Signs", isSign: true, term: [22, "23,25,26,27,28,29,30,31,32,35"], wmQ: "track scat nest burrow shed" },
    { key: "tracks", label: "Tracks / Prints", isSign: true, term: [22, "26"], inatQ: "track", wmQ: "track footprint pawprint trail" },
    { key: "scat", label: "Droppings / Scat", isSign: true, term: [22, "25"], inatQ: "scat", wmQ: "scat droppings pellet feces" },
    { key: "den", label: "Dens / Burrows", isSign: true, term: [22, "35"], inatQ: "burrow", wmQ: "burrow den tunnel hole" },
    { key: "nest", label: "Nests / Lodges", isSign: true, term: [22, "35"], inatQ: "nest", wmQ: "nest lodge dam drey" },
    { key: "web", label: "Webs / Cocoons", isSign: true, term: [22, "35"], inatQ: "web", wmQ: "web cocoon hive mound" },
    { key: "shed", label: "Sheds / Molts", isSign: true, term: [22, "28"], inatQ: "shed", wmQ: "shed skin molt exuvia exoskeleton" },
    { key: "feather", label: "Feathers / Fur", isSign: true, term: [22, "23,31"], wmQ: "feather fur hair quill" },
    { key: "bone", label: "Bones / Skulls", isSign: true, term: [22, "27"], wmQ: "skull bone skeleton antler shell" },
    { key: "chew", label: "Chew / Rub Marks", isSign: true, inatQ: "chew", wmQ: "chew gnaw bark rub scratch mark" },
    { key: "gall", label: "Galls / Leafmines", isSign: true, term: [22, "29,32"], wmQ: "gall leafmine" },
    { key: "fossil", label: "Fossils", isSign: true, inatQ: "fossil", wmQ: "fossil petrified" }
  ];

  const MUTATION_KEYS = new Set(REF_VARIANT_TABS.filter((t) => t.isMutation).map((t) => t.key));
  const SIGN_TAB_KEYS = new Set(REF_VARIANT_TABS.filter((t) => t.isSign).map((t) => t.key));

  const SIGN_CONDITION_TO_TERM = {
    feather: "23",
    scat: "25",
    pellet: "25",
    tracks: "26",
    trail: "26",
    remains: "27,28,35",
    shed: "28",
    gall: "29",
    eggs: "30,35",
    nest: "35",
    burrow: "35",
    web: "35",
    hive: "35",
    lodge: "35",
    chew: "32,35",
    antlers: "27",
    fossil: "27",
    other_sign: "23,25,26,27,28,29,30,31,32,35"
  };

  function renderLightboxCurrent() {
    const { items, index } = lightboxState;
    const item = items[index];
    if (!item) return;
    const imgEl = $("lightboxImg");
    const vidEl = $("lightboxVideo");
    const resetVideo = () => {
      if (!vidEl) return;
      try { vidEl.pause(); } catch {}
      vidEl.removeAttribute("src");
      vidEl.classList.add("hidden");
    };

    if (item.videoPath && vidEl && CLOUD?.createSignedVideoUrl) {
      imgEl.src = item.fullUrl || item.url || "";
      imgEl.classList.remove("hidden");
      resetVideo();
      CLOUD.createSignedVideoUrl(item.videoPath).then((signedUrl) => {
        if (signedUrl && lightboxState.items[lightboxState.index] === item) {
          vidEl.src = signedUrl;
          vidEl.classList.remove("hidden");
          imgEl.classList.add("hidden");
        }
      }).catch(() => {});
    } else {
      resetVideo();
      imgEl.src = item.fullUrl || item.url || "";
      imgEl.alt = item.caption || "Reference photo";
      imgEl.classList.remove("hidden");
    }

    const creditEl = $("lightboxCreditBadge");
    if (creditEl) {
      let cType = item.creditType || "";
      let cLabel = item.creditLabel || "";
      if (!cType) {
        // Any photo coming from an external web URL is clearly labeled as an Online Reference!
        const srcUrl = String(item.fullUrl || item.url || "");
        if (/^https?:\/\//i.test(srcUrl)) {
          let site = "Online Reference";
          if (/inaturalist/i.test(srcUrl)) site = "iNaturalist";
          else if (/wikimedia|wikipedia/i.test(srcUrl)) site = "Wikimedia / Wikipedia";
          else if (/gbif/i.test(srcUrl)) site = "GBIF";
          else if (/archive\.org/i.test(srcUrl)) site = "Archive.org";
          else if (/openverse|flickr/i.test(srcUrl)) site = "Openverse / Flickr";
          cType = "online";
          cLabel = `ONLINE REFERENCE PHOTO • ${site} (Not yours or a friend's)`;
        }
      }
      if (cType && cLabel) {
        creditEl.className = `lightbox-credit-pill is-${cType}`;
        creditEl.textContent = cType === "mine" ? `✓ ${cLabel}` : (cType === "friend" ? `👤 ${cLabel}` : (cType === "community" ? `🌎 ${cLabel}` : `🌐 ${cLabel}`));
        creditEl.classList.remove("hidden");
      } else {
        creditEl.classList.add("hidden");
      }
    }

    $("lightboxCaption").textContent = item.caption || "";
    const showNav = items.length > 1;
    $("lightboxPrevBtn")?.classList.toggle("hidden", !showNav);
    $("lightboxNextBtn")?.classList.toggle("hidden", !showNav);
    const counter = $("lightboxCounter");
    if (counter) {
      if (showNav) {
        counter.textContent = `${index + 1} / ${items.length}`;
        counter.classList.remove("hidden");
      } else {
        counter.classList.add("hidden");
      }
    }
  }

  function stepLightbox(delta) {
    const n = lightboxState.items.length;
    if (n <= 1) return;
    lightboxState.index = (lightboxState.index + delta + n) % n;
    renderLightboxCurrent();
  }

  function openLightboxGallery(items, startIndex = 0) {
    const valid = (Array.isArray(items) ? items : []).filter((it) => it && (it.fullUrl || it.url || it.videoPath));
    if (!valid.length) return;
    lightboxState = {
      items: valid,
      index: Math.max(0, Math.min(valid.length - 1, Number(startIndex) || 0))
    };
    renderLightboxCurrent();
    openModal("lightboxModal");
  }

  function openLightboxUrl(url, captionText) {
    if (!url) return;
    openLightboxGallery([{ url, fullUrl: url, caption: captionText || "" }], 0);
  }

  function stripStageWordsFromQuery(raw) {
    return String(raw || "")
      .replace(/\b(caterpillars?|larvae?|larval|grubs?|maggots?|pupae?|pupa|chrysalis|chrysalides|cocoons?|nymphs?|adults?|juveniles?|immatures?|subadults?|chicks?|fledglings?|hatchlings?|tadpoles?|cubs?|pups?|kits?|calves?|foals?|females?|males?|hens?|roosters?|bulls?|cows?|eggs?|nests?|tracks?|footprints?|prints?|scats?|droppings?|sheds?|shed skin|molts?|exoskeleton|feathers?|furs?|shells?|bones?|skulls?|antlers?|horns?|fossils?|dark morph|light morph|rufous morph|melanistic|melanism|leucistic|leucism|albino|albinism|piebald|pied|erythristic|erythrism|axanthic|xanthic|lutino|calico|chimera|gynandromorph|breeding plumage|non-breeding|winter plumage|hybrid)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function detectDesiredRefFilter(result, candidate, hintText = "", conditionHint = "") {
    const blob = [
      hintText,
      conditionHint,
      result?.traits?.lifeStageOrAge,
      result?.traits?.morphOrPhase,
      result?.traits?.variantMutation,
      result?.traits?.sex,
      result?.traits?.conditionOrSign,
      candidate?.commonName,
      candidate?.breedMorphDetail,
      ...(Array.from(aiContext?.selectedTags || []))
    ].filter(Boolean).join(" ").toLowerCase();

    if (/\b(melanistic|melanism|all.?black morph|black phase)\b/.test(blob)) return "melanistic";
    if (/\b(albino|albinism)\b/.test(blob)) return "albino";
    if (/\b(leucistic|leucism)\b/.test(blob)) return "leucistic";
    if (/\b(piebald|pied|partial leucis)\b/.test(blob)) return "piebald";
    if (/\b(erythristic|erythrism|red morph|rufous morph)\b/.test(blob)) return "erythristic";
    if (/\b(axanthic|blue morph)\b/.test(blob)) return "axanthic";
    if (/\b(xanthic|lutino|golden morph|yellow morph)\b/.test(blob)) return "xanthic";
    if (/\b(gynandromorph|chimera|calico|bilateral)\b/.test(blob)) return "chimera";
    if (/\b(breeding plumage|non-breeding|eclipse plumage|winter plumage|winter coat)\b/.test(blob)) return "seasonal";
    if (/\b(hybrid|subspecies|breed|intergrade)\b/.test(blob) || candidate?.category === "breed" || candidate?.origin === "domestic") return "subspecies";
    if (/\b(caterpillar|larva|larvae|larval|grub|maggot|wriggler)\b/.test(blob)) return "larva";
    if (/\b(pupa|pupae|chrysalis|chrysalides|cocoon)\b/.test(blob)) return "pupa";
    if (/\bnymph\b/.test(blob)) return "nymph";
    if (/\b(tracks?|footprints?|pawprints?|trails?|slides?)\b/.test(blob)) return "tracks";
    if (/\b(scats?|droppings?|pellets?|feces|dung|frass|guano)\b/.test(blob)) return "scat";
    if (/\b(burrows?|dens?|tunnels?)\b/.test(blob)) return "den";
    if (/\b(nests?|lodges?|dams?|dreys?)\b/.test(blob)) return "nest";
    if (/\b(webs?|cocoons?|hives?|mounds?|silk case)\b/.test(blob)) return "web";
    if (/\b(shed|sheds|shed skin|molt|molts|exuvia|exoskeleton)\b/.test(blob)) return "shed";
    if (/\b(feathers?|furs?|hair|quills?|plumage shed)\b/.test(blob)) return "feather";
    if (/\b(bones?|skulls?|skeletons?|antlers?|horns?|remains|shell)\b/.test(blob)) return "bone";
    if (/\b(chew|gnaw|rub|scratch|browse|bite mark|scrape)\b/.test(blob)) return "chew";
    if (/\b(galls?|leafmines?|leaf mines?)\b/.test(blob)) return "gall";
    if (/\b(fossils?|petrified)\b/.test(blob)) return "fossil";
    if (/\b(eggs?|egg case|clutch|eggshell)\b/.test(blob)) return "egg";
    if (/\b(other.?sign|sign|evidence)\b/.test(blob)) return "signs";
    if (/\b(subadult|immature|first.?year|second.?year|yearling)\b/.test(blob)) return "subadult";
    if (/\b(chick|fledgling|hatchling|nestling|duckling|gosling|owlet|tadpole|puppy|kitten|calf|foal|cub|fawn|kit|baby|seedling)\b/.test(blob)) return "young";
    if (/\b(juvenile|young)\b/.test(blob)) return "juvenile";
    if (/\b(morph|phase|variant|dark morph|light morph|color morph|brindle|tabby)\b/.test(blob)) return "morph";
    const hasMale = /\bmale\b/.test(blob) && !/\bfemale\b/.test(blob);
    const hasFemale = /\bfemale\b/.test(blob) && !/\bnon-female\b/.test(blob);
    if (hasFemale && !hasMale) return "female";
    if (hasMale && !hasFemale) return "male";
    if (/\badult\b/.test(blob)) return "adult";
    return "all";
  }

  const REF_SOURCE_TABS = [
    { key: "all", label: "All Sources" },
    { key: "inat", label: "iNaturalist" },
    { key: "gbif", label: "GBIF / Museums" },
    { key: "wikipedia", label: "Wikipedia" },
    { key: "wikimedia", label: "Wikimedia" },
    { key: "archive", label: "Archive.org" },
    { key: "openverse", label: "Flickr / Openverse" }
  ];

  let openverseCooldownUntil = 0;

  function extractInatPhotoIdFromUrl(url) {
    const m = String(url || "").match(/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/(\d+)\//i)
      || String(url || "").match(/static\.inaturalist\.org\/photos\/(\d+)\//i);
    return m ? m[1] : "";
  }

  function normalizeWikimediaDedupeKey(raw) {
    const s = String(raw || "");
    const m = s.match(/\/([^/?#]+\.(?:jpe?g|png|webp))(?:$|[/?#])/i);
    if (!m) return s.split("?")[0].toLowerCase();
    // Strip leading thumbnail size prefixes like "500px-"
    return `wmfile-${decodeURIComponent(m[1]).replace(/^\d+px-/i, "").toLowerCase()}`;
  }

  function normalizeInatPhoto(p, label) {
    if (!p) return null;
    const raw = p.medium_url || p.url || p.square_url || "";
    if (!raw) return null;
    const med = raw.replace(/\/(square|small|thumb)\./, "/medium.");
    const large = (p.large_url || raw).replace(/\/(square|small|medium|thumb)\./, "/large.");
    return {
      url: med,
      fullUrl: large,
      label: label || "iNaturalist",
      source: "iNaturalist",
      sourceKey: "inat",
      dedupeKey: p.id ? `inat-${p.id}` : (extractInatPhotoIdFromUrl(med) ? `inat-${extractInatPhotoIdFromUrl(med)}` : med.split("?")[0])
    };
  }

  async function resolveInatTaxonPhotos(candidate) {
    const sciClean = String(candidate.scientificName || "").trim();
    const commonClean = stripStageWordsFromQuery(String(candidate.commonName || "").replace(/\([^)]*\)/g, ""));
    const key = `${candidate.inatId || ""}|${sciClean.toLowerCase()}|${commonClean.toLowerCase()}`;
    if (refTaxonMetaCache.has(key)) return refTaxonMetaCache.get(key);
    if (refTaxonInflight.has(key)) return refTaxonInflight.get(key);

    const p = (async () => {
      let taxon = null;
      try {
        if (candidate.inatId) {
          const r = await fetchJsonFast(`https://api.inaturalist.org/v1/taxa/${encodeURIComponent(candidate.inatId)}`, 4500);
          if (r.ok) taxon = r.json?.results?.[0] || null;
        }
        const queries = [];
        if (sciClean) queries.push(sciClean);
        const sciParts = sciClean.split(/\s+/);
        if (sciParts.length >= 3) queries.push(`${sciParts[0]} ${sciParts[1]}`);
        if (commonClean) queries.push(commonClean);

        for (const q of queries) {
          if (taxon) break;
          if (!q || q.length < 2) continue;
          const r = await fetchJsonFast(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(q)}&per_page=1&is_active=true`, 4500);
          if (r.ok) {
            taxon = r.json?.results?.[0] || null;
          }
        }
      } catch {
        // ignore
      }

      let photos = [];
      if (taxon) {
        if (Array.isArray(taxon.taxon_photos)) {
          taxon.taxon_photos.forEach((tp) => {
            const item = normalizeInatPhoto(tp?.photo, "Curated · iNat");
            if (item) photos.push(item);
          });
        } else if (taxon.default_photo) {
          const item = normalizeInatPhoto(taxon.default_photo, "Curated · iNat");
          if (item) photos.push(item);
        }
      }

      const meta = { inatId: taxon?.id || candidate.inatId || null, name: taxon?.preferred_common_name || commonClean, sciName: taxon?.name || sciClean, wikiUrl: taxon?.wikipedia_url || "", taxonPhotos: photos };
      refTaxonMetaCache.set(key, meta);
      return meta;
    })();
    refTaxonInflight.set(key, p);
    try {
      return await p;
    } finally {
      refTaxonInflight.delete(key);
    }
  }

  async function fetchJsonFast(url, timeoutMs = 4500) {
    const hasAbort = typeof AbortController !== "undefined";
    const ctrl = hasAbort ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!res.ok) return { ok: false, status: res.status, json: null };
      const json = await res.json();
      return { ok: true, status: res.status, json };
    } catch {
      return { ok: false, status: 0, json: null };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchWikimediaVariantPhotos(query, label = "Wikimedia", page = 1) {
    const clean = String(query || "").trim();
    if (!clean || clean.length < 2) return [];
    const offset = Math.max(0, (page - 1) * 10);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=12&gsroffset=${offset}&gsrsearch=${encodeURIComponent(clean)}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=500&format=json&origin=*`;
    const r = await fetchJsonFast(url, 4500);
    if (!r.ok || !r.json) return [];
    const pages = Object.values(r.json?.query?.pages || {});
    return pages
      .map((pg) => {
        const ii = pg?.imageinfo?.[0];
        if (!ii || !/^image\/(jpeg|png|webp)$/i.test(ii.mime || "")) return null;
        if ((ii.width || 0) < 250 || (ii.height || 0) < 180) return null;
        if (/map|range|distribution|chart|diagram|logo|icon|flag|coat_of_arms|stamp|coin|painting|drawing|illustration/i.test(pg.title || "")) return null;
        const thumb = ii.thumburl || ii.url;
        const full = ii.url || thumb;
        return {
          url: thumb,
          fullUrl: full,
          label,
          source: "Wikimedia Commons",
          sourceKey: "wikimedia",
          dedupeKey: normalizeWikimediaDedupeKey(full || pg.title)
        };
      })
      .filter(Boolean);
  }

  function buildWikimediaQuery(subject, filterKey, fallbackWords = "") {
    const cleanSub = String(subject || "").trim();
    if (!cleanSub) return "";
    const orMap = {
      signs: "(track OR footprint OR scat OR droppings OR nest OR burrow OR den OR shed OR feather OR skull)",
      tracks: "(track OR tracks OR footprint OR pawprint OR trail)",
      scat: "(scat OR droppings OR pellet OR feces OR dung)",
      den: "(burrow OR den OR tunnel OR hole)",
      nest: "(nest OR lodge OR dam OR drey OR eyrie)",
      web: "(web OR cocoon OR hive OR mound)",
      shed: "(shed OR molt OR exuvia OR exoskeleton OR slough)",
      feather: "(feather OR fur OR hair OR quill)",
      bone: "(skull OR bone OR skeleton OR antler OR shell)",
      chew: "(chew OR gnaw OR rub OR bark OR scratch)",
      gall: "(gall OR leafmine)",
      fossil: "(fossil OR petrified)",
      egg: "(egg OR eggs OR eggshell OR clutch)",
      subadult: "(subadult OR immature OR yearling)",
      young: "(chick OR fledgling OR hatchling OR duckling OR fawn OR cub OR pup OR tadpole OR seedling)"
    };
    if (orMap[filterKey]) return `"${cleanSub}" ${orMap[filterKey]}`;
    return `${cleanSub} ${fallbackWords}`.trim();
  }

  async function fetchArchiveOrgPhotos(query, label = "Archive.org", page = 1) {
    const clean = String(query || "").trim();
    if (!clean || clean.length < 2) return [];
    const params = new URLSearchParams({
      q: `(${clean}) AND mediatype:image`,
      rows: "12",
      page: String(page),
      output: "json"
    });
    params.append("fl[]", "identifier");
    params.append("fl[]", "title");
    params.append("fl[]", "creator");
    const r = await fetchJsonFast(`https://archive.org/advancedsearch.php?${params.toString()}`, 3500);
    if (!r.ok || !r.json) return [];
    const docs = Array.isArray(r.json?.response?.docs) ? r.json.response.docs : [];
    return docs
      .filter((d) => d && d.identifier && !/cover|book|magazine|journal|newspaper|map|logo|icon|stamp|coin/i.test(String(d.title || "")))
      .map((d) => {
        const thumb = `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`;
        return {
          url: thumb,
          fullUrl: thumb,
          label,
          source: "Archive.org",
          sourceKey: "archive",
          captionSuffix: d.title ? ` • ${String(d.title).slice(0, 80)}${d.creator ? ` (${String(d.creator).slice(0, 40)})` : ""}` : "",
          dedupeKey: `ia-${d.identifier}`
        };
      });
  }

  async function fetchGbifMediaPhotos(sciName, commonName, filterKey = "all", { conditionHint = "", page = 1, includeInatDupes = false } = {}) {
    const targetName = String(sciName || commonName || "").trim();
    if (!targetName || targetName.length < 2) return [];
    const limit = 16;
    const offset = Math.max(0, (page - 1) * limit);

    // Map WildSpot filters to GBIF controlled parameters where supported
    const params = new URLSearchParams({
      mediaType: "StillImage",
      limit: String(limit),
      offset: String(offset)
    });
    if (sciName && sciName.trim().includes(" ")) {
      params.set("scientificName", sciName.trim());
    } else {
      params.set("q", targetName);
    }
    if (filterKey === "adult") params.set("lifeStage", "ADULT");
    else if (filterKey === "juvenile" || filterKey === "subadult" || filterKey === "young") params.set("lifeStage", "JUVENILE");
    else if (filterKey === "larva") params.set("lifeStage", "LARVA");
    else if (filterKey === "fossil") params.set("basisOfRecord", "FOSSIL_SPECIMEN");
    else if (filterKey === "bone") {
      params.set("basisOfRecord", "PRESERVED_SPECIMEN");
      params.set("q", "skull bone skeleton");
    } else if (["tracks", "scat", "den", "nest", "web", "shed", "feather", "chew", "gall"].includes(filterKey)) {
      const kwMap = {
        tracks: "track", scat: "scat", den: "burrow", nest: "nest",
        web: "web", shed: "molt", feather: "feather", chew: "chew", gall: "gall"
      };
      params.set("q", kwMap[filterKey]);
    }
    else if (filterKey === "pupa") params.set("lifeStage", "PUPA");
    else if (filterKey === "nymph") params.set("lifeStage", "NYMPH");
    else if (filterKey === "egg") params.set("lifeStage", "EGG");
    else if (filterKey === "male") params.set("sex", "MALE");
    else if (filterKey === "female") params.set("sex", "FEMALE");

    const fetchRecords = async (p) => {
      const r = await fetchJsonFast(`https://api.gbif.org/v1/occurrence/search?${p.toString()}`, 4500);
      return r.ok && Array.isArray(r.json?.results) ? r.json.results : [];
    };

    let rows = await fetchRecords(params);
    // If stage/sex filter returned empty on GBIF, retry with broader name search only on page 1 when explicit gbif source
    if (!rows.length && filterKey === "signs" && conditionHint) {
      params.set("q", `${targetName} ${conditionHint}`);
      rows = await fetchRecords(params);
    }

    const out = [];
    rows.forEach((rec) => {
      const mediaList = Array.isArray(rec?.media) ? rec.media : [];
      const basis = String(rec?.basisOfRecord || "");
      const isMuseum = /PRESERVED_SPECIMEN|FOSSIL_SPECIMEN/i.test(basis);
      const isObsOrg = /observation\.org/i.test(String(rec?.references || "") + String(rec?.institutionCode || ""));
      const isPlantNet = /plantnet/i.test(String(rec?.datasetName || "") + String(rec?.institutionCode || ""));
      const isEbird = /ebird|macaulay|cornell/i.test(String(rec?.datasetName || "") + String(rec?.publisher || ""));

      mediaList.forEach((m) => {
        if (!m || (m.type && m.type !== "StillImage")) return;
        const imgUrl = String(m.identifier || "").trim();
        if (!imgUrl || !/^https?:\/\//i.test(imgUrl)) return;
        // Skip legacy retired iDigBio image servers
        if (/idigbio\.org/i.test(imgUrl)) return;
        // Skip non-photo formats
        if (/\.(svg|pdf|tif|tiff)(\?|$)/i.test(imgUrl)) return;

        const inatId = extractInatPhotoIdFromUrl(imgUrl);
        if (inatId && !includeInatDupes) return; // avoid duplicating iNaturalist photos in blended mode

        let shortLabel = isMuseum ? "Museum · GBIF"
          : (isPlantNet ? "Pl@ntNet · GBIF"
          : (isEbird ? "eBird · GBIF"
          : (isObsOrg ? "Obs.org · GBIF" : "Field · GBIF")));

        const place = [rec.stateProvince, rec.countryCode].filter(Boolean).join(", ");
        const suffixBits = [];
        if (rec.lifeStage) suffixBits.push(rec.lifeStage.toLowerCase());
        if (rec.sex) suffixBits.push(rec.sex.toLowerCase());
        if (place) suffixBits.push(place);
        if (rec.institutionCode && !inatId) suffixBits.push(rec.institutionCode);

        out.push({
          url: imgUrl.replace(/^http:\/\//i, "https://"),
          fullUrl: imgUrl.replace(/^http:\/\//i, "https://"),
          label: shortLabel,
          source: "GBIF",
          sourceKey: "gbif",
          captionSuffix: suffixBits.length ? ` • ${suffixBits.join(" · ")}` : "",
          dedupeKey: inatId ? `inat-${inatId}` : imgUrl.split("?")[0].replace(/^http:\/\//i, "https://")
        });
      });
    });

    return out;
  }

  async function fetchWikipediaArticlePhotos(wikiUrl, sciName, commonName, filterKey = "all", conditionHint = "") {
    const candidates = [];
    if (wikiUrl && wikiUrl.includes("/wiki/")) {
      candidates.push(decodeURIComponent(wikiUrl.split("/wiki/")[1].split("#")[0]));
    }
    if (sciName) {
      candidates.push(sciName.trim());
      const parts = sciName.trim().split(/\s+/);
      if (parts.length >= 3) candidates.push(`${parts[0]} ${parts[1]}`);
    }
    if (commonName) candidates.push(commonName.trim());

    const uniqueTitles = [];
    const seenT = new Set();
    candidates.forEach((t) => {
      const k = t.toLowerCase().replace(/_/g, " ").trim();
      if (k && !seenT.has(k)) {
        seenT.add(k);
        uniqueTitles.push(t.replace(/\s+/g, "_"));
      }
    });

    const stageReMap = {
      adult: /\badult\b/i,
      subadult: /\b(subadult|immature|first.?year|second.?year|yearling)\b/i,
      juvenile: /\b(juvenile|young)\b/i,
      young: /\b(chick|fledgling|hatchling|nestling|duckling|gosling|owlet|tadpole|cub|pup|calf|kit|fawn|baby|seedling)\b/i,
      larva: /\b(larva|larvae|caterpillar|grub|instar)\b/i,
      pupa: /\b(pupa|chrysalis|cocoon)\b/i,
      nymph: /\bnymph\b/i,
      egg: /\b(egg|clutch|spawn)\b/i,
      male: /\bmale\b/i,
      female: /\bfemale\b/i,
      signs: new RegExp(`\\b(nest|track|footprint|scat|dropping|pellet|feather|shed|molt|shell|skull|bone|burrow|den|web|hive|mound|lodge|fossil|antler|gall|damage|chew${conditionHint && conditionHint !== "alive" ? `|${conditionHint.replace(/[^a-z]/gi, "")}` : ""})\\b`, "i"),
      tracks: /\b(track|tracks|footprint|pawprint|trail|slide|hoofprint)\b/i,
      scat: /\b(scat|dropping|droppings|pellet|feces|dung|frass|guano)\b/i,
      den: /\b(burrow|den|tunnel|hole|cavern)\b/i,
      nest: /\b(nest|lodge|dam|drey|eyrie|roost)\b/i,
      web: /\b(web|cocoon|hive|mound|comb)\b/i,
      shed: /\b(shed|molt|exuvia|exoskeleton|slough)\b/i,
      feather: /\b(feather|fur|hair|quill|plume)\b/i,
      bone: /\b(bone|skull|skeleton|antler|horn|shell|carapace|remains)\b/i,
      chew: /\b(chew|gnaw|rub|scratch|browse|damage|scrape)\b/i,
      gall: /\b(gall|leafmine|leaf mine)\b/i,
      fossil: /\b(fossil|petrified|prehistoric)\b/i,
      morph: /\b(morph|phase|variant|melanistic|leucistic|albino|piebald|erythristic|axanthic|xanthic|lutino|calico|chimera|gynandromorph|breed|subspecies|plumage|winter|breeding|color|colour|dark|light|rufous)\b/i,
      melanistic: /\b(melanistic|melanism|black morph|black phase|dark morph)\b/i,
      albino: /\b(albino|albinism)\b/i,
      leucistic: /\b(leucistic|leucism|white morph|pale morph)\b/i,
      piebald: /\b(piebald|pied|partial leucis)\b/i,
      erythristic: /\b(erythristic|erythrism|red morph|rufous|pink morph)\b/i,
      axanthic: /\b(axanthic|blue morph)\b/i,
      xanthic: /\b(xanthic|lutino|golden morph|yellow morph)\b/i,
      chimera: /\b(gynandromorph|chimera|calico|bilateral|mosaic)\b/i,
      seasonal: /\b(breeding|non-breeding|eclipse|winter|summer|molt|plumage)\b/i,
      subspecies: /\b(subspecies|hybrid|race|breed|variety|intergrade)\b/i
    };
    const filterRe = stageReMap[filterKey] || null;

    for (const title of uniqueTitles.slice(0, 3)) {
      try {
        const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title)}`);
        if (!res.ok) continue;
        const json = await res.json();
        const items = Array.isArray(json?.items) ? json.items : [];
        const photos = [];
        items.forEach((it) => {
          if (!it || it.type !== "image" || it.showInGallery === false) return;
          const fileTitle = String(it.title || "");
          if (/map|range|distribution|status|iucn|diagram|chart|graph|logo|icon|symbol|flag|coat_of_arms|cladogram|skeleton_diagram|wikimedia|commons-logo|sound|audio|ogg|svg/i.test(fileTitle)) return;
          const srcset = Array.isArray(it.srcset) ? it.srcset : [];
          let thumbUrl = srcset.find((s) => s.scale === "2x")?.src || srcset[0]?.src || "";
          if (thumbUrl.startsWith("//")) thumbUrl = `https:${thumbUrl}`;
          const fullUrl = thumbUrl.replace(/\/thumb\//, "/").replace(/\/[^/]+$/, "") || thumbUrl;
          if (!thumbUrl || /\.(svg|gif|tiff?)(\?|$)/i.test(thumbUrl)) return;

          const captionText = String(it.caption?.text || "").replace(/\s+/g, " ").trim();
          const matchText = `${fileTitle} ${captionText}`;
          const matchesStage = filterRe ? filterRe.test(matchText) : true;
          // Exclude negative matches when filtering a specific stage (avoid labeling females as males on Wikipedia!)
          if (filterKey === "male" && /\bfemale\b/i.test(matchText) && !/\bmale\b/i.test(matchText.replace(/female/gi, ""))) return;
          if (filterKey === "female" && !matchesStage) return;
          if (filterRe && filterKey !== "all" && !matchesStage) return;

          photos.push({
            url: thumbUrl,
            fullUrl: /^https?:\/\/upload\.wikimedia\.org\//i.test(fullUrl) && /\.(jpe?g|png|webp)$/i.test(fullUrl) ? fullUrl : thumbUrl,
            label: "Wikipedia",
            source: "Wikipedia",
            sourceKey: "wikipedia",
            captionSuffix: captionText ? ` • ${captionText.slice(0, 120)}` : "",
            dedupeKey: normalizeWikimediaDedupeKey(fileTitle || thumbUrl)
          });
        });
        if (photos.length) return photos;
        // If article existed but had no stage-specific matches, stop searching other titles only when filterKey === "all"
        if (filterKey === "all") break;
      } catch {
        // continue
      }
    }
    return [];
  }

  async function fetchOpenversePhotos(query, labelPrefix = "Openverse", page = 1) {
    const clean = String(query || "").trim();
    if (!clean || clean.length < 2) return [];
    if (Date.now() < openverseCooldownUntil) return [];

    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(clean)}&page_size=12&page=${page}&mature=false&size=medium,large`;
    const r = await fetchJsonFast(url, 3500);
    if (r.status === 429) {
      openverseCooldownUntil = Date.now() + 60000;
      return [];
    }
    if (!r.ok || !r.json) return [];
    const rows = Array.isArray(r.json?.results) ? r.json.results : [];
    return rows
      .map((r) => {
        const thumb = r.thumbnail || r.url;
        const full = r.url || thumb;
        if (!thumb || !/^https?:\/\//i.test(thumb)) return null;
        if (/map|chart|diagram|logo|icon|coat of arms|flag|stamp|coin|vector|clipart/i.test(r.title || "")) return null;
        const srcName = String(r.source || "openverse").toLowerCase();
        const niceSrc = srcName === "flickr" ? "Flickr"
          : (srcName === "smithsonian" ? "Smithsonian"
          : (srcName === "wikimedia" ? "Wikimedia"
          : (srcName === "nypl" ? "NYPL"
          : (srcName === "rawpixel" ? "Rawpixel" : labelPrefix))));
        return {
          url: thumb,
          fullUrl: full,
          label: niceSrc === labelPrefix ? labelPrefix : `${niceSrc} · OV`,
          source: niceSrc,
          sourceKey: srcName === "wikimedia" ? "wikimedia" : "openverse",
          captionSuffix: r.title ? ` • ${String(r.title).slice(0, 80)}${r.creator ? ` (${r.creator})` : ""}` : "",
          dedupeKey: srcName === "wikimedia" ? normalizeWikimediaDedupeKey(full) : `ov-${r.id || thumb.split("?")[0]}`
        };
      })
      .filter(Boolean);
  }

  function dedupeRefPhotos(list) {
    const seen = new Set();
    const out = [];
    (list || []).forEach((p) => {
      if (!p || !p.url) return;
      const k = p.dedupeKey || p.url.split("?")[0];
      if (!seen.has(k)) {
        seen.add(k);
        out.push(p);
      }
    });
    return out;
  }

  async function fetchCandidatePhotoGallery(candidate, filterKey = "all", { hintText = "", conditionHint = "", page = 1, sourceFilter = "all" } = {}) {
    const tabMeta = REF_VARIANT_TABS.find((t) => t.key === filterKey) || REF_VARIANT_TABS[0];
    const srcKey = sourceFilter || "all";
    const cacheKey = `v2|${(candidate.scientificName || candidate.commonName || "").toLowerCase()}|${filterKey}|${srcKey}|${conditionHint}|${page}|${hintText.slice(0, 40).toLowerCase()}`;
    if (refGalleryCache.has(cacheKey)) return refGalleryCache.get(cacheKey);

    const taxMeta = await resolveInatTaxonPhotos(candidate);
    const baseName = stripStageWordsFromQuery(String(candidate.commonName || "").replace(/\([^)]*\)/g, "")) || taxMeta.sciName || candidate.scientificName;
    const sciParts = String(taxMeta.sciName || candidate.scientificName || "").trim().split(/\s+/);
    const parentBinomial = sciParts.length >= 2 ? `${sciParts[0]} ${sciParts[1]}` : "";
    const labelShort = tabMeta.label.split("/")[0].trim();
    const isMutationTab = MUTATION_KEYS.has(filterKey);
    const isSignTab = SIGN_TAB_KEYS.has(filterKey);
    const stageQueryWord = filterKey === "all" ? ""
      : (filterKey === "larva" ? "caterpillar larva"
      : (filterKey === "pupa" ? "chrysalis pupa"
      : (filterKey === "signs" ? (conditionHint && conditionHint !== "alive" ? conditionHint : "track feather shed")
      : (tabMeta.wmQ ? tabMeta.wmQ
      : (filterKey === "morph" ? ([hintText, candidate.breedMorphDetail].join(" ").replace(/selected traits:/gi, "").trim().split(/\s+/).filter((w) => w.length > 2 && !/^(the|and|with|for|from|this|that|looks?|like)$/i.test(w)).slice(0, 3).join(" ") || "morph variant")
      : labelShort)))));

    const wmQuery = buildWikimediaQuery(baseName, filterKey, stageQueryWord || parentBinomial);
    const wmSciQuery = parentBinomial ? buildWikimediaQuery(parentBinomial, filterKey, stageQueryWord) : "";
    const genusName = sciParts.length >= 1 && sciParts[0].length > 2 ? sciParts[0] : "";
    const iaSignTerm = filterKey === "all" ? `"${baseName}"`
      : (filterKey === "tracks" ? `"${baseName}" (track OR footprint)`
      : (filterKey === "scat" ? `"${baseName}" (scat OR droppings OR pellet)`
      : (filterKey === "den" ? `"${baseName}" (burrow OR den)`
      : (filterKey === "nest" ? `"${baseName}" nest`
      : (filterKey === "bone" ? `"${baseName}" (skull OR skeleton OR bone)`
      : (filterKey === "fossil" ? `"${baseName}" fossil`
      : (filterKey === "feather" ? `"${baseName}" feather`
      : (filterKey === "shed" ? `"${baseName}" (shed OR molt)`
      : (filterKey === "egg" ? `"${baseName}" egg`
      : `"${baseName}" ${labelShort}`)))))))));
    const ovQuery = `${baseName} ${stageQueryWord}`.trim();

    let collected = [];
    let note = "";
    const notes = [];

    const fetchInatObs = async (termPair, labelText, grade = "research", textQ = "") => {
      if (!taxMeta.inatId) return [];
      let url = `https://api.inaturalist.org/v1/observations?taxon_id=${encodeURIComponent(taxMeta.inatId)}&photos=true&quality_grade=${encodeURIComponent(grade)}&order_by=votes&per_page=10&page=${page}`;
      if (termPair) {
        url += `&term_id=${encodeURIComponent(termPair[0])}&term_value_id=${encodeURIComponent(termPair[1])}`;
      }
      if (textQ) {
        url += `&q=${encodeURIComponent(textQ)}&search_on=description,tags`;
      }
      const r = await fetchJsonFast(url, 4500);
      if (!r.ok || !r.json) return [];
      const rows = [];
      (r.json.results || []).forEach((obs) => {
        const p = obs.photos?.[0];
        const item = normalizeInatPhoto(p, labelText);
        if (item) {
          item.captionSuffix = obs.place_guess ? ` • ${obs.place_guess}` : "";
          rows.push(item);
        }
      });
      return rows;
    };

    const getInatForTab = async () => {
      if (filterKey === "all") {
        const obs = await fetchInatObs(null, "iNaturalist", "research");
        let list = [...(page === 1 ? taxMeta.taxonPhotos : []), ...obs];
        if (list.length < 4) {
          const needs = await fetchInatObs(null, "Needs ID · iNat", "needs_id");
          list = [...list, ...needs];
        }
        // Automatically tuck up to 3 rare color-mutation photos right inside "All" so users spot variants immediately!
        if (page === 1 && taxMeta.inatId) {
          const mutPicks = await Promise.all([
            fetchInatObs(null, "Melanistic · iNat", "research", "melanistic"),
            fetchInatObs(null, "Albino · iNat", "research", "albino"),
            fetchInatObs(null, "Leucistic · iNat", "research", "leucistic"),
            fetchInatObs(null, "Piebald · iNat", "research", "piebald")
          ]);
          const mutTop = mutPicks.flatMap((arr) => arr.slice(0, 1)).slice(0, 3);
          if (mutTop.length) list = [...list.slice(0, 4), ...mutTop, ...list.slice(4)];
        }
        return list;
      }
      if (filterKey === "morph") {
        // Fan out across the top known mutation keywords on iNaturalist for this exact species!
        const mutQueries = [
          { q: "melanistic", label: "Melanistic · iNat" },
          { q: "albino", label: "Albino · iNat" },
          { q: "leucistic", label: "Leucistic · iNat" },
          { q: "piebald", label: "Piebald · iNat" },
          { q: "morph", label: "Morph · iNat" }
        ];
        const batches = await Promise.all(mutQueries.map((m) => fetchInatObs(null, m.label, "research", m.q)));
        return dedupeRefPhotos(batches.flat());
      }
      if (isMutationTab && tabMeta.inatQ) {
        let mutObs = await fetchInatObs(null, `${labelShort} · iNat`, "research", tabMeta.inatQ);
        if (mutObs.length < 3) {
          const needs = await fetchInatObs(null, `${labelShort} · Needs ID`, "needs_id", tabMeta.inatQ);
          mutObs = [...mutObs, ...needs];
        }
        // Check alternate common spelling for calico/chimera
        if (filterKey === "chimera" && mutObs.length < 3) {
          const extra = await fetchInatObs(null, "Chimera · iNat", "research", "chimera");
          mutObs = [...mutObs, ...extra];
        }
        if (filterKey === "xanthic" && mutObs.length < 3) {
          const extra = await fetchInatObs(null, "Lutino · iNat", "research", "lutino");
          mutObs = [...mutObs, ...extra];
        }
        return mutObs;
      }
      let termPair = tabMeta.term;
      if (filterKey === "signs" && conditionHint && SIGN_CONDITION_TO_TERM[conditionHint]) {
        termPair = [22, SIGN_CONDITION_TO_TERM[conditionHint]];
      }
      // For specific sign tabs, run annotation + keyword queries IN PARALLEL (2× faster, never 4 sequential waits!)
      if (isSignTab && filterKey !== "signs") {
        const tasks = [];
        if (termPair) tasks.push(fetchInatObs(termPair, `${labelShort} · iNat`, "research", ""));
        if (tabMeta.inatQ) tasks.push(fetchInatObs(null, `${labelShort} · iNat`, "research", tabMeta.inatQ));
        if (termPair) tasks.push(fetchInatObs(termPair, `${labelShort} · Needs ID`, "needs_id", ""));
        const batches = await Promise.all(tasks);
        return dedupeRefPhotos(batches.flat());
      }
      if (filterKey === "subadult" || filterKey === "young") {
        const kwList = filterKey === "young"
          ? ["chick", "fledgling", "hatchling", "duckling", "fawn", "cub", "pup", "tadpole", "young", "baby"]
          : ["subadult", "immature", "yearling"];
        const primary = await fetchInatObs(null, `${labelShort} · iNat`, "research", kwList[0]);
        let list = primary;
        if (list.length < 4) {
          const extras = await Promise.all(kwList.slice(1, 5).map((k) => fetchInatObs(null, `${labelShort} · iNat`, "research", k)));
          list = dedupeRefPhotos([...list, ...extras.flat()]);
        }
        if (list.length < 4 && filterKey === "young") {
          const juvObs = await fetchInatObs([1, 8], "Juvenile · iNat", "research");
          list = dedupeRefPhotos([...list, ...juvObs]);
        }
        return list;
      }
      if (filterKey === "male" || filterKey === "female") {
        let obs = await fetchInatObs(tabMeta.term, `${labelShort} · iNat`, "research");
        if (obs.length < 4) {
          const byKw = await fetchInatObs(null, `${labelShort} · iNat`, "research", tabMeta.inatQ);
          obs = dedupeRefPhotos([...obs, ...byKw]);
        }
        if (obs.length < 4) {
          const needs = await fetchInatObs(tabMeta.term, `${labelShort} · Needs ID`, "needs_id");
          obs = dedupeRefPhotos([...obs, ...needs]);
        }
        return obs;
      }
      let obs = await fetchInatObs(termPair, `${labelShort} · iNat`, "research");
      if (!obs.length && tabMeta.altTerm) {
        obs = await fetchInatObs(tabMeta.altTerm, `${labelShort} · iNat`, "research");
      }
      if (obs.length < 4) {
        const needs = await fetchInatObs(termPair, `${labelShort} · Needs ID`, "needs_id");
        obs = [...obs, ...needs];
      }
      return obs;
    };

    if (srcKey === "inat") {
      collected = dedupeRefPhotos(await getInatForTab());
      if (!collected.length && page === 1 && filterKey !== "all") {
        const fallbackObs = await fetchInatObs(null, "General · iNat", "research");
        collected = dedupeRefPhotos([...taxMeta.taxonPhotos, ...fallbackObs]);
        notes.push(`No iNaturalist photos tagged "${tabMeta.label}" — showing general iNat photos.`);
      }
    } else if (srcKey === "gbif") {
      collected = dedupeRefPhotos(await fetchGbifMediaPhotos(taxMeta.sciName || candidate.scientificName, baseName, filterKey, { conditionHint, page, includeInatDupes: true }));
    } else if (srcKey === "wikipedia") {
      collected = dedupeRefPhotos(page === 1 ? await fetchWikipediaArticlePhotos(taxMeta.wikiUrl, taxMeta.sciName || candidate.scientificName, baseName, filterKey, conditionHint) : []);
      if (!collected.length && page === 1 && filterKey !== "all") {
        collected = dedupeRefPhotos(await fetchWikipediaArticlePhotos(taxMeta.wikiUrl, taxMeta.sciName || candidate.scientificName, baseName, "all", conditionHint));
        if (collected.length) notes.push(`No Wikipedia caption tagged "${tabMeta.label}" — showing full Wikipedia article gallery.`);
      }
    } else if (srcKey === "wikimedia") {
      collected = dedupeRefPhotos(await fetchWikimediaVariantPhotos(wmQuery, filterKey === "morph" ? "Morph · Wiki" : (filterKey === "all" ? "Wikimedia" : `${labelShort} · Wiki`), page));
      if (collected.length < 4 && wmSciQuery && wmSciQuery !== wmQuery) {
        const wmSci = await fetchWikimediaVariantPhotos(wmSciQuery, `${labelShort} · Wiki`, page);
        collected = dedupeRefPhotos([...collected, ...wmSci]);
      }
      if (collected.length < 4 && filterKey === "morph" && parentBinomial) {
        const wm2 = await fetchWikimediaVariantPhotos(`${parentBinomial} morph variant`, "Morph · Wiki", page);
        collected = dedupeRefPhotos([...collected, ...wm2]);
      }
      if (collected.length < 2 && isSignTab && genusName && page === 1) {
        const wmGenus = await fetchWikimediaVariantPhotos(buildWikimediaQuery(genusName, filterKey), `Genus ${labelShort}`, page);
        collected = dedupeRefPhotos([...collected, ...wmGenus]);
        if (wmGenus.length) notes.push(`Showing related ${genusName} genus sign photos for reference.`);
      }
    } else if (srcKey === "archive") {
      collected = dedupeRefPhotos(await fetchArchiveOrgPhotos(iaSignTerm, isSignTab ? `${labelShort} · IA` : "Archive.org", page));
      if (collected.length < 3 && genusName && isSignTab && page === 1) {
        const iaGen = await fetchArchiveOrgPhotos(`"${genusName}" ${labelShort}`, `Genus · IA`, page);
        collected = dedupeRefPhotos([...collected, ...iaGen]);
        if (iaGen.length) notes.push(`Added related ${genusName} Archive.org images.`);
      }
    } else if (srcKey === "openverse") {
      if (Date.now() < openverseCooldownUntil) {
        notes.push("Openverse rate limit reached — wait ~1 minute or use another source tab.");
      } else {
        collected = dedupeRefPhotos(await fetchOpenversePhotos(ovQuery, "Openverse", page));
        if (!collected.length && page === 1 && stageQueryWord) {
          collected = dedupeRefPhotos(await fetchOpenversePhotos(baseName, "Openverse", page));
          if (collected.length) notes.push(`Broadened Flickr/Openverse search to "${baseName}".`);
        }
      }
    } else {
      // ALL SOURCES MODE: query iNaturalist + GBIF + Wikipedia + Wikimedia (+ Archive.org on Signs/Fossils/Bones!) in parallel!
      const useIaNow = isSignTab || filterKey === "fossil" || filterKey === "bone" || filterKey === "egg";
      const [inatRes, gbifRes, wikiRes, wmRes, iaRes] = await Promise.all([
        getInatForTab(),
        fetchGbifMediaPhotos(taxMeta.sciName || candidate.scientificName, baseName, filterKey, { conditionHint, page, includeInatDupes: false }),
        page === 1 ? fetchWikipediaArticlePhotos(taxMeta.wikiUrl, taxMeta.sciName || candidate.scientificName, baseName, filterKey, conditionHint) : Promise.resolve([]),
        fetchWikimediaVariantPhotos(wmQuery, filterKey === "morph" ? "Morph · Wiki" : (filterKey === "all" ? "Wikimedia" : `${labelShort} · Wiki`), page),
        useIaNow ? fetchArchiveOrgPhotos(iaSignTerm, `${labelShort} · IA`, page) : Promise.resolve([])
      ]);

      // Interleave/group nicely so users immediately see variety across databases!
      const blended = [...inatRes.slice(0, 6), ...wikiRes.slice(0, 4), ...gbifRes.slice(0, 6), ...wmRes.slice(0, 6), ...iaRes.slice(0, 4), ...inatRes.slice(6), ...wikiRes.slice(4), ...gbifRes.slice(6), ...wmRes.slice(6), ...iaRes.slice(4)];
      collected = dedupeRefPhotos(blended);

      // For sparse sign tabs, run ONE single parallel fallback wave (never duplicate Openverse calls!)
      let ranOpenverse = false;
      if (isSignTab && collected.length < 4 && page === 1) {
        const extraPromises = [];
        if (wmSciQuery && wmSciQuery !== wmQuery) extraPromises.push(fetchWikimediaVariantPhotos(wmSciQuery, `${labelShort} · Wiki`, page));
        extraPromises.push(fetchOpenversePhotos(`${baseName} ${labelShort}`, `${labelShort} · OV`, page));
        ranOpenverse = true;
        if (genusName) extraPromises.push(fetchWikimediaVariantPhotos(buildWikimediaQuery(genusName, filterKey), `Genus ${labelShort}`, page));
        const extraBatches = await Promise.all(extraPromises);
        const added = dedupeRefPhotos(extraBatches.flat());
        if (added.length) {
          collected = dedupeRefPhotos([...collected, ...added]);
          if (added.some((x) => String(x.label || "").startsWith("Genus "))) {
            notes.push(`Added related ${genusName} genus sign examples where exact-species photos are scarce.`);
          }
        }
      }

      // Auto-supplement with Openverse (Flickr / Smithsonian / Museums) when scarce — skip if we just queried it!
      if (!ranOpenverse && (collected.length < 6 || (isMutationTab && collected.length < 10))) {
        const ovRes = await fetchOpenversePhotos(ovQuery, isMutationTab ? `${labelShort} · OV` : "Openverse", page);
        collected = dedupeRefPhotos([...collected, ...ovRes]);
      }

      if (!collected.length && page === 1) {
        if (isMutationTab && filterKey !== "morph") {
          notes.push(`No verified "${tabMeta.label}" photos found for this exact species yet — try Morphs & Mutations or All.`);
        } else if (isSignTab) {
          notes.push(`No "${tabMeta.label}" photos found across 6 sources yet — try All Signs or another source pill.`);
        } else {
          const [fallbackObs, fallbackWiki] = await Promise.all([
            fetchInatObs(null, "General · iNat", "research"),
            fetchWikipediaArticlePhotos(taxMeta.wikiUrl, taxMeta.sciName || candidate.scientificName, baseName, "all", "")
          ]);
          collected = dedupeRefPhotos([...taxMeta.taxonPhotos, ...fallbackWiki, ...fallbackObs]);
          notes.push(`No photos matched "${tabMeta.label}" across sources — showing general species photos instead.`);
        }
      }
    }

    note = notes.join(" ");
    const sourceCounts = {};
    collected.forEach((p) => {
      const s = p.sourceKey || "other";
      sourceCounts[s] = (sourceCounts[s] || 0) + 1;
    });

    const result = {
      photos: collected,
      note,
      sourceCounts,
      hasMore: page < 4 && srcKey !== "wikipedia" && (collected.length >= 4 || srcKey === "all")
    };
    refGalleryCache.set(cacheKey, result);
    return result;
  }

  function mountReferenceGallery(containerEl, candidate, {
    defaultFilter = "all",
    matchedFilter = "",
    hintText = "",
    conditionHint = "",
    onMainPhoto = null
  } = {}) {
    if (!containerEl || !candidate) return;
    let activeFilter = defaultFilter || "all";
    let activeSource = "all";
    let currentPage = 1;
    let loadedPhotos = [];
    let reqSeq = 0;

    const captionBase = `${candidate.commonName || ""}${candidate.scientificName ? ` (${candidate.scientificName})` : ""}`;

    containerEl.innerHTML = `
      <div class="ref-gallery-box">
        <div class="ref-gallery-tabs" role="tablist" aria-label="Reference photo variants">
          ${REF_VARIANT_TABS.map((t) => {
            const isMatch = matchedFilter && t.key === matchedFilter && matchedFilter !== "all";
            const isAct = t.key === activeFilter;
            return `<button type="button" class="ref-tab-btn ${t.isMutation ? "is-mutation" : ""} ${t.isSign ? "is-sign" : ""} ${isMatch ? "matched" : ""} ${isAct ? "active" : ""}" data-ref-tab="${t.key}" title="${isMatch ? "Auto-matched to predicted/searched variant" : `Show ${t.label} photos`}">${isMatch ? "★ " : ""}${escapeHtml(t.label)}</button>`;
          }).join("")}
        </div>
        <div class="ref-source-bar" role="tablist" aria-label="Picture sources">
          <span class="ref-source-label">Sources:</span>
          ${REF_SOURCE_TABS.map((s) => `<button type="button" class="ref-source-btn ${s.key === activeSource ? "active" : ""}" data-ref-src="${s.key}" title="Filter or load from ${escapeHtml(s.label)}">${escapeHtml(s.label)}</button>`).join("")}
        </div>
        <div class="ref-gallery-status" data-ref-status>Loading reference photos from iNaturalist, GBIF, Wikipedia &amp; Wikimedia...</div>
        <div class="ref-gallery-strip" data-ref-strip>
          <div class="ref-loading-skel"></div>
          <div class="ref-loading-skel"></div>
          <div class="ref-loading-skel"></div>
          <div class="ref-loading-skel"></div>
        </div>
      </div>
    `;

    const statusEl = containerEl.querySelector("[data-ref-status]");
    const stripEl = containerEl.querySelector("[data-ref-strip]");

    const renderStrip = (hasMore, note) => {
      const tabLabel = (REF_VARIANT_TABS.find((t) => t.key === activeFilter)?.label) || "All";
      const srcLabel = (REF_SOURCE_TABS.find((s) => s.key === activeSource)?.label) || "All Sources";
      if (!loadedPhotos.length) {
        statusEl.textContent = note || `No "${tabLabel}" photos from ${srcLabel} — try another source or tab.`;
        stripEl.innerHTML = `<div style="font-size:0.75rem;color:var(--text-muted);padding:0.5rem;">Try switching sources (e.g. <strong>Flickr / Openverse</strong> or <strong>GBIF / Museums</strong>) or selecting <strong>All</strong>.</div>`;
        return;
      }

      const presentSources = Array.from(new Set(loadedPhotos.map((p) => p.source).filter(Boolean)));
      const srcSummary = presentSources.length ? ` • ${presentSources.slice(0, 4).join(", ")}${presentSources.length > 4 ? ` +${presentSources.length - 4}` : ""}` : "";
      statusEl.textContent = note
        ? `${note} (${loadedPhotos.length} photos${srcSummary})`
        : `${loadedPhotos.length} ${tabLabel} photo${loadedPhotos.length === 1 ? "" : "s"}${srcSummary} — click any to zoom`;

      const galleryItems = loadedPhotos.map((p) => ({
        url: p.url,
        fullUrl: p.fullUrl || p.url,
        caption: `${captionBase} — ${p.label}${p.captionSuffix || ""}`
      }));

      stripEl.innerHTML = loadedPhotos.map((p, i) => `
        <button type="button" class="ref-photo-tile" data-ref-tile-idx="${i}" title="Click to zoom (${escapeHtml(p.source || p.label)} · ${escapeHtml(p.label)})">
          <img src="${escapeHtml(p.url)}" alt="${escapeHtml(captionBase)} ${escapeHtml(p.label)}" loading="lazy" onerror="this.closest('.ref-photo-tile')?.remove();" />
          <span class="ref-photo-tile-tag">${escapeHtml(p.label)}</span>
        </button>
      `).join("") + (hasMore ? `
        <button type="button" class="ref-more-btn" data-ref-load-more title="Load more photos across sources">
          <span style="font-size:1.1rem;line-height:1;">+</span>
          <span>More</span>
        </button>
      ` : "") + (activeSource === "all" && !presentSources.includes("Flickr") && !presentSources.includes("Smithsonian") && !presentSources.includes("Openverse") ? `
        <button type="button" class="ref-more-btn" data-ref-try-ov title="Search Flickr, Smithsonian & Openverse for more photos" style="border-color:rgba(16,185,129,0.45);color:#6ee7b7;">
          <span style="font-size:0.85rem;line-height:1;">+OV</span>
          <span>Flickr/OV</span>
        </button>
      ` : "");

      stripEl.querySelectorAll("[data-ref-tile-idx]").forEach((tile) => {
        tile.addEventListener("click", () => {
          openLightboxGallery(galleryItems, Number(tile.dataset.refTileIdx));
        });
      });

      const moreBtn = stripEl.querySelector("[data-ref-load-more]");
      if (moreBtn) {
        moreBtn.addEventListener("click", () => load(activeFilter, activeSource, currentPage + 1, true));
      }
      const ovBtn = stripEl.querySelector("[data-ref-try-ov]");
      if (ovBtn) {
        ovBtn.addEventListener("click", () => load(activeFilter, "openverse", 1, false));
      }
    };

    const load = async (filterKey, sourceKey, page, append) => {
      const seq = ++reqSeq;
      activeFilter = filterKey;
      activeSource = sourceKey;
      currentPage = page;

      containerEl.querySelectorAll("[data-ref-tab]").forEach((b) => {
        b.classList.toggle("active", b.dataset.refTab === activeFilter);
      });
      containerEl.querySelectorAll("[data-ref-src]").forEach((b) => {
        b.classList.toggle("active", b.dataset.refSrc === activeSource);
      });

      const tabLabel = REF_VARIANT_TABS.find((t) => t.key === activeFilter)?.label || "";
      const srcLabel = REF_SOURCE_TABS.find((s) => s.key === activeSource)?.label || "All Sources";
      if (!append) {
        loadedPhotos = [];
        statusEl.textContent = `Loading ${tabLabel} photos (${srcLabel})...`;
        stripEl.innerHTML = `<div class="ref-loading-skel"></div><div class="ref-loading-skel"></div><div class="ref-loading-skel"></div><div class="ref-loading-skel"></div>`;
      } else {
        statusEl.textContent = `Loading more ${srcLabel} photos...`;
      }

      let res = { photos: [], note: "Could not load photos right now — try another source or retry.", hasMore: false };
      try {
        res = await fetchCandidatePhotoGallery(candidate, filterKey, { hintText, conditionHint, page, sourceFilter: sourceKey });
      } catch {
        // graceful fallback so strip never hangs on "Loading..."
      }
      if (seq !== reqSeq) return;

      loadedPhotos = append ? dedupeRefPhotos([...loadedPhotos, ...res.photos]) : res.photos;
      if (!append && loadedPhotos[0] && typeof onMainPhoto === "function") {
        onMainPhoto(loadedPhotos[0]);
      }
      renderStrip(res.hasMore, res.note);
    };

    containerEl.querySelectorAll("[data-ref-tab]").forEach((btn) => {
      btn.addEventListener("click", () => load(btn.dataset.refTab, activeSource, 1, false));
    });
    containerEl.querySelectorAll("[data-ref-src]").forEach((btn) => {
      btn.addEventListener("click", () => load(activeFilter, btn.dataset.refSrc, 1, false));
    });

    load(activeFilter, activeSource, 1, false);
  }

  async function fetchOnlineReferencePhoto(candidate) {
    const res = await fetchCandidatePhotoGallery(candidate, "all", { page: 1 });
    return res.photos?.[0] || null;
  }

  // ---------- Multi-Source Wildlife Sound Examples Engine ----------
  const refSoundCache = new Map();

  const SOUND_TYPE_TABS = [
    { key: "all", label: "All Sounds" },
    { key: "song", label: "Song / Chorus" },
    { key: "call", label: "Call / Contact" },
    { key: "alarm", label: "Alarm / Warning" },
    { key: "mating", label: "Mating / Display" },
    { key: "mechanical", label: "Drumming / Mech." },
    { key: "juvenile", label: "Juvenile / Begging" },
    { key: "other", label: "Other" }
  ];

  const SOUND_SOURCE_TABS = [
    { key: "all", label: "All Sources" },
    { key: "inat", label: "iNaturalist" },
    { key: "gbif", label: "GBIF / Xeno-canto" },
    { key: "wikipedia", label: "Wikipedia" },
    { key: "wikimedia", label: "Wikimedia" }
  ];

  function classifyWildlifeSound(text) {
    const t = String(text || "").toLowerCase();
    if (/\b(alarm|warning|distress|mobbing|scold|hiss|rattle|growl|snarl|defense|defensive|threat|panic|aggression)\b/.test(t)) return "alarm";
    if (/\b(juvenile|chick|begging|fledgling|nestling|pup|kit|calf|young|infant|hatchling|baby)\b/.test(t)) return "juvenile";
    if (/\b(drum|drumming|wing|tail|snap|bill.?clap|clack|thump|flutter|winnow|buzz.*wing|stridulat.*mech|rasp)\b/.test(t)) return "mechanical";
    if (/\b(mating|courtship|breeding|display|duet|booming|lek|advertisement|nuptial|spawn)\b/.test(t)) return "mating";
    if (/\b(song|sing|singing|chorus|trill|dawn|serenade|warble|melody)\b/.test(t)) return "song";
    if (/\b(call|calling|contact|flight|chirp|whistle|hoot|bark|peep|squawk|quack|croak|ribbit|buzz|squeak|cry|scream|yelp|howl|mew|purr|grunt|snort|click)\b/.test(t)) return "call";
    return "other";
  }

  function soundTypeDisplayLabel(typeKey) {
    const found = SOUND_TYPE_TABS.find((t) => t.key === typeKey);
    return found ? found.label.split("/")[0].trim() : "Sound";
  }

  function cleanAudioTitle(raw, fallback) {
    let s = String(raw || "").trim();
    // Strip raw JSON metadata strings returned by some GBIF providers (e.g. {"evidenceOfPresence":"organism"})
    if ((s.startsWith("{") && s.endsWith("}")) || (s.startsWith("[") && s.endsWith("]")) || /"evidenceOfPresence"|"scientificName"|"occurrenceID"/i.test(s)) {
      s = "";
    }
    return String(s || fallback || "Field Recording")
      .replace(/^File:/i, "")
      .replace(/\.(ogg|oga|mp3|wav|m4a|flac|webm|opus)$/i, "")
      .replace(/[_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 110);
  }

  function dedupeRefSounds(list) {
    const seen = new Set();
    const out = [];
    (list || []).forEach((s) => {
      if (!s || !s.url) return;
      const k = s.dedupeKey || s.url.split("?")[0].toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        out.push(s);
      }
    });
    return out;
  }

  const NON_ANIMAL_AUDIO_RE = /\b(pronunciations?|spoken(?:[_\s-]+wikipedia|[_\s-]+article)?|lingua[_\s-]*libre|audiobook|podcast|lecture|interview|symphony|sonata|concerto|orchestra|piano|guitar|violin|flute|trumpet|saxophone|drum[_\s-]?beat|remix|karaoke|soundtrack|anthem|choir|chorale|opera|speech|sermon|reading|chapter|episode|narrat(?:or|ed|ion)|ipa[_\s-]|phonetic|vowel|consonant|syllable|accent)\b|(?:^|\/)(?:ll-q\d+|en-(?:us|uk|au|ca|gb|nz|ie)|(?:de|fr|es|it|nl|pl|ru|pt|sv|no|da|fi|ja|zh|ko|ar|he|hi|cs|hu|ro|tr|el|uk)-[a-z]{2,})/i;

  function getExpectedBinomial(sciName) {
    const parts = String(sciName || "").trim().toLowerCase().replace(/[^a-z\s-]/g, " ").split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : "";
  }

  function isNonAnimalAudio(title, descOrCap = "", categories = "") {
    const cleanTitle = String(title || "").replace(/^File:/i, "").trim();
    const blob = `${cleanTitle} ${descOrCap || ""} ${categories || ""}`;
    if (NON_ANIMAL_AUDIO_RE.test(cleanTitle)) return true;
    if (/\b(spoken articles?|spoken wikipedia|pronunciation files?|english pronunciation|audio pronunciations?|music by|classical music|folk music|songs about|human speech)\b/i.test(blob)) return true;
    if (/^(?:en|fr|de|es|it|nl|pt|ru|pl|sv|ja|zh)[_\s-]+.+\.(?:ogg|oga|mp3|wav)$/i.test(cleanTitle)) {
      // Allow only if explicitly marked as a field recording / call / song of the species
      if (!/\b(call|song|bird|frog|owl|toad|cricket|cicada|mammal|recording|xeno.?canto|macaulay|vocal)\b/i.test(blob)) return true;
    }
    return false;
  }

  function matchesSpeciesStrictly(candidateText, sciName, commonName) {
    const norm = String(candidateText || "")
      .replace(/^File:/i, "")
      .replace(/[_.-]+/g, " ")
      .replace(/\s+/g, " ")
      .toLowerCase();
    if (!norm) return false;

    const binomial = getExpectedBinomial(sciName);
    if (binomial) {
      const reSci = new RegExp(`\\b${binomial.replace(/\s+/g, "\\s+")}\\b`, "i");
      if (reSci.test(norm)) return true;
    }

    const commonClean = stripStageWordsFromQuery(String(commonName || "").replace(/\([^)]*\)/g, ""))
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    // Require a multi-word common name to avoid ambiguous single words (e.g. "cardinal", "bass", "robin", "mullet")
    if (commonClean && commonClean.split(/\s+/).length >= 2) {
      const escaped = commonClean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(norm)) return true;
    }
    return false;
  }

  function matchesRecordBinomial(recSciName, expectedSci) {
    const expBin = getExpectedBinomial(expectedSci);
    if (!expBin) return true; // no expected binomial to verify against
    const recBin = getExpectedBinomial(recSciName);
    return Boolean(recBin && recBin === expBin);
  }

  async function fetchInatSounds(taxonId, expectedSci = "", page = 1) {
    if (!taxonId) return [];
    const expBin = getExpectedBinomial(expectedSci);
    // Strict Research-Grade ONLY so every clip is community-verified as this exact species!
    const url = `https://api.inaturalist.org/v1/observations?taxon_id=${encodeURIComponent(taxonId)}&sounds=true&quality_grade=research&order_by=votes&per_page=18&page=${page}`;
    try {
      const res = await fetch(url);
      if (!res.ok) return [];
      const json = await res.json();
      const rows = [];
      (json.results || []).forEach((obs) => {
        // Reject higher-taxon observations (genus/family) or mismatched species
        const obsRank = String(obs.taxon?.rank || "").toLowerCase();
        if (obsRank && !["species", "subspecies", "variety", "form", "hybrid"].includes(obsRank)) return;
        if (expBin && !matchesRecordBinomial(obs.taxon?.name || "", expBin)) return;

        const sounds = Array.isArray(obs.sounds) ? obs.sounds : [];
        const desc = String(obs.description || "").replace(/\s+/g, " ").trim();
        const place = obs.place_guess ? String(obs.place_guess).trim() : "";
        const date = obs.observed_on || "";
        const obsSpecies = obs.taxon?.preferred_common_name || obs.taxon?.name || obs.species_guess || "Wildlife Recording";
        const noteHint = [desc, obsSpecies].filter(Boolean).join(" ");
        sounds.forEach((snd) => {
          const rawUrl = String(snd?.file_url || "").trim();
          if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return;
          const cleanUrl = rawUrl.replace(/^http:\/\//i, "https://");
          const soundType = classifyWildlifeSound(noteHint);
          const titleBits = [];
          if (desc) titleBits.push(`${obsSpecies}: ${desc.slice(0, 65)}`);
          else titleBits.push(obsSpecies);
          if (place) titleBits.push(place);
          rows.push({
            url: cleanUrl,
            pageUrl: obs.uri || (obs.id ? `https://www.inaturalist.org/observations/${obs.id}` : ""),
            title: titleBits.join(" — "),
            meta: ["Verified Research Grade", date, obs.user?.login ? `by ${obs.user.login}` : ""].filter(Boolean).join(" • "),
            soundType,
            source: "iNaturalist",
            sourceKey: "inat",
            verified: true,
            dedupeKey: snd.id ? `inat-snd-${snd.id}` : cleanUrl.split("?")[0].toLowerCase()
          });
        });
      });
      return rows;
    } catch {
      return [];
    }
  }

  async function fetchGbifSounds(sciName, commonName, page = 1) {
    const expBin = getExpectedBinomial(sciName);
    // Require a scientific binomial for strict GBIF sound matching (never loose q= text search!)
    if (!expBin) return [];
    const limit = 20;
    const offset = Math.max(0, (page - 1) * limit);
    const params = new URLSearchParams({
      mediaType: "Sound",
      scientificName: sciName.trim(),
      limit: String(limit),
      offset: String(offset)
    });

    try {
      const res = await fetch(`https://api.gbif.org/v1/occurrence/search?${params.toString()}`);
      if (!res.ok) return [];
      const json = await res.json();
      const results = Array.isArray(json?.results) ? json.results : [];
      const out = [];
      results.forEach((rec) => {
        // Strictly reject genus/family records or non-matching species
        const rank = String(rec?.taxonRank || "").toUpperCase();
        if (rank && !["SPECIES", "SUBSPECIES", "VARIETY", "FORM"].includes(rank)) return;
        const recSci = rec?.species || rec?.scientificName || "";
        if (!matchesRecordBinomial(recSci, expBin)) return;

        const media = Array.isArray(rec?.media) ? rec.media : [];
        const place = [rec.stateProvince, rec.countryCode].filter(Boolean).join(", ");
        const remarks = String(rec.occurrenceRemarks || rec.eventRemarks || rec.dynamicProperties || "").trim();
        const isXeno = /xeno-canto/i.test(JSON.stringify(media) + String(rec.publisher || "") + String(rec.datasetName || ""));

        media.forEach((m) => {
          if (!m || (m.type && !/sound|audio/i.test(m.type))) return;
          const rawUrl = String(m.identifier || "").trim();
          if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return;
          if (/idigbio\.org|\.(pdf|html?|jpe?g|png|webp|gif|svg)(\?|$)/i.test(rawUrl)) return;
          const cleanUrl = rawUrl.replace(/^http:\/\//i, "https://");
          const xcMatch = cleanUrl.match(/xeno-canto\.org\/(\d+)/i);
          const desc = [m.title, m.description, remarks].filter(Boolean).join(" ").trim();
          if (isNonAnimalAudio(m.title || "", desc)) return;

          const soundType = classifyWildlifeSound(desc);
          const srcName = isXeno || xcMatch ? "Xeno-canto · GBIF" : "GBIF";
          out.push({
            url: cleanUrl,
            pageUrl: String(m.references || (xcMatch ? `https://www.xeno-canto.org/${xcMatch[1]}` : (rec.key ? `https://www.gbif.org/occurrence/${rec.key}` : ""))),
            title: cleanAudioTitle(m.title || remarks || `${commonName || expBin}${place ? ` — ${place}` : ""}`),
            meta: ["Verified Species Match", place, m.creator || rec.recordedBy || "", rec.year || ""].filter(Boolean).join(" • "),
            soundType,
            source: srcName,
            sourceKey: "gbif",
            verified: true,
            dedupeKey: xcMatch ? `xc-${xcMatch[1]}` : cleanUrl.split("?")[0].toLowerCase()
          });
        });
      });
      return out;
    } catch {
      return [];
    }
  }

  async function fetchWikipediaArticleSounds(wikiUrl, sciName, commonName) {
    const candidates = [];
    if (wikiUrl && wikiUrl.includes("/wiki/")) {
      candidates.push(decodeURIComponent(wikiUrl.split("/wiki/")[1].split("#")[0]));
    }
    if (sciName) {
      candidates.push(sciName.trim());
      const parts = sciName.trim().split(/\s+/);
      if (parts.length >= 3) candidates.push(`${parts[0]} ${parts[1]}`);
    }
    if (commonName && commonName.trim().split(/\s+/).length >= 2) {
      candidates.push(commonName.trim());
    }

    const seenT = new Set();
    const titles = [];
    candidates.forEach((t) => {
      const k = t.toLowerCase().replace(/_/g, " ").trim();
      if (k && !seenT.has(k)) {
        seenT.add(k);
        titles.push(t.replace(/\s+/g, "_"));
      }
    });

    for (const title of titles.slice(0, 3)) {
      try {
        const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title)}`);
        if (!res.ok) continue;
        const json = await res.json();
        const items = Array.isArray(json?.items) ? json.items : [];
        const out = [];
        items.forEach((it) => {
          if (!it || it.type !== "audio") return;
          const fileTitle = String(it.title || "");
          const cap = String(it.caption?.text || "").replace(/\s+/g, " ").trim();
          // Strictly drop spoken Wikipedia articles, pronunciations & non-animal audio!
          if (isNonAnimalAudio(fileTitle, cap)) return;
          const srcs = Array.isArray(it.original) ? it.original : (it.original ? [it.original] : []);
          let audioUrl = srcs[0]?.source || (it.srcset?.[0]?.src) || "";
          if (!audioUrl && fileTitle) {
            audioUrl = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileTitle.replace(/^File:/i, ""))}`;
          }
          if (audioUrl.startsWith("//")) audioUrl = `https:${audioUrl}`;
          if (!audioUrl) return;
          const soundType = classifyWildlifeSound(`${fileTitle} ${cap}`);
          out.push({
            url: audioUrl,
            pageUrl: fileTitle ? `https://commons.wikimedia.org/wiki/${encodeURIComponent(fileTitle.replace(/\s+/g, "_"))}` : "",
            title: cleanAudioTitle(fileTitle, cap || "Wikipedia Audio"),
            meta: ["Verified Page Audio", cap ? cap.slice(0, 100) : "From species Wikipedia article"].join(" • "),
            soundType,
            source: "Wikipedia",
            sourceKey: "wikipedia",
            verified: true,
            dedupeKey: `wmaud-${fileTitle.replace(/^File:/i, "").replace(/\s+/g, "_").toLowerCase()}`
          });
        });
        if (out.length) return out;
      } catch {
        // continue
      }
    }
    return [];
  }

  async function fetchWikimediaSounds(query, sciName = "", commonName = "", page = 1) {
    const expBin = getExpectedBinomial(sciName);
    const commonClean = stripStageWordsFromQuery(String(commonName || "").replace(/\([^)]*\)/g, ""));
    // Never search Wikimedia Commons with a single ambiguous word (e.g. "Robin", "Bass", "Cardinal")
    const effectiveQuery = expBin || (commonClean.split(/\s+/).length >= 2 ? commonClean : String(query || "").trim());
    if (!effectiveQuery || (!expBin && effectiveQuery.split(/\s+/).length < 2)) return [];

    const offset = Math.max(0, (page - 1) * 12);
    const search = `"${effectiveQuery}" filetype:audio`;
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=14&gsroffset=${offset}&gsrsearch=${encodeURIComponent(search)}&prop=imageinfo&iiprop=url|mime|size|extmetadata&format=json&origin=*`;
    try {
      const res = await fetch(url);
      if (!res.ok) return [];
      const json = await res.json();
      const pages = Object.values(json?.query?.pages || {});
      return pages
        .map((pg) => {
          const ii = pg?.imageinfo?.[0];
          if (!ii || !/^audio\/|application\/ogg/i.test(ii.mime || "")) return null;
          const title = String(pg.title || "");
          const descRaw = String(ii.extmetadata?.ImageDescription?.value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          const cats = String(ii.extmetadata?.Categories?.value || "").replace(/\|/g, " ");
          // Strict rejection of spoken-word, pronunciations, lectures, and music
          if (isNonAnimalAudio(title, descRaw, cats)) return null;
          // Strict species match verification inside filename or description!
          if (!matchesSpeciesStrictly(`${title} ${descRaw}`, sciName, commonName)) return null;

          const soundType = classifyWildlifeSound(`${title} ${descRaw}`);
          return {
            url: ii.url,
            pageUrl: ii.descriptionurl || (title ? `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, "_"))}` : ""),
            title: cleanAudioTitle(title, "Wikimedia Recording"),
            meta: ["Verified Species Match", descRaw ? descRaw.slice(0, 100) : "Wikimedia Commons Audio"].join(" • "),
            soundType,
            source: "Wikimedia",
            sourceKey: "wikimedia",
            verified: true,
            dedupeKey: `wmaud-${title.replace(/^File:/i, "").replace(/\s+/g, "_").toLowerCase()}`
          };
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  }

  async function fetchCandidateSoundLibrary(candidate, { sourceFilter = "all", page = 1 } = {}) {
    const srcKey = sourceFilter || "all";
    const key = `v2|${(candidate.scientificName || candidate.commonName || "").toLowerCase()}|${srcKey}|${page}`;
    if (refSoundCache.has(key)) return refSoundCache.get(key);

    const taxMeta = await resolveInatTaxonPhotos(candidate);
    const baseName = stripStageWordsFromQuery(String(candidate.commonName || "").replace(/\([^)]*\)/g, "")) || taxMeta.sciName || candidate.scientificName;
    const sciName = candidate.scientificName || taxMeta.sciName || "";
    const expBin = getExpectedBinomial(sciName) || getExpectedBinomial(taxMeta.sciName);
    // Only trust iNat taxonId if its scientific binomial matches the requested species (never pull a whole family!)
    const safeInatId = (taxMeta.inatId && (!expBin || matchesRecordBinomial(taxMeta.sciName, expBin))) ? taxMeta.inatId : null;
    const wmQuery = expBin || baseName;

    let sounds = [];
    if (srcKey === "inat") {
      sounds = await fetchInatSounds(safeInatId, expBin, page);
    } else if (srcKey === "gbif") {
      sounds = await fetchGbifSounds(expBin || sciName, baseName, page);
    } else if (srcKey === "wikipedia") {
      sounds = page === 1 ? await fetchWikipediaArticleSounds(taxMeta.wikiUrl, expBin || sciName, baseName) : [];
    } else if (srcKey === "wikimedia") {
      sounds = await fetchWikimediaSounds(wmQuery, expBin || sciName, baseName, page);
    } else {
      const [inatRes, gbifRes, wikiRes, wmRes] = await Promise.all([
        fetchInatSounds(safeInatId, expBin, page),
        fetchGbifSounds(expBin || sciName, baseName, page),
        page === 1 ? fetchWikipediaArticleSounds(taxMeta.wikiUrl, expBin || sciName, baseName) : Promise.resolve([]),
        fetchWikimediaSounds(wmQuery, expBin || sciName, baseName, page)
      ]);
      // Interleave sources so users hear variety immediately
      sounds = [
        ...wikiRes.slice(0, 4),
        ...inatRes.slice(0, 6),
        ...gbifRes.slice(0, 6),
        ...wmRes.slice(0, 6),
        ...wikiRes.slice(4),
        ...inatRes.slice(6),
        ...gbifRes.slice(6),
        ...wmRes.slice(6)
      ];
      if (sounds.length < 3 && baseName && baseName.split(/\s+/).length >= 2 && baseName.toLowerCase() !== wmQuery.toLowerCase()) {
        const wmExtra = await fetchWikimediaSounds(baseName, expBin || sciName, baseName, page);
        sounds = [...sounds, ...wmExtra];
      }
    }

    const deduped = dedupeRefSounds(sounds);
    const result = {
      sounds: deduped,
      hasMore: page < 3 && srcKey !== "wikipedia" && deduped.length >= 4
    };
    refSoundCache.set(key, result);
    return result;
  }

  function buildOfflineSoundGuide(sp) {
    const txt = [sp?.commonName, sp?.scientificName, sp?.taxClass, sp?.order, sp?.group, sp?.family, sp?.genus]
      .filter(Boolean).join(" ").toLowerCase();

    if (/owl|strigi|bubo|strix|megascops|tyto/.test(txt)) {
      return [
        { name: "Territorial Hoot / Song", type: "song", whatItSoundsLike: "Deep rhythmic hoots, trills, or rhythmic phrases carrying far at night (varies by species — e.g. Barred Owl 'who cooks for you', Great Horned low 4–5 hoots, Screech Owl trembling whinny).", whenHeard: "Dusk through dawn, strongest fall–late winter." },
        { name: "Alarm / Bark / Shriek", type: "alarm", whatItSoundsLike: "Sharp barks, raspy screams, or eerie shrieks when defending a nest or territory.", whenHeard: "When disturbed near roosts or nests." },
        { name: "Juvenile Begging Call", type: "juvenile", whatItSoundsLike: "High, raspy, repeated hissing-shriek every few seconds from branches.", whenHeard: "Spring–summer nights after fledging." },
        { name: "Bill-Clacking / Hissing", type: "mechanical", whatItSoundsLike: "Loud rapid jaw-snaps paired with puffed feathers and cat-like hissing.", whenHeard: "Close-range defensive warning." }
      ];
    }
    if (/hawk|eagle|osprey|pandion|buteo|accipiter|falcon|vulture|aves|bird/.test(txt)) {
      if (/hawk|eagle|osprey|pandion|buteo|accipiter|falcon/.test(txt)) {
        return [
          { name: "Territorial / Soaring Scream", type: "call", whatItSoundsLike: "Sharp high whistles or raspy piercing screams (e.g. Red-shouldered 'kee-aah', Osprey whistled 'cheep-cheep-cheep').", whenHeard: "Warm mornings and breeding season while soaring or perched." },
          { name: "Alarm / Nest Defense", type: "alarm", whatItSoundsLike: "Rapid, insistent series of loud piercing cries aimed at intruders or other raptors.", whenHeard: "Near active nests or fledglings." },
          { name: "Begging / Mate Solicitation", type: "juvenile", whatItSoundsLike: "Whiny, drawn-out repeated high whistles asking a parent or mate for food.", whenHeard: "Spring–summer near nests." }
        ];
      }
      if (/woodpecker|picid|flicker|sapsucker/.test(txt)) {
        return [
          { name: "Territory Drumming", type: "mechanical", whatItSoundsLike: "Rapid machine-gun hammering on hollow trees, metal flashing, or gutters (distinct speed/rhythm per species).", whenHeard: "Late winter–spring mornings." },
          { name: "Contact & Alarm Calls", type: "call", whatItSoundsLike: "Sharp 'pik!', rattling laughs, or rolling trills while foraging or flying between trunks.", whenHeard: "Year-round daylight hours." }
        ];
      }
      if (/duck|goose|swan|mallard|shoveler|teal|heron|egret|gull|tern|pelican|ibis|stork|crane/.test(txt)) {
        return [
          { name: "Contact / Flight Calls", type: "call", whatItSoundsLike: "Quacks, honks, guttural croaks, raspy squawks, or sharp piping notes — often easiest to hear at dawn/dusk flyovers.", whenHeard: "Year-round near water and wetlands." },
          { name: "Courtship / Mating Displays", type: "mating", whatItSoundsLike: "Whistles, soft purrs, chuckles, bill-clattering, or rhythmic grunts during spring displays.", whenHeard: "Late winter–spring." },
          { name: "Alarm / Flush Call", type: "alarm", whatItSoundsLike: "Sudden loud raspy bark or frantic repeated quack/squawk right before taking flight.", whenHeard: "When startled or defending young." }
        ];
      }
      return [
        { name: "Territorial Song", type: "song", whatItSoundsLike: "Full musical phrase or rhythmic trill used to claim territory and attract mates (strongest in the first 2 hours after sunrise).", whenHeard: "Dawn chorus, mostly spring–summer." },
        { name: "Contact / Flight Call", type: "call", whatItSoundsLike: "Short, crisp chips, whistles, or soft 'seep' notes keeping pairs or flocks together.", whenHeard: "Year-round while foraging or migrating." },
        { name: "Alarm / Mobbing Call", type: "alarm", whatItSoundsLike: "Urgent rapid scolding chips, harsh buzzes, or high thin whistles warning of hawks, snakes, or cats.", whenHeard: "Whenever predators are nearby." },
        { name: "Juvenile Begging Call", type: "juvenile", whatItSoundsLike: "High, insistent, rapid 'tsee-tsee-tsee' paired with wing fluttering.", whenHeard: "Spring–summer." }
      ];
    }
    if (/frog|toad|hyla|lithobates|bufo|anaxyrus|acris|amphib/.test(txt)) {
      return [
        { name: "Breeding / Advertisement Chorus", type: "mating", whatItSoundsLike: "Species-specific repetitive calls (snores, peeps, bells, trills, barks, or 'rain calls') — often deafening in wetland choruses.", whenHeard: "Warm humid evenings, especially right after rain." },
        { name: "Release Call", type: "call", whatItSoundsLike: "Short rapid chirps or soft vibrating grunts when grabbed by another frog.", whenHeard: "Breeding ponds." },
        { name: "Distress Scream", type: "alarm", whatItSoundsLike: "Surprisingly loud, high-pitched open-mouth scream if seized by a predator.", whenHeard: "Rare — extreme danger only." }
      ];
    }
    if (/cricket|katydid|cicada|grasshopper|locust|gryll|orthoptera|bee|wasp|hornet|bumble|insect/.test(txt)) {
      if (/bee|wasp|hornet|bumble|apidae|vesp/.test(txt)) {
        return [
          { name: "Flight / Foraging Buzz", type: "mechanical", whatItSoundsLike: "Steady low-to-mid pitched wing-beat hum (deeper for bumblebees & carpenter bees, higher/sharper for yellowjackets & hoverflies).", whenHeard: "Warm sunny days near flowers or wood." },
          { name: "Buzz Pollination / Alarm", type: "alarm", whatItSoundsLike: "Higher-pitched pulsed buzz when shaking pollen loose or agitated near a nest/hive.", whenHeard: "Near blossoms or if nest is disturbed." }
        ];
      }
      if (/cicada|cricket|katydid|grasshopper|orthoptera/.test(txt)) {
        return [
          { name: "Calling Song / Stridulation", type: "song", whatItSoundsLike: "Rhythmic chirps, buzzes, raspy 'ka-ty-did' phrases, or rising/falling metallic trills — tempo speeds up in warmer temperatures!", whenHeard: "Cicadas: hot afternoons. Crickets/katydids: dusk & night." },
          { name: "Courtship & Rival Buzzes", type: "mating", whatItSoundsLike: "Softer, faster pulse sequences or short aggressive clicks when rival males approach.", whenHeard: "Warm peak season." }
        ];
      }
      return [
        { name: "Mostly Silent (Wing / Leg Buzzes Only)", type: "other", whatItSoundsLike: "Most beetles, butterflies, moths, and dragonflies make no vocal calls — listen for soft wing rustles, clicking, or faint defensive buzzing if startled.", whenHeard: "Close range during active flight or handling." }
      ];
    }
    if (/snake|viper|cobra|alligator|crocod|turtle|tortoise|lizard|gecko|reptil/.test(txt)) {
      if (/alligator|crocod/.test(txt)) {
        return [
          { name: "Mating Bellow / Water Dance", type: "mating", whatItSoundsLike: "Deep, chest-shaking sub-audible rumble and roaring bellow that vibrates the water surface.", whenHeard: "Spring mornings & dusk." },
          { name: "Defensive Hiss", type: "alarm", whatItSoundsLike: "Loud forced exhale warning humans or rivals to back away.", whenHeard: "Whenever cornered or near a nest." },
          { name: "Juvenile Grunt / Distress Call", type: "juvenile", whatItSoundsLike: "Laser-like rhythmic 'pew/umph' chirps that summon the mother immediately.", whenHeard: "Hatchling season (late summer–fall)." }
        ];
      }
      if (/rattle|crotalus|sistrurus/.test(txt)) {
        return [
          { name: "Tail Rattle (Warning)", type: "alarm", whatItSoundsLike: "Sharp, dry, continuous buzzing rattle (like shaken seeds or sizzling water).", whenHeard: "Defensive warning when startled or approached too closely." },
          { name: "Defensive Hiss", type: "alarm", whatItSoundsLike: "Low forced air hiss exhaled while coiled.", whenHeard: "Close-range threat." }
        ];
      }
      return [
        { name: "Defensive Hiss / Tail Vibrate", type: "alarm", whatItSoundsLike: "Most reptiles are silent day-to-day; listen for sharp forced hissing or dry tail-buzzing against dead leaves (some snakes mimic rattlesnakes this way).", whenHeard: "Only when threatened or cornered." }
      ];
    }
    if (/mammal|deer|fox|coyote|wolf|raccoon|squirrel|opossum|rabbit|bear|bat|dolphin|cat|dog|felid|canid/.test(txt)) {
      return [
        { name: "Territorial / Long-Distance Call", type: "call", whatItSoundsLike: "Barks, howls, yips, screams, chattering, or snorts carrying across woods and neighborhoods.", whenHeard: "Often dusk, night, or breeding season." },
        { name: "Alarm / Warning Sound", type: "alarm", whatItSoundsLike: "Sharp warning barks, snorts, foot-thumps, growls, or shrill chattering aimed at predators.", whenHeard: "When spotting threats or protecting young." },
        { name: "Social / Juvenile Vocalizations", type: "juvenile", whatItSoundsLike: "Soft purrs, chirps, whines, chitters, or trills used between mothers and young.", whenHeard: "Near dens, burrows, or nesting trees." }
      ];
    }
    return [
      { name: "Silent / Environmental Sounds", type: "other", whatItSoundsLike: "Plants, fungi, corals, mollusks, and most fish do not make vocal calls you can hear in air (though fish/invertebrates may make faint clicks, splashes, or surface pops).", whenHeard: "Generate a full AI Encyclopedia Dossier if you want species-specific acoustic notes." }
    ];
  }

  function mountSoundLibrary(containerEl, candidate, { autoLoad = true } = {}) {
    if (!containerEl || !candidate) return;
    let activeType = "all";
    let activeSource = "all";
    let currentPage = 1;
    let loadedSounds = [];
    let reqSeq = 0;

    const queryName = `${candidate.commonName || candidate.scientificName || ""}`.trim();
    const sciQuery = `${candidate.scientificName || candidate.commonName || ""}`.trim();
    const xcSearchUrl = `https://xeno-canto.org/explore?query=${encodeURIComponent(sciQuery)}`;
    const macaulayUrl = `https://search.macaulaylibrary.org/catalog?q=${encodeURIComponent(queryName)}&mediaType=audio`;

    containerEl.innerHTML = `
      <div class="sound-lib-box">
        <div class="ref-gallery-tabs" role="tablist" aria-label="Sound types">
          ${SOUND_TYPE_TABS.map((t) => `<button type="button" class="ref-tab-btn ${t.key === activeType ? "active" : ""}" data-snd-type="${t.key}">${escapeHtml(t.label)}</button>`).join("")}
        </div>
        <div class="ref-source-bar" role="tablist" aria-label="Sound recording sources">
          <span class="ref-source-label">Audio:</span>
          ${SOUND_SOURCE_TABS.map((s) => `<button type="button" class="ref-source-btn ${s.key === activeSource ? "active" : ""}" data-snd-src="${s.key}">${escapeHtml(s.label)}</button>`).join("")}
          <a href="${escapeHtml(xcSearchUrl)}" target="_blank" rel="noopener noreferrer" class="sound-ext-link" style="margin-left:auto;white-space:nowrap;">Xeno-canto &nearr;</a>
          <a href="${escapeHtml(macaulayUrl)}" target="_blank" rel="noopener noreferrer" class="sound-ext-link" style="white-space:nowrap;">Macaulay &nearr;</a>
        </div>
        <div class="ref-gallery-status" data-snd-status>Loading real wildlife sound recordings...</div>
        <div class="sound-lib-list" data-snd-list></div>
      </div>
    `;

    const statusEl = containerEl.querySelector("[data-snd-status]");
    const listEl = containerEl.querySelector("[data-snd-list]");

    const renderList = (hasMore) => {
      const filtered = activeType === "all"
        ? loadedSounds
        : loadedSounds.filter((s) => s.soundType === activeType);

      if (!loadedSounds.length) {
        statusEl.textContent = "No verified real recordings found for this exact species yet (unverified or non-animal audio is filtered out).";
        listEl.innerHTML = `<div style="font-size:0.74rem;color:var(--text-muted);padding:0.4rem;">Try switching to <strong>All Sources</strong> or <strong>GBIF / Xeno-canto</strong>, or click <strong>Xeno-canto &nearr;</strong> / <strong>Macaulay &nearr;</strong> above. Silent species (e.g. butterflies, plants, fungi) may not have field recordings.</div>`;
        return;
      }

      if (!filtered.length) {
        const typeLabel = SOUND_TYPE_TABS.find((t) => t.key === activeType)?.label || activeType;
        statusEl.textContent = `No recordings tagged "${typeLabel}" in loaded set (${loadedSounds.length} verified available in All Sounds).`;
        listEl.innerHTML = `<div style="font-size:0.74rem;color:var(--text-muted);padding:0.4rem;">Switch back to <strong>All Sounds</strong> or click <strong>+ Load More</strong> below.</div>`;
      } else {
        const sources = Array.from(new Set(filtered.map((s) => s.source).filter(Boolean)));
        statusEl.textContent = `${filtered.length} verified recording${filtered.length === 1 ? "" : "s"}${sources.length ? ` • ${sources.slice(0, 4).join(", ")}` : ""} — exact species match`;
        listEl.innerHTML = filtered.map((s, i) => `
          <div class="sound-rec-card" data-snd-card="${i}">
            <div class="sound-rec-head">
              <div class="sound-rec-badges">
                <span class="sound-type-pill ${escapeHtml(s.soundType || "other")}">${escapeHtml(soundTypeDisplayLabel(s.soundType))}</span>
                ${s.verified ? `<span class="ref-source-badge">&#10003; Verified</span>` : ""}
                <span class="sound-rec-src">${escapeHtml(s.source || "Audio")}</span>
              </div>
              ${s.pageUrl ? `<a href="${escapeHtml(s.pageUrl)}" target="_blank" rel="noopener noreferrer" class="sound-ext-link">Source &nearr;</a>` : ""}
            </div>
            <div class="sound-rec-title">${escapeHtml(s.title || "Wildlife Recording")}</div>
            ${s.meta ? `<div class="sound-rec-src">${escapeHtml(s.meta)}</div>` : ""}
            <audio class="sound-rec-audio" controls preload="none" src="${escapeHtml(s.url)}"></audio>
            <div class="sound-rec-links hidden" data-snd-err="${i}">
              <span style="font-size:0.68rem;color:#fda4af;">Stream unavailable inline in this browser — open directly:</span>
              <a href="${escapeHtml(s.pageUrl || s.url)}" target="_blank" rel="noopener noreferrer" class="sound-ext-link">Open Audio &nearr;</a>
            </div>
          </div>
        `).join("") + (hasMore ? `<button type="button" class="btn-secondary btn-sm" data-snd-more style="align-self:flex-start;">+ Load More Recordings</button>` : "");

        // Pause any other audio element when one starts playing
        listEl.querySelectorAll("audio").forEach((aud, i) => {
          aud.addEventListener("play", () => {
            document.querySelectorAll("audio").forEach((other) => {
              if (other !== aud && !other.paused) {
                try { other.pause(); } catch {}
              }
            });
          });
          aud.addEventListener("error", () => {
            const errRow = listEl.querySelector(`[data-snd-err="${i}"]`);
            if (errRow) errRow.classList.remove("hidden");
            aud.classList.add("hidden");
          });
        });

        listEl.querySelector("[data-snd-more]")?.addEventListener("click", () => {
          load(activeSource, currentPage + 1, true);
        });
      }
    };

    const load = async (sourceKey, page, append) => {
      const seq = ++reqSeq;
      activeSource = sourceKey;
      currentPage = page;
      containerEl.querySelectorAll("[data-snd-src]").forEach((b) => {
        b.classList.toggle("active", b.dataset.sndSrc === activeSource);
      });
      statusEl.textContent = append ? "Loading more recordings..." : `Searching ${SOUND_SOURCE_TABS.find((s) => s.key === activeSource)?.label || "All Sources"} for sounds...`;
      if (!append) listEl.innerHTML = "";

      const res = await fetchCandidateSoundLibrary(candidate, { sourceFilter: sourceKey, page });
      if (seq !== reqSeq) return;
      loadedSounds = append ? dedupeRefSounds([...loadedSounds, ...res.sounds]) : res.sounds;
      renderList(res.hasMore);
    };

    containerEl.querySelectorAll("[data-snd-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeType = btn.dataset.sndType;
        containerEl.querySelectorAll("[data-snd-type]").forEach((b) => {
          b.classList.toggle("active", b.dataset.sndType === activeType);
        });
        renderList(currentPage < 3 && activeSource !== "wikipedia" && loadedSounds.length >= 4);
      });
    });

    containerEl.querySelectorAll("[data-snd-src]").forEach((btn) => {
      btn.addEventListener("click", () => load(btn.dataset.sndSrc, 1, false));
    });

    if (autoLoad) load(activeSource, 1, false);
  }

  function enrichAiCandidatePhotos(candidates, token) {
    // Hydrate top cards with their full multi-photo variant galleries immediately;
    // remaining cards also load smoothly in parallel so every species shows many photos!
    const hintText = $("aiHintInput")?.value.trim() || "";
    const result = aiContext.lastResult;

    candidates.forEach((c, idx) => {
      const galleryEl = document.querySelector(`[data-ref-gallery-idx="${idx}"]`);
      if (!galleryEl) return;
      if (token !== aiResultsRenderToken) return;

      const matchedFilter = detectDesiredRefFilter(result, c, hintText, result?.traits?.conditionOrSign || "");

      mountReferenceGallery(galleryEl, c, {
        defaultFilter: matchedFilter,
        matchedFilter,
        hintText: `${hintText} ${result?.traits?.morphOrPhase || ""}`.trim(),
        conditionHint: result?.traits?.conditionOrSign || "",
        onMainPhoto: (firstPhoto) => {
          if (token !== aiResultsRenderToken) return;
          const curImg = document.querySelector(`[data-ref-img-idx="${idx}"]`);
          const curTag = document.querySelector(`[data-ref-tag-idx="${idx}"]`);
          if (firstPhoto && firstPhoto.url && curImg) {
            c.thumb = firstPhoto.url;
            c.fullThumb = firstPhoto.fullUrl || firstPhoto.url;
            c.refSource = firstPhoto.label || firstPhoto.source;
            curImg.src = firstPhoto.url;
            curImg.dataset.fullUrl = firstPhoto.fullUrl || firstPhoto.url;
            curImg.classList.remove("loading");
            if (curTag) {
              curTag.textContent = firstPhoto.label || firstPhoto.source;
              curTag.classList.remove("hidden");
            }
          }
        }
      });
    });
  }

  function renderAiResults(result, isVisionAi = true) {
    const wrap = $("aiResultsContainer");
    const token = ++aiResultsRenderToken;
    aiContext.lastResult = result;
    aiContext.lastCandidates = Array.isArray(result?.candidates) ? result.candidates : [];

    if (!aiContext.lastCandidates.length) {
      wrap.innerHTML = `<div class="empty-state" style="padding:1rem;">No matching candidates found. Try adding visual clues or a clearer photo.</div>`;
      wrap.classList.remove("hidden");
      return;
    }

    const parts = [];

    // v90: Multi-Subject Detection Card (only shown when Multi-Subject Scan is enabled & 2+ items found)
    const multiSubjEnabled = Boolean($("aiMultiSubjectToggle")?.checked);
    const multiSubjects = multiSubjEnabled && isVisionAi && Array.isArray(result.detectedSubjects) ? result.detectedSubjects : [];
    if (multiSubjects.length > 1) {
      const kindIcon = (k) => k === "plant" ? "🌿" : (k === "fungi" ? "🍄" : (k === "sign" ? "🐾" : (k === "domestic" ? "🏠" : "🦎")));
      parts.push(`
        <div class="ai-multi-subj-card">
          <div class="ai-multi-subj-head">
            <strong style="font-size:0.86rem;color:#fde68a;">&#128269; ${multiSubjects.length} Distinct Things Found in This Photo!</strong>
            <span class="mono-pill" style="font-size:0.62rem;color:#fde68a;border-color:rgba(251,191,36,0.4);">Log each one separately or Focus AI</span>
          </div>
          <div class="ai-multi-subj-grid">
            ${multiSubjects.map((subj, sIdx) => `
              <div class="ai-subj-tile">
                <div class="ai-subj-top">
                  <span class="ai-subj-pos">${escapeHtml(subj.positionHint || subj.label || `Item ${sIdx + 1}`)}</span>
                  <span class="mono-pill" style="font-size:0.62rem;padding:1px 6px;">${subj.confidence}%</span>
                </div>
                <div class="ai-subj-name">${kindIcon(subj.kind)} ${escapeHtml(subj.commonName)}</div>
                ${subj.scientificName ? `<div class="ai-subj-sci">${escapeHtml(subj.scientificName)}</div>` : ""}
                ${(subj.estimatedSize || subj.estimatedWeight) ? `<div class="ai-subj-meta">${escapeHtml([subj.estimatedSize, subj.estimatedWeight].filter(Boolean).join(" • "))}</div>` : ""}
                <div class="ai-subj-actions">
                  <button type="button" class="btn-primary btn-sm" style="padding:3px 9px;font-size:0.69rem;" data-subj-log="${sIdx}">Log This One &rarr;</button>
                  <button type="button" class="btn-secondary btn-sm" style="padding:3px 9px;font-size:0.69rem;" data-subj-focus="${sIdx}">Focus AI</button>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      `);
    }

    if (isVisionAi && result.traits) {
      const t = result.traits;
      const condMeta = getConditionMeta(t.conditionOrSign);
      parts.push(`
        <div class="ai-traits-card">
          ${result.subjectSummary ? `<p class="ai-traits-summary">${escapeHtml(result.subjectSummary)}</p>` : ""}
          <div class="ai-traits-grid">
            <div class="ai-trait-cell">
              <div class="ai-trait-label">Breed / Subspecies</div>
              <div class="ai-trait-val">${escapeHtml(t.breedOrSubspecies || "Not specified")}</div>
            </div>
            <div class="ai-trait-cell">
              <div class="ai-trait-label">Color / Pattern</div>
              <div class="ai-trait-val">${escapeHtml(t.coatOrColorPattern || t.morphOrPhase || "Standard")}</div>
            </div>
            <div class="ai-trait-cell">
              <div class="ai-trait-label">Morph / Phase</div>
              <div class="ai-trait-val">${escapeHtml(t.morphOrPhase || "Standard")}</div>
            </div>
            <div class="ai-trait-cell">
              <div class="ai-trait-label">Life Stage</div>
              <div class="ai-trait-val">${escapeHtml(t.lifeStageOrAge || "Unknown")}</div>
            </div>
            <div class="ai-trait-cell">
              <div class="ai-trait-label">Approx. Age</div>
              <div class="ai-trait-val">${escapeHtml(t.estimatedAge || "Unable to estimate")}</div>
            </div>
            <div class="ai-trait-cell">
              <div class="ai-trait-label">Est. Size</div>
              <div class="ai-trait-val">${escapeHtml(t.estimatedSize || "Unable to estimate")}</div>
            </div>
            <div class="ai-trait-cell">
              <div class="ai-trait-label">Est. Weight</div>
              <div class="ai-trait-val">${escapeHtml(t.estimatedWeight || "Unable to estimate")}</div>
            </div>
            <div class="ai-trait-cell">
              <div class="ai-trait-label">Sex</div>
              <div class="ai-trait-val">${escapeHtml(t.sex || "Indeterminate")}</div>
            </div>
            <div class="ai-trait-cell">
              <div class="ai-trait-label">Condition / Sign</div>
              <div class="ai-trait-val">${escapeHtml(condMeta.label)}</div>
            </div>
          </div>
          ${t.sizeBasis ? `<div style="font-size:0.72rem;color:#93c5fd;margin-top:0.38rem;font-family:var(--font-mono);">Size/weight basis: ${escapeHtml(t.sizeBasis)}</div>` : ""}
          ${t.keyFieldMarks?.length ? `
            <div class="ai-marks-list">
              ${t.keyFieldMarks.map((m) => `<span class="ai-mark-chip">${escapeHtml(m)}</span>`).join("")}
            </div>
          ` : ""}
          ${result.confusingLookAlikes ? `<div class="ai-lookalike-tip"><strong>Look-alike tip:</strong> ${escapeHtml(result.confusingLookAlikes)}</div>` : ""}
        </div>
      `);
    }

    if (isVisionAi && result.health) {
      const h = result.health;
      const stLower = String(h.overallStatus || "").toLowerCase();
      const urgLower = String(h.urgencyLevel || "").toLowerCase();
      const cardClass = (urgLower.includes("urgent") || stLower.includes("injured") || stLower.includes("sick") || stLower.includes("deceased"))
        ? "urgent"
        : (stLower.includes("concern") || stLower.includes("attention") || urgLower.includes("monitor") || urgLower.includes("consult"))
          ? "concern"
          : "";
      const badgeClass = cardClass === "urgent" ? "badge-cr" : (cardClass === "concern" ? "badge-nt" : "badge-lc");

      parts.push(`
        <div class="ai-health-card ${cardClass}">
          <div class="ai-health-header">
            <div class="ai-health-title">
              <span>Health, Sickness &amp; Needs Check</span>
              <span class="badge ${badgeClass}">${escapeHtml(h.overallStatus)}</span>
            </div>
            <span class="mono-pill">${escapeHtml(h.urgencyLevel)}</span>
          </div>
          ${h.observedSigns?.length ? `
            <div class="ai-marks-list">
              ${h.observedSigns.map((s) => `<span class="ai-mark-chip">${escapeHtml(s)}</span>`).join("")}
            </div>
          ` : ""}
          ${h.possibleConditions?.length ? `
            <div>
              <div class="fieldset-title" style="margin:0.15rem 0 0.35rem;">Possible Sickness / Injury / Issues</div>
              <div class="ai-cond-grid">
                ${h.possibleConditions.map((pc) => `
                  <div class="ai-cond-item">
                    <strong>
                      <span>${escapeHtml(pc.name)}</span>
                      <span class="badge badge-sign">${escapeHtml(pc.likelihood)}</span>
                    </strong>
                    ${pc.signsToWatch ? `<div style="color:var(--text-secondary);">Watch for: ${escapeHtml(pc.signsToWatch)}</div>` : ""}
                    ${pc.notes ? `<div style="color:var(--text-muted);margin-top:2px;">${escapeHtml(pc.notes)}</div>` : ""}
                  </div>
                `).join("")}
              </div>
            </div>
          ` : ""}
          ${h.whatItNeeds?.length ? `
            <div>
              <div class="fieldset-title" style="margin:0.15rem 0 0.3rem;">What It Needs / Safe Next Steps</div>
              <ul class="ai-needs-list">
                ${h.whatItNeeds.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}
              </ul>
            </div>
          ` : ""}
          <div class="ai-health-disclaimer">${escapeHtml(h.safetyNote)}</div>
        </div>
      `);
    }

    if (isVisionAi && (result.pestStatus || result.legalityAndPermits)) {
      const p = result.pestStatus;
      const l = result.legalityAndPermits;
      const isPest = p && /pest|nuisance/i.test(p.label || "") && !/not a pest/i.test(p.label || "");
      const isIllegal = l && /illegal|protected|prohibited/i.test(l.status || "");
      const isPermit = l && /permit/i.test(l.status || "");
      parts.push(`
        <div class="encyc-care-grid">
          ${p ? `
            <div class="encyc-care-cell">
              <div class="encyc-care-cell-label">Pest Status</div>
              <div style="margin-bottom:0.2rem;"><span class="badge ${isPest ? "badge-nt" : "badge-lc"}">${escapeHtml(p.label)}</span></div>
              <div class="encyc-care-cell-val">${escapeHtml(p.summary)}</div>
            </div>
          ` : ""}
          ${l ? `
            <div class="encyc-care-cell">
              <div class="encyc-care-cell-label">Legality &amp; Permits</div>
              <div style="margin-bottom:0.2rem;"><span class="badge ${isIllegal ? "badge-cr" : (isPermit ? "badge-nt" : "badge-lc")}">${escapeHtml(l.status)}</span></div>
              <div class="encyc-care-cell-val">${escapeHtml(l.permitsSummary)}</div>
            </div>
          ` : ""}
        </div>
      `);
    }

    const headingLabel = isVisionAi
      ? `AI Ranked Candidates (${aiContext.lastCandidates.length})`
      : `Possible Matches from Local DB & iNaturalist (${aiContext.lastCandidates.length})`;

    parts.push(`<div class="fieldset-title" style="margin:0.15rem 0 0;">${headingLabel}</div>`);
    parts.push(`<div class="ai-candidates-list">`);

    aiContext.lastCandidates.forEach((c, idx) => {
      const cm = getConservationMeta(c.conservation);
      const fallbackThumb = getGroupIcon(c.group, c.taxClass);
      const hasHttp = typeof c.thumb === "string" && /^https?:\/\//i.test(c.thumb);
      const thumb = c.thumb || fallbackThumb;
      const categoryTag = String(c.category || "species").toUpperCase();
      const topClass = idx === 0 && isVisionAi ? "top-match" : "";

      parts.push(`
        <article class="ai-candidate-card ${topClass}">
          <div class="ai-cand-top">
            <div class="ai-cand-head">
              <div class="ai-cand-thumb-wrap">
                <img class="ai-cand-thumb" src="${escapeHtml(thumb)}" alt="${escapeHtml(c.commonName)}" data-fallback="${escapeHtml(fallbackThumb)}" data-ref-img-idx="${idx}" data-full-url="${escapeHtml(c.fullThumb || thumb)}" title="Click to zoom reference photo" />
                <span class="ai-ref-tag ${hasHttp && c.refSource ? "" : "hidden"}" data-ref-tag-idx="${idx}">${escapeHtml(c.refSource || "")}</span>
              </div>
              <div style="min-width:0;">
                <div class="ai-cand-name">${escapeHtml(c.commonName)}</div>
                <div class="ai-cand-sci">${escapeHtml(c.scientificName || "Scientific name unspecified")}</div>
              </div>
            </div>
            ${typeof c.confidence === "number" && isVisionAi ? `
              <div class="ai-cand-conf-col">
                <span class="ai-cand-conf">${c.confidence}%</span>
                <div class="ai-conf-bar"><div class="ai-conf-fill" style="width:${c.confidence}%"></div></div>
              </div>
            ` : `<span class="mono-pill">${escapeHtml(c.group || c.taxClass || categoryTag)}</span>`}
          </div>

          ${c.breedMorphDetail ? `<div class="ai-cand-detail">${escapeHtml(c.breedMorphDetail)}</div>` : ""}
          ${c.reasoning ? `<div class="ai-cand-reason">${escapeHtml(c.reasoning)}</div>` : ""}

          <div data-ref-gallery-idx="${idx}"></div>
          <div data-sound-gallery-idx="${idx}" class="hidden"></div>

          <div class="ai-cand-footer">
            <div class="ai-cand-badges">
              <span class="badge ${cm.badgeClass}">${cm.code}</span>
              <span class="badge badge-sign">${escapeHtml(categoryTag)}</span>
              <span class="badge badge-${escapeHtml(c.status || "native")}">${escapeHtml(c.status || "native")}</span>
              <span class="badge badge-domestic">${escapeHtml(c.origin || "wild")}</span>
              <button type="button" class="ai-cand-sound-toggle" data-toggle-sound-idx="${idx}" title="Play real recordings of this species">&#9834; Hear Sounds</button>
            </div>
            <button type="button" class="btn-primary btn-sm" data-use-ai-idx="${idx}">Use This ID</button>
          </div>
        </article>
      `);
    });

    parts.push(`</div>`);
    wrap.innerHTML = parts.join("");
    wrap.classList.remove("hidden");

    wrap.querySelectorAll("img[data-fallback]").forEach((img) => {
      img.addEventListener("error", () => {
        if (img.dataset.fallback && img.src !== img.dataset.fallback) {
          img.src = img.dataset.fallback;
          img.dataset.fullUrl = img.dataset.fallback;
        }
      }, { once: true });

      img.addEventListener("click", () => {
        const idx = Number(img.dataset.refImgIdx);
        const c = aiContext.lastCandidates[idx];
        const url = img.dataset.fullUrl || img.src;
        if (url && !url.startsWith("data:image/svg")) {
          openLightboxUrl(url, `${c?.commonName || ""} (${c?.scientificName || ""})${c?.refSource ? ` — ${c.refSource}` : ""}`);
        }
      });
    });

    wrap.querySelectorAll("[data-use-ai-idx]").forEach((btn) => {
      btn.addEventListener("click", () => applyAiCandidate(Number(btn.dataset.useAiIdx)));
    });

    const isSoundIdMode = Boolean(result?.isSoundId || activeAiMode === "sound");
    wrap.querySelectorAll("[data-toggle-sound-idx]").forEach((btn) => {
      const idx = Number(btn.dataset.toggleSoundIdx);
      const cand = aiContext.lastCandidates[idx];
      const box = wrap.querySelector(`[data-sound-gallery-idx="${idx}"]`);
      if (!box || !cand) return;
      let mounted = false;
      const openBox = () => {
        box.classList.remove("hidden");
        btn.classList.add("active");
        btn.innerHTML = "&#9834; Hide Sounds";
        if (!mounted) {
          mounted = true;
          mountSoundLibrary(box, cand, { autoLoad: true });
        }
      };
      btn.addEventListener("click", () => {
        if (box.classList.contains("hidden")) openBox();
        else {
          box.classList.add("hidden");
          btn.classList.remove("active");
          btn.innerHTML = "&#9834; Hear Sounds";
        }
      });
      // Automatically open real sound examples for top 2 matches during Sound / Call ID!
      if (isSoundIdMode && idx < 2) openBox();
    });

    // Surface instant Safety, First Aid & Home Remedies banner right inside Smart AI ID for the top match!
    const topCand = aiContext.lastCandidates[0];
    if (topCand) {
      const quickSafety = buildOfflineSafetyAndUses(topCand)?.safety;
      if (quickSafety && (quickSafety.dangerLevel === "venomous_toxic" || quickSafety.dangerLevel === "dangerous" || quickSafety.dangerLevel === "caution")) {
        const sCls = (quickSafety.dangerLevel === "venomous_toxic" || quickSafety.dangerLevel === "dangerous")
          ? "safety-card-danger"
          : "safety-card-caution";
        const sBadge = (quickSafety.dangerLevel === "venomous_toxic" || quickSafety.dangerLevel === "dangerous") ? "badge-cr" : "badge-nt";
        const banner = document.createElement("div");
        banner.className = `encyc-section-card ${sCls}`;
        banner.style.marginTop = "0.65rem";
        banner.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.45rem;flex-wrap:wrap;margin-bottom:0.35rem;">
            <strong style="font-size:0.86rem;">Safety &amp; First Aid: ${escapeHtml(topCand.commonName)}</strong>
            <span class="badge ${sBadge}">${escapeHtml(quickSafety.dangerLabel)}</span>
          </div>
          <div style="font-size:0.78rem;color:var(--text-secondary);margin-bottom:0.35rem;">${escapeHtml(quickSafety.firstAidEmergency || "")}</div>
          ${quickSafety.soothingHomeRemedies?.length ? `<div style="font-size:0.75rem;color:#cbd5e1;"><strong>Feel Better:</strong> ${escapeHtml(quickSafety.soothingHomeRemedies[0])}</div>` : ""}
          ${quickSafety.healingFaster?.length ? `<div style="font-size:0.74rem;color:#6ee7b7;margin-top:0.2rem;"><strong>Heal Faster:</strong> ${escapeHtml(quickSafety.healingFaster[0])}</div>` : ""}
        `;
        wrap.prepend(banner);
      }
    }

    // Surface interactive AI Refinement Helper box ("Not quite right? Tell the AI why!")
    const isSoundRound = Boolean(result?.isSoundId || activeAiMode === "sound");
    const quickChips = isSoundRound
      ? ["Higher pitch", "Lower pitch", "Faster rhythm", "Slower rhythm", "More raspy / buzzy", "More melodic", "Different habitat"]
      : ["Wrong color / pattern", "Different size", "Wrong beak / head shape", "Different tail / wings", "Juvenile / different stage", "Different habitat / region"];

    const helperDiv = document.createElement("div");
    helperDiv.className = "ai-helper-box";
    helperDiv.innerHTML = `
      <div class="ai-helper-head">
        <div>
          <strong style="font-size:0.9rem;color:#f4f4f5;">Not quite right? Tell the AI why!</strong>
          <div style="font-size:0.74rem;color:var(--text-secondary);">Explain what doesn't match and it will rule out these guesses &amp; suggest fresh closer matches using your ${isSoundRound ? "audio" : "photo/video"}.</div>
        </div>
        ${(aiRefineFeedback.length || aiExcludedSpecies.length) ? `<button type="button" id="aiRefineResetBtn" class="btn-ghost btn-sm" style="color:#fda4af;">Reset Round</button>` : ""}
      </div>
      ${(aiRefineFeedback.length || aiExcludedSpecies.length) ? `
        <div class="ai-helper-history">
          ${aiExcludedSpecies.length ? `<div><strong>Ruled out (${aiExcludedSpecies.length}):</strong> ${escapeHtml(aiExcludedSpecies.join(", "))}</div>` : ""}
          ${aiRefineFeedback.length ? `<div style="margin-top:0.2rem;"><strong>Your notes:</strong> ${aiRefineFeedback.map((n) => `&ldquo;${escapeHtml(n)}&rdquo;`).join(" &bull; ")}</div>` : ""}
        </div>
      ` : ""}
      <div class="ai-helper-chips">
        ${quickChips.map((c) => `<button type="button" class="ai-helper-chip" data-refine-chip="${escapeHtml(c)}">+ ${escapeHtml(c)}</button>`).join("")}
      </div>
      <div class="form-field" style="margin:0;">
        <textarea id="aiRefineReasonInput" rows="2" placeholder="${isSoundRound
          ? "e.g. None of these match — it was a slower, lower double-hoot echoing far away with no trill..."
          : "e.g. None of these match — it had a bright white belly, smaller rounded bill, and no red on its head..."}" style="resize:vertical;"></textarea>
      </div>
      <div style="display:flex;gap:0.5rem;align-items:center;justify-content:flex-end;flex-wrap:wrap;">
        <button type="button" id="aiRefineSubmitBtn" class="btn-primary btn-sm">Refine &amp; Get New Suggestions</button>
      </div>
    `;
    wrap.appendChild(helperDiv);

    helperDiv.querySelectorAll("[data-refine-chip]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const inp = $("aiRefineReasonInput");
        if (!inp) return;
        const val = chip.dataset.refineChip;
        const cur = inp.value.trim();
        inp.value = cur ? `${cur}; ${val}` : val;
        inp.focus();
      });
    });

    $("aiRefineResetBtn")?.addEventListener("click", () => {
      resetAiRefinementState();
      setAiStatus("Helper reset! Click Analyze again for a fresh first pass.", "info");
      renderAiResults(aiContext.lastResult, isVisionAi);
    });

    // Bind Multi-Subject Log & Focus AI buttons
    wrap.querySelectorAll("[data-subj-log]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const subj = (aiContext.lastResult?.detectedSubjects || [])[Number(btn.dataset.subjLog)];
        if (!subj) return;
        const extraNote = [
          subj.positionHint ? `[Photo Position] ${subj.positionHint} (${subj.label})` : "",
          (subj.estimatedSize || subj.estimatedWeight) ? `[Est. Size/Weight] ${[subj.estimatedSize, subj.estimatedWeight].filter(Boolean).join(" | ")}` : ""
        ].filter(Boolean).join("\n");
        openLogModalWithPrefill({
          commonName: subj.commonName,
          scientificName: subj.scientificName || "",
          kingdom: subj.kingdom || "",
          phylum: subj.phylum || "",
          taxClass: subj.taxClass || "",
          order: subj.order || "",
          group: subj.group || "",
          family: subj.family || "",
          genus: subj.genus || "",
          origin: subj.origin || "wild",
          status: subj.status || "native",
          conservation: subj.conservation || "DD",
          location: aiContext.location || DEFAULT_LOCATION,
          notes: extraNote
        }, true);
        if (aiContext.photoDataUrl) setPhotoPreview(aiContext.photoDataUrl);
        if (subj.conditionOrSign && CONDITION_OPTIONS.some((c) => c.value === subj.conditionOrSign)) {
          setConditionValue(subj.conditionOrSign);
        }
        if (aiContext.pendingExif?.datetime) $("inputDatetime").value = aiContext.pendingExif.datetime;
        if (aiContext.pendingExif && hasValidCoords(aiContext.pendingExif.lat, aiContext.pendingExif.lng)) {
          applyExifCoordsToForm(aiContext.pendingExif.lat, aiContext.pendingExif.lng, $("exifStatusMsg"));
        }
        showToast("Subject Ready!", `Pre-filled "${subj.commonName}" — photo kept in Smart AI ID so you can log the others too!`, "success", { duration: 4500 });
      });
    });

    wrap.querySelectorAll("[data-subj-focus]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const subj = (aiContext.lastResult?.detectedSubjects || [])[Number(btn.dataset.subjFocus)];
        if (!subj) return;
        const focusHint = `Focus strictly on: ${subj.label || subj.commonName}${subj.positionHint ? ` (${subj.positionHint})` : ""}. Give full ranked candidates, traits, size/weight, and color specifically for THIS subject only.`;
        if ($("aiHintInput")) $("aiHintInput").value = focusHint;
        await runAiVisionAnalysis(false);
      });
    });

    $("aiRefineSubmitBtn")?.addEventListener("click", async () => {
      const reason = ($("aiRefineReasonInput")?.value || "").trim();
      if (!reason) {
        setAiStatus("Tell the AI a quick reason why the previous matches didn't fit (or tap a chip above).", "warn");
        $("aiRefineReasonInput")?.focus();
        return;
      }
      // Remember every previously shown candidate to exclude in the next pass
      (aiContext.lastCandidates || []).forEach((c) => {
        const nm = String(c?.commonName || "").trim();
        if (nm && !aiExcludedSpecies.some((x) => x.toLowerCase() === nm.toLowerCase())) {
          aiExcludedSpecies.push(nm);
        }
      });
      aiRefineFeedback.push(reason);
      await runAiVisionAnalysis(true);
    });

    // Fetch real online reference photos for every candidate in parallel
    enrichAiCandidatePhotos(aiContext.lastCandidates, token);
  }

  async function applyAiCandidate(idx) {
    const candidate = aiContext.lastCandidates[idx];
    if (!candidate) return;

    let enriched = { ...candidate };
    // If candidate came from iNaturalist summary search, fetch full ancestors
    if (candidate.source === "inat" && candidate.inatId) {
      try {
        const full = await fetchFullInatTaxon(candidate.inatId);
        if (full) {
          const tax = extractTaxonomyFromInat(full);
          enriched = { ...enriched, ...tax };
        }
      } catch {
        // use summary fields
      }
    }

    const appendTraits = $("aiAppendTraitsCheck").checked;
    const traitNotes = appendTraits && AI ? AI.formatTraitsForNotes(aiContext.lastResult, enriched) : "";
    const tagSummary = appendTraits && aiContext.selectedTags.size && !traitNotes
      ? `[Observed Traits] ${Array.from(aiContext.selectedTags).join(", ")}`
      : "";
    const extraNote = [traitNotes, tagSummary].filter(Boolean).join("\n");

    const detectedCondition = aiContext.lastResult?.traits?.conditionOrSign;
    const detectedVariant = aiContext.lastResult?.traits?.variantMutation;

    closeModal("aiIdModal");

    if (aiContext.sourceMode === "logForm") {
      applyTaxonomyFields(enriched, true);
      if (aiContext.photoDataUrl && !state.currentPhotoDataUrl) {
        setPhotoPreview(aiContext.photoDataUrl);
      }
      if (detectedCondition && CONDITION_OPTIONS.some((c) => c.value === detectedCondition)) {
        setConditionValue(detectedCondition);
      }
      if (detectedVariant && $("inputVariant") && DATA.VARIANT_MUTATION_OPTIONS?.some((v) => v.key === detectedVariant)) {
        $("inputVariant").value = detectedVariant;
      }
      if (extraNote) {
        const cur = $("inputNotes").value.trim();
        $("inputNotes").value = cur ? `${cur}\n${extraNote}` : extraNote;
      }
      if (aiContext.pendingExif?.datetime) $("inputDatetime").value = aiContext.pendingExif.datetime;
      if (aiContext.pendingExif && hasValidCoords(aiContext.pendingExif.lat, aiContext.pendingExif.lng)) {
        applyExifCoordsToForm(aiContext.pendingExif.lat, aiContext.pendingExif.lng, $("exifStatusMsg"));
      }
      setLookupStatus(`Applied AI ID: "${enriched.commonName}" (review & save when ready).`, "success");
    } else if (aiContext.sourceMode === "card" && aiContext.sightingId) {
      openLogModalEdit(aiContext.sightingId);
      applyTaxonomyFields(enriched, true);
      if (aiContext.photoDataUrl) setPhotoPreview(aiContext.photoDataUrl);
      if (aiContext.videoFile) {
        clearVideoPreviewState();
        state.currentVideoFile = aiContext.videoFile;
        state.currentVideoObjectUrl = URL.createObjectURL(aiContext.videoFile);
        const vid = $("photoPreviewVideo");
        if (vid) { vid.src = state.currentVideoObjectUrl; vid.classList.remove("hidden"); }
        $("photoPreviewImg")?.classList.add("hidden");
        $("photoPreviewVideoTag")?.classList.remove("hidden");
        $("photoPreviewWrap")?.classList.remove("hidden");
      }
      if (aiAudioBlob && activeAiMode === "sound") {
        setLogAudioBlob(aiAudioBlob);
        setConditionValue("call");
      }
      if (detectedCondition && CONDITION_OPTIONS.some((c) => c.value === detectedCondition)) {
        setConditionValue(detectedCondition);
      }
      if (detectedVariant && $("inputVariant") && DATA.VARIANT_MUTATION_OPTIONS?.some((v) => v.key === detectedVariant)) {
        $("inputVariant").value = detectedVariant;
      }
      if (aiContext.pendingExif?.datetime) $("inputDatetime").value = aiContext.pendingExif.datetime;
      if (aiContext.pendingExif && hasValidCoords(aiContext.pendingExif.lat, aiContext.pendingExif.lng)) {
        applyExifCoordsToForm(aiContext.pendingExif.lat, aiContext.pendingExif.lng, $("exifStatusMsg"));
      }
      if (extraNote) {
        const cur = $("inputNotes").value.trim();
        $("inputNotes").value = cur ? `${cur}\n${extraNote}` : extraNote;
      }
      setLookupStatus(`Applied AI ID: "${enriched.commonName}" — click Update Sighting to save.`, "success");
    } else {
      openLogModalWithPrefill({
        ...enriched,
        location: aiContext.location || DEFAULT_LOCATION,
        notes: extraNote
      }, true);
      if (aiContext.photoDataUrl) setPhotoPreview(aiContext.photoDataUrl);
      if (aiContext.videoFile) {
        clearVideoPreviewState();
        state.currentVideoFile = aiContext.videoFile;
        state.currentVideoObjectUrl = URL.createObjectURL(aiContext.videoFile);
        const vid = $("photoPreviewVideo");
        if (vid) { vid.src = state.currentVideoObjectUrl; vid.classList.remove("hidden"); }
        $("photoPreviewImg")?.classList.add("hidden");
        $("photoPreviewVideoTag")?.classList.remove("hidden");
        $("photoPreviewWrap")?.classList.remove("hidden");
      }
      if (aiAudioBlob && activeAiMode === "sound") {
        setLogAudioBlob(aiAudioBlob);
        setConditionValue("call");
      }
      if (detectedCondition && CONDITION_OPTIONS.some((c) => c.value === detectedCondition)) {
        setConditionValue(detectedCondition);
      }
      if (detectedVariant && $("inputVariant") && DATA.VARIANT_MUTATION_OPTIONS?.some((v) => v.key === detectedVariant)) {
        $("inputVariant").value = detectedVariant;
      }
      if (aiContext.pendingExif?.datetime) $("inputDatetime").value = aiContext.pendingExif.datetime;
      if (aiContext.pendingExif && hasValidCoords(aiContext.pendingExif.lat, aiContext.pendingExif.lng)) {
        applyExifCoordsToForm(aiContext.pendingExif.lat, aiContext.pendingExif.lng, $("exifStatusMsg"));
      }
    }

    showToast("ID Applied", `Pre-filled "${enriched.commonName}" in the Sighting form.`, "success");
  }

  let aiPhotoSeq = 0;

  async function processAiPhotoFile(file, sourceLabel = "Photo") {
    if (!file) return;
    const mySeq = ++aiPhotoSeq;
    const dropBox = $("aiPhotoDropBox");
    if (dropBox) dropBox.classList.add("is-processing");

    // Video attachment path for Smart AI ID: grab crisp frame so AI can identify right from a video!
    if (isVideoFile(file)) {
      setAiStatus("Extracting a crisp video frame for Smart AI ID...", "info");
      try {
        const { posterDataUrl, durationSec } = await extractVideoPosterAndMeta(file, 720);
        if (mySeq !== aiPhotoSeq) return;
        aiContext.videoFile = file;
        const vidUrl = URL.createObjectURL(file);
        setAiPhoto(posterDataUrl, vidUrl);
        const durText = formatVideoDuration(durationSec);
        setAiStatus(
          `Video frame ready${durText ? ` (${durText})` : ""}! Click "Analyze Photo with AI" to identify right from the video.`,
          "success"
        );
      } catch (err) {
        if (mySeq !== aiPhotoSeq) return;
        setAiStatus(err?.message || "Could not read that video.", "warn");
        showToast("Video Error", err?.message || "Could not read that video.", "error", { duration: 7000 });
      } finally {
        if (mySeq === aiPhotoSeq && dropBox) dropBox.classList.remove("is-processing");
      }
      return;
    }

    aiContext.videoFile = null;
    setAiStatus(`Processing ${sourceLabel.toLowerCase()} & reading EXIF metadata...`, "info");

    try {
      // Run compression & EXIF extraction IN PARALLEL so preview appears fast and never hangs
      const [compressedRes, exifRes] = await Promise.allSettled([
        compressImageToDataUrl(file, 720, 0.70),
        extractExifGpsAndDate(file)
      ]);

      if (mySeq !== aiPhotoSeq) return;
      if (compressedRes.status === "rejected") {
        throw compressedRes.reason || new Error("Could not process that image.");
      }

      const exifData = exifRes.status === "fulfilled" && exifRes.value ? exifRes.value : { datetime: null, lat: null, lng: null };
      aiContext.pendingExif = exifData;
      if (exifData.datetime) aiContext.datetime = exifData.datetime;
      if (hasValidCoords(exifData.lat, exifData.lng)) {
        aiContext.location = `${exifData.lat.toFixed(6)}, ${exifData.lng.toFixed(6)}`;
        reverseGeocodeCoords(exifData.lat, exifData.lng).then((place) => {
          if (place && mySeq === aiPhotoSeq && aiContext.pendingExif === exifData) {
            aiContext.location = place;
            setAiStatus(`${sourceLabel} ready! Found exact GPS (${place}). Click "Analyze Photo with AI" or "Search Clues (No Key)".`, "success");
          }
        }).catch(() => {});
      }
      const shouldAppend = Boolean(Array.isArray(aiContext.photoDataUrls) && aiContext.photoDataUrls.length > 0 && !aiContext.videoFile && sourceLabel !== "Initial");
      if (shouldAppend && aiContext.photoDataUrls.length >= 6) {
        setAiStatus("Already at the max of 6 angles! Remove one or click Clear All to swap photos.", "warn");
        return;
      }
      setAiPhoto(compressedRes.value, "", { append: shouldAppend });
      const totalAngles = (aiContext.photoDataUrls || []).length;
      const angleLabel = totalAngles > 1 ? ` (${totalAngles} angles ready for multi-angle ID!)` : "";
      setAiStatus(
        hasValidCoords(exifData.lat, exifData.lng)
          ? `${sourceLabel} added${angleLabel}! Detected exact GPS (${exifData.lat.toFixed(5)}, ${exifData.lng.toFixed(5)}) — resolving place name...`
          : `${sourceLabel} ready${angleLabel}! Add more angles (up to 6) or click "Analyze Photo with AI".`,
        hasValidCoords(exifData.lat, exifData.lng) ? "success" : "info"
      );
    } catch (err) {
      if (mySeq !== aiPhotoSeq) return;
      setAiStatus(err?.message || "Could not process that image.", "warn");
      showToast("Image Error", err?.message || "Could not process that image.", "error", { duration: 7000 });
    } finally {
      if (mySeq === aiPhotoSeq && dropBox) dropBox.classList.remove("is-processing");
    }
  }

  async function handleAiPhotoFileChange(e) {
    const files = Array.from(e.target.files || []).slice(0, 6);
    if (!files.length) return;
    for (let i = 0; i < files.length; i++) {
      await processAiPhotoFile(files[i], files.length > 1 ? `Angle ${i + 1}` : "Photo");
    }
    e.target.value = "";
  }

  async function readImageFromClipboardApi() {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== "function") {
      throw new Error("Press Ctrl+V (or Cmd+V) directly to paste your image.");
    }
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imgType = item.types.find((t) => t.startsWith("image/"));
      if (imgType) {
        const blob = await item.getType(imgType);
        return new File([blob], `pasted-${Date.now()}.${imgType.split("/")[1] || "png"}`, { type: imgType });
      }
    }
    throw new Error("No image found on your clipboard. Copy an image or take a screenshot first, then click Paste (or press Ctrl+V).");
  }

  function extractImageFileFromDataTransfer(dt) {
    if (!dt) return null;
    const isMedia = (f) => {
      if (!f) return false;
      const t = String(f.type || "").toLowerCase();
      return t.startsWith("image/") || t.startsWith("video/") || /\.(mp4|webm|mov|m4v|3gp|jpg|jpeg|png|webp|heic|heif)$/i.test(String(f.name || ""));
    };
    if (dt.items) {
      for (const item of dt.items) {
        if (item.kind === "file") {
          const f = item.getAsFile();
          if (isMedia(f)) return f;
        }
      }
    }
    if (dt.files && dt.files.length) {
      for (const f of dt.files) {
        if (isMedia(f)) return f;
      }
    }
    return null;
  }

  async function runAiVisionAnalysis(isRefinement = false) {
    if (!AI) return;
    if (!isRefinement) {
      resetAiRefinementState();
    }
    const key = AI.getApiKey();
    if (!key) {
      $("aiSettingsPanel").classList.remove("hidden");
      $("toggleAiSettingsBtn").textContent = "Hide Settings";
      setAiStatus("Add your Gemini API key above to use Smart AI ID (or click \"Search Clues (No Key)\" below).", "warn");
      $("aiApiKeyInput").focus();
      return;
    }

    // Sound / Call AI Identification mode
    if (activeAiMode === "sound") {
      if (!aiAudioBlob) {
        setAiStatus("Record or upload a wildlife sound clip first!", "warn");
        return;
      }
      if (aiAudioBlob.size > 12 * 1024 * 1024) {
        setAiStatus("Audio clip is too large for AI ID (max ~12 MB). Record a shorter 5–30 second clip.", "warn");
        return;
      }
      if (aiAbortController) aiAbortController.abort();
      aiAbortController = new AbortController();
      $("runAiVisionBtn").disabled = true;
      $("cancelAiRunBtn").classList.remove("hidden");
      setAiStatus(`Listening with ${AI.getModel()} (analyzing bird/frog/insect/mammal vocalizations)...`, "info");
      try {
        const audioBase64 = await blobToBase64NoPrefix(aiAudioBlob);
        const result = await AI.identifySoundWithGemini({
          apiKey: key,
          model: AI.getModel(),
          audioBase64,
          audioMimeType: aiAudioBlob.type || "audio/webm",
          location: aiContext.location,
          datetime: aiContext.datetime,
          notes: aiContext.notes,
          hint: $("aiHintInput").value.trim(),
          focusTags: Array.from(aiContext.selectedTags),
          excludedSpecies: isRefinement ? aiExcludedSpecies : [],
          refinementFeedback: isRefinement ? aiRefineFeedback : [],
          signal: aiAbortController.signal,
          onProgress: (msg) => setAiStatus(msg, "info")
        });
        renderAiResults(result, true);
        const modelNote = result.usedFallback ? ` (switched to ${result.usedModel})` : ` (${result.usedModel})`;
        setAiStatus(`Found ${result.candidates.length} ranked sound match${result.candidates.length === 1 ? "" : "es"}${modelNote}. Clicking "Use This ID" logs it as a Call / Sound sign!`, "success");
      } catch (err) {
        if (err.name === "AbortError") setAiStatus("Sound analysis cancelled.", "warn");
        else setAiStatus(`AI Sound ID error: ${err.message || "Request failed."}`, "warn");
      } finally {
        $("runAiVisionBtn").disabled = false;
        $("cancelAiRunBtn").classList.add("hidden");
        aiAbortController = null;
      }
      return;
    }

    if (!aiContext.photoDataUrl) {
      setAiStatus("Upload a photo or video first so AI can inspect its species, breed, morph, age, and sex.", "warn");
      return;
    }

    if (aiAbortController) aiAbortController.abort();
    aiAbortController = new AbortController();

    $("runAiVisionBtn").disabled = true;
    $("cancelAiRunBtn").classList.remove("hidden");
    const allAngles = Array.isArray(aiContext.photoDataUrls) && aiContext.photoDataUrls.length
      ? aiContext.photoDataUrls
      : (aiContext.photoDataUrl ? [aiContext.photoDataUrl] : []);
    setAiStatus(`Analyzing ${allAngles.length > 1 ? `${allAngles.length} photo angles` : "photo"} with ${AI.getModel()} (checking species, breeds, colors, morphs, size, weight & field marks)...`, "info");

    try {
      const result = await AI.identifyPhotoWithGemini({
        dataUrl: aiContext.photoDataUrl,
        dataUrls: allAngles,
        location: aiContext.location,
        datetime: aiContext.datetime,
        notes: aiContext.notes,
        hint: $("aiHintInput").value.trim(),
        traitTags: Array.from(aiContext.selectedTags),
        multiSubject: Boolean($("aiMultiSubjectToggle")?.checked),
        excludedSpecies: isRefinement ? aiExcludedSpecies : [],
        refinementFeedback: isRefinement ? aiRefineFeedback : [],
        apiKey: key,
        model: AI.getModel(),
        signal: aiAbortController.signal,
        onProgress: (msg) => setAiStatus(msg, "info")
      });
      renderAiResults(result, true);
      const modelNote = result.usedFallback
        ? ` (switched automatically to ${result.usedModel} because your primary model was busy)`
        : ` (${result.usedModel})`;
      setAiStatus(`Found ${result.candidates.length} ranked possibilities with age, health & trait analysis${modelNote}.`, "success");
    } catch (err) {
      if (err.name === "AbortError") {
        setAiStatus("Analysis cancelled.", "warn");
      } else {
        setAiStatus(`AI ID error: ${err.message || "Request failed."}`, "warn");
      }
    } finally {
      $("runAiVisionBtn").disabled = false;
      $("cancelAiRunBtn").classList.add("hidden");
      aiAbortController = null;
    }
  }

  async function runAiClueSearch() {
    const query = $("aiHintInput").value.trim();
    if (!query || query.length < 2) {
      setAiStatus("Type visual clues or a species name (e.g. \"hawk\", \"alligator\", \"dark morph owl\", \"green frog\") to search possible matches.", "warn");
      $("aiHintInput").focus();
      return;
    }

    if (aiAbortController) aiAbortController.abort();
    aiAbortController = new AbortController();

    $("runClueSearchBtn").disabled = true;
    $("cancelAiRunBtn").classList.remove("hidden");
    setAiStatus(`Searching local DB & iNaturalist taxa for "${query}"...`, "info");

    const localMatches = searchLocalDb(query).map((s) => ({
      ...s,
      category: s.scientificName.split(/\s+/).length >= 3 ? "subspecies" : "species",
      reasoning: "Matched in your local Florida Panhandle quick-search DB.",
      breedMorphDetail: aiContext.selectedTags.size ? `Selected traits: ${Array.from(aiContext.selectedTags).join(", ")}` : "",
      source: "local"
    }));

    let inatMatches = [];
    try {
      const strippedQuery = stripStageWordsFromQuery(query);
      const searchQueries = strippedQuery && strippedQuery.toLowerCase() !== query.toLowerCase()
        ? [strippedQuery, query]
        : [query];

      for (const sq of searchQueries) {
        const url = `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(sq)}&rank=species,subspecies&per_page=8&is_active=true`;
        const res = await fetch(url, { signal: aiAbortController.signal });
        if (res.ok) {
          const json = await res.json();
          const results = Array.isArray(json.results) ? json.results : [];
          if (results.length) {
            inatMatches = results.map((t) => {
              const tax = extractTaxonomyFromInat(t);
              return {
                ...tax,
                inatId: t.id,
                thumb: t.default_photo?.medium_url || t.default_photo?.square_url || "",
                fullThumb: t.default_photo?.large_url || t.default_photo?.medium_url || t.default_photo?.square_url || "",
                refSource: t.default_photo ? "iNaturalist" : "",
                category: t.rank === "subspecies" ? "subspecies" : "species",
                reasoning: "Live match from iNaturalist global described taxa.",
                breedMorphDetail: aiContext.selectedTags.size ? `Selected traits: ${Array.from(aiContext.selectedTags).join(", ")}` : "",
                source: "inat"
              };
            });
            break;
          }
        }
      }
    } catch (err) {
      if (err.name === "AbortError") {
        setAiStatus("Search cancelled.", "warn");
        $("runClueSearchBtn").disabled = false;
        $("cancelAiRunBtn").classList.add("hidden");
        aiAbortController = null;
        return;
      }
    } finally {
      $("runClueSearchBtn").disabled = false;
      $("cancelAiRunBtn").classList.add("hidden");
      aiAbortController = null;
    }

    // Deduplicate by scientific name
    const seen = new Set();
    const combined = [];
    [...localMatches, ...inatMatches].forEach((c) => {
      const key = (c.scientificName || c.commonName).toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(c);
      }
    });

    renderAiResults({ candidates: combined }, false);
    setAiStatus(
      combined.length
        ? `Showing ${combined.length} possible matches from Local DB & iNaturalist. Add a Gemini API key for full photo vision ID.`
        : `No matches found for "${query}". Try a broader word or add a Gemini key to analyze the photo directly.`,
      combined.length ? "success" : "warn"
    );
  }

  // ---------- Backup & Restore ----------
  function refreshBackupStats() {
    const photoKb = (estimateSightingsPhotoBytes(state.sightings) / 1024).toFixed(1);
    const lsKb = (estimateTotalLocalStorageBytes() / 1024).toFixed(1);
    $("backupSightingCount").textContent = String(state.sightings.length);
    $("backupStorageSize").textContent = `${photoKb} KB`;
    if ($("backupLocalStorageSize")) $("backupLocalStorageSize").textContent = `${lsKb} KB`;
    const badge = $("backupEngineBadge");
    if (badge) {
      openWildSpotIdb().then((db) => {
        if (db) {
          badge.className = "lookup-status success";
          badge.textContent = `IndexedDB Active (large capacity — hundreds of MB+). localStorage keeps a slim ${lsKb} KB backup so you won't hit the 5 MB limit.`;
        } else {
          badge.className = "lookup-status warn";
          badge.textContent = `IndexedDB unavailable — using localStorage fallback (${lsKb} KB used). Click Optimize Photos to shrink images.`;
        }
      });
    }
  }

  async function optimizeAllSavedPhotos() {
    const btn = $("optimizePhotosBtn");
    if (!btn) return;
    btn.disabled = true;
    const origText = btn.textContent;
    btn.textContent = "Optimizing...";

    const beforeBytes = estimateSightingsPhotoBytes(state.sightings);
    let optimizedCount = 0;

    try {
      for (const s of state.sightings) {
        if (s.photo && s.photo.startsWith("data:image/") && s.photo.length > 42000) {
          const next = await recompressDataUrlPhoto(s.photo, 720, 0.68);
          if (next && next.length < s.photo.length) {
            s.photo = next;
            optimizedCount++;
          }
        }
      }
      const afterBytes = estimateSightingsPhotoBytes(state.sightings);
      const savedKb = Math.max(0, (beforeBytes - afterBytes) / 1024).toFixed(0);
      const pct = beforeBytes > 0 ? Math.round(((beforeBytes - afterBytes) / beforeBytes) * 100) : 0;

      saveSightings(true);
      renderAll();
      refreshBackupStats();

      if (optimizedCount > 0) {
        if (CLOUD?.getCurrentUser()) {
          CLOUD.upsertAllSightings(state.sightings).catch(() => {});
        }
        showToast("Photos Optimized!", `Shrank ${optimizedCount} photo${optimizedCount === 1 ? "" : "s"} — saved ${savedKb} KB (${pct}% smaller)!`, "success", { duration: 6000 });
      } else {
        showToast("Already Compact", "All your saved photos are already optimized!", "info");
      }
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }

  function downloadJsonBackup() {
    const payload = {
      app: "WildSpot",
      version: 1,
      exportedAt: new Date().toISOString(),
      sightings: state.sightings
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "wildspot-backup.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Backup Downloaded", "Saved wildspot-backup.json to your device.", "success");
  }

  function handleRestoreBackupFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => showToast("Restore Failed", "Could not read the selected file.", "error");
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.sightings) ? parsed.sightings : null);
        if (!incoming) throw new Error("Invalid backup format");

        state.sightings = mergeWithPreloaded(incoming);
        saveSightings(true);
        lastFittedOnce = false;
        renderAll();
        refreshBackupStats();
        showToast("Backup Restored", `Loaded ${state.sightings.length} sightings.`, "success");
      } catch {
        showToast("Invalid JSON Backup", "Expected a wildspot-backup.json array or export object.", "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  // ---------- Lightbox & Modal Helpers ----------
  const openModalStack = [];

  function syncModalStackVisuals() {
    document.querySelectorAll(".modal-backdrop").forEach((el) => {
      el.classList.remove("is-underlay", "is-top");
    });
    for (let i = 0; i < openModalStack.length; i++) {
      const el = $(openModalStack[i]);
      if (!el || el.classList.contains("hidden")) continue;
      if (i === openModalStack.length - 1) el.classList.add("is-top");
      else el.classList.add("is-underlay");
    }
  }

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove("hidden");
    const existingIdx = openModalStack.indexOf(id);
    if (existingIdx !== -1) openModalStack.splice(existingIdx, 1);
    openModalStack.push(id);
    syncModalStackVisuals();
    document.body.style.overflow = "hidden";
  }

  // ---------- Wildlife Sound Recording, Audio Signs & Sound AI ID ----------
  let activeAiMode = "photo"; // "photo" | "sound"
  let aiAudioBlob = null;
  let aiAudioObjUrl = "";
  let activeRecorder = null; // { mr, stream, timer, target: "ai"|"log", startedAt }

  function pickAudioRecorderMime() {
    if (typeof MediaRecorder === "undefined") return "";
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/ogg;codecs=opus"
    ];
    for (const m of candidates) {
      if (typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(m)) {
        return m;
      }
    }
    return "";
  }

  function blobToBase64NoPrefix(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || "");
        const idx = res.indexOf(",");
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error("Could not read audio clip."));
      reader.readAsDataURL(blob);
    });
  }

  function switchAiMode(mode) {
    activeAiMode = mode === "sound" ? "sound" : "photo";
    $("aiModePhotoBtn")?.classList.toggle("active", activeAiMode === "photo");
    $("aiModeSoundBtn")?.classList.toggle("active", activeAiMode === "sound");
    $("aiPhotoInputSection")?.classList.toggle("hidden", activeAiMode !== "photo");
    $("aiSoundInputSection")?.classList.toggle("hidden", activeAiMode !== "sound");
    const runBtnSpan = $("runAiVisionBtn")?.querySelector("span");
    if (runBtnSpan) {
      runBtnSpan.textContent = activeAiMode === "sound" ? "Analyze Sound with AI" : "Analyze Photo with AI";
    }
    setAiStatus("");
  }

  function clearLogAudioState() {
    if (state.currentAudioObjectUrl) {
      URL.revokeObjectURL(state.currentAudioObjectUrl);
      state.currentAudioObjectUrl = "";
    }
    state.currentAudioBlob = null;
    state.currentAudioPath = "";
    const ap = $("logAudioPreview");
    if (ap) { try { ap.pause(); } catch {} ap.removeAttribute("src"); }
    $("logAudioPreviewWrap")?.classList.add("hidden");
  }

  function setLogAudioBlob(blob) {
    clearLogAudioState();
    if (!blob) return;
    state.currentAudioBlob = blob;
    state.currentAudioObjectUrl = URL.createObjectURL(blob);
    const ap = $("logAudioPreview");
    if (ap) ap.src = state.currentAudioObjectUrl;
    $("logAudioPreviewWrap")?.classList.remove("hidden");
    // Auto-switch condition to Call / Sound sign if user hasn't picked a different sign or photo
    if (!state.currentPhotoDataUrl && $("inputCondition")?.value === "alive") {
      setConditionValue("call");
    }
  }

  function clearAiAudioState() {
    if (aiAudioObjUrl) {
      URL.revokeObjectURL(aiAudioObjUrl);
      aiAudioObjUrl = "";
    }
    aiAudioBlob = null;
    const ap = $("aiAudioPreview");
    if (ap) { try { ap.pause(); } catch {} ap.removeAttribute("src"); ap.classList.add("hidden"); }
    $("clearAiAudioBtn")?.classList.add("hidden");
  }

  function setAiAudioBlob(blob) {
    clearAiAudioState();
    if (!blob) return;
    aiAudioBlob = blob;
    aiAudioObjUrl = URL.createObjectURL(blob);
    const ap = $("aiAudioPreview");
    if (ap) { ap.src = aiAudioObjUrl; ap.classList.remove("hidden"); }
    $("clearAiAudioBtn")?.classList.remove("hidden");
  }

  function stopActiveRecording() {
    if (!activeRecorder) return;
    const rec = activeRecorder;
    activeRecorder = null;
    clearInterval(rec.timer);
    try { if (rec.mr && rec.mr.state !== "inactive") rec.mr.stop(); } catch {}
    try { rec.stream?.getTracks?.().forEach((t) => t.stop()); } catch {}
    $("aiRecordSoundBtn")?.classList.remove("is-recording");
    if ($("aiRecordSoundLabel")) $("aiRecordSoundLabel").textContent = "Start Recording";
    $("aiSoundTimer")?.classList.add("hidden");
    $("logRecordSoundBtn")?.classList.remove("is-recording");
    if ($("logRecordSoundLabel")) $("logRecordSoundLabel").textContent = "Record Sound";
    $("logSoundTimer")?.classList.add("hidden");
  }

  async function toggleMicRecording(target = "ai") {
    if (activeRecorder) {
      stopActiveRecording();
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || typeof MediaRecorder === "undefined") {
      showToast("Recording Unsupported", "This browser doesn't allow live mic recording — tap Upload Audio instead.", "warn");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickAudioRecorderMime();
      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks = [];
      const startedAt = Date.now();
      const btn = target === "ai" ? $("aiRecordSoundBtn") : $("logRecordSoundBtn");
      const label = target === "ai" ? $("aiRecordSoundLabel") : $("logRecordSoundLabel");
      const timerEl = target === "ai" ? $("aiSoundTimer") : $("logSoundTimer");

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      mr.onstop = () => {
        try { stream.getTracks().forEach((t) => t.stop()); } catch {}
        if (!chunks.length) return;
        const finalType = mr.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunks, { type: finalType });
        if (target === "ai") {
          setAiAudioBlob(blob);
          setAiStatus(`Sound recorded (${Math.max(1, Math.round((Date.now() - startedAt) / 1000))}s)! Tap "Analyze Sound with AI" to identify it.`, "success");
        } else {
          setLogAudioBlob(blob);
          showToast("Sound Attached!", "Recorded clip attached as a Call / Sound sign.", "success");
        }
      };

      btn?.classList.add("is-recording");
      if (label) label.textContent = "Stop Recording";
      if (timerEl) { timerEl.textContent = target === "ai" ? "0:00 / 1:00" : "0:00"; timerEl.classList.remove("hidden"); }

      const timer = setInterval(() => {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        const mm = Math.floor(secs / 60);
        const ss = String(secs % 60).padStart(2, "0");
        if (timerEl) timerEl.textContent = target === "ai" ? `${mm}:${ss} / 1:00` : `${mm}:${ss}`;
        if (secs >= 60) stopActiveRecording();
      }, 300);

      activeRecorder = { mr, stream, timer, target, startedAt };
      mr.start();
    } catch (err) {
      showToast("Microphone Blocked", err?.message || "Allow microphone permission to record wildlife sounds.", "warn");
    }
  }

  function bindAudioPlayButtons(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll("[data-play-audio-path]").forEach((btn) => {
      btn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const path = btn.dataset.playAudioPath;
        if (!path || !CLOUD?.createSignedVideoUrl) {
          showToast("Sign In Needed", "Sign in online to stream recorded audio clips.", "info");
          return;
        }
        const card = btn.closest(".sighting-card");
        const body = card?.querySelector(".card-body");
        if (!body) return;
        const existing = body.querySelector(".card-audio-player");
        if (existing) {
          existing.remove();
          return;
        }
        btn.textContent = "Loading...";
        try {
          const signedUrl = await CLOUD.createSignedVideoUrl(path);
          btn.innerHTML = "&#9834; AUDIO";
          if (!signedUrl) {
            showToast("Audio Unavailable", "Could not load this recording while offline.", "warn");
            return;
          }
          const audio = document.createElement("audio");
          audio.className = "card-audio-player";
          audio.controls = true;
          audio.autoplay = true;
          audio.src = signedUrl;
          audio.addEventListener("click", (e) => e.stopPropagation());
          body.appendChild(audio);
        } catch {
          btn.innerHTML = "&#9834; AUDIO";
          showToast("Audio Unavailable", "Could not stream this recording.", "warn");
        }
      });
    });
  }

  // ==================== In-App Instant Camera ID Mode ====================
  let cameraStream = null;
  let cameraVideoTrack = null;
  let cameraFacingMode = "environment"; // Rear camera by default on phones
  let cameraMode = "instant"; // "instant" (auto-run AI ID) or "attach" (Photo Only)
  let cameraTarget = "standalone"; // "standalone" | "aiModal" | "logForm"
  let cameraTorchOn = false;
  let cameraStarting = false;

  function setCameraStatus(text, tone = "info") {
    const el = $("cameraStatusBadge");
    if (!el) return;
    el.textContent = text;
    el.classList.remove("live", "warn");
    if (tone === "live") el.classList.add("live");
    else if (tone === "warn") el.classList.add("warn");
  }

  let cameraMediaRecorder = null;
  let cameraRecChunks = [];
  let cameraRecTimerId = null;
  let cameraRecSeconds = 0;
  let cameraPendingReviewDataUrl = "";
  let cameraPinchStartDist = 0;
  let cameraPinchStartZoom = 1;
  let cameraDigitalZoom = 1;

  function syncCameraModeUI() {
    $("cameraModeInstantBtn")?.classList.toggle("active", cameraMode === "instant");
    $("cameraModeAttachBtn")?.classList.toggle("active", cameraMode === "attach");
    $("cameraModeVideoBtn")?.classList.toggle("active", cameraMode === "video");
    const shutter = $("cameraShutterBtn");
    if (shutter) {
      shutter.classList.toggle("instant-mode", cameraMode === "instant");
      shutter.classList.toggle("video-mode", cameraMode === "video");
      shutter.classList.toggle("recording", Boolean(cameraMediaRecorder && cameraMediaRecorder.state === "recording"));
      shutter.title = cameraMode === "video"
        ? (cameraMediaRecorder && cameraMediaRecorder.state === "recording" ? "Stop Recording" : "Start Video Clip (max 30s)")
        : (cameraMode === "instant" ? "Snap & Instant AI ID" : "Take Photo Only");
      shutter.setAttribute("aria-label", shutter.title);
    }
    const hint = document.querySelector(".reticle-hint");
    if (hint) {
      hint.textContent = cameraMode === "video"
        ? "Tap shutter to record up to 30s clip"
        : (cameraMode === "instant"
          ? "Tap to focus • pinch to zoom • Instant AI ID"
          : "Tap to focus • pinch to zoom • Photo Only");
    }
  }

  function stopCameraVideoRecording() {
    if (cameraRecTimerId) {
      clearInterval(cameraRecTimerId);
      cameraRecTimerId = null;
    }
    $("cameraRecTimer")?.classList.add("hidden");
    if (cameraMediaRecorder && cameraMediaRecorder.state === "recording") {
      try { cameraMediaRecorder.stop(); } catch {}
    }
    syncCameraModeUI();
  }

  function startOrStopCameraVideo() {
    if (cameraMediaRecorder && cameraMediaRecorder.state === "recording") {
      stopCameraVideoRecording();
      return;
    }
    if (!cameraStream || typeof MediaRecorder === "undefined") {
      showToast("Video Unavailable", "In-app video recording is not supported on this browser — use Native Camera.", "warn");
      return;
    }
    cameraRecChunks = [];
    const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"].find((m) => {
      try { return MediaRecorder.isTypeSupported(m); } catch { return false; }
    }) || "";
    try {
      cameraMediaRecorder = new MediaRecorder(cameraStream, mimeType ? { mimeType } : undefined);
    } catch (err) {
      showToast("Video Error", err?.message || "Could not start video recorder.", "error");
      return;
    }
    cameraMediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) cameraRecChunks.push(ev.data);
    };
    cameraMediaRecorder.onstop = async () => {
      const chunks = cameraRecChunks.slice();
      cameraRecChunks = [];
      const blobType = mimeType || "video/webm";
      cameraMediaRecorder = null;
      syncCameraModeUI();
      if (!chunks.length) return;
      const ext = blobType.includes("mp4") ? "mp4" : "webm";
      const file = new File(chunks, `wildspot-clip-${Date.now()}.${ext}`, { type: blobType });
      stopCameraStream();
      closeModal("cameraIdModal");
      if ($("logModal")?.classList.contains("hidden")) openLogModalNew();
      await processSightingPhotoFile(file, "Camera video");
      showToast("Video Clip Ready!", "Attached your in-app clip to the sighting form.", "success");
    };
    cameraRecSeconds = 0;
    const timerEl = $("cameraRecTimer");
    if (timerEl) { timerEl.textContent = "REC 0:00"; timerEl.classList.remove("hidden"); }
    cameraRecTimerId = setInterval(() => {
      cameraRecSeconds++;
      if (timerEl) timerEl.textContent = `REC 0:${String(cameraRecSeconds).padStart(2, "0")}`;
      if (cameraRecSeconds >= 30) stopCameraVideoRecording();
    }, 1000);
    cameraMediaRecorder.start(250);
    syncCameraModeUI();
  }

  function showCameraReview(dataUrl) {
    cameraPendingReviewDataUrl = dataUrl;
    const img = $("cameraReviewImg");
    if (img) img.src = dataUrl;
    $("cameraReviewOverlay")?.classList.remove("hidden");
  }

  function hideCameraReview() {
    cameraPendingReviewDataUrl = "";
    $("cameraReviewOverlay")?.classList.add("hidden");
  }

  function showCameraFocusRing(clientX, clientY) {
    const stage = $("cameraStage");
    const ring = $("cameraFocusRing");
    if (!stage || !ring) return;
    const rect = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    ring.classList.remove("hidden");
    ring.style.animation = "none";
    void ring.offsetWidth;
    ring.style.animation = "";

    // Attempt hardware tap-to-focus when supported by device camera
    if (cameraVideoTrack && typeof cameraVideoTrack.applyConstraints === "function") {
      try {
        const caps = cameraVideoTrack.getCapabilities?.() || {};
        if (Array.isArray(caps.focusMode) && caps.focusMode.includes("single-shot")) {
          cameraVideoTrack.applyConstraints({
            advanced: [{ focusMode: "single-shot", pointsOfInterest: [{ x: x / rect.width, y: y / rect.height }] }]
          }).catch(() => {});
        }
      } catch {}
    }
  }

  function stopCameraStream() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      cameraStream = null;
    }
    cameraVideoTrack = null;
    cameraTorchOn = false;
    const vid = $("cameraVideo");
    if (vid) {
      try { vid.pause(); } catch {}
      vid.srcObject = null;
      vid.classList.remove("is-mirrored");
    }
    $("cameraTorchBtn")?.classList.remove("active");
    $("cameraTorchBtn")?.classList.add("hidden");
    $("cameraZoomWrap")?.classList.add("hidden");
  }

  function showCameraFallback(title, desc) {
    const box = $("cameraFallbackBox");
    if ($("cameraFallbackTitle")) $("cameraFallbackTitle").textContent = title;
    if ($("cameraFallbackDesc")) $("cameraFallbackDesc").textContent = desc;
    box?.classList.remove("hidden");
    $("cameraReticle")?.classList.add("hidden");
    if ($("cameraShutterBtn")) $("cameraShutterBtn").disabled = true;
    setCameraStatus("Camera unavailable", "warn");
  }

  function hideCameraFallback() {
    $("cameraFallbackBox")?.classList.add("hidden");
    $("cameraReticle")?.classList.remove("hidden");
    if ($("cameraShutterBtn")) $("cameraShutterBtn").disabled = false;
  }

  function applyCameraCapabilities(track) {
    const torchBtn = $("cameraTorchBtn");
    const zoomWrap = $("cameraZoomWrap");
    const zoomSlider = $("cameraZoomSlider");
    const zoomLabel = document.querySelector(".camera-zoom-label");
    if (!track || typeof track.getCapabilities !== "function") {
      torchBtn?.classList.add("hidden");
      zoomWrap?.classList.add("hidden");
      return;
    }
    let caps = {};
    try { caps = track.getCapabilities() || {}; } catch { caps = {}; }

    if (caps.torch) {
      torchBtn?.classList.remove("hidden");
    } else {
      torchBtn?.classList.add("hidden");
    }

    if (caps.zoom && typeof caps.zoom.max === "number" && caps.zoom.max > caps.zoom.min) {
      if (zoomSlider) {
        zoomSlider.min = String(caps.zoom.min);
        zoomSlider.max = String(Math.min(caps.zoom.max, 8));
        zoomSlider.step = String(caps.zoom.step || 0.1);
        const cur = Number(track.getSettings?.().zoom || caps.zoom.min || 1);
        zoomSlider.value = String(cur);
        if (zoomLabel) zoomLabel.textContent = `${cur.toFixed(1)}×`;
      }
      zoomWrap?.classList.remove("hidden");
    } else {
      zoomWrap?.classList.add("hidden");
    }
  }

  async function startCameraStream() {
    if (cameraStarting) return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      showCameraFallback(
        "Live camera not supported here",
        "Your browser does not expose a live camera feed (or the page isn't on HTTPS/localhost). Tap below to open your device's built-in camera app!"
      );
      return;
    }
    cameraStarting = true;
    stopCameraStream();
    hideCameraFallback();
    setCameraStatus("Starting camera...", "info");

    try {
      let stream = null;
      const attempts = [
        {
          video: {
            facingMode: { ideal: cameraFacingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        },
        {
          video: { facingMode: cameraFacingMode },
          audio: false
        },
        { video: true, audio: false }
      ];

      let lastErr = null;
      for (const constraints of attempts) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastErr = err;
          if (err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")) {
            throw err;
          }
        }
      }
      if (!stream) throw lastErr || new Error("No camera found.");

      // If modal was closed while awaiting permission, release immediately
      if ($("cameraIdModal")?.classList.contains("hidden")) {
        stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
        return;
      }

      cameraStream = stream;
      cameraVideoTrack = stream.getVideoTracks()[0] || null;
      const vid = $("cameraVideo");
      if (vid) {
        vid.srcObject = stream;
        const actualFacing = cameraVideoTrack?.getSettings?.().facingMode || cameraFacingMode;
        vid.classList.toggle("is-mirrored", actualFacing === "user");
        try { await vid.play(); } catch {}
      }
      applyCameraCapabilities(cameraVideoTrack);
      const label = cameraVideoTrack?.label || "";
      const isFront = (cameraVideoTrack?.getSettings?.().facingMode || cameraFacingMode) === "user";
      setCameraStatus(
        isFront ? "Live • Front" : (label ? "Live • Ready" : "Live • Rear"),
        "live"
      );
    } catch (err) {
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        showCameraFallback(
          "Camera permission blocked",
          "Allow camera access in your browser/site settings to use the live viewfinder, or tap below to snap with your device's camera app."
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        showCameraFallback(
          "No camera detected",
          "This device doesn't have an active camera available. You can still upload a photo, paste a screenshot, or pick from your phone camera."
        );
      } else {
        showCameraFallback(
          "Couldn't start camera",
          err?.message || "Close other apps using your camera and try again, or use your device's built-in camera app."
        );
      }
    } finally {
      cameraStarting = false;
    }
  }

  function openCameraIdModal({ target = "standalone", mode = "instant" } = {}) {
    cameraTarget = target;
    cameraMode = mode === "attach" ? "attach" : "instant";
    syncCameraModeUI();
    openModal("cameraIdModal");
    startCameraStream();
  }

  async function flipCamera() {
    cameraFacingMode = cameraFacingMode === "environment" ? "user" : "environment";
    await startCameraStream();
  }

  async function toggleCameraTorch() {
    if (!cameraVideoTrack || typeof cameraVideoTrack.applyConstraints !== "function") return;
    const next = !cameraTorchOn;
    try {
      await cameraVideoTrack.applyConstraints({ advanced: [{ torch: next }] });
      cameraTorchOn = next;
      $("cameraTorchBtn")?.classList.toggle("active", next);
    } catch {
      showToast("Flash Unavailable", "This camera lens does not allow toggling the flash.", "warn");
    }
  }

  async function applyCameraZoom(val) {
    const num = Number(val);
    const zoomLabel = document.querySelector(".camera-zoom-label");
    if (zoomLabel && Number.isFinite(num)) zoomLabel.textContent = `${num.toFixed(1)}×`;
    if (!cameraVideoTrack || typeof cameraVideoTrack.applyConstraints !== "function") return;
    try {
      await cameraVideoTrack.applyConstraints({ advanced: [{ zoom: num }] });
    } catch {}
  }

  function tryAttachSilentGpsToAiContext() {
    if (!navigator.geolocation || !navigator.permissions || typeof navigator.permissions.query !== "function") return;
    navigator.permissions.query({ name: "geolocation" }).then((status) => {
      if (status.state !== "granted") return;
      navigator.geolocation.getCurrentPosition((pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (!hasValidCoords(lat, lng)) return;
        aiContext.pendingExif = { datetime: formatExifDate(new Date()), lat, lng };
        aiContext.location = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        reverseGeocodeCoords(lat, lng).then((place) => {
          if (place && aiContext.pendingExif?.lat === lat && aiContext.pendingExif?.lng === lng) {
            aiContext.location = place;
          }
        }).catch(() => {});
      }, () => {}, { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 });
    }).catch(() => {});
  }

  async function handleCameraCapturedDataUrl(dataUrl, sourceLabel = "Camera photo") {
    if (!dataUrl) return;
    stopCameraStream();
    closeModal("cameraIdModal");

    const nowStr = formatExifDate(new Date());

    if (cameraMode === "attach") {
      if ($("logModal")?.classList.contains("hidden")) {
        openLogModalNew();
      }
      setPhotoPreview(dataUrl);
      if (nowStr && !$("inputDatetime").value) $("inputDatetime").value = nowStr;
      showToast("Photo Captured!", `${sourceLabel} attached — ready to save or tap Smart AI Identify.`, "success");
      return;
    }

    // Instant AI ID flow!
    const preserveLogForm = cameraTarget === "logForm" && !$("logModal")?.classList.contains("hidden");
    const loc = preserveLogForm ? $("inputLocation").value.trim() : "";
    const dt = (preserveLogForm ? $("inputDatetime").value.trim() : "") || nowStr || "";
    const notes = preserveLogForm ? $("inputNotes").value.trim() : "";
    const sId = preserveLogForm ? $("editingSightingId").value.trim() : "";
    const hint = preserveLogForm ? $("inputCommonName").value.trim() : "";

    openAiModal({
      photoDataUrl: dataUrl,
      location: loc,
      datetime: dt,
      notes,
      sourceMode: preserveLogForm ? "logForm" : "standalone",
      sightingId: sId,
      hint
    });
    switchAiMode("photo");
    aiContext.videoFile = null;
    if (!loc) tryAttachSilentGpsToAiContext();

    if (AI && AI.getApiKey()) {
      setAiStatus(`${sourceLabel} captured! Running instant AI identification...`, "info");
      await runAiVisionAnalysis(false);
    } else {
      $("aiSettingsPanel")?.classList.remove("hidden");
      if ($("toggleAiSettingsBtn")) $("toggleAiSettingsBtn").textContent = "Hide Settings";
      setAiStatus(
        `${sourceLabel} captured! Add your free Gemini API key once above for automatic Instant AI ID — or use Search Clues (No Key) below.`,
        "warn"
      );
    }
  }

  function triggerCameraFlashFx() {
    const fx = $("cameraFlashOverlay");
    if (!fx) return;
    fx.classList.add("flash");
    requestAnimationFrame(() => {
      setTimeout(() => fx.classList.remove("flash"), 50);
    });
  }

  async function captureCameraFrame() {
    if (cameraMode === "video") {
      startOrStopCameraVideo();
      return;
    }
    const vid = $("cameraVideo");
    if (!vid || !vid.videoWidth || !vid.videoHeight) {
      showToast("Camera Not Ready", "Wait a moment for the live feed to start, or tap Native Camera.", "warn");
      return;
    }
    triggerCameraFlashFx();
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(vid.videoWidth, vid.videoHeight));
    const w = Math.max(1, Math.round(vid.videoWidth * scale));
    const h = Math.max(1, Math.round(vid.videoHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(vid, 0, 0, w, h);
    const mime = supportsCanvasWebp() ? "image/webp" : "image/jpeg";
    const dataUrl = canvas.toDataURL(mime, 0.82);

    if ($("cameraReviewCheck")?.checked) {
      showCameraReview(dataUrl);
      return;
    }
    await handleCameraCapturedDataUrl(dataUrl, "Camera photo");
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.classList.add("hidden");
    if (id === "cameraIdModal") {
      hideCameraReview();
      stopCameraVideoRecording();
      stopCameraStream();
    }
    if (id === "recapModal") {
      stopRecapAutoTimer();
    }
    if (id === "lightboxModal") {
      const vid = $("lightboxVideo");
      if (vid) { try { vid.pause(); } catch {} vid.removeAttribute("src"); vid.classList.add("hidden"); }
    }
    if ((id === "aiIdModal" || id === "logModal") && activeRecorder && ((id === "aiIdModal" && activeRecorder.target === "ai") || (id === "logModal" && activeRecorder.target === "log"))) {
      stopActiveRecording();
    }
    const existingIdx = openModalStack.indexOf(id);
    if (existingIdx !== -1) openModalStack.splice(existingIdx, 1);
    syncModalStackVisuals();
    const anyOpen = Array.from(document.querySelectorAll(".modal-backdrop, .lightbox-backdrop"))
      .some((m) => !m.classList.contains("hidden"));
    if (!anyOpen) document.body.style.overflow = "";
  }

  // ---------- v81: Photo Ownership & Originality Credit Helpers ----------
  function getMyPhotoAuthorName() {
    return (
      friendsCache?.myProfile?.display_name
      || friendsCache?.myProfile?.username
      || CLOUD?.getCurrentUser?.()?.user_metadata?.display_name
      || CLOUD?.getCurrentUser?.()?.email?.split?.("@")?.[0]
      || "You"
    );
  }

  function resolveCollectivePhotoCredit(samplePhoto) {
    if (!samplePhoto) return null;
    if (state.sightings.some((s) => s.photo && s.photo === samplePhoto)) {
      return { type: "mine", label: `Original • ${getMyPhotoAuthorName()}`, short: "By You", title: `Original photo taken/uploaded by ${getMyPhotoAuthorName()} (not from online)` };
    }
    const frMatch = (friendsCache?.friendSightings || []).find((f) => f.photo && f.photo === samplePhoto);
    if (frMatch) {
      const prof = friendsCache?.profileMap?.[frMatch.user_id] || {};
      const fname = prof.display_name || prof.username || "Friend";
      return { type: "friend", label: `Friend's Photo • ${fname}`, short: `By ${fname}`, title: `Original field photo shared by your friend ${fname}` };
    }
    return { type: "community", label: "Community Explorer Photo", short: "Community Photo", title: "Submitted by a WildSpot explorer (not an online stock photo)" };
  }

  function buildPhotoCreditPillHtml(type, label, title = "") {
    const icon = type === "mine" ? "&#10003;" : (type === "friend" ? "&#128100;" : (type === "community" ? "&#127758;" : "&#127760;"));
    return `<span class="photo-credit-pill is-${escapeHtml(type)}" title="${escapeHtml(title || label)}">${icon} ${escapeHtml(label)}</span>`;
  }

  function openLightbox(sightingId) {
    const s = state.sightings.find((item) => item.id === sightingId);
    if (!s || (!s.photo && !s.videoPath)) return;
    const myName = getMyPhotoAuthorName();
    openLightboxGallery([{
      url: s.photo || "",
      fullUrl: s.photo || "",
      videoPath: s.videoPath || "",
      creditType: "mine",
      creditLabel: `YOUR ORIGINAL PHOTO • By ${myName} (Not from online)`,
      caption: `${s.commonName} (${s.scientificName || "unknown"}) — ${s.location} • ${formatDisplayDate(s.datetime)}`
    }], 0);
  }

  const ENCYC_CACHE_KEY = "wildspot_encyclopedia_cache_v1";
  let encycCache = {};
  let encycActiveKey = "";
  let encycAbortController = null;
  let activePageTab = "dashboard";

  function loadEncycCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(ENCYC_CACHE_KEY) || "{}");
      if (raw && typeof raw === "object") {
        // Auto-upgrade pre-v73 cached evolutionary/deep-time milestones from "Proven Fact" -> "Widely Accepted Theory"
        const evoRe = /\b(evolut|evolv|ancestor|lineage|million years|billion years|cretaceous|jurassic|triassic|pleistocene|paleozoic|mesozoic|cenozoic|ice age|asteroid|pangaea|gondwana|speciation|diverged|fossil record|extinct(?:ion)? event|dinosaurs?)\b/i;
        Object.values(raw).forEach((entry) => {
          const hist = entry?.speciesHistory || entry?.dossier?.speciesHistory || entry?.data?.speciesHistory;
          if (Array.isArray(hist)) {
            hist.forEach((step) => {
              if (!step || typeof step !== "object") return;
              const status = String(step.certainty || step.status || "");
              const text = `${step.era || ""} ${step.event || ""}`;
              if (/proven/i.test(status) && evoRe.test(text)) {
                step.certainty = "Widely Accepted Theory";
                step.status = "Widely Accepted Theory";
              }
            });
          }
        });
        encycCache = raw;
      }
    } catch {
      encycCache = {};
    }
  }

  function saveEncycCache() {
    try {
      localStorage.setItem(ENCYC_CACHE_KEY, JSON.stringify(encycCache));
    } catch {
      // ignore storage quota errors gracefully
    }
    if (typeof schedulePrefsCloudSync === "function") schedulePrefsCloudSync();
  }

  function switchPageTab(tab) {
    activePageTab = tab === "encyclopedia"
      ? "encyclopedia"
      : (tab === "foodweb" ? "foodweb" : (tab === "around" ? "around" : (tab === "collective" ? "collective" : (tab === "friends" ? "friends" : "dashboard"))));
    $("tabDashboardBtn").classList.toggle("active", activePageTab === "dashboard");
    $("tabAroundBtn")?.classList.toggle("active", activePageTab === "around");
    $("tabEncyclopediaBtn").classList.toggle("active", activePageTab === "encyclopedia");
    $("tabFoodWebBtn")?.classList.toggle("active", activePageTab === "foodweb");
    $("tabCollectiveBtn")?.classList.toggle("active", activePageTab === "collective");
    $("tabFriendsBtn")?.classList.toggle("active", activePageTab === "friends");
    $("dashboardView").classList.toggle("hidden", activePageTab !== "dashboard");
    $("aroundView")?.classList.toggle("hidden", activePageTab !== "around");
    $("encyclopediaView").classList.toggle("hidden", activePageTab !== "encyclopedia");
    $("foodWebView")?.classList.toggle("hidden", activePageTab !== "foodweb");
    $("collectiveView")?.classList.toggle("hidden", activePageTab !== "collective");
    $("friendsView")?.classList.toggle("hidden", activePageTab !== "friends");

    if (activePageTab === "dashboard" && map) {
      setTimeout(() => map.invalidateSize(), 60);
    } else if (activePageTab === "around") {
      if (!aroundState.loaded) loadAroundYouForecast(false);
      else renderAroundYouSpecies();
    } else if (activePageTab === "encyclopedia") {
      renderEncyclopediaList();
      if (!encycActiveKey) {
        const list = getDiscoveredSpeciesList();
        if (list[0]) openEncyclopediaSpecies(list[0]);
      }
    } else if (activePageTab === "foodweb") {
      renderFoodWeb();
    } else if (activePageTab === "collective") {
      loadAndRenderCollectiveTab(false);
    } else if (activePageTab === "friends") {
      loadAndRenderFriendsTab();
    }
  }

  // ---------- Common Life Around You (Time of Year, Day, Location & Live Weather) ----------
  const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const WMO_WEATHER_MAP = {
    0: ["☀️", "Clear Sky", "sunny"],
    1: ["🌤️", "Mostly Clear", "sunny"],
    2: ["⛅", "Partly Cloudy", "cloudy"],
    3: ["☁️", "Overcast", "cloudy"],
    45: ["🌫️", "Foggy", "cloudy"],
    48: ["🌫️", "Rime Fog", "cold"],
    51: ["🌦️", "Light Drizzle", "rain"],
    53: ["🌦️", "Drizzle", "rain"],
    55: ["🌧️", "Heavy Drizzle", "rain"],
    61: ["🌧️", "Light Rain", "rain"],
    63: ["🌧️", "Rain", "rain"],
    65: ["🌧️", "Heavy Rain", "rain"],
    71: ["❄️", "Light Snow", "cold"],
    73: ["❄️", "Snow", "cold"],
    75: ["❄️", "Heavy Snow", "cold"],
    80: ["🌦️", "Rain Showers", "rain"],
    81: ["🌧️", "Showers", "rain"],
    82: ["⛈️", "Heavy Showers", "rain"],
    95: ["⛈️", "Thunderstorm", "rain"],
    96: ["⛈️", "Storm / Hail", "rain"],
    99: ["⛈️", "Severe Storm", "rain"]
  };

  const AROUND_PHOTO_CACHE_KEY = "wildspot_around_photo_cache_v1";
  let aroundPhotoCache = {};
  try { aroundPhotoCache = JSON.parse(localStorage.getItem(AROUND_PHOTO_CACHE_KEY) || "{}") || {}; } catch { aroundPhotoCache = {}; }
  let aroundPhotoToken = 0;

  let aroundState = {
    loaded: false,
    lat: 30.2455,
    lng: -85.6483,
    locationLabel: DEFAULT_LOCATION,
    weather: null, // live Open-Meteo current object
    species: [],   // iNaturalist species_counts results
    scope: "all",  // "all" | "peak" | "unseen"
    fetchedMonth: 0
  };

  function detectDefaultAroundLocation() {
    const withGps = (state.sightings || []).find((s) => hasValidCoords(s.lat, s.lng));
    if (withGps) {
      aroundState.lat = Number(withGps.lat);
      aroundState.lng = Number(withGps.lng);
      aroundState.locationLabel = withGps.location || DEFAULT_LOCATION;
    } else {
      const def = CITY_COORDS?.[DEFAULT_LOCATION.toLowerCase()];
      if (Array.isArray(def) && def.length >= 2) {
        aroundState.lat = def[0];
        aroundState.lng = def[1];
      }
      aroundState.locationLabel = DEFAULT_LOCATION;
    }
    if ($("aroundLocationInput") && !$("aroundLocationInput").value.trim()) {
      $("aroundLocationInput").value = aroundState.locationLabel;
    }
  }

  function getActiveAroundContext() {
    const now = new Date();
    const selMonth = $("aroundMonthSelect")?.value || "auto";
    const month = selMonth === "auto" ? (now.getMonth() + 1) : Number(selMonth);

    const selTime = $("aroundTimeSelect")?.value || "auto";
    const hr = now.getHours();
    let timeOfDay = selTime;
    if (timeOfDay === "auto") {
      if (aroundState.weather && Number(aroundState.weather.is_day) === 0) timeOfDay = "night";
      else if (hr >= 5 && hr < 8) timeOfDay = "dawn";
      else if (hr >= 8 && hr < 17) timeOfDay = "day";
      else if (hr >= 17 && hr < 20) timeOfDay = "dusk";
      else timeOfDay = "night";
    }

    const selWeather = $("aroundWeatherSelect")?.value || "auto";
    let weatherCat = selWeather;
    let tempF = aroundState.weather?.temperature_2m ?? null;
    if (weatherCat === "auto") {
      const w = aroundState.weather;
      if (w) {
        const mapped = WMO_WEATHER_MAP[w.weather_code]?.[2] || "cloudy";
        if ((Number(w.precipitation) || 0) > 0 || mapped === "rain") weatherCat = "rain";
        else if (Number(w.temperature_2m) <= 45) weatherCat = "cold";
        else if (Number(w.relative_humidity_2m) >= 75 && Number(w.temperature_2m) >= 65) weatherCat = "humid";
        else weatherCat = mapped;
      } else {
        weatherCat = (month === 12 || month <= 2) ? "cold" : (month >= 6 && month <= 9 ? "humid" : "sunny");
      }
    }

    return { month, monthName: MONTH_NAMES[month - 1] || "This Month", timeOfDay, weatherCat, tempF };
  }

  // ---------- Ecological Predictor (Region + Season + Time + Temp + Rain + Wind) ----------
  const REGIONAL_PREDICTION_POOL = [
    // Nocturnal / Crepuscular Birds & Owls
    { name: "Strix varia", preferred_common_name: "Barred Owl", iconic_taxon_name: "Aves", times: ["night", "dusk", "dawn"], weathers: ["sunny", "cloudy", "rain", "humid", "cold"], minTemp: 15, maxTemp: 105, maxWind: 20, regions: ["se", "ne", "midwest"], why: "Calls actively in calm dark woods" },
    { name: "Bubo virginianus", preferred_common_name: "Great Horned Owl", iconic_taxon_name: "Aves", times: ["night", "dusk", "dawn"], weathers: ["sunny", "cloudy", "rain", "humid", "cold"], minTemp: -10, maxTemp: 105, maxWind: 22, regions: ["all"], why: "Winter courtship hooting & night hunting" },
    { name: "Megascops asio", preferred_common_name: "Eastern Screech-Owl", iconic_taxon_name: "Aves", times: ["night", "dusk"], weathers: ["sunny", "cloudy", "humid", "cold"], minTemp: 10, maxTemp: 100, maxWind: 16, regions: ["se", "ne", "midwest"], why: "Active twilight/night cavity hunter" },
    // Nocturnal / Crepuscular Mammals
    { name: "Procyon lotor", preferred_common_name: "Northern Raccoon", iconic_taxon_name: "Mammalia", times: ["night", "dusk", "dawn"], weathers: ["sunny", "cloudy", "rain", "humid", "cold"], minTemp: 10, maxTemp: 105, maxWind: 28, regions: ["all"], why: "Forages heavily after dusk & near water" },
    { name: "Didelphis virginiana", preferred_common_name: "Virginia Opossum", iconic_taxon_name: "Mammalia", times: ["night", "dusk"], weathers: ["sunny", "cloudy", "rain", "humid", "cold"], minTemp: 20, maxTemp: 100, maxWind: 25, regions: ["se", "ne", "midwest", "sw"], why: "Slow nocturnal scavenger active year-round" },
    { name: "Odocoileus virginianus", preferred_common_name: "White-tailed Deer", iconic_taxon_name: "Mammalia", times: ["dawn", "dusk", "night"], weathers: ["sunny", "cloudy", "rain", "humid", "cold"], minTemp: -15, maxTemp: 100, maxWind: 28, regions: ["se", "ne", "midwest"], why: "Peak feeding at dawn, dusk & calm nights" },
    { name: "Canis latrans", preferred_common_name: "Coyote", iconic_taxon_name: "Mammalia", times: ["dawn", "dusk", "night"], weathers: ["sunny", "cloudy", "rain", "humid", "cold"], minTemp: -20, maxTemp: 105, maxWind: 28, regions: ["all"], why: "Vocal & roaming from dusk through dawn" },
    { name: "Vulpes vulpes", preferred_common_name: "Red Fox", iconic_taxon_name: "Mammalia", times: ["dawn", "dusk", "night"], weathers: ["sunny", "cloudy", "cold"], minTemp: -15, maxTemp: 95, maxWind: 24, regions: ["se", "ne", "midwest", "west"], why: "Crepuscular & cold-tolerant hunter" },
    { name: "Dasypus novemcinctus", preferred_common_name: "Nine-banded Armadillo", iconic_taxon_name: "Mammalia", times: ["dusk", "night"], weathers: ["cloudy", "rain", "humid", "sunny"], minTemp: 48, maxTemp: 102, maxWind: 22, regions: ["se", "sw"], why: "Digs for grubs after dusk in soft/damp soil" },
    { name: "Glaucomys volans", preferred_common_name: "Southern Flying Squirrel", iconic_taxon_name: "Mammalia", times: ["night", "dusk"], weathers: ["sunny", "cloudy", "cold", "humid"], minTemp: 25, maxTemp: 100, maxWind: 18, regions: ["se", "ne", "midwest"], why: "Strictly nocturnal glider at feeders & oaks" },
    { name: "Lasiurus borealis", preferred_common_name: "Eastern Red Bat", iconic_taxon_name: "Mammalia", times: ["dusk", "night"], weathers: ["sunny", "cloudy", "humid"], minTemp: 52, maxTemp: 100, maxWind: 14, regions: ["se", "ne", "midwest"], why: "Flies over calm yards & lights on mild nights" },
    // Amphibians (Warm/Wet/Night)
    { name: "Hyla cinerea", preferred_common_name: "Green Treefrog", iconic_taxon_name: "Amphibia", times: ["night", "dusk"], weathers: ["rain", "humid", "cloudy"], minTemp: 56, maxTemp: 100, maxWind: 15, regions: ["se"], why: "Calls loudly on warm humid or rainy nights" },
    { name: "Anaxyrus terrestris", preferred_common_name: "Southern Toad", iconic_taxon_name: "Amphibia", times: ["night", "dusk"], weathers: ["rain", "humid"], minTemp: 54, maxTemp: 100, maxWind: 18, regions: ["se"], why: "Emerges near porch lights in damp evenings" },
    { name: "Pseudacris crucifer", preferred_common_name: "Spring Peeper", iconic_taxon_name: "Amphibia", times: ["dusk", "night", "dawn"], weathers: ["rain", "humid", "cloudy"], minTemp: 44, maxTemp: 82, maxWind: 16, regions: ["se", "ne", "midwest"], why: "Peeping chorus after cool-to-mild rains" },
    { name: "Anaxyrus americanus", preferred_common_name: "American Toad", iconic_taxon_name: "Amphibia", times: ["night", "dusk"], weathers: ["rain", "humid", "cloudy"], minTemp: 52, maxTemp: 95, maxWind: 18, regions: ["ne", "midwest"], why: "Active ground forager after warm rain" },
    // Reptiles (Warm Sunny Day)
    { name: "Anolis carolinensis", preferred_common_name: "Green Anole", iconic_taxon_name: "Reptilia", times: ["day"], weathers: ["sunny", "humid", "cloudy"], minTemp: 62, maxTemp: 102, maxWind: 20, regions: ["se"], why: "Basks on sunny fences, shrubs & walls" },
    { name: "Plestiodon laticeps", preferred_common_name: "Broad-headed Skink", iconic_taxon_name: "Reptilia", times: ["day"], weathers: ["sunny", "humid"], minTemp: 66, maxTemp: 102, maxWind: 18, regions: ["se", "midwest"], why: "Basks on warm tree trunks & decks" },
    { name: "Sceloporus undulatus", preferred_common_name: "Eastern Fence Lizard", iconic_taxon_name: "Reptilia", times: ["day"], weathers: ["sunny"], minTemp: 60, maxTemp: 100, maxWind: 20, regions: ["se", "ne", "midwest"], why: "Sun-basking ambush hunter on logs/fences" },
    { name: "Terrapene carolina", preferred_common_name: "Eastern Box Turtle", iconic_taxon_name: "Reptilia", times: ["dawn", "day"], weathers: ["rain", "humid", "cloudy"], minTemp: 60, maxTemp: 90, maxWind: 20, regions: ["se", "ne", "midwest"], why: "Crosses trails actively after morning rain" },
    // Insects & Pollinators
    { name: "Danaus plexippus", preferred_common_name: "Monarch Butterfly", iconic_taxon_name: "Insecta", times: ["day"], weathers: ["sunny"], minTemp: 58, maxTemp: 98, maxWind: 16, regions: ["all"], why: "Flies & nectars in calm sunny daylight" },
    { name: "Anax junius", preferred_common_name: "Common Green Darner", iconic_taxon_name: "Insecta", times: ["day"], weathers: ["sunny", "humid"], minTemp: 62, maxTemp: 102, maxWind: 15, regions: ["all"], why: "Patrols sunlit ponds & yards in calm air" },
    { name: "Xylocopa virginica", preferred_common_name: "Eastern Carpenter Bee", iconic_taxon_name: "Insecta", times: ["day"], weathers: ["sunny"], minTemp: 58, maxTemp: 98, maxWind: 16, regions: ["se", "ne", "midwest"], why: "Active pollinator in warm sunny weather" },
    { name: "Gryllus pennsylvanicus", preferred_common_name: "Fall Field Cricket", iconic_taxon_name: "Insecta", times: ["dusk", "night"], weathers: ["sunny", "cloudy", "humid"], minTemp: 54, maxTemp: 100, maxWind: 18, regions: ["all"], why: "Chirps faster as nighttime temps rise" },
    { name: "Actias luna", preferred_common_name: "Luna Moth", iconic_taxon_name: "Insecta", times: ["night"], weathers: ["cloudy", "humid", "sunny"], minTemp: 56, maxTemp: 95, maxWind: 12, regions: ["se", "ne", "midwest"], why: "Drawn to porch lights on warm calm nights" },
    // Daytime / Winter-Reliable Birds
    { name: "Cardinalis cardinalis", preferred_common_name: "Northern Cardinal", iconic_taxon_name: "Aves", times: ["dawn", "day", "dusk"], weathers: ["sunny", "cloudy", "rain", "cold", "humid"], minTemp: -10, maxTemp: 105, maxWind: 28, regions: ["se", "ne", "midwest"], why: "Vocal & active first at dawn and last at dusk" },
    { name: "Buteo lineatus", preferred_common_name: "Red-shouldered Hawk", iconic_taxon_name: "Aves", times: ["day", "dawn"], weathers: ["sunny", "cloudy", "cold"], minTemp: 15, maxTemp: 105, maxWind: 24, regions: ["se", "ne", "midwest"], why: "Calls & soars over woodland edges by day" },
    { name: "Pandion haliaetus", preferred_common_name: "Osprey", iconic_taxon_name: "Aves", times: ["day", "dawn"], weathers: ["sunny", "cloudy", "humid"], minTemp: 35, maxTemp: 105, maxWind: 22, regions: ["se", "ne", "west"], why: "Hunts shallow sunlit water with low wind" },
    // Fungi & Mollusks
    { name: "Leucocoprinus birnbaumii", preferred_common_name: "Flowerpot Parasol", iconic_taxon_name: "Fungi", times: ["dawn", "day", "dusk", "night"], weathers: ["rain", "humid", "cloudy"], minTemp: 62, maxTemp: 100, maxWind: 40, regions: ["se", "sw"], why: "Fruits rapidly in warm damp mulch & soil" },
    { name: "Pleurotus ostreatus", preferred_common_name: "Oyster Mushroom", iconic_taxon_name: "Fungi", times: ["dawn", "day", "dusk", "night"], weathers: ["rain", "cold", "cloudy", "humid"], minTemp: 34, maxTemp: 76, maxWind: 40, regions: ["all"], why: "Fruits on damp hardwood logs after cool rains" }
  ];

  function detectBiomeRegion(lat, lng) {
    if (lat < 35.5 && lng > -96) return "se";
    if (lat >= 35.5 && lng >= -86) return "ne";
    if (lat >= 35 && lng < -86 && lng >= -104) return "midwest";
    if (lat < 37 && lng <= -96) return "sw";
    return "west";
  }

  function buildPredictedSpeciesForConditions(ctx) {
    const region = detectBiomeRegion(aroundState.lat, aroundState.lng);
    const wind = Number(aroundState.weather?.wind_speed_10m ?? 6);
    const hasLiveTemp = Number.isFinite(Number(ctx.tempF));
    const tempF = hasLiveTemp ? Number(ctx.tempF) : (ctx.weatherCat === "cold" ? 40 : (ctx.weatherCat === "humid" ? 78 : (ctx.weatherCat === "rain" ? 64 : 68)));

    const out = [];
    REGIONAL_PREDICTION_POOL.forEach((p) => {
      if (!p.regions.includes("all") && !p.regions.includes(region)) return;
      if (!p.times.includes(ctx.timeOfDay)) return;
      if (!p.weathers.includes(ctx.weatherCat)) return;
      if (tempF < p.minTemp || tempF > p.maxTemp) return;
      if (wind > p.maxWind + 6) return;

      let predScore = 62;
      if (p.times[0] === ctx.timeOfDay) predScore += 14;
      else predScore += 6;
      if (p.weathers[0] === ctx.weatherCat) predScore += 10;
      if (wind <= 10) predScore += 6;
      const reasonBits = [p.why];
      if (hasLiveTemp) reasonBits.push(`${Math.round(tempF)}°F`);
      if (wind <= 8 && (p.iconic_taxon_name === "Insecta" || p.iconic_taxon_name === "Amphibia" || p.name.includes("Strix") || p.name.includes("Bubo"))) {
        reasonBits.push("calm air");
      }

      out.push({
        name: p.name,
        preferred_common_name: p.preferred_common_name,
        iconic_taxon_name: p.iconic_taxon_name,
        obsCount: 0,
        _isPredictedOnly: true,
        _predScore: predScore,
        _predReason: reasonBits.join(" • ")
      });
    });
    return out;
  }

  function scoreAroundSpecies(row, ctx) {
    const iconic = String(row.iconic_taxon_name || "");
    const nameLower = `${row.preferred_common_name || ""} ${row.name || ""}`.toLowerCase();
    const wind = Number(aroundState.weather?.wind_speed_10m ?? 6);
    const hasLiveTemp = Number.isFinite(Number(ctx.tempF));
    const tempF = hasLiveTemp ? Number(ctx.tempF) : (ctx.weatherCat === "cold" ? 40 : (ctx.weatherCat === "humid" ? 78 : 68));

    // If injected from our pure bio-ecological predictor (no confirmed obs needed!)
    if (row._isPredictedOnly) {
      return {
        score: row._predScore || 72,
        level: (row._predScore || 72) >= 68 ? "peak" : "active",
        basis: "predicted",
        reason: row._predReason || `Predicted active now`
      };
    }

    let score = Math.min(42, Math.round(Math.log10((row.obsCount || 1) + 1) * 13));
    const reasons = [];

    const isOwlOrBat = /\b(owl|strix|bubo|megascops|tyto|bat|myotis|lasiurus|nycticeius|nighthawk|chuck-will|whip-poor)\b/.test(nameLower);
    const isMothOrCricket = /\b(moth|cricket|katydid|firefly|lightning bug|gryll|scudderia|saturniid|sphingid)\b/.test(nameLower);
    const isNocturnalMammal = /\b(raccoon|opossum|skunk|fox|coyote|bobcat|armadillo|deer|beaver|otter|flying squirrel|procyon|didelphis|canis|vulpes|dasypus|odocoileus)\b/.test(nameLower);
    const isFrogOrToad = iconic === "Amphibia" || /\b(frog|toad|treefrog|salamander|newt|hyla|bufo|anaxyrus|pseudacris|rana|lithobates)\b/.test(nameLower);
    const isReptile = iconic === "Reptilia";
    const isButterflyOrPollinator = /\b(butterfly|monarch|swallowtail|skipper|bee|bumble|carpenter bee|wasp|dragonfly|damselfly|hummingbird)\b/.test(nameLower);
    const isRaptor = /\b(hawk|eagle|osprey|falcon|kestrel|kite|vulture|harrier)\b/.test(nameLower);

    // 1. Time-of-day ecology
    let condMatches = 0;
    if (ctx.timeOfDay === "night") {
      if (isOwlOrBat || isMothOrCricket || (isFrogOrToad && tempF >= 50)) { score += 42; condMatches++; reasons.push("Peak nocturnal activity"); }
      else if (isNocturnalMammal) { score += 36; condMatches++; reasons.push("Active after dark"); }
      else if (iconic === "Fungi" || iconic === "Mollusca") { score += 18; reasons.push("Findable at night"); }
      else if (iconic === "Plantae") { score += 4; reasons.push("Present (best seen by day)"); }
      else if (iconic === "Aves" || isButterflyOrPollinator || isReptile) { score -= 24; reasons.push("Resting (mostly daytime)"); }
    } else if (ctx.timeOfDay === "dawn" || ctx.timeOfDay === "dusk") {
      if (iconic === "Aves" || isNocturnalMammal || isFrogOrToad || isOwlOrBat) { score += 34; condMatches++; reasons.push(`Peak at ${ctx.timeOfDay}`); }
      else if (iconic === "Mammalia") { score += 26; condMatches++; reasons.push(`Active at ${ctx.timeOfDay}`); }
    } else {
      if (iconic === "Aves" || isButterflyOrPollinator || isRaptor) { score += 28; condMatches++; reasons.push("Active in daylight"); }
      else if (isReptile && tempF >= 60) { score += 30; condMatches++; reasons.push(`Basks at ${Math.round(tempF)}°F`); }
      else if (iconic === "Plantae" || iconic === "Fungi") { score += 20; reasons.push("Easy to spot by day"); }
      else if (isOwlOrBat || isMothOrCricket) { score -= 20; reasons.push("Mostly nocturnal"); }
    }

    // 2. Temperature + Weather + Wind biology
    if (ctx.weatherCat === "rain" || ctx.weatherCat === "humid") {
      if ((isFrogOrToad && tempF >= 48) || iconic === "Mollusca" || iconic === "Fungi") { score += 26; condMatches++; reasons.push(ctx.weatherCat === "rain" ? "Thrives in rain" : "Loves warm humidity"); }
      else if (isButterflyOrPollinator || isRaptor) { score -= 14; reasons.push("Shelters in wet weather"); }
    } else if (ctx.weatherCat === "sunny") {
      if ((isReptile && tempF >= 60) || (isButterflyOrPollinator && tempF >= 58) || isRaptor) { score += 26; condMatches++; reasons.push("Basks / flies in sun"); }
      else if (iconic === "Aves") { score += 12; reasons.push("High visibility"); }
    } else if (ctx.weatherCat === "cold") {
      if (iconic === "Aves" || iconic === "Mammalia" || iconic === "Fungi" || iconic === "Plantae") { score += 18; condMatches++; reasons.push("Hardy in cool weather"); }
      else if (isReptile || isFrogOrToad || iconic === "Insecta") { score -= 22; reasons.push("Inactive in the cold"); }
    }

    // Wind penalty on delicate flyers & nocturnal listeners
    if (wind > 16 && (isButterflyOrPollinator || isOwlOrBat || isMothOrCricket)) {
      score -= 10;
    } else if (wind <= 9 && (isFrogOrToad || isOwlOrBat || isButterflyOrPollinator)) {
      score += 6;
      reasons.push("calm wind");
    }

    const level = score >= 66 ? "peak" : (score >= 42 ? "active" : "quiet");
    return {
      score,
      level,
      basis: condMatches >= 1 && level === "peak" ? "both" : "confirmed",
      reason: reasons.slice(0, 2).join(" • ") || `Common in ${ctx.monthName}`
    };
  }

  function renderAroundConditionsBanner(ctx) {
    const iconEl = $("aroundWeatherIcon");
    const titleEl = $("aroundWeatherTitle");
    const subEl = $("aroundWeatherSub");
    const pillsEl = $("aroundWeatherPills");
    if (!titleEl || !pillsEl) return;

    const w = aroundState.weather;
    const wInfo = w ? (WMO_WEATHER_MAP[w.weather_code] || ["⛅", "Partly Cloudy", "cloudy"]) : null;
    const labelMap = { sunny: ["☀️", "Sunny / Clear"], cloudy: ["☁️", "Cloudy / Mild"], rain: ["🌧️", "Rainy / Wet"], humid: ["💧", "Warm & Humid"], cold: ["🧥", "Cold / Chilly"] };
    const timeLabel = { dawn: "Dawn", day: "Daytime", dusk: "Dusk", night: "Night" }[ctx.timeOfDay] || "Now";

    if (w && ($("aroundWeatherSelect")?.value || "auto") === "auto") {
      if (iconEl) iconEl.textContent = Number(w.is_day) === 0 ? "🌙" : wInfo[0];
      titleEl.textContent = `${Math.round(w.temperature_2m)}°F • ${wInfo[1]} — ${aroundState.locationLabel}`;
      subEl.textContent = `${ctx.monthName} • ${timeLabel} • Using live weather + monthly iNaturalist sightings within 25 mi.`;
      pillsEl.innerHTML = [
        `<span class="mono-pill">Feels ${Math.round(w.apparent_temperature)}°F</span>`,
        `<span class="mono-pill">Humidity ${Math.round(w.relative_humidity_2m)}%</span>`,
        `<span class="mono-pill">Wind ${Math.round(w.wind_speed_10m)} mph</span>`,
        Number(w.precipitation) > 0 ? `<span class="mono-pill" style="color:#7dd3fc;">Rain ${w.precipitation}"</span>` : ""
      ].filter(Boolean).join("");
    } else {
      const pair = labelMap[ctx.weatherCat] || ["🌤️", ctx.weatherCat];
      if (iconEl) iconEl.textContent = ctx.timeOfDay === "night" ? "🌙" : pair[0];
      titleEl.textContent = `${pair[1]} • ${timeLabel} — ${aroundState.locationLabel}`;
      subEl.textContent = `${ctx.monthName} forecast • Adjust location, month, time of day, or weather anytime.`;
      pillsEl.innerHTML = `<span class="mono-pill">${ctx.monthName}</span><span class="mono-pill">${timeLabel}</span><span class="mono-pill">${pair[1]}</span>`;
    }
  }

  function renderAroundYouSpecies() {
    const gridEl = $("aroundGridContainer");
    if (!gridEl) return;
    const ctx = getActiveAroundContext();
    renderAroundConditionsBanner(ctx);

    const myKeys = new Set(state.sightings.map(getSpeciesKeyFromSighting).filter(Boolean));
    const groupVal = $("aroundGroupSelect")?.value || "all";

    // Combine confirmed local species WITH live ecological predictions (so Peak Now works day/night/rain/cold!)
    const confirmedMap = new Map();
    const combined = [];
    (aroundState.species || []).forEach((r) => {
      const k = String(r.name || r.preferred_common_name || "").trim().toLowerCase();
      if (!k || confirmedMap.has(k)) return;
      confirmedMap.set(k, true);
      combined.push(r);
    });
    buildPredictedSpeciesForConditions(ctx).forEach((pred) => {
      const k = String(pred.name || pred.preferred_common_name || "").trim().toLowerCase();
      if (!k || confirmedMap.has(k)) return;
      combined.push(pred);
    });

    const scored = combined.map((r) => {
      const act = scoreAroundSpecies(r, ctx);
      const skey = String(r.name || r.preferred_common_name || "").trim().toLowerCase();
      return { ...r, _act: act, _seen: myKeys.has(skey) };
    });

    const filteredByGroup = scored.filter((r) => groupVal === "all" || r.iconic_taxon_name === groupVal);
    const peakCount = filteredByGroup.filter((r) => r._act.level === "peak").length;
    const unseenCount = filteredByGroup.filter((r) => !r._seen).length;

    if ($("aroundTabAllCount")) $("aroundTabAllCount").textContent = String(filteredByGroup.length);
    if ($("aroundTabPeakCount")) $("aroundTabPeakCount").textContent = String(peakCount);
    if ($("aroundTabUnseenCount")) $("aroundTabUnseenCount").textContent = String(unseenCount);

    let list = filteredByGroup.filter((r) => {
      if (aroundState.scope === "peak") return r._act.level === "peak";
      if (aroundState.scope === "unseen") return !r._seen;
      return true;
    });

    list.sort((a, b) => b._act.score - a._act.score || b.obsCount - a.obsCount);
    if ($("aroundCountBadge")) $("aroundCountBadge").textContent = String(list.length);

    if (!list.length) {
      gridEl.innerHTML = `<div class="empty-state"><h4>No matching species for those filters</h4>Try switching Group to <strong>All Life</strong> or Scope to <strong>All Common Nearby</strong>.</div>`;
      return;
    }

    function normalizeAroundPhotoUrl(raw) {
      const s = String(raw || "").trim();
      if (!s) return "";
      return s
        .replace(/^http:\/\//i, "https://")
        .replace(/\/(square|thumb|small)\./i, "/medium.");
    }

    function findLocalPhotoForAroundSpecies(sciName, commonName) {
      const sk = String(sciName || "").trim().toLowerCase();
      const ck = String(commonName || "").trim().toLowerCase();
      const match = (state.sightings || []).find((s) => {
        if (!s.photo) return false;
        const ss = String(s.scientificName || "").trim().toLowerCase();
        const sc = String(s.commonName || "").trim().toLowerCase();
        return (sk && ss === sk) || (ck && sc === ck);
      });
      return match?.photo || "";
    }

    function getBestAroundCardPhoto(r) {
      const direct = normalizeAroundPhotoUrl(r.default_photo?.medium_url || r.default_photo?.url || r.default_photo?.square_url || "");
      if (direct) return direct;
      const cacheKey = String(r.name || r.preferred_common_name || "").trim().toLowerCase();
      if (cacheKey && aroundPhotoCache[cacheKey]) return aroundPhotoCache[cacheKey];
      const local = findLocalPhotoForAroundSpecies(r.name, r.preferred_common_name);
      if (local) return local;
      return "";
    }

    async function fetchRealAroundPhoto(sciName, commonName) {
      const query = String(sciName || commonName || "").trim();
      if (!query || query.length < 2) return "";
      // 1. iNaturalist taxa photo (fast, high-accuracy wildlife photos)
      try {
        const res = await fetch(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(query)}&per_page=1&is_active=true`);
        if (res.ok) {
          const json = await res.json();
          const dp = json?.results?.[0]?.default_photo;
          const url = normalizeAroundPhotoUrl(dp?.medium_url || dp?.url || dp?.square_url || "");
          if (url) return url;
        }
      } catch {}
      // 2. Wikipedia REST summary thumbnail fallback
      try {
        const wikiTitle = encodeURIComponent(query.replace(/\s+/g, "_"));
        const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${wikiTitle}`);
        if (res.ok) {
          const json = await res.json();
          const url = normalizeAroundPhotoUrl(json?.thumbnail?.source || json?.originalimage?.source || "");
          if (url) return url;
        }
      } catch {}
      // 3. GBIF occurrence media fallback (eBird, museums, Pl@ntNet, Observation.org)
      try {
        const gbifRes = await fetchGbifMediaPhotos(sciName || query, commonName || query, "all", { page: 1, includeInatDupes: true });
        if (gbifRes?.[0]?.url) return gbifRes[0].url;
      } catch {}
      // 4. Wikimedia Commons fallback
      try {
        const wmRes = await fetchWikimediaVariantPhotos(query, "Wikimedia", 1);
        if (wmRes?.[0]?.url) return wmRes[0].url;
      } catch {}
      return "";
    }

    const activePhotoToken = ++aroundPhotoToken;

    gridEl.innerHTML = `<div class="collective-grid">${list.map((r, idx) => {
      const title = r.preferred_common_name || r.name;
      const cacheKey = String(r.name || r.preferred_common_name || "").trim().toLowerCase();
      const photoUrl = getBestAroundCardPhoto(r);
      const icon = getGroupIcon(r.iconic_taxon_name, r.iconic_taxon_name);
      const actClass = r._act.basis === "predicted"
        ? "around-predicted-pill"
        : (r._act.level === "peak" ? "around-peak-pill" : (r._act.level === "active" ? "around-active-pill" : "around-quiet-pill"));
      const actLabel = r._act.basis === "predicted"
        ? "Predicted Peak"
        : (r._act.basis === "both" ? "Peak • Obs+Pred" : (r._act.level === "peak" ? "Peak Now" : (r._act.level === "active" ? "Active" : "Quieter")));
      const media = photoUrl
        ? `<img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(title)}" loading="lazy" data-around-img="${idx}" data-around-fallback-icon="${escapeHtml(icon)}" />`
        : `<div class="card-media-placeholder" data-around-ph="${idx}" style="height:100%;"><img src="${escapeHtml(icon)}" alt="" style="width:60px;height:60px;" /></div>`;
      return `
        <article class="sighting-card clickable-encyc-card" data-around-card="${idx}" data-around-ckey="${escapeHtml(cacheKey)}" title="Click to open full Encyclopedia dossier for ${escapeHtml(title)}">
          <div class="collective-card-media" data-around-media="${idx}">
            ${media}
            <div style="position:absolute;top:0.5rem;left:0.5rem;right:0.5rem;display:flex;justify-content:space-between;align-items:center;pointer-events:none;gap:0.3rem;">
              <span class="${actClass}">${actLabel}</span>
              <span class="${r._seen ? "collective-seen-pill" : "collective-unseen-pill"}">${r._seen ? "Seen &#10003;" : "New to you"}</span>
            </div>
          </div>
          <div class="card-body">
            <div>
              <h3 class="card-common">${escapeHtml(title)}</h3>
              <div class="card-sci">${escapeHtml(r.name || "")}</div>
            </div>
            <div class="card-badges">
              <span class="mono-pill" style="font-size:0.65rem;color:#7dd3fc;">${escapeHtml(r._act.reason)}</span>
              ${r._isPredictedOnly
                ? `<span class="mono-pill" style="font-size:0.65rem;color:#e9d5ff;">Bio-Forecast</span>`
                : `<span class="mono-pill" style="font-size:0.65rem;">${Number(r.obsCount || 0).toLocaleString()} ${escapeHtml(ctx.monthName.slice(0, 3))} logs</span>`}
              ${r.iconic_taxon_name ? `<span class="badge badge-dd">${escapeHtml(r.iconic_taxon_name)}</span>` : ""}
            </div>
            <div class="card-footer">
              <span class="mono-inline" style="font-size:0.66rem;color:var(--text-muted);">${r._isPredictedOnly ? "Predicted for region" : "Confirmed within 25 mi"}</span>
              <div class="card-actions-right">
                <button type="button" class="card-action-btn" data-around-info="${idx}">Info</button>
                <button type="button" class="card-action-btn" data-around-log="${idx}">Log It</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join("")}</div>`;

    // Gracefully replace broken image URLs with the group icon fallback
    gridEl.querySelectorAll("img[data-around-fallback-icon]").forEach((img) => {
      img.addEventListener("error", () => {
        const fb = img.dataset.aroundFallbackIcon;
        if (fb && img.src !== fb) img.src = fb;
      }, { once: true });
    });

    // Hydrate real online photos in parallel for every predicted/photoless Around You card!
    const missingTargets = list
      .map((r, idx) => ({ r, idx, hasPhoto: Boolean(getBestAroundCardPhoto(r)) }))
      .filter((t) => !t.hasPhoto)
      .slice(0, 24);

    if (missingTargets.length) {
      let cacheDirty = false;
      Promise.allSettled(
        missingTargets.map(async ({ r, idx }) => {
          const url = await fetchRealAroundPhoto(r.name, r.preferred_common_name);
          if (!url || activePhotoToken !== aroundPhotoToken) return;
          const ck = String(r.name || r.preferred_common_name || "").trim().toLowerCase();
          if (ck) {
            aroundPhotoCache[ck] = url;
            cacheDirty = true;
          }
          // Cache on object too so Info / Log It get the real photo immediately
          r.default_photo = { medium_url: url, url };
          const mediaWrap = gridEl.querySelector(`[data-around-media="${idx}"]`);
          const ph = mediaWrap?.querySelector(`[data-around-ph="${idx}"]`);
          if (ph && mediaWrap) {
            const img = document.createElement("img");
            img.src = url;
            img.alt = r.preferred_common_name || r.name || "Wildlife";
            img.loading = "lazy";
            img.addEventListener("error", () => {
              img.src = getGroupIcon(r.iconic_taxon_name, r.iconic_taxon_name);
            }, { once: true });
            ph.replaceWith(img);
          }
        })
      ).then(() => {
        if (cacheDirty) {
          try { localStorage.setItem(AROUND_PHOTO_CACHE_KEY, JSON.stringify(aroundPhotoCache)); } catch {}
        }
      });
    }

    const buildSpObj = (r) => ({
      commonName: r.preferred_common_name || r.name,
      scientificName: r.name || "",
      group: r.iconic_taxon_name || "",
      taxClass: r.iconic_taxon_name || "",
      photo: getBestAroundCardPhoto(r),
      location: aroundState.locationLabel
    });

    gridEl.querySelectorAll("[data-around-info]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const r = list[Number(btn.dataset.aroundInfo)];
        if (r) openEncyclopediaForSpeciesObject(buildSpObj(r));
      });
    });
    gridEl.querySelectorAll("[data-around-log]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const r = list[Number(btn.dataset.aroundLog)];
        if (r) openLogModalWithPrefill(buildSpObj(r), false);
      });
    });
    gridEl.querySelectorAll("[data-around-card]").forEach((card) => {
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("button, a")) return;
        const r = list[Number(card.dataset.aroundCard)];
        if (r) openEncyclopediaForSpeciesObject(buildSpObj(r));
      });
    });
  }

  async function loadAroundYouForecast(showToastMsg = false) {
    if (!aroundState.loaded) detectDefaultAroundLocation();
    const statusEl = $("aroundStatusBanner");
    const showStatus = (msg, variant = "info") => {
      if (!statusEl) return;
      if (!msg) { statusEl.classList.add("hidden"); statusEl.textContent = ""; return; }
      statusEl.className = `lookup-status ${variant}`;
      statusEl.textContent = msg;
      statusEl.classList.remove("hidden");
    };

    const ctx = getActiveAroundContext();
    showStatus(`Fetching live weather & common ${ctx.monthName} wildlife near ${aroundState.locationLabel}...`, "info");

    try {
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(aroundState.lat)}&longitude=${encodeURIComponent(aroundState.lng)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto`;
      const inatBase = `https://api.inaturalist.org/v1/observations/species_counts?lat=${encodeURIComponent(aroundState.lat)}&lng=${encodeURIComponent(aroundState.lng)}&radius=25&month=${ctx.month}&quality_grade=research`;

      // Targeted secondary query pulls fauna likely active in the current condition (so owls/mammals/frogs/fungi aren't drowned out by daytime birds & plants!)
      const targetTaxa = (ctx.timeOfDay === "night" || ctx.timeOfDay === "dusk")
        ? "Mammalia,Amphibia"
        : (ctx.weatherCat === "rain" || ctx.weatherCat === "humid" ? "Amphibia,Fungi,Mollusca" : "Reptilia,Insecta,Aves");

      const [wRes, iRes, tRes] = await Promise.allSettled([
        fetch(weatherUrl).then((r) => r.ok ? r.json() : null),
        fetch(`${inatBase}&per_page=35`).then((r) => r.ok ? r.json() : null),
        fetch(`${inatBase}&iconic_taxa=${encodeURIComponent(targetTaxa)}&per_page=20`).then((r) => r.ok ? r.json() : null)
      ]);

      if (wRes.status === "fulfilled" && wRes.value?.current) {
        aroundState.weather = wRes.value.current;
      }
      const merged = new Map();
      [iRes, tRes].forEach((res) => {
        if (res.status === "fulfilled" && Array.isArray(res.value?.results)) {
          res.value.results.forEach((item) => {
            const t = item?.taxon;
            if (!t || (!t.preferred_common_name && !t.name)) return;
            const k = String(t.name || t.preferred_common_name).toLowerCase();
            if (!merged.has(k)) merged.set(k, { ...t, obsCount: item.count || 0 });
          });
        }
      });
      if (merged.size > 0) {
        aroundState.species = Array.from(merged.values());
      }

      aroundState.loaded = true;
      aroundState.fetchedMonth = ctx.month;
      showStatus("");
      renderAroundYouSpecies();
      if (showToastMsg) showToast("Forecast Updated", `Loaded ${aroundState.species.length} common species near ${aroundState.locationLabel}.`, "success");
    } catch (err) {
      showStatus(`Could not load live forecast: ${err?.message || "offline"}.`, "warn");
      renderAroundYouSpecies();
    }
  }

  async function applyAroundLocationInput() {
    const raw = ($("aroundLocationInput")?.value || "").trim();
    if (!raw) return;
    const parsed = parseCoordsString(raw);
    if (parsed) {
      aroundState.lat = parsed[0];
      aroundState.lng = parsed[1];
      aroundState.locationLabel = `${parsed[0].toFixed(3)}, ${parsed[1].toFixed(3)}`;
      await loadAroundYouForecast(true);
      return;
    }
    const localCity = CITY_COORDS?.[raw.toLowerCase()];
    if (Array.isArray(localCity) && localCity.length >= 2) {
      aroundState.lat = localCity[0];
      aroundState.lng = localCity[1];
      aroundState.locationLabel = raw;
      await loadAroundYouForecast(true);
      return;
    }
    try {
      const geoUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(raw)}`;
      const res = await fetch(geoUrl);
      const data = res.ok ? await res.json() : [];
      if (data?.[0]) {
        aroundState.lat = Number(data[0].lat);
        aroundState.lng = Number(data[0].lon);
        aroundState.locationLabel = String(data[0].display_name || raw).split(",").slice(0, 2).join(", ");
        $("aroundLocationInput").value = aroundState.locationLabel;
        await loadAroundYouForecast(true);
      } else {
        showToast("Location Not Found", "Try a city/state (e.g. Panama City, FL) or lat, lng.", "warn");
      }
    } catch {
      showToast("Lookup Failed", "Could not geocode that location right now.", "warn");
    }
  }

  // ---------- Collective Sightings Dex (Privacy-Safe Community Species List) ----------
  let collectiveRows = [];
  let collectiveScope = "all"; // "all" | "living" | "signs" | "unseen"
  let collectiveRankFilter = "all";
  let collectiveTaxonSelection = null; // { rankKey, value }
  let collectiveLoadedOnce = false;
  let collectiveBadgeToken = 0;

  function getCollectiveRankValue(row, rankKey) {
    if (!row) return "";
    if (rankKey === "taxClass") return String(row.tax_class || "").trim();
    if (rankKey === "order") return String(row.tax_order || "").trim();
    if (rankKey === "group") return String(row.tax_group || "").trim();
    return String(row[rankKey] || "").trim();
  }

  function computeCollectiveCompletionEntries(allRows) {
    // ONLY wild living native species count toward collective completion % & 100% badges
    const eligible = (allRows || []).filter(
      (r) => Number(r.living_count) > 0 && r.origin !== "domestic" && r.status === "native"
    );
    const buckets = new Map();

    eligible.forEach((r) => {
      const skey = String(r.species_key || r.scientific_name || r.common_name || "").trim().toLowerCase();
      if (!skey) return;
      TAXON_RANKS.forEach(({ key, label }) => {
        const val = getCollectiveRankValue(r, key);
        if (!val) return;
        const bKey = `${key}::${val.toLowerCase()}`;
        if (!buckets.has(bKey)) {
          buckets.set(bKey, {
            rankKey: key,
            rankLabel: label,
            name: val,
            speciesSet: new Set(),
            ranks: { kingdom: new Set(), phylum: new Set(), taxClass: new Set(), order: new Set(), group: new Set(), family: new Set(), genus: new Set() },
            samplePhoto: r.sample_photo || "",
            bestCommon: r.common_name || val,
            bestSci: r.scientific_name || ""
          });
        }
        const b = buckets.get(bKey);
        b.speciesSet.add(skey);
        if (r.kingdom) b.ranks.kingdom.add(String(r.kingdom).trim());
        if (r.phylum) b.ranks.phylum.add(String(r.phylum).trim());
        if (r.tax_class) b.ranks.taxClass.add(String(r.tax_class).trim());
        if (r.tax_order) b.ranks.order.add(String(r.tax_order).trim());
        const grpVal = r.tax_group || r.tax_class || "";
        if (grpVal) b.ranks.group.add(String(grpVal).trim());
        if (r.family) b.ranks.family.add(String(r.family).trim());
        if (r.genus) b.ranks.genus.add(String(r.genus).trim());
        if (!b.samplePhoto && r.sample_photo) {
          b.samplePhoto = r.sample_photo;
          b.bestCommon = r.common_name || val;
          b.bestSci = r.scientific_name || "";
        }
      });
    });

    const entries = Array.from(buckets.values()).map((b) => {
      const seen = b.speciesSet.size;
      const total = getApproxSpeciesTotal(b.rankKey, b.name);
      const pct = Math.min(100, (seen / Math.max(1, total)) * 100);
      return {
        rankKey: b.rankKey,
        rankLabel: b.rankLabel,
        name: b.name,
        seen,
        total,
        pct,
        ranks: {
          kingdom: Array.from(b.ranks.kingdom),
          phylum: Array.from(b.ranks.phylum),
          taxClass: Array.from(b.ranks.taxClass),
          order: Array.from(b.ranks.order),
          group: Array.from(b.ranks.group),
          family: Array.from(b.ranks.family),
          genus: Array.from(b.ranks.genus)
        },
        samplePhoto: b.samplePhoto,
        bestCommon: b.bestCommon,
        bestSci: b.bestSci
      };
    });

    entries.sort((a, b) => {
      if (b.pct !== a.pct) return b.pct - a.pct;
      if (b.seen !== a.seen) return b.seen - a.seen;
      return a.name.localeCompare(b.name);
    });

    return entries;
  }

  function renderCollectiveProgressAndBadges(allRows) {
    const entries = computeCollectiveCompletionEntries(allRows);
    const unlocked = entries.filter((e) => e.pct >= 10);
    const byCollRank = collectiveRankFilter === "all"
      ? entries
      : entries.filter((e) => e.rankKey === collectiveRankFilter);
    const filteredBars = filterAndSortPctEntries(byCollRank, {
      rankSels: {
        kingdom: $("collPctKingdomFilter"),
        phylum: $("collPctPhylumFilter"),
        taxClass: $("collPctClassFilter"),
        order: $("collPctOrderFilter"),
        group: $("collPctGroupFilter"),
        family: $("collPctFamilyFilter"),
        genus: $("collPctGenusFilter")
      },
      sortSel: $("collPctSortSelect")
    });

    if ($("collectiveKpiBadges")) $("collectiveKpiBadges").textContent = String(unlocked.length);
    if ($("collectiveBadgesCountPill")) $("collectiveBadgesCountPill").textContent = String(unlocked.length);

    // Clear-filter chip state
    const hasSel = Boolean(collectiveTaxonSelection);
    $("collectiveTaxonClearBtn")?.classList.toggle("hidden", !hasSel);
    $("collectiveActiveTaxonChip")?.classList.toggle("hidden", !hasSel);
    if (hasSel && $("collectiveActiveTaxonText")) {
      const rLabel = TAXON_RANKS.find((t) => t.key === collectiveTaxonSelection.rankKey)?.label || collectiveTaxonSelection.rankKey;
      $("collectiveActiveTaxonText").textContent = `Collective ${rLabel}: ${collectiveTaxonSelection.value}`;
    }

    // 1. Render completion % bars
    const barsEl = $("collectiveTaxonBars");
    if (barsEl) {
      if (!filteredBars.length) {
        barsEl.innerHTML = `<div class="empty-state" style="padding:0.9rem;">No wild living native species in this taxonomic rank yet.</div>`;
      } else {
        barsEl.innerHTML = filteredBars.slice(0, 40).map((e) => {
          const isActive = collectiveTaxonSelection
            && collectiveTaxonSelection.rankKey === e.rankKey
            && collectiveTaxonSelection.value.toLowerCase() === e.name.toLowerCase();
          const isDone = e.pct >= 100;
          const barWidth = Math.max(e.pct > 0 ? 1.8 : 0, Math.min(100, e.pct));
          return `
            <button type="button" class="taxon-row ${isActive ? "selected" : ""}" data-coll-bar-rank="${escapeHtml(e.rankKey)}" data-coll-bar-val="${escapeHtml(e.name)}" title="Filter collective species by ${escapeHtml(e.rankLabel)}: ${escapeHtml(e.name)}">
              <div class="taxon-row-top">
                <span class="taxon-name-wrap">
                  <span class="taxon-rank-tag">${escapeHtml(e.rankLabel)}</span>
                  <span class="taxon-name">${escapeHtml(e.name)}</span>
                </span>
                <span class="taxon-pct">${formatPct(e.pct)}</span>
              </div>
              <div class="taxon-bar-track">
                <div class="taxon-bar-fill" style="width:${barWidth}%;"></div>
              </div>
              <div class="taxon-counts">
                <span>${e.seen.toLocaleString()} / ~${e.total.toLocaleString()} species app-wide</span>
                <span>${isDone ? "&#127942; 100% Complete" : (isActive ? "Filtered" : "Click to filter")}</span>
              </div>
            </button>
          `;
        }).join("");

        barsEl.querySelectorAll("[data-coll-bar-rank]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const rk = btn.dataset.collBarRank;
            const rv = btn.dataset.collBarVal;
            if (collectiveTaxonSelection && collectiveTaxonSelection.rankKey === rk && collectiveTaxonSelection.value === rv) {
              collectiveTaxonSelection = null;
            } else {
              collectiveTaxonSelection = { rankKey: rk, value: rv };
            }
            renderCollectiveSpecies();
          });
        });
      }
    }

    // 2. Render Collective 100% Photo-Crest Badges (+ top upcoming previews)
    const badgeEl = $("collectiveBadgesGrid");
    if (badgeEl) {
      const token = ++collectiveBadgeToken;
      const cards = [];
      unlocked.forEach((b, idx) => {
        const medalObj = getMedalForPct(b.pct) || MEDAL_TIERS.bronze;
        cards.push(`
          <button type="button" class="trophy-card" data-coll-badge-rank="${escapeHtml(b.rankKey)}" data-coll-badge-val="${escapeHtml(b.name)}" title="Click to filter ${escapeHtml(b.name)}" style="--badge-glow:${medalObj.glow};">
            <div class="trophy-emblem-wrap">
              ${buildUniqueBadgeSvg(b.rankKey, b.name, { size: 68, photoUrl: b.samplePhoto || "", imgId: `cb_u_${token}_${idx}`, fallbackId: `cb_uf_${token}_${idx}`, medalTier: medalObj.key })}
            </div>
            <span class="trophy-rank">${escapeHtml(b.rankLabel)} &bull; ${medalObj.icon} ${escapeHtml(medalObj.label)}</span>
            <div class="trophy-name">${escapeHtml(b.name)}</div>
            <div class="trophy-origin">${b.seen}/${b.total} &bull; ${formatPct(b.pct)} Community</div>
          </button>
        `);
      });

      const upcoming = entries.filter((e) => e.pct < 10).slice(0, unlocked.length ? 3 : 6);
      upcoming.forEach((c, idx) => {
        const theme = BADGE_RANK_THEMES[c.rankKey] || BADGE_RANK_THEMES.genus;
        const pctLabel = c.pct < 1 ? `${c.pct.toFixed(2)}%` : `${c.pct.toFixed(1)}%`;
        cards.push(`
          <button type="button" class="trophy-card locked-preview" data-coll-badge-rank="${escapeHtml(c.rankKey)}" data-coll-badge-val="${escapeHtml(c.name)}" title="Next closest collective badge — click to filter">
            <div class="trophy-emblem-wrap">
              ${buildUniqueBadgeSvg(c.rankKey, c.name, { size: 62, locked: true, photoUrl: c.samplePhoto || "", imgId: `cb_l_${token}_${idx}`, fallbackId: `cb_lf_${token}_${idx}` })}
            </div>
            <span class="trophy-rank">${escapeHtml(c.rankLabel)} &bull; ${escapeHtml(theme.tier)}</span>
            <div class="trophy-name">${escapeHtml(c.name)}</div>
            <div class="trophy-origin">${c.seen}/${c.total} (${pctLabel})</div>
          </button>
        `);
      });

      badgeEl.innerHTML = cards.length
        ? cards.join("")
        : `<div class="empty-state" style="grid-column:1/-1;padding:0.9rem;">Log wild living native species to unlock app-wide Collective Badges together!</div>`;

      badgeEl.querySelectorAll("[data-coll-badge-rank]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const rk = btn.dataset.collBadgeRank;
          const rv = btn.dataset.collBadgeVal;
          collectiveTaxonSelection = { rankKey: rk, value: rv };
          renderCollectiveSpecies();
        });
      });
    }
  }

  function getSpeciesKeyFromSighting(s) {
    return String(s?.scientificName || s?.scientific_name || s?.commonName || s?.common_name || "").trim().toLowerCase();
  }

  function buildLocalCollectiveFallback() {
    const mapByKey = new Map();
    (state.sightings || []).forEach((s) => {
      const key = getSpeciesKeyFromSighting(s);
      if (!key) return;
      const wildLiving = countsAsWildLiving(s);
      const score = Number.isFinite(Number(s?.rarity?.score)) ? Number(s.rarity.score) : null;
      const existing = mapByKey.get(key);
      const myNameLocal = getMyPhotoAuthorName();
      const wildSign = !isDomesticSighting(s) && !wildLiving;
      const safeLoc = /^-?\d{1,2}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(String(s.location || "").trim()) ? "" : (s.location || "");
      if (!existing) {
        mapByKey.set(key, {
          species_key: key,
          common_name: s.commonName || "Unknown",
          scientific_name: s.scientificName || "",
          kingdom: s.kingdom || "",
          phylum: s.phylum || "",
          tax_class: s.taxClass || "",
          tax_order: s.order || "",
          tax_group: s.group || "",
          family: s.family || "",
          genus: s.genus || "",
          conservation: s.conservation || "DD",
          status: s.status || "native",
          origin: s.origin || "wild",
          sighting_count: 1,
          living_count: wildLiving ? 1 : 0,
          sign_count: wildLiving ? 0 : 1,
          observer_count: 1,
          first_sighted_at: s.datetime || "",
          last_sighted_at: s.datetime || "",
          best_rarity_tier: wildLiving && s.rarity?.tier ? s.rarity.tier : "",
          best_rarity_score: wildLiving ? score : null,
          sample_photo: s.photo || "",
          best_location: safeLoc,
          best_finder_name: myNameLocal,
          best_sign_rarity_tier: wildSign && s.rarity?.tier ? s.rarity.tier : "",
          best_sign_rarity_score: wildSign ? score : null,
          best_sign_location: wildSign ? safeLoc : "",
          best_sign_finder_name: wildSign ? myNameLocal : ""
        });
      } else {
        existing.sighting_count++;
        if (wildLiving) existing.living_count++; else existing.sign_count++;
        if (!existing.sample_photo && s.photo) existing.sample_photo = s.photo;
        if (s.datetime && (!existing.first_sighted_at || s.datetime < existing.first_sighted_at)) existing.first_sighted_at = s.datetime;
        if (s.datetime && (!existing.last_sighted_at || s.datetime > existing.last_sighted_at)) existing.last_sighted_at = s.datetime;
        if (wildLiving && score !== null && (existing.best_rarity_score === null || score > existing.best_rarity_score)) {
          existing.best_rarity_score = score;
          existing.best_rarity_tier = s.rarity?.tier || existing.best_rarity_tier;
          if (safeLoc) existing.best_location = safeLoc;
          existing.best_finder_name = myNameLocal;
        }
        if (wildSign && score !== null && (existing.best_sign_rarity_score === null || score > existing.best_sign_rarity_score)) {
          existing.best_sign_rarity_score = score;
          existing.best_sign_rarity_tier = s.rarity?.tier || existing.best_sign_rarity_tier;
          if (safeLoc) existing.best_sign_location = safeLoc;
          existing.best_sign_finder_name = myNameLocal;
        }
      }
    });
    return Array.from(mapByKey.values());
  }

  function updateCollectiveTabBadge() {
    const rows = collectiveRows.length ? collectiveRows : buildLocalCollectiveFallback();
    if ($("collectiveSpeciesCount")) $("collectiveSpeciesCount").textContent = String(rows.length);
  }

  function setCollectiveStatus(msg, variant = "info") {
    const el = $("collectiveStatusBanner");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.className = `lookup-status ${variant}`;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  async function loadAndRenderCollectiveTab(showToastMsg = false) {
    const signedIn = Boolean(CLOUD?.getCurrentUser?.());
    $("collectiveSignedOutBanner")?.classList.toggle("hidden", signedIn);

    if (!signedIn || !FRIENDS?.fetchCollectiveSpecies) {
      collectiveRows = buildLocalCollectiveFallback();
      updateCollectiveTabBadge();
      renderCollectiveSpecies();
      setCollectiveStatus("");
      return;
    }

    if (!collectiveLoadedOnce || showToastMsg) {
      setCollectiveStatus("Loading collective species list across WildSpot...", "info");
    }
    try {
      const rows = await FRIENDS.fetchCollectiveSpecies();
      collectiveRows = Array.isArray(rows) ? rows : [];
      collectiveLoadedOnce = true;
      setCollectiveStatus("");
      updateCollectiveTabBadge();
      renderCollectiveSpecies();
      if (showToastMsg) showToast("Collective Updated", `Showing ${collectiveRows.length} unique species spotted across WildSpot.`, "success");
    } catch (err) {
      if (!collectiveRows.length) collectiveRows = buildLocalCollectiveFallback();
      renderCollectiveSpecies();
      setCollectiveStatus(`Could not load collective sightings: ${err?.message || "network error"} (showing local species).`, "warn");
    }
  }

  function renderCollectiveSpecies() {
    const gridEl = $("collectiveGridContainer");
    if (!gridEl) return;

    const myKeys = new Set(state.sightings.map(getSpeciesKeyFromSighting).filter(Boolean));
    const allRows = collectiveRows.length ? collectiveRows : buildLocalCollectiveFallback();

    // Populate Group dropdown preserving current selection
    const grpSel = $("collectiveGroupFilter");
    if (grpSel) {
      const cur = grpSel.value || "all";
      const groups = Array.from(new Set(allRows.map((r) => r.tax_group || r.tax_class || "").filter(Boolean))).sort();
      grpSel.innerHTML = [`<option value="all">All Groups (${groups.length})</option>`]
        .concat(groups.map((g) => `<option value="${escapeHtml(g)}"${g === cur ? " selected" : ""}>${escapeHtml(g)}</option>`))
        .join("");
    }

    const totalSightingsSum = allRows.reduce((acc, r) => acc + (Number(r.sighting_count) || 0), 0);
    const livingSpeciesCount = allRows.filter((r) => (Number(r.living_count) || 0) > 0).length;
    const signOnlyCount = allRows.filter((r) => (Number(r.living_count) || 0) === 0).length;
    const unseenCount = allRows.filter((r) => !myKeys.has(String(r.species_key || "").toLowerCase())).length;

    if ($("collectiveSpeciesCount")) $("collectiveSpeciesCount").textContent = String(allRows.length);
    if ($("collectiveKpiUnique")) $("collectiveKpiUnique").textContent = allRows.length.toLocaleString();
    if ($("collectiveKpiWild")) $("collectiveKpiWild").textContent = livingSpeciesCount.toLocaleString();
    if ($("collectiveKpiTotal")) $("collectiveKpiTotal").textContent = totalSightingsSum.toLocaleString();
    if ($("collectiveKpiUnseenSub")) $("collectiveKpiUnseenSub").textContent = `${unseenCount.toLocaleString()} not seen by you`;

    renderCollectiveProgressAndBadges(allRows);
    renderRankHallOfFame(allRows);
    renderCommunityRecordsSection(allRows);
    ensureCommunityVoteInit();

    // v98: 4-Card Community Rarest Hall of Fame (Animal, Plant, Fungus & Sign — with Finder Name & Location!)
    const rarestEl = $("communityRarestCard");
    if (rarestEl) {
      const consRank = { CR: 7, EN: 6, VU: 5, NT: 4, INV: 3, LC: 2, DD: 1 };
      const pickTop = (list, isSign = false) => list.slice().sort((a, b) => {
        const sa = Number((isSign ? a.best_sign_rarity_score : a.best_rarity_score) ?? -1);
        const sb = Number((isSign ? b.best_sign_rarity_score : b.best_rarity_score) ?? -1);
        if (sb !== sa) return sb - sa;
        return (consRank[b.conservation] || 0) - (consRank[a.conservation] || 0);
      })[0] || null;

      const wildRows = allRows.filter((r) => (Number(r.living_count) || 0) > 0 && r.origin !== "domestic");
      const rarestAnimal = pickTop(wildRows.filter((r) => {
        const k = String(r.kingdom || "").toLowerCase();
        return k === "animalia" || (k !== "plantae" && k !== "fungi");
      }), false);
      const rarestPlant = pickTop(wildRows.filter((r) => String(r.kingdom || "").toLowerCase() === "plantae"), false);
      const rarestFungus = pickTop(wildRows.filter((r) => String(r.kingdom || "").toLowerCase() === "fungi"), false);
      const rarestSign = pickTop(allRows.filter((r) => (Number(r.sign_count) || 0) > 0 && r.origin !== "domestic"), true);

      const slots = [
        { cls: "is-animal", kicker: "👑 Rarest Animal in Community", row: rarestAnimal, isSign: false, empty: "No wild animals logged yet." },
        { cls: "is-plant",  kicker: "🌿 Rarest Plant in Community",  row: rarestPlant,  isSign: false, empty: "No wild plants logged yet." },
        { cls: "is-fungus", kicker: "🍄 Rarest Fungus in Community", row: rarestFungus, isSign: false, empty: "No wild fungi logged yet." },
        { cls: "is-sign",   kicker: "🐾 Rarest Sign in Community",   row: rarestSign,   isSign: true,  empty: "No wildlife signs logged yet." }
      ].filter((s) => Boolean(s.row));

      if (!slots.length) {
        rarestEl.classList.add("hidden");
      } else {
        rarestEl.className = "community-rarest-grid";
        rarestEl.onclick = null;
        rarestEl.innerHTML = slots.map((slot, sIdx) => {
          const r = slot.row;
          const rcm = getConservationMeta(r.conservation);
          const rIcon = getGroupIcon(r.tax_group, r.tax_class);
          const rScore = slot.isSign
            ? (r.best_sign_rarity_score !== null && r.best_sign_rarity_score !== undefined ? Number(r.best_sign_rarity_score) : null)
            : (r.best_rarity_score !== null && r.best_rarity_score !== undefined ? Number(r.best_rarity_score) : null);
          const rTier = (slot.isSign ? r.best_sign_rarity_tier : r.best_rarity_tier) || rcm.label;
          const rLoc = (slot.isSign ? r.best_sign_location : r.best_location) || "";
          const rFinder = (slot.isSign ? r.best_sign_finder_name : r.best_finder_name) || "WildSpot Explorer";
          return `
            <div class="community-rarest-card ${slot.cls}" data-rarest-slot="${sIdx}" title="Click to open Encyclopedia dossier">
              <img class="community-rarest-thumb" src="${escapeHtml(r.sample_photo || rIcon)}" alt="${escapeHtml(r.common_name)}" />
              <div style="min-width:0;flex:1;">
                <div class="community-rarest-kicker">${slot.kicker}</div>
                <div class="community-rarest-title">${escapeHtml(r.common_name)}</div>
                <div class="community-rarest-sci">${escapeHtml(r.scientific_name || "")}</div>
                <div style="display:flex;gap:0.3rem;flex-wrap:wrap;margin-top:0.32rem;align-items:center;">
                  <span class="badge ${rcm.badgeClass}">${rcm.code}</span>
                  <span class="mono-pill" style="font-size:0.63rem;color:#7dd3fc;border-color:rgba(56,189,248,0.45);">&#128100; Found by ${escapeHtml(rFinder)}</span>
                  ${rLoc ? `<span class="mono-pill" style="font-size:0.63rem;color:#fde68a;border-color:rgba(251,191,36,0.4);">&#128205; ${escapeHtml(rLoc)}</span>` : ""}
                </div>
              </div>
              <div class="community-rarest-score">
                <strong>${rScore !== null ? rScore : rcm.code}</strong>
                <span>${escapeHtml(rTier)}</span>
              </div>
            </div>
          `;
        }).join("");
        rarestEl.classList.remove("hidden");
        rarestEl.querySelectorAll("[data-rarest-slot]").forEach((card) => {
          card.addEventListener("click", () => {
            const r = slots[Number(card.dataset.rarestSlot)]?.row;
            if (!r) return;
            openEncyclopediaForSpeciesObject({
              commonName: r.common_name,
              scientificName: r.scientific_name || "",
              kingdom: r.kingdom || "",
              phylum: r.phylum || "",
              taxClass: r.tax_class || "",
              order: r.tax_order || "",
              group: r.tax_group || "",
              family: r.family || "",
              genus: r.genus || "",
              conservation: r.conservation || "DD",
              status: r.status || "native",
              origin: r.origin || "wild",
              photo: r.sample_photo || "",
              datetime: r.last_sighted_at || r.first_sighted_at || ""
            });
          });
        });
      }
    }

    if ($("collTabAllCount")) $("collTabAllCount").textContent = String(allRows.length);
    if ($("collTabLivingCount")) $("collTabLivingCount").textContent = String(livingSpeciesCount);
    if ($("collTabSignsCount")) $("collTabSignsCount").textContent = String(signOnlyCount);
    if ($("collTabUnseenCount")) $("collTabUnseenCount").textContent = String(unseenCount);

    const q = ($("collectiveSearchInput")?.value || "").trim().toLowerCase();
    const groupFilter = grpSel?.value || "all";
    const sortMode = $("collectiveSortSelect")?.value || "newest";

    let filtered = allRows.filter((r) => {
      const seenByMe = myKeys.has(String(r.species_key || "").toLowerCase());
      if (collectiveScope === "living" && !(Number(r.living_count) > 0)) return false;
      if (collectiveScope === "signs" && Number(r.living_count) > 0) return false;
      if (collectiveScope === "unseen" && seenByMe) return false;
      if (collectiveTaxonSelection) {
        const rv = getCollectiveRankValue(r, collectiveTaxonSelection.rankKey).toLowerCase();
        if (rv !== collectiveTaxonSelection.value.toLowerCase()) return false;
      }
      if (groupFilter !== "all" && (r.tax_group || r.tax_class || "") !== groupFilter) return false;
      if (q) {
        const hay = [r.common_name, r.scientific_name, r.kingdom, r.phylum, r.tax_class, r.tax_order, r.tax_group, r.family, r.genus]
          .filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortMode === "most_sighted") return (Number(b.sighting_count) || 0) - (Number(a.sighting_count) || 0);
      if (sortMode === "oldest") return String(a.first_sighted_at || "9999").localeCompare(String(b.first_sighted_at || "9999"));
      if (sortMode === "rarity") return (Number(b.best_rarity_score) || -1) - (Number(a.best_rarity_score) || -1);
      if (sortMode === "alpha") return String(a.common_name || "").localeCompare(String(b.common_name || ""));
      return String(b.last_sighted_at || "").localeCompare(String(a.last_sighted_at || ""));
    });

    if ($("collectiveCountBadge")) $("collectiveCountBadge").textContent = String(filtered.length);

    if (!filtered.length) {
      gridEl.innerHTML = `<div class="empty-state"><h4>No collective species match</h4>${collectiveScope === "unseen" ? "You've spotted every species logged on WildSpot so far!" : "Try clearing your search or filter."}</div>`;
      return;
    }

    gridEl.innerHTML = `<div class="collective-grid">${filtered.map((r, idx) => {
      const seenByMe = myKeys.has(String(r.species_key || "").toLowerCase());
      const cm = getConservationMeta(r.conservation);
      const icon = getGroupIcon(r.tax_group, r.tax_class);
      const hasPhoto = Boolean(r.sample_photo);
      const trail = [r.tax_class, r.tax_order, r.family, r.genus].filter(Boolean).join(" › ");
      const media = hasPhoto
        ? `<img src="${escapeHtml(r.sample_photo)}" alt="${escapeHtml(r.common_name)}" data-coll-lightbox="${idx}" style="cursor:zoom-in;" />`
        : `<div class="card-media-placeholder" style="height:100%;"><img src="${escapeHtml(icon)}" alt="" style="width:62px;height:62px;" /><span style="font-family:var(--font-mono);font-size:0.68rem;">${escapeHtml(r.tax_group || r.tax_class || "Wildlife")}</span></div>`;
      const obsCount = Number(r.observer_count) || 1;
      const sigCount = Number(r.sighting_count) || 1;
      const rarityBadge = r.best_rarity_score !== null && r.best_rarity_score !== undefined && r.best_rarity_tier
        ? `<span class="badge badge-rare">${escapeHtml(r.best_rarity_tier)} &middot; ${r.best_rarity_score}</span>`
        : "";
      const credit = hasPhoto ? resolveCollectivePhotoCredit(r.sample_photo) : null;
      return `
        <article class="sighting-card clickable-encyc-card" data-coll-card="${idx}" title="Click to open full Encyclopedia dossier for ${escapeHtml(r.common_name)}">
          <div class="collective-card-media">
            ${media}
            ${credit ? buildPhotoCreditPillHtml(credit.type, credit.short, credit.title) : ""}
            <div style="position:absolute;top:0.5rem;left:0.5rem;right:0.5rem;display:flex;justify-content:space-between;align-items:center;pointer-events:none;gap:0.3rem;">
              <span class="badge ${cm.badgeClass}">${cm.code}</span>
              <span class="${seenByMe ? "collective-seen-pill" : "collective-unseen-pill"}">${seenByMe ? "Seen by you &#10003;" : "Not yet spotted"}</span>
            </div>
          </div>
          <div class="card-body">
            <div>
              <h3 class="card-common">${escapeHtml(r.common_name)}</h3>
              <div class="card-sci">${escapeHtml(r.scientific_name || "Scientific name unspecified")}</div>
            </div>
            <div class="card-badges">
              ${rarityBadge}
              <span class="mono-pill" style="font-size:0.65rem;">&times;${sigCount} log${sigCount === 1 ? "" : "s"}</span>
              <span class="mono-pill" style="font-size:0.65rem;color:var(--sky);">${obsCount} explorer${obsCount === 1 ? "" : "s"}</span>
              ${r.tax_group ? `<span class="badge badge-dd">${escapeHtml(r.tax_group)}</span>` : ""}
              ${(Number(r.living_count) || 0) === 0 ? `<span class="badge badge-remains">${r.origin === "domestic" ? "Domestic Only" : "Sign Only"}</span>` : ""}
            </div>
            ${trail ? `<div class="card-taxonomy">${escapeHtml(trail)}</div>` : ""}
            <div class="card-meta-list">
              ${r.first_sighted_at ? `<div class="card-meta-item"><span>First found: ${escapeHtml(formatDisplayDate(r.first_sighted_at))}</span></div>` : ""}
              ${r.last_sighted_at && r.last_sighted_at !== r.first_sighted_at ? `<div class="card-meta-item"><span>Latest: ${escapeHtml(formatDisplayDate(r.last_sighted_at))}</span></div>` : ""}
            </div>
            <div class="card-footer">
              <span class="mono-inline" style="font-size:0.66rem;color:var(--text-muted);">${escapeHtml(cm.label)}</span>
              <div class="card-actions-right">
                <button type="button" class="card-action-btn" data-coll-info="${idx}">Info</button>
                <button type="button" class="card-action-btn" data-coll-log="${idx}">Log It</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join("")}</div>`;

    gridEl.querySelectorAll("[data-coll-lightbox]").forEach((img) => {
      img.addEventListener("click", () => {
        const r = filtered[Number(img.dataset.collLightbox)];
        if (!r || !r.sample_photo) return;
        const credit = resolveCollectivePhotoCredit(r.sample_photo);
        openLightboxGallery([{
          url: r.sample_photo,
          fullUrl: r.sample_photo,
          creditType: credit?.type || "community",
          creditLabel: credit?.label || "Community Explorer Photo",
          caption: `${r.common_name}${r.scientific_name ? ` (${r.scientific_name})` : ""} — WildSpot Community Dex`
        }], 0);
      });
    });

    gridEl.querySelectorAll("[data-coll-info]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const r = filtered[Number(btn.dataset.collInfo)];
        if (!r) return;
        openEncyclopediaForSpeciesObject({
          commonName: r.common_name,
          scientificName: r.scientific_name || "",
          kingdom: r.kingdom || "",
          phylum: r.phylum || "",
          taxClass: r.tax_class || "",
          order: r.tax_order || "",
          group: r.tax_group || "",
          family: r.family || "",
          genus: r.genus || "",
          conservation: r.conservation || "DD",
          status: r.status || "native",
          origin: r.origin || "wild",
          photo: r.sample_photo || "",
          datetime: r.last_sighted_at || r.first_sighted_at || ""
        });
      });
    });

    gridEl.querySelectorAll("[data-coll-card]").forEach((card) => {
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("button, a, [data-coll-lightbox]")) return;
        const r = filtered[Number(card.dataset.collCard)];
        if (!r) return;
        openEncyclopediaForSpeciesObject({
          commonName: r.common_name,
          scientificName: r.scientific_name || "",
          kingdom: r.kingdom || "",
          phylum: r.phylum || "",
          taxClass: r.tax_class || "",
          order: r.tax_order || "",
          group: r.tax_group || "",
          family: r.family || "",
          genus: r.genus || "",
          conservation: r.conservation || "DD",
          status: r.status || "native",
          origin: r.origin || "wild",
          photo: r.sample_photo || "",
          datetime: r.last_sighted_at || r.first_sighted_at || ""
        });
      });
    });

    gridEl.querySelectorAll("[data-coll-log]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const r = filtered[Number(btn.dataset.collLog)];
        if (!r) return;
        openLogModalWithPrefill({
          commonName: r.common_name,
          scientificName: r.scientific_name || "",
          kingdom: r.kingdom || "",
          phylum: r.phylum || "",
          taxClass: r.tax_class || "",
          order: r.tax_order || "",
          group: r.tax_group || "",
          family: r.family || "",
          genus: r.genus || "",
          conservation: r.conservation || "DD",
          status: r.status || "native",
          origin: r.origin || "wild"
        }, true);
      });
    });
  }

  function getDiscoveredSpeciesList() {
    const mapBySpecies = new Map();
    state.sightings.forEach((s) => {
      const key = (s.scientificName || s.commonName).trim().toLowerCase();
      if (!key) return;
      if (!mapBySpecies.has(key)) {
        mapBySpecies.set(key, {
          key,
          commonName: s.commonName,
          scientificName: s.scientificName,
          kingdom: s.kingdom,
          phylum: s.phylum,
          taxClass: s.taxClass,
          order: s.order,
          group: s.group,
          family: s.family,
          genus: s.genus,
          conservation: s.conservation,
          photo: s.photo || "",
          count: 0,
          firstSeen: s.datetime,
          lastSeen: s.datetime,
          locations: new Set()
        });
      }
      const entry = mapBySpecies.get(key);
      entry.count++;
      if (!entry.photo && s.photo) entry.photo = s.photo;
      if (s.datetime && (!entry.firstSeen || s.datetime < entry.firstSeen)) entry.firstSeen = s.datetime;
      if (s.datetime && (!entry.lastSeen || s.datetime > entry.lastSeen)) entry.lastSeen = s.datetime;
      if (s.location) entry.locations.add(s.location);
    });
    return Array.from(mapBySpecies.values()).sort((a, b) => a.commonName.localeCompare(b.commonName));
  }

  function renderEncyclopediaList() {
    const all = getDiscoveredSpeciesList();
    $("encycSpeciesCount").textContent = String(all.length);
    $("encycListCount").textContent = String(all.length);

    const q = ($("encycSearchInput")?.value || "").trim().toLowerCase();
    const filtered = q
      ? all.filter((s) =>
          s.commonName.toLowerCase().includes(q) ||
          (s.scientificName || "").toLowerCase().includes(q) ||
          (s.group || "").toLowerCase().includes(q) ||
          (s.family || "").toLowerCase().includes(q)
        )
      : all;

    const listEl = $("encycSpeciesList");
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state" style="padding:1rem;">No matching species found.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((s) => {
      const cm = getConservationMeta(s.conservation);
      const thumb = s.photo || getGroupIcon(s.group, s.taxClass);
      const active = encycActiveKey === s.key ? "active" : "";
      return `
        <button type="button" class="encyc-species-item ${active}" data-encyc-key="${escapeHtml(s.key)}">
          <img class="encyc-item-thumb" src="${escapeHtml(thumb)}" alt="" />
          <div class="encyc-item-meta">
            <div class="encyc-item-name">${escapeHtml(s.commonName)}</div>
            <div class="encyc-item-sci">${escapeHtml(s.scientificName || s.group || "—")}</div>
          </div>
          <span class="badge ${cm.badgeClass}">${cm.code}</span>
        </button>
      `;
    }).join("");

    listEl.querySelectorAll("[data-encyc-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const picked = all.find((x) => x.key === btn.dataset.encycKey);
        if (picked) openEncyclopediaSpecies(picked);
      });
    });
  }

  const encycFullArticleCache = new Map();

  async function fetchFullWikipediaArticle(titleQuery) {
    const clean = String(titleQuery || "").trim();
    if (!clean) return null;
    const ck = clean.toLowerCase();
    if (encycFullArticleCache.has(ck)) return encycFullArticleCache.get(ck);

    const url = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&titles=${encodeURIComponent(clean)}&format=json&origin=*`;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const json = await res.json();
      const pages = Object.values(json?.query?.pages || {});
      const pg = pages[0];
      if (!pg || pg.missing !== undefined || !pg.extract) return null;

      const skipRe = /^(see also|references|external links|further reading|notes|citations|gallery|bibliography|footnotes|sources|explanatory notes)$/i;
      const rawText = String(pg.extract).replace(/\r\n/g, "\n");
      const lines = rawText.split("\n");
      const sections = [];
      let cur = { heading: "Overview", level: 2, lines: [] };

      lines.forEach((line) => {
        const m = line.match(/^(={2,4})\s*(.+?)\s*\1\s*$/);
        if (m) {
          if (cur.lines.length) sections.push(cur);
          cur = { heading: m[2].trim(), level: m[1].length, lines: [] };
        } else {
          cur.lines.push(line);
        }
      });
      if (cur.lines.length) sections.push(cur);

      const cleanSections = sections
        .filter((s) => !skipRe.test(s.heading.trim()))
        .map((s) => {
          const paras = s.lines.join("\n").split(/\n{2,}/).map((p) => p.replace(/\s+/g, " ").trim()).filter((p) => p.length > 20);
          return { heading: s.heading, level: s.level, paragraphs: paras };
        })
        .filter((s) => s.paragraphs.length > 0);

      const parsed = {
        title: pg.title || clean,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(pg.title || clean).replace(/\s+/g, "_"))}`,
        sections: cleanSections
      };
      encycFullArticleCache.set(ck, parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  async function fetchGbifSpeciesProfile(sciName, commonName) {
    const query = String(sciName || commonName || "").trim();
    if (!query) return null;
    const ck = `gbif:${query.toLowerCase()}`;
    if (encycFullArticleCache.has(ck)) return encycFullArticleCache.get(ck);
    try {
      const res = await fetch(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(query)}`);
      if (!res.ok) return null;
      const m = await res.json();
      if (!m || !m.usageKey || m.matchType === "NONE") return null;

      let aliases = [];
      try {
        const vr = await fetch(`https://api.gbif.org/v1/species/${encodeURIComponent(m.usageKey)}/vernacularNames?limit=40`);
        if (vr.ok) {
          const vj = await vr.json();
          const seen = new Set();
          (vj?.results || []).forEach((v) => {
            if (v.language && !/^(eng|en)$/i.test(v.language)) return;
            const nm = String(v.vernacularName || "").trim();
            if (nm && !seen.has(nm.toLowerCase())) {
              seen.add(nm.toLowerCase());
              aliases.push(nm);
            }
          });
        }
      } catch {}

      const profile = {
        key: m.usageKey,
        scientificName: m.scientificName || "",
        canonicalName: m.canonicalName || "",
        authorship: m.scientificName && m.canonicalName ? m.scientificName.replace(m.canonicalName, "").trim() : "",
        rank: m.rank || "",
        status: m.status || "",
        aliases: aliases.slice(0, 8),
        url: `https://www.gbif.org/species/${m.usageKey}`
      };
      encycFullArticleCache.set(ck, profile);
      return profile;
    } catch {
      return null;
    }
  }

  function buildOfflineFieldSigns(sp) {
    const txt = [sp?.commonName, sp?.scientificName, sp?.taxClass, sp?.order, sp?.group, sp?.family, sp?.genus]
      .filter(Boolean).join(" ").toLowerCase();
    if (/bird|aves|hawk|eagle|owl|osprey|duck|heron|egret|cardinal|jay|woodpecker|crow|raven/.test(txt)) {
      return {
        tracks: "Three toes forward and one toe back (anisodactyl) for songbirds/raptors; webbed prints near water for ducks/gulls; zygodactyl (2 forward, 2 back) for woodpeckers.",
        droppings: /owl|hawk|eagle|osprey|falcon/.test(txt)
          ? "Whitewash streaks beneath favored perches/nests plus regurgitated pellets packed with fur, feathers, and tiny bones."
          : "Small white-and-dark uric-acid droppings on perches, docks, or leaves below feeding spots.",
        homes: /owl|woodpecker/.test(txt)
          ? "Tree cavities, snags, or nest boxes (woodpeckers excavate fresh round/oval holes; owls reuse old cavities or stick nests)."
          : (/hawk|eagle|osprey/.test(txt) ? "Large high stick platform nests near treetops, utility towers, or open water." : "Woven cup nests of twigs, grass, moss, or mud tucked in shrubs, eaves, or forked branches."),
        otherSigns: "Molted feathers, eggshells beneath nests, chipped bark/wood shavings (woodpeckers), and distinctive territorial songs/calls."
      };
    }
    if (/snake|colubr|viper|cobra|elapid|serpent/.test(txt)) {
      return {
        tracks: "Smooth S-shaped serpentine slither trails across sand, mud, or dust (straight push-tracks for heavy vipers).",
        droppings: "Dark oblong scat capped with chalky white urates, often containing hair or tiny bones.",
        homes: "Uses mammal burrows, rock crevices, brush piles, hollow logs, and warm edges under boards/pavers.",
        otherSigns: "Translucent papery shed skins (turned inside-out!), leathery white eggs tucked in damp mulch, or dry tail-rattle sounds in leaves."
      };
    }
    if (/turtle|tortoise|gopherus|terrapene/.test(txt)) {
      return {
        tracks: "Two parallel claw-dragged flipper/foot rows separated by a smooth belly/plastron groove on sand or mud.",
        droppings: "Firm fibrous plant-matter pellets (tortoises) or soft aquatic droppings along basking logs.",
        homes: "Deep sandy half-moon burrows (Gopher Tortoise!) or shallow sunny basking spots along pond banks.",
        otherSigns: "Dug-up circular egg chambers with scattered leathery shells (predated nests) and empty dry shells."
      };
    }
    if (/deer|canis|coyote|fox|raccoon|opossum|squirrel|bear|bobcat|rabbit|mammal|procyon|didelphis/.test(txt)) {
      return {
        tracks: /deer/.test(txt) ? "Heart-shaped cloven 2-toe hoof prints (2–3.5 in)." : (/raccoon/.test(txt) ? "Distinctive miniature hand-like 5-toed prints (front ~2 in, hind ~3–4 in)." : "4- or 5-toed paw prints (check claw marks: dogs/foxes/coyotes show claws; cats retract them)."),
        droppings: /deer/.test(txt) ? "Piles of dark shiny oval pellets (~0.5 in)." : (/raccoon/.test(txt) ? "Tubular dark latrine droppings often holding berry seeds (avoid breathing dust — parasite risk!)." : "Tubular tapered scat (predators show fur/bone; herbivores show plant fiber)."),
        homes: "Burrows, tree dens, brush nests, leaf dreys high in oaks (squirrels), or sheltered hollows under decks/logs.",
        otherSigns: "Chewed acorns/pinecones, bark rubs/scrapes on saplings (deer), well-worn game trails, shed fur/antlers, and night calls."
      };
    }
    if (/frog|toad|hyla|bufo|anaxyrus|salamander|amphib/.test(txt)) {
      return {
        tracks: "Tiny splayed toe prints in damp mud right next to puddles or pond edges (rarely lasting once dried).",
        droppings: "Tiny dark cylindrical pellets (~0.25–0.5 in) containing shiny beetle/ant exoskeleton bits.",
        homes: "Moist leaf litter, beneath flowerpots/logs, damp bark crevices, and shallow rain-fed breeding pools.",
        otherSigns: "Clear jelly-like egg masses or long beaded egg strings (toads) in still water, tadpoles, and evening choruses."
      };
    }
    if (/spider|arachnid|orb.?weaver|widow|recluse/.test(txt)) {
      return {
        tracks: "No footprints — look for silky draglines and anchors across branches, eaves, or doorways.",
        droppings: "Tiny chalky white/dark specks directly underneath resting webs.",
        homes: "Distinctive web architecture (wheel-shaped orb webs, messy cobwebs for widows, funnel tunnels in grass, or silken leaf retreats).",
        otherSigns: "Papery spherical/spiked egg sacs, hollow molted exoskeletons, and silk-wrapped insect prey."
      };
    }
    if (/ant|bee|wasp|hornet|yellowjacket|butterfly|moth|beetle|cricket|cicada|insect/.test(txt)) {
      return {
        tracks: "Tiny scuffed trails in soft sand (ant highways, beetle tracks) or exit holes in soil/wood.",
        droppings: "Tiny dark pepper-grain frass pellets on chewed leaves directly beneath caterpillars or wood dust beneath carpenter bees/beetles.",
        homes: /ant/.test(txt) ? "Soil mounds (loose dome with no center hole = fire ant), sand craters, or rotting wood galleries." : (/wasp|hornet|yellowjacket/.test(txt) ? "Papery grey umbrella combs under eaves, round hanging nests, or busy ground holes." : "Hollow stems, chewed leaf tubes, silk cocoons, chrysalides, or soil burrows."),
        otherSigns: "Molted shed skins (cicada shells clinging to bark!), chewed leaf margins, egg clusters underneath leaves, and buzzing/chirping."
      };
    }
    return {
      tracks: "Most plants, fungi, mollusks, and marine species leave few land tracks (look for mucus trails from snails/slugs or shell drag grooves on sand).",
      droppings: "Not applicable for plants/fungi — look for spore prints (mushrooms) or scattered seeds/pollen.",
      homes: "Anchors directly to soil, host trees, leaf litter, rocky reefs, or sandy substrates.",
      otherSigns: "Galls, fruiting bodies, seed pods, empty shells, leaf mines, or shed outer layers."
    };
  }

  function buildOfflineCareLegalityPest(sp) {
    const txt = [sp?.commonName, sp?.scientificName, sp?.taxClass, sp?.order, sp?.group, sp?.family, sp?.genus]
      .filter(Boolean).join(" ").toLowerCase();
    const cons = String(sp?.conservation || "DD").toUpperCase();
    const isDom = sp?.origin === "domestic" || sp?.status === "domestic";
    const isInv = sp?.status === "invasive" || cons === "INV";

    // Pest Status
    let pestStatus = {
      category: "not_pest",
      label: "Not a Pest — Native Wildlife",
      reason: "Native species help maintain natural food webs, pollination, soil health, and biodiversity.",
      safeControl: "Leave undisturbed where possible; use gentle exclusion (sealing gaps, removing outdoor food) if visiting porches."
    };
    if (/fire ant|solenopsis|mosquito|tick|chigger|roach|cockroach|termite|bed bug|flea|german yellowjacket|house mouse|norway rat/.test(txt) || isInv) {
      pestStatus = {
        category: isInv ? "invasive_pest" : "common_pest",
        label: isInv ? "Invasive / Ecological Pest" : "Common Pest / Nuisance",
        reason: isInv
          ? "Non-native invasive species can outcompete native wildlife, alter habitats, or create health/property issues."
          : "Often considered a nuisance or biting/structural pest around homes and yards.",
        safeControl: "Use targeted, species-specific control and exclusion (remove standing water, seal entry points, avoid broad-spectrum poisons that harm native predators & bees)."
      };
    } else if (/bee|wasp|hawk|eagle|owl|osprey|spider|ladybug|ladybird|assassin bug|mantis|bat|snake|toad|frog|dragonfly/.test(txt)) {
      pestStatus = {
        category: "beneficial",
        label: "Beneficial Species",
        reason: "Provides major free ecological services — pollination, mosquito/rodent/pest control, and healthy ecosystem balance!",
        safeControl: "Protect habitat and avoid spraying broad insecticides around this species."
      };
    }

    // Legality & Permits
    let legalityAndPermits = {
      status: "Legal (Check Local Laws)",
      summary: "Wild species rules vary strongly by state, county, and country. Observe in the wild rather than taking home.",
      federalLaws: ["CR", "EN", "VU"].includes(cons) ? "May be protected under the Endangered Species Act (ESA) / CITES — illegal to harm, capture, or trade." : "Check USFWS federal protections if endangered, migratory, or marine.",
      stateAndLocalNotes: "State wildlife agencies (e.g., Florida FWC) regulate wild animal possession, collection limits, and wildlife rehab permits.",
      permitsNeeded: ["State wildlife / collection permit if applicable", "Fishing/hunting license if game species"],
      disclaimer: "Always confirm current regulations with your state wildlife agency (e.g., FWC) before keeping, catching, or moving any wild organism."
    };
    if (isDom) {
      legalityAndPermits = {
        status: "Domestic — Generally Legal",
        summary: "Domestic pets/livestock are generally legal to keep, subject to local city/HOA zoning rules, leash laws, and vaccination requirements.",
        federalLaws: "None for standard domestic species (exotic pets like parrots may have CITES documentation rules).",
        stateAndLocalNotes: "Follow local county pet licensing, rabies vaccination, and animal-welfare ordinances.",
        permitsNeeded: ["Standard pet license / rabies certificate (dogs & cats)"],
        disclaimer: "Check local city/HOA rules for poultry, livestock, or exotic breeds."
      };
    } else if (/bird|aves|hawk|eagle|owl|osprey|cardinal|jay|duck|heron|egret|gull|crow|raven|woodpecker|warbler|sparrow/.test(txt)) {
      legalityAndPermits = {
        status: "Protected — Illegal to Keep",
        summary: "Almost all native US birds — PLUS their feathers, nests, eggs, and bones — are strictly protected by federal law! You may NOT keep them as pets or collect their parts.",
        federalLaws: "Migratory Bird Treaty Act (MBTA); Eagles also protected by the Bald and Golden Eagle Protection Act; threatened species by ESA.",
        stateAndLocalNotes: "Injured or orphaned native birds MUST be handed to a state/federally licensed wildlife rehabilitator.",
        permitsNeeded: ["USFWS Federal Migratory Bird Permit (rehab/research/education only)", "State Wildlife Rehab Permit"],
        disclaimer: "Non-native invasives (European Starling, House Sparrow, Rock Pigeon) are exceptions — verify locally."
      };
    } else if (isInv) {
      legalityAndPermits = {
        status: "Restricted / Invasive — Prohibited",
        summary: "Invasive/prohibited species are often illegal to buy, sell, breed, transport, or release alive into the wild (many states like Florida strictly restrict possession).",
        federalLaws: "Lacey Act may restrict interstate transport of injurious species.",
        stateAndLocalNotes: "Check Florida FWC Prohibited Species lists or your state invasive-species rules before keeping or moving.",
        permitsNeeded: ["Special exhibition/research permit only (typically no pet permits)"],
        disclaimer: "Never release unwanted exotic pets or plants into the wild!"
      };
    } else if (/turtle|tortoise|gopherus|snake|frog|toad|alligator|crocodile|lizard|salamander/.test(txt)) {
      legalityAndPermits = {
        status: /gopherus|alligator|crocodile|indigo|sea turtle/.test(txt) || ["CR", "EN", "VU"].includes(cons)
          ? "Protected — Illegal to Keep"
          : "Permit Required / Check State Rules",
        summary: "Many native reptiles and amphibians have strict bag limits, size limits, or full bans on wild collection/sale (e.g. Gopher Tortoises, box turtles, sea turtles, and alligators are strictly protected!).",
        federalLaws: ["CR", "EN", "VU"].includes(cons) ? "Protected under ESA / CITES where applicable." : "Varies by species; federal ESA protects threatened/endangered species.",
        stateAndLocalNotes: "States (such as FL/FWC) strictly regulate venomous reptiles, native turtles, and wild-caught amphibians.",
        permitsNeeded: ["State recreational or reptile permit where allowed", "Licensed rehab/education permit for protected species"],
        disclaimer: "Verify exact bag/possession laws before touching or collecting any reptile or amphibian."
      };
    }

    // Captive Care Reference
    let captiveCare = null;
    if (isDom) {
      captiveCare = {
        recommended: true,
        difficulty: "Beginner–Intermediate",
        enclosure: "Species-appropriate clean housing with safe temperature control, fresh water, enrichment, and shelter from weather/predators.",
        temperatureAndLighting: "Comfortable indoor/sheltered temperature range suited to the breed/species.",
        dietAndFeeding: "Balanced complete commercial diet formulated specifically for this species + constant fresh water.",
        enrichmentAndSocial: "Daily interaction, exercise, foraging enrichment, and regular veterinary wellness checks.",
        commonMistakes: ["Skipping preventative vet care/vaccines", "Feeding unbalanced table scraps or toxic human foods", "Insufficient exercise or enrichment."],
        ethicalNote: "Domestic species depend fully on responsible lifetime care."
      };
    } else if (!/plant|tree|oak|pine|fern|flower|fung|mushroom/.test(txt)) {
      captiveCare = {
        recommended: false,
        difficulty: legalityAndPermits.status.includes("Illegal") ? "Illegal / Rehab Only" : "Expert / Reference Only",
        enclosure: "Wild organisms require large natural territories, complex microclimates, and specialized enclosures (licensed rehab/sanctuary standards if recovering from injury).",
        temperatureAndLighting: "Requires full natural photoperiod, proper UVB/basking gradients (for ectotherms), and clean humidity/airflow matching its native habitat.",
        dietAndFeeding: "Wild-type whole-prey, nectar, insect, or forage diet — improper grocery-store substitutes rapidly cause fatal nutritional deficiencies.",
        enrichmentAndSocial: "Minimize human handling and stress — wild animals are happiest and healthiest living free in native habitat.",
        commonMistakes: ["Keeping wild-caught animals as pets (high stress & mortality)", "Wrong temperature/UVB causing metabolic bone disease", "Feeding inappropriate bread/milk/meat scraps."],
        ethicalNote: "Provided strictly as educational/licensed rehab reference — observe wild species freely in nature whenever healthy!"
      };
    }

    return { pestStatus, legalityAndPermits, captiveCare };
  }

  async function fetchWikiSummary(query) {
    if (!query) return null;
    try {
      const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query.trim())}`);
      if (!res.ok) return null;
      const json = await res.json();
      if (!json || json.type === "disambiguation" || !json.extract) return null;
      return {
        title: json.title || query,
        description: json.description || "",
        extract: json.extract || "",
        thumbnail: json.thumbnail?.source || "",
        url: json.content_urls?.desktop?.page || ""
      };
    } catch {
      return null;
    }
  }

  async function fetchInatEncycMeta(query) {
    if (!query) return null;
    try {
      const res = await fetch(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(query)}&per_page=1&is_active=true`);
      if (!res.ok) return null;
      const json = await res.json();
      const t = json.results?.[0];
      if (!t) return null;
      return {
        id: t.id,
        observationsCount: t.observations_count || 0,
        wikipediaUrl: t.wikipedia_url || "",
        photo: t.default_photo?.medium_url || t.default_photo?.square_url || "",
        taxonomy: extractTaxonomyFromInat(t)
      };
    } catch {
      return null;
    }
  }

  function buildOfflineSafetyAndUses(sp) {
    const txt = [sp?.commonName, sp?.scientificName, sp?.taxClass, sp?.order, sp?.group, sp?.family, sp?.genus]
      .filter(Boolean).join(" ").toLowerCase();

    let safety = {
      dangerLevel: "caution",
      dangerLabel: "Use Respectful Caution",
      risks: "Most wild organisms try to avoid people, but can bite, scratch, pinch, or carry bacteria/parasites if grabbed or cornered.",
      howToStaySafe: [
        "Observe from a comfortable distance — avoid picking up or cornering wild animals.",
        "Wash hands thoroughly with soap and water after touching outdoor soil, shells, feathers, or enclosures."
      ],
      firstAidEmergency: "Wash any minor scratch or bite with soap and running water for 5+ minutes and cover with a clean bandage. Seek medical care for deep wounds, redness/swelling, fever, or allergic reactions.",
      whatNotToDo: ["Do not handle wild animals bare-handed or disturb nests/young.", "Do not ignore spreading redness, fever, or breathing trouble after an injury."],
      soothingHomeRemedies: ["Cool damp compress (10–15 min) to ease minor soreness or swelling.", "Simple unscented moisturizer or colloidal oatmeal wash for mild skin irritation."]
    };

    let uses = {
      summary: "Every native organism plays a vital role in its local food web, nutrient cycling, and biodiversity monitoring.",
      categories: [
        { label: "Ecological Role", detail: "Helps balance predator/prey populations, recycle nutrients, or indicate healthy water, soil, and air." },
        { label: "Science & Education", detail: "Studied in ecology, evolution, wildlife conservation, and citizen-science apps like WildSpot." }
      ]
    };

    if (/coral snake|micrurus|cobra|naja|krait|mamba|taipan|sea snake|elapid/.test(txt)) {
      safety = {
        dangerLevel: "venomous_toxic",
        dangerLabel: "Neurotoxic Venom — CALL 911",
        risks: "Elapid venoms (coral snakes, cobras) are primarily neurotoxic — bites may look minor at first with little swelling, then cause slurred speech, drooping eyelids, weakness, or breathing failure hours later!",
        howToStaySafe: [
          "Keep 6+ feet away and never touch colorful banded snakes or hooded snakes — remember Florida coral snakes are small and shy, not aggressive unless stepped on or handled.",
          "Watch where you put hands in leaf litter, pine straw, logs, and sandy brush."
        ],
        firstAidEmergency: "CALL 911 IMMEDIATELY even if the bite looks tiny or barely hurts! Keep the person calm and still, remove rings/watches/tight clothes, keep the limb still at/below heart level, and get to an ER for antivenom & airway monitoring.",
        whatNotToDo: ["NEVER wait for symptoms to start — neurotoxic venom can be delayed!", "NEVER cut, suck, ice, or apply a tight tourniquet."],
        soothingHomeRemedies: ["No home remedy works for elapid venom — emergency antivenom and hospital monitoring save lives."],
        healingFaster: ["Follow ER wound-care, tetanus, and follow-up monitoring closely after antivenom clearance.", "Rest the affected limb and watch closely for delayed swelling, weakness, or allergy (serum sickness) over the next 1–2 weeks."]
      };
      uses = {
        summary: "Elapid snakes play key ecological roles controlling other reptiles/rodents and power vital neurological medicine research.",
        categories: [
          { label: "Medicine / Science", detail: "Neurotoxins from cobras and coral snakes help researchers study nerve pathways, chronic pain blockers, and blood-pressure regulation." },
          { label: "Ecosystem", detail: "Natural predator of small snakes, lizards, and rodents." }
        ]
      };
    } else if (/cottonmouth|water moccasin|rattlesnake|crotalus|sistrurus|agkistrodon|copperhead|pit viper|viper|gaboon|fer-de-lance/.test(txt)) {
      safety = {
        dangerLevel: "venomous_toxic",
        dangerLabel: "Hemotoxic Pit Viper — CALL 911",
        risks: "Pit viper venom causes rapid painful swelling, tissue damage, bruising, and clotting changes! Stay 6+ feet back — snakes can strike roughly half to two-thirds of their body length.",
        howToStaySafe: [
          "Watch where you step and place hands around tall grass, logs, rocks, and water edges.",
          "Wear closed-toe boots/shoes on trails; back away slowly — most bites happen when trying to catch or kill a snake."
        ],
        firstAidEmergency: "CALL 911 IMMEDIATELY and go to the nearest ER for antivenom evaluation! Keep calm and still, remove rings/watches/tight shoes immediately BEFORE swelling traps them, mark the swelling edge with a pen + time, and keep the limb at or slightly below heart level.",
        whatNotToDo: ["NEVER cut the bite or try to suck out venom!", "NEVER apply a tourniquet or pack the bite in ice.", "NEVER try to catch or kill the snake (a safe zoomed photo from afar is plenty)."],
        soothingHomeRemedies: ["Do NOT rely on home remedies for a pit viper bite — hospital antivenom is the only effective treatment!"],
        healingFaster: ["After ER clearance, elevate the recovering limb slightly above heart level (only once cleared by your doctor!) to ease residual swelling.", "Keep puncture sites clean, finish prescribed checks/antibiotics if any, and watch for fever or delayed swelling/rash."]
      };
      uses = {
        summary: "Venomous pit vipers are vital rodent controllers and have inspired life-saving modern medicines.",
        categories: [
          { label: "Medicine / Science", detail: "Pit viper venom led directly to blood-pressure drugs (like captopril) and blood-clotting/stroke research." },
          { label: "Ecosystem", detail: "Keeps rodent and pest populations balanced across wetlands, forests, and grasslands." }
        ]
      };
    } else if (/snake|serpent|colubr|thamnophis|nerodia|pantherophis|python|boa|garter|rat snake|corn snake|water snake|king snake|racer/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Non-Venomous (Can Bite / Musk)",
        risks: "Non-venomous snakes still bite defensively (leaving pinprick rows of tiny teeth) and often release foul-smelling musk if picked up. Always double-check ID since harmless snakes mimic venomous ones.",
        howToStaySafe: ["Admire without grabbing — even harmless snakes can break skin if handled.", "Never assume a snake is harmless unless ID is 100% certain."],
        firstAidEmergency: "Wash thoroughly with warm soap and water (check closely that no tiny curved tooth snapped off in the skin), apply antibiotic ointment and a clean bandage. Check tetanus status if skin is broken.",
        whatNotToDo: ["Do not handle if unsure of the species.", "Do not yank a snake off forcefully if teeth hook skin — stay still so it releases cleanly."],
        soothingHomeRemedies: ["Cool wet compress for 10 min to calm minor pinprick soreness.", "Scrub gently with warm soapy water + a dab of baking soda or lemon juice to remove stubborn musk odor."],
        healingFaster: ["Apply a thin layer of plain petroleum jelly or antibiotic ointment under a clean bandage so tiny tooth punctures heal quickly without scabbing or infection.", "Replace the bandage daily and seek care if warmth, redness, or pus develops."]
      };
      uses = {
        summary: "Harmless snakes are some of nature's best free rodent and slug controllers.",
        categories: [
          { label: "Pest Control", detail: "Controls mice, rats, slugs, and insect pests naturally without rodenticide poisons." },
          { label: "Education & Research", detail: "Helps biologists study mimicry, camouflage, thermoregulation, and ecosystem health." }
        ]
      };
    } else if (/fire ant|solenopsis|red imported fire ant/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Fire Ant — Blistering Alkaloid Stings",
        risks: "Fire ants bite to anchor their jaws, then pivot and sting repeatedly with alkaloid (solenopsin) venom — causing intense burning pain right away, followed by itchy white sterile pustule blisters 12–24 hours later.",
        howToStaySafe: [
          "Watch closely for loose dirt mounds with NO central entrance hole (classic fire ant mounds), especially after rain.",
          "Don't stand still near disturbed mounds — ants swarm up shoes quietly before stinging all at once!"
        ],
        firstAidEmergency: "Step away fast and briskly BRUSH ants off (don't slap blindly — they grip tight). Wash immediately with cool soap and water. Call 911 immediately if trouble breathing, throat/lip swelling, hives spreading far from bites, or dizziness occurs (use an EpiPen if prescribed!).",
        whatNotToDo: ["NEVER pop, squeeze, or scratch the white pustule blisters! Popping breaks the sterile seal and causes painful bacterial skin infections and scarring.", "Don't leave wet sweaty socks/shoes rubbing directly over active blisters."],
        soothingHomeRemedies: [
          "Apply a wrapped ice pack / cold compress (15 min on, 15 min off) right away to slow swelling and dull the burn.",
          "Dab on a thick baking soda + cool water paste (10–15 min) or cool colloidal oatmeal compress to calm fierce burning/itching.",
          "Apply chilled pure aloe vera gel or calamine lotion to soothe inflamed skin.",
          "OTC 1% hydrocortisone cream (and an oral antihistamine like cetirizine/diphenhydramine if appropriate per label) dramatically reduces swelling and itch."
        ],
        healingFaster: [
          "Keep the white blisters COMPLETELY INTACT — sterile fluid protects healing skin underneath; they flatten and fade cleanly on their own in ~7–10 days.",
          "Elevate swollen feet/ankles above heart level during the first 24–48 hours to clear fluid faster.",
          "Wash gently with mild soap daily and cover spots that rub against socks/shoes with a loose non-stick bandage + thin dab of plain ointment.",
          "See a doctor if redness spreads outward after day 2, feels hot/throbbing, leaks cloudy yellow pus, or you develop a fever."
        ]
      };
      uses = {
        summary: "While invasive red imported fire ants are a major yard pest, scientists study their venom, rafting physics, and ecological impacts.",
        categories: [
          { label: "Science / Biomimicry", detail: "Engineers study how fire ants interlock into waterproof living rafts during floods, inspiring self-assembling micro-robots and buoyant materials." },
          { label: "Medicine / Research", detail: "Solenopsin venom compounds are researched for antibacterial, antifungal, and anti-inflammatory properties." }
        ]
      };
    } else if (/velvet ant|cow killer|dasymutilla|mutillid/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Velvet Ant — Extreme Pain Sting",
        risks: "Actually a wingless parasitic wasp with an ultra-tough exoskeleton and one of the longest stingers in North America — excruciating burning pain (nicknamed 'cow killer'), though rarely medically dangerous unless allergic.",
        howToStaySafe: ["Never touch bright red/orange fuzzy 'ants' scurrying on bare sand — males have wings and can't sting, females are wingless and pack the punch!"],
        firstAidEmergency: "Wash gently with soap and water and apply an ice pack immediately. Call 911 if allergic symptoms (trouble breathing, throat tightness, widespread hives) appear.",
        whatNotToDo: ["Do not try to step on one barefoot — their armor is extraordinarily hard to crush and they bend around to sting!"],
        soothingHomeRemedies: [
          "Immediate wrapped ice pack (15 min on/off) — intense pain typically peaks in the first 15–30 minutes then eases.",
          "OTC 1% hydrocortisone or topical lidocaine cream + oral pain reliever/antihistamine (per label) helps dull the deep ache."
        ],
        healingFaster: [
          "Elevate the stung area and rest it for a few hours while inflammation settles.",
          "Keep clean and avoid scratching so secondary infection doesn't prolong swelling."
        ]
      };
    } else if (/honey ?bee|apis mellifera|\bapis\b/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Honeybee — Barbed Stinger!",
        risks: "Unlike wasps, a honeybee leaves its BARBED stinger + venom sac pulsing in your skin, pumping acidic melittin venom for up to a minute if not removed immediately!",
        howToStaySafe: ["Walk calmly around flowers and clover; avoid wearing sweet perfumes or bright floral prints near hives."],
        firstAidEmergency: "SCRAPE the stinger out sideways within seconds using a fingernail or credit card edge! Wash with soap & water. Call 911 immediately for throat/lip swelling, breathing difficulty, dizziness, or widespread hives (use EpiPen if prescribed).",
        whatNotToDo: ["NEVER squeeze the venom sac with tweezers or fingers — squeezing injects MORE venom into your skin!"],
        soothingHomeRemedies: [
          "Thick baking soda + water paste (10–15 min) to soothe acidic venom discomfort.",
          "Wrapped ice/cold compress (10–15 min on/off) to calm throbbing and swelling.",
          "1% hydrocortisone cream, calamine lotion, or cool aloe vera gel + oral antihistamine for lingering itch."
        ],
        healingFaster: [
          "Remove the stinger within 30 seconds — fast removal cuts total swelling significantly!",
          "Elevate the stung hand/foot if swelling spreads and keep the spot clean and unscratched (most swelling fades within 48 hours)."
        ]
      };
      uses = {
        summary: "Honeybees are vital agricultural pollinators and produce honey, beeswax, propolis, and royal jelly.",
        categories: [
          { label: "Pollination & Food", detail: "Pollinates dozens of key food crops (almonds, apples, berries, squash) and makes antimicrobial raw honey." },
          { label: "Medicine / Science", detail: "Bee venom (melittin) and propolis are studied in wound care and inflammation research." }
        ]
      };
    } else if (/wasp|hornet|yellowjacket|polistes|vespula|dolichovespula|vespid|paper wasp|mud dauber/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Wasp / Hornet — Multiple Stings",
        risks: "Smooth stinger (NO stinger left behind!) lets wasps, hornets, and yellowjackets sting repeatedly and inject alkaline venom + alarm pheromones that call backup.",
        howToStaySafe: ["Check under eaves, deck rails, mailboxes, and ground holes before mowing/trimming.", "Move away calmly — swatting or crushing releases alarm pheromone that triggers a swarm."],
        firstAidEmergency: "Get indoors/away immediately, wash with soap and cool water right away (washes off alarm scent too!). Call 911 immediately for breathing issues, throat/face swelling, dizziness, or widespread hives (use EpiPen if prescribed).",
        whatNotToDo: ["Do NOT crush a wasp against your skin or swat near a nest.", "Do not scratch stings open."],
        soothingHomeRemedies: [
          "Dab a cotton ball with diluted white vinegar or apple cider vinegar (classic comfort for alkaline wasp/yellowjacket venom).",
          "Apply a wrapped ice pack / cold compress (10–15 min on/off) immediately to curb intense burning.",
          "1% hydrocortisone cream, calamine, or oral antihistamine (per label) to calm redness and itch."
        ],
        healingFaster: [
          "Elevate the stung limb to reduce puffiness — large local reactions can peak at 24–48 hrs before shrinking.",
          "Keep stings clean, avoid tight jewelry/rings on stung fingers, and watch for spreading hot redness after day 2."
        ]
      };
      uses = {
        summary: "Wasps and hornets are powerhouse natural pest controllers that protect gardens without pesticides.",
        categories: [
          { label: "Pest Control", detail: "A single paper wasp or yellowjacket colony removes thousands of caterpillars, grubs, and flies every summer." },
          { label: "Pollination", detail: "Adult wasps visit flowers for nectar and help pollinate native plants." }
        ]
      };
    } else if (/bumble|bombus|carpenter bee|xylocopa/.test(txt)) {
      safety = {
        dangerLevel: "harmless",
        dangerLabel: "Gentle Bee (Males Can't Sting)",
        risks: "Bumblebees and female carpenter bees are gentle and rarely sting unless squeezed or trapped; MALE carpenter bees (yellow/white face dot) cannot sting at all!",
        howToStaySafe: ["Avoid grabbing bees off flowers or blocking wood-gallery holes — step aside calmly."],
        firstAidEmergency: "Smooth stinger (usually no stinger left behind). Wash with soap and water; call 911 only for allergic signs (trouble breathing, throat swelling, hives).",
        whatNotToDo: ["Do not swat gently hovering male carpenter bees — they are completely harmless!"],
        soothingHomeRemedies: ["Cool compress + baking soda paste or aloe vera for rare minor stings.", "1% hydrocortisone cream if mildly itchy."],
        healingFaster: ["Avoid scratching and let minor redness fade naturally within 24–48 hours."]
      };
    } else if (/harvester ant|pogonomyrmex|carpenter ant|sugar ant|ghost ant|army ant|\bant\b/.test(txt)) {
      safety = {
        dangerLevel: /harvester|pogonomyrmex|bullet/.test(txt) ? "caution" : "harmless",
        dangerLabel: /harvester|pogonomyrmex|bullet/.test(txt) ? "Stinging Harvester Ant" : "Pinch / Mild Formic Acid",
        risks: /harvester|pogonomyrmex|bullet/.test(txt)
          ? "Harvester ants deliver an intensely painful venomous sting that throbs for hours (unlike tiny house ants)."
          : "Most non-fire ants (sugar, carpenter, pavement ants) cannot sting badly — they only give a quick jaw pinch or spray mild formic acid.",
        howToStaySafe: ["Shake out picnic blankets and check bare sand around anthills before sitting."],
        firstAidEmergency: "Wash with soap and cool water. For harvester ant stings, watch for allergic reactions (911 if breathing trouble or widespread hives).",
        whatNotToDo: ["Do not scratch bite spots open."],
        soothingHomeRemedies: ["Cool compress (10–15 min) + baking soda paste to calm formic-acid sting/itch.", "OTC hydrocortisone or calamine if itchy."],
        healingFaster: ["Keep skin clean and dry — minor ant pinches calm down in hours; harvester stings settle faster when iced and elevated."]
      };
    } else if (/black widow|brown widow|latrodectus/.test(txt)) {
      safety = {
        dangerLevel: "venomous_toxic",
        dangerLabel: "Widow Spider — Neurotoxic Venom",
        risks: "Neurotoxic venom (alpha-latrotoxin) can cause severe muscle cramps, tight abdomen/back pain, heavy sweating, nausea, and elevated blood pressure — especially serious for young kids, older adults, and pets.",
        howToStaySafe: ["Wear thick leather gloves when moving firewood, patio chairs, pool boxes, or reaching under dark eaves."],
        firstAidEmergency: "Wash gently with soap and water, apply an ice pack, and call Poison Control (1-800-222-1222) right away! Go to the ER for severe muscle spasms, stomach/chest pain, sweating, nausea, or high blood pressure.",
        whatNotToDo: ["NEVER apply heat, cut the bite, or try to suck out venom.", "Do not drive yourself to the ER if dizzy or cramping."],
        soothingHomeRemedies: ["Wrapped cold pack (10 min on/off) slows discomfort while seeking medical guidance."],
        healingFaster: ["Doctors can provide targeted muscle relaxers, pain control, or antivenom when severe so recovery is much faster and safer.", "Keep the tiny twin-fang puncture clean and monitor for 24–48 hours."]
      };
    } else if (/brown recluse|recluse|loxosceles/.test(txt)) {
      safety = {
        dangerLevel: "venomous_toxic",
        dangerLabel: "Recluse Spider — Tissue-Injury Risk",
        risks: "Cytotoxic venom can occasionally cause a slow-healing necrotic skin ulcer ('bull's-eye' pale center turning dark/blistered) along with chills or aches.",
        howToStaySafe: ["Shake out shoes, jackets, towels, and bedding kept in garages/attics; wear gloves when unpacking old cardboard boxes."],
        firstAidEmergency: "Wash cleanly with soap and water, apply a COOL compress, elevate the limb, draw a pen ring around any redness with the time to track growth, and contact Poison Control (1-800-222-1222) or a doctor for evaluation.",
        whatNotToDo: ["NEVER apply heat/hot compresses to a suspected recluse bite — heat speeds up venom tissue damage!", "NEVER pop blisters, cut, or use folk salves/suction."],
        soothingHomeRemedies: ["COOL wrapped ice pack (15 min on/off) to slow local enzyme activity and calm burning.", "Plain cool wet cloth and gentle elevation."],
        healingFaster: ["Take a daily phone photo next to a coin/ruler to show your doctor exact progress.", "Keep the wound gently washed, dry, and covered with a clean non-stick dressing; early medical care dramatically reduces ulcer scarring!"]
      };
    } else if (/spider|arachnid|orb.?weaver|jumping spider|wolf spider|argiope|nephila|lynx spider/.test(txt)) {
      safety = {
        dangerLevel: "harmless",
        dangerLabel: "Generally Harmless Spider",
        risks: "Almost all orb-weavers, jumping, crab, and wolf spiders are harmless pest-eaters; a rare defensive bite feels similar to a mild mosquito or bee sting.",
        howToStaySafe: ["Walk gently around webs and brush off spiders gently rather than smashing them against your skin."],
        firstAidEmergency: "Wash cleanly with soap and water. Seek medical care only if spreading redness, fever, or severe pain develops.",
        whatNotToDo: ["Don't assume every bump is a spider bite (many skin infections like MRSA mimic spider bites!)."],
        soothingHomeRemedies: ["Cool compress (10 min) + baking soda paste, aloe vera, or calamine/hydrocortisone for mild itch."],
        healingFaster: ["Keep clean, cover if rubbing clothes, and resist scratching so minor bumps vanish in 1–3 days."]
      };
    } else if (/scorpion|centruroides|vaejovis|pandinus/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Scorpion — Neurotoxic Sting Risk",
        risks: "Most US scorpions sting like a sharp bee sting, though bark scorpions (Southwest) cause numbness, tingling, muscle twitching, and drooling — high risk for small children.",
        howToStaySafe: ["Shake out shoes/towels in dry garages or camping tents; use a UV blacklight at night to spot glowing scorpions!"],
        firstAidEmergency: "Wash with soap and cool water, apply a cool compress, and call Poison Control (1-800-222-1222). Call 911/ER immediately for ANY child stung, or adults with tingling/numbness spreading away from the sting, slurred speech, twitching, or breathing trouble.",
        whatNotToDo: ["Do not cut, suck, or apply a tourniquet.", "Do not give sedating medicines without medical advice."],
        soothingHomeRemedies: ["Wrapped cold compress (10–15 min on/off) sharply dulls the hot electric sting.", "OTC pain reliever per label if cleared by Poison Control/doctor."],
        healingFaster: ["Keep the stung limb calmly elevated and avoid hot showers for 24 hrs (heat can worsen tingling/throbbing)."]
      };
    } else if (/centipede|scolopendra|scutigera/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Centipede — Venomous Pinch",
        risks: "Centipedes don't bite with fangs — their front legs (forcipules) inject sharp painful venom causing localized swelling and throbbing (rarely dangerous to healthy adults).",
        howToStaySafe: ["Wear gloves when lifting damp logs, pavers, or garden mulch."],
        firstAidEmergency: "Wash well with soap and water to prevent bacteria from soil. Seek medical care for severe swelling, spreading redness, or allergic symptoms.",
        whatNotToDo: ["Do not grab large colorful centipedes bare-handed."],
        soothingHomeRemedies: [
          "Soak in comfortably warm water (NOT scalding) for 15–20 min — heat helps neutralize some heat-sensitive centipede venom proteins!",
          "Alternate with a cool wrapped pack afterward to ease swelling and throbbing.",
          "1% hydrocortisone cream or oral antihistamine for lingering itch."
        ],
        healingFaster: ["Elevate the affected finger/foot and keep the puncture clean with mild soap + antibiotic ointment to avoid soil-bacteria infection."]
      };
    } else if (/millipede|diplopod|narceus/.test(txt)) {
      safety = {
        dangerLevel: "harmless",
        dangerLabel: "Does Not Bite — Irritating Fluid",
        risks: "Millipedes NEVER bite or sting — when stressed they ooze a pungent benzoquinone liquid that can irritate skin/eyes and temporarily stain fingers brown-purple!",
        howToStaySafe: ["Wash hands after picking up millipedes and don't rub your eyes."],
        firstAidEmergency: "Wash immediately with plenty of soap and cool running water. If fluid hits eyes, flush continuously with lukewarm water for 15 minutes and call Poison Control (1-800-222-1222) or an eye doctor.",
        whatNotToDo: ["Don't scrub stained skin with harsh bleach/solvents — harmless brown stains fade naturally as skin renews over several days!"],
        soothingHomeRemedies: ["Cool wet compress + plain unscented moisturizer or mild hydrocortisone cream if skin tingles."],
        healingFaster: ["Rinse promptly before fluid dries — quick washing prevents almost all redness or blistering."]
      };
    } else if (/caterpillar|io moth|saddleback|puss|asp|megalopyge|lophocampa|slug moth/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Stinging Spines — Never Touch!",
        risks: "Fuzzy/spiny caterpillars (puss/asp, saddleback, Io moth) hide hollow venom-filled spines that break off invisibly in skin, causing instant burning pain & fiery welts.",
        howToStaySafe: ["Admire caterpillars with your eyes only unless 100% certain they are smooth & harmless.", "Wear long sleeves/gloves when brushing through dense shrubs."],
        firstAidEmergency: "Press STICKY TAPE (Scotch/masking/duct tape) lightly over the skin and peel off 5–10 times with fresh strips to lift out invisible spines! Then wash with cool soap & water. Seek medical care for severe swelling, chest pain, nausea, or eye exposure.",
        whatNotToDo: ["NEVER rub, scratch, or slap the sting first — rubbing breaks and drives venom spines deeper into skin!"],
        soothingHomeRemedies: [
          "Baking soda + water paste (10–15 min) or calamine/hydrocortisone cream AFTER tape-removal.",
          "Wrapped ice pack / cool damp compress or chilled aloe vera gel to calm the burning throb."
        ],
        healingFaster: ["Getting spines out immediately with tape is the #1 way to heal days faster!", "Change any irritated shirt/sleeve and launder separately so loose hairs don't re-sting you."]
      };
    } else if (/chigger|trombicul/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Chiggers — Intense Itchy Welts",
        risks: "Tiny larval mites release digestive enzymes that dissolve tiny skin pockets, leaving fiercely itchy red welts for 1–2 weeks — usually around waistbands, ankles, and behind knees.",
        howToStaySafe: ["Use repellent on ankles/waist, tuck pants into socks in tall grass, and avoid sitting directly on grassy banks."],
        firstAidEmergency: "Take a HOT SOAPY SHOWER with gentle washcloth scrubbing as soon as you get home — wipes off crawling mites BEFORE they can bite! Wash trail clothes in hot water.",
        whatNotToDo: ["MYTH: NEVER paint clear nail polish, bleach, or oil on bites! Chiggers do NOT burrow under your skin — they already dropped off once the itch begins!"],
        soothingHomeRemedies: [
          "1% hydrocortisone cream, calamine lotion, or colloidal oatmeal bath for relentless itching.",
          "Cool compress / ice pack wrapped in cloth (numbs the itch nerves fast!).",
          "Oral antihistamine at night so you don't scratch bites raw in your sleep."
        ],
        healingFaster: ["Keep fingernails trimmed short and cover itchy clusters loosely so they don't break open into slow-healing infected sores — intact bites heal cleanly in ~7–14 days."]
      };
    } else if (/tick|ixod|amblyomma|dermacentor|rhipicephalus|lone star/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Tick — Disease Transmission Risk",
        risks: "Ticks can transmit Lyme disease, Rocky Mountain Spotted Fever, ehrlichiosis, and (from Lone Star ticks!) alpha-gal red-meat allergy.",
        howToStaySafe: ["Use EPA-registered repellent (or permethrin on boots/pants) and do a full-body mirror check behind knees, ears, hairline, and waist after every hike."],
        firstAidEmergency: "Grasp the tick RIGHT AGAINST the skin with fine-tipped tweezers and pull straight up with steady even pressure — wash the spot with rubbing alcohol or soap & water! Save the tick in a bag (or take a crisp photo) and mark the date. See a doctor for any bull's-eye rash, fever, or flu-like aches within 30 days.",
        whatNotToDo: ["NEVER burn ticks with a match, smother in petroleum jelly/nail polish, or twist/squeeze the swollen belly (forces germs straight into you!)."],
        soothingHomeRemedies: ["Cool compress + dab of hydrocortisone or calamine for normal small itchy bump after clean removal."],
        healingFaster: ["Clean removal within 24 hours dramatically lowers Lyme transmission risk!", "Keep the bite site clean with soap and water and monitor it weekly for a month."]
      };
    } else if (/mosquito|culicid|no-see-um|sand fly|biting midge|deer fly|horse fly|flea/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Biting Insect — Itch & Vector Risk",
        risks: "Leaves itchy histamine welts; mosquitoes can carry West Nile/dengue/heartworm (pets), and deer/horse flies deliver a sharp cutting bite.",
        howToStaySafe: ["Wear EPA-registered repellent at dawn/dusk and dump standing water weekly to stop breeding."],
        firstAidEmergency: "Wash with soap and water. Seek medical care for fever, severe headache, body aches, or spreading red hot infection around a scratched bite.",
        whatNotToDo: ["Do NOT scratch welts open (causes scarring & bacterial infection).", "Avoid scalding-hot spoons directly on skin (can burn!)."],
        soothingHomeRemedies: [
          "Wrapped ice cube / cool compress (10 min) instantly turns down the itch signal.",
          "Baking soda + water paste, diluted witch hazel, aloe vera gel, or calamine/1% hydrocortisone cream."
        ],
        healingFaster: ["Use a tiny adhesive hydrocolloid/itch patch on worst bites to block scratching — untouched bites shrink and vanish 2–3x faster!"]
      };
    } else if (/jellyfish|man o'? war|physalia|chrysaora|aurelia|sea nettle/.test(txt)) {
      safety = {
        dangerLevel: "venomous_toxic",
        dangerLabel: "Jellyfish Sting — Special Rinse!",
        risks: "Microscopic stinging cells (nematocysts) fire venom on contact — even detached washed-up tentacles on wet sand can still sting hours later!",
        howToStaySafe: ["Watch beach warning flags (purple flag = stinging marine life) and never touch translucent blue/clear blobs on shore."],
        firstAidEmergency: "Get out of the water. Rinse with SEAWATER (never fresh tap water!), carefully lift visible tentacles off using tweezers or a stiff card edge (wear gloves), then soak in HOT water (as hot as tolerable without scalding, ~110–113°F) for 20–45 min. Call 911 for chest pain, trouble breathing, dizziness, or face/throat swelling!",
        whatNotToDo: ["MYTH: NEVER pee on a jellyfish sting — urine fires MORE stinging cells!", "NEVER rinse with fresh tap water or rub with sand/towel!"],
        soothingHomeRemedies: [
          "Household white vinegar (acetic acid) helps neutralize un-fired stinging cells on many true jellyfish species.",
          "After hot-water pain relief, switch to cool damp cloths + 1% hydrocortisone/calamine lotion for lingering itchy welts."
        ],
        healingFaster: ["Gentle washing + daily plain moisturizer/aloe helps red whip-marks fade smoothly over 1–2 weeks; keep sun/sunscreen protection over healing marks to prevent dark scarring."]
      };
    } else if (/stingray|catfish|lionfish|scorpionfish|sea urchin|urchin/.test(txt)) {
      safety = {
        dangerLevel: "venomous_toxic",
        dangerLabel: "Barbed Spine — Hot-Water Soak!",
        risks: "Venomous barbed spines inject painful heat-sensitive venom AND can snap off deep in skin, introducing nasty marine/freshwater bacteria (*Vibrio*, *Aeromonas*).",
        howToStaySafe: ["Always do the 'stingray shuffle' sliding feet softly along sandy shallows so rays swim away calmly; handle catfish with grippers/thick towels."],
        firstAidEmergency: "IMMEDIATELY soak the wound in HOT water (as hot as safely tolerable without burning, ~110–113°F) for 30–90 minutes — hot water breaks down venom proteins fast! Control heavy bleeding with pressure and SEE A DOCTOR/URGENT CARE to check for retained spine fragments, tetanus shot, and antibiotics. Call 911 for chest/belly wounds or breathing trouble.",
        whatNotToDo: ["Do NOT ice a stingray/catfish/lionfish sting initially — cold locks pain in instead of deactivating heat-labile venom!", "Do NOT yank out a deeply embedded barbed spine near joints or torso yourself."],
        soothingHomeRemedies: ["Re-warm the soaking water safely as it cools — continuous hot water immersion is the single best immediate pain reliever!"],
        healingFaster: ["Professional rinsing/X-ray to remove tiny broken spine barbs + proper antibiotics dramatically prevents weeks of painful marine infection!", "Keep the healing foot clean, dry between dressings, and watch closely for spreading red streaks or fever."]
      };
    } else if (/crab|lobster|crayfish|crawfish/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Pincher Wound — Marine Bacteria",
        risks: "Strong claws can pinch hard or break skin; saltwater punctures carry a higher risk of *Vibrio* infection.",
        howToStaySafe: ["Keep fingers behind the back edge of the shell if relocating, and wear water shoes near rocky jetties."],
        firstAidEmergency: "Wash thoroughly with clean soap and running water for 5+ min, stop bleeding with firm clean pressure, and apply antibiotic ointment + sterile bandage.",
        whatNotToDo: ["Don't soak an open cut in murky bay/warm ocean water!"],
        soothingHomeRemedies: ["Wrapped cold compress (10 min) eases throbbing pinches immediately."],
        healingFaster: ["Change bandages daily and see a doctor RIGHT AWAY if rapid swelling, dark blisters, heat, or fever appears after a saltwater cut."]
      };
    } else if (/snapping turtle|chelydra|macrochelys/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Powerful Jaw — Long Neck Reach!",
        risks: "Snapping turtles can strike at lightning speed and reach surprisingly far back along their shell — inflicting serious deep bites (plus *Salmonella* & aquatic bacteria risk).",
        howToStaySafe: ["Help road-crossing snappers gently with a flat shovel, car mat, or stick — keep hands totally clear of head AND front shell edges!"],
        firstAidEmergency: "Apply firm pressure with a clean cloth to stop bleeding, wash thoroughly with soap & running water, and get prompt medical care (stitches/tetanus/antibiotics) for any deep bite or crushed finger.",
        whatNotToDo: ["NEVER lift a snapping turtle by its tail (can severely injure its spine!) or grab the sides near the head."],
        soothingHomeRemedies: ["Cool clean compress for minor superficial bruising after washing."],
        healingFaster: ["Professional irrigation and targeted antibiotics are key for deep aquatic reptile bites to heal cleanly without infection."]
      };
    } else if (/poison ivy|poison oak|poison sumac|toxicodendron/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Urushiol Oil — Blistering Rash",
        risks: "Invisible sticky **urushiol oil** on leaves, stems, AND winter vines triggers intensely itchy blistering allergic rashes lasting 1–3 weeks — oil clings to shoes, dogs, and tools!",
        howToStaySafe: ["Learn 'leaves of three, let it be' (remember fuzzy aerial 'hairy rope' vines in winter too!); wear long pants/gloves."],
        firstAidEmergency: "Wash exposed skin with COOL running water and degreasing dish soap (like Dawn) + gentle friction within 10–30 minutes to lift oil before it bonds! Wash clothes/tools/pet fur right away. Call 911/ER if rash spreads to eyes/face/throat or if smoke was inhaled!",
        whatNotToDo: ["NEVER burn poison ivy vines — inhaled urushiol smoke causes life-threatening lung swelling!", "Do NOT use hot water during initial wash (opens pores and spreads oil)."],
        soothingHomeRemedies: [
          "Cool colloidal oatmeal bath or baking soda paste to calm fiery itch.",
          "Calamine lotion, cool wet compresses, and OTC 1% hydrocortisone cream (early strong itch may need doctor-prescribed steroid cream)."
        ],
        healingFaster: ["Wash ALL contaminated gear/gloves/shoelaces so you don't accidentally re-expose yourself and extend the rash for weeks!", "Blister fluid does NOT spread poison ivy — leave blisters intact so they dry cleanly without infection."]
      };
    } else if (/stinging nettle|urtica|bull nettle|cnidoscolus/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Stinging Hairs — Formic Burn",
        risks: "Hollow silica plant hairs inject formic acid & histamine on light contact, causing instant prickly burning and tiny white hives.",
        howToStaySafe: ["Wear long pants/gloves around shaded stream edges and sandy fields (bull nettle/tread-softly)."],
        firstAidEmergency: "Wait 5–10 minutes before rubbing! Gently press sticky tape across the skin to pull out tiny hairs, then rinse with cool soap and water.",
        whatNotToDo: ["Do NOT touch or wipe right away with bare sweaty hands (pushes hairs in deeper)."],
        soothingHomeRemedies: ["Cool wet compress + baking soda paste, aloe vera gel, or calamine/hydrocortisone cream to quiet the prickly burn."],
        healingFaster: ["Leaving hairs unrubbed + tape removal lets stinging fade rapidly in 1–4 hours instead of lingering for days!"]
      };
    } else if (/sandspur|cactus|prickly pear|opuntia|bramble|blackberry|brier|hawthorn/.test(txt)) {
      safety = {
        dangerLevel: "harmless",
        dangerLabel: "Thorns / Microscopic Spines",
        risks: "Sandspurs and cacti (especially prickly pear glochids!) leave barbed spines or hair-thin tufts that irritate skin if left inside.",
        howToStaySafe: ["Wear closed shoes on dunes/grass fields and gloves around brambles/cacti."],
        firstAidEmergency: "Remove large thorns/burrs straight out with tweezers; lift ultra-fine cactus glochids using sticky tape or a peel-off layer of white school glue allowed to dry! Wash with soap & water.",
        whatNotToDo: ["Don't squeeze deep splinters sideways (snaps barbs off under skin)."],
        soothingHomeRemedies: ["Warm soapy soak (10 min) softens stubborn skin to release tiny splinters; aloe vera calms stinging."],
        healingFaster: ["Pulling every tiny hair/spine out + applying thin ointment and a clean bandage prevents red tender bumps and speeds healing!"]
      };
    } else if (/mushroom|fungi|agaric|amanita|leucocoprinus|bolet|russula|polypore|bracket/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Do Not Eat Without Expert ID",
        risks: "Many wild mushrooms contain deadly liver/kidney toxins and closely mimic edible species (like Flowerpot Parasol or Amanitas). Most are safe to touch/photograph, just dangerous to swallow!",
        howToStaySafe: ["Wash hands after touching wild fungi, and keep pets/kids from chewing yard mushrooms."],
        firstAidEmergency: "If ANY unknown wild mushroom is swallowed by a person or pet, call Poison Control (1-800-222-1222) or a vet IMMEDIATELY — save a sample/photo for expert ID!",
        whatNotToDo: ["NEVER rely on folk tests (silver spoons, peeling caps, animals eating them) to judge edibility!"],
        soothingHomeRemedies: ["There are NO safe home remedies for mushroom poisoning — always get immediate medical care."],
        healingFaster: ["Early ER care (before organ damage starts — symptoms can lag 6–24 hrs!) is the single biggest factor in survival and recovery."]
      };
      uses = {
        summary: "Fungi recycle forests, form symbiotic networks with trees, and have given humanity vital foods and medicines.",
        categories: [
          { label: "Medicine / Science", detail: "Fungi gave us penicillin, statins, immunosuppressants, and ongoing biodegradable packaging research." },
          { label: "Food Warning", detail: "Only eat cultivated mushrooms or specimens verified 100% by a trained mycologist (never from an app alone)." }
        ]
      };
    } else if (/alligator|crocodil|shark|bear|ursus|boar|wild hog|sus scrofa|bobcat|cougar|mountain lion|coyote|bison/.test(txt)) {
      safety = {
        dangerLevel: "dangerous",
        dangerLabel: "Large Wildlife — Keep Safe Distance",
        risks: "Large wild predators and defensive mammals can inflict severe wounds if approached, surprised, fed, or near young.",
        howToStaySafe: ["Keep at least 100+ yards from bears/bison and 30+ feet from alligators; NEVER feed wildlife.", "Back away slowly facing the animal (don't run from predators), secure food/trash, and keep pets leashed."],
        firstAidEmergency: "For any serious bite, claw wound, or crush injury, apply firm direct pressure to stop bleeding and call 911 immediately.",
        whatNotToDo: ["NEVER turn and run from bears/big cats or get between a mother and her young.", "NEVER feed alligators or mammals — it makes them lose fear of humans."],
        soothingHomeRemedies: ["Always get ER medical evaluation (stitches, antibiotics, tetanus, rabies check) for any large wildlife injury."],
        healingFaster: ["Immediate professional wound irrigation, antibiotics, and follow-up checks prevent deep infection and minimize scarring."]
      };
    } else if (/raccoon|opossum|skunk|bat|fox|squirrel|mouse|rat|chipmunk|rabbit|mammal|canis|procyon|didelphis|vulpes/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Wild Mammal — Rabies / Bite Caution",
        risks: "Wild mammals can bite defensively and carry rabies (especially bats, raccoons, skunks, foxes), roundworm (raccoon latrines), or fleas/ticks.",
        howToStaySafe: ["Never touch bats, orphaned-looking young, or animals acting unusually tame/wobbly — call local wildlife rehab.", "Wash hands after being near droppings (avoid breathing dust from raccoon latrines)."],
        firstAidEmergency: "Wash ANY wild mammal bite or scratch vigorously with soap and running water for 15 FULL minutes and contact a doctor/health department promptly for rabies risk assessment (especially after ANY bat contact!).",
        whatNotToDo: ["Do not keep injured wild mammals indoors or attempt home care without a licensed rehabber."],
        soothingHomeRemedies: ["For minor clean scratches only after thorough washing and medical clearance: cool compress and gentle clean dressing."],
        healingFaster: ["Vigorous 15-minute soap-and-water flushing cuts bacterial and viral load massively right away!"]
      };
    } else if (/frog|toad|hyla|anaxyrus|bufo|rhinella|cane toad|salamander|newt|amphib/.test(txt)) {
      safety = {
        dangerLevel: "caution",
        dangerLabel: "Skin Secretions — Pet & Eye Risk",
        risks: "Toads (especially Cane Toads!) and many newts/amphibians secrete mild-to-deadly skin toxins harmful to eyes, mouths, and dogs/cats; they also absorb chemicals from our hands.",
        howToStaySafe: ["Use clean wet hands if moving one off a road, keep pets away from toads at night, and wash hands immediately afterward."],
        firstAidEmergency: "If toxin enters human eyes/mouth, flush with running water for 15 minutes. If a dog/cat mouths a Cane Toad (frothing, bright red gums, shaking head), wipe/flush mouth SIDEWAYS with a gentle hose away from the throat and rush to an emergency vet!",
        whatNotToDo: ["Do not handle amphibians with sunscreen, lotion, or bug spray on your hands."],
        soothingHomeRemedies: ["Cool clean water rinse is best for skin irritation; wash with mild soap."],
        healingFaster: ["Immediate sideways mouth rinsing for pets (never down the throat!) removes toxin before rapid absorption through the gums."]
      };
    } else if (/turtle|tortoise|lizard|skink|anole|gecko|iguana|gopherus|terrapene/.test(txt)) {
      safety = {
        dangerLevel: "harmless",
        dangerLabel: "Generally Harmless (Wash Hands)",
        risks: "Harmless to observe; reptiles naturally carry Salmonella on skin/shells, and turtles/large lizards can pinch if handled.",
        howToStaySafe: ["Wash hands with soap and water after touching reptiles or helping a turtle across a road (hold shell gently from the sides, face direction it was heading)."],
        firstAidEmergency: "Clean any minor pinch/bite with soap and water; seek care if signs of infection appear.",
        whatNotToDo: ["Do not hold turtles close to your face or handle near food prep areas."],
        soothingHomeRemedies: ["Cool compress for minor pinches or scratches."],
        healingFaster: ["Keep skin clean with mild soap + thin ointment so tiny scrapes close in 1–3 days."]
      };
    } else if (/bird|aves|hawk|eagle|owl|osprey|cardinal|jay|duck|heron|egret|gull|crow|raven/.test(txt)) {
      const sharpBird = /hawk|eagle|owl|osprey|falcon|heron|egret|pelican/.test(txt);
      safety = {
        dangerLevel: sharpBird ? "caution" : "harmless",
        dangerLabel: sharpBird ? "Sharp Talons / Spear Beak" : "Harmless (Admire From Afar)",
        risks: sharpBird ? "Raptors and wading birds have powerful talons or spear-like beaks when cornered or injured (herons aim toward faces/eyes!)." : "Songbirds are harmless; droppings/nests can carry mites or bacteria.",
        howToStaySafe: ["Observe birds with binoculars/zoom and keep a respectful distance from nests and fledglings.", "Note: most native US birds, feathers, nests & eggs are federally protected (MBTA)."],
        firstAidEmergency: "Wash any beak/talon scratch thoroughly with soap and water; seek medical care for deep puncture wounds or eye injuries.",
        whatNotToDo: ["Do not grab an injured hawk/heron bare-handed or collect wild nests/feathers."],
        soothingHomeRemedies: ["Cool compress for minor superficial scratches after thorough washing."],
        healingFaster: ["Deep raptor talon punctures close fast over bacteria — get them properly cleaned and checked early!"]
      };
      uses = {
        summary: "Birds disperse seeds, pollinate flowers, control insects/rodents, and inspired human aviation.",
        categories: [
          { label: "Ecosystem & Pest Control", detail: "Raptors limit rodents; songbirds eat millions of mosquitoes, beetles, and caterpillars each year." },
          { label: "Science & Biomimicry", detail: "Bird wings, owl silent feathers, and kingfisher beaks inspired airplanes, wind turbines, and quiet bullet trains." }
        ]
      };
    } else if (/plant|tree|oak|pine|fern|flower|grass|vine|moss|palm|shrub/.test(txt)) {
      safety = {
        dangerLevel: "harmless",
        dangerLabel: "Check Before Touching/Eating",
        risks: "Many plants are harmless to photograph, though some have thorns, irritating sap, or toxic berries/leaves if swallowed.",
        howToStaySafe: ["Avoid eating wild plants/berries without 100% expert identification and watch for thorns or milky saps."],
        firstAidEmergency: "If a toxic plant is swallowed, call Poison Control (1-800-222-1222). Rinse irritating sap off skin promptly with cool soap and water.",
        whatNotToDo: ["Do not taste unknown wild berries, bulbs, or leaves."],
        soothingHomeRemedies: ["Cool compress, aloe vera, or calamine lotion for minor sap/leaf skin irritation."],
        healingFaster: ["Washing milky/sticky sap off promptly keeps redness short-lived and prevents sun-sensitive rash burns."]
      };
      uses = {
        summary: "Plants produce oxygen, anchor soil, cool neighborhoods, provide wildlife habitat, and underpin human food, fiber, and medicine.",
        categories: [
          { label: "Food / Medicine Caution", detail: "Many medicines (like aspirin from willow) originated from plants, but always verify ID with an expert before any edible/medicinal use." },
          { label: "Ecosystem & Craft", detail: "Supports pollinators/caterpillars, prevents erosion, filters rainwater, and historically supplied timber, fiber, and natural dyes." }
        ]
      };
    }

    return { safety, uses };
  }

  function classifyTheoryStatus(raw) {
    const s = String(raw || "").toLowerCase();
    if (/debunk|no longer|disprov|outdated|myth|false|overturn|rejected/.test(s)) {
      return { cls: "theory-debunked", cardCls: "is-debunked", label: "No Longer Believed" };
    }
    if (/less accepted|fringe|minor|weak|speculative|unlikely|rarely accepted/.test(s)) {
      return { cls: "theory-fringe", cardCls: "is-fringe", label: "Less Accepted Theory" };
    }
    if (/debate|contested|uncertain|controvers|mystery|unsolved|working hypothesis|open/.test(s)) {
      return { cls: "theory-debate", cardCls: "", label: "Active Debate / Theory" };
    }
    if (/proven|verified|confirmed|established fact|historical fact/.test(s)) {
      return { cls: "theory-proven", cardCls: "", label: "Proven Fact" };
    }
    return { cls: "theory-widely", cardCls: "is-widely", label: "Widely Accepted Theory" };
  }

  function buildOfflineHistoryAndTheories(sp) {
    const txt = [sp?.commonName, sp?.scientificName, sp?.taxClass, sp?.order, sp?.group, sp?.family, sp?.genus]
      .filter(Boolean).join(" ").toLowerCase();

    if (/bison|buffalo/.test(txt)) {
      return {
        summary: "One of the most dramatic wildlife stories on Earth: Ice Age giant relatives crossed from Asia into North America, herds exploded to tens of millions shaping the entire Great Plains, nearly vanished in the late 1800s, and are now rebounding thanks to Indigenous nations and conservationists.",
        milestones: [
          { era: "~195,000–130,000 yrs ago", event: "Giant Steppe Bison (Bison priscus) crossed the Beringia land bridge from Siberia into North America.", certainty: "Widely Accepted Theory" },
          { era: "~15,000–10,000 yrs ago", event: "End of the Ice Age: giant long-horned bison vanished while the smaller, faster modern American Bison (Bison bison) took over the Great Plains.", certainty: "Widely Accepted Theory" },
          { era: "1400s–1700s", event: "Peak herd estimates reach 30–60 million bison — sustaining dozens of Indigenous Plains nations spiritually, culturally, and physically for millennia.", certainty: "Widely Accepted Theory" },
          { era: "1870s–1889", event: "Industrial hunting, railroads, and deliberate US military/government disruption policies slashed herds from tens of millions down to fewer than 1,000 (just ~300–541 left wild!).", certainty: "Proven Fact" },
          { era: "1902–Present", event: "Yellowstone protection, Bronx Zoo breeding herds, private ranchers, and Tribal Nations rebuilt bison to ~350,000+ (mostly conservation/ranch herds) and crowned it the US National Mammal in 2016.", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "Why did Ice Age giant bison go extinct? (Overkill vs. Climate)", status: "Active Debate", summary: "Some scientists argue rapid climate warming & vanishing mammoth-steppe grass starved giant bison; others argue early human hunting sped it up; many think BOTH hit together." },
          { title: "The 'Post-Disease Bison Boom' Theory", status: "Widely Accepted Theory", summary: "Historians note European-era epidemics tragically devastated Indigenous populations before explorers reached deep Plains — possibly releasing bison from long-term human hunting pressure and fueling the huge 30–60 million herds seen in the 1700s." },
          { title: "Do 'Pure' Wild Bison Really Exist Without Cattle DNA?", status: "Active Debate", summary: "During the 1880s rescue, several ranchers crossed bison with domestic cattle. Newer whole-genome studies find tiny traces of cattle DNA even in many famously 'pure' herds — researchers still debate how much changes ecology or conservation policy." },
          { title: "Early Hypothesis: Bison Always Lived Only West of the Mississippi", status: "No Longer Believed (Debunked)", summary: "Older 19th-century books claimed bison never lived in eastern forests. Historical journals and bone beds prove bison once ranged all the way into Georgia, Florida panhandle edges, Pennsylvania, and New York before colonial hunting!" },
          { title: "Outdated Myth: 'True American Buffalo'", status: "No Longer Believed (Debunked)", summary: "Early settlers called them 'buffalo,' but genetic taxonomy proves American and European Bison are distinct from true Old World Water Buffalo and African Cape Buffalo." },
          { title: "Fringe Idea: Bison Herds Caused Ancient Dust-Bowl Deserts", status: "Less Accepted Hypothesis", summary: "A minority theory argued massive herds overgrazed soils into arid plains. Most grassland ecologists disagree — bison grazing, dung, hooves, and wallows actually build deep fertile prairie soils and frog ponds!" }
        ]
      };
    }
    if (/alligator|crocodil/.test(txt)) {
      return {
        summary: "Crocodilians have watched continents drift and survived the asteroid that wiped out non-avian dinosaurs 66 million years ago. The American Alligator nearly went extinct by the 1960s before staging one of conservation's biggest comebacks.",
        milestones: [
          { era: "~245 million yrs ago", event: "Early croc-line archosaurs are thought to have emerged before the first true dinosaurs.", certainty: "Widely Accepted Theory" },
          { era: "66 million yrs ago", event: "Survived the K-Pg mass-extinction event that ended non-avian dinosaurs like T. rex and Triceratops.", certainty: "Widely Accepted Theory" },
          { era: "1950s–1967", event: "Unregulated leather hunting pushed American Alligators dangerously low; listed as Endangered in 1967.", certainty: "Proven Fact" },
          { era: "1987", event: "Full federal recovery! Strict protection restored millions across the Southeast US — Florida alone now hosts ~1.3 million.", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "Why Crocodilians Survived the Asteroid (Cold-Blooded + River Food Webs)", status: "Widely Accepted Theory", summary: "Slow metabolism (fasting for months!), freshwater detritus food chains unaffected by sudden plant collapse, and burrowing/aquatic shelter likely helped them outlast nuclear-winter cold." },
          { title: "Outdated Belief: 'Alligators Never Age and Grow Forever'", status: "No Longer Believed (Debunked)", summary: "Older textbooks claimed crocodilians had negligible senescence and grew nonstop until death. Bone-ring studies show growth slows sharply after maturity and they DO age and die naturally (typically 35–50 yrs wild)." },
          { title: "Myth: 'Alligators Live & Breed in NYC Sewers'", status: "No Longer Believed (Debunked)", summary: "A 1930s newspaper story and flushed-pet rumors turned into an urban legend — cold winter sewer temperatures and lack of light/food make sustained sewer colonies biologically impossible." },
          { title: "Older View: Alligators Are 'Closer to Dinosaurs Than Birds'", status: "Widely Accepted Theory", summary: "Under modern evolutionary theory and DNA/fossil comparisons, birds are placed within theropod dinosaurs, while crocodilians are treated as their closest living sister group — splitting earlier in the Triassic." }
        ]
      };
    }
    if (/snake|cobra|naja|viper|rattlesnake|python|boa|colubr/.test(txt)) {
      return {
        summary: "Snakes lost their legs over 100 million years ago and radiated into nearly every habitat on Earth, sparking more folklore, fear, and fierce evolutionary debates than almost any other vertebrate.",
        milestones: [
          { era: "~128–100 million yrs ago", event: "Early fossil snakes (like Pachyrhachis & Najash) show tiny hind limbs, widely interpreted as a transitional stage from legged ancestors.", certainty: "Widely Accepted Theory" },
          { era: "~60 million yrs ago", event: "Giant warm-climate fossil snakes like Titanoboa are estimated from vertebrae to have reached ~42 feet long in South American swamps.", certainty: "Widely Accepted Theory" },
          { era: "~2000s–Present", event: "Modern DNA sequencing reshaped snake family trees and revealed ancient venom evolution.", certainty: "Widely Accepted Theory" }
        ],
        theories: [
          { title: "Why Snakes Lost Their Legs: Burrowing vs. Swimming Ancestors", status: "Active Debate", summary: "One camp argues early snakes evolved underground as burrowers (tiny fused eyelids/lost ear openings); the rival camp points to marine Cretaceous fossils arguing they lost legs to swim like eels!" },
          { title: "The 'Toxicofera' Single-Origin Venom Theory", status: "Active Debate", summary: "Many herpetologists argue venom glands evolved ONCE in an ancestor of snakes, monitor lizards, and iguanas (~170M yrs ago). Critics argue many 'venoms' are actually harmless saliva enzymes evolved separately." },
          { title: "Old Myth: 'Hoop Snakes Bite Their Tail and Roll Downhill'", status: "No Longer Believed (Debunked)", summary: "A classic pioneer campfire tale (especially around mud/rainbow snakes) — physically impossible for any snake spine to wheel along at speed." },
          { title: "Myth: 'Snake Charmers Hypnotize Cobras With Flute Music'", status: "No Longer Believed (Debunked)", summary: "Cobras lack external ears and cannot hear high flute melodies well — they rise defensively and track the hypnotic SWAYING movement of the flute and seated charmer!" },
          { title: "Myth: 'Cottonmouths Chase People Down Aggressively'", status: "No Longer Believed (Debunked)", summary: "Field experiments prove cottonmouths prefer to flee or bluff-gape their white mouth; when they move 'toward' a person, they are almost always just bolting straight toward their water escape route." }
        ]
      };
    }
    if (/bird|aves|hawk|eagle|owl|osprey|cardinal|jay|duck|heron|egret|gull|crow|raven|woodpecker/.test(txt)) {
      return {
        summary: "According to widely accepted evolutionary theory, living birds descended from theropod dinosaurs. Over ~150 million years they adapted for flight, survived DDT chemical crashes in the 1970s, and still amaze scientists with quantum navigation mysteries.",
        milestones: [
          { era: "~150 million yrs ago", event: "Feathered fossil species like Archaeopteryx are widely interpreted as an evolutionary link between theropod dinosaurs and modern birds.", certainty: "Widely Accepted Theory" },
          { era: "66 million yrs ago", event: "Only toothless, ground-dwelling bird lineages survived the asteroid — branching into 11,000+ modern species.", certainty: "Widely Accepted Theory" },
          { era: "1940s–1972", event: "DDT pesticide thinned eggshells of Osprey, Bald Eagles & Peregrines, crashing populations until the 1972 US ban sparked huge comebacks!", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "How Birds Navigate Thousands of Miles: Quantum Magnetoreception", status: "Active Debate", summary: "Leading research suggests cryptochrome proteins in bird eyes literally let them 'see' Earth's magnetic field lines via quantum entanglement — though scientists still debate how it pairs with sun/star maps and smell." },
          { title: "How Flight Evolved: 'Trees-Down' Gliding vs. 'Ground-Up' Running", status: "Active Debate", summary: "Did feathered dinosaurs glide downward from branches, or flap upward while running fast up steep slopes ('wing-assisted incline running')? Still actively researched!" },
          { title: "Historical Belief: 'Birds Hibernate Underwater in Mud All Winter'", status: "No Longer Believed (Debunked)", summary: "Proposed by Aristotle and repeated for 2,000 years (even written in 1700s European papers!), because nobody realized swallows actually migrated to Africa. One 1822 stork found with an African spear proved migration!" },
          { title: "Myth: 'Touching a Baby Bird Makes Mom Reject It'", status: "No Longer Believed (Debunked)", summary: "Most birds have a weak sense of smell and will NOT abandon a healthy chick placed gently back in its nest — though leaving healthy fledglings alone is still best." }
        ]
      };
    }
    if (/fire ant|solenopsis|ant|bee|wasp|hornet|butterfly|monarch|moth|beetle|dragonfly|cicada|insect/.test(txt)) {
      return {
        summary: "Insects ruled Earth's skies 150 million years before birds or bats, shaped flowering plants through co-evolution, and reshaped modern continents through both native pollination and accidental global shipping.",
        milestones: [
          { era: "~400 million yrs ago", event: "Earliest known insect fossils appear alongside early land plants in the fossil record.", certainty: "Widely Accepted Theory" },
          { era: "~300 million yrs ago", event: "Giant Carboniferous insect fossils like Meganeura (~2.5-ft wingspan) point to much larger prehistoric insects.", certainty: "Widely Accepted Theory" },
          { era: "1930s (Fire Ants)", event: "Red Imported Fire Ants accidentally hitched aboard cargo ships from South America into Mobile, Alabama — spreading across the entire US South!", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "Why Prehistoric Insects Were Giant (High-Oxygen Theory)", status: "Widely Accepted Theory", summary: "Carboniferous air hit ~30–35% oxygen (vs. 21% today), letting insect breathing tubes supply huge bodies — though some scientists also credit lack of bird/bat predators." },
          { title: "How Monarchs Find Mexico Without Ever Visiting Before", status: "Widely Accepted Theory", summary: "Uses a genetic time-compensated sun compass in antennae plus a magnetic backup — exact neural wiring is still actively studied." },
          { title: "Historical Theory: 'Spontaneous Generation' (Maggots Born From Rotting Meat)", status: "No Longer Believed (Debunked)", summary: "Widely taught until Francesco Redi (1668) covered meat jars with gauze and proved maggots only hatch from fly eggs!" },
          { title: "Urban Myth: 'Scientists Proved Bumblebees Can't Fly'", status: "No Longer Believed (Debunked)", summary: "That viral 1930s bar-napkin math assumed stiff airplane wings — real bee wings rotate flexibly to create spinning lift vortices!" }
        ]
      };
    }
    if (/frog|toad|salamander|amphib/.test(txt)) {
      return {
        summary: "Amphibians pioneered the leap from water to dry land ~370 million years ago. Today they serve as 'canaries in the coal mine' because their permeable skin reflects environmental health first.",
        milestones: [
          { era: "~370 million yrs ago", event: "Lobe-finned fish fossils like Tiktaalik are widely viewed as a transitional form bridging fins and early amphibian limbs.", certainty: "Widely Accepted Theory" },
          { era: "1935", event: "102 Cane Toads released in Australia to stop cane beetles turned into one of history's most famous invasive biocontrol disasters.", certainty: "Proven Fact" },
          { era: "1980s–Present", event: "Global amphibian declines tracked alongside habitat loss and the chytrid fungus (Bd).", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "Where Did Global Chytrid Fungus Originate?", status: "Widely Accepted Theory", summary: "DNA tracking points to East Asia as the ancestral source, spread worldwide by the global pet/bait/lab frog trade in the 20th century." },
          { title: "Why Amphibians Came Onto Land (Drying Pools vs. New Food)", status: "Active Debate", summary: "Did fish-like ancestors crawl between shrinking drought pools (Romer's hypothesis), or venture out to feast on early land insects?" },
          { title: "Old Folk Myth: 'Touching Toads Gives You Warts'", status: "No Longer Believed (Debunked)", summary: "Human warts are caused strictly by human papillomavirus (HPV) — bumpy toad skin glands only make defensive mild toxins, never warts!" }
        ]
      };
    }
    if (/turtle|tortoise|gopherus|terrapene/.test(txt)) {
      return {
        summary: "Turtles solved survival with a living armored shell fused directly to their spine and ribs over 220 million years ago — and keystone species like Florida's Gopher Tortoise shelter 350+ other wildlife species inside their burrows.",
        milestones: [
          { era: "~220 million yrs ago", event: "Fossils like Odontochelys (half-shelled Triassic turtle with teeth) are widely interpreted as an early stage of turtle shell evolution.", certainty: "Widely Accepted Theory" },
          { era: "1970s–Present", event: "Protections saved marine sea turtles & Gopher Tortoises from severe harvesting and habitat loss.", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "Why Turtle Shells First Evolved: Digging vs. Armor!", status: "Active Debate", summary: "Most people assume shells evolved for predator armor — yet fossil Eunotosaurus broadened ribs first as a bracing anchor for DIGGING underground burrows, possibly repurposing armor second!" },
          { title: "Cartoon Myth: 'Turtles Can Crawl Out of Their Shells'", status: "No Longer Believed (Debunked)", summary: "A turtle's shell IS its fused ribcage, backbone, and breastbone — completely inseparable!" }
        ]
      };
    }
    if (/spider|arachnid|widow|recluse/.test(txt)) {
      return {
        summary: "Spiders spun silk forests nearly 400 million years ago — predating dinosaurs by over 150 million years — and still produce materials tougher by weight than high-grade steel.",
        milestones: [
          { era: "~380 million yrs ago", event: "Earliest spider-relative fossils appear in Devonian rock layers with silk spigots.", certainty: "Widely Accepted Theory" },
          { era: "1980s–Present", event: "Materials labs engineer synthetic spider silk for sutures, armor, and biodegradable cables.", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "How Spiders 'Balloon' Hundreds of Miles Over Oceans", status: "Widely Accepted Theory", summary: "Once thought to ride wind alone — newer physics experiments show spiders literally sense Earth's atmospheric ELECTRIC field and launch upward using static repulsion!" },
          { title: "Internet Myth: 'You Swallow 8 Spiders a Year While Sleeping'", status: "No Longer Believed (Debunked)", summary: "Completely false! Warm breathing/heartbeat vibrations repel spiders, and no scientific study ever found this." },
          { title: "Myth: 'Daddy Longlegs Is the World's Most Venomous Spider'", status: "No Longer Believed (Debunked)", summary: "Harvestmen aren't even true spiders (no venom glands or fangs!), and cellar spiders' mild venom is harmless to humans." }
        ]
      };
    }
    if (/wolf|coyote|dog|canis|cat|feline|felid|bear|raccoon|opossum|deer|squirrel|bat|mammal/.test(txt)) {
      return {
        summary: "Mammals lived quietly beneath dinosaur feet for over 160 million years before exploding in size and diversity after the asteroid impact — shaping wild ecosystems and, for dogs and cats, walking beside humans for millennia.",
        milestones: [
          { era: "~200 million yrs ago", event: "Early mammal-line fossils suggest tiny nocturnal ancestors evolved hair and warm blood.", certainty: "Widely Accepted Theory" },
          { era: "66 million yrs ago", event: "Rapid adaptive radiation of mammal lineages is widely thought to have filled open ecosystems after non-avian dinosaurs vanished.", certainty: "Widely Accepted Theory" },
          { era: "1900s–Present", event: "White-tailed deer, coyotes, and black bears rebounded sharply across North America after earlier overhunting.", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "How Wolves Became Dogs: Self-Domestication vs. Puppy Adoption", status: "Active Debate", summary: "One leading theory says bolder wolves scavenged Ice Age campfires and self-tamed over generations; another argues humans actively raised wolf pups. Even the exact place & date (15,000–40,000 yrs ago) is debated!" },
          { title: "Old Theory: 'Alpha Wolf Dominance Packs'", status: "No Longer Believed (Debunked)", summary: "Based on stressed unrelated zoo wolves! Wild wolf packs are actually loving nuclear families led by Mom & Dad — even researcher L. David Mech retracted his own famous 'alpha' book!" },
          { title: "Myth: 'Opossums Play Dead on Purpose / Hang by Their Tails'", status: "No Longer Believed (Debunked)", summary: "'Playing dead' (thanatosis) is an involuntary fainting reflex when terrified, NOT acting — and adult opossums are too heavy to sleep hanging upside down by their tails!" }
        ]
      };
    }
    if (/shark|ray|stingray|fish|mullet|catfish|bass|trout/.test(txt)) {
      return {
        summary: "Fishes and sharks are Earth's original vertebrate pioneers — sharks actually swam the oceans ~400 million years ago, older than trees, dinosaurs, and even Saturn's rings!",
        milestones: [
          { era: "~420–400 million yrs ago", event: "Early shark & jawed fish fossils date to Devonian seas — widely interpreted as appearing before the earliest forest fossils (~385M yrs ago).", certainty: "Widely Accepted Theory" },
          { era: "1970s–Present", event: "Modern marine fisheries tracking highlights both overfishing risks and major reef/coastal recoveries.", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "Why Giant Megalodon Went Extinct (Great White Competition vs. Cooling)", status: "Active Debate", summary: "Scientists debate whether cooling oceans shrinking whale prey, rising competition from Great White Sharks, or both ended the 50-foot giant ~3.6 million years ago." },
          { title: "Myth: 'Sharks Never Get Cancer'", status: "No Longer Believed (Debunked)", summary: "Spread by a 1990s supplement book — marine biologists have documented dozens of real tumors and cancers in sharks, and shark-cartilage pills do NOT cure cancer." },
          { title: "Fringe Claim: 'Megalodon Still Hides Deep in the Mariana Trench'", status: "No Longer Believed (Debunked)", summary: "Zero fossil, tooth, whale-scar, or sonar evidence exists in the last 3 million years — Megalodon hunted warm shallow coastal waters, not icy dark trenches." }
        ]
      };
    }
    if (/plant|tree|oak|pine|fern|flower|grass|moss|palm/.test(txt)) {
      return {
        summary: "Plants quietly engineered Earth's breathable atmosphere, built the coal forests that powered civilization, and sparked one of biology's most famous unsolved mysteries: the sudden explosion of flowering plants.",
        milestones: [
          { era: "~470 million yrs ago", event: "Early land-plant spores/fossils are widely interpreted as the first colonization of dry land.", certainty: "Widely Accepted Theory" },
          { era: "~125 million yrs ago", event: "Flowering plants (angiosperms) rapidly diversified in the fossil record alongside pollinating bees & butterflies.", certainty: "Widely Accepted Theory" }
        ],
        theories: [
          { title: "Darwin's 'Abominable Mystery': How Flowers Took Over So Fast", status: "Active Debate", summary: "Darwin was baffled by how suddenly diverse flowering plants appeared in fossils — newer theories credit fast pollinator co-evolution, genome duplications, and faster growth cycles." },
          { title: "The 'Wood-Wide Web' Altruistic Trees Theory", status: "Active Debate", summary: "Popular books claimed mother trees lovingly send sugar to weak seedlings through fungal networks. Recent 2023+ reviews argue the real evidence is mixed and fungi may trade largely for their OWN benefit!" },
          { title: "Outdated View: 'Plants Don't Sense or Communicate'", status: "No Longer Believed (Debunked)", summary: "Plants release airborne chemical alarm scents when chewed by caterpillars, detect light/gravity/touch, and adjust root growth — without brains or feelings." }
        ]
      };
    }
    if (/fung|mushroom|amanita|agaric|bolet/.test(txt)) {
      return {
        summary: "Fungi are closer genetically to ANIMALS than to plants! They colonized early Earth alongside lichens, survived every mass extinction, and gave modern medicine penicillin and statins.",
        milestones: [
          { era: "~420–370 million yrs ago", event: "Towering 26-foot Prototaxites fossils stood across ancient landscapes long before modern redwoods (their exact classification is still debated!).", certainty: "Active Debate" },
          { era: "1928", event: "Alexander Fleming accidentally discovered penicillin from mold, saving hundreds of millions of lives.", certainty: "Proven Fact" }
        ],
        theories: [
          { title: "What Were Prehistoric 26-Foot Prototaxites Spires?", status: "Active Debate", summary: "Long labeled a giant ancient fungus — a 2025 chemical study reignited debate suggesting it could be an entirely extinct branch of multicellular life!" },
          { title: "Folklore: 'Fairy Rings Are Created by Elves, Witches or Lightning'", status: "No Longer Believed (Debunked)", summary: "Actually caused by an underground fungal mycelium spreading evenly outward like ripples in a pond, exhausting nutrients in the center." }
        ]
      };
    }
    return {
      summary: "Every living lineage carries millions of years of evolutionary history, changing climates, human encounters, and evolving scientific understanding.",
      milestones: [
        { era: "Deep Time", event: "Evolved specialized adaptations shaped by ancient climates, predators, and changing habitats.", certainty: "Widely Accepted Theory" },
        { era: "Modern Era", event: "Citizen scientists and global DNA databases like GBIF & iNaturalist keep uncovering new range shifts and subspecies details.", certainty: "Proven Fact" }
      ],
      theories: [
        { title: "Species Boundaries Keep Updating With DNA", status: "Widely Accepted Theory", summary: "Many organisms once lumped as a single species based on looks alone turn out to be separate 'cryptic species' once sequenced — or subspecies that once split and rejoined." },
        { title: "Older View: 'Species Are Fixed & Never Change'", status: "No Longer Believed (Debunked)", summary: "Overturned by centuries of fossils, genetics, and direct observations of rapid natural selection." }
      ]
    };
  }

  function buildOfflineAgeAndSexGuide(sp) {
    const txt = [sp?.commonName, sp?.scientificName, sp?.taxClass, sp?.order, sp?.group, sp?.family, sp?.genus]
      .filter(Boolean).join(" ").toLowerCase();
    const isInsectMeta = /butterfly|moth|beetle|bee|wasp|ant|fly|mosquito|ladybug|monarch|swallowtail/.test(txt);
    const isNymphInsect = /dragonfly|damselfly|grasshopper|cricket|katydid|mantis|stink bug|assassin bug|cicada|roach|termite/.test(txt);

    // Exact species-specific favorites first!
    if (/osprey|pandion/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Yes — look at the chest! Adult female Ospreys almost always wear a dark speckled brown 'necklace' across the upper breast, and are noticeably larger.",
        maleTraits: ["Pure bright white chest (no or very faint brown streaking)", "Slightly smaller & sleeker body"],
        femaleTraits: ["Distinctive dark brown speckled 'necklace' band across the chest", "Up to ~20% heavier than males"],
        ageStages: [
          { stage: "Young / Chick", key: "young", looksLike: "Buff-cream down at hatch, soon dark brown feathers tipped in crisp pale buff." },
          { stage: "Juvenile", key: "juvenile", looksLike: "Orange-red eyes (not yellow!), pale scaly edging across dark back feathers." },
          { stage: "Adult", key: "adult", looksLike: "Bright golden-yellow eyes, solid dark brown back, gleaming white belly." }
        ]
      };
    }
    if (/red-shouldered|buteo lineatus/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Plumage looks nearly identical — size and pair behavior are the main clues (females are ~15–20% larger).",
        maleTraits: ["Smaller, sleeker frame; does most aerial courtship displays", "Nearly identical rufous-barred plumage"],
        femaleTraits: ["Noticeably larger & broader; spends more time incubating on the nest", "Identical plumage pattern"],
        ageStages: [
          { stage: "Young / Chick", key: "young", looksLike: "Fuzzy white-gray downy nestlings with dark bills." },
          { stage: "Juvenile", key: "juvenile", looksLike: "Brown streaked breast (NO orange barring yet!), pale eyes, and thinner brown tail bands." },
          { stage: "Adult", key: "adult", looksLike: "Warm rusty-orange barred chest, rufous shoulder patch, bold crisp black-and-white tail stripes." }
        ]
      };
    }
    if (/northern cardinal|cardinalis cardinalis/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Extremely easy to tell apart — brilliant crimson males vs. warm tan-brown females!",
        maleTraits: ["Brilliant scarlet-red body with a bold black face mask", "Red-orange heavy cone bill & pointed red crest"],
        femaleTraits: ["Warm pale brown/buff body tinged with red on wings, tail & crest", "Grayer mask (not stark black) & bright orange-red bill"],
        ageStages: [
          { stage: "Juvenile", key: "juvenile", looksLike: "Brownish-olive body with a DARK BLACKISH/BROWN bill (turns orange-red in fall!)." },
          { stage: "Adult", key: "adult", looksLike: "Bright orange-red conical bill and crisp adult male red or female buff coloration." }
        ]
      };
    }
    if (/mallard|anas platyrhynchos/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Super distinct in breeding season — watch out for summer 'eclipse' males that temporarily resemble females!",
        maleTraits: ["Iridescent emerald-green head, crisp white neck ring & bright yellow bill", "Curled black tail feather ('drake curl') — summer eclipse males still keep the solid yellow bill!"],
        femaleTraits: ["Mottled brown camouflage plumage all year for nest concealment", "Orange-and-black blotched bill (dark saddle across bill)"],
        ageStages: [
          { stage: "Young / Duckling", key: "young", looksLike: "Fuzzy yellow-and-brown down with a dark eye-stripe." },
          { stage: "Juvenile", key: "juvenile", looksLike: "Mottled brown resembling female until drakes molt green feathers in fall." },
          { stage: "Adult", key: "adult", looksLike: "Full breeding drake green head (or mottled brown hen)." }
        ]
      };
    }
    if (/monarch|danaus plexippus/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Easy to tell with a quick look at the hindwings!",
        maleTraits: ["Two small BLACK scent-pouch dots on the hindwing veins", "Thinner black wing veins overall"],
        femaleTraits: ["NO black dots on hindwing veins", "Noticeably thicker, bolder black wing veins"],
        ageStages: [
          { stage: "Egg", key: "egg", looksLike: "Tiny ribbed cream cone glued singly underneath milkweed leaves." },
          { stage: "Larva / Caterpillar", key: "larva", looksLike: "Bold yellow, black & white striped caterpillar with two front & rear black filaments." },
          { stage: "Pupa / Chrysalis", key: "pupa", looksLike: "Jade-green pod circled with metallic gold dots (turns clear right before hatching!)." },
          { stage: "Adult", key: "adult", looksLike: "Brilliant orange wings veined in black with white-spotted black borders." }
        ]
      };
    }
    if (/box turtle|terrapene/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Classic reptile clues — look at eye color, belly shape & tail length!",
        maleTraits: ["Often bright RED or bright orange eyes (~90% of males)", "Slightly concave (inward-curving) bottom shell (plastron) & thicker longer tail"],
        femaleTraits: ["Usually warm BROWN or dull yellow-brown eyes", "Flatter bottom shell & shorter, thinner tail"],
        ageStages: [
          { stage: "Young / Hatchling", key: "young", looksLike: "Coin-sized, flatter shell, duller olive/tan colors before bright patterns appear." },
          { stage: "Juvenile", key: "juvenile", looksLike: "Developing domed shell & growing yellow/orange patterns." },
          { stage: "Adult", key: "adult", looksLike: "Full hinged dome shell allowing complete closure inside." }
        ]
      };
    }
    if (/gopher tortoise|gopherus/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Look at the bottom shell (plastron) and gular horn length on adults!",
        maleTraits: ["Deeply concave (dished-in) bottom shell to fit over female during mating", "Longer projecting chin/gular horn under the throat"],
        femaleTraits: ["Flat bottom shell (plastron)", "Shorter gular horn and slightly larger adult shell"],
        ageStages: [
          { stage: "Young / Hatchling", key: "young", looksLike: "Soft tan-yellow shells only ~1.7 inches across — very vulnerable to predators!" },
          { stage: "Juvenile", key: "juvenile", looksLike: "Bright yellow-centered scutes darkening gradually toward charcoal-brown." },
          { stage: "Adult", key: "adult", looksLike: "Heavy dark brown/gray domed shell (~9–11 in) with stout shovel-like front legs." }
        ]
      };
    }
    // General accurate taxon guides
    if (/hawk|eagle|owl|falcon|vulture/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Most raptors show 'reversed sexual dimorphism' — females are often 15–35% LARGER than males, while colors look similar.",
        maleTraits: ["Noticeably smaller & nimbler in flight", "Often does more food deliveries & agile aerial displays"],
        femaleTraits: ["Larger, heavier frame & thicker legs/feet", "Primary incubator on the nest"],
        ageStages: [
          { stage: "Young / Chick", key: "young", looksLike: "Fuzzy white/cream downy chicks in the nest." },
          { stage: "Juvenile", key: "juvenile", looksLike: "Usually heavily streaked/mottled brown camouflage plumage with pale or dark eyes." },
          { stage: "Subadult", key: "subadult", looksLike: "Patchy transition between brown juvenile feathers & crisp adult pattern (takes 1–5 yrs in eagles!)." },
          { stage: "Adult", key: "adult", looksLike: "Clean full mature plumage and bright adult eye/bill color." }
        ]
      };
    }
    if (/bird|aves|duck|heron|egret|gull|crow|raven|woodpecker|cardinal|jay|sparrow|warbler/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Many songbirds & ducks have brighter males vs camouflaged females; woodpeckers often differ by a tiny red head patch; gulls/crows/herons look identical (size/behavior clues only).",
        maleTraits: ["Often brighter breeding colors, bold crests/patches, or louder territorial song", "Larger in waterfowl & corvids"],
        femaleTraits: ["Often softer brown/olive camouflage to stay hidden on the nest", "Usually develops a bare 'brood patch' while incubating"],
        ageStages: [
          { stage: "Egg", key: "egg", looksLike: "Species-specific speckled, white, or blue shell inside the nest." },
          { stage: "Young / Chick", key: "young", looksLike: "Downy hatchlings or stubby-tailed fledglings with bright soft gape edges." },
          { stage: "Juvenile", key: "juvenile", looksLike: "Fresh duller or streakier first feathers before first molt." },
          { stage: "Adult", key: "adult", looksLike: "Full species plumage (compare Seasonal / Breeding tab for winter vs summer shifts!)." }
        ]
      };
    }
    if (isInsectMeta) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Check antennae (feathery in male moths!), wing spots/colors, abdomen thickness, or bee/wasp face markings & stinger presence.",
        maleTraits: ["Often slimmer abdomen, brighter colors, or feathery antennae (moths)", "Male bees/wasps have NO stinger (often yellow/white face dot in carpenter bees!)"],
        femaleTraits: ["Plumper abdomen for carrying eggs; may have an ovipositor or stinger (bees/wasps)", "Often slightly larger or differently patterned"],
        ageStages: [
          { stage: "Egg", key: "egg", looksLike: "Tiny pearled eggs laid singly or in clusters on host plants." },
          { stage: "Larva / Caterpillar", key: "larva", looksLike: "Worm-like eating stage (completely different look from the adult!)." },
          { stage: "Pupa / Chrysalis", key: "pupa", looksLike: "Resting transformation pod (chrysalis or silk cocoon)." },
          { stage: "Adult", key: "adult", looksLike: "Winged mature reproductive stage." }
        ]
      };
    }
    if (isNymphInsect) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Males are often slimmer, brighter, or carry singing structures/claspers; females have wider abdomens or sword-like egg-laying ovipositors.",
        maleTraits: ["Slimmer abdomen, often brighter color or wing sound organs (cicadas/crickets/katydids)", "Tip of abdomen shows claspers"],
        femaleTraits: ["Broader abdomen; often visible ovipositor tube/blade at rear", "Silent in singing insects like cicadas & crickets!"],
        ageStages: [
          { stage: "Egg", key: "egg", looksLike: "Deposited in plant stems, soil, or water depending on species." },
          { stage: "Nymph", key: "nymph", looksLike: "Mini wingless/short-winged version of the adult that molts repeatedly." },
          { stage: "Adult", key: "adult", looksLike: "Full functional wings and mature coloring." }
        ]
      };
    }
    if (/frog|toad|salamander|amphib/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "During breeding season, males sing with inflated throat vocal sacs and grow dark thumb pads ('nuptial pads') to grip females — females are usually larger & plumper.",
        maleTraits: ["Darker/inflatable vocal sac throat pouch; calls loudly at night", "Rough dark nuptial thumb pads during breeding season; smaller frame"],
        femaleTraits: ["Noticeably larger & rounder belly full of eggs", "No vocal sac / usually silent"],
        ageStages: [
          { stage: "Egg", key: "egg", looksLike: "Clear jelly clumps (frogs) or beaded gelatin strings (toads) in water." },
          { stage: "Young / Tadpole", key: "young", looksLike: "Aquatic gilled larva with swimming tail." },
          { stage: "Juvenile", key: "juvenile", looksLike: "Tiny thumbnail-sized froglet/toadlet just leaving the water." },
          { stage: "Adult", key: "adult", looksLike: "Full terrestrial/aquatic mature body & adult pattern." }
        ]
      };
    }
    if (/turtle|tortoise|lizard|anole|skink|snake|alligator|reptil/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Most reptiles need close checks — males generally have longer thicker tails (past the vent), concave bottom shells (turtles), brighter throat dewlaps/colors (lizards), or larger body size (alligators).",
        maleTraits: ["Longer, thicker tail base; concave plastron (many turtles)", "Brighter display colors/dewlap (anoles/lizards); larger adult size (alligators)"],
        femaleTraits: ["Shorter, slimmer tail; flatter plastron (turtles)", "Often heavier/larger in snakes!"],
        ageStages: [
          { stage: "Egg", key: "egg", looksLike: "Leathery white oval eggs buried in warm sand, mulch, or mounds." },
          { stage: "Young / Hatchling", key: "young", looksLike: "Miniature, often brighter or differently banded (e.g. bright yellow-striped baby alligators!)." },
          { stage: "Juvenile", key: "juvenile", looksLike: "Growing colors & proportions before reaching adult size." },
          { stage: "Adult", key: "adult", looksLike: "Full mature pattern, proportions & reproductive size." }
        ]
      };
    }
    if (/deer|bison|mammal|lion|squirrel|bear|fox|coyote|dog|cat|bat|raccoon/.test(txt)) {
      return {
        canTellExternally: true,
        sexDiffSummary: "Males are often larger, heavier-necked, or carry antlers/manes/horns (deer, bison bulls); females have narrower builds and nurse young.",
        maleTraits: ["Often broader shoulders/head/neck & heavier body weight", "Antlers (male deer in season) or thicker forehead wool (bison bulls)"],
        femaleTraits: ["Slightly sleeker build; visible mammary/nursing signs when raising young", "Usually no antlers (except female caribou/reindeer!)"],
        ageStages: [
          { stage: "Young / Baby", key: "young", looksLike: "Newborn/nursing stage — often spotted or reddish camouflage (fawns, bison 'red dogs', cubs!)." },
          { stage: "Juvenile", key: "juvenile", looksLike: "Weaned growing youngster transitioning to adult coat." },
          { stage: "Subadult", key: "subadult", looksLike: "Nearly adult-sized teenager before peak horns/mane/weight." },
          { stage: "Adult", key: "adult", looksLike: "Full mature coat, build & secondary traits." }
        ]
      };
    }
    if (/plant|tree|oak|pine|fern|flower|moss|palm/.test(txt)) {
      return {
        canTellExternally: false,
        sexDiffSummary: "Most flowering plants have BOTH male (pollen-making stamens) and female (seed-making pistil) parts in the same flower — others produce separate male pollen cones/flowers vs female fruit/seed cones!",
        maleTraits: ["Pollen-dusted stamens or smaller short-lived pollen cones/catkins"],
        femaleTraits: ["Central swollen ovary/pistil that develops into fruit, berries, or woody seed cones"],
        ageStages: [
          { stage: "Young / Seedling", key: "young", looksLike: "First tiny tender leaves/cotyledons sprouting from seed." },
          { stage: "Adult", key: "adult", looksLike: "Mature flowering, fruiting, or cone-bearing plant." }
        ]
      };
    }
    return {
      canTellExternally: false,
      sexDiffSummary: "Many invertebrates, fish, and marine species show subtle or internal sex differences — compare body width, colors, or fin/tail shape when visible.",
      maleTraits: ["Often slightly slimmer or brighter during breeding periods"],
      femaleTraits: ["Often fuller-bodied when carrying eggs"],
      ageStages: [
        { stage: "Young", key: "young", looksLike: "Early juvenile/hatchling stage." },
        { stage: "Juvenile", key: "juvenile", looksLike: "Growing immature stage." },
        { stage: "Adult", key: "adult", looksLike: "Full mature form." }
      ]
    };
  }

  async function hydrateEncycAgeSexPhotos(species, inatId, panelEl) {
    if (!panelEl) return;
    const slots = panelEl.querySelectorAll("[data-as-slot]");
    if (!slots.length) return;
    const cand = { commonName: species.commonName, scientificName: species.scientificName, inatId };
    const token = encycActiveKey;

    slots.forEach(async (card) => {
      const filterKey = card.dataset.asSlot;
      const imgWrap = card.querySelector("[data-as-imgwrap]");
      if (!imgWrap || !filterKey) return;
      try {
        const res = await fetchCandidatePhotoGallery(cand, filterKey, { page: 1, sourceFilter: "all" });
        if (encycActiveKey !== token) return;
        const first = res?.photos?.[0];
        if (first?.url) {
          imgWrap.innerHTML = `<img src="${escapeHtml(first.url)}" alt="${escapeHtml(filterKey)} ${escapeHtml(species.commonName)}" loading="lazy" onerror="this.remove();" />`;
        } else {
          imgWrap.innerHTML = `<span style="font-size:0.64rem;color:var(--text-muted);padding:0.4rem;text-align:center;">No photo tagged yet — click to search all sources</span>`;
        }
      } catch {
        // leave subtle fallback
      }
    });
  }

  function renderEncyclopediaDossier(species, wikiData, inatData, aiDossier, loadingMsg = "", extraData = null) {
    const panel = $("encycDossierPanel");
    const cm = getConservationMeta(species.conservation || inatData?.taxonomy?.conservation || "DD");
    const userPhoto = species.photo || "";
    const refPhoto = wikiData?.thumbnail || inatData?.photo || getGroupIcon(species.group, species.taxClass);
    const fullWiki = extraData?.fullWiki || null;
    const gbifProfile = extraData?.gbifProfile || null;
    const builtInCLP = buildOfflineCareLegalityPest(species);
    const activePest = aiDossier?.pestStatus || builtInCLP.pestStatus;
    const activeLegal = aiDossier?.legalityAndPermits || builtInCLP.legalityAndPermits;
    const activeCare = aiDossier?.captiveCare || builtInCLP.captiveCare;
    const activeFieldSigns = aiDossier?.fieldSigns || buildOfflineFieldSigns(species);

    const sciDisplay = species.scientificName || gbifProfile?.canonicalName || inatData?.taxonomy?.scientificName || "";
    const taxChain = [
      species.kingdom || inatData?.taxonomy?.kingdom,
      species.phylum || inatData?.taxonomy?.phylum,
      species.taxClass || inatData?.taxonomy?.taxClass,
      species.order || inatData?.taxonomy?.order,
      species.group || inatData?.taxonomy?.group,
      species.family || inatData?.taxonomy?.family,
      species.genus || inatData?.taxonomy?.genus
    ].filter(Boolean);

    const photosHtml = userPhoto
      ? `<img class="encyc-hero-img" src="${escapeHtml(userPhoto)}" alt="Your photo of ${escapeHtml(species.commonName)}" title="Your sighting photo" />
         <img class="encyc-hero-img" src="${escapeHtml(refPhoto)}" alt="Reference photo" title="Reference photo" />`
      : `<img class="encyc-hero-img" src="${escapeHtml(refPhoto)}" alt="${escapeHtml(species.commonName)}" />`;

    const wikiLink = fullWiki?.url || wikiData?.url || "";
    const inatLink = inatData?.id ? `https://www.inaturalist.org/taxa/${inatData.id}` : "";
    const gbifLink = gbifProfile?.url || "";
    const eolLink = sciDisplay ? `https://eol.org/search?q=${encodeURIComponent(sciDisplay)}` : "";
    const adwLink = sciDisplay ? `https://animaldiversity.org/site/search?SearchableText=${encodeURIComponent(sciDisplay)}` : "";

    const parts = [];
    parts.push(`
      <div class="encyc-hero">
        <div class="encyc-hero-photos">${photosHtml}</div>
        <div class="encyc-hero-body">
          <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
            <span class="badge ${cm.badgeClass}">${cm.code} — ${escapeHtml(cm.label)}</span>
            ${species.count ? `<span class="mono-pill">Seen ${species.count}x</span>` : `<span class="mono-pill">Reference Lookup</span>`}
            ${inatData?.observationsCount ? `<span class="mono-pill">${inatData.observationsCount.toLocaleString()} global obs.</span>` : ""}
            ${gbifProfile?.rank ? `<span class="mono-pill">${escapeHtml(gbifProfile.rank)}</span>` : ""}
          </div>
          <h2 class="encyc-title">${escapeHtml(aiDossier?.title || species.commonName)}</h2>
          <div class="encyc-sci">${escapeHtml(sciDisplay)}${gbifProfile?.authorship ? ` <span style="font-style:normal;opacity:0.75;font-size:0.8em;">${escapeHtml(gbifProfile.authorship)}</span>` : ""}</div>
          ${gbifProfile?.aliases?.length ? `<div class="encyc-alias-line"><strong>Also known as:</strong> ${escapeHtml(gbifProfile.aliases.join(" • "))}</div>` : ""}
          ${aiDossier?.tagline ? `<p class="encyc-tagline">${escapeHtml(aiDossier.tagline)}</p>` : (wikiData?.description ? `<p class="encyc-tagline">${escapeHtml(wikiData.description)}</p>` : "")}
          ${taxChain.length ? `<div class="encyc-tax-strip">${taxChain.map((t) => `<span class="mono-inline" style="font-size:0.66rem;">${escapeHtml(t)}</span>`).join("<span>&rsaquo;</span>")}</div>` : ""}
          <div class="encyc-hero-actions">
            ${!species.count ? `<button type="button" id="encycLogThisBtn" class="btn-primary btn-sm">+ Log Sighting</button>` : ""}
            <button type="button" id="encycGenerateAiBtn" class="btn-secondary btn-sm" title="Optional: enrich with extra AI theories, look-alikes & tailored call repertoire">
              <span>${aiDossier ? "&#8635; Refresh AI Extras" : "&#10024; Add AI Theories (Optional)"}</span>
            </button>
          </div>
          <div class="encyc-ext-links">
            ${wikiLink ? `<a class="sound-ext-link" href="${escapeHtml(wikiLink)}" target="_blank" rel="noopener noreferrer">Wikipedia &nearr;</a>` : ""}
            ${inatLink ? `<a class="sound-ext-link" href="${escapeHtml(inatLink)}" target="_blank" rel="noopener noreferrer">iNaturalist &nearr;</a>` : ""}
            ${gbifLink ? `<a class="sound-ext-link" href="${escapeHtml(gbifLink)}" target="_blank" rel="noopener noreferrer">GBIF &nearr;</a>` : ""}
            ${eolLink ? `<a class="sound-ext-link" href="${escapeHtml(eolLink)}" target="_blank" rel="noopener noreferrer">EOL &nearr;</a>` : ""}
            ${adwLink && /animalia/i.test(species.kingdom || inatData?.taxonomy?.kingdom || "animalia") ? `<a class="sound-ext-link" href="${escapeHtml(adwLink)}" target="_blank" rel="noopener noreferrer">Animal Diversity Web &nearr;</a>` : ""}
          </div>
        </div>
      </div>
    `);

    if (loadingMsg) {
      parts.push(`<div class="lookup-status">${escapeHtml(loadingMsg)}</div>`);
    }

    // Quick-jump section bar so users can hop straight to any part of the complete encyclopedia
    parts.push(`
      <div class="encyc-jump-bar" aria-label="Jump to encyclopedia section">
        <a class="encyc-jump-pill" href="#encycSecPhotos">&#128247; Photos</a>
        <a class="encyc-jump-pill" href="#encycSecAgeSex">&#9892; Age &amp; Sex</a>
        <a class="encyc-jump-pill" href="#encycSecSounds">&#9834; Sounds</a>
        <a class="encyc-jump-pill" href="#encycSecRange">&#128506; Range Map</a>
        <a class="encyc-jump-pill" href="#encycSecSafety">&#9888; Safety &amp; First Aid</a>
        <a class="encyc-jump-pill" href="#encycSecHealth">&#129516; Health Benefits</a>
        <a class="encyc-jump-pill" href="#encycSecHistory">&#128220; History &amp; Theories</a>
        <a class="encyc-jump-pill" href="#encycSecSigns">&#128062; Field Signs</a>
        <a class="encyc-jump-pill" href="#encycSecLegal">&#9878; Pest &amp; Legality</a>
        ${activeCare ? `<a class="encyc-jump-pill" href="#encycSecCare">&#127968; Care Guide</a>` : ""}
        ${fullWiki?.sections?.length ? `<a class="encyc-jump-pill" href="#encycSecArticle">&#128214; Full Article (${fullWiki.sections.length})</a>` : ""}
      </div>
    `);

    // Personal sighting stats if user has logged it
    if (species.count > 0) {
      const locs = Array.from(species.locations || []).slice(0, 3).join(" • ");
      parts.push(`
        <div class="encyc-quick-stats">
          <div class="encyc-stat-card"><div class="encyc-stat-label">First Seen</div><div class="encyc-stat-val">${escapeHtml(formatDisplayDate(species.firstSeen))}</div></div>
          <div class="encyc-stat-card"><div class="encyc-stat-label">Last Seen</div><div class="encyc-stat-val">${escapeHtml(formatDisplayDate(species.lastSeen))}</div></div>
          <div class="encyc-stat-card"><div class="encyc-stat-label">Locations</div><div class="encyc-stat-val">${escapeHtml(locs || "—")}</div></div>
        </div>
      `);
    }

    // Overview card (Wikipedia summary or first full article section)
    const overviewParas = fullWiki?.sections?.find((s) => s.heading === "Overview")?.paragraphs || (wikiData?.extract ? [wikiData.extract] : []);
    if (overviewParas.length) {
      parts.push(`
        <div class="encyc-section-card encyc-wiki-article-card">
          <h3>Overview</h3>
          ${overviewParas.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
        </div>
      `);
    }

    // Multi-source Reference Photo Gallery (iNaturalist, GBIF, Wikipedia, Wikimedia & Openverse/Flickr)
    parts.push(`
      <div id="encycSecPhotos" class="encyc-section-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.35rem;">
          <h3 style="margin:0;">Photo Gallery &amp; Life Stages (5 Sources)</h3>
          <span class="ref-source-badge">iNat • GBIF • Wiki • Commons • Openverse</span>
        </div>
        <div id="encycMultiPhotoGallery"></div>
      </div>
    `);

    // Side-by-Side Age Stages & Male vs. Female ("How to Tell") Section!
    const builtInAS = buildOfflineAgeAndSexGuide(species);
    const activeAS = aiDossier?.ageAndSexGuide?.sexDiffSummary ? aiDossier.ageAndSexGuide : builtInAS;
    const wikiDimorphSec = (fullWiki?.sections || []).find((s) => /sexual dimorphism|plumage|molt|moulting|growth|development|life stage|reproduction.*dimorph|age/i.test(s.heading));
    const slotDefs = [
      { key: "male", label: "&#9794; Male", cls: "is-male", sub: "Click to view all male photos" },
      { key: "female", label: "&#9792; Female", cls: "is-female", sub: "Click to view all female photos" },
      ...(builtInAS.ageStages || []).map((st) => ({
        key: st.key || (/larva|caterpillar/i.test(st.stage) ? "larva" : /pupa|chrysalis/i.test(st.stage) ? "pupa" : /nymph/i.test(st.stage) ? "nymph" : /egg/i.test(st.stage) ? "egg" : /subadult|immature/i.test(st.stage) ? "subadult" : /young|chick|hatchling|baby|tadpole|seedling/i.test(st.stage) ? "young" : /juvenile/i.test(st.stage) ? "juvenile" : "adult"),
        label: escapeHtml(st.stage),
        cls: "",
        sub: st.looksLike || "Click to browse photos"
      }))
    ];
    // Deduplicate cards by key
    const uniqueSlots = [];
    const seenSlotK = new Set();
    slotDefs.forEach((sl) => {
      if (!seenSlotK.has(sl.key)) { seenSlotK.add(sl.key); uniqueSlots.push(sl); }
    });

    parts.push(`
      <div id="encycSecAgeSex" class="encyc-section-card" style="border-color:rgba(56,189,248,0.32);background:rgba(14,165,233,0.04);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.35rem;">
          <h3 style="margin:0;">&#9892; Age Stages &amp; Male vs. Female (How to Tell)</h3>
          <span class="ref-source-badge">${activeAS.canTellExternally ? "Distinguishable in Field" : "Subtle / Check Close"}</span>
        </div>
        <p style="margin:0 0 0.45rem;font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(activeAS.sexDiffSummary || "")}</p>
        ${wikiDimorphSec?.paragraphs?.length ? `
          <div class="encyc-care-cell" style="margin-bottom:0.45rem;border-color:rgba(56,189,248,0.28);">
            <div class="encyc-care-cell-label" style="color:#7dd3fc;">From Wikipedia: ${escapeHtml(wikiDimorphSec.heading)}</div>
            <div class="encyc-care-cell-val" style="line-height:1.45;">${escapeHtml(wikiDimorphSec.paragraphs[0])}</div>
          </div>
        ` : ""}
        <div class="age-sex-card-grid">
          ${uniqueSlots.map((sl) => `
            <button type="button" class="age-sex-photo-card ${sl.cls}" data-as-slot="${sl.key}" data-jump-sign-tab="${sl.key}" title="Click to browse all ${escapeHtml(sl.key)} photos">
              <div class="age-sex-thumb-wrap" data-as-imgwrap>
                <span style="font-size:0.64rem;color:var(--text-muted);">Loading...</span>
              </div>
              <div class="age-sex-card-body">
                <span class="age-sex-label">${sl.label}</span>
                <span class="age-sex-sub">${escapeHtml(sl.sub)}</span>
              </div>
            </button>
          `).join("")}
        </div>
        <div class="sex-compare-grid">
          <div class="sex-box is-male">
            <div class="encyc-care-cell-label" style="color:#7dd3fc;margin-bottom:0.25rem;">&#9794; Male Clues</div>
            <ul class="update-log-list">${(activeAS.maleTraits || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
          </div>
          <div class="sex-box is-female">
            <div class="encyc-care-cell-label" style="color:#f9a8d4;margin-bottom:0.25rem;">&#9792; Female Clues</div>
            <ul class="update-log-list">${(activeAS.femaleTraits || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
          </div>
        </div>
      </div>
    `);

    // Auto-extract any species-specific Vocalizations / Sounds section right out of the full Wikipedia article!
    const wikiSoundSec = fullWiki?.sections?.find((s) => /vocal|sound|call|song|acoustic|voice|bioacoustic/i.test(s.heading));

    // Multi-source Wildlife Sounds Library & "What to Listen For" Repertoire Guide
    const soundGuide = (aiDossier?.soundRepertoire?.length)
      ? aiDossier.soundRepertoire
      : buildOfflineSoundGuide(species);
    parts.push(`
      <div id="encycSecSounds" class="encyc-section-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.45rem;">
          <h3 style="margin:0;">&#9834; Sounds &amp; Calls Library (What to Listen For)</h3>
          <span class="ref-source-badge">iNat • GBIF / Xeno-canto • Wiki • Commons</span>
        </div>
        ${wikiSoundSec?.paragraphs?.length ? `
          <div class="encyc-care-cell" style="margin-bottom:0.55rem;border-color:rgba(56,189,248,0.35);background:rgba(14,165,233,0.07);">
            <div class="encyc-care-cell-label" style="color:#7dd3fc;">From Wikipedia: ${escapeHtml(wikiSoundSec.heading)}</div>
            <div class="encyc-care-cell-val" style="line-height:1.5;">${wikiSoundSec.paragraphs.slice(0, 3).map((p) => escapeHtml(p)).join("<br><br>")}</div>
          </div>
        ` : ""}
        <div class="sound-guide-grid">
          ${soundGuide.map((sg) => `
            <div class="sound-guide-card">
              <div class="sound-guide-name">
                <span>${escapeHtml(sg.name)}</span>
                <span class="sound-type-pill ${escapeHtml(String(sg.type || "other").toLowerCase())}">${escapeHtml(soundTypeDisplayLabel(String(sg.type || "other").toLowerCase()))}</span>
              </div>
              <div class="sound-guide-desc">${escapeHtml(sg.whatItSoundsLike || "")}</div>
              ${sg.whenHeard ? `<div class="sound-guide-when">When heard: ${escapeHtml(sg.whenHeard)}</div>` : ""}
            </div>
          `).join("")}
        </div>
        <div id="encycSoundLibrary"></div>
      </div>
    `);

    // Embedded Interactive Range Map & Seasonal Migration Path
    parts.push(`
      <div id="encycSecRange" class="encyc-section-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
          <h3 style="margin:0;">Range Map &amp; Seasonal Migration Path</h3>
          <span id="encycMigBadge" class="mono-pill">Loading range data...</span>
        </div>
        <div id="encycMiniMap" class="encyc-mini-map"></div>
        <div class="encyc-migration-legend">
          <span class="legend-item"><span class="legend-dot" style="background:#38bdf8"></span>W = Winter</span>
          <span class="legend-item"><span class="legend-dot" style="background:#10b981"></span>Sp = Spring</span>
          <span class="legend-item"><span class="legend-dot" style="background:#f59e0b"></span>Su = Summer</span>
          <span class="legend-item"><span class="legend-dot" style="background:#fb7185"></span>F = Fall</span>
          <span style="margin-left:auto;color:var(--text-muted);">Range &copy; iNaturalist + GBIF (eBird/Museums) + OBIS</span>
        </div>
      </div>
    `);

    // Always-on Safety, First Aid, Home Remedies & Human Uses (works even WITHOUT an AI key!)
    const builtInInfo = buildOfflineSafetyAndUses(species);
    const activeSafety = aiDossier?.safetyAndFirstAid || builtInInfo.safety;
    const activeUses = aiDossier?.humanUses || builtInInfo.uses;

    if (activeSafety) {
      const dl = String(activeSafety.dangerLevel || "caution").toLowerCase();
      const sCardClass = (dl === "venomous_toxic" || dl === "dangerous")
        ? "safety-card-danger"
        : (dl === "harmless" ? "safety-card-safe" : "safety-card-caution");
      const sBadgeClass = (dl === "venomous_toxic" || dl === "dangerous")
        ? "badge-cr"
        : (dl === "harmless" ? "badge-lc" : "badge-nt");
      parts.push(`
        <div id="encycSecSafety" class="encyc-section-card ${sCardClass}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.45rem;">
            <h3 style="margin:0;">Safety, First Aid &amp; Home Remedies</h3>
            <span class="badge ${sBadgeClass}">${escapeHtml(activeSafety.dangerLabel || "Use Caution")}</span>
          </div>
          ${activeSafety.risks ? `<p style="margin:0 0 0.5rem;color:var(--text-secondary);font-size:0.84rem;"><strong>Risks:</strong> ${escapeHtml(activeSafety.risks)}</p>` : ""}
          <div class="encyc-care-grid">
            ${Array.isArray(activeSafety.howToStaySafe) && activeSafety.howToStaySafe.length ? `
              <div class="encyc-care-cell">
                <div class="encyc-care-cell-label">How to Stay Safe</div>
                <ul class="update-log-list" style="margin-top:0.25rem;">${activeSafety.howToStaySafe.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
              </div>
            ` : ""}
            ${Array.isArray(activeSafety.soothingHomeRemedies) && activeSafety.soothingHomeRemedies.length ? `
              <div class="encyc-care-cell">
                <div class="encyc-care-cell-label">Feel Better (Safe Home Remedies)</div>
                <ul class="update-log-list" style="margin-top:0.25rem;">${activeSafety.soothingHomeRemedies.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
              </div>
            ` : ""}
            ${Array.isArray(activeSafety.healingFaster) && activeSafety.healingFaster.length ? `
              <div class="encyc-care-cell">
                <div class="encyc-care-cell-label" style="color:#6ee7b7;">How to Help It Heal Faster</div>
                <ul class="update-log-list" style="margin-top:0.25rem;">${activeSafety.healingFaster.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
              </div>
            ` : ""}
            ${Array.isArray(activeSafety.whatNotToDo) && activeSafety.whatNotToDo.length ? `
              <div class="encyc-care-cell">
                <div class="encyc-care-cell-label" style="color:#fda4af;">What NOT To Do</div>
                <ul class="update-log-list" style="margin-top:0.25rem;">${activeSafety.whatNotToDo.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
              </div>
            ` : ""}
          </div>
          ${activeSafety.firstAidEmergency ? `<div class="safety-emergency-note"><strong>First Aid &amp; Emergency:</strong> ${escapeHtml(activeSafety.firstAidEmergency)}</div>` : ""}
          <div class="ai-health-disclaimer" style="margin-top:0.45rem;">Educational safety info — never a substitute for emergency medical care. For life-threatening reactions (trouble breathing, swelling, severe bleeding, venomous bites), call <strong>911</strong> immediately. US Poison Control: <strong>1-800-222-1222</strong>.</div>
        </div>
      `);
    }

    if (activeUses) {
      parts.push(`
        <div class="encyc-section-card safety-uses-card">
          <h3 style="margin:0 0 0.4rem;color:#bae6fd;">What This Life Form Has Been &amp; Can Be Used For</h3>
          ${activeUses.summary ? `<p style="margin:0 0 0.55rem;color:var(--text-secondary);font-size:0.84rem;">${escapeHtml(activeUses.summary)}</p>` : ""}
          ${Array.isArray(activeUses.categories) && activeUses.categories.length ? `
            <div class="encyc-care-grid">
              ${activeUses.categories.map((c) => `
                <div class="encyc-care-cell">
                  <div class="encyc-care-cell-label">${escapeHtml(c.label)}</div>
                  <div class="encyc-care-cell-val">${escapeHtml(c.detail)}</div>
                </div>
              `).join("")}
            </div>
          ` : ""}
        </div>
      `);
    }

    // Evidence-Graded Health Benefits & Medical Research (offline curated + AI-expanded!)
    const curatedHealth = HEALTH?.getHealthBenefits ? HEALTH.getHealthBenefits(species) : null;
    const aiHealth = aiDossier?.healthBenefits && Array.isArray(aiDossier.healthBenefits.benefits) && aiDossier.healthBenefits.benefits.length
      ? aiDossier.healthBenefits
      : null;
    const activeHealth = (curatedHealth && (!aiHealth || (curatedHealth.benefits?.length || 0) >= (aiHealth.benefits?.length || 0)))
      ? curatedHealth
      : aiHealth;

    if (activeHealth && Array.isArray(activeHealth.benefits) && activeHealth.benefits.length) {
      const evMap = HEALTH?.EVIDENCE_META || {
        human: { label: "Human Studies", cls: "hb-ev-human" },
        lab: { label: "Lab / Animal Research", cls: "hb-ev-lab" },
        traditional: { label: "Traditional Use", cls: "hb-ev-trad" },
        biotech: { label: "Medical / Biotech Discovery", cls: "hb-ev-bio" }
      };
      parts.push(`
        <div id="encycSecHealth" class="encyc-section-card hb-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.4rem;">
            <h3 style="margin:0;color:#6ee7b7;">&#129516; Health Benefits &amp; Medical Research (${activeHealth.benefits.length})</h3>
            <span class="mono-pill" style="color:#6ee7b7;border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.12);">Evidence-Graded</span>
          </div>
          ${activeHealth.summary ? `<p style="margin:0 0 0.55rem;color:var(--text-secondary);font-size:0.84rem;line-height:1.45;">${escapeHtml(activeHealth.summary)}</p>` : ""}
          ${Array.isArray(activeHealth.compounds) && activeHealth.compounds.length ? `
            <div class="hb-compounds-row">
              ${activeHealth.compounds.map((c) => `<span class="hb-compound-chip">${escapeHtml(c)}</span>`).join("")}
            </div>
          ` : ""}
          <div class="hb-grid">
            ${activeHealth.benefits.map((b) => {
              const evKey = String(b.evidence || "lab").toLowerCase();
              const ev = evMap[evKey] || evMap.lab;
              return `
                <div class="hb-item">
                  <div class="hb-item-top">
                    <span class="hb-item-title">${escapeHtml(b.icon || "✨")} ${escapeHtml(b.title || "Researched Benefit")}</span>
                    <span class="hb-ev-pill ${ev.cls}">${escapeHtml(ev.label)}</span>
                  </div>
                  <div class="hb-item-detail">${escapeHtml(b.detail || "")}</div>
                </div>
              `;
            }).join("")}
          </div>
          ${activeHealth.safety ? `<div class="hb-safety-box"><strong>&#9888; Safety, Interactions &amp; Lookalikes:</strong> ${escapeHtml(activeHealth.safety)}</div>` : ""}
          <div class="ai-health-disclaimer" style="margin-top:0.45rem;">Educational wellness &amp; scientific research summary — <strong>NOT medical advice</strong>. Always consult a healthcare provider before using wild or supplemental products (especially if pregnant, nursing, or taking medications). Never eat any wild plant or mushroom without 100% expert identification.</div>
        </div>
      `);
    } else {
      parts.push(`
        <div id="encycSecHealth" class="encyc-section-card" style="opacity:0.9;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
            <h3 style="margin:0;">&#129516; Health Benefits &amp; Medical Research</h3>
            <span class="mono-pill">No Built-In Profile</span>
          </div>
          <p style="margin:0.35rem 0 0;color:var(--text-secondary);font-size:0.8rem;">No established human health-benefit profile is cached offline for this species yet. Many wildlife species are best admired for ecological roles — and with an AI key configured, WildSpot's dossier also checks medical/biotech research automatically.</p>
        </div>
      `);
    }

    // Full AI Dossier (Facts + Health + Scientific Theories & Mysteries)
    if (aiDossier) {
      if (aiDossier.quickFacts?.length) {
        parts.push(`
          <div class="encyc-quick-stats">
            ${aiDossier.quickFacts.map((q) => `
              <div class="encyc-stat-card">
                <div class="encyc-stat-label">${escapeHtml(q.label)}</div>
                <div class="encyc-stat-val">${escapeHtml(q.value)}</div>
              </div>
            `).join("")}
          </div>
        `);
      }

      if (aiDossier.pestStatus) {
        const ps = aiDossier.pestStatus;
        const cat = String(ps.category || "").toLowerCase();
        const pestClass = (cat === "invasive_pest" || cat === "common_pest")
          ? "pest-high"
          : (cat === "occasional" || cat === "agricultural")
            ? "pest-warn"
            : "pest-safe";
        const pestBadge = pestClass === "pest-high" ? "badge-inv" : (pestClass === "pest-warn" ? "badge-nt" : "badge-lc");
        parts.push(`
          <div class="encyc-care-card ${pestClass}">
            <div class="encyc-care-head">
              <h3>Pest / Ecological Status</h3>
              <span class="badge ${pestBadge}">${escapeHtml(ps.label || "Not a Pest")}</span>
            </div>
            ${ps.reason ? `<p style="margin:0;font-size:0.84rem;color:var(--text-secondary);line-height:1.5;">${escapeHtml(ps.reason)}</p>` : ""}
            ${ps.safeControl ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Humane &amp; Legal Control / Notes</div><div class="encyc-care-cell-val">${escapeHtml(ps.safeControl)}</div></div>` : ""}
          </div>
        `);
      }

      if (aiDossier.legalityAndPermits) {
        const lp = aiDossier.legalityAndPermits;
        const st = String(lp.status || "").toLowerCase();
        const legalClass = (st.includes("illegal") || st.includes("protected") || st.includes("prohibited"))
          ? "legal-blocked"
          : st.includes("permit")
            ? "legal-permit"
            : "legal-ok";
        const legalBadge = legalClass === "legal-blocked" ? "badge-cr" : (legalClass === "legal-permit" ? "badge-nt" : "badge-lc");
        parts.push(`
          <div class="encyc-care-card ${legalClass}">
            <div class="encyc-care-head">
              <h3>Legality &amp; Required Permits</h3>
              <span class="badge ${legalBadge}">${escapeHtml(lp.status || "Check Local Laws")}</span>
            </div>
            ${lp.summary ? `<p style="margin:0;font-size:0.84rem;color:var(--text-secondary);line-height:1.5;">${escapeHtml(lp.summary)}</p>` : ""}
            <div class="encyc-care-grid">
              ${lp.federalLaws ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Federal Laws</div><div class="encyc-care-cell-val">${escapeHtml(lp.federalLaws)}</div></div>` : ""}
              ${lp.stateAndLocalNotes ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">State &amp; Local Rules</div><div class="encyc-care-cell-val">${escapeHtml(lp.stateAndLocalNotes)}</div></div>` : ""}
            </div>
            ${Array.isArray(lp.permitsNeeded) && lp.permitsNeeded.length ? `
              <div>
                <div class="encyc-care-cell-label" style="margin-bottom:0.3rem;">Permits / Licenses Typically Required</div>
                <div class="encyc-permit-chips">${lp.permitsNeeded.map((p) => `<span class="mono-pill">${escapeHtml(p)}</span>`).join("")}</div>
              </div>
            ` : ""}
            ${lp.disclaimer ? `<div class="ai-health-disclaimer">${escapeHtml(lp.disclaimer)}</div>` : ""}
          </div>
        `);
      }

      if (aiDossier.fieldSigns) {
        const fs = aiDossier.fieldSigns;
        parts.push(`
          <div id="encycSecSigns" class="encyc-section-card" style="border-color:rgba(245,158,11,0.35);background:rgba(245,158,11,0.06);">
            <h3 style="margin:0 0 0.5rem;color:#fde68a;">Field Signs: Tracks, Droppings, Dens &amp; More</h3>
            <div class="encyc-care-grid">
              ${fs.tracks ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Tracks / Prints</div><div class="encyc-care-cell-val">${escapeHtml(fs.tracks)}</div></div>` : ""}
              ${fs.droppings ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Droppings / Scat / Pellets</div><div class="encyc-care-cell-val">${escapeHtml(fs.droppings)}</div></div>` : ""}
              ${fs.homes ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Homes / Dens / Burrows / Nests</div><div class="encyc-care-cell-val">${escapeHtml(fs.homes)}</div></div>` : ""}
              ${fs.otherSigns ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Other Clues (Sheds, Marks, Calls)</div><div class="encyc-care-cell-val">${escapeHtml(fs.otherSigns)}</div></div>` : ""}
            </div>
            <div class="sign-jump-strip">
              <span style="font-size:0.66rem;font-family:var(--font-mono);color:#fde68a;margin-right:0.15rem;">See Photos:</span>
              ${["tracks", "scat", "den", "nest", "web", "shed", "feather", "bone", "chew", "egg", "gall", "fossil"].map((k) => {
                const tm = REF_VARIANT_TABS.find((t) => t.key === k);
                return `<button type="button" class="ref-tab-btn is-sign" data-jump-sign-tab="${k}">${escapeHtml(tm?.label || k)}</button>`;
              }).join("")}
            </div>
          </div>
        `);
      }

      if (aiDossier.captiveCare) {
        const cc = aiDossier.captiveCare;
        const diffLower = String(cc.difficulty || "").toLowerCase();
        const careBadge = (cc.recommended === false || diffLower.includes("illegal") || diffLower.includes("not recommended"))
          ? "badge-cr"
          : diffLower.includes("beginner")
            ? "badge-lc"
            : diffLower.includes("intermediate")
              ? "badge-nt"
              : "badge-sign";
        parts.push(`
          <div class="encyc-care-card">
            <div class="encyc-care-head">
              <h3>Captive Care Guide${cc.recommended === false ? " (Reference / Licensed Facilities)" : ""}</h3>
              <span class="badge ${careBadge}">${escapeHtml(cc.difficulty || "Info")}</span>
            </div>
            ${cc.ethicalNote ? `<div class="ai-lookalike-tip" style="margin:0;">${escapeHtml(cc.ethicalNote)}</div>` : ""}
            <div class="encyc-care-grid">
              ${cc.enclosure ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Enclosure &amp; Space</div><div class="encyc-care-cell-val">${escapeHtml(cc.enclosure)}</div></div>` : ""}
              ${cc.temperatureAndLighting ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Temp, Lighting &amp; Humidity</div><div class="encyc-care-cell-val">${escapeHtml(cc.temperatureAndLighting)}</div></div>` : ""}
              ${cc.dietAndFeeding ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Diet &amp; Feeding</div><div class="encyc-care-cell-val">${escapeHtml(cc.dietAndFeeding)}</div></div>` : ""}
              ${cc.enrichmentAndSocial ? `<div class="encyc-care-cell"><div class="encyc-care-cell-label">Social &amp; Enrichment</div><div class="encyc-care-cell-val">${escapeHtml(cc.enrichmentAndSocial)}</div></div>` : ""}
            </div>
            ${Array.isArray(cc.commonMistakes) && cc.commonMistakes.length ? `
              <div>
                <div class="encyc-care-cell-label" style="margin-bottom:0.25rem;">Common Care Mistakes to Avoid</div>
                <ul class="encyc-bullet-list">${cc.commonMistakes.map((m) => `<li>${escapeHtml(m)}</li>`).join("")}</ul>
              </div>
            ` : ""}
          </div>
        `);
      }

      if (aiDossier.sections?.length) {
        aiDossier.sections.forEach((sec) => {
          parts.push(`
            <div class="encyc-section-card">
              <h3>${escapeHtml(sec.heading)}</h3>
              ${sec.content ? `<p>${escapeHtml(sec.content)}</p>` : ""}
              ${Array.isArray(sec.bullets) && sec.bullets.length ? `<ul class="encyc-bullet-list">${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>` : ""}
            </div>
          `);
        });
      }

      if (aiDossier.theoriesAndMysteries?.length && false) {
        // Rendered inside the unified #encycSecHistory Species History & Theories card above!
        parts.push(`
          <div class="encyc-section-card">
            <h3>Scientific Theories, Debates &amp; Open Mysteries</h3>
            <div class="encyc-theory-grid">
              ${aiDossier.theoriesAndMysteries.map((th) => `
                <div class="encyc-theory-card">
                  <div class="encyc-theory-top">
                    <div class="encyc-theory-title">${escapeHtml(th.title)}</div>
                    <span class="badge badge-sign">${escapeHtml(th.status || "Hypothesis")}</span>
                  </div>
                  <p>${escapeHtml(th.summary)}</p>
                </div>
              `).join("")}
            </div>
          </div>
        `);
      }

      if (aiDossier.surprisingFacts?.length) {
        parts.push(`
          <div class="encyc-section-card">
            <h3>Notable &amp; Surprising Facts</h3>
            <ul class="encyc-bullet-list">${aiDossier.surprisingFacts.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>
          </div>
        `);
      }

      if (aiDossier.lookAlikes?.length) {
        parts.push(`
          <div class="encyc-section-card">
            <h3>Key Look-Alikes</h3>
            <ul class="encyc-bullet-list">${aiDossier.lookAlikes.map((la) => `<li><strong>${escapeHtml(la.name)}:</strong> ${escapeHtml(la.howToDistinguish)}</li>`).join("")}</ul>
          </div>
        `);
      }

      parts.push(`<div class="ai-health-disclaimer">Extra AI deep-dive (${escapeHtml(aiDossier.model || "")}) cached locally. Scientific theories represent active research discussions and may evolve.</div>`);
    }

    // ALWAYS render rich Species History Timeline & Color-Coded Theory Archive!
    const builtInHistory = buildOfflineHistoryAndTheories(species);
    const activeHistory = aiDossier?.speciesHistory?.milestones?.length ? aiDossier.speciesHistory : builtInHistory;
    const wikiHistorySec = (fullWiki?.sections || []).find((s) => /history|evolution|fossil|phylogen|origin|extinction|reintroduc|domestica|mytholog|folklore|culture|etymolog|conservation history/i.test(s.heading));

    // Combine AI theories + offline debunked/debate myths without duplicates
    const combinedTheories = [];
    const seenTheoryTitles = new Set();
    const pushTheory = (th) => {
      if (!th || !th.title) return;
      const k = String(th.title).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 28);
      if (k && !seenTheoryTitles.has(k)) {
        seenTheoryTitles.add(k);
        combinedTheories.push(th);
      }
    };
    (aiDossier?.theoriesAndMysteries || []).forEach(pushTheory);
    (builtInHistory?.theories || []).forEach(pushTheory);

    parts.push(`
      <div id="encycSecHistory" class="encyc-section-card">
        <h3 style="margin:0 0 0.35rem;">&#128220; Species History, Origins &amp; Theories</h3>
        ${activeHistory?.summary ? `<p style="margin:0 0 0.55rem;color:var(--text-secondary);font-size:0.85rem;">${escapeHtml(activeHistory.summary)}</p>` : ""}
        ${wikiHistorySec?.paragraphs?.length ? `
          <div class="encyc-care-cell" style="margin-bottom:0.65rem;border-color:rgba(165,28,48,0.32);background:rgba(165,28,48,0.06);">
            <div class="encyc-care-cell-label" style="color:#fca5a5;">From Wikipedia: ${escapeHtml(wikiHistorySec.heading)}</div>
            <div class="encyc-care-cell-val" style="line-height:1.5;">${wikiHistorySec.paragraphs.slice(0, 2).map((p) => escapeHtml(p)).join("<br><br>")}</div>
          </div>
        ` : ""}
        ${activeHistory?.milestones?.length ? `
          <div class="history-timeline">
            ${activeHistory.milestones.map((m) => {
              const st = classifyTheoryStatus(m.certainty || "Widely Accepted Theory");
              return `
                <div class="history-step">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap;">
                    <span class="history-era">${escapeHtml(m.era)}</span>
                    <span class="theory-badge ${st.cls}">${escapeHtml(st.label)}</span>
                  </div>
                  <div class="history-event">${escapeHtml(m.event)}</div>
                </div>
              `;
            }).join("")}
          </div>
        ` : ""}
        <div class="theory-legend-row" aria-label="Evidence certainty legend">
          <span style="font-size:0.66rem;color:var(--text-muted);font-family:var(--font-mono);margin-right:0.15rem;">Key:</span>
          <span class="theory-badge theory-proven">&#10003; Proven Fact</span>
          <span class="theory-badge theory-widely">Widely Accepted Theory</span>
          <span class="theory-badge theory-debate">Active Debate</span>
          <span class="theory-badge theory-fringe">Less Accepted</span>
          <span class="theory-badge theory-debunked">No Longer Believed</span>
        </div>
        <div class="encyc-theory-grid">
          ${combinedTheories.map((th) => {
            const st = classifyTheoryStatus(th.status || "Widely Accepted Theory");
            return `
              <div class="encyc-theory-card ${st.cardCls}">
                <div class="encyc-theory-top">
                  <div class="encyc-theory-title">${escapeHtml(th.title)}</div>
                  <span class="theory-badge ${st.cls}">${escapeHtml(th.status || st.label)}</span>
                </div>
                <p>${escapeHtml(th.summary)}</p>
              </div>
            `;
          }).join("")}
        </div>
        <div class="ai-health-disclaimer" style="margin-top:0.5rem;">Anything not proven fact is explicitly labeled as a theory, active debate, less-accepted hypothesis, or overturned belief — scientific understanding keeps evolving as new fossils &amp; DNA studies arrive!</div>
      </div>
    `);

    // ALWAYS render instant Pest Status, Legality/Permits, Field Signs & Captive Care even WITHOUT AI!
    if (!aiDossier?.pestStatus && activePest) {
      const cat = String(activePest.category || "not_pest").toLowerCase();
      const pestClass = (cat === "invasive_pest" || cat === "common_pest") ? "pest-high" : (cat === "occasional" || cat === "agricultural" ? "pest-warn" : "pest-safe");
      const pestBadge = pestClass === "pest-high" ? "badge-inv" : (pestClass === "pest-warn" ? "badge-nt" : "badge-lc");
      parts.push(`
        <div id="encycSecLegal" class="encyc-care-card ${pestClass}">
          <div class="encyc-care-head">
            <h3>Pest / Ecological Status</h3>
            <span class="badge ${pestBadge}">${escapeHtml(activePest.label)}</span>
          </div>
          <p style="margin:0;font-size:0.84rem;color:var(--text-secondary);line-height:1.5;">${escapeHtml(activePest.reason)}</p>
          <div class="encyc-care-cell"><div class="encyc-care-cell-label">Humane &amp; Legal Control / Notes</div><div class="encyc-care-cell-val">${escapeHtml(activePest.safeControl)}</div></div>
        </div>
      `);
    }
    if (!aiDossier?.legalityAndPermits && activeLegal) {
      const st = String(activeLegal.status || "").toLowerCase();
      const legalClass = (st.includes("illegal") || st.includes("protected") || st.includes("prohibited")) ? "legal-blocked" : (st.includes("permit") ? "legal-permit" : "legal-ok");
      const legalBadge = legalClass === "legal-blocked" ? "badge-cr" : (legalClass === "legal-permit" ? "badge-nt" : "badge-lc");
      parts.push(`
        <div class="encyc-care-card ${legalClass}">
          <div class="encyc-care-head">
            <h3>Legality &amp; Required Permits</h3>
            <span class="badge ${legalBadge}">${escapeHtml(activeLegal.status)}</span>
          </div>
          <p style="margin:0;font-size:0.84rem;color:var(--text-secondary);line-height:1.5;">${escapeHtml(activeLegal.summary)}</p>
          <div class="encyc-care-grid">
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">Federal Laws</div><div class="encyc-care-cell-val">${escapeHtml(activeLegal.federalLaws)}</div></div>
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">State &amp; Local Rules</div><div class="encyc-care-cell-val">${escapeHtml(activeLegal.stateAndLocalNotes)}</div></div>
          </div>
          <div class="encyc-permit-chips">${activeLegal.permitsNeeded.map((p) => `<span class="mono-pill">${escapeHtml(p)}</span>`).join("")}</div>
          <div class="ai-health-disclaimer">${escapeHtml(activeLegal.disclaimer)}</div>
        </div>
      `);
    }
    if (!aiDossier?.fieldSigns && activeFieldSigns) {
      parts.push(`
        <div id="encycSecSigns" class="encyc-section-card" style="border-color:rgba(245,158,11,0.35);background:rgba(245,158,11,0.06);">
          <h3 style="margin:0 0 0.5rem;color:#fde68a;">Field Signs: Tracks, Droppings, Dens &amp; More</h3>
          <div class="encyc-care-grid">
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">Tracks / Prints</div><div class="encyc-care-cell-val">${escapeHtml(activeFieldSigns.tracks)}</div></div>
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">Droppings / Scat / Pellets</div><div class="encyc-care-cell-val">${escapeHtml(activeFieldSigns.droppings)}</div></div>
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">Homes / Dens / Burrows / Nests</div><div class="encyc-care-cell-val">${escapeHtml(activeFieldSigns.homes)}</div></div>
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">Other Clues (Sheds, Marks, Calls)</div><div class="encyc-care-cell-val">${escapeHtml(activeFieldSigns.otherSigns)}</div></div>
          </div>
          <div class="sign-jump-strip">
            <span style="font-size:0.66rem;font-family:var(--font-mono);color:#fde68a;margin-right:0.15rem;">See Photos:</span>
            ${["tracks", "scat", "den", "nest", "web", "shed", "feather", "bone", "chew", "egg", "gall", "fossil"].map((k) => {
              const tm = REF_VARIANT_TABS.find((t) => t.key === k);
              return `<button type="button" class="ref-tab-btn is-sign" data-jump-sign-tab="${k}">${escapeHtml(tm?.label || k)}</button>`;
            }).join("")}
          </div>
        </div>
      `);
    }
    if (!aiDossier?.captiveCare && activeCare) {
      const careBadge = activeCare.recommended ? "badge-lc" : "badge-cr";
      parts.push(`
        <div id="encycSecCare" class="encyc-care-card">
          <div class="encyc-care-head">
            <h3>Captive Care Guide${activeCare.recommended ? "" : " (Reference / Licensed Facilities)"}</h3>
            <span class="badge ${careBadge}">${escapeHtml(activeCare.difficulty)}</span>
          </div>
          <div class="ai-lookalike-tip" style="margin:0;">${escapeHtml(activeCare.ethicalNote)}</div>
          <div class="encyc-care-grid">
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">Enclosure &amp; Space</div><div class="encyc-care-cell-val">${escapeHtml(activeCare.enclosure)}</div></div>
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">Temp, Lighting &amp; Humidity</div><div class="encyc-care-cell-val">${escapeHtml(activeCare.temperatureAndLighting)}</div></div>
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">Diet &amp; Feeding</div><div class="encyc-care-cell-val">${escapeHtml(activeCare.dietAndFeeding)}</div></div>
            <div class="encyc-care-cell"><div class="encyc-care-cell-label">Social &amp; Enrichment</div><div class="encyc-care-cell-val">${escapeHtml(activeCare.enrichmentAndSocial)}</div></div>
          </div>
          <ul class="encyc-bullet-list">${activeCare.commonMistakes.map((m) => `<li>${escapeHtml(m)}</li>`).join("")}</ul>
        </div>
      `);
    }

    // FULL WIKIPEDIA ENCYCLOPEDIA ARTICLE — every single section loaded automatically!
    const fullArticleSections = (fullWiki?.sections || []).filter((s) => s.heading !== "Overview");
    if (fullArticleSections.length) {
      parts.push(`<div id="encycSecArticle" class="encyc-section-card" style="background:rgba(165,28,48,0.08);border-color:rgba(165,28,48,0.3);padding:0.65rem 0.9rem;"><strong style="font-size:0.86rem;">&#128214; Complete Species Article (${fullArticleSections.length} sections from Wikipedia)</strong></div>`);
      fullArticleSections.forEach((sec) => {
        const headingTag = sec.level >= 3 ? "h4" : "h3";
        parts.push(`
          <div class="encyc-section-card encyc-wiki-article-card" ${sec.level >= 3 ? `style="margin-left:0.65rem;border-left:2px solid rgba(165,28,48,0.45);"` : ""}>
            <${headingTag} style="margin:0;color:${sec.level >= 3 ? "#e4e4e7" : "var(--text-primary)"};font-size:${sec.level >= 3 ? "0.92rem" : "1rem"};">${escapeHtml(sec.heading)}</${headingTag}>
            ${sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
          </div>
        `);
      });
    }

    panel.innerHTML = parts.join("");

    const genBtn = $("encycGenerateAiBtn");
    if (genBtn) {
      genBtn.addEventListener("click", async () => {
        if (!AI || !AI.getApiKey()) {
          openAiModal({ sourceMode: "standalone", hint: species.commonName });
          $("aiSettingsPanel").classList.remove("hidden");
          $("toggleAiSettingsBtn").textContent = "Hide Settings";
          setAiStatus("Paste your Gemini API key above, save it, then click Generate Complete Dossier in the Encyclopedia tab.", "warn");
          return;
        }
        if (encycAbortController) encycAbortController.abort();
        encycAbortController = new AbortController();
          renderEncyclopediaDossier(species, wikiData, inatData, aiDossier, `Compiling extra AI theories for ${species.commonName}...`, extraData);
        try {
          const dossier = await AI.generateEncyclopediaDossier({
            commonName: species.commonName,
            scientificName: species.scientificName || inatData?.taxonomy?.scientificName || "",
            taxonomy: {
              kingdom: species.kingdom || inatData?.taxonomy?.kingdom,
              phylum: species.phylum || inatData?.taxonomy?.phylum,
              taxClass: species.taxClass || inatData?.taxonomy?.taxClass,
              order: species.order || inatData?.taxonomy?.order,
              group: species.group || inatData?.taxonomy?.group,
              family: species.family || inatData?.taxonomy?.family,
              genus: species.genus || inatData?.taxonomy?.genus
            },
            location: species.locations ? Array.from(species.locations)[0] : "",
            apiKey: AI.getApiKey(),
            model: AI.getModel(),
            signal: encycAbortController.signal,
            onProgress: (msg) => renderEncyclopediaDossier(species, wikiData, inatData, aiDossier, msg, extraData)
          });
          encycCache[species.key] = dossier;
          saveEncycCache();
          renderEncyclopediaDossier(species, wikiData, inatData, dossier, "", extraData);
          showToast("AI Extras Ready", `Added full AI deep-dive for ${species.commonName}.`, "success");
        } catch (err) {
          if (err.name !== "AbortError") {
            renderEncyclopediaDossier(species, wikiData, inatData, aiDossier, `Error: ${err.message}`, extraData);
          }
        } finally {
          encycAbortController = null;
        }
      });
    }

    const logBtn = $("encycLogThisBtn");
    if (logBtn) {
      logBtn.addEventListener("click", () => {
        openLogModalWithPrefill({
          commonName: species.commonName,
          scientificName: species.scientificName || inatData?.taxonomy?.scientificName || "",
          ...(inatData?.taxonomy || {})
        }, true);
      });
    }

    // Hydrate embedded mini Range & Migration Map
    initEncycMiniMap(species, inatData?.id || null);

    // Wire one-click "See Photos" buttons inside Encyclopedia Field Signs card
    panel.querySelectorAll("[data-jump-sign-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tabKey = btn.dataset.jumpSignTab;
        const photoSec = $("encycSecPhotos");
        const targetTab = panel.querySelector(`#encycMultiPhotoGallery [data-ref-tab="${tabKey}"]`);
        if (photoSec) photoSec.scrollIntoView({ behavior: "smooth", block: "start" });
        if (targetTab) {
          targetTab.click();
          targetTab.scrollIntoView({ behavior: "nearest", inline: "center" });
        }
      });
    });

    // Hydrate multi-source Encyclopedia photo gallery (iNaturalist, GBIF, Wikipedia, Wikimedia & Openverse/Flickr)
    const encycGalleryEl = $("encycMultiPhotoGallery");
    if (encycGalleryEl) {
      mountReferenceGallery(encycGalleryEl, {
        commonName: species.commonName,
        scientificName: species.scientificName || inatData?.taxonomy?.scientificName || "",
        inatId: inatData?.id || null
      }, {
        defaultFilter: "all",
        matchedFilter: "",
        hintText: species.commonName || ""
      });
    }

    // Hydrate side-by-side Age Stage & Male/Female comparison photo cards
    hydrateEncycAgeSexPhotos(species, inatData?.id || null, panel);

    // Hydrate multi-source Wildlife Sounds Library (iNaturalist, GBIF/Xeno-canto, Wikipedia, Wikimedia)
    const encycSoundEl = $("encycSoundLibrary");
    if (encycSoundEl) {
      mountSoundLibrary(encycSoundEl, {
        commonName: species.commonName,
        scientificName: species.scientificName || inatData?.taxonomy?.scientificName || "",
        inatId: inatData?.id || null
      }, { autoLoad: true });
    }
  }

  async function initEncycMiniMap(species, knownTaxonId) {
    const container = $("encycMiniMap");
    const badge = $("encycMigBadge");
    if (!container || typeof window.L === "undefined" || !ECO) return;

    if (encycMiniMap) {
      try { encycMiniMap.remove(); } catch { /* ignore */ }
      encycMiniMap = null;
    }

    const mm = L.map(container, { center: [30.2455, -85.6483], zoom: 4 });
    encycMiniMap = mm;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 18,
      className: "dark-osm-tiles"
    }).addTo(mm);

    setTimeout(() => { if (encycMiniMap === mm) mm.invalidateSize(); }, 80);

    let taxonId = knownTaxonId;
    const bundle = ECO.fetchMultiSourceBundle
      ? await ECO.fetchMultiSourceBundle(species.scientificName, species.commonName)
      : { inat: taxonId ? { id: taxonId } : await ECO.resolveTaxonId(species.scientificName, species.commonName), gbif: null, obis: null };
    if (!taxonId) taxonId = bundle.inat?.id || null;
    const gbifKey = bundle.gbif?.key || null;
    if (encycMiniMap !== mm) return;
    if (!taxonId && !gbifKey) {
      if (badge) badge.textContent = "Range unavailable";
      return;
    }

    if (gbifKey && ECO.getGbifDensityTileUrl) {
      L.tileLayer(ECO.getGbifDensityTileUrl(gbifKey), { opacity: 0.6, maxZoom: 18 }).addTo(mm);
    }
    if (taxonId) {
      L.tileLayer(ECO.getRangeTileUrl(taxonId, "orange"), { opacity: 0.68, maxZoom: 18 }).addTo(mm);
    }

    const srcList = [];
    if (bundle.inat?.obsCount) srcList.push(`iNat ${bundle.inat.obsCount.toLocaleString()}`);
    if (bundle.gbif?.count) srcList.push(`GBIF ${bundle.gbif.count.toLocaleString()}`);
    if (bundle.obis?.count) srcList.push(`OBIS ${bundle.obis.count.toLocaleString()}`);
    const srcLabel = srcList.length ? ` • ${srcList.join(" + ")}` : "";

    const mig = await ECO.computeSeasonalMigration(taxonId, undefined, { gbifKey });
    if (encycMiniMap !== mm) return;
    if (mig && mig.centroids.length) {
      const pts = mig.centroids.map((c) => [c.lat, c.lng]);
      mig.centroids.forEach((c) => {
        if (c.spreadKm > 0) {
          L.circle([c.lat, c.lng], { radius: c.spreadKm * 1000, color: c.color, weight: 1, fillColor: c.color, fillOpacity: 0.1, opacity: 0.4, interactive: false }).addTo(mm);
        }
      });
      if (pts.length >= 2) {
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          if (pts.length === 2 && i === 1) continue;
          const curve = ECO.buildSmoothCurve ? ECO.buildSmoothCurve(a[0], a[1], b[0], b[1], 16) : [a, b];
          L.polyline(curve, { color: mig.centroids[i]?.color || "#38bdf8", weight: 2.3, dashArray: "6 5", opacity: 0.92 }).addTo(mm);
        }
      }
      mig.centroids.forEach((c) => {
        const icon = L.divIcon({
          className: "",
          html: `<div class="season-marker-dot" style="background:${c.color};width:22px;height:22px;font-size:0.6rem;">${c.short}</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11]
        });
        L.marker([c.lat, c.lng], { icon }).bindPopup(`${escapeHtml(c.label)} (${escapeHtml(c.sourceSummary || `${c.totalResults.toLocaleString()} records`)})`).addTo(mm);
      });
      if (pts.length >= 1) mm.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 6 });
      if (badge) badge.textContent = `${mig.pattern} (~${mig.maxShiftMi.toLocaleString()} mi)${srcLabel}`;
    } else if (badge) {
      badge.textContent = `Global Range Active${srcLabel}`;
    }
  }

  async function openEncyclopediaSpecies(species) {
    encycActiveKey = species.key;
    renderEncyclopediaList();

    const cachedDossier = encycCache[species.key] || null;
    // Render the rich offline dossier IMMEDIATELY (zero blank wait!)
    renderEncyclopediaDossier(species, null, null, cachedDossier, "Loading complete Wikipedia article, GBIF profile & iNaturalist data...");

    const sciQuery = species.scientificName || "";
    const sciParts = sciQuery.trim().split(/\s+/);
    const parentBinomial = sciParts.length >= 3 ? `${sciParts[0]} ${sciParts[1]}` : "";
    const [wikiBySci, inatData, gbifProfile] = await Promise.all([
      sciQuery ? fetchWikiSummary(sciQuery) : Promise.resolve(null),
      fetchInatEncycMeta(sciQuery || species.commonName),
      fetchGbifSpeciesProfile(sciQuery, species.commonName)
    ]);

    let wikiData = wikiBySci;
    if (!wikiData && parentBinomial) wikiData = await fetchWikiSummary(parentBinomial);
    if (!wikiData && inatData?.wikipediaUrl) {
      const slug = inatData.wikipediaUrl.split("/wiki/")[1];
      if (slug) wikiData = await fetchWikiSummary(decodeURIComponent(slug));
    }
    if (!wikiData && species.commonName) wikiData = await fetchWikiSummary(species.commonName);

    const bestWikiTitle = wikiData?.title || (inatData?.wikipediaUrl ? decodeURIComponent(inatData.wikipediaUrl.split("/wiki/")[1] || "").replace(/_/g, " ") : "") || sciQuery || species.commonName;
    const fullWiki = bestWikiTitle ? await fetchFullWikipediaArticle(bestWikiTitle) : null;
    const extraData = { fullWiki, gbifProfile };

    if (encycActiveKey !== species.key) return;
    renderEncyclopediaDossier(species, wikiData, inatData, cachedDossier, "", extraData);

    // If the user has a saved AI key AND no cached AI dossier yet, enrich quietly in the background (no click needed!)
    if (!cachedDossier && AI && AI.getApiKey()) {
      if (encycAbortController) encycAbortController.abort();
      const ac = new AbortController();
      encycAbortController = ac;
      try {
        const dossier = await AI.generateEncyclopediaDossier({
          commonName: species.commonName,
          scientificName: species.scientificName || inatData?.taxonomy?.scientificName || "",
          taxonomy: {
            kingdom: species.kingdom || inatData?.taxonomy?.kingdom,
            phylum: species.phylum || inatData?.taxonomy?.phylum,
            taxClass: species.taxClass || inatData?.taxonomy?.taxClass,
            order: species.order || inatData?.taxonomy?.order,
            group: species.group || inatData?.taxonomy?.group,
            family: species.family || inatData?.taxonomy?.family,
            genus: species.genus || inatData?.taxonomy?.genus
          },
          location: species.locations ? Array.from(species.locations)[0] : "",
          apiKey: AI.getApiKey(),
          model: AI.getModel(),
          signal: ac.signal
        });
        encycCache[species.key] = dossier;
        saveEncycCache();
        if (encycActiveKey === species.key) {
          renderEncyclopediaDossier(species, wikiData, inatData, dossier, "", extraData);
        }
      } catch {
        // Silent background enrichment — full Wikipedia + GBIF + built-in Encyclopedia already visible!
      } finally {
        if (encycAbortController === ac) encycAbortController = null;
      }
    }
  }

  function openEncyclopediaForSpeciesObject(raw) {
    if (!raw) return;
    const commonName = String(raw.commonName || raw.common_name || "Unknown Species").trim();
    const scientificName = String(raw.scientificName || raw.scientific_name || "").trim();
    const key = (scientificName || commonName).toLowerCase();
    const all = getDiscoveredSpeciesList();
    const existing = all.find((x) => x.key === key);
    const entry = existing || {
      key,
      commonName,
      scientificName,
      kingdom: raw.kingdom || "",
      phylum: raw.phylum || "",
      taxClass: raw.taxClass || raw.tax_class || "",
      order: raw.order || raw.tax_order || "",
      group: raw.group || raw.tax_group || "",
      family: raw.family || "",
      genus: raw.genus || "",
      conservation: raw.conservation || "DD",
      status: raw.status || "native",
      origin: raw.origin || "wild",
      photo: raw.photo || raw.sample_photo || "",
      count: 1,
      firstSeen: raw.datetime || raw.first_sighted_at || "",
      lastSeen: raw.datetime || raw.last_sighted_at || "",
      locations: new Set(raw.location ? [raw.location] : [])
    };
    switchPageTab("encyclopedia");
    openEncyclopediaSpecies(entry);
  }

  function openEncyclopediaForSighting(id) {
    const s = state.sightings.find((item) => item.id === id);
    if (!s) return;
    openEncyclopediaForSpeciesObject(s);
  }

  function openEncyclopediaForFriendSighting(ownerId, sightingId) {
    const row = (friendsCache.friendSightings || []).find((r) => r.user_id === ownerId && String(r.id) === String(sightingId))
      || (starredExtraFriendSightings || []).find((r) => r.user_id === ownerId && String(r.id) === String(sightingId));
    if (!row) return;
    openEncyclopediaForSpeciesObject(row);
  }

  async function openEncyclopediaBySearch() {
    const q = $("encycAnyInput").value.trim();
    if (!q) return;
    const entry = {
      key: q.toLowerCase(),
      commonName: q,
      scientificName: "",
      conservation: "DD",
      count: 0,
      locations: new Set()
    };
    switchPageTab("encyclopedia");
    openEncyclopediaSpecies(entry);
  }

  // ---------- Master Render ----------
  function renderFeedAndMap() {
    populateFeedTaxonFilters();
    const filtered = getFilteredSightings();
    renderFeed(filtered);

    populateMapFilterControls(filtered);
    const { items: mapItems, hiddenOld } = applyMapFilters(filtered);
    const hiddenBadge = $("mapHiddenOldBadge");
    if (hiddenOld > 0) {
      hiddenBadge.textContent = `${hiddenOld} older hidden`;
      hiddenBadge.classList.remove("hidden");
    } else {
      hiddenBadge.classList.add("hidden");
    }

    renderMapPins(mapItems);
  }

  // ---------- v82: Geographic Coverage (% US States/Territories & % Countries Worldwide) ----------
  let geoCoverageScope = "mine";
  const US_STATES_TERRITORIES = [
    ["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],
    ["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["FL","Florida"],["GA","Georgia"],
    ["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],
    ["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],
    ["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],
    ["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],
    ["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],
    ["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],
    ["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],
    ["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],
    ["DC","District of Columbia"],["PR","Puerto Rico"],["GU","Guam"],["VI","U.S. Virgin Islands"],
    ["AS","American Samoa"],["MP","Northern Mariana Islands"]
  ];
  const COUNTRY_ALIASES = [
    ["United States", ["united states","usa","u.s.a.","u.s."]],
    ["Canada", ["canada"]], ["Mexico", ["mexico"]], ["United Kingdom", ["united kingdom","uk","great britain","england","scotland","wales","northern ireland"]],
    ["Australia", ["australia"]], ["New Zealand", ["new zealand"]], ["Japan", ["japan"]], ["China", ["china"]],
    ["India", ["india"]], ["Brazil", ["brazil"]], ["Argentina", ["argentina"]], ["Chile", ["chile"]],
    ["Colombia", ["colombia"]], ["Peru", ["peru"]], ["Costa Rica", ["costa rica"]], ["Panama", ["panama"]],
    ["Belize", ["belize"]], ["Guatemala", ["guatemala"]], ["Honduras", ["honduras"]], ["Ecuador", ["ecuador"]],
    ["France", ["france"]], ["Germany", ["germany"]], ["Spain", ["spain"]], ["Portugal", ["portugal"]],
    ["Italy", ["italy"]], ["Switzerland", ["switzerland"]], ["Austria", ["austria"]], ["Netherlands", ["netherlands","holland"]],
    ["Belgium", ["belgium"]], ["Ireland", ["ireland"]], ["Norway", ["norway"]], ["Sweden", ["sweden"]],
    ["Finland", ["finland"]], ["Denmark", ["denmark"]], ["Iceland", ["iceland"]], ["Poland", ["poland"]],
    ["Greece", ["greece"]], ["Croatia", ["croatia"]], ["Czechia", ["czechia","czech republic"]], ["Hungary", ["hungary"]],
    ["Romania", ["romania"]], ["Turkey", ["turkey","turkiye"]], ["Egypt", ["egypt"]], ["Morocco", ["morocco"]],
    ["South Africa", ["south africa"]], ["Kenya", ["kenya"]], ["Tanzania", ["tanzania"]], ["Botswana", ["botswana"]],
    ["Namibia", ["namibia"]], ["Madagascar", ["madagascar"]], ["Nigeria", ["nigeria"]], ["Ethiopia", ["ethiopia"]],
    ["Thailand", ["thailand"]], ["Vietnam", ["vietnam"]], ["Indonesia", ["indonesia"]], ["Malaysia", ["malaysia"]],
    ["Philippines", ["philippines"]], ["Singapore", ["singapore"]], ["South Korea", ["south korea","korea"]],
    ["Taiwan", ["taiwan"]], ["Nepal", ["nepal"]], ["Sri Lanka", ["sri lanka"]], ["Pakistan", ["pakistan"]],
    ["Russia", ["russia"]], ["Ukraine", ["ukraine"]], ["Israel", ["israel"]], ["Jordan", ["jordan"]],
    ["UAE", ["united arab emirates","uae","dubai"]], ["Saudi Arabia", ["saudi arabia"]], ["Bahamas", ["bahamas"]],
    ["Jamaica", ["jamaica"]], ["Cuba", ["cuba"]], ["Dominican Republic", ["dominican republic"]], ["Barbados", ["barbados"]],
    ["Trinidad and Tobago", ["trinidad and tobago","trinidad","tobago"]], ["Fiji", ["fiji"]], ["Papua New Guinea", ["papua new guinea"]],
    ["Bolivia", ["bolivia"]], ["Paraguay", ["paraguay"]], ["Uruguay", ["uruguay"]], ["Venezuela", ["venezuela"]],
    ["Nicaragua", ["nicaragua"]], ["El Salvador", ["el salvador"]], ["Guyana", ["guyana"]], ["Suriname", ["suriname"]]
  ];

  function detectUsStateOrTerritory(locText) {
    const raw = String(locText || "").trim();
    if (!raw) return null;
    const low = raw.toLowerCase();
    // Skip clearly non-US countries unless explicitly USA/PR/GU/VI/AS/MP
    for (const [code, name] of US_STATES_TERRITORIES) {
      if (new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(raw)) return name;
      // Only match 2-letter state abbreviations when explicitly uppercase and preceded by a comma (e.g. ", FL" or ", TX, USA")
      const re = new RegExp(`,\\s*${code}(?:\\s*,|\\s+USA|\\s+U\\.S\\.|\\s+United States|\\s+\\d{5}|\\s*$)`);
      if (re.test(raw)) return name;
    }
    return null;
  }

  function detectCountryName(locText, detectedState) {
    if (detectedState) return "United States";
    const raw = String(locText || "").trim().toLowerCase();
    if (!raw) return null;
    for (const [canonical, aliases] of COUNTRY_ALIASES) {
      for (const a of aliases) {
        const esc = a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`(^|[,\\s/])${esc}([,\\s/]|$)`).test(raw)) return canonical;
      }
    }
    return null;
  }

  const REGIONAL_CACHE_KEY = "wildspot_regional_totals_v2";
  const CANONICAL_INAT_PLACES = {
    "state::florida": { id: 21, displayName: "Florida, US" },
    "state::georgia": { id: 23, displayName: "Georgia, US" },
    "state::washington": { id: 46, displayName: "Washington, US" },
    "state::texas": { id: 18, displayName: "Texas, US" },
    "state::california": { id: 14, displayName: "California, US" },
    "state::new york": { id: 48, displayName: "New York, US" },
    "state::north carolina": { id: 30, displayName: "North Carolina, US" },
    "state::alabama": { id: 19, displayName: "Alabama, US" },
    "state::puerto rico": { id: 6848, displayName: "Puerto Rico" },
    "country::united states": { id: 1, displayName: "United States" },
    "country::usa": { id: 1, displayName: "United States" }
  };
  let geoRegionMode = "state"; // "state" | "country"
  let geoSelectedRegion = ""; // e.g. "Florida" or "United States"
  let geoTotalsCache = {};
  let geoFetchSeq = 0;

  try {
    geoTotalsCache = JSON.parse(localStorage.getItem(REGIONAL_CACHE_KEY) || "{}") || {};
  } catch {
    geoTotalsCache = {};
  }
  function saveGeoTotalsCache() {
    try { localStorage.setItem(REGIONAL_CACHE_KEY, JSON.stringify(geoTotalsCache)); } catch {}
  }

  const REGIONAL_CATS = [
    { key: "snakes", label: "Snakes", icon: "🐍", taxonId: 85553, match: (s, t) => /serpentes|snake|viper|elapid|colubr|boa|python|cottonmouth|moccasin|rattlesnake|cobra|mamba|copperhead|garter|rat snake|king snake|indigo snake|racer\b|ribbon snake|water snake|hognose|coral snake/.test(t) },
    { key: "birds", label: "Birds", icon: "🦅", taxonId: 3, match: (s, t) => /aves|birds?\b/.test(t) },
    { key: "reptiles", label: "Reptiles", icon: "🦎", taxonId: 26036, match: (s, t) => /reptilia|reptiles?\b|alligator|crocodil|turtle|tortoise|snake|lizard|anole|skink|gecko/.test(t) },
    { key: "mammals", label: "Mammals", icon: "🐻", taxonId: 40151, match: (s, t) => /mammalia|mammals?\b/.test(t) },
    { key: "turtles", label: "Turtles & Tortoises", icon: "🐢", taxonId: 39532, match: (s, t) => /testudines|turtle|tortoise|terrapin/.test(t) },
    { key: "lizards", label: "Lizards", icon: "🦎", taxonId: 85552, match: (s, t) => /lacertilia|iguana|gecko|anole|skink|lizard|chameleon|monitor/.test(t) },
    { key: "amphibians", label: "Amphibians", icon: "🐸", taxonId: 20978, match: (s, t) => /amphibia|amphibian|frog|toad|salamander|newt/.test(t) },
    { key: "frogs", label: "Frogs & Toads", icon: "🐸", taxonId: 20979, match: (s, t) => /anura|frog|toad|peeper|hyla/.test(t) },
    { key: "fishes", label: "Fishes", icon: "🐟", taxonId: 47178, match: (s, t) => /actinopterygii|chondrichthyes|fishes?\b|shark|ray\b|bass\b|trout|catfish|mullet|gar\b|perch|bream|snapper|flounder/.test(t) },
    { key: "insects", label: "Insects", icon: "🐞", taxonId: 47158, match: (s, t) => /insecta|insects?\b/.test(t) },
    { key: "lepidoptera", label: "Butterflies & Moths", icon: "🦋", taxonId: 47157, match: (s, t) => /lepidoptera|butterfl|moth|monarch|swallowtail|skipper/.test(t) },
    { key: "spiders", label: "Spiders", icon: "🕷️", taxonId: 47118, match: (s, t) => /araneae|spider|widow|recluse|orb.?weaver|tarantula/.test(t) },
    { key: "mollusks", label: "Mollusks & Shells", icon: "🐚", taxonId: 47115, match: (s, t) => /mollusca|mollusk|snail|slug|clam|oyster|mussel|shell|scallop|whelk|conch|squid|octopus/.test(t) },
    { key: "plants", label: "Plants", icon: "🌿", taxonId: 47126, match: (s) => String(s.kingdom || "").toLowerCase() === "plantae" },
    { key: "fungi", label: "Fungi & Mushrooms", icon: "🍄", taxonId: 47170, match: (s) => String(s.kingdom || "").toLowerCase() === "fungi" },
    { key: "animals", label: "All Animals", icon: "🐾", taxonId: 1, match: (s) => String(s.kingdom || "").toLowerCase() === "animalia" },
    { key: "all", label: "All Life", icon: "🌍", taxonId: 0, match: () => true }
  ];

  function sightingMatchesRegion(s, regionName, mode) {
    const loc = String(s?.location || "").trim();
    if (!loc || !regionName) return false;
    const targetLow = regionName.toLowerCase();
    if (mode === "state") {
      const detected = detectUsStateOrTerritory(loc);
      if (detected && detected.toLowerCase() === targetLow) return true;
      return new RegExp(`\\b${regionName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(loc);
    }
    const detectedState = detectUsStateOrTerritory(loc);
    const detectedCountry = detectCountryName(loc, detectedState);
    if (detectedCountry && detectedCountry.toLowerCase() === targetLow) return true;
    return new RegExp(`\\b${regionName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(loc);
  }

  async function resolveInatPlaceForRegion(regionName, mode) {
    const clean = String(regionName || "").trim();
    const key = `${mode}::${clean.toLowerCase()}`;
    if (CANONICAL_INAT_PLACES[key]) return CANONICAL_INAT_PLACES[key];

    const q = encodeURIComponent(clean);
    const res = await fetch(`https://api.inaturalist.org/v1/places/autocomplete?q=${q}&per_page=20`);
    if (!res.ok) throw new Error("Could not look up that place on iNaturalist.");
    const json = await res.json();
    const list = Array.isArray(json?.results) ? json.results : [];
    if (!list.length) throw new Error(`No matching place found for "${clean}".`);

    const low = clean.toLowerCase();
    const isUsStateName = US_STATES_TERRITORIES.some(([, n]) => n.toLowerCase() === low);
    const areaOf = (p) => Number(p?.bbox_area) || 0;
    const byAreaDesc = (a, b) => areaOf(b) - areaOf(a);

    let chosen = null;
    if (mode === "state") {
      // Strictly prefer ", US" state-level matches so "Florida" picks Florida, US (21), NOT Florida, PR (7539) or Florida, UY!
      if (isUsStateName) {
        const usStateHits = list.filter((p) =>
          String(p.name || "").toLowerCase() === low &&
          /,\s*US$/i.test(String(p.display_name || "")) &&
          p.admin_level === 10
        ).sort(byAreaDesc);
        chosen = usStateHits[0] || null;
      }
      if (!chosen) {
        chosen = list.filter((p) => String(p.name || "").toLowerCase() === low && (p.admin_level === 10 || p.admin_level === 0)).sort(byAreaDesc)[0]
          || list.filter((p) => String(p.name || "").toLowerCase() === low).sort(byAreaDesc)[0]
          || list.sort(byAreaDesc)[0];
      }
    } else {
      chosen = list.filter((p) => String(p.name || "").toLowerCase() === low && p.admin_level === 0).sort(byAreaDesc)[0]
        || list.filter((p) => String(p.name || "").toLowerCase() === low).sort(byAreaDesc)[0]
        || list.filter((p) => p.admin_level === 0).sort(byAreaDesc)[0]
        || list.sort(byAreaDesc)[0];
    }

    return { id: chosen.id, displayName: chosen.display_name || chosen.name || clean };
  }

  async function loadRegionalTotalsForPlace(regionName, mode) {
    const cacheKey = `${mode}::${regionName.toLowerCase()}`;
    const cached = geoTotalsCache[cacheKey];
    const SEVEN_DAYS = 7 * 86400 * 1000;
    if (cached && cached.fetchedAt && (Date.now() - cached.fetchedAt < SEVEN_DAYS) && cached.totals) {
      return cached;
    }

    const mySeq = ++geoFetchSeq;
    const statusPill = $("geoRegionStatusPill");
    if (statusPill) statusPill.textContent = "Loading live counts...";

    try {
      const place = await resolveInatPlaceForRegion(regionName, mode);
      if (mySeq !== geoFetchSeq) return null;
      const totals = {};
      // Fetch in polite batches of 4 so iNaturalist never rate-limits us
      for (let i = 0; i < REGIONAL_CATS.length; i += 4) {
        const batch = REGIONAL_CATS.slice(i, i + 4);
        await Promise.all(batch.map(async (cat) => {
          const url = `https://api.inaturalist.org/v1/observations/species_counts?place_id=${place.id}${cat.taxonId ? `&taxon_id=${cat.taxonId}` : ""}&rank=species&per_page=1&verifiable=true`;
          try {
            const r = await fetch(url);
            if (r.ok) {
              const j = await r.json();
              totals[cat.key] = Number(j?.total_results) || 0;
            }
          } catch {}
        }));
        if (mySeq !== geoFetchSeq) return null;
        // Progressive render as batches arrive!
        geoTotalsCache[cacheKey] = { placeId: place.id, displayName: place.displayName, totals: { ...totals }, fetchedAt: Date.now() };
        renderRegionalCategoryGrid(regionName, mode, geoTotalsCache[cacheKey]);
      }
      saveGeoTotalsCache();
      if (statusPill) statusPill.textContent = "Live iNaturalist Totals";
      return geoTotalsCache[cacheKey];
    } catch (err) {
      if (mySeq === geoFetchSeq && statusPill) {
        statusPill.textContent = err?.message || "Totals unavailable offline";
      }
      return null;
    }
  }

  // ---------- v93: Tiered Regional Badges (State/Territory & Country) ----------
  function getRegionalTierThresholds(mode) {
    // Slightly easier thresholds for State/Territory & Country so badges feel rewarding!
    return mode === "country"
      ? [
          { key: "diamond", label: "Diamond", icon: "💎", pct: 100 },
          { key: "gold",    label: "Gold",    icon: "🥇", pct: 35 },
          { key: "silver",  label: "Silver",  icon: "🥈", pct: 15 },
          { key: "bronze",  label: "Bronze",  icon: "🥉", pct: 5 }
        ]
      : [
          { key: "diamond", label: "Diamond", icon: "💎", pct: 100 },
          { key: "gold",    label: "Gold",    icon: "🥇", pct: 50 },
          { key: "silver",  label: "Silver",  icon: "🥈", pct: 25 },
          { key: "bronze",  label: "Bronze",  icon: "🥉", pct: 10 }
        ];
  }

  function getRegionalBadgeStatus(pct, found, total, mode) {
    const tiers = getRegionalTierThresholds(mode);
    const earned = total > 0 ? (tiers.find((t) => pct >= t.pct) || null) : null;
    const asc = tiers.slice().reverse();
    const next = total > 0 ? (asc.find((t) => pct < t.pct) || null) : asc[0];
    const needed = next && total > 0 ? Math.max(1, Math.ceil((next.pct / 100) * total) - found) : 0;
    return { earned, next, needed };
  }

  let regTrophyRankFilter = "all";
  let regTrophyControlsBound = false;

  function computeAllEarnedRegionalBadges() {
    const earned = [];
    const previews = [];

    // Collect regions from BOTH cached iNaturalist lookups AND directly from the user's sightings
    const regionMap = new Map(); // "mode::regionKey" -> { mode, regionName, displayRegion, entry }
    Object.entries(geoTotalsCache || {}).forEach(([cacheKey, entry]) => {
      if (!entry) return;
      const [mode, ...rest] = cacheKey.split("::");
      const regionName = rest.join("::");
      if (!regionName) return;
      regionMap.set(`${mode}::${regionName.toLowerCase()}`, {
        mode,
        regionName,
        displayRegion: entry.displayName || regionName,
        entry
      });
    });
    (state.sightings || []).forEach((s) => {
      if (!countsAsWildLiving(s)) return;
      const st = detectUsStateOrTerritory(s.location);
      if (st) {
        const k = `state::${st.toLowerCase()}`;
        if (!regionMap.has(k)) regionMap.set(k, { mode: "state", regionName: st, displayRegion: st, entry: null });
      }
      const ctry = detectCountryName(s.location, st);
      if (ctry) {
        const k = `country::${ctry.toLowerCase()}`;
        if (!regionMap.has(k)) regionMap.set(k, { mode: "country", regionName: ctry, displayRegion: ctry, entry: null });
      }
    });

    const rankIcons = {
      kingdom: "🌐",
      phylum: "🦴",
      taxClass: "🧬",
      order: "🏷️",
      group: "🐾",
      family: "🌿",
      genus: "🔬"
    };

    regionMap.forEach(({ mode, regionName, displayRegion, entry }) => {
      const localWild = state.sightings.filter((s) => countsAsWildLiving(s) && sightingMatchesRegion(s, regionName, mode));
      if (!localWild.length) return;
      const seenByKey = new Map();
      localWild.forEach((s) => {
        const spKey = String(s.scientificName || s.commonName || "").trim().toLowerCase();
        if (spKey && !seenByKey.has(spKey)) seenByKey.set(spKey, s);
      });
      const uniqueLocal = Array.from(seenByKey.values());

      // 1. Broad regional categories (when live iNaturalist totals are cached)
      if (entry?.totals) {
        REGIONAL_CATS.forEach((cat) => {
          const total = Number(entry.totals[cat.key]) || 0;
          if (total <= 0) return;
          const found = uniqueLocal.filter((s) => {
            const t = `${s.commonName || ""} ${s.scientificName || ""} ${s.kingdom || ""} ${s.phylum || ""} ${s.taxClass || s.tax_class || ""} ${s.order || s.tax_order || ""} ${s.family || ""} ${s.genus || ""} ${s.group || s.tax_group || ""}`.toLowerCase();
            return cat.match(s, t);
          }).length;
          if (found <= 0) return;
          const pct = Math.min(100, (found / total) * 100);
          const st = getRegionalBadgeStatus(pct, found, total, mode);
          if (st.earned) {
            earned.push({ mode, region: displayRegion, rankKey: "category", rankLabel: "Category", cat, found, total, pct, tier: st.earned, next: st.next, needed: st.needed });
          } else if (st.next) {
            previews.push({ mode, region: displayRegion, rankKey: "category", rankLabel: "Category", cat, found, total, pct, next: st.next, needed: st.needed, ratioToNext: pct / st.next.pct });
          }
        });
      }

      // 2. ALL 7 Taxonomic Ranks (Kingdom, Phylum, Class, Order, Group, Family, Genus — wild native only!)
      const nativeLocal = uniqueLocal.filter((s) => String(s.origin || "wild").toLowerCase() === "wild" && String(s.status || "native").toLowerCase() === "native");
      const taxonBuckets = new Map();
      nativeLocal.forEach((s) => {
        TAXON_RANKS.forEach(({ key, label }) => {
          const val = String(s[key] || "").trim();
          if (!val) return;
          const bKey = `${key}::${val.toLowerCase()}`;
          if (!taxonBuckets.has(bKey)) {
            taxonBuckets.set(bKey, { rankKey: key, rankLabel: label, name: val, count: 0, sampleName: s.commonName || "", samplePhoto: s.photo || "" });
          }
          const b = taxonBuckets.get(bKey);
          b.count++;
          if (!b.samplePhoto && s.photo) b.samplePhoto = s.photo;
        });
      });

      taxonBuckets.forEach((b) => {
        const total = Math.max(b.count, Number(getApproxSpeciesTotal(b.rankKey, b.name)) || 1);
        const pct = Math.min(100, (b.count / total) * 100);
        const st = getRegionalBadgeStatus(pct, b.count, total, mode);
        const catObj = {
          key: `${b.rankKey}_${b.name.toLowerCase()}`,
          label: b.name,
          icon: rankIcons[b.rankKey] || "🏅"
        };
        if (st.earned) {
          earned.push({
            mode, region: displayRegion,
            rankKey: b.rankKey, rankLabel: b.rankLabel,
            cat: catObj, found: b.count, total, pct,
            sampleName: b.sampleName, samplePhoto: b.samplePhoto,
            tier: st.earned, next: st.next, needed: st.needed
          });
        } else if (st.next) {
          previews.push({
            mode, region: displayRegion,
            rankKey: b.rankKey, rankLabel: b.rankLabel,
            cat: catObj, found: b.count, total, pct,
            sampleName: b.sampleName, samplePhoto: b.samplePhoto,
            next: st.next, needed: st.needed, ratioToNext: pct / st.next.pct
          });
        }
      });
    });

    const tierRank = { diamond: 4, gold: 3, silver: 2, bronze: 1 };
    const rOrder = { category: 0, genus: 1, family: 2, order: 3, group: 4, taxClass: 5, phylum: 6, kingdom: 7 };
    earned.sort((a, b) => (tierRank[b.tier.key] - tierRank[a.tier.key]) || b.pct - a.pct || ((rOrder[a.rankKey] ?? 9) - (rOrder[b.rankKey] ?? 9)));
    previews.sort((a, b) => b.ratioToNext - a.ratioToNext);
    return { earned, previews };
  }

  function renderRegionalTrophiesSection() {
    const grid = $("regionalTrophyGrid");
    const pill = $("regionalTrophyCountPill");
    if (!grid) return;

    if (!regTrophyControlsBound) {
      regTrophyControlsBound = true;
      $("regTrophyScopeFilter")?.addEventListener("change", () => renderRegionalTrophiesSection());
      $("regTrophySearchInput")?.addEventListener("input", () => renderRegionalTrophiesSection());
      $("regTrophyRankTabs")?.querySelectorAll("[data-reg-rank]").forEach((btn) => {
        btn.addEventListener("click", () => {
          regTrophyRankFilter = btn.dataset.regRank || "all";
          $("regTrophyRankTabs").querySelectorAll("[data-reg-rank]").forEach((b) => b.classList.toggle("active", b === btn));
          renderRegionalTrophiesSection();
        });
      });
    }

    const { earned, previews } = computeAllEarnedRegionalBadges();
    const scopeF = $("regTrophyScopeFilter")?.value || "all";
    const q = String($("regTrophySearchInput")?.value || "").trim().toLowerCase();
    const matches = (item) => {
      if (scopeF !== "all" && item.mode !== scopeF) return false;
      if (regTrophyRankFilter !== "all" && item.rankKey !== regTrophyRankFilter) return false;
      if (q) {
        const hay = `${item.region} ${item.rankLabel} ${item.cat.label} ${item.sampleName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    };

    const filtEarned = earned.filter(matches);
    const filtPreviews = previews.filter(matches);
    if (pill) pill.textContent = `${filtEarned.length} earned${filtEarned.length !== earned.length ? ` / ${earned.length}` : ""}`;

    const cards = [];
    filtEarned.slice(0, 80).forEach((b) => {
      const thumb = b.samplePhoto
        ? `<img src="${escapeHtml(b.samplePhoto)}" alt="${escapeHtml(b.cat.label)}" style="width:46px;height:46px;border-radius:50%;object-fit:cover;border:2px solid rgba(253,224,71,0.75);" />`
        : `<div class="reg-trophy-medal">${b.tier.icon}</div>`;
      cards.push(`
        <div class="reg-trophy-card tier-${b.tier.key}">
          ${thumb}
          <span class="trophy-rank">${b.mode === "country" ? "🌍 Country" : "📍 State/Terr."} &bull; ${escapeHtml(b.rankLabel)} &bull; ${b.tier.icon} ${escapeHtml(b.tier.label)}</span>
          <div class="trophy-name">${escapeHtml(b.cat.label)}</div>
          ${b.sampleName && b.rankKey !== "category" ? `<div style="font-size:0.68rem;color:#e4e4e7;font-weight:600;">${escapeHtml(b.sampleName)}</div>` : ""}
          <div class="trophy-origin">${escapeHtml(b.region)} &bull; ${b.found}/${b.total} (${b.pct.toFixed(1)}%)</div>
          ${b.next ? `<div class="geo-cat-next">Next: ${b.next.icon} ${b.next.label} (${b.next.pct}%) — ${b.needed} more</div>` : `<div class="geo-cat-next" style="color:#fde047;">Maxed Out!</div>`}
        </div>
      `);
    });
    filtPreviews.slice(0, filtEarned.length ? 4 : 8).forEach((p) => {
      cards.push(`
        <div class="reg-trophy-card is-locked">
          <div class="reg-trophy-medal">${p.cat.icon}</div>
          <span class="trophy-rank">${p.mode === "country" ? "🌍 Country" : "📍 State/Terr."} &bull; ${escapeHtml(p.rankLabel)} &bull; Locked</span>
          <div class="trophy-name">${escapeHtml(p.cat.label)}</div>
          <div class="trophy-origin">${escapeHtml(p.region)} &bull; ${p.found}/${p.total} (${p.pct.toFixed(1)}%)</div>
          <div class="geo-cat-next">Next: ${p.next.icon} ${p.next.label} (${p.next.pct}%) — ${p.needed} more</div>
        </div>
      `);
    });
    grid.innerHTML = cards.length
      ? cards.join("")
      : `<div class="empty-state" style="grid-column:1/-1;padding:1rem;">No regional badges match this filter yet. Try switching to <strong>All</strong> or logging a wild native sighting!</div>`;
  }

  function renderRegionalCategoryGrid(regionName, mode, entry) {
    const grid = $("geoCategoryGrid");
    if (!grid) return;
    const pool = geoCoverageScope === "all"
      ? [...state.sightings, ...(friendsCache?.friendSightings || [])]
      : state.sightings;

    // Only count unique wild living species spotted INSIDE this exact region!
    const localWild = pool.filter((s) => countsAsWildLiving(s) && sightingMatchesRegion(s, regionName, mode));
    const seenByKey = new Map();
    localWild.forEach((s) => {
      const spKey = String(s.scientificName || s.commonName || "").trim().toLowerCase();
      if (!spKey) return;
      if (!seenByKey.has(spKey)) seenByKey.set(spKey, s);
    });
    const uniqueLocal = Array.from(seenByKey.values());
    const totals = entry?.totals || {};

    if ($("geoActiveRegionBanner")) $("geoActiveRegionBanner").classList.remove("hidden");
    if ($("geoActiveRegionTitle")) $("geoActiveRegionTitle").textContent = `${mode === "state" ? "📍" : "🌍"} ${entry?.displayName || regionName}`;
    if ($("geoActiveRegionMeta")) $("geoActiveRegionMeta").textContent = `${uniqueLocal.length} unique wild species logged here (${geoCoverageScope === "all" ? "You + Friends" : "You"})`;
    if ($("geoCoverageSummaryPill")) {
      const snakeTot = totals.snakes || 0;
      const snakeHave = uniqueLocal.filter((s) => {
        const t = `${s.commonName || ""} ${s.scientificName || ""} ${s.taxClass || s.tax_class || ""} ${s.order || s.tax_order || ""} ${s.family || ""} ${s.group || s.tax_group || ""}`.toLowerCase();
        return REGIONAL_CATS[0].match(s, t);
      }).length;
      $("geoCoverageSummaryPill").textContent = snakeTot > 0
        ? `${regionName}: ${snakeHave}/${snakeTot} snakes (${((snakeHave / snakeTot) * 100).toFixed(1)}%)`
        : `${regionName}: ${uniqueLocal.length} species`;
    }

    const catFilter = $("geoCatFilterSelect")?.value || "all";
    const catSort = $("geoCatSortSelect")?.value || "default";
    const GEO_CAT_GROUPS = {
      animals: new Set(["animals", "snakes", "birds", "reptiles", "mammals", "turtles", "lizards", "amphibians", "frogs", "fishes", "insects", "lepidoptera", "spiders", "mollusks"]),
      herps: new Set(["reptiles", "snakes", "turtles", "lizards", "amphibians", "frogs"]),
      warm: new Set(["birds", "mammals"]),
      bugs: new Set(["insects", "lepidoptera", "spiders"]),
      water: new Set(["fishes", "mollusks"]),
      plants: new Set(["plants"]),
      fungi: new Set(["fungi"])
    };

    const computedCats = REGIONAL_CATS
      .filter((cat) => {
        if (catFilter === "all") return true;
        if (catFilter.startsWith("cat:")) return cat.key === catFilter.slice(4);
        if (catFilter === "animals") return GEO_CAT_GROUPS.animals.has(cat.key);
        return true;
      })
      .map((cat) => {
        const found = uniqueLocal.filter((s) => {
          const t = `${s.commonName || ""} ${s.scientificName || ""} ${s.kingdom || ""} ${s.phylum || ""} ${s.taxClass || s.tax_class || ""} ${s.order || s.tax_order || ""} ${s.family || ""} ${s.genus || ""} ${s.group || s.tax_group || ""}`.toLowerCase();
          return cat.match(s, t);
        }).length;
        const total = Number(totals[cat.key]) || 0;
        const pct = total > 0 ? Math.min(100, (found / total) * 100) : 0;
        return { cat, found, total, pct };
      });

    if (catSort === "pct_desc") computedCats.sort((a, b) => b.pct - a.pct || b.found - a.found);
    else if (catSort === "pct_asc") computedCats.sort((a, b) => a.pct - b.pct || a.cat.label.localeCompare(b.cat.label));
    else if (catSort === "found_desc") computedCats.sort((a, b) => b.found - a.found || b.pct - a.pct);
    else if (catSort === "total_asc") computedCats.sort((a, b) => (a.total || 999999) - (b.total || 999999));
    else if (catSort === "alpha") computedCats.sort((a, b) => a.cat.label.localeCompare(b.cat.label));

    grid.innerHTML = computedCats.map(({ cat, found, total, pct }) => {
      const bst = getRegionalBadgeStatus(pct, found, total, mode);
      const isComplete = total > 0 && found >= total;
      const pctText = total > 0 ? (pct >= 10 || pct === 0 ? `${pct.toFixed(pct === 100 || pct === 0 ? 0 : 1)}%` : `${pct.toFixed(2)}%`) : "…";
      const tierBadge = bst.earned ? ` ${bst.earned.icon}` : "";
      const nextHint = total > 0
        ? (bst.next ? `Next: ${bst.next.icon} ${bst.next.label} ${bst.next.pct}% (${bst.needed} more)` : `💎 100% Legend!`)
        : "";
      return `
        <div class="geo-cat-card ${isComplete ? "is-complete" : ""}" title="${escapeHtml(`${found} of ${total || "?"} ${cat.label.toLowerCase()} species in ${regionName}`)}">
          <div class="geo-cat-top">
            <span class="geo-cat-name">${cat.icon} ${escapeHtml(cat.label)}${tierBadge}</span>
            <span class="geo-cat-pct">${pctText}</span>
          </div>
          <div class="taxon-bar-track" style="height:6px;margin:0.35rem 0 0;">
            <div class="taxon-bar-fill" style="width:${pct}%;background:${isComplete ? "linear-gradient(90deg,#fbbf24,#f59e0b)" : (bst.earned?.key === "gold" ? "linear-gradient(90deg,#facc15,#f97316)" : "linear-gradient(90deg,#10b981,#38bdf8)")};"></div>
          </div>
          <div class="geo-cat-count">${total > 0 ? `${found.toLocaleString()} / ${total.toLocaleString()} species` : `${found.toLocaleString()} found • loading total...`}</div>
          ${nextHint ? `<div class="geo-cat-next">${escapeHtml(nextHint)}</div>` : ""}
        </div>
      `;
    }).join("");

    // Render earned regional badges strip right above the category grid (17 Categories + ALL 7 Taxonomic Ranks!)
    const bWrap = $("geoRegionalBadgesWrap");
    if (bWrap) {
      const earnedHere = [];
      let closest = null;
      const tierRank = { diamond: 4, gold: 3, silver: 2, bronze: 1 };
      const rankIcons = { kingdom: "🌐", phylum: "🦴", taxClass: "🧬", order: "🏷️", group: "🐾", family: "🌿", genus: "🔬" };

      // 1. Broad regional categories (from live iNaturalist totals)
      REGIONAL_CATS.forEach((cat) => {
        const total = Number(totals[cat.key]) || 0;
        if (total <= 0) return;
        const found = uniqueLocal.filter((s) => {
          const t = `${s.commonName || ""} ${s.scientificName || ""} ${s.kingdom || ""} ${s.phylum || ""} ${s.taxClass || s.tax_class || ""} ${s.order || s.tax_order || ""} ${s.family || ""} ${s.genus || ""} ${s.group || s.tax_group || ""}`.toLowerCase();
          return cat.match(s, t);
        }).length;
        const pct = Math.min(100, (found / total) * 100);
        const bst = getRegionalBadgeStatus(pct, found, total, mode);
        if (bst.earned) earnedHere.push({ cat, rankLabel: "Category", found, total, pct, tier: bst.earned });
        else if (bst.next && found > 0) {
          const ratio = pct / bst.next.pct;
          if (!closest || ratio > closest.ratio) closest = { cat, needed: bst.needed, next: bst.next, ratio };
        }
      });

      // 2. ALL 7 Taxonomic Ranks (wild native species inside this exact region!)
      const nativeLocal = uniqueLocal.filter((s) => String(s.origin || "wild").toLowerCase() === "wild" && String(s.status || "native").toLowerCase() === "native");
      const taxonBuckets = new Map();
      nativeLocal.forEach((s) => {
        TAXON_RANKS.forEach(({ key, label }) => {
          const val = String(s[key] || "").trim();
          if (!val) return;
          const bKey = `${key}::${val.toLowerCase()}`;
          if (!taxonBuckets.has(bKey)) taxonBuckets.set(bKey, { rankKey: key, rankLabel: label, name: val, count: 0 });
          taxonBuckets.get(bKey).count++;
        });
      });
      taxonBuckets.forEach((b) => {
        const total = Math.max(b.count, Number(getApproxSpeciesTotal(b.rankKey, b.name)) || 1);
        const pct = Math.min(100, (b.count / total) * 100);
        const bst = getRegionalBadgeStatus(pct, b.count, total, mode);
        const catObj = { key: `${b.rankKey}_${b.name.toLowerCase()}`, label: `${b.name} (${b.rankLabel})`, icon: rankIcons[b.rankKey] || "🏅" };
        if (bst.earned) {
          earnedHere.push({ cat: catObj, rankLabel: b.rankLabel, found: b.count, total, pct, tier: bst.earned });
        } else if (bst.next && b.count > 0) {
          const ratio = pct / bst.next.pct;
          if (!closest || ratio > closest.ratio) closest = { cat: catObj, needed: bst.needed, next: bst.next, ratio };
        }
      });

      earnedHere.sort((a, b) => (tierRank[b.tier.key] - tierRank[a.tier.key]) || b.pct - a.pct || a.cat.label.localeCompare(b.cat.label));

      const tiersInfo = mode === "country" ? "Bronze 5% • Silver 15% • Gold 35% • Diamond 100%" : "Bronze 10% • Silver 25% • Gold 50% • Diamond 100%";
      if (earnedHere.length || closest) {
        bWrap.classList.remove("hidden");
        bWrap.innerHTML = `
          <div class="geo-badges-head" style="flex-wrap:wrap;gap:0.4rem;">
            <span>${mode === "country" ? "🌍 Country Badges" : "📍 State / Territory Badges"} (${earnedHere.length} earned in ${escapeHtml(entry?.displayName || regionName)})</span>
            <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
              <span class="mono-inline" style="font-size:0.62rem;color:var(--text-secondary);">${tiersInfo}</span>
              <button type="button" class="btn-ghost btn-sm" id="geoOpenTrophyCaseBtn" style="font-size:0.66rem;padding:2px 8px;">All in Trophy Case &rarr;</button>
            </div>
          </div>
          <div class="geo-badges-row" style="max-height:130px;overflow-y:auto;padding-right:4px;">
            ${earnedHere.map((b) => `<span class="reg-badge-pill tier-${b.tier.key}" title="${b.found}/${b.total} species (${b.pct.toFixed(1)}%)">${b.tier.icon} ${b.cat.icon} ${escapeHtml(b.cat.label)} &bull; ${escapeHtml(b.tier.label)} (${b.found}/${b.total} &middot; ${b.pct.toFixed(0)}%)</span>`).join("")}
            ${closest ? `<span class="mono-pill" style="font-size:0.64rem;color:#93c5fd;">Closest: ${closest.needed} more ${escapeHtml(closest.cat.label)} for ${closest.next.icon} ${closest.next.label} (${closest.next.pct}%)</span>` : ""}
          </div>
        `;
        $("geoOpenTrophyCaseBtn")?.addEventListener("click", () => {
          renderTrophyCase();
          openModal("trophyModal");
          setTimeout(() => $("regionalTrophiesSection")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
        });
      } else {
        bWrap.classList.add("hidden");
      }
    }
  }

  function renderGeographicCoverage(triggerFetch = false) {
    if (!$("geoCoveragePanel")) return;
    const pool = geoCoverageScope === "all"
      ? [...state.sightings, ...(friendsCache?.friendSightings || [])]
      : state.sightings;

    const stateCounts = new Map();
    const countryCounts = new Map();
    pool.forEach((s) => {
      const loc = s.location || "";
      const st = detectUsStateOrTerritory(loc);
      if (st) stateCounts.set(st, (stateCounts.get(st) || 0) + 1);
      const co = detectCountryName(loc, st);
      if (co) countryCounts.set(co, (countryCounts.get(co) || 0) + 1);
    });

    if ($("geoStatesSub")) $("geoStatesSub").textContent = `${stateCounts.size}/56 US States & Territories`;
    if ($("geoCountriesSub")) $("geoCountriesSub").textContent = `${countryCounts.size}/195 Countries`;

    // Build quick chips from regions present in the user's sightings for the active mode
    const activeMap = geoRegionMode === "state" ? stateCounts : countryCounts;
    const sortedRegions = Array.from(activeMap.entries()).sort((a, b) => b[1] - a[1]);
    if (!geoSelectedRegion || (sortedRegions.length && triggerFetch === "mode" && !activeMap.has(geoSelectedRegion))) {
      geoSelectedRegion = sortedRegions[0]?.[0] || (geoRegionMode === "state" ? "Florida" : "United States");
    }

    const chipRow = $("geoQuickRegionChips");
    if (chipRow) {
      const fallbackList = geoRegionMode === "state" ? ["Florida", "Texas", "California", "Puerto Rico"] : ["United States", "Canada", "Mexico", "Costa Rica"];
      const list = sortedRegions.length ? sortedRegions : fallbackList.map((n) => [n, 0]);
      chipRow.innerHTML = list.map(([name, cnt]) => {
        const active = name.toLowerCase() === geoSelectedRegion.toLowerCase();
        return `<button type="button" class="geo-region-chip ${active ? "active" : ""}" data-geo-chip="${escapeHtml(name)}">${escapeHtml(name)}${cnt ? ` (${cnt})` : ""}</button>`;
      }).join("");
      chipRow.querySelectorAll("[data-geo-chip]").forEach((btn) => {
        btn.addEventListener("click", () => {
          geoSelectedRegion = btn.dataset.geoChip;
          if ($("geoRegionInput")) $("geoRegionInput").value = geoSelectedRegion;
          renderGeographicCoverage(true);
        });
      });
    }

    const cacheKey = `${geoRegionMode}::${geoSelectedRegion.toLowerCase()}`;
    const entry = geoTotalsCache[cacheKey] || null;
    renderRegionalCategoryGrid(geoSelectedRegion, geoRegionMode, entry);
    if (triggerFetch || !entry) {
      loadRegionalTotalsForPlace(geoSelectedRegion, geoRegionMode);
    }
  }

  function renderAll() {
    const badges = computeFirstDiscoveryBadges();
    renderKPIs(badges);
    renderTaxonomySidebar();
    populateRangeSpeciesSelect();
    renderFeedAndMap();
    renderGeographicCoverage();
    const uniqueCount = getDiscoveredSpeciesList().length;
    if ($("encycSpeciesCount")) $("encycSpeciesCount").textContent = String(uniqueCount);
    updateCollectiveTabBadge();
    if (activePageTab === "encyclopedia") renderEncyclopediaList();
    if (activePageTab === "collective") renderCollectiveSpecies();
  }

  // ---------- Event Wiring ----------
  function bindEvents() {
    // Clear any stale upload spinner if Pixel/Android/iOS cancels or pauses the photo picker
    const clearStuckSpinners = () => {
      document.querySelectorAll(".is-processing").forEach((el) => el.classList.remove("is-processing"));
    };
    window.addEventListener("pageshow", clearStuckSpinners);

    // Primary page tabs (Dashboard | Encyclopedia | Collective | Friends)
    $("tabDashboardBtn").addEventListener("click", () => switchPageTab("dashboard"));
    $("tabAroundBtn")?.addEventListener("click", () => switchPageTab("around"));
    $("tabEncyclopediaBtn").addEventListener("click", () => switchPageTab("encyclopedia"));
    $("tabFoodWebBtn")?.addEventListener("click", () => switchPageTab("foodweb"));
    $("aroundRefreshBtn")?.addEventListener("click", () => loadAroundYouForecast(true));
    $("aroundApplyLocBtn")?.addEventListener("click", applyAroundLocationInput);
    $("aroundLocationInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); applyAroundLocationInput(); }
    });
    $("aroundUseGpsBtn")?.addEventListener("click", () => {
      if (!navigator.geolocation) {
        showToast("GPS Unavailable", "Browser does not support geolocation.", "warn");
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          aroundState.lat = pos.coords.latitude;
          aroundState.lng = pos.coords.longitude;
          aroundState.locationLabel = `${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`;
          if ($("aroundLocationInput")) $("aroundLocationInput").value = aroundState.locationLabel;
          reverseGeocodeCoords(aroundState.lat, aroundState.lng).then((p) => {
            if (p) {
              aroundState.locationLabel = p;
              if ($("aroundLocationInput")) $("aroundLocationInput").value = p;
              renderAroundConditionsBanner(getActiveAroundContext());
            }
          }).catch(() => {});
          await loadAroundYouForecast(true);
        },
        (err) => showToast("GPS Failed", err?.message || "Permission denied.", "warn"),
        { enableHighAccuracy: false, timeout: 9000 }
      );
    });
    $("aroundMonthSelect")?.addEventListener("change", () => loadAroundYouForecast(false));
    $("aroundTimeSelect")?.addEventListener("change", renderAroundYouSpecies);
    $("aroundWeatherSelect")?.addEventListener("change", renderAroundYouSpecies);
    $("aroundGroupSelect")?.addEventListener("change", renderAroundYouSpecies);
    $("aroundScopeTabs")?.querySelectorAll("[data-around-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("aroundScopeTabs").querySelectorAll("[data-around-scope]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        aroundState.scope = btn.dataset.aroundScope || "all";
        renderAroundYouSpecies();
      });
    });
    $("tabCollectiveBtn")?.addEventListener("click", () => switchPageTab("collective"));
    $("tabFriendsBtn")?.addEventListener("click", () => switchPageTab("friends"));
    $("collectiveRefreshBtn")?.addEventListener("click", () => loadAndRenderCollectiveTab(true));
    $("collectiveSignInBtn")?.addEventListener("click", () => { updateAuthUI(); openModal("authModal"); });
    $("collectiveSearchInput")?.addEventListener("input", renderCollectiveSpecies);
    $("collectiveGroupFilter")?.addEventListener("change", renderCollectiveSpecies);
    $("collectiveSortSelect")?.addEventListener("change", renderCollectiveSpecies);
    $("collectiveScopeTabs")?.querySelectorAll("[data-collective-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("collectiveScopeTabs").querySelectorAll("[data-collective-scope]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        collectiveScope = btn.dataset.collectiveScope || "all";
        renderCollectiveSpecies();
      });
    });
    $("collectiveRankTabs")?.querySelectorAll("[data-coll-rank]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("collectiveRankTabs").querySelectorAll("[data-coll-rank]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        collectiveRankFilter = btn.dataset.collRank || "all";
        renderCollectiveSpecies();
      });
    });
    const clearCollTaxon = () => {
      collectiveTaxonSelection = null;
      renderCollectiveSpecies();
    };
    $("collectiveTaxonClearBtn")?.addEventListener("click", clearCollTaxon);
    $("collectiveClearChipBtn")?.addEventListener("click", clearCollTaxon);
    $("friendsSignInCtaBtn")?.addEventListener("click", () => { updateAuthUI(); openModal("authModal"); });
    $("friendsShareAppOutBtn")?.addEventListener("click", shareWildSpotApp);
    $("shareAppBtn")?.addEventListener("click", shareWildSpotApp);
    $("copyFriendCodeBtn")?.addEventListener("click", copyMyFriendCode);
    $("friendsRefreshBtn")?.addEventListener("click", () => loadAndRenderFriendsTab(true));
    $("addFriendForm")?.addEventListener("submit", handleAddFriendSubmit);
    $("markNotifsReadBtn")?.addEventListener("click", handleMarkNotifsRead);
    $("toggleFriendNotifsBtn")?.addEventListener("click", () => {
      const next = localStorage.getItem(FRIEND_NOTIFS_COLLAPSED_KEY) === "1" ? "0" : "1";
      localStorage.setItem(FRIEND_NOTIFS_COLLAPSED_KEY, next);
      applyFriendNotifsCollapsedUI();
    });
    $("filterFriendSelect")?.addEventListener("change", renderFriendsSightingsOnly);
    $("toggleStarredFriendsBtn")?.addEventListener("click", () => {
      showOnlyStarredFriends = !showOnlyStarredFriends;
      $("toggleStarredFriendsBtn").classList.toggle("active", showOnlyStarredFriends);
      renderFriendsSightingsOnly();
    });
    $("openCreateChallengeBtn")?.addEventListener("click", openCreateChallengeModal);
    $("challengeTypeSelect")?.addEventListener("change", updateChallengeTargetInputUI);
    $("challengeForm")?.addEventListener("submit", handleCreateChallengeSubmit);
    $("chatModeDirectBtn")?.addEventListener("click", () => switchChatMode("direct"));
    $("chatModePoolBtn")?.addEventListener("click", () => switchChatMode("pool"));
    $("chatModeGroupsBtn")?.addEventListener("click", () => switchChatMode("groups"));
    $("groupChatForm")?.addEventListener("submit", handleGroupChatSubmit);
    $("deleteGroupChatBtn")?.addEventListener("click", async () => {
      const gid = $("editingGroupChatId").value.trim();
      if (!gid || !FRIENDS) return;
      try {
        await FRIENDS.deleteChatGroup(gid);
        chatGroups = chatGroups.filter((g) => g.id !== gid);
        activeGroupId = chatGroups[0]?.id || "";
        groupMessages = [];
        closeModal("groupChatModal");
        syncChatModeUI();
        renderGroupsSidebar();
        renderGroupChatThread();
        showToast("Group Deleted", "Removed selective group chat.", "info");
      } catch (err) {
        showToast("Error", err.message, "error");
      }
    });
    $("headerShareBtn")?.addEventListener("click", openShareModal);
    $("openSoundscapeBtn")?.addEventListener("click", openSoundscapeModal);
    $("soundscapePowerBtn")?.addEventListener("click", () => {
      if (!SOUNDSCAPE) return;
      try { SOUNDSCAPE.toggle(); } catch (err) { showToast("Sound Unavailable", err.message, "warn"); }
    });
    $("soundscapeTestThunderBtn")?.addEventListener("click", () => {
      if (!SOUNDSCAPE) return;
      if (!SOUNDSCAPE.getState().running) {
        SOUNDSCAPE.updatePrefs({ weather: "storm" }, true);
        SOUNDSCAPE.start();
      }
      SOUNDSCAPE.triggerThunderNow();
    });
    document.querySelectorAll("[data-fw-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        foodWebFilter = btn.dataset.fwFilter || "all";
        foodWebSelectedId = null;
        document.querySelectorAll("[data-fw-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderFoodWeb();
      });
    });
    $("copyShareUrlBtn")?.addEventListener("click", async () => {
      const url = FRIENDS?.APP_SHARE_URL || "https://simonspoe.github.io/wildspot/";
      try {
        await navigator.clipboard.writeText(url);
        showToast("Link Copied!", url, "success");
      } catch {
        showToast("WildSpot Link", url, "info", { duration: 7000 });
      }
    });
    $("shareIncludeCodeCheck")?.addEventListener("change", () => {
      updateShareMessageFromState();
      syncShareActionLinks();
    });
    $("shareMessageInput")?.addEventListener("input", syncShareActionLinks);
    $("copyFullInviteBtn")?.addEventListener("click", async () => {
      const msg = $("shareMessageInput")?.value || "";
      try {
        await navigator.clipboard.writeText(msg);
        showToast("Invite Copied!", "Paste it into any text, email, or group chat.", "success");
      } catch {
        showToast("Copy Failed", "Select the text box above and copy manually.", "warn");
      }
    });
    $("shareNativeBtn")?.addEventListener("click", async () => {
      const url = FRIENDS?.APP_SHARE_URL || "https://simonspoe.github.io/wildspot/";
      const text = $("shareMessageInput")?.value || "";
      if (navigator.share) {
        try {
          await navigator.share({ title: "WildSpot — Wildlife Tracker", text, url });
          return;
        } catch (err) {
          if (err?.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(text || url);
        showToast("Invite Copied!", "Your browser doesn't have a native share menu — paste the invite into text or email!", "info");
      } catch {
        showToast("Use Text or Email", "Tap Send by Text or Send by Email right below.", "info");
      }
    });
    $("openUpdatesBtn")?.addEventListener("click", openUpdatesModal);
    $("markUpdatesReadBtn")?.addEventListener("click", markUpdatesAllSeen);
    $("updatesFilterTabs")?.querySelectorAll("[data-updates-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        $("updatesFilterTabs").querySelectorAll("[data-updates-tab]").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        activeUpdatesTab = tab.dataset.updatesTab || "since";
        renderUpdatesModal();
      });
    });
    $("refreshChatBtn")?.addEventListener("click", () => {
      if (activeChatMode === "pool") loadPoolMessages(true);
      else if (activeChatMode === "groups") loadChatGroupsAndActive(true);
      else if (friendsCache.activeChatFriendId) openFriendChat(friendsCache.activeChatFriendId, true);
      else loadAndRenderFriendsTab(true);
    });
    $("chatComposerForm")?.addEventListener("submit", handleSendChatSubmit);
    $("encycSearchInput").addEventListener("input", renderEncyclopediaList);
    $("encycAnyBtn").addEventListener("click", openEncyclopediaBySearch);
    $("encycAnyInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        openEncyclopediaBySearch();
      }
    });

    // Header search
    const searchInput = $("globalSearchInput");
    searchInput.addEventListener("input", handleGlobalSearchInput);
    searchInput.addEventListener("focus", () => {
      if (!$("globalSearchDropdown").innerHTML.trim() || !searchInput.value.trim()) {
        renderSearchDropdown(searchInput.value, searchLocalDb(searchInput.value), [], false, false);
      } else {
        $("globalSearchDropdown").classList.remove("hidden");
        searchInput.setAttribute("aria-expanded", "true");
      }
    });
    $("globalSearchClear").addEventListener("click", () => {
      searchInput.value = "";
      $("globalSearchClear").classList.add("hidden");
      closeSearchDropdown();
      searchInput.focus();
    });
    document.addEventListener("click", (e) => {
      if (!$("globalSearchWrap").contains(e.target)) {
        closeSearchDropdown();
      }
    });

    // Header buttons
    $("openLogModalBtn").addEventListener("click", openLogModalNew);
    $("openTrophiesBtn").addEventListener("click", () => {
      renderTrophyCase();
      openModal("trophyModal");
    });
    $("sidebarTrophiesLink").addEventListener("click", () => {
      renderTrophyCase();
      openModal("trophyModal");
    });
    $("openBackupBtn").addEventListener("click", () => {
      refreshBackupStats();
      openModal("backupModal");
    });
    $("accountBtn").addEventListener("click", () => {
      updateAuthUI();
      openModal("authModal");
    });
    $("authGateSignInBtn").addEventListener("click", () => {
      updateAuthUI();
      openModal("authModal");
    });
    $("authModeTabs").querySelectorAll("[data-auth-mode]").forEach((tab) => {
      tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode));
    });
    $("authForm").addEventListener("submit", handleAuthFormSubmit);
    $("toggleAuthPwBtn").addEventListener("click", () => {
      const inp = $("authPasswordInput");
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      $("toggleAuthPwBtn").textContent = show ? "Hide" : "Show";
    });
    $("updatePasswordBtn").addEventListener("click", async () => {
      if (!CLOUD) return;
      const pw = $("newPasswordInput").value;
      if (pw.length < 6) {
        setCloudActionStatus("New password must be at least 6 characters.", "warn");
        $("newPasswordInput").focus();
        return;
      }
      const btn = $("updatePasswordBtn");
      btn.disabled = true;
      try {
        await CLOUD.updatePassword(pw);
        $("newPasswordInput").value = "";
        setCloudActionStatus("Password updated! You can now sign in with this new password on your phone and PC.", "success");
        showToast("Password Updated", "Use your new password on your phone and PC.", "success");
      } catch (err) {
        setCloudActionStatus(`Could not update password: ${err.message}`, "warn");
      } finally {
        btn.disabled = false;
      }
    });
    $("signOutBtn").addEventListener("click", handleSignOut);
    $("cloudSyncNowBtn").addEventListener("click", () => syncCloudProfile("merge"));
    $("cloudPushBtn").addEventListener("click", () => syncCloudProfile("push"));
    $("cloudPullBtn").addEventListener("click", () => syncCloudProfile("pull"));
    $("requireAuthToggle").addEventListener("change", (e) => {
      if (!CLOUD) return;
      CLOUD.setRequireAuth(e.target.checked);
      updateAuthGateVisibility();
      showToast("Profile Lock Updated", e.target.checked ? "Sign-in will be required on this device when signed out." : "Local browsing allowed when signed out.", "info");
    });
    $("installAppBtn").addEventListener("click", handleInstallButtonClick);
    $("nativeInstallBtn").addEventListener("click", triggerNativeInstall);
    $("backupStatusPill").addEventListener("click", () => {
      refreshBackupStats();
      openModal("backupModal");
    });
    $("openAlertsBtn").addEventListener("click", () => {
      state.unreadAlerts = 0;
      updateAlertBadge();
      renderAlertsModal();
      openModal("alertsModal");
    });

    // Map controls
    $("fitAllPinsBtn").addEventListener("click", () => fitMapToBounds());
    $("cancelDragPinBtn").addEventListener("click", cancelInlinePinDrag);
    $("saveDragPinBtn").addEventListener("click", saveInlinePinDrag);
    $("mapApiKeyInput").addEventListener("change", (e) => {
      try {
        localStorage.setItem(STORAGE_KEYS.mapKey, e.target.value.trim());
        showToast("Map Key Saved", "Stored locally for future custom tile providers. Default map needs no key.", "info");
      } catch {
        // ignore
      }
    });

    // Map taxonomic filters & custom deadline cutoff
    document.querySelectorAll("[data-map-rank]").forEach((sel) => {
      sel.addEventListener("change", () => {
        state.mapFilters[sel.dataset.mapRank] = sel.value;
        saveMapFilters();
        renderFeedAndMap();
        if (sel.value !== "all") fitMapToBounds();
      });
    });

    $("mapDeadlinePreset").addEventListener("change", (e) => {
      const val = e.target.value;
      state.mapFilters.deadlinePreset = val;
      if (val === "custom" && !state.mapFilters.deadlineDate) {
        const d = new Date(Date.now() - 30 * 86400000);
        const pad = (n) => String(n).padStart(2, "0");
        state.mapFilters.deadlineDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      }
      saveMapFilters();
      renderFeedAndMap();
    });

    $("mapDeadlineDate").addEventListener("change", (e) => {
      state.mapFilters.deadlinePreset = "custom";
      state.mapFilters.deadlineDate = e.target.value;
      saveMapFilters();
      renderFeedAndMap();
    });

    $("mapPinSort").addEventListener("change", (e) => {
      state.mapFilters.pinSort = e.target.value;
      saveMapFilters();
      renderFeedAndMap();
    });

    $("resetMapFiltersBtn").addEventListener("click", resetMapFilters);

    // Range Map & Migration Path overlay controls
    $("mapRangeSpeciesSelect").addEventListener("change", (e) => {
      ecoSelectedSpeciesKey = e.target.value;
      if (ecoSelectedSpeciesKey && !rangeLayerEnabled && !migrationLayerEnabled) {
        rangeLayerEnabled = true;
        migrationLayerEnabled = true;
      }
      renderEcoMapOverlays(Boolean(ecoSelectedSpeciesKey));
    });
    $("toggleRangeLayerBtn").addEventListener("click", () => {
      if (!ecoSelectedSpeciesKey) {
        const list = getDiscoveredSpeciesList();
        if (list[0]) {
          ecoSelectedSpeciesKey = list[0].key;
          $("mapRangeSpeciesSelect").value = ecoSelectedSpeciesKey;
        }
      }
      rangeLayerEnabled = !rangeLayerEnabled;
      renderEcoMapOverlays(rangeLayerEnabled);
    });
    $("toggleFriendsPinsBtn")?.addEventListener("click", () => {
      showFriendsOnMap = !showFriendsOnMap;
      $("toggleFriendsPinsBtn").classList.toggle("active", showFriendsOnMap);
      renderFeedAndMap();
    });
    $("toggleMigrationLayerBtn").addEventListener("click", () => {
      if (!ecoSelectedSpeciesKey) {
        const list = getDiscoveredSpeciesList();
        if (list[0]) {
          ecoSelectedSpeciesKey = list[0].key;
          $("mapRangeSpeciesSelect").value = ecoSelectedSpeciesKey;
        }
      }
      migrationLayerEnabled = !migrationLayerEnabled;
      renderEcoMapOverlays(migrationLayerEnabled);
    });

    // Taxonomy rank tabs
    $("taxonomyRankTabs").querySelectorAll(".rank-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $("taxonomyRankTabs").querySelectorAll(".rank-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        state.taxonomyRankTab = tab.dataset.rank;
        renderTaxonomySidebar();
      });
    });

    // Trophy rank tabs
    $("trophyRankTabs").querySelectorAll(".rank-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $("trophyRankTabs").querySelectorAll(".rank-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        state.trophyRankTab = tab.dataset.trophyRank;
        renderTrophyCase();
      });
    });

    // Feed section tabs (All | Living Animals | Animal Signs & Remains)
    $("feedSectionTabs")?.querySelectorAll("[data-feed-section]").forEach((tab) => {
      tab.addEventListener("click", () => {
        $("feedSectionTabs").querySelectorAll("[data-feed-section]").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        activeFeedSection = tab.dataset.feedSection;
        renderFeed(getFilteredSightings());
      });
    });

    // Feed view toggle
    $("viewCardsBtn").addEventListener("click", () => {
      state.viewMode = "cards";
      $("viewCardsBtn").classList.add("active");
      $("viewTableBtn").classList.remove("active");
      renderFeed(getFilteredSightings());
    });
    $("viewTableBtn").addEventListener("click", () => {
      state.viewMode = "table";
      $("viewTableBtn").classList.add("active");
      $("viewCardsBtn").classList.remove("active");
      renderFeed(getFilteredSightings());
    });

    // Feed toolbar filters
    $("feedSearchInput").addEventListener("input", renderFeedAndMap);
    $("filterCondition").addEventListener("change", renderFeedAndMap);
    $("filterConservation").addEventListener("change", renderFeedAndMap);
    $("filterStatus").addEventListener("change", renderFeedAndMap);
    $("filterRarity").addEventListener("change", renderFeedAndMap);
    $("feedSortSelect").addEventListener("change", renderFeedAndMap);
    FEED_RANK_CONTROLS.forEach((rc, idx) => {
      $(rc.id)?.addEventListener("change", () => {
        // When changing a higher rank, clear lower ranks so cascading options stay fresh
        for (let i = idx + 1; i < FEED_RANK_CONTROLS.length; i++) {
          const lower = $(FEED_RANK_CONTROLS[i].id);
          if (lower) lower.value = "all";
        }
        renderFeedAndMap();
      });
    });
    $("kpiPointsCard")?.addEventListener("click", () => {
      if ($("feedSortSelect")) $("feedSortSelect").value = "points_desc";
      renderFeedAndMap();
      $("sightingsFeedContainer")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("recalcRarityBtn").addEventListener("click", () => refreshAllRarityRankings(true));
    $("activeTaxonChip").addEventListener("click", () => {
      state.selectedTaxonFilter = null;
      renderTaxonomySidebar();
      renderFeedAndMap();
    });
    $("clearFiltersBtn").addEventListener("click", () => {
      $("feedSearchInput").value = "";
      $("filterCondition").value = "all";
      $("filterConservation").value = "all";
      $("filterStatus").value = "all";
      $("filterRarity").value = "all";
      $("feedSortSelect").value = "newest";
      FEED_RANK_CONTROLS.forEach((rc) => {
        const el = $(rc.id);
        if (el) el.value = "all";
      });
      state.selectedTaxonFilter = null;
      renderTaxonomySidebar();
      renderFeedAndMap();
    });

    // Sighting form submit & non-aggressive Enter/blur auto-fill
    $("sightingForm").addEventListener("submit", handleSightingSubmit);

    const commonInput = $("inputCommonName");
    const sciInput = $("inputScientificName");
    let lastEnterAt = 0;

    const handleSpeciesEnter = (source, e) => {
      if (e.key === "Enter" || e.keyCode === 13) {
        e.preventDefault();
        e.stopPropagation();
        const now = Date.now();
        if (now - lastEnterAt > 250) {
          lastEnterAt = now;
          runManualSpeciesLookup(source, true);
        }
      }
    };

    commonInput.addEventListener("keydown", (e) => handleSpeciesEnter("common", e));
    commonInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter" || e.keyCode === 13) e.preventDefault();
    });
    commonInput.addEventListener("change", () => runManualSpeciesLookup("common", false));

    sciInput.addEventListener("keydown", (e) => handleSpeciesEnter("sci", e));
    sciInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter" || e.keyCode === 13) e.preventDefault();
    });
    sciInput.addEventListener("change", () => runManualSpeciesLookup("sci", false));

    $("sightingForm").addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.keyCode === 13) && (e.target === commonInput || e.target === sciInput)) {
        e.preventDefault();
      }
    });

    // Sync condition dropdown <-> pills
    $("inputCondition").addEventListener("change", (e) => setConditionValue(e.target.value));

    // Manual override indicator on conservation dropdown
    $("inputConservation").addEventListener("change", () => {
      if (state.autoScoredRank) {
        setAutoScoredBadge("manual");
      }
    });

    // Photo upload & remove
    $("inputPhotoFile").addEventListener("change", handlePhotoUpload);
    $("gpsOnlyFileInput").addEventListener("change", handleGpsOnlyUpload);
    $("removePhotoBtn").addEventListener("click", () => {
      clearVideoPreviewState();
      setPhotoPreview("");
      $("exifStatusMsg").classList.add("hidden");
    });
    $("logRecordSoundBtn")?.addEventListener("click", () => toggleMicRecording("log"));
    $("logAudioFileInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) {
        if (f.size > 15 * 1024 * 1024) showToast("Audio Too Large", "Max 15 MB audio clip.", "warn");
        else {
          setLogAudioBlob(f);
          showToast("Audio Attached!", `Loaded "${f.name}" as a Call / Sound sign.`, "success");
        }
      }
      e.target.value = "";
    });
    $("removeLogAudioBtn")?.addEventListener("click", clearLogAudioState);
    $("aiModePhotoBtn")?.addEventListener("click", () => switchAiMode("photo"));
    $("aiModeSoundBtn")?.addEventListener("click", () => switchAiMode("sound"));
    $("aiRecordSoundBtn")?.addEventListener("click", () => toggleMicRecording("ai"));
    $("aiAudioFileInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) {
        if (f.size > 15 * 1024 * 1024) setAiStatus("Audio file is over 15 MB — try a shorter clip.", "warn");
        else {
          setAiAudioBlob(f);
          setAiStatus(`Loaded "${f.name}"! Tap "Analyze Sound with AI" to identify the animal.`, "success");
        }
      }
      e.target.value = "";
    });
    $("clearAiAudioBtn")?.addEventListener("click", clearAiAudioState);

    // Exact GPS coordinates & interactive pin picker
    $("togglePinPickerBtn").addEventListener("click", () => {
      if ($("pinPickerWrap").classList.contains("hidden")) showPinPicker();
      else hidePinPicker();
    });
    $("useMyGpsBtn").addEventListener("click", useDeviceGps);
    $("clearCoordsBtn").addEventListener("click", () => clearFormCoords(true));
    const handleSmartCoordPaste = (rawValue) => {
      const parsed = parseCoordsString(rawValue);
      if (parsed) {
        setFormCoords(parsed[0], parsed[1], "manual", true);
        showToast("Coordinates Parsed", `Set exact spot to ${parsed[0].toFixed(6)}, ${parsed[1].toFixed(6)}.`, "info");
        return true;
      }
      return false;
    };
    const onManualCoordInput = (e) => {
      if (e?.target?.value && handleSmartCoordPaste(e.target.value)) return;
      const lat = $("inputLat").value.trim();
      const lng = $("inputLng").value.trim();
      if (hasValidCoords(lat, lng)) {
        state.currentCoordSource = "manual";
        updateCoordSourceBadge();
        if (pinPickerMap) {
          setFormCoords(Number(lat), Number(lng), "manual", true);
        }
      } else {
        updateCoordSourceBadge();
      }
    };
    $("inputLat").addEventListener("change", onManualCoordInput);
    $("inputLng").addEventListener("change", onManualCoordInput);
    $("inputLat").addEventListener("paste", (e) => {
      const text = e.clipboardData?.getData("text") || "";
      if (parseCoordsString(text)) {
        e.preventDefault();
        handleSmartCoordPaste(text);
      }
    });
    $("inputLng").addEventListener("paste", (e) => {
      const text = e.clipboardData?.getData("text") || "";
      if (parseCoordsString(text)) {
        e.preventDefault();
        handleSmartCoordPaste(text);
      }
    });

    // Smart AI Identification modal events
    $("openCameraIdBtn")?.addEventListener("click", () => openCameraIdModal({ target: "standalone", mode: "instant" }));
    $("openCameraFromAiBtn")?.addEventListener("click", () => {
      const target = aiContext.sourceMode === "logForm" ? "logForm" : "aiModal";
      openCameraIdModal({ target, mode: "instant" });
    });
    $("openCameraFromLogBtn")?.addEventListener("click", () => {
      openCameraIdModal({ target: "logForm", mode: "instant" });
    });
    $("cameraShutterBtn")?.addEventListener("click", captureCameraFrame);
    $("cameraFlipBtn")?.addEventListener("click", flipCamera);
    $("cameraFlipSideBtn")?.addEventListener("click", flipCamera);
    $("cameraTorchBtn")?.addEventListener("click", toggleCameraTorch);
    $("cameraRetryBtn")?.addEventListener("click", startCameraStream);
    $("cameraZoomSlider")?.addEventListener("input", (e) => applyCameraZoom(e.target.value));
    $("cameraModeInstantBtn")?.addEventListener("click", () => {
      cameraMode = "instant";
      syncCameraModeUI();
    });
    $("cameraModeAttachBtn")?.addEventListener("click", () => {
      cameraMode = "attach";
      syncCameraModeUI();
    });
    $("cameraModeVideoBtn")?.addEventListener("click", () => {
      cameraMode = "video";
      syncCameraModeUI();
    });
    $("cameraRetakeBtn")?.addEventListener("click", hideCameraReview);
    $("cameraReviewSaveBtn")?.addEventListener("click", async () => {
      const url = cameraPendingReviewDataUrl;
      hideCameraReview();
      cameraMode = "attach";
      await handleCameraCapturedDataUrl(url, "Camera photo");
    });
    $("cameraReviewIdBtn")?.addEventListener("click", async () => {
      const url = cameraPendingReviewDataUrl;
      hideCameraReview();
      cameraMode = "instant";
      await handleCameraCapturedDataUrl(url, "Camera photo");
    });
    $("cameraStage")?.addEventListener("click", (e) => {
      if (e.target.closest("#cameraFallbackBox, #cameraReviewOverlay, button, label")) return;
      showCameraFocusRing(e.clientX, e.clientY);
    });
    $("cameraStage")?.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        cameraPinchStartDist = Math.hypot(dx, dy);
        const zs = $("cameraZoomSlider");
        cameraPinchStartZoom = zs && !$("cameraZoomWrap")?.classList.contains("hidden") ? Number(zs.value || 1) : cameraDigitalZoom;
      }
    }, { passive: true });
    $("cameraStage")?.addEventListener("touchmove", (e) => {
      if (e.touches.length === 2 && cameraPinchStartDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const scale = Math.hypot(dx, dy) / cameraPinchStartDist;
        const zs = $("cameraZoomSlider");
        if (zs && !$("cameraZoomWrap")?.classList.contains("hidden")) {
          const next = Math.max(Number(zs.min || 1), Math.min(Number(zs.max || 4), cameraPinchStartZoom * scale));
          zs.value = String(next);
          applyCameraZoom(next);
        } else {
          cameraDigitalZoom = Math.max(1, Math.min(3, cameraPinchStartZoom * scale));
          const v = $("cameraVideo");
          if (v) v.style.transform = `${v.classList.contains("is-mirrored") ? "scaleX(-1) " : ""}scale(${cameraDigitalZoom.toFixed(2)})`;
        }
      }
    }, { passive: true });
    $("cameraNativeFileInput")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      try {
        setCameraStatus("Processing photo...", "info");
        const dataUrl = await compressImageToDataUrl(file, 1024, 0.78);
        await handleCameraCapturedDataUrl(dataUrl, "Native camera photo");
      } catch (err) {
        showToast("Camera Photo Error", err?.message || "Could not process that photo.", "error");
        setCameraStatus("Camera unavailable", "warn");
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && cameraStream) {
        stopCameraStream();
      } else if (!document.hidden && !$("cameraIdModal")?.classList.contains("hidden") && !cameraStream) {
        startCameraStream();
      }
    });

    $("openAiIdBtn").addEventListener("click", () => openAiModal({ sourceMode: "standalone" }));
    $("openAiFromLogBtn").addEventListener("click", openAiModalFromLogForm);
    $("openGuideBtn")?.addEventListener("click", () => openModal("guideModal"));
    $("guideOpenAiBtn")?.addEventListener("click", () => {
      closeModal("guideModal");
      openAiModal({ sourceMode: "standalone" });
      $("aiSettingsPanel")?.classList.remove("hidden");
      if ($("toggleAiSettingsBtn")) $("toggleAiSettingsBtn").textContent = "Hide Settings";
      setTimeout(() => $("aiApiKeyInput")?.focus(), 80);
    });
    $("openAiKeyFromBannerBtn")?.addEventListener("click", () => {
      $("aiSettingsPanel")?.classList.remove("hidden");
      if ($("toggleAiSettingsBtn")) $("toggleAiSettingsBtn").textContent = "Hide Settings";
      $("aiApiKeyInput")?.focus();
    });
    $("toggleManualRefBtn")?.addEventListener("click", () => {
      const wrap = $("manualRefGalleryWrap");
      if (!wrap) return;
      const opening = wrap.classList.contains("hidden");
      if (!opening) {
        wrap.classList.add("hidden");
        return;
      }
      const commonName = $("inputCommonName").value.trim();
      const scientificName = $("inputScientificName").value.trim();
      if (!commonName && !scientificName) {
        showToast("Enter a Species First", "Type a common or scientific name (e.g. Monarch caterpillar) to browse reference photos.", "warn");
        $("inputCommonName").focus();
        return;
      }
      wrap.classList.remove("hidden");
      const cond = $("inputCondition").value || "alive";
      const matched = detectDesiredRefFilter(null, { commonName, scientificName }, commonName, cond);
      mountReferenceGallery(wrap, { commonName, scientificName }, {
        defaultFilter: matched,
        matchedFilter: matched,
        hintText: commonName,
        conditionHint: cond
      });
    });
    $("toggleManualSoundBtn")?.addEventListener("click", () => {
      const wrap = $("manualSoundGalleryWrap");
      if (!wrap) return;
      const opening = wrap.classList.contains("hidden");
      if (!opening) {
        wrap.classList.add("hidden");
        return;
      }
      const commonName = $("inputCommonName").value.trim();
      const scientificName = $("inputScientificName").value.trim();
      if (!commonName && !scientificName) {
        showToast("Enter a Species First", "Type a common or scientific name (e.g. Barred Owl) to listen to real sound examples.", "warn");
        $("inputCommonName").focus();
        return;
      }
      wrap.classList.remove("hidden");
      mountSoundLibrary(wrap, { commonName, scientificName }, { autoLoad: true });
    });
    $("toggleAiSettingsBtn").addEventListener("click", () => {
      const panel = $("aiSettingsPanel");
      const hidden = panel.classList.toggle("hidden");
      $("toggleAiSettingsBtn").textContent = hidden ? "Configure Key" : "Hide Settings";
    });
    $("saveAiKeyBtn").addEventListener("click", () => {
      if (!AI) return;
      AI.saveApiKey($("aiApiKeyInput").value);
      AI.saveModel($("aiModelSelect").value);
      updateAiKeyStatusUI();
      showToast("AI Settings Saved", AI.getApiKey() ? "Gemini Vision key saved locally." : "API key cleared.", "success");
      if (AI.getApiKey()) refreshLiveAiModels();
    });
    $("refreshAiModelsBtn").addEventListener("click", refreshLiveAiModels);
    $("clearAiKeyBtn").addEventListener("click", () => {
      if (!AI) return;
      AI.saveApiKey("");
      updateAiKeyStatusUI();
      showToast("API Key Cleared", "Switched back to No-Key Clue Search mode.", "info");
    });
    $("aiModelSelect").addEventListener("change", (e) => {
      if (AI) AI.saveModel(e.target.value);
    });
    $("aiPhotoFileInput").addEventListener("change", handleAiPhotoFileChange);
    $("clearAiPhotosBtn")?.addEventListener("click", () => {
      setAiPhoto("");
      setAiStatus("Cleared all photos. Upload, paste, or snap new angles!", "info");
    });
    const aiMultiCb = $("aiMultiSubjectToggle");
    if (aiMultiCb) {
      aiMultiCb.checked = localStorage.getItem("wildspot_ai_multi_subject_v1") === "1";
      aiMultiCb.addEventListener("change", () => {
        localStorage.setItem("wildspot_ai_multi_subject_v1", aiMultiCb.checked ? "1" : "0");
      });
    }
    $("runAiVisionBtn").addEventListener("click", () => runAiVisionAnalysis(false));
    $("runClueSearchBtn").addEventListener("click", runAiClueSearch);
    $("aiHintInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (AI && AI.getApiKey() && aiContext.photoDataUrl) runAiVisionAnalysis();
        else runAiClueSearch();
      }
    });
    $("cancelAiRunBtn").addEventListener("click", () => {
      if (aiAbortController) aiAbortController.abort();
    });

    // Backup & Restore
    $("downloadBackupBtn").addEventListener("click", downloadJsonBackup);
    $("optimizePhotosBtn")?.addEventListener("click", optimizeAllSavedPhotos);
    $("restoreBackupInput").addEventListener("change", handleRestoreBackupFile);

    // Alerts modal controls
    $("alertsMasterToggle").addEventListener("change", (e) => {
      state.alertPrefs.enabled = e.target.checked;
      saveAlertPrefs();
    });
    $("deviceNotifToggle")?.addEventListener("change", (e) => {
      setNotificationMode(e.target.checked ? "device" : "in_app");
    });
    $("notifModeGroup")?.querySelectorAll("[data-notif-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setNotificationMode(btn.dataset.notifMode));
    });
    $("openNotifSettingsFromFriendsBtn")?.addEventListener("click", () => {
      state.unreadAlerts = 0;
      updateAlertBadge();
      renderAlertsModal();
      openModal("alertsModal");
    });
    $("alertsAllOnBtn").addEventListener("click", () => {
      Object.keys(CONSERVATION_META).forEach((k) => { state.alertPrefs.rankings[k] = true; });
      saveAlertPrefs();
      renderAlertsModal();
    });
    $("alertsAllOffBtn").addEventListener("click", () => {
      Object.keys(CONSERVATION_META).forEach((k) => { state.alertPrefs.rankings[k] = false; });
      saveAlertPrefs();
      renderAlertsModal();
    });
    $("simulateAlertBtn").addEventListener("click", simulateNearbySighting);

    // Close modals via buttons or backdrop click
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });

    // Lightbox close & gallery navigation
    $("lightboxCloseBtn").addEventListener("click", () => closeModal("lightboxModal"));

    // Paste buttons + Drag-and-Drop + Global Ctrl+V Image Paste (works anywhere!)
    $("pasteAiPhotoBtn")?.addEventListener("click", async () => {
      try {
        const file = await readImageFromClipboardApi();
        await processAiPhotoFile(file, "Pasted image");
        showToast("Image Pasted!", "Ready to analyze with Smart AI ID.", "success");
      } catch (err) {
        setAiStatus(err.message || "Press Ctrl+V to paste your image.", "warn");
        showToast("Paste Tip", err.message || "Press Ctrl+V while this window is open.", "info");
      }
    });

    $("pasteLogPhotoBtn")?.addEventListener("click", async () => {
      try {
        const file = await readImageFromClipboardApi();
        await processSightingPhotoFile(file, "Pasted photo");
      } catch (err) {
        showToast("Paste Tip", err.message || "Press Ctrl+V while this window is open.", "info");
      }
    });

    const wireDropZone = (el, onFile) => {
      if (!el) return;
      el.addEventListener("dragover", (e) => {
        e.preventDefault();
        el.style.borderColor = "rgba(56,189,248,0.85)";
      });
      el.addEventListener("dragleave", () => {
        el.style.borderColor = "";
      });
      el.addEventListener("drop", async (e) => {
        e.preventDefault();
        el.style.borderColor = "";
        const file = extractImageFileFromDataTransfer(e.dataTransfer);
        if (file) await onFile(file);
      });
    };
    wireDropZone($("logPhotoDropzone"), (file) => processSightingPhotoFile(file, "Dropped photo"));
    wireDropZone($("aiPhotoDropBox"), (file) => processAiPhotoFile(file, "Dropped image"));

    document.addEventListener("paste", async (e) => {
      const file = extractImageFileFromDataTransfer(e.clipboardData);
      if (!file) return;

      // Always intercept pasted image files inside Smart AI ID or Log Sighting modal
      if (!$("aiIdModal").classList.contains("hidden")) {
        e.preventDefault();
        await processAiPhotoFile(file, "Pasted image");
        showToast("Image Pasted!", "Ready to analyze with Smart AI ID.", "success");
        return;
      }
      if (!$("logModal").classList.contains("hidden")) {
        e.preventDefault();
        await processSightingPhotoFile(file, "Pasted photo");
        return;
      }

      // If on Dashboard / Encyclopedia / Friends (not typing in a form field), open Smart AI ID directly!
      const tag = String(e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      e.preventDefault();
      openAiModal({ sourceMode: "standalone" });
      await processAiPhotoFile(file, "Pasted image");
      showToast("Image Pasted!", "Opened Smart AI ID with your pasted image.", "success");
    });
    $("lightboxPrevBtn")?.addEventListener("click", () => stepLightbox(-1));
    $("lightboxNextBtn")?.addEventListener("click", () => stepLightbox(1));
    $("lightboxModal").addEventListener("click", (e) => {
      if (e.target === $("lightboxModal")) closeModal("lightboxModal");
    });

    // Global Escape & Lightbox Arrow keys
    document.addEventListener("keydown", (e) => {
      if (!$("lightboxModal").classList.contains("hidden")) {
        if (e.key === "ArrowLeft") { stepLightbox(-1); return; }
        if (e.key === "ArrowRight") { stepLightbox(1); return; }
      }
      if (e.key !== "Escape") return;
      if (!$("lightboxModal").classList.contains("hidden")) closeModal("lightboxModal");
      else if (!$("cameraIdModal")?.classList.contains("hidden")) closeModal("cameraIdModal");
      else if (!$("challengeModal").classList.contains("hidden")) closeModal("challengeModal");
      else if (!$("authModal").classList.contains("hidden") && !(CLOUD?.getRequireAuth() && !CLOUD?.getCurrentUser())) closeModal("authModal");
      else if (!$("installModal").classList.contains("hidden")) closeModal("installModal");
      else if (!$("aiIdModal").classList.contains("hidden")) closeModal("aiIdModal");
      else if (!$("logModal").classList.contains("hidden")) closeModal("logModal");
      else if (!$("trophyModal").classList.contains("hidden")) closeModal("trophyModal");
      else if (!$("backupModal").classList.contains("hidden")) closeModal("backupModal");
      else if (!$("alertsModal").classList.contains("hidden")) closeModal("alertsModal");
      else if (!$("guideModal")?.classList.contains("hidden")) closeModal("guideModal");
      else closeSearchDropdown();
    });
  }

  // ---------- PWA Install & Offline Service Worker ----------
  let deferredInstallPrompt = null;

  function isStandaloneApp() {
    return window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone === true;
  }

  function updateInstallModalUI() {
    const title = $("installStatusTitle");
    const desc = $("installStatusDesc");
    const nativeBtn = $("nativeInstallBtn");
    if (!title || !desc || !nativeBtn) return;

    if (isStandaloneApp()) {
      title.textContent = "Already Installed";
      desc.textContent = "WildSpot is running in standalone app mode right now.";
      nativeBtn.classList.add("hidden");
    } else if (deferredInstallPrompt) {
      title.textContent = "Ready for 1-Click Install";
      desc.textContent = "Click Install Now to add WildSpot directly to your taskbar or home screen.";
      nativeBtn.classList.remove("hidden");
    } else {
      title.textContent = "Install via Browser Menu";
      desc.textContent = "Follow the quick 2-step guide below for Windows, iPhone/iPad, or Android.";
      nativeBtn.classList.add("hidden");
    }
  }

  async function triggerNativeInstall() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    updateInstallModalUI();
    if (choice?.outcome === "accepted") {
      closeModal("installModal");
      showToast("App Installed!", "WildSpot has been added to your device. Pin it to your taskbar or home screen anytime.", "success");
    }
  }

  function handleInstallButtonClick() {
    updateInstallModalUI();
    openModal("installModal");
  }

  function initPwa() {
    if (isStandaloneApp()) {
      $("installAppBtn")?.classList.add("hidden");
    }

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallModalUI();
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      $("installAppBtn")?.classList.add("hidden");
      showToast("WildSpot Installed", "You can now launch WildSpot right from your taskbar or home screen.", "success");
    });

    // ---------- Live In-App Updater (auto-detects new versions & updates in 1 tap!) ----------
    let swRegRef = null;
    let swReloading = false;
    let updateAvailableVersion = "";
    let updateToastShownFor = "";
    let updateCheckInFlight = false;

    const getLocalBuildNum = () => {
      const top = String(DATA?.APP_UPDATES?.[0]?.version || "");
      const m = top.match(/v?(\d+)/i);
      return m ? Number(m[1]) : 0;
    };

    const parseVersionNum = (raw) => {
      const m = String(raw || "").match(/v(\d+)/i);
      return m ? Number(m[1]) : 0;
    };

    const revealUpdateAvailable = (remoteLabel, { showToastNow = true } = {}) => {
      const verTag = remoteLabel || "new version";
      updateAvailableVersion = verTag;
      $("updateReadyDot")?.classList.remove("hidden");
      $("checkUpdateBtn")?.setAttribute("title", `Update Available (${verTag}) — Click to Update Now!`);
      if ($("updateBannerTitle")) {
        $("updateBannerTitle").textContent = `WildSpot Update Ready${remoteLabel ? ` (${remoteLabel})` : ""}!`;
      }
      if ($("updateBannerSub")) {
        $("updateBannerSub").textContent = "Tap Update Now to apply the latest changes — your sightings & login stay completely safe.";
      }
      $("updateAppBanner")?.classList.remove("hidden");
      const mBtn = $("modalUpdateAppBtn");
      if (mBtn) {
        mBtn.textContent = `⬆ Update Now${remoteLabel ? ` (${remoteLabel})` : ""}`;
        mBtn.classList.add("btn-primary");
        mBtn.classList.remove("btn-secondary");
      }
      if (showToastNow && updateToastShownFor !== verTag) {
        updateToastShownFor = verTag;
        showToast(
          `Update Ready${remoteLabel ? ` (${remoteLabel})` : ""}!`,
          "Tap Update Now to load the newest features without closing the app.",
          "success",
          {
            duration: 9000,
            actionLabel: "Update Now",
            onAction: () => applyAppUpdateNow()
          }
        );
      }
    };

    const applyAppUpdateNow = async () => {
      const b1 = $("applyAppUpdateBtn");
      const b2 = $("modalUpdateAppBtn");
      if (b1) { b1.disabled = true; b1.textContent = "Updating..."; }
      if (b2) { b2.disabled = true; b2.textContent = "Updating..."; }
      showToast("Updating WildSpot...", "Fetching the latest version and refreshing safely.", "info", { duration: 4000 });

      try {
        if (swRegRef && typeof swRegRef.update === "function") {
          await swRegRef.update().catch(() => {});
        }
        if (swRegRef?.waiting) {
          swRegRef.waiting.postMessage({ type: "SKIP_WAITING" });
        }
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch {}

      if (!swReloading) {
        swReloading = true;
        setTimeout(() => window.location.reload(), 250);
      }
    };

    const checkForAppUpdate = async ({ manual = false } = {}) => {
      if (updateCheckInFlight) return false;
      if (manual && updateAvailableVersion) {
        await applyAppUpdateNow();
        return true;
      }
      updateCheckInFlight = true;
      const icon = $("checkUpdateIcon");
      if (manual && icon) icon.classList.add("ws-spin");

      try {
        if (swRegRef && typeof swRegRef.update === "function") {
          await swRegRef.update().catch(() => {});
        }
        if (swRegRef?.waiting) {
          revealUpdateAvailable(updateAvailableVersion || "New", { showToastNow: true });
          return true;
        }
        const res = await fetch(`./sw.js?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const txt = await res.text();
          const m = txt.match(/CACHE_NAME\s*=\s*["'](wildspot-shell-v(\d+))["']/i);
          if (m) {
            const remoteNum = Number(m[2]);
            const localNum = getLocalBuildNum();
            if (remoteNum > localNum) {
              revealUpdateAvailable(`v${remoteNum}`, { showToastNow: true });
              return true;
            }
          }
        }
        if (manual) {
          const localLbl = DATA?.APP_UPDATES?.[0]?.version || "";
          showToast("You're Up to Date!", `WildSpot ${localLbl ? `(${localLbl}) ` : ""}is already on the latest version.`, "success", { duration: 3200 });
        }
        return false;
      } catch {
        if (manual) {
          showToast("Couldn't Check Updates", "Check your internet connection and try again.", "warn", { duration: 3500 });
        }
        return false;
      } finally {
        updateCheckInFlight = false;
        if (icon) icon.classList.remove("ws-spin");
      }
    };

    $("checkUpdateBtn")?.addEventListener("click", () => checkForAppUpdate({ manual: true }));
    $("applyAppUpdateBtn")?.addEventListener("click", () => applyAppUpdateNow());
    $("modalUpdateAppBtn")?.addEventListener("click", () => checkForAppUpdate({ manual: true }));
    $("dismissUpdateBannerBtn")?.addEventListener("click", () => {
      $("updateAppBanner")?.classList.add("hidden");
    });

    if ("serviceWorker" in navigator && (location.protocol === "http:" || location.protocol === "https:")) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || swReloading) return;
        swReloading = true;
        window.location.reload();
      });
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
        swRegRef = reg;
        if (reg.waiting) revealUpdateAvailable("", { showToastNow: true });
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              revealUpdateAvailable(updateAvailableVersion || "", { showToastNow: true });
            }
          });
        });
        // Check shortly after startup, then every 3 minutes + whenever the app returns to foreground
        setTimeout(() => checkForAppUpdate({ manual: false }), 4000);
        setInterval(() => {
          if (document.visibilityState === "visible") checkForAppUpdate({ manual: false });
        }, 3 * 60 * 1000);
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") checkForAppUpdate({ manual: false });
        });
        window.addEventListener("online", () => checkForAppUpdate({ manual: false }));
      }).catch(() => {
        setTimeout(() => checkForAppUpdate({ manual: false }), 4000);
      });
    } else {
      setTimeout(() => checkForAppUpdate({ manual: false }), 4000);
    }
  }

  // ---------- Supabase Auth & Protected Cloud Sync ----------
  let authMode = "signin"; // "signin" | "signup" | "reset"
  let prefsSyncTimer = null;
  let cloudSyncInProgress = false;

  function setAuthStatus(msg, variant = "info") {
    const el = $("authStatusBanner");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.className = `lookup-status ${variant}`;
  }

  function setCloudActionStatus(msg, variant = "info") {
    const el = $("cloudActionStatus");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.className = `lookup-status ${variant}`;
  }

  function setAuthMode(mode) {
    authMode = mode;
    $("authModeTabs").querySelectorAll("[data-auth-mode]").forEach((t) => {
      t.classList.toggle("active", t.dataset.authMode === mode);
    });
    $("authDisplayNameField").classList.toggle("hidden", mode !== "signup");
    $("authPasswordField").classList.toggle("hidden", mode === "reset");
    $("authPasswordInput").required = mode !== "reset";
    $("authPasswordInput").setAttribute("autocomplete", mode === "signup" ? "new-password" : "current-password");
    $("authSubmitBtn").textContent = mode === "signup" ? "Create Account" : (mode === "reset" ? "Send Reset Email" : "Sign In");
    setAuthStatus("");
  }

  function setSyncDotState(mode) {
    const pill = $("accountBtn");
    const badge = $("cloudSyncStateBadge");
    if (!pill) return;
    pill.classList.toggle("syncing", mode === "syncing");
    if (badge) {
      if (mode === "syncing") {
        badge.textContent = "Syncing...";
        badge.className = "badge badge-sign";
      } else if (mode === "error") {
        badge.textContent = "Offline";
        badge.className = "badge badge-nt";
      } else {
        badge.textContent = "Synced";
        badge.className = "badge badge-lc";
      }
    }
  }

  function updateAuthGateVisibility() {
    if (!CLOUD) return;
    const locked = CLOUD.getRequireAuth() && !CLOUD.getCurrentUser();
    $("authGateOverlay").classList.toggle("hidden", !locked);
  }

  function formatLastSyncLabel(iso) {
    if (!iso) return "Not yet";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "Just now";
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  function updateAuthUI() {
    if (!CLOUD) return;
    const user = CLOUD.getCurrentUser();
    const btn = $("accountBtn");
    const btnText = $("accountBtnText");

    if (user) {
      const displayName = user.user_metadata?.display_name || user.email?.split("@")[0] || "Explorer";
      const initials = displayName.slice(0, 2).toUpperCase();
      btn.classList.add("signed-in");
      btnText.textContent = displayName.length > 14 ? `${displayName.slice(0, 12)}…` : displayName;
      $("authSignedOutView").classList.add("hidden");
      $("authSignedInView").classList.remove("hidden");
      $("profileAvatar").textContent = initials;
      $("profileDisplayName").textContent = displayName;
      $("profileEmail").textContent = user.email || "";
      $("cloudLastSyncText").textContent = formatLastSyncLabel(CLOUD.getLastSync());
      $("requireAuthToggle").checked = CLOUD.getRequireAuth();
    } else {
      btn.classList.remove("signed-in", "syncing");
      btnText.textContent = "Sign In";
      $("authSignedOutView").classList.remove("hidden");
      $("authSignedInView").classList.add("hidden");
    }

    updateAuthGateVisibility();
    if (activePageTab === "friends") {
      $("friendsSignedOutCard")?.classList.toggle("hidden", Boolean(user));
      $("friendsSignedInGrid")?.classList.toggle("hidden", !user);
    }
  }

  async function cloudUpsertSightingBg(sighting) {
    if (!CLOUD || !CLOUD.getCurrentUser()) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      enqueueOfflineSighting(sighting);
      setSyncDotState("offline");
      return;
    }
    setSyncDotState("syncing");
    try {
      await CLOUD.upsertSighting(sighting);
      removeFromOfflineQueue(sighting.id);
      setSyncDotState("synced");
      $("cloudLastSyncText").textContent = formatLastSyncLabel(CLOUD.getLastSync());
    } catch {
      enqueueOfflineSighting(sighting);
      setSyncDotState("error");
    }
  }

  async function cloudDeleteSightingBg(id, videoPath = "", audioPath = "") {
    if (!CLOUD || !CLOUD.getCurrentUser()) return;
    setSyncDotState("syncing");
    try {
      await CLOUD.deleteCloudSighting(id);
      if (videoPath && typeof CLOUD.deleteSightingVideo === "function") {
        CLOUD.deleteSightingVideo(videoPath).catch(() => {});
      }
      if (audioPath && typeof CLOUD.deleteSightingVideo === "function") {
        CLOUD.deleteSightingVideo(audioPath).catch(() => {});
      }
      setSyncDotState("synced");
      $("cloudLastSyncText").textContent = formatLastSyncLabel(CLOUD.getLastSync());
    } catch {
      setSyncDotState("error");
    }
  }

  function schedulePrefsCloudSync() {
    if (!CLOUD || !CLOUD.getCurrentUser()) return;
    clearTimeout(prefsSyncTimer);
    prefsSyncTimer = setTimeout(async () => {
      try {
        const user = CLOUD.getCurrentUser();
        if (!user) return;
        await CLOUD.saveCloudPreferences({
          displayName: user.user_metadata?.display_name || "",
          alertPrefs: state.alertPrefs,
          mapFilters: state.mapFilters,
          dismissedSeeds: Array.from(getDismissedSeeds()),
          encyclopediaCache: encycCache
        });
      } catch {
        // ignore background preference sync error when offline
      }
    }, 1500);
  }

  async function syncCloudProfile(mode = "merge", silent = false) {
    if (!CLOUD || !CLOUD.getCurrentUser() || cloudSyncInProgress) return;
    cloudSyncInProgress = true;
    setSyncDotState("syncing");
    if (!silent) setCloudActionStatus("Syncing sightings, photos & settings with Supabase...", "info");

    try {
      const cloudSightings = await CLOUD.fetchCloudSightings();
      const cloudPrefs = await CLOUD.fetchCloudPreferences();

      if (mode === "push") {
        await CLOUD.upsertAllSightings(state.sightings);
        await CLOUD.saveCloudPreferences({
          displayName: CLOUD.getCurrentUser()?.user_metadata?.display_name || "",
          alertPrefs: state.alertPrefs,
          mapFilters: state.mapFilters,
          dismissedSeeds: Array.from(getDismissedSeeds()),
          encyclopediaCache: encycCache
        });
        $("cloudSightingsCount").textContent = String(state.sightings.length);
        setCloudActionStatus(`Pushed ${state.sightings.length} sightings to your cloud profile.`, "success");
      } else if (mode === "pull") {
        if (cloudPrefs) {
          if (cloudPrefs.alert_prefs && typeof cloudPrefs.alert_prefs.enabled === "boolean") {
            state.alertPrefs = cloudPrefs.alert_prefs;
            try { localStorage.setItem(STORAGE_KEYS.alertPrefs, JSON.stringify(state.alertPrefs)); } catch { /* ignore */ }
          }
          if (cloudPrefs.map_filters && Object.keys(cloudPrefs.map_filters).length) {
            state.mapFilters = { ...state.mapFilters, ...cloudPrefs.map_filters };
            try { localStorage.setItem("wildspot_map_filters_v1", JSON.stringify(state.mapFilters)); } catch { /* ignore */ }
          }
          if (Array.isArray(cloudPrefs.dismissed_seeds)) {
            try { localStorage.setItem(DISMISSED_SEEDS_KEY, JSON.stringify(cloudPrefs.dismissed_seeds)); } catch { /* ignore */ }
          }
          if (cloudPrefs.encyclopedia_cache && typeof cloudPrefs.encyclopedia_cache === "object") {
            encycCache = { ...encycCache, ...cloudPrefs.encyclopedia_cache };
            try { localStorage.setItem(ENCYC_CACHE_KEY, JSON.stringify(encycCache)); } catch { /* ignore */ }
          }
        }
        state.sightings = mergeWithPreloaded(cloudSightings);
        saveSightings(true);
        lastFittedOnce = false;
        renderAll();
        $("cloudSightingsCount").textContent = String(cloudSightings.length);
        setCloudActionStatus(`Pulled ${cloudSightings.length} sightings from your cloud profile.`, "success");
      } else {
        // Smart Merge: combine local & cloud, keeping richer record (with photo / rarity / GPS)
        if (cloudPrefs) {
          if (Array.isArray(cloudPrefs.dismissed_seeds)) {
            const mergedDismissed = new Set([...Array.from(getDismissedSeeds()), ...cloudPrefs.dismissed_seeds]);
            try { localStorage.setItem(DISMISSED_SEEDS_KEY, JSON.stringify(Array.from(mergedDismissed))); } catch { /* ignore */ }
          }
          if (cloudPrefs.encyclopedia_cache && typeof cloudPrefs.encyclopedia_cache === "object") {
            encycCache = { ...cloudPrefs.encyclopedia_cache, ...encycCache };
            try { localStorage.setItem(ENCYC_CACHE_KEY, JSON.stringify(encycCache)); } catch { /* ignore */ }
          }
          if (cloudPrefs.alert_prefs && typeof cloudPrefs.alert_prefs.enabled === "boolean") {
            state.alertPrefs = cloudPrefs.alert_prefs;
            try { localStorage.setItem(STORAGE_KEYS.alertPrefs, JSON.stringify(state.alertPrefs)); } catch { /* ignore */ }
          }
        }

        const dismissed = getDismissedSeeds();
        const cloudById = new Map();
        const byId = new Map();
        const toPush = [];

        const tsOf = (x) => {
          const t = Date.parse(x?.updatedAt || x?.updated_at || "");
          return Number.isFinite(t) ? t : 0;
        };
        const richnessOf = (x) => (x.photo ? 4 : 0) + (hasValidCoords(x.lat, x.lng) ? 2 : 0) + (x.rarity ? 1 : 0);

        cloudSightings.forEach((s) => {
          if (dismissed.has(s.id)) return;
          const norm = normalizeSighting(s);
          cloudById.set(norm.id, norm);
          byId.set(norm.id, norm);
        });

        state.sightings.forEach((raw) => {
          if (dismissed.has(raw.id)) return;
          const loc = normalizeSighting(raw);
          if (!cloudById.has(loc.id)) {
            byId.set(loc.id, loc);
            toPush.push(loc);
            return;
          }
          const cld = cloudById.get(loc.id);
          const locTs = tsOf(loc);
          const cldTs = tsOf(cld);

          // Last-write-wins by real updatedAt timestamp!
          // Never let a stale local device overwrite a newer cloud edit.
          if (locTs > cldTs + 1000) {
            byId.set(loc.id, loc);
            toPush.push(loc);
          } else if (cldTs > locTs + 1000) {
            // Preserve local photo/video/audio ONLY if cloud copy is missing them
            const merged = {
              ...cld,
              photo: cld.photo || loc.photo || "",
              videoPath: cld.videoPath || loc.videoPath || "",
              audioPath: cld.audioPath || loc.audioPath || ""
            };
            byId.set(loc.id, merged);
          } else {
            // Timestamps tied or missing -> pick richer copy, preferring CLOUD on ties!
            const winner = richnessOf(loc) > richnessOf(cld) ? loc : cld;
            byId.set(loc.id, winner);
            if (winner === loc) toPush.push(loc);
          }
        });

        const mergedList = mergeWithPreloaded(Array.from(byId.values()));
        state.sightings = mergedList;
        saveSightings(!silent);
        if (toPush.length > 0) {
          await CLOUD.upsertAllSightings(toPush);
        }
        await CLOUD.saveCloudPreferences({
          displayName: CLOUD.getCurrentUser()?.user_metadata?.display_name || "",
          alertPrefs: state.alertPrefs,
          mapFilters: state.mapFilters,
          dismissedSeeds: Array.from(getDismissedSeeds()),
          encyclopediaCache: encycCache
        });

        lastFittedOnce = false;
        renderAll();
        $("cloudSightingsCount").textContent = String(mergedList.length);
        if (!silent) {
          setCloudActionStatus(`Synced! ${mergedList.length} sightings matched across cloud & this device.`, "success");
          showToast("Cloud Synced", `${mergedList.length} sightings synced to your profile.`, "success");
        }
      }

      $("cloudLastSyncText").textContent = formatLastSyncLabel(CLOUD.getLastSync());
      setSyncDotState("synced");
    } catch (err) {
      setSyncDotState("error");
      if (!silent) setCloudActionStatus(`Sync failed: ${err.message || "Check connection."}`, "warn");
    } finally {
      cloudSyncInProgress = false;
    }
  }

  async function handleAuthFormSubmit(e) {
    e.preventDefault();
    if (!CLOUD) return;

    const email = $("authEmailInput").value.trim();
    const password = $("authPasswordInput").value;
    const displayName = $("authDisplayNameInput").value.trim();

    if (!email) {
      setAuthStatus("Please enter your email address.", "warn");
      return;
    }

    const btn = $("authSubmitBtn");
    btn.disabled = true;

    try {
      if (authMode === "reset") {
        setAuthStatus("Sending password reset link...", "info");
        await CLOUD.resetPassword(email);
        setAuthStatus("Reset email sent! Check your inbox for the password reset link.", "success");
      } else if (authMode === "signup") {
        if (password.length < 6) {
          setAuthStatus("Password must be at least 6 characters.", "warn");
          return;
        }
        setAuthStatus("Creating your WildSpot account...", "info");
        const data = await CLOUD.signUp(email, password, displayName);
        if (data?.session) {
          updateAuthUI();
          await syncCloudProfile("merge", false);
          showToast("Account Created!", "Your sightings & photos are now backed up to your cloud profile.", "success");
        } else if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setAuthStatus("That username or email already exists. Try Sign In, or pick a new username!", "warn");
          setAuthMode("signin");
        } else {
          setAuthStatus("Account created — email confirmation is still ON in Supabase. Turn off 'Confirm email' in Supabase Auth Providers to skip email completely!", "warn");
          setAuthMode("signin");
        }
      } else {
        if (!password) {
          setAuthStatus("Please enter your password.", "warn");
          return;
        }
        setAuthStatus("Signing in...", "info");
        await CLOUD.signIn(email, password);
        updateAuthUI();
        await syncCloudProfile("merge", false);
        closeModal("authModal");
      }
    } catch (err) {
      setAuthStatus(err.message || "Authentication failed.", "warn");
    } finally {
      btn.disabled = false;
    }
  }

  async function handleSignOut() {
    if (!CLOUD) return;
    if (FRIENDS) FRIENDS.unsubscribeChat();
    starredExtraFriendSightings = [];
    starredLoadedFromCloud = false;
    collectiveRows = [];
    collectiveLoadedOnce = false;
    poolMessages = [];
    unreadPoolCount = 0;
    chatGroups = [];
    activeGroupId = "";
    groupMessages = [];
    activeChatMode = "direct";
    await CLOUD.signOut();
    updateAuthUI();
    updateStarredTabCount();
    updateCollectiveTabBadge();
    if (activePageTab === "collective") loadAndRenderCollectiveTab(false);
    renderFeed(getFilteredSightings());
    showToast("Signed Out", "Signed out safely. Your local offline backup stays on this device.", "info");
  }

  // ---------- Family & Friends Social, Notifications & Challenges ----------
  let friendsCache = {
    myProfile: null,
    friends: [],
    incoming: [],
    outgoing: [],
    profileMap: {},
    friendSightings: [],
    friendScoreSightings: [],
    notifications: [],
    challenges: [],
    activeChatFriendId: "",
    chatMessages: [],
    unreadChatByFriend: {}
  };

  function setFriendsStatus(msg, variant = "info") {
    const el = $("friendsActionStatus");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.className = `lookup-status ${variant}`;
  }

  function getShareUrl() {
    return FRIENDS?.APP_SHARE_URL || "https://simonspoe.github.io/wildspot/";
  }

  function updateShareMessageFromState() {
    const url = getShareUrl();
    const code = friendsCache.myProfile?.friend_code || "";
    const includeCode = Boolean(code && $("shareIncludeCodeCheck")?.checked);
    const lines = [
      "Check out WildSpot — a free wildlife tracker app where you can log sightings, ID species with photos, explore maps & range overlays, earn badges, and share with friends!",
      "",
      `Open & install it here: ${url}`
    ];
    if (includeCode) {
      lines.push(`My Friend Code: ${code} (add me in the Friends tab!)`);
    }
    lines.push("", "Feel free to share this link with anyone else who loves wildlife!");
    if ($("shareMessageInput")) $("shareMessageInput").value = lines.join("\n");
  }

  function syncShareActionLinks() {
    const body = $("shareMessageInput")?.value || getShareUrl();
    const encBody = encodeURIComponent(body);
    const encSubj = encodeURIComponent("Join me on WildSpot — Wildlife Tracker!");
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent || "");
    const smsHref = isIos ? `sms:?&body=${encBody}` : `sms:?body=${encBody}`;
    const mailHref = `mailto:?subject=${encSubj}&body=${encBody}`;
    if ($("shareSmsLink")) $("shareSmsLink").setAttribute("href", smsHref);
    if ($("shareEmailLink")) $("shareEmailLink").setAttribute("href", mailHref);
  }

  function openShareModal() {
    const url = getShareUrl();
    if ($("shareAppUrlText")) $("shareAppUrlText").textContent = url;
    const applyCodeRow = () => {
      const code = friendsCache.myProfile?.friend_code || "";
      const row = $("shareIncludeCodeRow");
      if (row) {
        row.classList.toggle("hidden", !code);
        if (code && $("shareCodePreview")) $("shareCodePreview").textContent = code;
      }
      updateShareMessageFromState();
      syncShareActionLinks();
    };
    applyCodeRow();
    openModal("shareModal");
    if (!friendsCache.myProfile && CLOUD?.getCurrentUser?.() && FRIENDS?.ensureMyProfile) {
      FRIENDS.ensureMyProfile().then((prof) => {
        if (prof) {
          friendsCache.myProfile = prof;
          applyCodeRow();
        }
      }).catch(() => {});
    }
  }

  function shareWildSpotApp() {
    openShareModal();
  }

  async function copyMyFriendCode() {
    const code = friendsCache.myProfile?.friend_code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      showToast("Friend Code Copied", `${code} copied — send it to family & friends!`, "success");
    } catch {
      showToast("Your Friend Code", code, "info", { duration: 6000 });
    }
  }

  // ---------- Chat Mode (1-on-1 Direct | All-Friends Chat Pool | Selective Groups) ----------
  const POOL_LAST_SEEN_KEY = "wildspot_pool_last_seen_v1";
  let activeChatMode = "direct"; // "direct" | "pool" | "groups"
  let poolMessages = [];
  let unreadPoolCount = 0;
  let chatGroups = [];
  let activeGroupId = "";
  let groupMessages = [];

  function getPoolLastSeen() {
    try { return localStorage.getItem(POOL_LAST_SEEN_KEY) || ""; } catch { return ""; }
  }
  function setPoolLastSeen(iso) {
    try { localStorage.setItem(POOL_LAST_SEEN_KEY, iso || new Date().toISOString()); } catch {}
  }
  function recomputeUnreadPoolCount() {
    const myId = CLOUD?.getCurrentUser()?.id || "";
    const lastSeen = getPoolLastSeen();
    if (activePageTab === "friends" && activeChatMode === "pool") {
      unreadPoolCount = 0;
      const latest = poolMessages[poolMessages.length - 1]?.created_at;
      if (latest) setPoolLastSeen(latest);
      return;
    }
    unreadPoolCount = (poolMessages || []).filter((m) =>
      m.sender_id !== myId && (!lastSeen || String(m.created_at || "") > lastSeen)
    ).length;
  }

  function syncChatModeUI() {
    $("chatModeDirectBtn")?.classList.toggle("active", activeChatMode === "direct");
    $("chatModePoolBtn")?.classList.toggle("active", activeChatMode === "pool");
    $("chatModeGroupsBtn")?.classList.toggle("active", activeChatMode === "groups");
    $("friendsChatLayout")?.classList.toggle("is-pool-mode", activeChatMode === "pool");
    if ($("chatGroupsCountPill")) $("chatGroupsCountPill").textContent = String((chatGroups || []).length);
  }

  function switchChatMode(mode) {
    activeChatMode = mode === "pool" ? "pool" : (mode === "groups" ? "groups" : "direct");
    syncChatModeUI();
    if (activeChatMode === "pool") {
      recomputeUnreadPoolCount();
      updateFriendsTabBadge();
      renderPoolChatThread();
      loadPoolMessages(false);
    } else if (activeChatMode === "groups") {
      renderGroupsSidebar();
      renderGroupChatThread();
      loadChatGroupsAndActive(false);
    } else {
      renderChatFriendsList();
      renderChatThread();
    }
  }

  function renderGroupsSidebar() {
    const listEl = $("chatFriendsList");
    if (!listEl || activeChatMode !== "groups") return;

    const head = `
      <div class="chat-groups-sidebar-head">
        <span style="font-size:0.72rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.05em;">Your Groups</span>
        <button type="button" id="openNewGroupChatBtn" class="btn-primary btn-sm" style="padding:0.2rem 0.55rem;font-size:0.72rem;">+ New Group</button>
      </div>
    `;
    const rows = (chatGroups || []).map((g) => {
      const active = g.id === activeGroupId;
      const count = (g.memberIds || []).length;
      const init = String(g.name || "G").slice(0, 2).toUpperCase();
      return `
        <button type="button" class="chat-friend-btn ${active ? "active" : ""}" data-select-group-id="${escapeHtml(g.id)}">
          <span class="chat-friend-btn-meta">
            <span class="friend-avatar-sm" style="width:28px;height:28px;font-size:0.68rem;background:rgba(168,85,247,0.22);color:#e9d5ff;border-color:rgba(168,85,247,0.45);">${escapeHtml(init)}</span>
            <span style="min-width:0;">
              <div class="chat-friend-btn-name">${escapeHtml(g.name)}</div>
              <div class="encyc-item-sci" style="font-size:0.68rem;">${count} member${count === 1 ? "" : "s"}</div>
            </span>
          </span>
        </button>
      `;
    }).join("");

    listEl.innerHTML = `${head}${rows || `<div style="font-size:0.78rem;color:var(--text-muted);padding:0.6rem;">No selective groups yet. Click <strong>+ New Group</strong> to include only specific friends!</div>`}`;

    $("openNewGroupChatBtn")?.addEventListener("click", () => openGroupChatModal(null));
    listEl.querySelectorAll("[data-select-group-id]").forEach((btn) => {
      btn.addEventListener("click", () => openGroupChat(btn.dataset.selectGroupId, false));
    });
  }

  const poolReadsByMsg = new Map();  // msgId -> [{ user_id, read_at }]
  const groupReadsByMsg = new Map(); // msgId -> [{ user_id, read_at }]
  const lastReadToastAt = new Map(); // key -> timestamp ms

  function getDisplayNameForUserId(uid) {
    if (!uid) return "Friend";
    if (uid === CLOUD?.getCurrentUser?.()?.id) return "You";
    const p = friendsCache.profileMap?.[uid];
    if (p) return p.display_name || p.username || "Friend";
    const f = (friendsCache.friends || []).find((x) => x.otherId === uid);
    return f?.profile?.display_name || f?.profile?.username || "Friend";
  }

  function storeReadRow(chatType, row) {
    if (!row?.message_id || !row?.user_id) return false;
    const mapRef = chatType === "pool" ? poolReadsByMsg : groupReadsByMsg;
    const arr = mapRef.get(row.message_id) || [];
    const existing = arr.find((x) => x.user_id === row.user_id);
    if (existing) {
      existing.read_at = row.read_at || existing.read_at;
      return false;
    }
    arr.push({ user_id: row.user_id, read_at: row.read_at || new Date().toISOString() });
    mapRef.set(row.message_id, arr);
    return true;
  }

  function maybeNotifyReadReceipt(key, readerId, contextLabel) {
    const myId = CLOUD?.getCurrentUser?.()?.id;
    if (!readerId || readerId === myId) return;
    const now = Date.now();
    const prev = lastReadToastAt.get(key) || 0;
    if (now - prev < 30000) return; // gentle 30s throttle per conversation
    lastReadToastAt.set(key, now);
    const readerName = getDisplayNameForUserId(readerId);
    deliverAlertNotification({
      title: `✓✓ Read by ${readerName}`,
      body: contextLabel || "Your message was read.",
      toastKind: "info",
      category: "message",
      tag: `ws-read-${key}`,
      duration: 3600
    });
  }

  function buildReadReceiptHtml(mode, msg) {
    const myId = CLOUD?.getCurrentUser?.()?.id;
    if (!msg || msg.sender_id !== myId) return "";
    if (mode === "direct") {
      if (!msg.is_read) {
        return `<span class="chat-read-receipt" title="Sent — not read yet">&#10003; Sent</span>`;
      }
      const who = getDisplayNameForUserId(msg.recipient_id);
      const when = msg.read_at ? ` &bull; ${escapeHtml(formatChatTime(msg.read_at))}` : "";
      return `<span class="chat-read-receipt is-read" title="Read by ${escapeHtml(who)}${msg.read_at ? ` at ${escapeHtml(formatChatTime(msg.read_at))}` : ""}">&#10003;&#10003; Read by ${escapeHtml(who)}${when}</span>`;
    }
    const mapRef = mode === "pool" ? poolReadsByMsg : groupReadsByMsg;
    const readers = (mapRef.get(msg.id) || []).filter((r) => r.user_id && r.user_id !== myId);
    if (!readers.length) {
      return `<span class="chat-read-receipt" title="Sent — waiting for readers">&#10003; Sent</span>`;
    }
    const names = readers.map((r) => getDisplayNameForUserId(r.user_id));
    const tooltip = readers.map((r) => `${getDisplayNameForUserId(r.user_id)}${r.read_at ? ` (${formatChatTime(r.read_at)})` : ""}`).join(", ");
    const shortList = names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
    return `<span class="chat-read-receipt is-read" title="Read by: ${escapeHtml(tooltip)}">&#10003;&#10003; Read by ${escapeHtml(shortList)}</span>`;
  }

  async function syncReadsForChat(chatType, msgs) {
    if (!FRIENDS || !Array.isArray(msgs) || !msgs.length) return;
    const myId = CLOUD?.getCurrentUser?.()?.id;
    const ids = msgs.map((m) => m.id).filter(Boolean);
    const otherUnreadIds = msgs.filter((m) => m.sender_id !== myId).map((m) => m.id).filter(Boolean);
    if (otherUnreadIds.length && typeof FRIENDS.markMessagesRead === "function") {
      FRIENDS.markMessagesRead(chatType, otherUnreadIds).catch(() => {});
    }
    if (typeof FRIENDS.fetchMessageReads === "function") {
      const reads = await FRIENDS.fetchMessageReads(chatType, ids);
      (reads || []).forEach((r) => storeReadRow(chatType, r));
    }
  }

  function renderGroupChatThread() {
    const header = $("chatThreadHeader");
    const area = $("chatMessagesArea");
    const input = $("chatMessageInput");
    const sendBtn = $("chatSendBtn");
    if (!header || !area || !input || !sendBtn) return;

    const myId = CLOUD?.getCurrentUser()?.id;
    const grp = (chatGroups || []).find((g) => g.id === activeGroupId);
    if (!grp) {
      header.innerHTML = `<span style="color:var(--text-muted);font-size:0.84rem;">${chatGroups.length ? "Pick a selective group on the left." : "Click + New Group to create a chat with chosen friends."}</span>`;
      area.innerHTML = `<div class="empty-state" style="padding:2rem 1rem;">Create a <strong>Selective Group Chat</strong> to pick exactly which accepted friends are included (e.g., Family Only, Birding Squad).</div>`;
      input.disabled = true;
      sendBtn.disabled = true;
      return;
    }

    const isCreator = grp.creator_id === myId;
    const memberNames = (grp.memberIds || []).map((uid) => {
      if (uid === myId) return "You";
      const p = friendsCache.profileMap?.[uid];
      return p?.display_name || p?.username || "Friend";
    });
    const init = String(grp.name || "G").slice(0, 2).toUpperCase();

    header.innerHTML = `
      <div class="friend-row-meta">
        <div class="friend-avatar-sm" style="width:28px;height:28px;font-size:0.68rem;background:rgba(168,85,247,0.22);color:#e9d5ff;border-color:rgba(168,85,247,0.45);">${escapeHtml(init)}</div>
        <div style="min-width:0;">
          <div style="font-weight:700;font-size:0.88rem;color:#fff;">${escapeHtml(grp.name)}</div>
          <div class="encyc-item-sci" style="white-space:normal;overflow-wrap:anywhere;">Members: ${escapeHtml(memberNames.join(", "))}</div>
        </div>
      </div>
      <div style="display:flex;gap:0.35rem;flex-shrink:0;">
        ${isCreator
          ? `<button type="button" class="btn-secondary btn-sm" id="editActiveGroupBtn">Members</button>`
          : `<button type="button" class="btn-ghost btn-sm" id="leaveActiveGroupBtn" style="color:#fda4af;">Leave</button>`}
      </div>
    `;
    $("editActiveGroupBtn")?.addEventListener("click", () => openGroupChatModal(grp));
    $("leaveActiveGroupBtn")?.addEventListener("click", async () => {
      try {
        await FRIENDS.leaveChatGroup(grp.id);
        chatGroups = chatGroups.filter((g) => g.id !== grp.id);
        activeGroupId = chatGroups[0]?.id || "";
        groupMessages = [];
        syncChatModeUI();
        renderGroupsSidebar();
        renderGroupChatThread();
        showToast("Left Group", `You left "${grp.name}".`, "info");
      } catch (err) {
        showToast("Error", err.message, "error");
      }
    });

    input.disabled = false;
    input.placeholder = `Message ${grp.name}...`;
    sendBtn.disabled = false;

    const msgs = groupMessages || [];
    if (!msgs.length) {
      area.innerHTML = `<div class="empty-state" style="padding:2rem 1rem;">No messages yet in <strong>${escapeHtml(grp.name)}</strong>. Say hi to your selected group!</div>`;
      return;
    }

    area.innerHTML = msgs.map((m) => {
      const mine = m.sender_id === myId;
      const prof = friendsCache.profileMap?.[m.sender_id] || {};
      const senderName = mine ? "You" : (prof.display_name || prof.username || "Friend");
      const mInit = senderName.slice(0, 2).toUpperCase();
      return `
        <div class="chat-msg-row ${mine ? "mine" : "theirs"}" data-group-msg-id="${escapeHtml(m.id)}">
          ${!mine ? `<div class="chat-pool-sender"><span class="friend-avatar-sm" style="width:18px;height:18px;font-size:0.58rem;">${escapeHtml(mInit)}</span><span>${escapeHtml(senderName)}</span></div>` : ""}
          <div class="chat-bubble">${escapeHtml(m.body)}</div>
          <div class="chat-msg-meta">
            <span>${escapeHtml(formatChatTime(m.created_at))}</span>
            ${mine ? buildReadReceiptHtml("group", m) : ""}
            ${mine ? `<button type="button" class="chat-msg-del-btn" data-del-group-msg="${escapeHtml(m.id)}" title="Delete message">Delete</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    area.scrollTop = area.scrollHeight;

    area.querySelectorAll("[data-del-group-msg]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const mid = btn.dataset.delGroupMsg;
          await FRIENDS.deleteGroupMessage(mid);
          groupMessages = groupMessages.filter((x) => x.id !== mid);
          renderGroupChatThread();
        } catch (err) {
          showToast("Error", err.message, "error");
        }
      });
    });
  }

  async function openGroupChat(groupId, showToastMsg = false) {
    if (!FRIENDS || !CLOUD?.getCurrentUser() || !groupId) return;
    activeChatMode = "groups";
    activeGroupId = groupId;
    syncChatModeUI();
    renderGroupsSidebar();
    renderGroupChatThread();
    try {
      const msgs = await FRIENDS.fetchGroupMessages(groupId);
      if (activeGroupId !== groupId) return;
      groupMessages = msgs || [];
      await syncReadsForChat("group", groupMessages);
      renderGroupChatThread();
      if (showToastMsg) showToast("Group Updated", "Group messages refreshed.", "success");
    } catch (err) {
      setFriendsStatus(`Could not load group chat: ${err.message}`, "warn");
    }
  }

  async function loadChatGroupsAndActive(showToastMsg = false) {
    if (!FRIENDS || !CLOUD?.getCurrentUser()) return;
    try {
      const groups = await FRIENDS.fetchChatGroups();
      chatGroups = groups || [];
      if (!chatGroups.some((g) => g.id === activeGroupId)) {
        activeGroupId = chatGroups[0]?.id || "";
      }
      syncChatModeUI();
      if (activeChatMode === "groups") {
        renderGroupsSidebar();
        if (activeGroupId) await openGroupChat(activeGroupId, showToastMsg);
        else renderGroupChatThread();
      }
    } catch (err) {
      if (activeChatMode === "groups") setFriendsStatus(`Could not load groups: ${err.message}`, "warn");
    }
  }

  function openGroupChatModal(existingGroup = null) {
    const isEdit = Boolean(existingGroup);
    $("editingGroupChatId").value = isEdit ? existingGroup.id : "";
    $("groupChatModalTitle").textContent = isEdit ? `Edit Group: ${existingGroup.name}` : "New Selective Group Chat";
    $("saveGroupChatBtn").textContent = isEdit ? "Save Changes" : "Create Group";
    $("deleteGroupChatBtn").classList.toggle("hidden", !isEdit);
    $("groupChatNameInput").value = isEdit ? existingGroup.name : "";
    const statusEl = $("groupChatFormStatus");
    statusEl.classList.add("hidden");
    statusEl.textContent = "";

    const preselected = new Set(isEdit ? (existingGroup.memberIds || []) : []);
    const friends = friendsCache.friends || [];
    const listEl = $("groupChatFriendsChecklist");
    if (!friends.length) {
      listEl.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted);padding:0.4rem;">No accepted friends yet — add friends first, then include them in groups!</div>`;
    } else {
      listEl.innerHTML = friends.map((f) => {
        const name = f.profile?.display_name || f.profile?.username || "Friend";
        const checked = preselected.has(f.otherId) ? "checked" : "";
        return `
          <label class="group-member-check-row">
            <input type="checkbox" value="${escapeHtml(f.otherId)}" ${checked} />
            <span><strong>${escapeHtml(name)}</strong> <span class="encyc-item-sci">@${escapeHtml(f.profile?.username || "")}</span></span>
          </label>
        `;
      }).join("");
    }
    openModal("groupChatModal");
  }

  async function handleGroupChatSubmit(e) {
    e.preventDefault();
    if (!FRIENDS) return;
    const statusEl = $("groupChatFormStatus");
    const editId = $("editingGroupChatId").value.trim();
    const name = $("groupChatNameInput").value.trim();
    const memberIds = Array.from($("groupChatFriendsChecklist").querySelectorAll("input[type='checkbox']:checked"))
      .map((cb) => cb.value);

    if (!name) {
      statusEl.className = "lookup-status warn";
      statusEl.textContent = "Enter a group name.";
      statusEl.classList.remove("hidden");
      return;
    }

    const btn = $("saveGroupChatBtn");
    btn.disabled = true;
    try {
      if (editId) {
        const updated = await FRIENDS.updateChatGroup(editId, name, memberIds);
        const idx = chatGroups.findIndex((g) => g.id === editId);
        if (idx !== -1) chatGroups[idx] = { ...chatGroups[idx], ...updated };
        showToast("Group Updated", `Saved "${updated.name}" (${updated.memberIds.length} members).`, "success");
        closeModal("groupChatModal");
        openGroupChat(editId, false);
      } else {
        const created = await FRIENDS.createChatGroup(name, memberIds);
        chatGroups.unshift(created);
        showToast("Group Created!", `Created "${created.name}" with ${created.memberIds.length} members.`, "success");
        closeModal("groupChatModal");
        openGroupChat(created.id, false);
      }
    } catch (err) {
      statusEl.className = "lookup-status warn";
      statusEl.textContent = err.message || "Could not save group.";
      statusEl.classList.remove("hidden");
    } finally {
      btn.disabled = false;
    }
  }

  // ---------- What's New / Update Log (Shows changes since last visit) ----------
  const LAST_SEEN_UPDATE_KEY = "wildspot_last_seen_update_v1";
  let activeUpdatesTab = "since";

  function getAppUpdates() {
    return Array.isArray(DATA.APP_UPDATES) ? DATA.APP_UPDATES : [];
  }

  function getUnseenUpdates() {
    const all = getAppUpdates();
    if (!all.length) return [];
    let lastSeen = "";
    try { lastSeen = localStorage.getItem(LAST_SEEN_UPDATE_KEY) || ""; } catch {}
    if (!lastSeen) return all.slice(0, 3); // First time seeing log: highlight the 3 latest releases
    const idx = all.findIndex((u) => u.id === lastSeen);
    if (idx === -1) return all.slice(0, 3);
    return all.slice(0, idx);
  }

  function updateChangelogBadge() {
    const unseen = getUnseenUpdates();
    const badge = $("updatesUnreadBadge");
    if (!badge) return;
    if (unseen.length > 0) {
      badge.textContent = String(unseen.length);
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }

  function renderUpdatesModal() {
    const all = getAppUpdates();
    const unseen = getUnseenUpdates();
    const unseenIds = new Set(unseen.map((u) => u.id));
    if ($("updatesSinceCount")) $("updatesSinceCount").textContent = String(unseen.length);
    if ($("updatesAllCount")) $("updatesAllCount").textContent = String(all.length);
    if ($("updatesModalSubtitle")) {
      $("updatesModalSubtitle").textContent = unseen.length
        ? `${unseen.length} new update${unseen.length === 1 ? "" : "s"} since your last visit!`
        : "You're all caught up on the latest WildSpot updates.";
    }

    const list = activeUpdatesTab === "since" ? unseen : all;
    const container = $("updatesListContainer");
    if (!container) return;

    if (!list.length) {
      container.innerHTML = `<div class="empty-state" style="padding:1.25rem;"><h4>You're all caught up!</h4>No new updates since your last visit. Switch to <strong>All Updates</strong> to browse past changes.</div>`;
      return;
    }

    container.innerHTML = list.map((u) => {
      const isNew = unseenIds.has(u.id);
      return `
        <article class="update-log-item ${isNew ? "is-new" : ""}">
          <div class="update-log-head">
            <div class="update-log-title">
              <span class="mono-pill" style="font-size:0.68rem;">${escapeHtml(u.version)}</span>
              <span>${escapeHtml(u.title)}</span>
              ${isNew ? `<span class="update-new-pill">NEW</span>` : ""}
            </div>
            <span style="font-family:var(--font-mono);font-size:0.7rem;color:var(--text-muted);">${escapeHtml(u.date)}</span>
          </div>
          <ul class="update-log-list">
            ${(u.highlights || []).map((h) => `<li>${escapeHtml(h)}</li>`).join("")}
          </ul>
        </article>
      `;
    }).join("");
  }

  // ---------- Interactive Personal Food Web ("Who Eats What?") ----------
  let foodWebFilter = "all";
  let foodWebSelectedId = null;

  const FW_TIERS = [
    { key: "apex", label: "Apex Predators", color: "#f43f5e", row: 0 },
    { key: "predator", label: "Predators & Insectivores", color: "#f97316", row: 1 },
    { key: "omnivore", label: "Omnivores", color: "#eab308", row: 2 },
    { key: "herbivore", label: "Herbivores & Pollinators", color: "#38bdf8", row: 3 },
    { key: "producer", label: "Producers (Plants / Algae)", color: "#10b981", row: 4 },
    { key: "decomposer", label: "Decomposers & Scavengers", color: "#a855f7", row: 5 }
  ];

  function classifyFoodWebRole(sp) {
    const txt = [sp?.commonName, sp?.scientificName, sp?.taxClass, sp?.order, sp?.group, sp?.family, sp?.genus]
      .filter(Boolean).join(" ").toLowerCase();
    const k = String(sp?.kingdom || "").toLowerCase();

    if (k === "fungi" || (k !== "animalia" && k !== "plantae" && /mushroom|fung|bracket|polypore|agaric|amanita/.test(txt)) || /vulture|millipede|dung beetle|carrion beetle|decompos/.test(txt)) {
      return { tier: "decomposer", tags: ["decomposer"], eats: ["dead_organic"] };
    }
    if (k === "plantae" || (k !== "animalia" && /\b(plant|tree|oak|pine|fern|flower|grass|vine|moss|palm|shrub|milkweed|algae)\b/.test(txt))) {
      return { tier: "producer", tags: ["plant", /milkweed|asclepias/.test(txt) ? "milkweed" : "nectar"], eats: [] };
    }
    if (/eagle|hawk|osprey|pandion|owl|falcon|alligator|crocodil|shark|bobcat|cougar|coyote|wolf|bear|cobra|rattlesnake|cottonmouth|water moccasin|coral snake|python|boa/.test(txt)) {
      const eats = [];
      if (/osprey|eagle|pelican|shark/.test(txt)) eats.push("fish");
      if (/hawk|owl|alligator|cobra|rattlesnake|cottonmouth|python|boa|bobcat|coyote/.test(txt)) eats.push("small_mammal", "reptile", "amphib", "bird");
      if (/osprey/.test(txt)) { eats.length = 0; eats.push("fish"); }
      if (/alligator/.test(txt)) eats.push("fish", "turtle", "bird", "crab");
      if (/bear/.test(txt)) eats.push("plant", "fish", "insect", "small_mammal");
      return { tier: "apex", tags: ["large_predator", "bird"].filter((t) => t !== "bird" || /hawk|eagle|owl|osprey|falcon/.test(txt)), eats: Array.from(new Set(eats)) };
    }
    if (/heron|egret|stork|ibis|gull|tern|pelican|kingfisher|snake|viper|colubr|spider|arachnid|widow|recluse|orb.?weaver|dragonfly|damselfly|mantis|assassin bug|wasp|hornet|yellowjacket|frog|toad|salamander|lizard|anole|skink|gecko|bat|catfish|bass|trout|crab|lobster|cat\b|dog\b/.test(txt)) {
      const eats = ["insect"];
      if (/heron|egret|pelican|gull|tern|kingfisher|bass|trout|catfish|crab/.test(txt)) eats.push("fish", "amphib", "crab");
      if (/snake|colubr|cat\b/.test(txt)) eats.push("small_mammal", "amphib", "reptile", "bird");
      if (/heron|egret/.test(txt)) eats.push("reptile", "small_mammal");
      const tags = [];
      if (/frog|toad|salamander/.test(txt)) tags.push("amphib");
      if (/lizard|anole|skink|gecko|snake/.test(txt)) tags.push("reptile");
      if (/spider|dragonfly|mantis|assassin|wasp|hornet|yellowjacket/.test(txt)) tags.push("insect");
      if (/catfish|bass|trout/.test(txt)) tags.push("fish");
      if (/crab|lobster/.test(txt)) tags.push("crab");
      if (/heron|egret|pelican|gull|tern|kingfisher|ibis|stork/.test(txt)) tags.push("bird");
      if (/bat/.test(txt)) tags.push("small_mammal");
      return { tier: "predator", tags: tags.length ? tags : ["insect"], eats: Array.from(new Set(eats)) };
    }
    if (/crow|raven|blue jay|jay|cardinal|mockingbird|robin|starling|sparrow|duck|mallard|shoveler|teal|goose|raccoon|opossum|squirrel|chipmunk|mouse|rat|fire ant|ant|turtle|terrapene/.test(txt)) {
      const eats = ["plant", "insect"];
      if (/raccoon|opossum|crow|raven|blue jay/.test(txt)) eats.push("dead_organic", "amphib", "bird");
      const tags = [];
      if (/squirrel|chipmunk|mouse|rat|raccoon|opossum/.test(txt)) tags.push("small_mammal");
      if (/turtle|terrapene/.test(txt)) tags.push("turtle", "reptile");
      if (/crow|raven|jay|cardinal|mockingbird|robin|starling|sparrow|duck|mallard|shoveler|teal|goose/.test(txt)) tags.push("bird");
      if (/ant/.test(txt)) tags.push("insect");
      return { tier: "omnivore", tags: tags.length ? tags : ["small_mammal"], eats: Array.from(new Set(eats)) };
    }
    if (/butterfly|monarch|moth|caterpillar|bee|bumble|carpenter|pollinat|deer|bison|rabbit|gopher tortoise|tortoise|mullet|snail|slug|shell|mollus|clam|oyster|mussel|cricket|katydid|grasshopper|cicada|beetle|herbiv/.test(txt)) {
      const eats = [/monarch/.test(txt) ? "milkweed" : "plant"];
      if (/bee|butterfly|monarch|moth|bumble/.test(txt)) eats.push("nectar");
      const tags = [];
      if (/mullet/.test(txt)) tags.push("fish");
      if (/tortoise/.test(txt)) tags.push("turtle", "reptile");
      if (/rabbit|deer|bison/.test(txt)) tags.push("small_mammal");
      if (/butterfly|monarch|moth|caterpillar|bee|bumble|cricket|katydid|grasshopper|cicada|beetle/.test(txt)) tags.push("insect");
      if (/snail|slug|shell|mollus|clam|oyster|mussel/.test(txt)) tags.push("crab");
      return { tier: "herbivore", tags: tags.length ? tags : ["insect"], eats: Array.from(new Set(eats)) };
    }
    return { tier: "omnivore", tags: ["small_mammal"], eats: ["plant", "insect"] };
  }

  function renderFoodWeb() {
    const svg = $("foodWebSvg");
    const insp = $("foodWebInspector");
    const missEl = $("foodWebMissingLinks");
    if (!svg) return;

    let list = getDiscoveredSpeciesList();
    if (foodWebFilter === "wild") {
      list = list.filter((s) => s.origin !== "domestic" && s.status !== "domestic");
    }

    const nodeCountEl = $("foodWebNodeCount");
    if (nodeCountEl) nodeCountEl.textContent = `${list.length} species`;

    const allNodes = list.map((sp, i) => {
      const role = classifyFoodWebRole(sp);
      return {
        id: `sp_${i}`,
        key: sp.key,
        name: sp.commonName,
        shortName: String(sp.commonName || "").replace(/\s*\([^)]*\)/g, "").slice(0, 18),
        sci: sp.scientificName || "",
        photo: sp.photo || getGroupIcon(sp.group, sp.taxClass),
        speciesObj: sp,
        tier: role.tier,
        tags: role.tags,
        eats: role.eats
      };
    });

    const presentTags = new Set(allNodes.flatMap((n) => n.tags));
    const missingTips = [];
    if (!presentTags.has("milkweed") && allNodes.some((n) => n.eats.includes("milkweed"))) {
      missingTips.push("Log <strong>Milkweed</strong> to directly link your Monarch Butterfly!");
    }
    if (!presentTags.has("fish") && allNodes.some((n) => n.eats.includes("fish"))) {
      missingTips.push("Log a <strong>Fish</strong> (like Mullet, Bass, or Bream) to connect your fish-eating birds/alligators!");
    }
    if (!presentTags.has("plant")) {
      missingTips.push("Log a few <strong>Wild Plants / Flowers</strong> to anchor the base of your food web!");
    }
    if (!presentTags.has("dead_organic") && !allNodes.some((n) => n.tier === "decomposer")) {
      missingTips.push("Log a <strong>Mushroom / Fungus</strong> or <strong>Vulture</strong> to add decomposers &amp; nutrient recyclers!");
    }
    if (!presentTags.has("amphib") && allNodes.some((n) => n.eats.includes("amphib"))) {
      missingTips.push("Log a <strong>Frog or Toad</strong> to feed your hawks, herons, and snakes!");
    }

    const edges = [];
    const seenEdge = new Set();
    allNodes.forEach((pred) => {
      allNodes.forEach((prey) => {
        if (pred.id === prey.id) return;
        const predTier = FW_TIERS.find((t) => t.key === pred.tier)?.row ?? 2;
        const preyTier = FW_TIERS.find((t) => t.key === prey.tier)?.row ?? 2;

        if (pred.tier === "decomposer" && prey.tier === "producer") {
          const ek = `${pred.id}->${prey.id}`;
          if (!seenEdge.has(ek)) {
            seenEdge.add(ek);
            edges.push({ from: pred.id, to: prey.id, kind: "decompose", color: "#a855f7", label: "recycles" });
          }
          return;
        }
        if (pred.tier === "herbivore" && prey.tier === "producer") {
          const match = pred.eats.some((e) => prey.tags.includes(e) || e === "plant" || (e === "nectar" && prey.tags.includes("nectar")));
          if (match) {
            const ek = `${pred.id}->${prey.id}`;
            if (!seenEdge.has(ek)) {
              seenEdge.add(ek);
              const isPoll = pred.eats.includes("nectar");
              edges.push({ from: pred.id, to: prey.id, kind: "pollinate", color: isPoll ? "#38bdf8" : "#10b981", label: isPoll ? "pollinates / sips" : "eats" });
            }
          }
          return;
        }
        if (predTier <= preyTier && pred.eats.some((e) => prey.tags.includes(e))) {
          const ek = `${pred.id}->${prey.id}`;
          if (!seenEdge.has(ek)) {
            seenEdge.add(ek);
            edges.push({ from: pred.id, to: prey.id, kind: "predation", color: pred.tier === "apex" ? "#f43f5e" : "#f97316", label: "eats" });
          }
        }
      });
    });

    const filteredEdges = edges.filter((e) => {
      if (foodWebFilter === "predation") return e.kind === "predation";
      if (foodWebFilter === "pollinate") return e.kind === "pollinate";
      if (foodWebFilter === "decompose") return e.kind === "decompose";
      return true;
    }).slice(0, 140);

    const W = 880;
    const rowH = 112;
    const padX = 68;
    const padY = 58;
    const buckets = new Map(FW_TIERS.map((t) => [t.key, []]));
    allNodes.forEach((n) => buckets.get(n.tier)?.push(n));

    const activeTiers = FW_TIERS.filter((t) => (buckets.get(t.key) || []).length > 0);
    const H = Math.max(360, activeTiers.length * rowH + padY * 1.4);
    const posById = new Map();

    activeTiers.forEach((t, rIdx) => {
      const rowNodes = buckets.get(t.key) || [];
      const count = rowNodes.length;
      const y = padY + rIdx * rowH;
      rowNodes.forEach((n, cIdx) => {
        const usableW = W - padX * 2;
        const x = count === 1 ? W / 2 : padX + (cIdx / (count - 1)) * usableW;
        const jitter = count > 7 ? (cIdx % 2 === 0 ? -12 : 12) : 0;
        posById.set(n.id, { x, y: y + jitter, color: t.color });
      });
    });

    const nodeById = new Map(allNodes.map((n) => [n.id, n]));
    const connectedIds = new Set();
    if (foodWebSelectedId) {
      connectedIds.add(foodWebSelectedId);
      filteredEdges.forEach((e) => {
        if (e.from === foodWebSelectedId) connectedIds.add(e.to);
        if (e.to === foodWebSelectedId) connectedIds.add(e.from);
      });
    }

    const tierBandsSvg = activeTiers.map((t, rIdx) => {
      const y = padY + rIdx * rowH;
      return `<text x="12" y="${y - 26}" fill="${t.color}" font-size="10" font-family="monospace" font-weight="700" opacity="0.82">${escapeHtml(t.label.toUpperCase())} (${buckets.get(t.key).length})</text>
              <line x1="10" y1="${y}" x2="${W - 10}" y2="${y}" stroke="rgba(255,255,255,0.04)" stroke-dasharray="4 6" />`;
    }).join("");

    const edgesSvg = filteredEdges.map((e) => {
      const a = posById.get(e.from);
      const b = posById.get(e.to);
      if (!a || !b) return "";
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2 - (Math.abs(a.y - b.y) < 20 ? 32 : 0);
      const isHl = foodWebSelectedId && (e.from === foodWebSelectedId || e.to === foodWebSelectedId);
      const isDim = foodWebSelectedId && !isHl;
      return `<path class="fw-edge ${isHl ? "highlight" : ""} ${isDim ? "dimmed" : ""}" d="M ${a.x} ${a.y} Q ${midX} ${midY} ${b.x} ${b.y}" fill="none" stroke="${e.color}" stroke-width="${isHl ? 2.4 : 1.15}" opacity="${isHl ? 0.95 : 0.28}" />`;
    }).join("");

    const nodesSvg = allNodes.map((n) => {
      const p = posById.get(n.id);
      if (!p) return "";
      const isSel = foodWebSelectedId === n.id;
      const isDim = foodWebSelectedId && !connectedIds.has(n.id);
      const r = isSel ? 23 : 19;
      return `
        <g class="fw-node ${isDim ? "dimmed" : ""}" data-fw-node="${n.id}" transform="translate(${p.x},${p.y})">
          <defs><clipPath id="clip_${n.id}"><circle r="${r - 2}" cx="0" cy="0" /></clipPath></defs>
          <circle r="${r + 2}" fill="#0c0c12" stroke="${p.color}" stroke-width="${isSel ? 3.5 : 2}" />
          <image href="${escapeHtml(n.photo)}" x="${-(r - 2)}" y="${-(r - 2)}" width="${(r - 2) * 2}" height="${(r - 2) * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip_${n.id})" />
          <text y="${r + 14}" text-anchor="middle" fill="#e4e4e7" font-size="9.5" font-weight="600" style="paint-order:stroke;stroke:#09090b;stroke-width:3px;">${escapeHtml(n.shortName)}</text>
        </g>
      `;
    }).join("");

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = allNodes.length
      ? `${tierBandsSvg}${edgesSvg}${nodesSvg}`
      : `<text x="${W / 2}" y="120" text-anchor="middle" fill="#94a3b8" font-size="14">Log a few wildlife sightings to build your interactive Food Web!</text>`;

    svg.querySelectorAll("[data-fw-node]").forEach((g) => {
      g.addEventListener("click", () => {
        const nid = g.dataset.fwNode;
        foodWebSelectedId = foodWebSelectedId === nid ? null : nid;
        renderFoodWeb();
      });
    });

    if (insp) {
      if (!foodWebSelectedId || !nodeById.has(foodWebSelectedId)) {
        insp.innerHTML = `
          <div style="font-size:0.86rem;font-weight:700;color:#fff;">Web Summary</div>
          <div style="font-size:0.78rem;color:var(--text-secondary);">
            <strong>${allNodes.length}</strong> species across <strong>${activeTiers.length}</strong> trophic layers, linked by <strong>${filteredEdges.length}</strong> ecological relationships.
          </div>
          <div class="foodweb-inspector-empty">Click any circle on the web to highlight what it eats/pollinates, what eats it, and jump straight to its full Encyclopedia page!</div>
        `;
      } else {
        const cur = nodeById.get(foodWebSelectedId);
        const tierObj = FW_TIERS.find((t) => t.key === cur.tier);
        const eatsNodes = filteredEdges.filter((e) => e.from === cur.id).map((e) => ({ node: nodeById.get(e.to), label: e.label })).filter((x) => x.node);
        const eatenByNodes = filteredEdges.filter((e) => e.to === cur.id).map((e) => ({ node: nodeById.get(e.from), label: e.label })).filter((x) => x.node);
        insp.innerHTML = `
          <div style="display:flex;align-items:center;gap:0.6rem;">
            <img src="${escapeHtml(cur.photo)}" alt="" style="width:46px;height:46px;border-radius:50%;object-fit:cover;border:2px solid ${tierObj?.color || "#fff"};" />
            <div>
              <div style="font-size:0.9rem;font-weight:700;color:#fff;">${escapeHtml(cur.name)}</div>
              <div style="font-size:0.7rem;color:${tierObj?.color || "#94a3b8"};font-family:var(--font-mono);text-transform:uppercase;">${escapeHtml(tierObj?.label || cur.tier)}</div>
            </div>
          </div>
          <div>
            <div class="ss-section-label">Eats / Pollinates / Recycles (${eatsNodes.length})</div>
            <div class="fw-insp-list">
              ${eatsNodes.length ? eatsNodes.map((x) => `<button type="button" class="fw-insp-pill" data-fw-jump="${x.node.id}">${escapeHtml(x.node.shortName)}</button>`).join("") : `<span style="font-size:0.74rem;color:var(--text-muted);">None logged yet in your sightings.</span>`}
            </div>
          </div>
          <div>
            <div class="ss-section-label">Eaten / Relied On By (${eatenByNodes.length})</div>
            <div class="fw-insp-list">
              ${eatenByNodes.length ? eatenByNodes.map((x) => `<button type="button" class="fw-insp-pill" data-fw-jump="${x.node.id}">${escapeHtml(x.node.shortName)}</button>`).join("") : `<span style="font-size:0.74rem;color:var(--text-muted);">Top of your current web!</span>`}
            </div>
          </div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.2rem;">
            <button type="button" class="btn-primary btn-sm" id="fwOpenEncycBtn">Open Encyclopedia &rarr;</button>
            <button type="button" class="btn-secondary btn-sm" id="fwClearSelBtn">Show All</button>
          </div>
        `;
        insp.querySelectorAll("[data-fw-jump]").forEach((b) => {
          b.addEventListener("click", () => { foodWebSelectedId = b.dataset.fwJump; renderFoodWeb(); });
        });
        $("fwClearSelBtn")?.addEventListener("click", () => { foodWebSelectedId = null; renderFoodWeb(); });
        $("fwOpenEncycBtn")?.addEventListener("click", () => openEncyclopediaForSpeciesObject(cur.speciesObj));
      }
    }

    if (missEl) {
      missEl.innerHTML = missingTips.length
        ? `<div class="ss-section-label" style="color:#7dd3fc;">Missing Links to Complete Your Web</div><ul class="update-log-list">${missingTips.map((t) => `<li>${t}</li>`).join("")}</ul>`
        : `<div style="font-size:0.8rem;color:#6ee7b7;">&#10003; Awesome! Your Food Web spans apex predators, prey, producers &amp; decomposers!</div>`;
    }
  }

  // ---------- Ambient Nature Soundscape Mixer Controller ----------
  function updateSoundscapeHeaderUI(st) {
    const running = Boolean(st?.running);
    $("soundscapeLiveDot")?.classList.toggle("hidden", !running);
    const pBtn = $("soundscapePowerBtn");
    if (pBtn) {
      pBtn.textContent = running ? "Turn Sound OFF" : "Turn Sound ON";
      pBtn.className = running ? "btn-secondary btn-sm" : "btn-primary btn-sm";
    }
    const icon = $("soundscapeHeaderIcon");
    if (icon) {
      icon.innerHTML = running
        ? `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>`
        : `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>`;
    }
  }

  function renderSoundscapeModal() {
    const body = $("soundscapeModalBody");
    if (!body || !SOUNDSCAPE) return;
    const { running, prefs } = SOUNDSCAPE.getState();
    updateSoundscapeHeaderUI({ running, prefs });

    const pct = (v) => `${Math.round((Number(v) || 0) * 100)}%`;

    body.innerHTML = `
      <div>
        <div class="ss-section-label">Quick Mood Presets (Click to Start!)</div>
        <div class="ss-preset-grid">
          ${SOUNDSCAPE.PRESETS.map((p) => `<button type="button" class="ss-preset-btn" data-ss-preset="${p.id}"><span>${p.emoji}</span><span>${escapeHtml(p.label)}</span></button>`).join("")}
        </div>
      </div>

      <div>
        <div class="ss-section-label">Biome Environment</div>
        <div class="ss-chip-row">
          ${SOUNDSCAPE.BIOMES.map((b) => `<button type="button" class="ss-chip-btn ${prefs.biome === b.id ? "active" : ""}" data-ss-biome="${b.id}" title="${escapeHtml(b.desc)}">${b.emoji} ${escapeHtml(b.label)}</button>`).join("")}
        </div>
        <div style="font-size:0.71rem;color:#7dd3fc;margin-top:0.3rem;font-family:var(--font-mono);">
          Now featuring: ${escapeHtml((() => {
            const b = SOUNDSCAPE.BIOMES.find((x) => x.id === prefs.biome);
            if (!b) return "Ambient wildlife";
            return prefs.timeMode === "day" ? (b.creaturesDay || b.creatures) : b.creatures;
          })())}
        </div>
      </div>

      <div>
        <div class="ss-section-label">Time of Day (Changes Active Species!)</div>
        <div class="ss-chip-row">
          ${(SOUNDSCAPE.TIME_MODES || []).map((tm) => `<button type="button" class="ss-chip-btn ${prefs.timeMode === tm.id ? "active" : ""}" data-ss-time="${tm.id}">${tm.emoji} ${escapeHtml(tm.label)}</button>`).join("")}
        </div>
      </div>

      <div>
        <div class="ss-section-label">Weather (Clear, Rain or Thunderstorm)</div>
        <div class="ss-chip-row">
          ${SOUNDSCAPE.WEATHER_MODES.map((w) => `<button type="button" class="ss-chip-btn ${prefs.weather === w.id ? "active" : ""}" data-ss-weather="${w.id}">${w.emoji} ${escapeHtml(w.label)}</button>`).join("")}
        </div>
      </div>

      <div class="ss-slider-grid">
        <div class="ss-slider-row"><div class="ss-slider-label"><span>&#128266; Master Volume</span><span>${pct(prefs.masterVol)}</span></div><input type="range" min="0" max="1" step="0.05" value="${prefs.masterVol}" data-ss-sl="masterVol" /></div>
        <div class="ss-slider-row"><div class="ss-slider-label"><span>&#127794; Biome Level</span><span>${pct(prefs.biomeVol)}</span></div><input type="range" min="0" max="1" step="0.05" value="${prefs.biomeVol}" data-ss-sl="biomeVol" /></div>
        <div class="ss-slider-row"><div class="ss-slider-label"><span>&#127783; Rain / Storm</span><span>${pct(prefs.rainVol)}</span></div><input type="range" min="0" max="1" step="0.05" value="${prefs.rainVol}" data-ss-sl="rainVol" /></div>
        <div class="ss-slider-row"><div class="ss-slider-label"><span>&#128168; Wind Intensity</span><span>${pct(prefs.windVol)}</span></div><input type="range" min="0" max="1" step="0.05" value="${prefs.windVol}" data-ss-sl="windVol" /></div>
        <div class="ss-slider-row"><div class="ss-slider-label"><span>&#128167; Creek / Stream</span><span>${pct(prefs.creekVol)}</span></div><input type="range" min="0" max="1" step="0.05" value="${prefs.creekVol}" data-ss-sl="creekVol" /></div>
        <div class="ss-slider-row"><div class="ss-slider-label"><span>&#129431; Crickets / Night</span><span>${pct(prefs.cricketsVol)}</span></div><input type="range" min="0" max="1" step="0.05" value="${prefs.cricketsVol}" data-ss-sl="cricketsVol" /></div>
        <div class="ss-slider-row"><div class="ss-slider-label"><span>&#128056; Frogs / Pond</span><span>${pct(prefs.frogsVol)}</span></div><input type="range" min="0" max="1" step="0.05" value="${prefs.frogsVol}" data-ss-sl="frogsVol" /></div>
        <div class="ss-slider-row"><div class="ss-slider-label"><span>&#128038; Distant Birds</span><span>${pct(prefs.birdsVol)}</span></div><input type="range" min="0" max="1" step="0.05" value="${prefs.birdsVol}" data-ss-sl="birdsVol" /></div>
      </div>

      <div class="ss-real-row">
        <div>
          <div style="font-size:0.82rem;font-weight:700;color:#bae6fd;">&#127911; Mix In Real Calls From Species I've Found</div>
          <div style="font-size:0.72rem;color:var(--text-secondary);">Softly weaves verified real recordings of your own birds, frogs, owls &amp; crickets into the background!</div>
        </div>
        <label style="display:flex;align-items:center;gap:0.4rem;cursor:pointer;white-space:nowrap;">
          <input type="checkbox" id="ssRealCallsChk" ${prefs.realCalls ? "checked" : ""} />
          <span style="font-size:0.78rem;">${prefs.realCalls ? "ON" : "OFF"}</span>
        </label>
      </div>

      <div>
        <div class="ss-section-label">Sleep Timer (Gentle Fade-Out)</div>
        <div class="ss-chip-row">
          ${[0, 15, 30, 60].map((m) => `<button type="button" class="ss-chip-btn ${Number(prefs.sleepMinutes || 0) === m ? "active" : ""}" data-ss-sleep="${m}">${m === 0 ? "Off (Loop)" : `${m} min`}</button>`).join("")}
        </div>
      </div>
    `;

    body.querySelectorAll("[data-ss-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        SOUNDSCAPE.applyPreset(btn.dataset.ssPreset);
        renderSoundscapeModal();
      });
    });
    body.querySelectorAll("[data-ss-biome]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const b = btn.dataset.ssBiome;
        // Adjust smart default sliders so switching biomes sounds authentically distinct immediately!
        const smartDefaults = {
          rainforest: { frogsVol: 0.68, cricketsVol: 0.62, birdsVol: 0.35, windVol: 0.12 },
          swamp: { frogsVol: 0.72, cricketsVol: 0.68, birdsVol: 0.3, windVol: 0.1 },
          ocean: { frogsVol: 0, cricketsVol: 0, birdsVol: 0.45, windVol: 0.32, creekVol: 0 },
          beach: { frogsVol: 0, cricketsVol: 0, birdsVol: 0.55, windVol: 0.24, creekVol: 0 },
          desert: { frogsVol: 0, cricketsVol: 0.36, birdsVol: 0.25, windVol: 0.44, creekVol: 0 },
          mountain: { frogsVol: 0, cricketsVol: 0.1, birdsVol: 0.52, windVol: 0.46, creekVol: 0.25 },
          forest: { frogsVol: 0.1, cricketsVol: 0.22, birdsVol: 0.55, windVol: 0.2 }
        };
        SOUNDSCAPE.updatePrefs({ biome: b, ...(smartDefaults[b] || {}) }, true);
        renderSoundscapeModal();
      });
    });
    body.querySelectorAll("[data-ss-time]").forEach((btn) => {
      btn.addEventListener("click", () => {
        SOUNDSCAPE.updatePrefs({ timeMode: btn.dataset.ssTime }, true);
        renderSoundscapeModal();
      });
    });
    body.querySelectorAll("[data-ss-weather]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const w = btn.dataset.ssWeather;
        const patch = { weather: w };
        if (w !== "clear" && (SOUNDSCAPE.getState().prefs.rainVol || 0) < 0.15) patch.rainVol = w === "light_rain" ? 0.35 : 0.65;
        SOUNDSCAPE.updatePrefs(patch, true);
        renderSoundscapeModal();
      });
    });
    body.querySelectorAll("[data-ss-sl]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const key = inp.dataset.ssSl;
        const val = Number(inp.value);
        const span = inp.parentElement?.querySelector(".ss-slider-label span:last-child");
        if (span) span.textContent = `${Math.round(val * 100)}%`;
        SOUNDSCAPE.updatePrefs({ [key]: val }, key === "biomeVol");
      });
    });
    $("ssRealCallsChk")?.addEventListener("change", (e) => {
      SOUNDSCAPE.updatePrefs({ realCalls: Boolean(e.target.checked) }, true);
      renderSoundscapeModal();
    });
    body.querySelectorAll("[data-ss-sleep]").forEach((btn) => {
      btn.addEventListener("click", () => {
        SOUNDSCAPE.updatePrefs({ sleepMinutes: Number(btn.dataset.ssSleep) }, false);
        renderSoundscapeModal();
      });
    });
  }

  function openSoundscapeModal() {
    renderSoundscapeModal();
    openModal("soundscapeModal");
  }

  if (SOUNDSCAPE) {
    SOUNDSCAPE.onStateChange(updateSoundscapeHeaderUI);
    SOUNDSCAPE.setRealCallProvider(async (biomeId) => {
      const biomeSpecies = (SOUNDSCAPE.BIOME_REAL_SPECIES && SOUNDSCAPE.BIOME_REAL_SPECIES[biomeId]) || [];
      const userVocal = getDiscoveredSpeciesList().filter((s) => {
        const t = `${s.group || ""} ${s.taxClass || ""} ${s.commonName || ""}`.toLowerCase();
        return /bird|aves|frog|toad|owl|hawk|osprey|cricket|katydid|cicada|alligator|coyote/.test(t);
      });
      // Prefer authentic biome species 75% of the time when a biome is selected!
      const pool = (biomeSpecies.length && Math.random() < 0.78) ? biomeSpecies : (userVocal.length ? userVocal : biomeSpecies);
      if (!pool.length) return null;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const res = await fetchCandidateSoundLibrary({ commonName: pick.commonName, scientificName: pick.scientificName }, { sourceFilter: "all", page: 1 });
      const clips = res?.sounds || [];
      if (!clips.length) return null;
      return clips[Math.floor(Math.random() * Math.min(6, clips.length))];
    });
  }

  function openUpdatesModal() {
    const unseen = getUnseenUpdates();
    activeUpdatesTab = unseen.length > 0 ? "since" : "all";
    $("updatesFilterTabs")?.querySelectorAll("[data-updates-tab]").forEach((t) => {
      t.classList.toggle("active", t.dataset.updatesTab === activeUpdatesTab);
    });
    renderUpdatesModal();
    openModal("updatesModal");
  }

  function markUpdatesAllSeen() {
    const latest = getAppUpdates()[0];
    if (latest) {
      try { localStorage.setItem(LAST_SEEN_UPDATE_KEY, latest.id); } catch {}
    }
    updateChangelogBadge();
    closeModal("updatesModal");
  }

  function renderPoolChatThread() {
    const header = $("chatThreadHeader");
    const area = $("chatMessagesArea");
    const input = $("chatMessageInput");
    const sendBtn = $("chatSendBtn");
    if (!header || !area || !input || !sendBtn) return;

    const friendCount = (friendsCache.friends || []).length;
    header.innerHTML = `
      <div class="friend-row-meta">
        <div class="friend-avatar-sm" style="width:28px;height:28px;font-size:0.68rem;background:rgba(16,185,129,0.2);color:#6ee7b7;border-color:rgba(16,185,129,0.45);">ALL</div>
        <div>
          <div style="font-weight:700;font-size:0.88rem;color:#fff;">All-Friends Chat Pool</div>
          <div class="encyc-item-sci">Group chat with you + ${friendCount} accepted friend${friendCount === 1 ? "" : "s"} &bull; RLS Protected</div>
        </div>
      </div>
    `;
    input.disabled = false;
    input.placeholder = "Post a message to all your accepted friends...";
    sendBtn.disabled = false;

    const myId = CLOUD?.getCurrentUser()?.id;
    const msgs = poolMessages || [];
    if (!msgs.length) {
      area.innerHTML = `<div class="empty-state" style="padding:2rem 1rem;">Welcome to the <strong>All-Friends Chat Pool</strong>! Say hi or share a cool sighting with everyone at once.</div>`;
      return;
    }

    area.innerHTML = msgs.map((m) => {
      const mine = m.sender_id === myId;
      const prof = friendsCache.profileMap?.[m.sender_id] || {};
      const senderName = mine ? "You" : (prof.display_name || prof.username || "Friend");
      const init = senderName.slice(0, 2).toUpperCase();
      return `
        <div class="chat-msg-row ${mine ? "mine" : "theirs"}" data-pool-msg-id="${escapeHtml(m.id)}">
          ${!mine ? `<div class="chat-pool-sender"><span class="friend-avatar-sm" style="width:18px;height:18px;font-size:0.58rem;">${escapeHtml(init)}</span><span>${escapeHtml(senderName)}</span></div>` : ""}
          <div class="chat-bubble">${escapeHtml(m.body)}</div>
          <div class="chat-msg-meta">
            <span>${escapeHtml(formatChatTime(m.created_at))}</span>
            ${mine ? buildReadReceiptHtml("pool", m) : ""}
            ${mine ? `<button type="button" class="chat-msg-del-btn" data-del-pool-msg="${escapeHtml(m.id)}" title="Delete message">Delete</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    area.scrollTop = area.scrollHeight;

    area.querySelectorAll("[data-del-pool-msg]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const mid = btn.dataset.delPoolMsg;
          await FRIENDS.deletePoolMessage(mid);
          poolMessages = poolMessages.filter((x) => x.id !== mid);
          renderPoolChatThread();
        } catch (err) {
          showToast("Error", err.message, "error");
        }
      });
    });
  }

  async function loadPoolMessages(showToastMsg = false) {
    if (!FRIENDS || !CLOUD?.getCurrentUser()) return;
    try {
      const msgs = await FRIENDS.fetchPoolMessages();
      poolMessages = msgs || [];
      recomputeUnreadPoolCount();
      updateFriendsTabBadge();
      if (activeChatMode === "pool") {
        await syncReadsForChat("pool", poolMessages);
        renderPoolChatThread();
      }
      if (showToastMsg) showToast("Chat Pool Updated", "Group messages refreshed.", "success");
    } catch (err) {
      if (activeChatMode === "pool") setFriendsStatus(`Could not load chat pool: ${err.message}`, "warn");
    }
  }

  function updateFriendsTabBadge() {
    const badge = $("friendsTabBadge");
    const unreadDirect = Object.values(friendsCache.unreadChatByFriend || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
    const unreadMsgs = unreadDirect + (unreadPoolCount || 0);
    if ($("chatDirectUnreadPill")) $("chatDirectUnreadPill").textContent = String(unreadDirect);
    if ($("chatPoolUnreadPill")) $("chatPoolUnreadPill").textContent = String(unreadPoolCount || 0);
    const chatPill = $("chatUnreadTotalPill");
    if (chatPill) {
      if (unreadMsgs > 0) {
        chatPill.textContent = `${unreadMsgs} unread`;
        chatPill.classList.remove("hidden");
      } else {
        chatPill.classList.add("hidden");
      }
    }
    if (!badge) return;
    const unread = (friendsCache.notifications || []).filter((n) => !n.is_read).length;
    const pendingIn = (friendsCache.incoming || []).length;
    const total = unread + pendingIn + unreadMsgs;
    if (total > 0) {
      badge.textContent = String(total);
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }

  function renderFriendsListPanel() {
    const el = $("friendsListContainer");
    if (!el) return;
    const { friends, incoming, outgoing } = friendsCache;
    $("friendsCountPill").textContent = String(friends.length);

    const parts = [];

    if (incoming.length) {
      parts.push(`<div class="fieldset-title" style="margin:0;">Incoming Requests (${incoming.length})</div>`);
      incoming.forEach((req) => {
        const name = req.profile?.display_name || req.profile?.username || "User";
        const init = name.slice(0, 2).toUpperCase();
        parts.push(`
          <div class="friend-row-item">
            <div class="friend-row-meta">
              <div class="friend-avatar-sm">${escapeHtml(init)}</div>
              <div style="min-width:0;flex:1;overflow-wrap:anywhere;">
                <div style="font-weight:700;font-size:0.86rem;">${escapeHtml(name)}</div>
                <div class="encyc-item-sci">@${escapeHtml(req.profile?.username || "")}</div>
              </div>
            </div>
            <div style="display:flex;gap:0.35rem;flex-shrink:0;flex-wrap:wrap;">
              <button type="button" class="btn-primary btn-sm" data-accept-req="${escapeHtml(req.id)}">Accept</button>
              <button type="button" class="card-action-btn danger" data-decline-req="${escapeHtml(req.id)}">Decline</button>
            </div>
          </div>
        `);
      });
    }

    if (friends.length) {
      parts.push(`<div class="fieldset-title" style="margin:${incoming.length ? "0.4rem" : "0"} 0 0;">Accepted Friends (${friends.length})</div>`);
      friends.forEach((f) => {
        const name = f.profile?.display_name || f.profile?.username || "Friend";
        const init = name.slice(0, 2).toUpperCase();
        const sightingCount = friendsCache.friendSightings.filter((s) => s.user_id === f.otherId).length;
        parts.push(`
          <div class="friend-row-item">
            <div class="friend-row-meta">
              <div class="friend-avatar-sm">${escapeHtml(init)}</div>
              <div style="min-width:0;flex:1;overflow-wrap:anywhere;">
                <div style="font-weight:700;font-size:0.86rem;">${escapeHtml(name)}</div>
                <div class="encyc-item-sci">@${escapeHtml(f.profile?.username || "")} &bull; ${sightingCount} sighting${sightingCount === 1 ? "" : "s"}</div>
              </div>
            </div>
            <div style="display:flex;gap:0.35rem;flex-shrink:0;flex-wrap:wrap;">
              <button type="button" class="btn-secondary btn-sm" data-chat-friend-id="${escapeHtml(f.otherId)}">Chat</button>
              <button type="button" class="card-action-btn" data-view-friend-id="${escapeHtml(f.otherId)}">View</button>
              <button type="button" class="card-action-btn danger" data-remove-friend="${escapeHtml(f.id)}">Remove</button>
            </div>
          </div>
        `);
      });
    }

    if (outgoing.length) {
      parts.push(`<div class="fieldset-title" style="margin:0.4rem 0 0;">Sent Requests (${outgoing.length})</div>`);
      outgoing.forEach((req) => {
        const name = req.profile?.display_name || req.profile?.username || "User";
        parts.push(`
          <div class="friend-row-item">
            <span style="font-size:0.82rem;color:var(--text-secondary);">Waiting on <strong>${escapeHtml(name)}</strong> (@${escapeHtml(req.profile?.username || "")})</span>
            <button type="button" class="card-action-btn danger" data-remove-friend="${escapeHtml(req.id)}">Cancel</button>
          </div>
        `);
      });
    }

    if (!parts.length && !(friendsCache.friendsOfFriends || []).length) {
      parts.push(`<div class="empty-state" style="padding:1rem;">No friends yet. Click <strong>Share App</strong> and send your Friend Code to family!</div>`);
    }

    const fofList = Array.isArray(friendsCache.friendsOfFriends) ? friendsCache.friendsOfFriends : [];
    if (fofList.length) {
      parts.push(`<div class="fieldset-title" style="margin:0.65rem 0 0;color:#7dd3fc;">People You May Know — Friends of Friends (${fofList.length})</div>`);
      fofList.forEach((p) => {
        const name = p.display_name || p.username || "WildSpot User";
        const init = name.slice(0, 2).toUpperCase();
        const mutualList = Array.isArray(p.mutual_names) && p.mutual_names.length ? p.mutual_names.slice(0, 3).join(", ") : "";
        const mLabel = `${p.mutual_count || 1} mutual friend${(p.mutual_count || 1) === 1 ? "" : "s"}${mutualList ? `: ${mutualList}` : ""}`;
        const codeOrUser = p.friend_code || p.username || "";
        parts.push(`
          <div class="friend-row-item" style="border-color:rgba(56,189,248,0.28);background:rgba(14,165,233,0.05);">
            <div class="friend-row-meta">
              <div class="friend-avatar-sm" style="background:rgba(14,165,233,0.2);color:#bae6fd;">${escapeHtml(init)}</div>
              <div style="min-width:0;flex:1;overflow-wrap:anywhere;">
                <div style="font-weight:700;font-size:0.86rem;">${escapeHtml(name)}</div>
                <div class="encyc-item-sci">@${escapeHtml(p.username || "")}</div>
                <div class="fof-badge">${escapeHtml(mLabel)}</div>
              </div>
            </div>
            <button type="button" class="btn-primary btn-sm" style="flex-shrink:0;" data-add-fof-code="${escapeHtml(codeOrUser)}" data-add-fof-name="${escapeHtml(name)}">+ Add Friend</button>
          </div>
        `);
      });
    }

    el.innerHTML = parts.join("");

    el.querySelectorAll("[data-add-fof-code]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const target = btn.dataset.addFofCode;
        const fname = btn.dataset.addFofName || target;
        btn.disabled = true;
        btn.textContent = "Sending...";
        try {
          await FRIENDS.sendFriendRequest(target);
          btn.textContent = "Sent ✓";
          showToast("Friend Request Sent!", `Sent a request to ${fname}.`, "success");
          loadAndRenderFriendsTab(false);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = "+ Add Friend";
          showToast("Could Not Send", err.message, "warn");
        }
      });
    });

    el.querySelectorAll("[data-accept-req]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await FRIENDS.respondToFriendRequest(btn.dataset.acceptReq, true);
          showToast("Friend Added!", "You can now see each other's sightings, alerts & challenges.", "success");
          loadAndRenderFriendsTab(false);
        } catch (err) {
          showToast("Error", err.message, "error");
        }
      });
    });
    el.querySelectorAll("[data-decline-req]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await FRIENDS.respondToFriendRequest(btn.dataset.declineReq, false);
          loadAndRenderFriendsTab(false);
        } catch (err) {
          showToast("Error", err.message, "error");
        }
      });
    });
    el.querySelectorAll("[data-remove-friend]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await FRIENDS.removeFriendship(btn.dataset.removeFriend);
          showToast("Updated", "Removed friend / cancelled request.", "info");
          loadAndRenderFriendsTab(false);
        } catch (err) {
          showToast("Error", err.message, "error");
        }
      });
    });
    el.querySelectorAll("[data-chat-friend-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openFriendChat(btn.dataset.chatFriendId, false);
        $("friendsChatPanel")?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
    el.querySelectorAll("[data-view-friend-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("filterFriendSelect").value = btn.dataset.viewFriendId;
        renderFriendsSightingsOnly();
        $("friendsSightingsContainer").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  const FRIEND_NOTIFS_COLLAPSED_KEY = "wildspot_friend_notifs_collapsed_v1";

  function applyFriendNotifsCollapsedUI() {
    const collapsed = localStorage.getItem(FRIEND_NOTIFS_COLLAPSED_KEY) === "1";
    $("friendNotifsContainer")?.classList.toggle("hidden", collapsed);
    const btn = $("toggleFriendNotifsBtn");
    if (btn) {
      btn.textContent = collapsed ? "Expand" : "Collapse";
      btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    }
  }

  function renderFriendNotificationsPanel() {
    const el = $("friendNotifsContainer");
    if (!el) return;
    const list = friendsCache.notifications || [];
    const unread = list.filter((n) => !n.is_read);
    const read = list.filter((n) => n.is_read);

    if ($("friendNotifsCountPill")) {
      $("friendNotifsCountPill").textContent = unread.length > 0 ? `${unread.length} new` : String(list.length);
    }

    const renderRow = (n) => {
      const wishHit = n.type === "sighting" && typeof findWishListMatchForNotif === "function"
        ? findWishListMatchForNotif(n)
        : null;
      const typePill = wishHit
        ? `<span class="badge" style="background:rgba(16,185,129,0.2);border:1px solid rgba(16,185,129,0.45);color:#6ee7b7;">🎯 Wish List</span>`
        : n.type === "star_received"
          ? `<span class="badge" style="background:rgba(245,158,11,0.2);border:1px solid rgba(245,158,11,0.45);color:#fcd34d;">⭐ Starred</span>`
          : n.type === "badge"
            ? `<span class="badge" style="background:rgba(168,85,247,0.2);border:1px solid rgba(168,85,247,0.45);color:#d8b4fe;">🏆 Badge</span>`
            : n.type === "message"
              ? `<span class="badge" style="background:rgba(14,165,233,0.2);border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;">💬 Chat</span>`
              : "";
      return `
      <div class="friend-notif-item ${n.is_read ? "" : "unread"}"${wishHit ? ` style="border-color:rgba(16,185,129,0.45);"` : n.type === "star_received" ? ` style="border-color:rgba(245,158,11,0.4);"` : n.type === "message" ? ` style="border-color:rgba(56,189,248,0.38);"` : ""}>
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.45rem;flex-wrap:wrap;">
          <strong style="font-size:0.82rem;color:#fff;flex:1 1 180px;min-width:0;overflow-wrap:anywhere;">${escapeHtml(n.title)}</strong>
          <div style="display:flex;gap:0.3rem;flex-shrink:0;align-items:center;flex-wrap:wrap;">
            ${typePill}
            ${!n.is_read ? `<span class="badge badge-sign">New</span>` : ""}
          </div>
        </div>
        ${wishHit ? `<div style="font-size:0.74rem;font-weight:700;color:#6ee7b7;">Matches your Wish List target: ${escapeHtml(wishHit.commonName)}</div>` : ""}
        ${n.body ? `<div style="font-size:0.76rem;color:var(--text-secondary);">${escapeHtml(n.body)}</div>` : ""}
        <div class="encyc-item-sci">${escapeHtml(formatDisplayDate(n.created_at))}</div>
      </div>
    `;
    };

    if (!list.length) {
      el.innerHTML = `<div class="empty-state" style="padding:1rem;">No friend notifications yet. When friends log sightings or invite you to challenges, they appear here.</div>`;
      applyFriendNotifsCollapsedUI();
      return;
    }

    const unreadHtml = unread.length
      ? unread.map(renderRow).join("")
      : `<div style="font-size:0.78rem;color:var(--text-muted);padding:0.35rem 0.2rem;">All caught up — no new unread notifications.</div>`;

    const savedReadHtml = read.length
      ? `<details class="saved-notifs-details">
           <summary class="saved-notifs-summary">
             <span>Earlier / Saved Notifications (${read.length})</span>
           </summary>
           <div class="saved-notifs-body">
             ${read.slice(0, 30).map(renderRow).join("")}
           </div>
         </details>`
      : "";

    el.innerHTML = `${unreadHtml}${savedReadHtml}`;
    applyFriendNotifsCollapsedUI();
  }

  function renderFriendsLeaderboards() {
    const totalEl = $("totalPointsLeaderboard");
    const avgEl = $("avgPointsLeaderboard");
    const myPill = $("myPointsHeaderPill");
    if (!totalEl || !avgEl || !FRIENDS) return;

    const myId = CLOUD?.getCurrentUser()?.id;
    const byUser = new Map();

    // Always include yourself
    if (myId) {
      const myProf = friendsCache.myProfile || friendsCache.profileMap[myId] || {};
      byUser.set(myId, {
        userId: myId,
        name: myProf.display_name || myProf.username || "You",
        username: myProf.username || "",
        isMe: true,
        sightings: state.sightings || []
      });
    }

    // Include every accepted friend (even if 0 sightings yet)
    (friendsCache.friends || []).forEach((f) => {
      if (!f?.otherId || byUser.has(f.otherId)) return;
      byUser.set(f.otherId, {
        userId: f.otherId,
        name: f.profile?.display_name || f.profile?.username || "Friend",
        username: f.profile?.username || "",
        isMe: false,
        sightings: []
      });
    });

    // Attach lightweight score-only sightings for friends (no photo payload!)
    const scoreRows = friendsCache.friendScoreSightings?.length
      ? friendsCache.friendScoreSightings
      : friendsCache.friendSightings;
    (scoreRows || []).forEach((s) => {
      if (!s.user_id || s.user_id === myId) return;
      if (byUser.has(s.user_id)) {
        byUser.get(s.user_id).sightings.push(s);
      }
    });

    const players = Array.from(byUser.values()).map((p) => ({
      ...p,
      ...FRIENDS.computeUserScoreSummary(p.sightings)
    }));

    const me = players.find((p) => p.isMe);
    if (myPill && me) {
      myPill.textContent = `${me.totalPoints.toLocaleString()} pts • ${me.avgPoints.toFixed(1)} avg`;
    }

    const medal = (idx) => (idx === 0 ? "🥇" : (idx === 1 ? "🥈" : (idx === 2 ? "🥉" : `#${idx + 1}`)));

    // 1. Total Points Ranking
    const byTotal = [...players].sort((a, b) => (b.totalPoints - a.totalPoints) || (b.livingCount - a.livingCount));
    const maxTotal = Math.max(1, byTotal[0]?.totalPoints || 1);

    totalEl.innerHTML = byTotal.length ? byTotal.map((p, idx) => {
      const pct = Math.min(100, (p.totalPoints / maxTotal) * 100);
      const bestText = p.bestFind
        ? `Rarest: ${escapeHtml(p.bestFind.name)} (${escapeHtml(p.bestFind.tier)}${p.bestFind.variantLabel ? ` • ${escapeHtml(p.bestFind.variantLabel)}` : ""} · ${p.bestFind.points.toLocaleString()} pts)`
        : "No living sightings yet";
      return `
        <div class="lb-row ${p.isMe ? "is-me" : ""}">
          <div class="lb-row-top">
            <div class="lb-player">
              <span class="lb-rank-badge">${medal(idx)}</span>
              <span class="lb-name">${escapeHtml(p.name)}${p.isMe ? " (You)" : ""}</span>
            </div>
            <span class="lb-score-val">${p.totalPoints.toLocaleString()} pts</span>
          </div>
          <div class="taxon-bar-track" style="margin:0;">
            <div class="taxon-bar-fill" style="width:${pct}%;"></div>
          </div>
          <div class="lb-meta">
            <span>${p.livingCount} living sighting${p.livingCount === 1 ? "" : "s"}${(p.repeatZeroCount || 0) + (p.repeatReducedCount || 0) > 0 ? ` &bull; ${(p.repeatZeroCount || 0) + (p.repeatReducedCount || 0)} cooldown` : ""}</span>
            <span>${bestText}</span>
          </div>
        </div>
      `;
    }).join("") : `<div class="empty-state" style="padding:0.9rem;">Sign in and add friends to see rankings!</div>`;

    // 2. Average Score / Sighting Ranking (separate section!)
    const byAvg = [...players].sort((a, b) => (b.avgPoints - a.avgPoints) || (b.totalPoints - a.totalPoints));
    const maxAvg = Math.max(1, byAvg[0]?.avgPoints || 1);

    avgEl.innerHTML = byAvg.length ? byAvg.map((p, idx) => {
      const pct = Math.min(100, (p.avgPoints / maxAvg) * 100);
      const unscoredNote = p.livingCount > p.scoredCount
        ? `${p.livingCount - p.scoredCount} unscored`
        : "All scored";
      return `
        <div class="lb-row ${p.isMe ? "is-me" : ""}">
          <div class="lb-row-top">
            <div class="lb-player">
              <span class="lb-rank-badge">${medal(idx)}</span>
              <span class="lb-name">${escapeHtml(p.name)}${p.isMe ? " (You)" : ""}</span>
            </div>
            <span class="lb-score-val avg">${p.avgPoints.toFixed(1)} avg</span>
          </div>
          <div class="taxon-bar-track" style="margin:0;">
            <div class="taxon-bar-fill lb-bar-fill-avg" style="width:${pct}%;"></div>
          </div>
          <div class="lb-meta">
            <span>${p.livingCount} living sighting${p.livingCount === 1 ? "" : "s"} (${p.totalPoints.toLocaleString()} total)</span>
            <span>${unscoredNote}</span>
          </div>
        </div>
      `;
    }).join("") : `<div class="empty-state" style="padding:0.9rem;">No scores yet.</div>`;
  }

  function renderChallengesPanel() {
    const el = $("challengesContainer");
    if (!el) return;
    const challenges = friendsCache.challenges || [];
    $("challengesCountPill").textContent = String(challenges.length);

    if (!challenges.length) {
      el.innerHTML = `<div class="empty-state" style="padding:1.25rem;">No active wildlife challenges yet. Click <strong>+ Create Challenge</strong> to race family &amp; friends!</div>`;
      return;
    }

    const myId = CLOUD?.getCurrentUser()?.id;
    const allByUser = {};
    allByUser[myId] = state.sightings;
    const scoreRows = friendsCache.friendScoreSightings?.length
      ? friendsCache.friendScoreSightings
      : friendsCache.friendSightings;
    (scoreRows || []).forEach((s) => {
      if (!allByUser[s.user_id]) allByUser[s.user_id] = [];
      allByUser[s.user_id].push(s);
    });

    const cards = challenges.map((ch) => {
      const isCreator = ch.creator_id === myId;
      const isJoined = (ch.participantIds || []).includes(myId);
      const rules = ch.rules && typeof ch.rules === "object" ? ch.rules : {};
      const isUnlimited = Boolean(rules.unlimited);
      const goal = Math.max(1, Number(ch.goal_count) || 1);
      const ruleBadges = [];
      if (isUnlimited) ruleBadges.push(`<span class="badge" style="background:rgba(245,158,11,0.18);color:#fde68a;border:1px solid rgba(251,191,36,0.45);">&#128081; Unlimited (Most Wins)</span>`);
      if (ch.target_type === "count_domestic") ruleBadges.push(`<span class="badge badge-domestic">Domestic Only</span>`);
      else if (rules.includeDomestic) ruleBadges.push(`<span class="badge badge-domestic">+Domestic</span>`);
      if (ch.target_type === "count_signs") ruleBadges.push(`<span class="badge badge-sign">Signs &amp; Remains</span>`);
      else if (rules.includeSigns) ruleBadges.push(`<span class="badge badge-sign">+Signs &amp; Remains</span>`);
      if (!ruleBadges.length) ruleBadges.push(`<span class="badge badge-lc">Wild Living Only</span>`);

      const rawBoard = (ch.participantIds || []).map((uid) => {
        const prof = friendsCache.profileMap[uid] || { display_name: uid === myId ? "You" : "Friend", username: "" };
        const name = uid === myId ? `${prof.display_name || "You"} (You)` : (prof.display_name || prof.username || "Friend");
        const score = FRIENDS.scoreParticipantForChallenge(ch, allByUser[uid] || []);
        return { uid, name, score };
      }).sort((a, b) => b.score - a.score);
      const leaderScore = Math.max(1, rawBoard[0]?.score || 0);
      const leaderboard = rawBoard.map((p) => ({
        ...p,
        pct: isUnlimited ? (p.score > 0 ? Math.min(100, (p.score / leaderScore) * 100) : 0) : Math.min(100, (p.score / goal) * 100)
      }));

      const targetDescMap = isUnlimited
        ? {
            count_living: "Most sightings wins",
            count_unique_species: "Most unique species wins",
            count_taxon: `Most ${ch.target_value || "species"} wins`,
            find_species: `Most ${ch.target_value || "species"} finds wins`,
            count_signs: "Most signs / remains wins",
            count_domestic: "Most domestic animals wins"
          }
        : {
            count_living: `${goal} sightings`,
            count_unique_species: `${goal} unique species`,
            count_taxon: `${goal} ${ch.target_value || "species"}`,
            find_species: `Find ${ch.target_value || "species"}`,
            count_signs: `${goal} signs / remains`,
            count_domestic: `${goal} domestic animals`
          };

      return `
        <div class="challenge-card">
          <div class="challenge-card-head">
            <div class="challenge-card-info">
              <div class="challenge-card-title">${escapeHtml(ch.title)}</div>
              <div class="encyc-item-sci">${escapeHtml(targetDescMap[ch.target_type] || `${goal} goal`)} &bull; ${escapeHtml(ch.start_date)} &rarr; ${escapeHtml(ch.end_date)}</div>
              <div style="display:flex;gap:0.3rem;flex-wrap:wrap;margin-top:0.3rem;">${ruleBadges.join("")}</div>
            </div>
            <div class="challenge-card-actions">
              ${isCreator
                ? `<button type="button" class="card-action-btn danger" data-del-challenge="${escapeHtml(ch.id)}">Delete</button>`
                : (!isJoined ? `<button type="button" class="btn-primary btn-sm" data-join-challenge="${escapeHtml(ch.id)}">Join</button>` : `<span class="badge badge-lc">Joined</span>`)}
            </div>
          </div>
          ${ch.description ? `<div style="font-size:0.78rem;color:var(--text-secondary);">${escapeHtml(ch.description)}</div>` : ""}
          <div class="challenge-board">
            ${leaderboard.map((p, idx) => `
              <div class="challenge-player-row">
                <div class="challenge-player-top">
                  <span>${idx === 0 && p.score > 0 ? "🏆 " : ""}${escapeHtml(p.name)}</span>
                  <span style="font-family:var(--font-mono);color:${!isUnlimited && p.score >= goal ? "var(--emerald)" : (isUnlimited && idx === 0 && p.score > 0 ? "#fde047" : "var(--text-secondary)")};">${isUnlimited ? `${p.score} found` : `${p.score} / ${goal}`}</span>
                </div>
                <div class="taxon-bar-track" style="margin:0;">
                  <div class="taxon-bar-fill" style="width:${p.pct}%;"></div>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }).join("");

    el.innerHTML = `<div class="challenge-grid">${cards}</div>`;

    el.querySelectorAll("[data-del-challenge]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await FRIENDS.deleteChallenge(btn.dataset.delChallenge);
          showToast("Challenge Deleted", "Removed the challenge.", "info");
          loadAndRenderFriendsTab(false);
        } catch (err) {
          showToast("Error", err.message, "error");
        }
      });
    });
    el.querySelectorAll("[data-join-challenge]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await FRIENDS.joinChallenge(btn.dataset.joinChallenge);
          showToast("Joined Challenge!", "Your living sightings now count toward the leaderboard.", "success");
          loadAndRenderFriendsTab(false);
        } catch (err) {
          showToast("Error", err.message, "error");
        }
      });
    });
  }

  let friendSightingsFiltersBound = false;

  function renderFriendsSightingsOnly() {
    const el = $("friendsSightingsContainer");
    const sel = $("filterFriendSelect");
    if (!el) return;

    if (!friendSightingsFiltersBound) {
      friendSightingsFiltersBound = true;
      ["friendSightingsSearchInput", "friendSightingsTypeSelect", "friendSightingsGroupSelect", "friendSightingsStatusSelect", "friendSightingsMediaSelect", "friendSightingsSortSelect"].forEach((id) => {
        const node = $(id);
        if (!node) return;
        node.addEventListener(id === "friendSightingsSearchInput" ? "input" : "change", () => renderFriendsSightingsOnly());
      });
      $("friendSightingsClearBtn")?.addEventListener("click", () => {
        if ($("filterFriendSelect")) $("filterFriendSelect").value = "all";
        if ($("friendSightingsSearchInput")) $("friendSightingsSearchInput").value = "";
        if ($("friendSightingsTypeSelect")) $("friendSightingsTypeSelect").value = "all";
        if ($("friendSightingsGroupSelect")) $("friendSightingsGroupSelect").value = "all";
        if ($("friendSightingsStatusSelect")) $("friendSightingsStatusSelect").value = "all";
        if ($("friendSightingsMediaSelect")) $("friendSightingsMediaSelect").value = "all";
        if ($("friendSightingsSortSelect")) $("friendSightingsSortSelect").value = "newest";
        showOnlyStarredFriends = false;
        $("toggleStarredFriendsBtn")?.classList.remove("active");
        renderFriendsSightingsOnly();
      });
    }

    const allFriendRows = friendsCache.friendSightings || [];
    const grpSel = $("friendSightingsGroupSelect");
    if (grpSel) {
      const curGrp = grpSel.value || "all";
      const groups = Array.from(new Set(allFriendRows.map((s) => s.tax_group || s.tax_class || "").filter(Boolean))).sort();
      grpSel.innerHTML = [`<option value="all">All Groups (${groups.length})</option>`]
        .concat(groups.map((g) => `<option value="${escapeHtml(g)}"${g === curGrp ? " selected" : ""}>${escapeHtml(g)}</option>`))
        .join("");
    }

    const filterUid = sel?.value || "all";
    const q = String($("friendSightingsSearchInput")?.value || "").trim().toLowerCase();
    const typeFilter = $("friendSightingsTypeSelect")?.value || "all";
    const grpFilter = grpSel?.value || "all";
    const statusFilter = $("friendSightingsStatusSelect")?.value || "all";
    const mediaFilter = $("friendSightingsMediaSelect")?.value || "all";
    const sortMode = $("friendSightingsSortSelect")?.value || "newest";

    const hasActiveFilter = filterUid !== "all" || showOnlyStarredFriends || Boolean(q) || typeFilter !== "all" || grpFilter !== "all" || statusFilter !== "all" || mediaFilter !== "all";
    $("friendSightingsClearBtn")?.classList.toggle("hidden", !hasActiveFilter);

    const mySpeciesKeys = typeFilter === "unseen"
      ? new Set(state.sightings.map(getSpeciesKeyFromSighting).filter(Boolean))
      : null;

    const rows = allFriendRows.filter((s) => {
      if (filterUid !== "all" && s.user_id !== filterUid) return false;
      if (showOnlyStarredFriends && !isSightingStarred(s.user_id, s.id)) return false;

      const isDom = s.origin === "domestic" || String(s.tax_group || "").toLowerCase().includes("domestic");
      const isLiving = !isDom && (s.condition || "alive") === "alive";
      if (typeFilter === "living" && !isLiving) return false;
      if (typeFilter === "signs" && (isDom || isLiving)) return false;
      if (typeFilter === "domestic" && !isDom) return false;
      if (typeFilter === "unseen") {
        const spKey = String(s.scientific_name || s.common_name || "").trim().toLowerCase();
        if (spKey && mySpeciesKeys.has(spKey)) return false;
      }

      if (grpFilter !== "all" && (s.tax_group || s.tax_class || "") !== grpFilter) return false;
      if (statusFilter !== "all" && (s.conservation || "DD") !== statusFilter) return false;

      if (mediaFilter === "photo" && !s.photo) return false;
      if (mediaFilter === "video" && !s.video_path) return false;
      if (mediaFilter === "audio" && !s.audio_path) return false;

      if (q) {
        const prof = friendsCache.profileMap?.[s.user_id];
        const hay = [
          s.common_name, s.scientific_name, s.location, s.notes, s.tax_group, s.tax_class, s.family, s.genus,
          prof?.display_name, prof?.username
        ].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    rows.sort((a, b) => {
      if (sortMode === "oldest") return String(a.datetime || "").localeCompare(String(b.datetime || ""));
      if (sortMode === "alpha") return String(a.common_name || "").localeCompare(String(b.common_name || ""));
      if (sortMode === "rarity") {
        const ra = Number(a.rarity?.score ?? -1);
        const rb = Number(b.rarity?.score ?? -1);
        return rb - ra;
      }
      if (sortMode === "points") {
        const pa = FRIENDS ? FRIENDS.getSightingPoints(a) : 0;
        const pb = FRIENDS ? FRIENDS.getSightingPoints(b) : 0;
        return pb - pa;
      }
      return String(b.datetime || "").localeCompare(String(a.datetime || ""));
    });

    $("friendsSightingsCountPill").textContent = hasActiveFilter
      ? `${rows.length} / ${allFriendRows.length}`
      : String(rows.length);

    if (!rows.length) {
      el.innerHTML = `<div class="empty-state" style="padding:1.25rem;">${hasActiveFilter ? "No friends' sightings match these filters. Try clearing one!" : (friendsCache.friends.length ? "No sightings shared by your accepted friends yet." : "Accept a friend request to see family &amp; friends' sightings here. Only friends can view each other's sightings.")}</div>`;
      return;
    }

    el.innerHTML = `<div class="friend-sightings-grid">${rows.map((s) => buildFriendCardHtml(s, true)).join("")}</div>`;

    el.querySelectorAll("[data-star-id]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        toggleStarSighting(btn.dataset.starOwner, btn.dataset.starId, btn.dataset.starLabel || "Sighting");
      });
    });
    el.querySelectorAll("[data-friend-lightbox]").forEach((img) => {
      img.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const raw = img.dataset.friendLightbox || "";
        const idx = raw.indexOf("::");
        if (idx !== -1) openFriendPhotoLightbox(raw.slice(0, idx), raw.slice(idx + 2));
      });
    });
    el.querySelectorAll("[data-open-friend-encyc]").forEach((card) => {
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("button, a, [data-friend-lightbox], audio")) return;
        const raw = card.dataset.openFriendEncyc || "";
        const idx = raw.indexOf("::");
        if (idx !== -1) openEncyclopediaForFriendSighting(raw.slice(0, idx), raw.slice(idx + 2));
      });
    });
    bindAudioPlayButtons(el);
  }

  function formatChatTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    return sameDay
      ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : d.toLocaleDateString([], { month: "short", day: "numeric" }) + " " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  function renderChatFriendsList() {
    const listEl = $("chatFriendsList");
    if (!listEl) return;
    const friends = friendsCache.friends || [];
    if (!friends.length) {
      listEl.innerHTML = `<div style="font-size:0.78rem;color:var(--text-muted);padding:0.6rem;">No accepted friends yet. Add family or friends above to unlock private chat!</div>`;
      return;
    }

    listEl.innerHTML = friends.map((f) => {
      const name = f.profile?.display_name || f.profile?.username || "Friend";
      const init = name.slice(0, 2).toUpperCase();
      const active = friendsCache.activeChatFriendId === f.otherId;
      const unread = friendsCache.unreadChatByFriend?.[f.otherId] || 0;
      return `
        <button type="button" class="chat-friend-btn ${active ? "active" : ""}" data-select-chat-friend="${escapeHtml(f.otherId)}">
          <span class="chat-friend-btn-meta">
            <span class="friend-avatar-sm" style="width:28px;height:28px;font-size:0.7rem;">${escapeHtml(init)}</span>
            <span style="min-width:0;">
              <div class="chat-friend-btn-name">${escapeHtml(name)}</div>
              <div class="encyc-item-sci" style="font-size:0.68rem;">@${escapeHtml(f.profile?.username || "")}</div>
            </span>
          </span>
          ${unread > 0 ? `<span class="chat-unread-dot">${unread}</span>` : ""}
        </button>
      `;
    }).join("");

    listEl.querySelectorAll("[data-select-chat-friend]").forEach((btn) => {
      btn.addEventListener("click", () => openFriendChat(btn.dataset.selectChatFriend, false));
    });
  }

  function renderChatThread() {
    const header = $("chatThreadHeader");
    const area = $("chatMessagesArea");
    const input = $("chatMessageInput");
    const sendBtn = $("chatSendBtn");
    if (!header || !area || !input || !sendBtn) return;

    const fid = friendsCache.activeChatFriendId;
    const friend = (friendsCache.friends || []).find((f) => f.otherId === fid);
    if (!friend) {
      header.innerHTML = `<span style="color:var(--text-muted);font-size:0.84rem;">${friendsCache.friends.length ? "Select a friend on the left to start chatting." : "Add and accept a friend to start chatting."}</span>`;
      area.innerHTML = `<div class="empty-state" style="padding:2rem 1rem;">Only accepted friends can message each other here. Conversations update live!</div>`;
      input.disabled = true;
      sendBtn.disabled = true;
      return;
    }

    const name = friend.profile?.display_name || friend.profile?.username || "Friend";
    const init = name.slice(0, 2).toUpperCase();
    header.innerHTML = `
      <div class="friend-row-meta">
        <div class="friend-avatar-sm" style="width:28px;height:28px;font-size:0.7rem;">${escapeHtml(init)}</div>
        <div>
          <div style="font-weight:700;font-size:0.88rem;color:#fff;">${escapeHtml(name)}</div>
          <div class="encyc-item-sci">@${escapeHtml(friend.profile?.username || "")} &bull; Friends-only chat</div>
        </div>
      </div>
    `;
    input.disabled = false;
    input.placeholder = `Message ${name}...`;
    sendBtn.disabled = false;

    const myId = CLOUD?.getCurrentUser()?.id;
    const msgs = friendsCache.chatMessages || [];
    if (!msgs.length) {
      area.innerHTML = `<div class="empty-state" style="padding:2rem 1rem;">No messages yet with <strong>${escapeHtml(name)}</strong>. Say hello!</div>`;
      return;
    }

    area.innerHTML = msgs.map((m) => {
      const mine = m.sender_id === myId;
      return `
        <div class="chat-msg-row ${mine ? "mine" : "theirs"}" data-chat-msg-id="${escapeHtml(m.id)}">
          <div class="chat-bubble">${escapeHtml(m.body)}</div>
          <div class="chat-msg-meta">
            <span>${escapeHtml(formatChatTime(m.created_at))}</span>
            ${mine ? buildReadReceiptHtml("direct", m) : ""}
            ${mine ? `<button type="button" class="chat-msg-del-btn" data-del-chat-msg="${escapeHtml(m.id)}" title="Delete message">Delete</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    area.scrollTop = area.scrollHeight;

    area.querySelectorAll("[data-del-chat-msg]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const mid = btn.dataset.delChatMsg;
          await FRIENDS.deleteChatMessage(mid);
          friendsCache.chatMessages = friendsCache.chatMessages.filter((x) => x.id !== mid);
          renderChatThread();
        } catch (err) {
          showToast("Error", err.message, "error");
        }
      });
    });
  }

  async function openFriendChat(friendId, showToastMsg = false) {
    if (!FRIENDS || !CLOUD?.getCurrentUser() || !friendId) return;
    activeChatMode = "direct";
    syncChatModeUI();
    friendsCache.activeChatFriendId = friendId;
    renderChatFriendsList();
    renderChatThread();

    try {
      const msgs = await FRIENDS.fetchChatMessages(friendId);
      if (friendsCache.activeChatFriendId !== friendId) return;
      friendsCache.chatMessages = msgs;
      const hasUnreadFromThem = msgs.some((m) => m.sender_id === friendId && !m.is_read);
      if (friendsCache.unreadChatByFriend[friendId] || hasUnreadFromThem) {
        friendsCache.unreadChatByFriend[friendId] = 0;
        FRIENDS.markChatRead(friendId).catch(() => {});
        renderChatFriendsList();
        updateFriendsTabBadge();
      }
      renderChatThread();
      if (showToastMsg) showToast("Chat Updated", "Messages refreshed.", "success");
    } catch (err) {
      setFriendsStatus(`Could not load messages: ${err.message}`, "warn");
    }
  }

  async function handleSendChatSubmit(e) {
    e.preventDefault();
    if (!FRIENDS) return;
    if (activeChatMode === "groups") {
      if (!activeGroupId) return;
      const input = $("chatMessageInput");
      const sendBtn = $("chatSendBtn");
      const text = input.value.trim();
      if (!text) return;
      sendBtn.disabled = true;
      input.disabled = true;
      try {
        const sent = await FRIENDS.sendGroupMessage(activeGroupId, text);
        input.value = "";
        if (!groupMessages.some((m) => m.id === sent.id)) {
          groupMessages.push(sent);
        }
        renderGroupChatThread();
      } catch (err) {
        showToast("Message Failed", err.message || "Could not send group message.", "error");
      } finally {
        sendBtn.disabled = false;
        input.disabled = false;
        input.focus();
      }
      return;
    }
    if (activeChatMode === "pool") {
      const input = $("chatMessageInput");
      const sendBtn = $("chatSendBtn");
      const text = input.value.trim();
      if (!text) return;
      sendBtn.disabled = true;
      input.disabled = true;
      try {
        const sent = await FRIENDS.sendPoolMessage(text);
        input.value = "";
        if (!poolMessages.some((m) => m.id === sent.id)) {
          poolMessages.push(sent);
        }
        setPoolLastSeen(sent.created_at);
        unreadPoolCount = 0;
        updateFriendsTabBadge();
        renderPoolChatThread();
      } catch (err) {
        showToast("Message Failed", err.message || "Could not post message.", "error");
      } finally {
        sendBtn.disabled = false;
        input.disabled = false;
        input.focus();
      }
      return;
    }
    if (!friendsCache.activeChatFriendId) return;
    const input = $("chatMessageInput");
    const sendBtn = $("chatSendBtn");
    const text = input.value.trim();
    if (!text) return;

    sendBtn.disabled = true;
    input.disabled = true;
    try {
      const sent = await FRIENDS.sendChatMessage(friendsCache.activeChatFriendId, text);
      input.value = "";
      if (!friendsCache.chatMessages.some((m) => m.id === sent.id)) {
        friendsCache.chatMessages.push(sent);
      }
      renderChatThread();
    } catch (err) {
      showToast("Message Failed", err.message || "Could not send message.", "error");
    } finally {
      sendBtn.disabled = false;
      input.disabled = false;
      input.focus();
    }
  }

  const recentChatNotifIds = new Set();
  function markChatNotifDelivered(key) {
    if (!key) return;
    recentChatNotifIds.add(String(key));
    if (recentChatNotifIds.size > 120) {
      const first = recentChatNotifIds.values().next().value;
      recentChatNotifIds.delete(first);
    }
  }

  function ensureChatRealtimeSubscription() {
    if (!FRIENDS || !CLOUD?.getCurrentUser()) return;
    FRIENDS.subscribeToIncomingMessages(
      (msg) => {
        const myId = CLOUD.getCurrentUser()?.id;
        if (!myId) return;
        const otherId = msg.sender_id === myId ? msg.recipient_id : msg.sender_id;

        if (activePageTab === "friends" && activeChatMode === "direct" && friendsCache.activeChatFriendId === otherId) {
          if (!friendsCache.chatMessages.some((m) => m.id === msg.id)) {
            friendsCache.chatMessages.push(msg);
            renderChatThread();
          }
          if (msg.recipient_id === myId && !msg.is_read) {
            FRIENDS.markChatRead(otherId).catch(() => {});
          }
          markChatNotifDelivered(`dm:${msg.id}`);
        } else if (msg.recipient_id === myId) {
          friendsCache.unreadChatByFriend[msg.sender_id] = (friendsCache.unreadChatByFriend[msg.sender_id] || 0) + 1;
          renderChatFriendsList();
          updateFriendsTabBadge();
          const senderProf = friendsCache.profileMap[msg.sender_id];
          const senderName = senderProf?.display_name || senderProf?.username || "A friend";
          const preview = msg.body.length > 80 ? `${msg.body.slice(0, 77)}...` : msg.body;
          markChatNotifDelivered(`dm:${msg.id}`);
          deliverAlertNotification({
            title: `💬 Message from ${senderName}`,
            body: preview,
            toastKind: "info",
            category: "message",
            tag: `ws-msg-${msg.sender_id}`,
            duration: 6000
          });
        }
      },
      (deletedId) => {
        const before = friendsCache.chatMessages.length;
        friendsCache.chatMessages = friendsCache.chatMessages.filter((m) => m.id !== deletedId);
        if (friendsCache.chatMessages.length !== before) renderChatThread();
      },
      (updatedMsg) => {
        const myId = CLOUD.getCurrentUser()?.id;
        if (!myId || !updatedMsg?.id) return;
        const idx = friendsCache.chatMessages.findIndex((m) => m.id === updatedMsg.id);
        let becameRead = false;
        if (idx >= 0) {
          becameRead = !friendsCache.chatMessages[idx].is_read && Boolean(updatedMsg.is_read);
          friendsCache.chatMessages[idx] = { ...friendsCache.chatMessages[idx], ...updatedMsg };
          if (activePageTab === "friends" && activeChatMode === "direct") renderChatThread();
        } else if (updatedMsg.sender_id === myId && updatedMsg.is_read) {
          becameRead = true;
        }
        if (becameRead && updatedMsg.sender_id === myId) {
          maybeNotifyReadReceipt(`dm:${updatedMsg.recipient_id}`, updatedMsg.recipient_id, "Read your direct message.");
        }
      }
    );

    if (typeof FRIENDS.subscribeToMessageReads === "function") {
      FRIENDS.subscribeToMessageReads((row) => {
        const myId = CLOUD.getCurrentUser()?.id;
        if (!myId || !row?.message_id) return;
        const added = storeReadRow(row.chat_type, row);
        if (row.chat_type === "pool") {
          const msg = poolMessages.find((m) => m.id === row.message_id);
          if (activePageTab === "friends" && activeChatMode === "pool") renderPoolChatThread();
          if (added && msg?.sender_id === myId) {
            maybeNotifyReadReceipt(`pool`, row.user_id, "Read your message in All-Friends Chat.");
          }
        } else if (row.chat_type === "group") {
          const msg = groupMessages.find((m) => m.id === row.message_id);
          if (activePageTab === "friends" && activeChatMode === "groups") renderGroupChatThread();
          if (added && msg?.sender_id === myId) {
            const grp = chatGroups.find((g) => g.id === msg.group_id);
            maybeNotifyReadReceipt(`grp:${msg.group_id}`, row.user_id, grp ? `Read your message in ${grp.name}.` : "Read your group message.");
          }
        }
      });
    }

    if (typeof FRIENDS.subscribeToPoolMessages === "function") {
      FRIENDS.subscribeToPoolMessages(
        (msg) => {
          const myId = CLOUD.getCurrentUser()?.id;
          if (!myId) return;
          if (!poolMessages.some((m) => m.id === msg.id)) {
            poolMessages.push(msg);
          }
          if (activePageTab === "friends" && activeChatMode === "pool") {
            setPoolLastSeen(msg.created_at);
            unreadPoolCount = 0;
            if (msg.sender_id !== myId && typeof FRIENDS.markMessagesRead === "function") {
              FRIENDS.markMessagesRead("pool", [msg.id]).catch(() => {});
            }
            renderPoolChatThread();
            updateFriendsTabBadge();
            markChatNotifDelivered(`pool:${msg.id}`);
          } else if (msg.sender_id !== myId) {
            recomputeUnreadPoolCount();
            updateFriendsTabBadge();
            const senderProf = friendsCache.profileMap?.[msg.sender_id];
            const senderName = senderProf?.display_name || senderProf?.username || "A friend";
            const preview = msg.body.length > 80 ? `${msg.body.slice(0, 77)}...` : msg.body;
            markChatNotifDelivered(`pool:${msg.id}`);
            deliverAlertNotification({
              title: `💬 ${senderName} in All-Friends Chat`,
              body: preview,
              toastKind: "info",
              category: "message",
              tag: `ws-pool-${msg.id}`,
              duration: 6000
            });
          }
        },
        (deletedId) => {
          const before = poolMessages.length;
          poolMessages = poolMessages.filter((m) => m.id !== deletedId);
          recomputeUnreadPoolCount();
          updateFriendsTabBadge();
          if (activeChatMode === "pool" && poolMessages.length !== before) renderPoolChatThread();
        }
      );
    }

    if (typeof FRIENDS.subscribeToGroupMessages === "function") {
      FRIENDS.subscribeToGroupMessages(
        (msg) => {
          const myId = CLOUD.getCurrentUser()?.id;
          if (!myId) return;
          if (activePageTab === "friends" && activeChatMode === "groups" && msg.group_id === activeGroupId) {
            if (!groupMessages.some((m) => m.id === msg.id)) {
              groupMessages.push(msg);
              renderGroupChatThread();
            }
            if (msg.sender_id !== myId && typeof FRIENDS.markMessagesRead === "function") {
              FRIENDS.markMessagesRead("group", [msg.id]).catch(() => {});
            }
            markChatNotifDelivered(`grp:${msg.id}`);
          } else if (msg.sender_id !== myId) {
            const grp = chatGroups.find((g) => g.id === msg.group_id);
            const senderProf = friendsCache.profileMap?.[msg.sender_id];
            const senderName = senderProf?.display_name || senderProf?.username || "A friend";
            const preview = msg.body.length > 80 ? `${msg.body.slice(0, 77)}...` : msg.body;
            markChatNotifDelivered(`grp:${msg.id}`);
            deliverAlertNotification({
              title: grp ? `💬 ${senderName} in ${grp.name}` : `💬 ${senderName} in Group Chat`,
              body: preview,
              toastKind: "info",
              category: "message",
              tag: `ws-grp-${msg.id}`,
              duration: 6000
            });
          }
        },
        (deletedId) => {
          const before = groupMessages.length;
          groupMessages = groupMessages.filter((m) => m.id !== deletedId);
          if (activeChatMode === "groups" && groupMessages.length !== before) renderGroupChatThread();
        }
      );
    }

    if (typeof FRIENDS.subscribeToNotifications === "function") {
      FRIENDS.subscribeToNotifications((notif) => {
        if (!friendsCache.notifications.some((n) => n.id === notif.id)) {
          friendsCache.notifications.unshift(notif);
          renderFriendNotificationsPanel();
          updateFriendsTabBadge();
        }
        if (notif.type === "message") {
          const p = notif.payload || {};
          const dedupeKey = p.messageId
            ? `dm:${p.messageId}`
            : p.poolMessageId
              ? `pool:${p.poolMessageId}`
              : p.groupMessageId
                ? `grp:${p.groupMessageId}`
                : `notif:${notif.id}`;
          if (!recentChatNotifIds.has(dedupeKey)) {
            markChatNotifDelivered(dedupeKey);
            deliverAlertNotification({
              title: notif.title || "💬 New Chat Message",
              body: notif.body || "",
              toastKind: "info",
              category: "message",
              tag: `ws-notif-${notif.id}`,
              duration: 6500
            });
          }
        } else {
          const wishHit = notif.type === "sighting" && typeof findWishListMatchForNotif === "function"
            ? findWishListMatchForNotif(notif)
            : null;
          if (wishHit) {
            markWishListNotifAlerted(notif.id);
            deliverAlertNotification({
              title: `🎯 Wish List Spotted: ${wishHit.commonName}!`,
              body: `${notif.title || "A friend spotted a species on your Wish List!"}${notif.body ? ` — ${notif.body}` : ""}`,
              toastKind: "success",
              category: "wishlist",
              tag: `ws-wish-${notif.id}`,
              duration: 8500
            });
          } else {
            const toastKind = (notif.type === "badge" || notif.type === "star_received") ? "success" : "info";
            deliverAlertNotification({
              title: notif.title || "Friend Update",
              body: notif.body || "",
              toastKind,
              category: notif.type,
              tag: `ws-notif-${notif.id}`,
              duration: 6500
            });
          }
        }
      });
    }
  }

  async function loadAndRenderFriendsTab(showToastMsg = false) {
    if (!FRIENDS || !CLOUD) return;
    const signedIn = Boolean(CLOUD.getCurrentUser());
    $("friendsSignedOutCard")?.classList.toggle("hidden", signedIn);
    $("friendsSignedInGrid")?.classList.toggle("hidden", !signedIn);
    if (!signedIn) return;

    setFriendsStatus("Loading friends, chat, notifications & challenges...", "info");

    try {
      const results = await Promise.allSettled([
        FRIENDS.ensureMyProfile(),
        FRIENDS.fetchFriendsOverview(),
        FRIENDS.fetchFriendsSightings(),
        FRIENDS.fetchFriendsScoreSightings(),
        FRIENDS.fetchNotifications(),
        FRIENDS.fetchChallenges(),
        FRIENDS.fetchUnreadChatCounts(),
        typeof FRIENDS.fetchFriendsOfFriends === "function" ? FRIENDS.fetchFriendsOfFriends() : Promise.resolve([])
      ]);

      const [profRes, ovRes, sigRes, scoreRes, notifRes, chalRes, unreadRes, fofRes] = results;
      const errors = [];

      const myProfile = profRes.status === "fulfilled" ? profRes.value : friendsCache.myProfile;
      if (profRes.status === "rejected") errors.push(`Profile: ${profRes.reason?.message || "error"}`);

      const overview = ovRes.status === "fulfilled"
        ? ovRes.value
        : { friends: friendsCache.friends, incoming: friendsCache.incoming, outgoing: friendsCache.outgoing, profileMap: friendsCache.profileMap };
      if (ovRes.status === "rejected") errors.push(`Friends: ${ovRes.reason?.message || "error"}`);

      const friendSightings = sigRes.status === "fulfilled" ? sigRes.value : friendsCache.friendSightings;
      if (sigRes.status === "rejected") errors.push(`Sightings: ${sigRes.reason?.message || "error"}`);

      const friendScoreSightings = scoreRes.status === "fulfilled" ? scoreRes.value : friendsCache.friendScoreSightings;

      const notifications = notifRes.status === "fulfilled" ? notifRes.value : friendsCache.notifications;
      if (notifRes.status === "rejected") errors.push(`Notifications: ${notifRes.reason?.message || "error"}`);

      const challenges = chalRes.status === "fulfilled" ? chalRes.value : friendsCache.challenges;
      if (chalRes.status === "rejected") errors.push(`Challenges: ${chalRes.reason?.message || "error"}`);

      const unreadChatByFriend = unreadRes.status === "fulfilled" ? unreadRes.value : friendsCache.unreadChatByFriend;
      const friendsOfFriends = fofRes?.status === "fulfilled" && Array.isArray(fofRes.value) ? fofRes.value : (friendsCache.friendsOfFriends || []);

      const acceptedIds = new Set((overview.friends || []).map((f) => f.otherId));
      const nextActiveChat = acceptedIds.has(friendsCache.activeChatFriendId)
        ? friendsCache.activeChatFriendId
        : (overview.friends?.[0]?.otherId || "");

      friendsCache = {
        ...friendsCache,
        myProfile,
        friends: overview.friends || [],
        incoming: overview.incoming || [],
        outgoing: overview.outgoing || [],
        friendsOfFriends,
        profileMap: overview.profileMap || {},
        friendSightings: friendSightings || [],
        friendScoreSightings: friendScoreSightings || [],
        notifications: notifications || [],
        challenges: challenges || [],
        activeChatFriendId: nextActiveChat,
        unreadChatByFriend: unreadChatByFriend || {}
      };

      if (myProfile) {
        $("myFriendCodeText").textContent = myProfile.friend_code;
        $("myUsernameText").textContent = `@${myProfile.username}`;
      }

      // Check unread friend sightings that arrived while offline against unfound Wish List targets
      if (typeof checkUnreadNotificationsForWishList === "function") {
        checkUnreadNotificationsForWishList(friendsCache.notifications);
      }

      // Populate friend filter dropdown
      const sel = $("filterFriendSelect");
      if (sel) {
        const cur = sel.value || "all";
        sel.innerHTML = [`<option value="all">All Friends (${friendsCache.friends.length})</option>`]
          .concat(friendsCache.friends.map((f) =>
            `<option value="${escapeHtml(f.otherId)}"${f.otherId === cur ? " selected" : ""}>${escapeHtml(f.profile.display_name || f.profile.username)}</option>`
          )).join("");
      }

      renderFriendsListPanel();
      renderFriendNotificationsPanel();
      renderChatFriendsList();
      renderFriendsLeaderboards();
      renderChallengesPanel();
      renderFriendsSightingsOnly();
      syncStarredFromCloud();
      updateFriendsTabBadge();
      ensureChatRealtimeSubscription();

      syncChatModeUI();
      if (activeChatMode === "pool") {
        loadPoolMessages(false);
        loadChatGroupsAndActive(false);
      } else if (activeChatMode === "groups") {
        loadChatGroupsAndActive(false);
        loadPoolMessages(false);
      } else if (nextActiveChat) {
        openFriendChat(nextActiveChat, false);
        loadPoolMessages(false);
        loadChatGroupsAndActive(false);
      } else {
        renderChatThread();
        loadPoolMessages(false);
        loadChatGroupsAndActive(false);
      }

      if (errors.length) {
        setFriendsStatus(`Some friends data failed to load: ${errors.join(" • ")}`, "warn");
      } else {
        setFriendsStatus("");
        if (showToastMsg) showToast("Refreshed", "Friends, chat, notifications & challenges updated.", "success");
      }
    } catch (err) {
      setFriendsStatus(`Could not load friends data: ${err.message}`, "warn");
    }
  }

  async function handleAddFriendSubmit(e) {
    e.preventDefault();
    const val = $("addFriendInput").value.trim();
    if (!val) {
      setFriendsStatus("Enter a Friend Code (WS-...) or @username.", "warn");
      return;
    }
    const btn = $("sendFriendReqBtn");
    btn.disabled = true;
    setFriendsStatus("Sending friend request...", "info");
    try {
      const res = await FRIENDS.sendFriendRequest(val);
      $("addFriendInput").value = "";
      setFriendsStatus(`Friend request sent to ${res.target.display_name || res.target.username}!`, "success");
      showToast("Request Sent!", `Sent to ${res.target.display_name || res.target.username}.`, "success");
      loadAndRenderFriendsTab(false);
    } catch (err) {
      setFriendsStatus(err.message || "Could not send request.", "warn");
    } finally {
      btn.disabled = false;
    }
  }

  async function handleMarkNotifsRead() {
    if (!FRIENDS) return;
    await FRIENDS.markAllNotificationsRead();
    friendsCache.notifications.forEach((n) => { n.is_read = true; });
    renderFriendNotificationsPanel();
    updateFriendsTabBadge();
  }

  function updateChallengeTargetInputUI() {
    const t = $("challengeTypeSelect").value;
    const wrap = $("challengeTargetValueWrap");
    const label = $("challengeTargetValueLabel");
    if (t === "count_taxon") {
      wrap.classList.remove("hidden");
      label.textContent = "Taxon Group (e.g. Birds, Reptiles, Insects, Aves)";
    } else if (t === "find_species") {
      wrap.classList.remove("hidden");
      label.textContent = "Specific Species Name (e.g. Painted Bunting)";
      $("challengeGoalInput").value = "1";
    } else {
      wrap.classList.add("hidden");
    }
    if (t === "count_domestic" && $("challengeIncludeDomestic")) {
      $("challengeIncludeDomestic").checked = true;
    }
    if (t === "count_signs" && $("challengeIncludeSigns")) {
      $("challengeIncludeSigns").checked = true;
    }
  }

  function openCreateChallengeModal() {
    if (!CLOUD?.getCurrentUser()) {
      openModal("authModal");
      return;
    }
    $("challengeForm").reset();
    if ($("challengeUnlimitedCheck")) $("challengeUnlimitedCheck").checked = false;
    if ($("challengeGoalInput")) $("challengeGoalInput").disabled = false;
    if ($("challengeGoalHint")) $("challengeGoalHint").textContent = "(goal to reach)";
    const today = new Date();
    const nextWeek = new Date(Date.now() + 7 * 86400000);
    const pad = (n) => String(n).padStart(2, "0");
    $("challengeStartDate").value = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    $("challengeEndDate").value = `${nextWeek.getFullYear()}-${pad(nextWeek.getMonth() + 1)}-${pad(nextWeek.getDate())}`;
    updateChallengeTargetInputUI();

    const inv = $("challengeInviteList");
    if (!friendsCache.friends.length) {
      inv.innerHTML = `<div style="grid-column:1/-1;font-size:0.78rem;color:var(--text-muted);">No accepted friends yet — you can still create a solo challenge and invite them later!</div>`;
    } else {
      inv.innerHTML = friendsCache.friends.map((f) => `
        <label class="alert-rank-item">
          <span style="font-size:0.78rem;color:var(--text);">${escapeHtml(f.profile.display_name || f.profile.username)}</span>
          <input type="checkbox" data-invite-friend="${escapeHtml(f.otherId)}" checked />
        </label>
      `).join("");
    }
    openModal("challengeModal");
  }

  async function handleCreateChallengeSubmit(e) {
    e.preventDefault();
    if (!FRIENDS) return;
    const title = $("challengeTitleInput").value.trim();
    const endDate = $("challengeEndDate").value;
    if (!title || !endDate) {
      showToast("Missing Fields", "Enter a challenge title and end date.", "warn");
      return;
    }
    const inviteIds = Array.from(document.querySelectorAll("input[data-invite-friend]:checked"))
      .map((cb) => cb.dataset.inviteFriend);

    const btn = $("saveChallengeBtn");
    btn.disabled = true;
    try {
      await FRIENDS.createChallenge({
        title,
        description: $("challengeDescInput").value.trim(),
        targetType: $("challengeTypeSelect").value,
        targetValue: $("challengeTargetValueInput").value.trim(),
        goalCount: $("challengeUnlimitedCheck")?.checked ? 1 : (Number($("challengeGoalInput").value) || 1),
        startDate: $("challengeStartDate").value,
        endDate,
        inviteIds,
        rules: {
          includeDomestic: Boolean($("challengeIncludeDomestic")?.checked),
          includeSigns: Boolean($("challengeIncludeSigns")?.checked),
          unlimited: Boolean($("challengeUnlimitedCheck")?.checked)
        }
      });
      closeModal("challengeModal");
      showToast("Challenge Created!", `"${title}" is live! Invited friends received a notification.`, "success");
      loadAndRenderFriendsTab(false);
    } catch (err) {
      showToast("Error", err.message, "error");
    } finally {
      btn.disabled = false;
    }
  }

  async function initCloudAuth() {
    if (!CLOUD || !CLOUD.isAvailable()) return;
    try {
      await CLOUD.getSession();
      updateAuthUI();
      if (CLOUD.getCurrentUser()) {
        syncCloudProfile("merge", true);
        if (FRIENDS) {
          FRIENDS.ensureMyProfile().then((prof) => {
            if (prof) friendsCache.myProfile = prof;
            if (activePageTab === "friends") loadAndRenderFriendsTab(false);
            else {
              Promise.all([
                FRIENDS.fetchNotifications(),
                FRIENDS.fetchFriendsOverview(),
                FRIENDS.fetchUnreadChatCounts(),
                FRIENDS.fetchFriendsSightings(),
                FRIENDS.fetchFriendsScoreSightings(),
                FRIENDS.fetchChallenges()
              ])
                .then(([notifs, ov, unreadChat, frSightings, frScores, challenges]) => {
                  friendsCache.notifications = notifs;
                  friendsCache.incoming = ov.incoming;
                  friendsCache.friends = ov.friends || [];
                  friendsCache.profileMap = ov.profileMap || {};
                  friendsCache.unreadChatByFriend = unreadChat || {};
                  friendsCache.friendSightings = frSightings || [];
                  friendsCache.friendScoreSightings = frScores || [];
                  friendsCache.challenges = challenges || [];
                  syncStarredFromCloud();
                  loadAndRenderCollectiveTab(false);
                  updateFriendsTabBadge();
                  ensureChatRealtimeSubscription();
                  renderAll();
                }).catch(() => {});
            }
          }).catch(() => {});
        }
      }
      CLOUD.onAuthStateChange((event, session) => {
        updateAuthUI();
        if (event === "PASSWORD_RECOVERY" && session?.user) {
          openModal("authModal");
          setCloudActionStatus("Recovery link verified! Enter a new password below and click Update.", "info");
          setTimeout(() => $("newPasswordInput")?.focus(), 80);
        } else if (event === "SIGNED_IN" && session?.user) {
          syncCloudProfile("merge", true);
          if (FRIENDS) {
            FRIENDS.ensureMyProfile().then(() => {
              if (activePageTab === "friends") loadAndRenderFriendsTab(false);
              else ensureChatRealtimeSubscription();
            }).catch(() => {});
          }
        }
      });
    } catch {
      // stay gracefully in offline local mode
    }
  }

  function buildVariantOptions() {
    const sel = $("inputVariant");
    const opts = DATA.VARIANT_MUTATION_OPTIONS || [];
    if (!sel || !opts.length) return;
    sel.innerHTML = opts.map((o) =>
      `<option value="${escapeHtml(o.key)}">${escapeHtml(o.label)} (${o.bonus > 0 ? `+${o.bonus.toLocaleString()} pts` : "+0 pts"})</option>`
    ).join("");
  }

  // ==================== v78: Offline Queue, CSV, Taxonomy Cleanup, Share Card, Wish List, Trips & Year Recap ====================
  const OFFLINE_QUEUE_KEY = "wildspot_offline_queue_v1";
  const WISHLIST_KEY = "wildspot_wishlist_v1";
  const TRIPS_KEY = "wildspot_trips_v1";
  const ACTIVE_TRIP_KEY = "wildspot_active_trip_v1";

  let offlineQueue = [];
  let wishList = [];
  let pastTrips = [];
  let activeTrip = null;

  // --- 1) Offline Sighting Sync Queue ---
  function loadOfflineQueue() {
    try {
      const raw = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
      offlineQueue = Array.isArray(raw) ? raw : [];
    } catch { offlineQueue = []; }
    updateOfflineQueueUI();
  }
  function saveOfflineQueue() {
    try { localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(offlineQueue)); } catch {}
    updateOfflineQueueUI();
  }
  function enqueueOfflineSighting(sighting) {
    if (!sighting || !sighting.id) return;
    offlineQueue = offlineQueue.filter((q) => q.id !== sighting.id);
    offlineQueue.push({ id: sighting.id, commonName: sighting.commonName, sighting, queuedAt: new Date().toISOString() });
    saveOfflineQueue();
  }
  function removeFromOfflineQueue(id) {
    const next = offlineQueue.filter((q) => q.id !== id);
    if (next.length !== offlineQueue.length) {
      offlineQueue = next;
      saveOfflineQueue();
    }
  }
  function updateOfflineQueueUI() {
    const n = offlineQueue.length;
    const quickBtn = $("quickOfflineSyncBtn");
    const quickText = $("quickOfflineSyncText");
    if (quickBtn) quickBtn.classList.toggle("hidden", n === 0);
    if (quickText) quickText.textContent = `${n} pending sync`;
    const desc = $("offlineQueueDesc");
    if (desc) {
      desc.textContent = n === 0
        ? "All caught up! Sightings logged without cell signal auto-save here and upload when you reconnect."
        : `${n} sighting${n === 1 ? "" : "s"} waiting to upload to the cloud (saved safely on this device).`;
    }
    const syncBtn = $("syncOfflineQueueBtn");
    if (syncBtn) syncBtn.disabled = n === 0;
  }
  async function flushOfflineQueue() {
    if (!offlineQueue.length) return;
    if (!CLOUD || !CLOUD.getCurrentUser()) {
      showToast("Sign In to Sync", `${offlineQueue.length} offline sighting(s) ready — sign in to upload.`, "info");
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      showToast("Still Offline", "Connect to Wi-Fi or cell service to upload queued sightings.", "warn");
      return;
    }
    let synced = 0;
    const remaining = [];
    for (const item of offlineQueue) {
      try {
        const latest = state.sightings.find((s) => s.id === item.id) || item.sighting;
        await CLOUD.upsertSighting(latest);
        synced++;
      } catch {
        remaining.push(item);
      }
    }
    offlineQueue = remaining;
    saveOfflineQueue();
    if (synced > 0) {
      setSyncDotState("synced");
      showToast("Offline Queue Synced!", `Uploaded ${synced} sighting${synced === 1 ? "" : "s"} to the cloud.`, "success");
    }
  }

  // --- 2) Export CSV Spreadsheet ---
  function downloadCsvExport() {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "Common Name", "Scientific Name", "Condition", "Status", "Origin", "Variant",
      "Conservation", "Date/Time", "Location", "Lat", "Lng",
      "Kingdom", "Phylum", "Class", "Order", "Group", "Family", "Genus",
      "Rarity Tier", "WildSpot Points", "Notes"
    ];
    const rows = state.sightings.map((s) => {
      const bd = FRIENDS ? FRIENDS.getSightingPointsBreakdown(s) : { total: 0 };
      return [
        s.commonName, s.scientificName, s.condition, s.status, s.origin, s.variant || "standard",
        s.conservation, s.datetime, s.location, s.lat ?? "", s.lng ?? "",
        s.kingdom, s.phylum, s.taxClass, s.order, s.group, s.family, s.genus,
        s.rarity?.tier || "", bd.total || 0, s.notes || ""
      ].map(esc).join(",");
    });
    const csv = [headers.map(esc).join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wildspot-sightings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast("CSV Exported!", `Downloaded ${rows.length} sightings to spreadsheet CSV.`, "success");
  }

  // --- 3) Standardize Taxonomy Cleanup Tool ---
  function cleanupTaxonomyTypos() {
    const FIXES = {
      phylum: { "artropoda": "Arthropoda", "anthophyta": "Tracheophyta", "mollusk": "Mollusca", "chordates": "Chordata" },
      taxClass: { "fishes": "Actinopterygii", "fish": "Actinopterygii", "amphibians": "Amphibia", "reptiles": "Reptilia", "birds": "Aves", "mammals": "Mammalia", "insects": "Insecta", "arachnids": "Arachnida" },
      group: { "fish": "Fishes", "bird": "Birds", "reptile": "Reptiles", "amphibian": "Amphibians", "mammal": "Mammals", "insect": "Insects", "arachnid": "Arachnids", "plant": "Plants", "fungus": "Fungi", "mollusk": "Mollusks" },
      kingdom: { "animals": "Animalia", "animal": "Animalia", "plants": "Plantae", "plant": "Plantae", "fungus": "Fungi" }
    };
    let fixedCount = 0;
    const touched = [];
    state.sightings.forEach((s) => {
      let changed = false;
      Object.entries(FIXES).forEach(([field, map]) => {
        const raw = String(s[field] || "").trim().replace(/\s+/g, " ");
        if (!raw) return;
        const mapped = map[raw.toLowerCase()];
        const next = mapped || raw;
        if (next !== s[field]) {
          s[field] = next;
          changed = true;
        }
      });
      if (changed) {
        fixedCount++;
        touched.push(s);
      }
    });
    if (fixedCount === 0) {
      showToast("All Clean!", "No taxonomy typos or duplicates were found across your sightings.", "info");
      return;
    }
    saveSightings(true);
    renderAll();
    touched.forEach((s) => { if (typeof cloudUpsertSightingBg === "function") cloudUpsertSightingBg(s); });
    showToast("Taxonomy Standardized!", `Cleaned up ${fixedCount} sighting${fixedCount === 1 ? "" : "s"}!`, "success");
  }

  // --- 4) Shareable Sighting Trading Card PNG ---
  async function generateAndShareSightingCard(id) {
    const s = state.sightings.find((x) => x.id === id);
    if (!s) return;
    const W = 1080, H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");

    // Rich crimson-obsidian gradient background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#120609");
    bg.addColorStop(0.55, "#1f0b12");
    bg.addColorStop(1, "#08090d");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // Subtle card border glow
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 10;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    // Header
    ctx.fillStyle = "#fca5a5";
    ctx.font = "bold 32px Inter, sans-serif";
    ctx.fillText("WILDSPOT SIGHTING CARD", 84, 118);

    // Photo frame
    const imgBoxX = 84, imgBoxY = 160, imgBoxW = W - 168, imgBoxH = 660;
    ctx.fillStyle = "#09090b";
    ctx.fillRect(imgBoxX, imgBoxY, imgBoxW, imgBoxH);
    if (s.photo) {
      await new Promise((resolve) => {
        const im = new Image();
        im.crossOrigin = "anonymous";
        im.onload = () => {
          const ratio = Math.max(imgBoxW / im.width, imgBoxH / im.height);
          const nw = im.width * ratio, nh = im.height * ratio;
          const sx = (imgBoxW - nw) / 2, sy = (imgBoxH - nh) / 2;
          ctx.save();
          ctx.beginPath(); ctx.rect(imgBoxX, imgBoxY, imgBoxW, imgBoxH); ctx.clip();
          ctx.drawImage(im, imgBoxX + sx, imgBoxY + sy, nw, nh);
          ctx.restore();
          resolve();
        };
        im.onerror = resolve;
        im.src = s.photo;
      });
    } else {
      ctx.fillStyle = "#52525b";
      ctx.font = "bold 54px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(pickTaxonBadgeGlyph(s.commonName || s.group, "family"), W / 2, imgBoxY + imgBoxH / 2 + 18);
      ctx.textAlign = "left";
    }
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 4;
    ctx.strokeRect(imgBoxX, imgBoxY, imgBoxW, imgBoxH);

    // Original photo ownership watermark strip inside photo frame
    if (s.photo) {
      const author = getMyPhotoAuthorName();
      ctx.fillStyle = "rgba(6, 78, 59, 0.88)";
      ctx.fillRect(imgBoxX + 18, imgBoxY + imgBoxH - 64, 560, 46);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.85)";
      ctx.lineWidth = 2;
      ctx.strokeRect(imgBoxX + 18, imgBoxY + imgBoxH - 64, 560, 46);
      ctx.fillStyle = "#a7f3d0";
      ctx.font = "bold 24px Inter, sans-serif";
      ctx.fillText(`✓ ORIGINAL PHOTO • BY ${String(author).toUpperCase().slice(0, 22)}`, imgBoxX + 34, imgBoxY + imgBoxH - 33);
    }

    // Species Info
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 58px Inter, sans-serif";
    ctx.fillText(String(s.commonName || "Unknown").slice(0, 28), 84, 908);

    ctx.fillStyle = "#d4d4d8";
    ctx.font = "italic 36px Inter, sans-serif";
    ctx.fillText(String(s.scientificName || "").slice(0, 42), 84, 962);

    const bd = FRIENDS ? FRIENDS.getSightingPointsBreakdown(s) : { total: 0 };
    ctx.fillStyle = "#fde047";
    ctx.font = "800 52px Inter, sans-serif";
    ctx.fillText(`${Number(bd.total || 0).toLocaleString()} PTS`, 84, 1052);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 30px Inter, sans-serif";
    ctx.fillText(`${s.rarity?.tier || getConservationMeta(s.conservation).label}  •  ${getConditionMeta(s.condition).label}`, 84, 1108);
    ctx.fillText(`📍 ${String(s.location || "").slice(0, 42)}`, 84, 1184);
    ctx.fillText(`📅 ${formatDisplayDate(s.datetime)}`, 84, 1236);

    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    if (!blob) return;
    const fname = `wildspot-${String(s.commonName || "card").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    const file = new File([blob], fname, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `${s.commonName} — WildSpot Card` }); return; } catch {}
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = fname; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast("Card Downloaded!", `Saved ${fname} — ready to share!`, "success");
  }

  // --- 5) Target / Wish List ("Still Want to Find") ---
  function loadWishList() {
    try {
      const raw = JSON.parse(localStorage.getItem(WISHLIST_KEY) || "[]");
      wishList = Array.isArray(raw) ? raw : [];
    } catch { wishList = []; }
    updateWishListBadge();
  }
  function saveWishList() {
    try { localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishList)); } catch {}
    updateWishListBadge();
  }
  function updateWishListBadge() {
    const remaining = wishList.filter((w) => !w.found).length;
    if ($("wishListCountBadge")) $("wishListCountBadge").textContent = String(remaining);
  }
  const WISHLIST_NOTIF_SEEN_KEY = "wildspot_wishlist_notified_ids_v1";
  function getWishListNotifSeenSet() {
    try {
      const arr = JSON.parse(localStorage.getItem(WISHLIST_NOTIF_SEEN_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch {
      return new Set();
    }
  }
  function markWishListNotifAlerted(notifId) {
    if (!notifId) return;
    try {
      const set = getWishListNotifSeenSet();
      set.add(String(notifId));
      const trimmed = Array.from(set).slice(-120);
      localStorage.setItem(WISHLIST_NOTIF_SEEN_KEY, JSON.stringify(trimmed));
    } catch {}
  }
  function findWishListMatchForNotif(notif) {
    if (!notif || notif.type !== "sighting" || !Array.isArray(wishList) || !wishList.length) return null;
    const cn = String(notif.payload?.commonName || "").toLowerCase().trim();
    const sn = String(notif.payload?.scientificName || "").toLowerCase().trim();
    const titleStr = String(notif.title || "").toLowerCase();
    for (const w of wishList) {
      if (w.found) continue;
      const wc = String(w.commonName || "").toLowerCase().trim();
      if (wc.length < 2) continue;
      if ((cn && (cn.includes(wc) || wc.includes(cn))) || (sn && sn.includes(wc)) || (!cn && titleStr.includes(wc))) {
        return w;
      }
    }
    return null;
  }
  function checkUnreadNotificationsForWishList(notifs) {
    if (!Array.isArray(notifs) || !notifs.length) return;
    const seen = getWishListNotifSeenSet();
    let hitCount = 0;
    for (const n of notifs) {
      if (!n || n.is_read || n.type !== "sighting" || seen.has(String(n.id))) continue;
      const wishHit = findWishListMatchForNotif(n);
      if (!wishHit) continue;
      markWishListNotifAlerted(n.id);
      if (hitCount < 3) {
        deliverAlertNotification({
          title: `🎯 Wish List Spotted: ${wishHit.commonName}!`,
          body: `${n.title || "A friend spotted a species on your Wish List!"}${n.body ? ` — ${n.body}` : ""}`,
          toastKind: "success",
          category: "wishlist",
          tag: `ws-wish-${n.id}`,
          duration: 8500
        });
      }
      hitCount++;
    }
  }
  function markWishListFoundIfMatched(sighting) {
    const cn = String(sighting?.commonName || "").toLowerCase().trim();
    const sn = String(sighting?.scientificName || "").toLowerCase().trim();
    let hit = null;
    wishList.forEach((w) => {
      if (w.found) return;
      const wc = String(w.commonName || "").toLowerCase().trim();
      if (wc && (cn.includes(wc) || wc.includes(cn) || (sn && sn.includes(wc)))) {
        w.found = true;
        w.foundAt = new Date().toISOString();
        hit = w;
      }
    });
    if (hit) {
      saveWishList();
      deliverAlertNotification({
        title: "🎯 Wish List Check-Off!",
        body: `You finally found "${hit.commonName}"!`,
        toastKind: "success",
        category: "wishlist",
        tag: `ws-wish-self-${hit.commonName}`,
        duration: 6500
      });
    }
  }
  function renderWishListModal() {
    const box = $("wishListContainer");
    if (!box) return;
    if (!wishList.length) {
      box.innerHTML = `<div class="empty-state" style="padding:1.25rem;">No targets yet! Add dream species you want to spot (like Painted Bunting or Indigo Snake).</div>`;
      return;
    }
    box.innerHTML = wishList.map((w, idx) => `
      <div class="wish-item-card ${w.found ? "is-found" : ""}">
        <div style="min-width:0;">
          <div style="font-weight:700;font-size:0.88rem;color:${w.found ? "#6ee7b7" : "#fff"};">
            ${w.found ? "&#10003; " : "&#127919; "}${escapeHtml(w.commonName)}
          </div>
          <div style="font-size:0.72rem;color:var(--text-secondary);">
            ${w.found ? "Found & checked off!" : escapeHtml(w.season || "Anytime — still searching")}
          </div>
        </div>
        <div style="display:flex;gap:0.35rem;flex-shrink:0;">
          ${!w.found ? `<button type="button" class="btn-primary btn-sm" data-wish-log="${idx}">Found It!</button>` : ""}
          <button type="button" class="card-action-btn danger" data-wish-del="${idx}">&times;</button>
        </div>
      </div>
    `).join("");
    box.querySelectorAll("[data-wish-log]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const w = wishList[Number(btn.dataset.wishLog)];
        if (!w) return;
        closeModal("wishListModal");
        openLogModalWithPrefill({ commonName: w.commonName }, false);
      });
    });
    box.querySelectorAll("[data-wish-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        wishList.splice(Number(btn.dataset.wishDel), 1);
        saveWishList();
        renderWishListModal();
      });
    });
  }

  // --- 6) Field Trip / Session Mode ---
  function loadTrips() {
    try {
      const raw = JSON.parse(localStorage.getItem(TRIPS_KEY) || "[]");
      pastTrips = Array.isArray(raw) ? raw : [];
    } catch { pastTrips = []; }
    try {
      const act = JSON.parse(localStorage.getItem(ACTIVE_TRIP_KEY) || "null");
      activeTrip = act && act.id ? act : null;
    } catch { activeTrip = null; }
    updateActiveTripBanner();
  }
  function saveTrips() {
    try {
      localStorage.setItem(TRIPS_KEY, JSON.stringify(pastTrips));
      if (activeTrip) localStorage.setItem(ACTIVE_TRIP_KEY, JSON.stringify(activeTrip));
      else localStorage.removeItem(ACTIVE_TRIP_KEY);
    } catch {}
    updateActiveTripBanner();
  }
  function getTripStats(tripId) {
    const finds = state.sightings.filter((s) => s.tripId === tripId);
    const pts = finds.reduce((sum, s) => sum + (FRIENDS ? FRIENDS.getSightingPointsBreakdown(s).total : 0), 0);
    const species = new Set(finds.map((s) => (s.scientificName || s.commonName || "").toLowerCase())).size;
    return { count: finds.length, species, pts };
  }
  function updateActiveTripBanner() {
    const banner = $("activeTripBanner");
    const dot = $("tripLiveDot");
    const label = $("tripsBtnLabel");
    if (!activeTrip) {
      banner?.classList.add("hidden");
      dot?.classList.add("hidden");
      if (label) label.textContent = "Field Trips";
      return;
    }
    const st = getTripStats(activeTrip.id);
    banner?.classList.remove("hidden");
    dot?.classList.remove("hidden");
    if (label) label.textContent = "Active Trip";
    if ($("activeTripBannerTitle")) $("activeTripBannerTitle").textContent = activeTrip.name;
    if ($("activeTripBannerMeta")) $("activeTripBannerMeta").textContent = `${st.count} sighting${st.count === 1 ? "" : "s"} • ${st.species} species • ${st.pts.toLocaleString()} pts`;
  }
  function endActiveFieldTrip() {
    if (!activeTrip) return;
    const st = getTripStats(activeTrip.id);
    const finished = { ...activeTrip, endedAt: new Date().toISOString(), ...st };
    pastTrips.unshift(finished);
    activeTrip = null;
    saveTrips();
    renderTripsModal();
    showToast("Trip Completed!", `"${finished.name}": ${st.count} finds, ${st.pts.toLocaleString()} pts!`, "success", { duration: 6000 });
  }
  function renderTripsModal() {
    const actCard = $("tripsActiveCard");
    if (actCard) {
      if (activeTrip) {
        const st = getTripStats(activeTrip.id);
        actCard.classList.remove("hidden");
        actCard.innerHTML = `
          <div>
            <h4 style="color:#6ee7b7;">● Active: ${escapeHtml(activeTrip.name)}</h4>
            <p>${escapeHtml(activeTrip.location || "Any location")} ${activeTrip.weather ? `• ${escapeHtml(activeTrip.weather)}` : ""} — <strong>${st.count} finds</strong> (${st.pts.toLocaleString()} pts)</p>
          </div>
          <button type="button" id="modalEndTripBtn" class="btn-primary btn-sm">End Trip</button>
        `;
        $("modalEndTripBtn")?.addEventListener("click", endActiveFieldTrip);
      } else {
        actCard.classList.add("hidden");
      }
    }
    const hist = $("tripsHistoryContainer");
    if (!hist) return;
    if (!pastTrips.length) {
      hist.innerHTML = `<div class="empty-state" style="padding:1rem;">No completed trips yet — start one above before your next outing!</div>`;
      return;
    }
    hist.innerHTML = pastTrips.map((t, idx) => `
      <div class="trip-item-card">
        <div style="min-width:0;">
          <div style="font-weight:700;font-size:0.86rem;color:#fff;">${escapeHtml(t.name)}</div>
          <div style="font-size:0.72rem;color:var(--text-secondary);">
            ${escapeHtml(formatDisplayDate(t.startedAt))} • ${escapeHtml(t.location || "Various")} • <strong>${t.count || 0} finds</strong> • ${(t.pts || 0).toLocaleString()} pts
          </div>
        </div>
        <button type="button" class="card-action-btn danger" data-del-trip="${idx}">&times;</button>
      </div>
    `).join("");
    hist.querySelectorAll("[data-del-trip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pastTrips.splice(Number(btn.dataset.delTrip), 1);
        saveTrips();
        renderTripsModal();
      });
    });
  }

  // --- 7) YouTube Music-Style "WildSpot Recap" (Year-in-Review!) ---
  const RECAP_SLIDE_THEMES = [
    "linear-gradient(155deg, #450a0a 0%, #881337 50%, #d97706 100%)",
    "linear-gradient(155deg, #1e1b4b 0%, #6d28d9 52%, #db2777 100%)",
    "linear-gradient(155deg, #064e3b 0%, #0f766e 55%, #0284c7 100%)",
    "linear-gradient(155deg, #3b0764 0%, #9d174d 50%, #f59e0b 100%)",
    "linear-gradient(155deg, #0f172a 0%, #1d4ed8 55%, #06b6d4 100%)",
    "linear-gradient(155deg, #14532d 0%, #4d7c0f 55%, #eab308 100%)",
    "linear-gradient(155deg, #172554 0%, #7c2d12 58%, #dc2626 100%)",
    "linear-gradient(155deg, #09090b 0%, #7f1d1d 52%, #b45309 100%)"
  ];
  let recapSlides = [];
  let recapIndex = 0;
  let recapPaused = false;
  let recapAutoTimer = null;
  let recapCurrentStats = null;

  function stopRecapAutoTimer() {
    if (recapAutoTimer) {
      clearTimeout(recapAutoTimer);
      recapAutoTimer = null;
    }
  }
  function scheduleRecapAutoAdvance() {
    stopRecapAutoTimer();
    if (recapPaused || $("recapModal")?.classList.contains("hidden")) return;
    if (recapIndex >= recapSlides.length - 1) return;
    recapAutoTimer = setTimeout(() => {
      goToRecapSlide(recapIndex + 1);
    }, 6500);
  }

  let recapMode = "year"; // "year" | "month" | "season"

  const FULL_MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const SHORT_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function getSeasonKeyForDate(d) {
    const m = d.getMonth(); // 0=Jan..11=Dec
    const y = d.getFullYear();
    if (m === 11) return `${y}-winter`; // Dec starts Winter YYYY–(YYYY+1)
    if (m <= 1) return `${y - 1}-winter`; // Jan/Feb belong to prior Dec's Winter
    if (m <= 4) return `${y}-spring`;
    if (m <= 7) return `${y}-summer`;
    return `${y}-fall`;
  }

  function formatSeasonLabel(key) {
    const [yrStr, sName] = String(key || "").split("-");
    const yr = Number(yrStr);
    if (sName === "winter") return `❄️ Winter ${yr}–${String(yr + 1).slice(-2)}`;
    if (sName === "spring") return `🌸 Spring ${yr}`;
    if (sName === "summer") return `☀️ Summer ${yr}`;
    return `🍂 Fall ${yr}`;
  }

  function getSeasonMonths(key) {
    const sName = String(key || "").split("-")[1];
    if (sName === "winter") return [{ m: 11, lbl: "Dec" }, { m: 0, lbl: "Jan" }, { m: 1, lbl: "Feb" }];
    if (sName === "spring") return [{ m: 2, lbl: "Mar" }, { m: 3, lbl: "Apr" }, { m: 4, lbl: "May" }];
    if (sName === "summer") return [{ m: 5, lbl: "Jun" }, { m: 6, lbl: "Jul" }, { m: 7, lbl: "Aug" }];
    return [{ m: 8, lbl: "Sep" }, { m: 9, lbl: "Oct" }, { m: 10, lbl: "Nov" }];
  }

  function getRecapPeriods(mode) {
    if (mode === "month") {
      const set = new Set();
      state.sightings.forEach((s) => {
        const d = new Date(s.datetime);
        if (!Number.isNaN(d.getTime())) {
          set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
        }
      });
      const sorted = Array.from(set).sort().reverse();
      return sorted.map((val) => {
        const [y, m] = val.split("-").map(Number);
        return { value: val, label: `${FULL_MONTH_NAMES[m - 1]} ${y}` };
      });
    }
    if (mode === "season") {
      const orderRank = { winter: 4, fall: 3, summer: 2, spring: 1 };
      const set = new Set();
      state.sightings.forEach((s) => {
        const d = new Date(s.datetime);
        if (!Number.isNaN(d.getTime())) set.add(getSeasonKeyForDate(d));
      });
      const sorted = Array.from(set).sort((a, b) => {
        const [ya, sa] = a.split("-");
        const [yb, sb] = b.split("-");
        return (Number(yb) - Number(ya)) || ((orderRank[sb] || 0) - (orderRank[sa] || 0));
      });
      return sorted.map((val) => ({ value: val, label: formatSeasonLabel(val) }));
    }
    const years = Array.from(new Set(state.sightings.map((s) => {
      const d = new Date(s.datetime);
      return !Number.isNaN(d.getTime()) ? String(d.getFullYear()) : null;
    }).filter(Boolean))).sort().reverse();
    return [...years.map((y) => ({ value: y, label: y })), { value: "all", label: "All Time" }];
  }

  function computeRecapStats(periodFilter, mode = recapMode) {
    const list = state.sightings.filter((s) => {
      if (periodFilter === "all") return true;
      const d = new Date(s.datetime);
      if (Number.isNaN(d.getTime())) return false;
      if (mode === "month") {
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        return ym === String(periodFilter);
      }
      if (mode === "season") {
        return getSeasonKeyForDate(d) === String(periodFilter);
      }
      return String(d.getFullYear()) === String(periodFilter);
    });
    const wild = list.filter((s) => countsAsWildLiving(s));
    const signs = list.filter((s) => !countsAsWildLiving(s) && !isDomesticSighting(s));
    const uniqueSpecies = new Set(wild.map((s) => (s.scientificName || s.commonName || "").toLowerCase())).size;
    let totalPts = 0, variantCount = 0, rarest = null, rarestPts = -1;
    const groupCounts = new Map();
    const locCounts = new Map();
    const months = Array(12).fill(0);
    const dayCounts = new Map();
    const weekSet = new Set();
    const daySet = new Set();

    list.forEach((s) => {
      const bd = FRIENDS ? FRIENDS.getSightingPointsBreakdown(s) : { total: 0, variantBonus: 0 };
      const pts = Number(bd.total || 0);
      totalPts += pts;
      if (bd.variantBonus >= 100) variantCount++;
      if (countsAsWildLiving(s) && pts > rarestPts) { rarestPts = pts; rarest = { s, pts }; }
      const g = s.group || s.taxClass || s.kingdom || "Wildlife";
      if (countsAsWildLiving(s)) groupCounts.set(g, (groupCounts.get(g) || 0) + 1);
      const loc = String(s.location || "").split(",")[0].trim() || "Field";
      locCounts.set(loc, (locCounts.get(loc) || 0) + 1);
      const d = new Date(s.datetime);
      if (!Number.isNaN(d.getTime())) {
        months[d.getMonth()]++;
        const dayNum = d.getDate();
        dayCounts.set(dayNum, (dayCounts.get(dayNum) || 0) + 1);
        daySet.add(dayNum);
        const jan1 = new Date(d.getFullYear(), 0, 1);
        const wk = Math.ceil(((d - jan1) / 86400000 + jan1.getDay() + 1) / 7);
        weekSet.add(d.getFullYear() * 100 + wk);
      }
    });

    // Longest streak (days for Monthly, weeks for Seasonal & Yearly)
    let maxStreak = 0;
    let streakUnit = "week";
    if (mode === "month") {
      streakUnit = "day";
      const sortedDays = Array.from(daySet).sort((a, b) => a - b);
      let cur = sortedDays.length ? 1 : 0;
      maxStreak = cur;
      for (let i = 1; i < sortedDays.length; i++) {
        if (sortedDays[i] - sortedDays[i - 1] === 1) cur++;
        else cur = 1;
        if (cur > maxStreak) maxStreak = cur;
      }
    } else {
      const sortedWeeks = Array.from(weekSet).sort((a, b) => a - b);
      let cur = sortedWeeks.length ? 1 : 0;
      maxStreak = cur;
      for (let i = 1; i < sortedWeeks.length; i++) {
        if (sortedWeeks[i] - sortedWeeks[i - 1] === 1 || sortedWeeks[i] - sortedWeeks[i - 1] === 49) cur++;
        else cur = 1;
        if (cur > maxStreak) maxStreak = cur;
      }
    }

    const topGroup = Array.from(groupCounts.entries()).sort((a, b) => b[1] - a[1])[0] || ["Wildlife", 0];
    const topLoc = Array.from(locCounts.entries()).sort((a, b) => b[1] - a[1])[0] || ["Your Area", 0];
    const badges = computeFirstDiscoveryBadges().length;
    const avgPts = wild.length ? (totalPts / wild.length) : 0;

    let label = periodFilter === "all" ? "All-Time" : String(periodFilter);
    let modeTitle = "Year";
    let chartBars = [];
    let peakLabel = "—";
    let peakCount = 0;
    let peakHeading = "Peak Month";

    if (mode === "month" && /^\d{4}-\d{2}$/.test(String(periodFilter))) {
      const [y, m] = String(periodFilter).split("-").map(Number);
      label = `${FULL_MONTH_NAMES[m - 1]} ${y}`;
      modeTitle = "Month";
      peakHeading = "Peak Week";
      const daysInMonth = new Date(y, m, 0).getDate();
      const wkBuckets = [0, 0, 0, 0, 0];
      for (let dn = 1; dn <= daysInMonth; dn++) {
        const c = dayCounts.get(dn) || 0;
        wkBuckets[Math.min(4, Math.floor((dn - 1) / 7))] += c;
      }
      chartBars = wkBuckets.map((cnt, i) => ({ lbl: `W${i + 1}`, full: `Week ${i + 1}`, cnt }));
      const topDay = Array.from(dayCounts.entries()).sort((a, b) => b[1] - a[1])[0];
      if (topDay) {
        peakLabel = `${SHORT_MONTH_NAMES[m - 1]} ${topDay[0]}`;
        peakCount = topDay[1];
        peakHeading = "Peak Day";
      }
    } else if (mode === "season" && /^\d{4}-/.test(String(periodFilter))) {
      label = formatSeasonLabel(periodFilter);
      modeTitle = "Season";
      peakHeading = "Peak Month";
      const sMonths = getSeasonMonths(periodFilter);
      chartBars = sMonths.map(({ m, lbl }) => ({ lbl, full: FULL_MONTH_NAMES[m], cnt: months[m] }));
      const best = chartBars.slice().sort((a, b) => b.cnt - a.cnt)[0];
      if (best && best.cnt > 0) { peakLabel = best.full; peakCount = best.cnt; }
    } else {
      chartBars = SHORT_MONTH_NAMES.map((lbl, i) => ({ lbl: lbl[0], full: SHORT_MONTH_NAMES[i], cnt: months[i] }));
      const peakIdx = months.indexOf(Math.max(...months, 0));
      peakLabel = SHORT_MONTH_NAMES[peakIdx] || "—";
      peakCount = months[peakIdx] || 0;
    }

    return {
      mode,
      modeTitle,
      label,
      totalSightings: list.length,
      wildCount: wild.length,
      signsCount: signs.length,
      uniqueSpecies,
      totalPts,
      avgPts,
      variantCount,
      rarest,
      topGroup,
      topGroupPct: wild.length ? Math.round((topGroup[1] / wild.length) * 100) : 0,
      topLoc,
      uniqueLocs: locCounts.size,
      months,
      chartBars,
      peakHeading,
      peakMonth: peakLabel,
      peakMonthCount: peakCount,
      maxStreak,
      streakUnit,
      badges
    };
  }

  function buildRecapSlides(st) {
    const rarestHtml = st.rarest
      ? `<div class="recap-kicker">Your Rarest Find</div>
         ${st.rarest.s.photo ? `<div class="recap-photo-spotlight"><img src="${escapeHtml(st.rarest.s.photo)}" alt="${escapeHtml(st.rarest.s.commonName)}" /></div>` : ""}
         <h2 class="recap-hero-title">${escapeHtml(st.rarest.s.commonName)}</h2>
         <div class="recap-hero-num" style="font-size:2.4rem;color:#fde047;">+${st.rarest.pts.toLocaleString()} PTS</div>
         <p class="recap-hero-sub">${escapeHtml(st.rarest.s.rarity?.tier || getConservationMeta(st.rarest.s.conservation).label)} • ${escapeHtml(st.rarest.s.location)}</p>`
      : `<div class="recap-kicker">Your Rarest Find</div>
         <h2 class="recap-hero-title">Log a wild sighting to unlock!</h2>`;

    const maxM = Math.max(...st.chartBars.map((b) => b.cnt), 1);
    const barChart = `<div class="recap-bar-chart">${st.chartBars.map((b) => {
      const h = b.cnt > 0 ? Math.max(10, Math.round((b.cnt / maxM) * 95)) : 4;
      const isPeak = b.cnt > 0 && b.cnt === Math.max(...st.chartBars.map((x) => x.cnt), 0);
      return `<div class="recap-bar-col" title="${escapeHtml(b.full)}: ${b.cnt}"><div class="recap-bar-fill ${isPeak ? "peak" : ""}" style="height:${h}%;"></div><span class="recap-bar-lbl">${escapeHtml(b.lbl)}</span></div>`;
    }).join("")}</div>`;

    const streakLbl = `${st.maxStreak} ${st.streakUnit}${st.maxStreak === 1 ? "" : "s"}`;

    return [
      `<div class="recap-kicker">${escapeHtml(st.modeTitle)}ly Recap</div>
       <h2 class="recap-hero-title">Your Wildest ${escapeHtml(st.label)}</h2>
       <div class="recap-hero-num">${st.totalSightings}</div>
       <p class="recap-hero-sub">total sightings logged across <strong>${st.uniqueSpecies}</strong> wild species. Tap right to explore your highlight reel!</p>`,

      `<div class="recap-kicker">WildSpot Score</div>
       <div class="recap-hero-num" style="color:#fde047;">${st.totalPts.toLocaleString()}</div>
       <h2 class="recap-hero-title">Total Points Earned</h2>
       <p class="recap-hero-sub">Averaging <strong>${st.avgPts.toFixed(1)} pts</strong> per wild sighting${st.variantCount ? ` — including <strong>${st.variantCount}</strong> rare color variant${st.variantCount === 1 ? "" : "s"}!` : "!"}</p>`,

      `<div class="recap-kicker">Top Taxonomic Group</div>
       <h2 class="recap-hero-title">You were a<br>${escapeHtml(st.topGroup[0])} Explorer</h2>
       <div class="recap-hero-num">${st.topGroupPct}%</div>
       <p class="recap-hero-sub"><strong>${st.topGroup[1]}</strong> of your wild sightings belonged to ${escapeHtml(st.topGroup[0])}!</p>`,

      rarestHtml,

      `<div class="recap-kicker">${escapeHtml(st.peakHeading)} &amp; Streak</div>
       <h2 class="recap-hero-title">${escapeHtml(st.peakMonth)} was your biggest ${st.mode === "month" ? "day" : "month"}</h2>
       ${barChart}
       <p class="recap-hero-sub"><strong>${st.peakMonthCount}</strong> finds on/in ${escapeHtml(st.peakMonth)} • Best streak: <strong>${streakLbl}</strong> straight!</p>`,

      `<div class="recap-kicker">Field Signs &amp; Badges</div>
       <div class="recap-stat-grid">
         <div class="recap-stat-tile"><strong>${st.uniqueSpecies}</strong><span>Wild Species</span></div>
         <div class="recap-stat-tile"><strong>${st.signsCount}</strong><span>Tracks / Calls / Signs</span></div>
         <div class="recap-stat-tile"><strong>${st.badges}</strong><span>Medals Earned</span></div>
         <div class="recap-stat-tile"><strong>${st.variantCount}</strong><span>Rare Morphs</span></div>
       </div>
       <p class="recap-hero-sub">From direct encounters to tracks, nests &amp; wildlife calls — every clue tells a story.</p>`,

      `<div class="recap-kicker">Top Hotspot</div>
       <h2 class="recap-hero-title">📍 ${escapeHtml(st.topLoc[0])}</h2>
       <div class="recap-hero-num">${st.topLoc[1]}</div>
       <p class="recap-hero-sub">sightings at your #1 spot — out of <strong>${st.uniqueLocs}</strong> unique location${st.uniqueLocs === 1 ? "" : "s"} explored!</p>`,

      `<div class="recap-kicker">${escapeHtml(st.label)} Summary Poster</div>
       <h2 class="recap-hero-title">My ${escapeHtml(st.label)} WildSpot Recap</h2>
       <div class="recap-stat-grid">
         <div class="recap-stat-tile"><strong>${st.totalPts.toLocaleString()}</strong><span>Total Points</span></div>
         <div class="recap-stat-tile"><strong>${st.uniqueSpecies}</strong><span>Wild Species</span></div>
         <div class="recap-stat-tile"><strong>${escapeHtml(st.topGroup[0])}</strong><span>Top Group</span></div>
         <div class="recap-stat-tile"><strong>${streakLbl}</strong><span>Best Streak</span></div>
       </div>
       <p class="recap-hero-sub">${st.rarest ? `Rarest Find: <strong>${escapeHtml(st.rarest.s.commonName)}</strong> (+${st.rarest.pts.toLocaleString()} pts)` : ""}</p>`
    ];
  }

  function renderRecapProgressBars() {
    const wrap = $("recapProgressBars");
    if (!wrap) return;
    wrap.innerHTML = recapSlides.map((_, i) => {
      const cls = i < recapIndex ? "done" : (i === recapIndex ? "active" : "");
      return `<div class="recap-seg ${cls}"><div class="recap-seg-fill"></div></div>`;
    }).join("");
  }

  function goToRecapSlide(idx) {
    recapIndex = Math.max(0, Math.min(recapSlides.length - 1, idx));
    const frame = document.querySelector(".recap-phone-frame");
    if (frame) {
      frame.style.background = RECAP_SLIDE_THEMES[recapIndex % RECAP_SLIDE_THEMES.length];
      frame.classList.toggle("paused", recapPaused);
    }
    const content = $("recapSlideContent");
    if (content) {
      content.style.animation = "none";
      void content.offsetWidth;
      content.style.animation = "";
      content.innerHTML = recapSlides[recapIndex] || "";
    }
    renderRecapProgressBars();
    if ($("recapCounter")) $("recapCounter").textContent = `${recapIndex + 1} / ${recapSlides.length}`;
    if ($("recapPrevBtn")) $("recapPrevBtn").disabled = recapIndex === 0;
    const isLast = recapIndex === recapSlides.length - 1;
    $("recapShareBtn")?.classList.toggle("hidden", !isLast);
    if ($("recapNextBtn")) $("recapNextBtn").textContent = isLast ? "Replay ↻" : "Next →";
    scheduleRecapAutoAdvance();
  }

  function openRecapModal(period = null, mode = "year") {
    recapMode = ["year", "month", "season"].includes(mode) ? mode : "year";
    $("recapModeTabs")?.querySelectorAll("[data-recap-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.recapMode === recapMode);
    });
    const sel = $("recapYearSelect");
    const periods = getRecapPeriods(recapMode);
    const chosen = period || periods[0]?.value || "all";
    if (sel) {
      sel.innerHTML = periods.length
        ? periods.map((p) => `<option value="${escapeHtml(p.value)}">${escapeHtml(p.label)}</option>`).join("")
        : `<option value="all">All Time</option>`;
      sel.value = chosen;
    }
    if ($("recapModalTitle")) {
      $("recapModalTitle").textContent = recapMode === "month"
        ? "Monthly Recap"
        : recapMode === "season"
          ? "Seasonal Recap"
          : "Yearly Recap";
    }
    recapCurrentStats = computeRecapStats(chosen, recapMode);
    recapSlides = buildRecapSlides(recapCurrentStats);
    recapPaused = false;
    if ($("recapPauseBtn")) $("recapPauseBtn").innerHTML = "&#10074;&#10074;";
    openModal("recapModal");
    goToRecapSlide(0);
  }

  async function downloadRecapPosterPng() {
    if (!recapCurrentStats) return;
    const st = recapCurrentStats;
    const W = 1080, H = 1920;
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#1c050a"); bg.addColorStop(0.5, "#7f1d1d"); bg.addColorStop(1, "#b45309");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#fde047";
    ctx.font = "bold 42px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`MY ${st.label.toUpperCase()} WILDSPOT RECAP`, W / 2, 180);

    ctx.fillStyle = "#fff";
    ctx.font = "900 170px Inter, sans-serif";
    ctx.fillText(st.totalPts.toLocaleString(), W / 2, 420);
    ctx.font = "700 44px Inter, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.fillText("WILDSPOT POINTS", W / 2, 488);

    const tiles = [
      ["WILD SPECIES", String(st.uniqueSpecies)],
      ["TOTAL FINDS", String(st.totalSightings)],
      ["TOP GROUP", String(st.topGroup[0]).slice(0, 14)],
      ["BEST STREAK", `${st.maxStreak} ${st.streakUnit}${st.maxStreak === 1 ? "" : "s"}`],
      [st.peakHeading.toUpperCase(), st.peakMonth],
      ["SIGNS LOGGED", String(st.signsCount)]
    ];
    tiles.forEach((t, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = 90 + col * 470, y = 620 + row * 220;
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.fillRect(x, y, 430, 180);
      ctx.fillStyle = "#fde047";
      ctx.font = "900 58px Inter, sans-serif";
      ctx.fillText(t[1], x + 215, y + 92);
      ctx.fillStyle = "#e4e4e7";
      ctx.font = "600 26px Inter, sans-serif";
      ctx.fillText(t[0], x + 215, y + 142);
    });

    if (st.rarest) {
      ctx.fillStyle = "#fff";
      ctx.font = "700 36px Inter, sans-serif";
      ctx.fillText("RAREST FIND", W / 2, 1400);
      ctx.fillStyle = "#fde047";
      ctx.font = "900 58px Inter, sans-serif";
      ctx.fillText(String(st.rarest.s.commonName || "").slice(0, 26), W / 2, 1480);
      ctx.fillStyle = "#f4f4f5";
      ctx.font = "600 38px Inter, sans-serif";
      ctx.fillText(`+${st.rarest.pts.toLocaleString()} PTS • ${st.rarest.s.location}`, W / 2, 1545);
    }

    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = "600 28px Inter, sans-serif";
    ctx.fillText("WildSpot • Life List & Wildlife Tracker", W / 2, 1820);

    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    if (!blob) return;
    const fname = `wildspot-recap-${st.label.toLowerCase().replace(/\s+/g, "-")}.png`;
    const file = new File([blob], fname, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `My ${st.label} WildSpot Recap` }); return; } catch {}
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = fname; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast("Recap Saved!", `Downloaded ${fname} — ready to share!`, "success");
  }

  function bindV78Events() {
    $("openRecapBtn")?.addEventListener("click", () => openRecapModal(null, "year"));
    $("openMonthRecapBtn")?.addEventListener("click", () => openRecapModal(null, "month"));
    $("openSeasonRecapBtn")?.addEventListener("click", () => openRecapModal(null, "season"));
    $("recapModeTabs")?.querySelectorAll("[data-recap-mode]").forEach((btn) => {
      btn.addEventListener("click", () => openRecapModal(null, btn.dataset.recapMode));
    });
    $("recapYearSelect")?.addEventListener("change", (e) => {
      recapCurrentStats = computeRecapStats(e.target.value, recapMode);
      recapSlides = buildRecapSlides(recapCurrentStats);
      goToRecapSlide(0);
    });
    $("recapPrevBtn")?.addEventListener("click", () => goToRecapSlide(recapIndex - 1));
    $("recapPrevZone")?.addEventListener("click", () => goToRecapSlide(recapIndex - 1));
    $("recapNextZone")?.addEventListener("click", () => {
      if (recapIndex < recapSlides.length - 1) goToRecapSlide(recapIndex + 1);
    });
    $("recapNextBtn")?.addEventListener("click", () => {
      if (recapIndex >= recapSlides.length - 1) goToRecapSlide(0);
      else goToRecapSlide(recapIndex + 1);
    });
    $("recapPauseBtn")?.addEventListener("click", () => {
      recapPaused = !recapPaused;
      $("recapPauseBtn").innerHTML = recapPaused ? "&#9654;" : "&#10074;&#10074;";
      document.querySelector(".recap-phone-frame")?.classList.toggle("paused", recapPaused);
      if (recapPaused) stopRecapAutoTimer();
      else scheduleRecapAutoAdvance();
    });
    $("recapShareBtn")?.addEventListener("click", downloadRecapPosterPng);
    document.addEventListener("keydown", (e) => {
      if ($("recapModal")?.classList.contains("hidden")) return;
      if (e.key === "ArrowRight") goToRecapSlide(recapIndex + 1);
      else if (e.key === "ArrowLeft") goToRecapSlide(recapIndex - 1);
      else if (e.key === "Escape") closeModal("recapModal");
    });

    // Wish List
    $("openWishListBtn")?.addEventListener("click", () => { renderWishListModal(); openModal("wishListModal"); });
    $("wishListAddForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const cn = $("wishCommonInput").value.trim();
      if (!cn) return;
      wishList.unshift({ commonName: cn, season: $("wishSeasonInput").value.trim(), found: false, addedAt: new Date().toISOString() });
      saveWishList();
      $("wishCommonInput").value = "";
      $("wishSeasonInput").value = "";
      renderWishListModal();
      showToast("Added to Wish List!", `Tracking "${cn}" until you spot it.`, "success");
    });

    // Field Trips
    $("openTripsBtn")?.addEventListener("click", () => { renderTripsModal(); openModal("tripsModal"); });
    $("tripStartForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("tripNameInput").value.trim();
      if (!name) return;
      if (activeTrip) endActiveFieldTrip();
      activeTrip = {
        id: `trip-${Date.now()}`,
        name,
        location: $("tripLocationInput").value.trim(),
        weather: $("tripWeatherInput").value.trim(),
        startedAt: new Date().toISOString()
      };
      $("tripNameInput").value = "";
      $("tripLocationInput").value = "";
      $("tripWeatherInput").value = "";
      saveTrips();
      renderTripsModal();
      showToast("Field Trip Started!", `New sightings will auto-tag "${name}".`, "success");
    });
    $("activeTripLogBtn")?.addEventListener("click", () => openLogModalNew());
    $("activeTripEndBtn")?.addEventListener("click", endActiveFieldTrip);

    // Offline Sync, CSV & Taxonomy Cleanup
    $("challengeUnlimitedCheck")?.addEventListener("change", (e) => {
      const on = Boolean(e.target.checked);
      if ($("challengeGoalInput")) $("challengeGoalInput").disabled = on;
      if ($("challengeGoalHint")) $("challengeGoalHint").textContent = on ? "(ignored — unlimited mode!)" : "(goal to reach)";
    });
    $("geoScopeMineBtn")?.addEventListener("click", () => {
      geoCoverageScope = "mine";
      $("geoScopeMineBtn")?.classList.add("active");
      $("geoScopeAllBtn")?.classList.remove("active");
      renderGeographicCoverage();
    });
    $("geoScopeAllBtn")?.addEventListener("click", () => {
      geoCoverageScope = "all";
      $("geoScopeAllBtn")?.classList.add("active");
      $("geoScopeMineBtn")?.classList.remove("active");
      renderGeographicCoverage();
    });
    $("geoModeStateBtn")?.addEventListener("click", () => {
      geoRegionMode = "state";
      $("geoModeStateBtn")?.classList.add("active");
      $("geoModeCountryBtn")?.classList.remove("active");
      renderGeographicCoverage("mode");
    });
    $("geoModeCountryBtn")?.addEventListener("click", () => {
      geoRegionMode = "country";
      $("geoModeCountryBtn")?.classList.add("active");
      $("geoModeStateBtn")?.classList.remove("active");
      renderGeographicCoverage("mode");
    });
    $("geoRegionLookupForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = ($("geoRegionInput")?.value || "").trim();
      if (!val) return;
      geoSelectedRegion = val;
      renderGeographicCoverage(true);
    });
    // v92/v94: All 7 cascading rank filters & sort listeners across all percentage panels
    ["taxPctKingdomFilter", "taxPctPhylumFilter", "taxPctClassFilter", "taxPctOrderFilter", "taxPctGroupFilter", "taxPctFamilyFilter", "taxPctGenusFilter", "taxPctSortSelect"].forEach((id) => {
      $(id)?.addEventListener("change", () => renderTaxonomySidebar());
    });
    ["collPctKingdomFilter", "collPctPhylumFilter", "collPctClassFilter", "collPctOrderFilter", "collPctGroupFilter", "collPctFamilyFilter", "collPctGenusFilter", "collPctSortSelect"].forEach((id) => {
      $(id)?.addEventListener("change", () => renderCollectiveSpecies());
    });
    ["geoCatFilterSelect", "geoCatSortSelect"].forEach((id) => {
      $(id)?.addEventListener("change", () => renderGeographicCoverage(false));
    });
    $("quickOfflineSyncBtn")?.addEventListener("click", flushOfflineQueue);
    $("syncOfflineQueueBtn")?.addEventListener("click", flushOfflineQueue);
    $("downloadCsvBtn")?.addEventListener("click", downloadCsvExport);
    $("cleanupTaxonomyBtn")?.addEventListener("click", cleanupTaxonomyTypos);
    window.addEventListener("online", () => {
      if (offlineQueue.length > 0) flushOfflineQueue();
    });

    // v80: Complete Searchable Quick Guide & One-Click Jump Links
    const guideGoHandlers = {
      dashboard: () => { switchPageTab("dashboard"); window.scrollTo({ top: 0, behavior: "smooth" }); },
      map: () => {
        switchPageTab("dashboard");
        setTimeout(() => document.querySelector(".map-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      },
      feed: () => {
        switchPageTab("dashboard");
        setTimeout(() => $("sightingsFeedContainer")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      },
      camera: () => openCameraIdModal({ target: "standalone", mode: "instant" }),
      ai: () => { openAiModal({ sourceMode: "standalone" }); switchAiMode("photo"); },
      "ai-sound": () => { openAiModal({ sourceMode: "standalone" }); switchAiMode("sound"); },
      log: () => openLogModalNew(),
      recap: () => openRecapModal(),
      around: () => switchPageTab("around"),
      encyclopedia: () => switchPageTab("encyclopedia"),
      foodweb: () => switchPageTab("foodweb"),
      collective: () => switchPageTab("collective"),
      friends: () => switchPageTab("friends"),
      wishlist: () => { renderWishListModal(); openModal("wishListModal"); },
      trips: () => { renderTripsModal(); openModal("tripsModal"); },
      soundscape: () => openSoundscapeModal(),
      trophies: () => { $("openTrophiesBtn")?.click(); },
      backup: () => { $("openBackupBtn")?.click(); },
      alerts: () => { $("openAlertsBtn")?.click(); },
      updates: () => { $("openUpdatesBtn")?.click(); },
      install: () => { $("installAppBtn")?.click(); },
      share: () => { $("headerShareBtn")?.click(); }
    };

    document.querySelectorAll("[data-guide-go]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.guideGo;
        closeModal("guideModal");
        const fn = guideGoHandlers[key];
        if (typeof fn === "function") fn();
      });
    });

    const launchInteractiveTour = () => {
      if (!window.WILDSPOT_TUTORIAL?.start) return;
      closeModal("guideModal");
      window.WILDSPOT_TUTORIAL.start({
        onNavigateTab: (tabKey) => switchPageTab(tabKey),
        onTryAction: (actKey) => {
          const fn = guideGoHandlers[actKey];
          if (typeof fn === "function") fn();
        }
      });
    };
    $("startTutorialBtn")?.addEventListener("click", launchInteractiveTour);
    $("guideStartTutorialBtn")?.addEventListener("click", launchInteractiveTour);

    // Gentle 1-time prompt for brand-new users only (never shows once you have sightings or once shown/dismissed!)
    if (window.WILDSPOT_TUTORIAL && !window.WILDSPOT_TUTORIAL.hasSeen()) {
      if ((state.sightings || []).length > 0) {
        window.WILDSPOT_TUTORIAL.markSeen();
      } else {
        setTimeout(() => {
          if (window.WILDSPOT_TUTORIAL.hasSeen()) return;
          if ((state.sightings || []).length > 0) {
            window.WILDSPOT_TUTORIAL.markSeen();
            return;
          }
          // Mark seen immediately when shown so even ignoring/closing the toast never nags again!
          window.WILDSPOT_TUTORIAL.markSeen();
          showToast(
            "🎓 New to WildSpot?",
            "Take the 2-minute interactive tour to see where every tool, badge, map & chat lives!",
            "success",
            {
              duration: 12000,
              actionLabel: "Start Tour",
              onAction: () => {
                launchInteractiveTour();
              }
            }
          );
        }, 2800);
      }
    }

    $("guideSearchInput")?.addEventListener("input", (e) => {
      const q = String(e.target.value || "").trim().toLowerCase();
      const cards = document.querySelectorAll("#guideModal .guide-card");
      let shown = 0;
      cards.forEach((card) => {
        const hay = `${card.dataset.guideKeywords || ""} ${card.textContent || ""}`.toLowerCase();
        const match = !q || hay.includes(q);
        card.classList.toggle("hidden", !match);
        if (match) shown++;
      });
      $("guideNoResults")?.classList.toggle("hidden", shown > 0);
    });
  }

  // ---------- Initialize App ----------
  function init() {
    buildConditionPills();
    buildVariantOptions();
    buildAiTraitTags();
    loadEncycCache();
    loadLocalStarred();
    loadOfflineQueue();
    loadWishList();
    loadTrips();
    loadAllStorage();
    updateAiKeyStatusUI();
    initMap();
    bindEvents();
    bindV78Events();
    renderAll();
    updateAlertBadge();
    updateChangelogBadge();
    const unseenUpdates = getUnseenUpdates();
    if (unseenUpdates.length > 0) {
      setTimeout(() => {
        showToast(
          `✨ ${unseenUpdates.length} New Update${unseenUpdates.length === 1 ? "" : "s"}!`,
          unseenUpdates[0].title,
          "success",
          {
            duration: 6500,
            actionLabel: "What's New",
            onAction: openUpdatesModal
          }
        );
      }, 1200);
    }
    initPwa();
    hydrateSightingsFromIdb().then(() => {
      initCloudAuth();
      // Automatically compute contextual rarity rankings for any existing un-scored sightings
      setTimeout(() => refreshAllRarityRankings(false), 350);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
