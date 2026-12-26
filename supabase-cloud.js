/* ==========================================================================
   WildSpot — Supabase Auth & Cross-Device Cloud Sync
   (Uses Publishable Key ONLY + Postgres Row-Level Security)
   ========================================================================== */

window.WILDSPOT_CLOUD = (() => {
  "use strict";

  const SUPABASE_URL = "https://ylepxvmtmkxvqpbamzgb.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Wj5vLyG8iPpwT0mzX4ns0A_7pFSR7PY";

  const REQUIRE_AUTH_KEY = "wildspot_require_auth_v1";
  const LAST_SYNC_KEY = "wildspot_last_sync_v1";

  let client = null;
  let currentUser = null;

  function getClient() {
    if (client) return client;
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      return null;
    }
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    return client;
  }

  function isAvailable() {
    return Boolean(getClient());
  }

  function getCurrentUser() {
    return currentUser;
  }

  function setCurrentUser(u) {
    currentUser = u || null;
  }

  function getRequireAuth() {
    try {
      return localStorage.getItem(REQUIRE_AUTH_KEY) === "true";
    } catch {
      return false;
    }
  }

  function setRequireAuth(enabled) {
    try {
      localStorage.setItem(REQUIRE_AUTH_KEY, enabled ? "true" : "false");
    } catch {
      // ignore
    }
  }

  function getLastSync() {
    try {
      return localStorage.getItem(LAST_SYNC_KEY) || "";
    } catch {
      return "";
    }
  }

  function setLastSync(iso) {
    try {
      localStorage.setItem(LAST_SYNC_KEY, iso || new Date().toISOString());
    } catch {
      // ignore
    }
  }

  // ---------- Auth Actions ----------
  async function getSession() {
    const sb = getClient();
    if (!sb) return null;
    const { data, error } = await sb.auth.getSession();
    if (error) return null;
    currentUser = data?.session?.user || null;
    return data?.session || null;
  }

  function onAuthStateChange(callback) {
    const sb = getClient();
    if (!sb) return null;
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      currentUser = session?.user || null;
      if (typeof callback === "function") callback(event, session);
    });
    return data?.subscription || null;
  }

  function normalizeAuthIdentifier(raw) {
    const clean = String(raw || "").trim().toLowerCase();
    if (!clean) return "";
    if (clean.includes("@")) return clean;
    const safeUser = clean.replace(/[^a-z0-9._-]/g, "");
    return safeUser ? `${safeUser}@wildspot-user.app` : "";
  }

  async function signUp(emailOrUsername, password, displayName = "") {
    const sb = getClient();
    if (!sb) throw new Error("Cloud service unavailable offline.");
    const email = normalizeAuthIdentifier(emailOrUsername);
    if (!email) throw new Error("Enter a valid email or username.");
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { data, error } = await sb.auth.signUp({
      email,
      password: String(password || ""),
      options: {
        emailRedirectTo: redirectTo,
        data: { display_name: String(displayName || emailOrUsername || "").trim() }
      }
    });
    if (error) throw error;
    currentUser = data?.session?.user || null;
    return data;
  }

  async function signIn(emailOrUsername, password) {
    const sb = getClient();
    if (!sb) throw new Error("Cloud service unavailable offline.");
    const email = normalizeAuthIdentifier(emailOrUsername);
    if (!email) throw new Error("Enter a valid email or username.");
    const { data, error } = await sb.auth.signInWithPassword({
      email,
      password: String(password || "")
    });
    if (error) throw error;
    currentUser = data?.user || null;
    return data;
  }

  async function signOut() {
    const sb = getClient();
    if (!sb) return;
    await sb.auth.signOut();
    currentUser = null;
  }

  async function resetPassword(email) {
    const sb = getClient();
    if (!sb) throw new Error("Cloud service unavailable offline.");
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { error } = await sb.auth.resetPasswordForEmail(String(email || "").trim(), {
      redirectTo
    });
    if (error) throw error;
  }

  async function updatePassword(newPassword) {
    const sb = getClient();
    if (!sb) throw new Error("Cloud service unavailable offline.");
    const pw = String(newPassword || "");
    if (pw.length < 6) throw new Error("Password must be at least 6 characters.");
    const { data, error } = await sb.auth.updateUser({ password: pw });
    if (error) throw error;
    return data;
  }

  // ---------- Row <-> Sighting Mapping ----------
  function toDbRow(s, userId) {
    return {
      user_id: userId,
      id: String(s.id),
      common_name: String(s.commonName || "Unknown Species"),
      scientific_name: String(s.scientificName || ""),
      kingdom: String(s.kingdom || ""),
      phylum: String(s.phylum || ""),
      tax_class: String(s.taxClass || ""),
      tax_order: String(s.order || ""),
      tax_group: String(s.group || ""),
      family: String(s.family || ""),
      genus: String(s.genus || ""),
      location: String(s.location || "Lynn Haven, FL, USA"),
      lat: Number.isFinite(Number(s.lat)) && s.lat !== null && s.lat !== "" ? Number(s.lat) : null,
      lng: Number.isFinite(Number(s.lng)) && s.lng !== null && s.lng !== "" ? Number(s.lng) : null,
      coord_source: String(s.coordSource || ""),
      datetime: String(s.datetime || ""),
      notes: String(s.notes || ""),
      origin: s.origin === "domestic" ? "domestic" : "wild",
      condition: String(s.condition || "alive"),
      variant: String(s.variant || ""),
      conservation: String(s.conservation || "DD").toUpperCase(),
      status: ["native", "invasive", "domestic"].includes(s.status) ? s.status : "native",
      photo: typeof s.photo === "string" ? s.photo : "",
      video_path: typeof s.videoPath === "string" ? s.videoPath : "",
      audio_path: typeof s.audioPath === "string" ? s.audioPath : "",
      rarity: s.rarity && typeof s.rarity === "object" ? s.rarity : null,
      updated_at: typeof s.updatedAt === "string" && s.updatedAt ? s.updatedAt : new Date().toISOString()
    };
  }

  function fromDbRow(r) {
    return {
      id: r.id,
      commonName: r.common_name,
      scientificName: r.scientific_name || "",
      kingdom: r.kingdom || "",
      phylum: r.phylum || "",
      taxClass: r.tax_class || "",
      order: r.tax_order || "",
      group: r.tax_group || "",
      family: r.family || "",
      genus: r.genus || "",
      location: r.location || "Lynn Haven, FL, USA",
      lat: r.lat === null || r.lat === undefined ? null : Number(r.lat),
      lng: r.lng === null || r.lng === undefined ? null : Number(r.lng),
      coordSource: r.coord_source || "",
      datetime: r.datetime || "",
      notes: r.notes || "",
      origin: r.origin === "domestic" ? "domestic" : "wild",
      condition: r.condition || "alive",
      variant: r.variant || "",
      conservation: r.conservation || "DD",
      status: r.status || "native",
      photo: r.photo || "",
      videoPath: r.video_path || "",
      audioPath: r.audio_path || "",
      rarity: r.rarity || null,
      updatedAt: r.updated_at || r.created_at || ""
    };
  }

  // ---------- Cloud CRUD ----------
  async function fetchCloudSightings() {
    const sb = getClient();
    if (!sb || !currentUser) throw new Error("Sign in required.");
    const { data, error } = await sb
      .from("sightings")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("datetime", { ascending: false });
    if (error) throw error;
    return (data || []).map(fromDbRow);
  }

  async function upsertSighting(sighting) {
    const sb = getClient();
    if (!sb || !currentUser) return false;
    const row = toDbRow(sighting, currentUser.id);
    const { error } = await sb
      .from("sightings")
      .upsert(row, { onConflict: "user_id,id" });
    if (error) throw error;
    setLastSync(new Date().toISOString());
    return true;
  }

  async function upsertAllSightings(sightings) {
    const sb = getClient();
    if (!sb || !currentUser || !Array.isArray(sightings) || !sightings.length) return 0;
    // Chunk upserts to keep request bodies compact (photos can be ~50-120KB each)
    const chunkSize = 5;
    let pushed = 0;
    for (let i = 0; i < sightings.length; i += chunkSize) {
      const chunk = sightings.slice(i, i + chunkSize).map((s) => toDbRow(s, currentUser.id));
      const { error } = await sb
        .from("sightings")
        .upsert(chunk, { onConflict: "user_id,id" });
      if (error) throw error;
      pushed += chunk.length;
    }
    setLastSync(new Date().toISOString());
    return pushed;
  }

  async function deleteCloudSighting(id) {
    const sb = getClient();
    if (!sb || !currentUser || !id) return false;
    const { error } = await sb
      .from("sightings")
      .delete()
      .eq("user_id", currentUser.id)
      .eq("id", String(id));
    if (error) throw error;
    setLastSync(new Date().toISOString());
    return true;
  }

  async function fetchCloudPreferences() {
    const sb = getClient();
    if (!sb || !currentUser) return null;
    const { data, error } = await sb
      .from("user_preferences")
      .select("*")
      .eq("user_id", currentUser.id)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  async function saveCloudPreferences(prefs) {
    const sb = getClient();
    if (!sb || !currentUser) return false;
    const payload = {
      user_id: currentUser.id,
      display_name: String(prefs.displayName || ""),
      alert_prefs: prefs.alertPrefs || {},
      map_filters: prefs.mapFilters || {},
      dismissed_seeds: Array.isArray(prefs.dismissedSeeds) ? prefs.dismissedSeeds : [],
      encyclopedia_cache: prefs.encyclopediaCache || {}
    };
    const { error } = await sb
      .from("user_preferences")
      .upsert(payload, { onConflict: "user_id" });
    if (error) throw error;
    setLastSync(new Date().toISOString());
    return true;
  }

  // ---------- Private Friends-Only Video Storage (sighting-media bucket) ----------
  const VIDEO_BUCKET = "sighting-media";
  const signedVideoCache = new Map(); // videoPath -> { url, expiresAt }

  function guessVideoExt(file) {
    const t = String(file?.type || "").toLowerCase();
    if (t.includes("webm")) return "webm";
    if (t.includes("quicktime")) return "mov";
    if (t.includes("3gpp")) return "3gp";
    const name = String(file?.name || "").toLowerCase();
    const m = name.match(/\.(mp4|webm|mov|m4v|3gp)$/);
    return m ? m[1] : "mp4";
  }

  async function uploadSightingVideo(sightingId, file) {
    const sb = getClient();
    if (!sb || !currentUser) throw new Error("Sign in required to upload videos.");
    if (!file) throw new Error("No video file provided.");
    if (file.size && file.size > 25 * 1024 * 1024) {
      throw new Error("Video is larger than 25 MB. Trim it slightly before uploading.");
    }
    const ext = guessVideoExt(file);
    const path = `${currentUser.id}/${String(sightingId)}.${ext}`;
    const contentType = file.type || (ext === "webm" ? "video/webm" : ext === "mov" ? "video/quicktime" : "video/mp4");
    const { error } = await sb.storage
      .from(VIDEO_BUCKET)
      .upload(path, file, { upsert: true, contentType });
    if (error) throw error;
    signedVideoCache.delete(path);
    return path;
  }

  async function createSignedVideoUrl(videoPath) {
    const sb = getClient();
    if (!sb || !currentUser || !videoPath) return "";
    const cached = signedVideoCache.get(videoPath);
    if (cached && cached.expiresAt > Date.now()) return cached.url;
    const { data, error } = await sb.storage
      .from(VIDEO_BUCKET)
      .createSignedUrl(videoPath, 3600);
    if (error || !data?.signedUrl) return "";
    signedVideoCache.set(videoPath, { url: data.signedUrl, expiresAt: Date.now() + 50 * 60 * 1000 });
    return data.signedUrl;
  }

  async function deleteSightingVideo(videoPath) {
    const sb = getClient();
    if (!sb || !currentUser || !videoPath) return;
    signedVideoCache.delete(videoPath);
    await sb.storage.from(VIDEO_BUCKET).remove([videoPath]).catch(() => {});
  }

  function guessAudioExt(fileOrBlob) {
    const t = String(fileOrBlob?.type || "").toLowerCase();
    if (t.includes("webm")) return "webm";
    if (t.includes("mp4") || t.includes("m4a") || t.includes("aac")) return "m4a";
    if (t.includes("mpeg") || t.includes("mp3")) return "mp3";
    if (t.includes("wav")) return "wav";
    if (t.includes("ogg")) return "ogg";
    if (t.includes("3gpp")) return "3gp";
    const name = String(fileOrBlob?.name || "").toLowerCase();
    const m = name.match(/\.(webm|m4a|mp4|mp3|wav|ogg|aac|3gp)$/);
    return m ? m[1] : "webm";
  }

  async function uploadSightingAudio(sightingId, blobOrFile) {
    const sb = getClient();
    if (!sb || !currentUser) throw new Error("Sign in required to upload audio.");
    if (!blobOrFile) throw new Error("No audio clip provided.");
    if (blobOrFile.size && blobOrFile.size > 15 * 1024 * 1024) {
      throw new Error("Audio clip is larger than 15 MB. Record a shorter clip.");
    }
    const ext = guessAudioExt(blobOrFile);
    const path = `${currentUser.id}/${String(sightingId)}-audio.${ext}`;
    const rawType = String(blobOrFile.type || "").split(";")[0].trim().toLowerCase();
    const contentType = rawType.startsWith("audio/") ? rawType : (ext === "m4a" ? "audio/mp4" : ext === "mp3" ? "audio/mpeg" : ext === "wav" ? "audio/wav" : ext === "ogg" ? "audio/ogg" : "audio/webm");
    const { error } = await sb.storage
      .from(VIDEO_BUCKET)
      .upload(path, blobOrFile, { upsert: true, contentType });
    if (error) throw error;
    signedVideoCache.delete(path);
    return path;
  }

  return {
    SUPABASE_URL,
    getClient,
    isAvailable,
    normalizeAuthIdentifier,
    getSession,
    getCurrentUser,
    setCurrentUser,
    onAuthStateChange,
    signUp,
    signIn,
    signOut,
    resetPassword,
    updatePassword,
    getRequireAuth,
    setRequireAuth,
    getLastSync,
    fetchCloudSightings,
    upsertSighting,
    upsertAllSightings,
    deleteCloudSighting,
    uploadSightingVideo,
    uploadSightingAudio,
    createSignedVideoUrl,
    deleteSightingVideo,
    fetchCloudPreferences,
    saveCloudPreferences
  };
})();
