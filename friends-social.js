/* ==========================================================================
   WildSpot — Friends-Only Social, Notifications & Wildlife Challenges
   (Strictly protected by Supabase Auth & Postgres RLS)
   ========================================================================== */

window.WILDSPOT_FRIENDS = (() => {
  "use strict";

  const APP_SHARE_URL = "https://simonspoe.github.io/wildspot/";

  function sb() {
    return window.WILDSPOT_CLOUD && window.supabase
      ? getActiveClient()
      : null;
  }

  let sharedClient = null;
  function getActiveClient() {
    // Reuse a dedicated client bound to the same localStorage session (or injected from CLOUD)
    if (window.WILDSPOT_CLOUD?.getClient) {
      const c = window.WILDSPOT_CLOUD.getClient();
      if (c) return c;
    }
    return sharedClient;
  }

  function currentUser() {
    return window.WILDSPOT_CLOUD?.getCurrentUser?.() || null;
  }

  function generateFriendCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return `WS-${code}`;
  }

  function deriveUsername(user) {
    const meta = String(user?.user_metadata?.display_name || "").trim();
    const emailLocal = String(user?.email || "").split("@")[0] || "explorer";
    const base = (meta || emailLocal)
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "")
      .slice(0, 20);
    return base || `user${String(user?.id || "").slice(0, 6)}`;
  }

  // Ensure signed-in user has a profile row with username + shareable WS-XXXXXX friend code
  async function ensureMyProfile() {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return null;

    const { data: existing, error: selErr } = await client
      .from("profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (selErr) throw selErr;
    if (existing) return existing;

    const baseUsername = deriveUsername(user);
    const displayName = String(user.user_metadata?.display_name || baseUsername).trim();

    for (let attempt = 0; attempt < 3; attempt++) {
      const suffix = attempt === 0 ? "" : String(Math.floor(100 + Math.random() * 899));
      const payload = {
        user_id: user.id,
        username: `${baseUsername}${suffix}`,
        display_name: displayName,
        friend_code: generateFriendCode()
      };
      const { data: created, error: insErr } = await client
        .from("profiles")
        .insert(payload)
        .select("*")
        .single();
      if (!insErr && created) return created;
    }

    throw new Error("Could not create profile handle. Please try again.");
  }

  async function updateMyDisplayName(displayName) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in required.");
    const clean = String(displayName || "").trim().slice(0, 40);
    if (!clean) throw new Error("Display name cannot be empty.");
    const { data, error } = await client
      .from("profiles")
      .update({ display_name: clean })
      .eq("user_id", user.id)
      .select("*")
      .single();
    if (error) throw error;
    return data;
  }

  async function fetchProfilesByIds(ids) {
    const client = getActiveClient();
    const unique = Array.from(new Set((ids || []).filter(Boolean)));
    if (!client || !unique.length) return {};
    const { data, error } = await client
      .from("profiles")
      .select("user_id, username, display_name, friend_code")
      .in("user_id", unique);
    if (error) return {};
    const map = {};
    (data || []).forEach((p) => { map[p.user_id] = p; });
    return map;
  }

  // Send a friend request by exact Friend Code (WS-XXXXXX) or Username
  async function sendFriendRequest(codeOrUsername) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in first to add friends.");
    const raw = String(codeOrUsername || "").trim();
    if (!raw) throw new Error("Enter a Friend Code (e.g. WS-7K4M2P) or username.");

    const upper = raw.toUpperCase();
    const lower = raw.replace(/^@/, "").toLowerCase();

    // Look up matching profile by friend_code or username
    let target = null;
    const { data: byCode } = await client
      .from("profiles")
      .select("user_id, username, display_name, friend_code")
      .ilike("friend_code", upper)
      .maybeSingle();
    target = byCode || null;

    if (!target) {
      const { data: byUser } = await client
        .from("profiles")
        .select("user_id, username, display_name, friend_code")
        .ilike("username", lower)
        .maybeSingle();
      target = byUser || null;
    }

    if (!target) {
      throw new Error(`No user found for "${raw}". Ask them to sign in once and share their Friend Code (WS-...).`);
    }
    if (target.user_id === user.id) {
      throw new Error("That's your own account!");
    }

    // Check existing relationship in either direction
    const { data: existingList } = await client
      .from("friendships")
      .select("*")
      .or(`and(requester_id.eq.${user.id},addressee_id.eq.${target.user_id}),and(requester_id.eq.${target.user_id},addressee_id.eq.${user.id})`);

    const existing = (existingList || [])[0];
    if (existing) {
      if (existing.status === "accepted") throw new Error(`You are already friends with ${target.display_name || target.username}!`);
      if (existing.status === "pending") {
        throw new Error(
          existing.requester_id === user.id
            ? `Friend request already sent to ${target.display_name || target.username}.`
            : `${target.display_name || target.username} already sent you a request — check Incoming Requests!`
        );
      }
      // If previously declined, remove old row so user can re-request cleanly
      await client.from("friendships").delete().eq("id", existing.id);
    }

    const { data: created, error } = await client
      .from("friendships")
      .insert({
        requester_id: user.id,
        addressee_id: target.user_id,
        status: "pending"
      })
      .select("*")
      .single();

    if (error) throw error;

    // Notify recipient
    const myProf = await ensureMyProfile();
    await client.from("friend_notifications").insert({
      recipient_id: target.user_id,
      sender_id: user.id,
      type: "friend_request",
      title: `Friend request from ${myProf?.display_name || myProf?.username || "a WildSpot user"}`,
      body: `Accept to share sightings, alerts & wildlife challenges.`
    });

    return { friendship: created, target };
  }

  async function respondToFriendRequest(friendshipId, accept) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in required.");

    const { data: updated, error } = await client
      .from("friendships")
      .update({ status: accept ? "accepted" : "declined" })
      .eq("id", friendshipId)
      .eq("addressee_id", user.id)
      .select("*")
      .single();

    if (error) throw error;

    if (accept && updated) {
      const myProf = await ensureMyProfile();
      await client.from("friend_notifications").insert({
        recipient_id: updated.requester_id,
        sender_id: user.id,
        type: "friend_accepted",
        title: `${myProf?.display_name || myProf?.username || "A friend"} accepted your friend request!`,
        body: `You can now see each other's sightings, alerts & create challenges.`
      });
    }
    return updated;
  }

  async function removeFriendship(friendshipId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in required.");
    const { error } = await client
      .from("friendships")
      .delete()
      .eq("id", friendshipId);
    if (error) throw error;
  }

  async function fetchFriendsOverview() {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) {
      return { friends: [], incoming: [], outgoing: [], profileMap: {} };
    }

    const { data: rows, error } = await client
      .from("friendships")
      .select("*")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
      .order("updated_at", { ascending: false });

    if (error) throw error;

    const otherIds = [];
    (rows || []).forEach((r) => {
      otherIds.push(r.requester_id === user.id ? r.addressee_id : r.requester_id);
    });

    const profileMap = await fetchProfilesByIds([user.id, ...otherIds]);

    const friends = [];
    const incoming = [];
    const outgoing = [];

    (rows || []).forEach((r) => {
      const isReq = r.requester_id === user.id;
      const otherId = isReq ? r.addressee_id : r.requester_id;
      const otherProfile = profileMap[otherId] || { user_id: otherId, username: "user", display_name: "WildSpot User", friend_code: "" };
      const item = { ...r, otherId, profile: otherProfile };

      if (r.status === "accepted") friends.push(item);
      else if (r.status === "pending" && !isReq) incoming.push(item);
      else if (r.status === "pending" && isReq) outgoing.push(item);
    });

    return { friends, incoming, outgoing, profileMap };
  }

  async function fetchFriendsOfFriends() {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];
    const { data, error } = await client.rpc("get_friends_of_friends");
    if (error) return [];
    return Array.isArray(data) ? data : [];
  }

  // Lightweight score-only fetch (NO photo column!) so leaderboards stay instant across hundreds of sightings
  async function fetchFriendsScoreSightings(limit = 1000) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];

    const { data, error } = await client
      .from("sightings")
      .select("id, user_id, common_name, scientific_name, kingdom, phylum, tax_class, tax_order, tax_group, family, genus, origin, status, condition, variant, conservation, rarity, datetime, notes")
      .neq("user_id", user.id)
      .order("datetime", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }

  // Rare Color Variant / Mutation Bonus Table (single source of truth from data.js with fallback)
  function getVariantOptions() {
    return window.WILDSPOT_DATA?.VARIANT_MUTATION_OPTIONS || [
      { key: "standard", label: "Standard / Wild-Type", bonus: 0, tier: "Standard", badgeClass: "badge-lc" }
    ];
  }

  const VARIANT_DETECT_PATTERNS = [
    ["gynandromorph", /\bgynandromorph|bilateral (male|female)|half[- ]male\b/i],
    ["calico_chimaera", /\bchimera|chimaera|genetic mosaic|split coloration\b/i],
    ["albino", /\balbino|albinism|amelanistic|amelanism\b/i],
    ["leucistic", /\bleucistic|leucism\b/i],
    ["axanthic", /\baxanthic|axanthism|blue[- ]phase mutation\b/i],
    ["erythristic", /\b(erythristic(?!\s+(head|throat|jowl|chin|cheek|flush|breeding))|erythrism|xanthic|xanthism|golden morph)\b/i],
    ["melanistic", /\bmelanistic|melanism|black phase|all[- ]black morph\b/i],
    ["piebald", /\bpiebald|partial leucistic|skewbald\b/i],
    ["dark_light_morph", /\bdark morph|light morph|rufous morph|pale morph|sooty morph\b/i],
    ["color_morph_common", /\bcolor morph|phase morph|blue morph|white morph|red morph\b/i],
    ["seasonal_plumage", /\bbreeding plumage|nuptial plumage|winter coat|summer phase\b/i]
  ];

  function getVariantMeta(sighting) {
    const opts = getVariantOptions();
    const explicitKey = String(sighting?.variant || "").trim().toLowerCase();
    if (explicitKey && explicitKey !== "standard") {
      const match = opts.find((o) => o.key === explicitKey);
      if (match) return { ...match, autoDetected: false };
    }
    // Smart auto-detection so sightings mentioning "melanistic", "albino", etc. still earn their mutation bonus!
    const hay = [
      sighting?.commonName, sighting?.common_name,
      sighting?.notes
    ].filter(Boolean).join(" ");
    if (hay) {
      for (const [key, re] of VARIANT_DETECT_PATTERNS) {
        if (re.test(hay)) {
          const match = opts.find((o) => o.key === key);
          if (match) return { ...match, autoDetected: true };
        }
      }
    }
    return opts[0];
  }

  // Rarity-based points engine (Living sightings only; rarer finds & mutations earn way more points!)
  const RARITY_TIER_BASE_POINTS = {
    "Mythic": 500,
    "Very Rare": 250,
    "Rare": 120,
    "Uncommon": 50,
    "Common": 20,
    "Abundant": 10
  };

  function isDomesticSighting(sighting) {
    return (
      String(sighting?.origin || "").toLowerCase() === "domestic" ||
      String(sighting?.status || "").toLowerCase() === "domestic"
    );
  }

  function isCountableWildLiving(sighting) {
    if (!sighting) return false;
    if (String(sighting.condition || "alive").toLowerCase() !== "alive") return false;
    if (isDomesticSighting(sighting)) return false;
    return true;
  }

  function getSightingPointsBreakdown(sighting) {
    // Only wild living sightings count — animal signs/remains AND domestic animals both earn 0 pts!
    if (!isCountableWildLiving(sighting)) {
      return { total: 0, base: 0, variantBonus: 0, variant: getVariantOptions()[0] };
    }
    const r = sighting.rarity;
    let base = 15;
    if (r && typeof r === "object") {
      const score = Number.isFinite(Number(r.score)) ? Math.max(0, Math.min(100, Math.round(Number(r.score)))) : 0;
      const tier = String(r.tier || "");
      const tierBase = RARITY_TIER_BASE_POINTS[tier] ?? (
        score >= 90 ? 500 :
        score >= 75 ? 250 :
        score >= 60 ? 120 :
        score >= 40 ? 50 :
        score >= 20 ? 20 : 10
      );
      base = tierBase + score;
    }
    const variant = getVariantMeta(sighting);
    const variantBonus = Math.max(0, Number(variant?.bonus) || 0);
    return {
      total: base + variantBonus,
      base,
      variantBonus,
      variant
    };
  }

  function getSightingPoints(sighting) {
    return getSightingPointsBreakdown(sighting).total;
  }

  function isSameIndividualMarked(sighting) {
    if (!sighting) return false;
    if (sighting.sameIndividual === true) return true;
    const notes = String(sighting.notes || "");
    return /\[same\s+individual\]/i.test(notes);
  }

  function approxDistanceKm(lat1, lng1, lat2, lng2) {
    const toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad;
    const dLng = (lng2 - lng1) * toRad;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function hasValidCoordPair(lat, lng) {
    if (lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") return false;
    const a = Number(lat), b = Number(lng);
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180;
  }

  // Prevents stacking/farming points off the exact same individual animal!
  // Rules (applied chronologically oldest -> newest):
  //   - Marked "[Same Individual]": 0 pts
  //   - Same species + same variant within 24h & <250m (or same location text): 0 pts
  //   - Same species + same variant within 7d  & <250m (or same location text): 25% pts
  //   - Different color morph/variant OR >7d later OR >=250m away: 100% full pts
  function evaluateSameIndividualCooldowns(sightings) {
    const results = new Map();
    const countable = (sightings || [])
      .filter((s) => isCountableWildLiving(s))
      .slice()
      .sort((a, b) => {
        const ta = new Date(a.datetime || a.created_at || 0).getTime();
        const tb = new Date(b.datetime || b.created_at || 0).getTime();
        return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
      });

    const historyByKey = new Map(); // "species::variant" -> array of prior sightings

    countable.forEach((s) => {
      const bd = getSightingPointsBreakdown(s);
      const fullPts = bd.total;
      const spKey = String(s.scientificName || s.scientific_name || s.commonName || s.common_name || "").trim().toLowerCase();
      const varKey = String(bd.variant?.value || s.variant || "standard").trim().toLowerCase();
      const bucketKey = `${spKey}::${varKey}`;
      const ts = new Date(s.datetime || s.created_at || 0).getTime();
      const locNorm = String(s.location || "").trim().toLowerCase().replace(/\s+/g, " ");
      const hasCoords = hasValidCoordPair(s.lat, s.lng);

      if (isSameIndividualMarked(s)) {
        results.set(String(s.id), {
          multiplier: 0,
          points: 0,
          fullPoints: fullPts,
          reason: "manual",
          note: "Same individual (marked — 0 pts)"
        });
        return;
      }

      const priors = historyByKey.get(bucketKey) || [];
      let matchedReason = "";
      let minHours = Infinity;

      if (Number.isFinite(ts) && priors.length) {
        for (const prev of priors) {
          const pts = new Date(prev.datetime || prev.created_at || 0).getTime();
          if (!Number.isFinite(pts)) continue;
          const diffHrs = Math.abs(ts - pts) / 3600000;
          if (diffHrs > 24 * 7) continue;

          let sameSpot = false;
          const prevHasCoords = hasValidCoordPair(prev.lat, prev.lng);
          if (hasCoords && prevHasCoords) {
            sameSpot = approxDistanceKm(Number(s.lat), Number(s.lng), Number(prev.lat), Number(prev.lng)) < 0.25;
          } else {
            const prevLoc = String(prev.location || "").trim().toLowerCase().replace(/\s+/g, " ");
            sameSpot = Boolean(locNorm && prevLoc && locNorm !== "unknown location" && locNorm === prevLoc);
          }

          if (sameSpot && diffHrs < minHours) {
            minHours = diffHrs;
            matchedReason = diffHrs <= 24 ? "cooldown_24h" : "cooldown_7d";
          }
        }
      }

      if (matchedReason === "cooldown_24h") {
        results.set(String(s.id), {
          multiplier: 0,
          points: 0,
          fullPoints: fullPts,
          reason: "cooldown_24h",
          note: "Same spot within 24h (0 pts)"
        });
      } else if (matchedReason === "cooldown_7d") {
        const reduced = Math.round(fullPts * 0.25);
        results.set(String(s.id), {
          multiplier: 0.25,
          points: reduced,
          fullPoints: fullPts,
          reason: "cooldown_7d",
          note: "Repeat at same spot within 7d (25% pts)"
        });
      } else {
        results.set(String(s.id), {
          multiplier: 1,
          points: fullPts,
          fullPoints: fullPts,
          reason: "full",
          note: ""
        });
        priors.push(s);
        historyByKey.set(bucketKey, priors);
      }
    });

    return results;
  }

  function computeUserScoreSummary(sightings) {
    let totalPoints = 0;
    let livingCount = 0;
    let scoredCount = 0;
    let mutationCount = 0;
    let repeatZeroCount = 0;
    let repeatReducedCount = 0;
    let bestFind = null;
    let bestPoints = 0;

    const cooldownMap = evaluateSameIndividualCooldowns(sightings);

    (sightings || []).forEach((s) => {
      if (!isCountableWildLiving(s)) return;
      livingCount++;
      const bd = getSightingPointsBreakdown(s);
      const adj = cooldownMap.get(String(s.id)) || { points: bd.total, multiplier: 1, reason: "full" };
      totalPoints += adj.points;
      if (adj.reason === "manual" || adj.reason === "cooldown_24h") repeatZeroCount++;
      else if (adj.reason === "cooldown_7d") repeatReducedCount++;
      if (s.rarity && typeof s.rarity === "object") scoredCount++;
      if (bd.variantBonus > 0 && adj.points > 0) mutationCount++;
      if (adj.points > bestPoints) {
        bestPoints = adj.points;
        bestFind = {
          name: s.commonName || s.common_name || "Unknown",
          tier: s.rarity?.tier || "Unscored",
          score: Number(s.rarity?.score) || 0,
          variantLabel: bd.variantBonus > 0 ? bd.variant.label.split("(")[0].trim() : "",
          variantBonus: bd.variantBonus,
          points: adj.points
        };
      }
    });

    return {
      totalPoints,
      livingCount,
      scoredCount,
      mutationCount,
      repeatZeroCount,
      repeatReducedCount,
      cooldownMap,
      avgPoints: livingCount > 0 ? Math.round((totalPoints / livingCount) * 10) / 10 : 0,
      bestFind
    };
  }

  // Postgres RLS guarantees ONLY accepted friends' sightings are returned!
  async function fetchFriendsSightings(limit = 60) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];

    const { data, error } = await client
      .from("sightings")
      .select("*")
      .neq("user_id", user.id)
      .order("datetime", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }

  // Notifications
  async function fetchNotifications(limit = 40) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];

    const { data, error } = await client
      .from("friend_notifications")
      .select("*")
      .eq("recipient_id", user.id)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }

  async function markAllNotificationsRead() {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return;
    await client
      .from("friend_notifications")
      .update({ is_read: true })
      .eq("recipient_id", user.id)
      .eq("is_read", false);
  }

  async function notifyFriendsOfSighting(sighting) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return;
    try {
      const [{ friends }, myProf] = await Promise.all([
        fetchFriendsOverview(),
        ensureMyProfile()
      ]);
      if (!friends.length) return;

      const who = myProf?.display_name || myProf?.username || "A friend";
      const bd = getSightingPointsBreakdown(sighting);
      const details = [sighting.location || "Unknown location"];
      if (sighting.rarity?.tier) details.push(`${sighting.rarity.tier} (${sighting.rarity.score})`);
      if (bd.variantBonus > 0) details.push(`✨ ${bd.variant.label.split("(")[0].trim()} (+${bd.variantBonus})`);
      if (bd.total > 0) details.push(`+${bd.total.toLocaleString()} pts`);

      const rows = friends.map((f) => ({
        recipient_id: f.otherId,
        sender_id: user.id,
        type: "sighting",
        title: `${who} spotted ${sighting.commonName}!`,
        body: details.join(" • "),
        payload: {
          sightingId: sighting.id,
          commonName: sighting.commonName,
          scientificName: sighting.scientificName || "",
          location: sighting.location || "",
          points: bd.total
        }
      }));

      await client.from("friend_notifications").insert(rows);
    } catch {
      // non-fatal background notify
    }
  }

  async function notifyFriendsOfBadge(badge) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !badge) return;
    try {
      const [{ friends }, myProf] = await Promise.all([
        fetchFriendsOverview(),
        ensureMyProfile()
      ]);
      if (!friends.length) return;

      const who = myProf?.display_name || myProf?.username || "A friend";
      const medalPrefix = badge.medalIcon || "🏆";
      const medalPart = badge.medalLabel ? `${badge.medalLabel} medal` : "badge";
      const rows = friends.map((f) => ({
        recipient_id: f.otherId,
        sender_id: user.id,
        type: "badge",
        title: `${medalPrefix} ${who} earned a ${medalPart}: ${badge.name}!`,
        body: `${badge.rankLabel || "Milestone"} — ${badge.detail || "Badge completed!"}`,
        payload: {
          rankKey: badge.rankKey || "",
          rankLabel: badge.rankLabel || "",
          name: badge.name || "",
          medalTier: badge.medalTier || "",
          medalLabel: badge.medalLabel || "",
          detail: badge.detail || ""
        }
      }));

      await client.from("friend_notifications").insert(rows);
    } catch {
      // non-fatal background notify
    }
  }

  async function notifyOwnerOfStar(ownerId, sightingId, sightingLabel = "your sighting") {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !ownerId || String(ownerId) === String(user.id)) return false;
    try {
      const myProf = await ensureMyProfile();
      const who = myProf?.display_name || myProf?.username || "A friend";
      const label = String(sightingLabel || "your sighting").trim();
      const { error } = await client.from("friend_notifications").insert({
        recipient_id: ownerId,
        sender_id: user.id,
        type: "star_received",
        title: `⭐ ${who} starred your discovery: ${label}!`,
        body: "Someone loved your find! Check it out in your sightings log & Starred list.",
        payload: {
          sightingId: String(sightingId || ""),
          label
        }
      });
      if (error) return false;
      return true;
    } catch {
      return false;
    }
  }

  // Wildlife Challenges
  async function fetchChallenges() {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];

    const { data: challenges, error } = await client
      .from("challenges")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;
    if (!challenges || !challenges.length) return [];

    const cIds = challenges.map((c) => c.id);
    const { data: parts } = await client
      .from("challenge_participants")
      .select("*")
      .in("challenge_id", cIds);

    const partMap = {};
    (parts || []).forEach((p) => {
      if (!partMap[p.challenge_id]) partMap[p.challenge_id] = [];
      partMap[p.challenge_id].push(p.user_id);
    });

    return challenges.map((c) => ({
      ...c,
      participantIds: Array.from(new Set([c.creator_id, ...(partMap[c.id] || [])]))
    }));
  }

  async function createChallenge({ title, description, targetType, targetValue, goalCount, startDate, endDate, inviteIds, rules }) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in first to create a challenge.");
    if (!title?.trim()) throw new Error("Enter a challenge title.");
    if (!endDate) throw new Error("Pick an end date.");

    const cleanRules = {
      includeDomestic: Boolean(rules?.includeDomestic || targetType === "count_domestic"),
      includeSigns: Boolean(rules?.includeSigns || targetType === "count_signs"),
      unlimited: Boolean(rules?.unlimited)
    };

    const { data: challenge, error } = await client
      .from("challenges")
      .insert({
        creator_id: user.id,
        title: title.trim(),
        description: String(description || "").trim(),
        target_type: targetType || "count_living",
        target_value: String(targetValue || "").trim(),
        goal_count: Math.max(1, Math.round(Number(goalCount) || 1)),
        start_date: startDate || new Date().toISOString().slice(0, 10),
        end_date: endDate,
        rules: cleanRules
      })
      .select("*")
      .single();

    if (error) throw error;

    // Add creator + invited accepted friends
    const participantRows = [{ challenge_id: challenge.id, user_id: user.id }];
    const invites = Array.from(new Set((inviteIds || []).filter((id) => id && id !== user.id)));
    invites.forEach((uid) => participantRows.push({ challenge_id: challenge.id, user_id: uid }));

    await client.from("challenge_participants").insert(participantRows);

    if (invites.length) {
      const myProf = await ensureMyProfile();
      const who = myProf?.display_name || myProf?.username || "A friend";
      const notifRows = invites.map((uid) => ({
        recipient_id: uid,
        sender_id: user.id,
        type: "challenge_invite",
        title: `${who} challenged you: ${challenge.title}`,
        body: `${cleanRules.unlimited ? "Most found wins (Unlimited)" : `Goal: ${challenge.goal_count}`} • Ends ${challenge.end_date}`,
        payload: { challengeId: challenge.id }
      }));
      await client.from("friend_notifications").insert(notifRows);
    }

    return challenge;
  }

  async function joinChallenge(challengeId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in required.");
    const { error } = await client
      .from("challenge_participants")
      .insert({ challenge_id: challengeId, user_id: user.id });
    if (error && !String(error.message || "").includes("duplicate")) throw error;
  }

  async function deleteChallenge(challengeId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in required.");
    const { error } = await client
      .from("challenges")
      .delete()
      .eq("id", challengeId)
      .eq("creator_id", user.id);
    if (error) throw error;
  }

  // Compute real live challenge progress for one participant honoring custom challenge rules!
  function scoreParticipantForChallenge(challenge, sightings) {
    const startMs = new Date(`${challenge.start_date}T00:00:00`).getTime();
    const endMs = new Date(`${challenge.end_date}T23:59:59`).getTime();
    const valLower = String(challenge.target_value || "").trim().toLowerCase();
    const rules = challenge.rules && typeof challenge.rules === "object" ? challenge.rules : {};
    const allowDomestic = Boolean(rules.includeDomestic || challenge.target_type === "count_domestic");
    const allowSigns = Boolean(rules.includeSigns || challenge.target_type === "count_signs");

    const qualifying = (sightings || []).filter((s) => {
      const isDom = isDomesticSighting(s);
      const isAlive = String(s.condition || "alive").toLowerCase() === "alive";

      // Target-specific filters
      if (challenge.target_type === "count_domestic") {
        if (!isDom) return false;
        if (!isAlive && !allowSigns) return false;
      } else if (challenge.target_type === "count_signs") {
        if (isAlive) return false;
        if (isDom && !allowDomestic) return false;
      } else {
        // Default: wild living only unless custom rules opt in domestic and/or signs/remains
        if (isDom && !allowDomestic) return false;
        if (!isAlive && !allowSigns) return false;
      }

      const dtMs = s.datetime ? new Date(s.datetime).getTime() : NaN;
      if (!Number.isNaN(dtMs)) {
        if (!Number.isNaN(startMs) && dtMs < startMs) return false;
        if (!Number.isNaN(endMs) && dtMs > endMs) return false;
      }
      if (challenge.target_type === "count_taxon" && valLower) {
        const hay = [
          s.kingdom, s.phylum, s.taxClass || s.tax_class,
          s.order || s.tax_order, s.group || s.tax_group,
          s.family, s.genus
        ].join(" ").toLowerCase();
        return hay.includes(valLower);
      }
      if (challenge.target_type === "find_species" && valLower) {
        const c = String(s.commonName || s.common_name || "").toLowerCase();
        const sc = String(s.scientificName || s.scientific_name || "").toLowerCase();
        return c.includes(valLower) || sc.includes(valLower);
      }
      return true;
    });

    if (challenge.target_type === "count_unique_species" || challenge.target_type === "count_taxon") {
      const uniq = new Set(
        qualifying.map((s) => String(s.scientificName || s.scientific_name || s.commonName || s.common_name || "").trim().toLowerCase()).filter(Boolean)
      );
      return uniq.size;
    }

    return qualifying.length;
  }

  // ---------- Friends-Only Private Chat (RLS + Realtime) ----------
  let chatChannel = null;

  async function fetchChatMessages(friendId, limit = 150) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !friendId) return [];

    const { data, error } = await client
      .from("friend_messages")
      .select("*")
      .or(`and(sender_id.eq.${user.id},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${user.id})`)
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }

  async function fetchUnreadChatCounts() {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return {};

    const { data, error } = await client
      .from("friend_messages")
      .select("sender_id")
      .eq("recipient_id", user.id)
      .eq("is_read", false);

    if (error) return {};
    const counts = {};
    (data || []).forEach((row) => {
      counts[row.sender_id] = (counts[row.sender_id] || 0) + 1;
    });
    return counts;
  }

  async function sendChatMessage(friendId, text) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in first to chat with friends.");
    const body = String(text || "").trim();
    if (!body) throw new Error("Type a message first.");
    if (body.length > 2000) throw new Error("Message is too long (max 2,000 characters).");

    const { data, error } = await client
      .from("friend_messages")
      .insert({
        sender_id: user.id,
        recipient_id: friendId,
        body
      })
      .select("*")
      .single();

    if (error) throw error;

    // Best-effort notification so friend sees an alert badge & popup when not viewing chat
    try {
      const myProf = await ensureMyProfile();
      const who = myProf?.display_name || myProf?.username || "A friend";
      const preview = body.length > 90 ? `${body.slice(0, 87)}...` : body;
      await client.from("friend_notifications").insert({
        recipient_id: friendId,
        sender_id: user.id,
        type: "message",
        title: `💬 Message from ${who}`,
        body: preview,
        payload: { messageId: data.id, fromUserId: user.id }
      });
    } catch {
      // non-fatal
    }

    return data;
  }

  async function markChatRead(friendId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !friendId) return;
    await client
      .from("friend_messages")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("recipient_id", user.id)
      .eq("sender_id", friendId)
      .eq("is_read", false);
  }

  async function deleteChatMessage(messageId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !messageId) throw new Error("Sign in required.");
    const { error } = await client
      .from("friend_messages")
      .delete()
      .eq("id", messageId)
      .eq("sender_id", user.id);
    if (error) throw error;
  }

  function subscribeToIncomingMessages(onInsert, onDelete, onUpdate) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || typeof client.channel !== "function") return null;

    if (chatChannel) {
      try { client.removeChannel(chatChannel); } catch {}
      chatChannel = null;
    }

    chatChannel = client
      .channel(`wildspot-chat-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "friend_messages" },
        (payload) => {
          const row = payload?.new;
          if (!row) return;
          if (row.sender_id === user.id || row.recipient_id === user.id) {
            if (typeof onInsert === "function") onInsert(row);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "friend_messages" },
        (payload) => {
          const row = payload?.new;
          if (!row) return;
          if (row.sender_id === user.id || row.recipient_id === user.id) {
            if (typeof onUpdate === "function") onUpdate(row);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "friend_messages" },
        (payload) => {
          const oldRow = payload?.old;
          if (oldRow?.id && typeof onDelete === "function") onDelete(oldRow.id);
        }
      )
      .subscribe();

    return chatChannel;
  }

  let readsChannel = null;

  async function fetchMessageReads(chatType, messageIds) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !Array.isArray(messageIds) || !messageIds.length) return [];
    const clean = Array.from(new Set(messageIds.filter(Boolean))).slice(-200);
    if (!clean.length) return [];
    const { data, error } = await client
      .from("chat_message_reads")
      .select("chat_type, message_id, user_id, read_at")
      .eq("chat_type", String(chatType))
      .in("message_id", clean);
    if (error) return [];
    return data || [];
  }

  async function markMessagesRead(chatType, messageIds) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !Array.isArray(messageIds) || !messageIds.length) return;
    const clean = Array.from(new Set(messageIds.filter(Boolean))).slice(-60);
    if (!clean.length) return;
    const nowIso = new Date().toISOString();
    const rows = clean.map((mid) => ({
      chat_type: String(chatType),
      message_id: mid,
      user_id: user.id,
      read_at: nowIso
    }));
    try {
      await client
        .from("chat_message_reads")
        .upsert(rows, { onConflict: "chat_type,message_id,user_id" });
    } catch {}
  }

  function subscribeToMessageReads(onReadChange) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || typeof client.channel !== "function") return null;

    if (readsChannel) {
      try { client.removeChannel(readsChannel); } catch {}
      readsChannel = null;
    }

    readsChannel = client
      .channel(`wildspot-reads-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_message_reads" },
        (payload) => {
          const row = payload?.new;
          if (row && typeof onReadChange === "function") onReadChange(row);
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "chat_message_reads" },
        (payload) => {
          const row = payload?.new;
          if (row && typeof onReadChange === "function") onReadChange(row);
        }
      )
      .subscribe();

    return readsChannel;
  }

  let notifChannel = null;

  function subscribeToNotifications(onInsert) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || typeof client.channel !== "function") return null;

    if (notifChannel) {
      try { client.removeChannel(notifChannel); } catch {}
      notifChannel = null;
    }

    notifChannel = client
      .channel(`wildspot-notifs-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "friend_notifications" },
        (payload) => {
          const row = payload?.new;
          if (!row || row.recipient_id !== user.id) return;
          if (typeof onInsert === "function") onInsert(row);
        }
      )
      .subscribe();

    return notifChannel;
  }

  // ---------- Starred Sightings (Private Favorites of Own or Accepted Friends' Sightings) ----------
  async function fetchStarredSightings() {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];

    const { data, error } = await client
      .from("starred_sightings")
      .select("owner_id, sighting_id, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async function starSighting(ownerId, sightingId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in required to sync stars.");
    if (!ownerId || !sightingId) throw new Error("Invalid sighting reference.");

    const { error } = await client
      .from("starred_sightings")
      .upsert(
        { user_id: user.id, owner_id: ownerId, sighting_id: String(sightingId) },
        { onConflict: "user_id,owner_id,sighting_id" }
      );

    if (error) throw error;
    return true;
  }

  async function unstarSighting(ownerId, sightingId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in required to sync stars.");
    if (!ownerId || !sightingId) return false;

    const { error } = await client
      .from("starred_sightings")
      .delete()
      .eq("user_id", user.id)
      .eq("owner_id", ownerId)
      .eq("sighting_id", String(sightingId));

    if (error) throw error;
    return true;
  }

  async function fetchSightingsByRefs(refs) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !Array.isArray(refs) || !refs.length) return [];

    const clean = refs.filter((r) => r && r.owner_id && r.sighting_id).slice(0, 60);
    if (!clean.length) return [];

    const byOwner = {};
    clean.forEach((r) => {
      if (!byOwner[r.owner_id]) byOwner[r.owner_id] = [];
      byOwner[r.owner_id].push(String(r.sighting_id));
    });

    const batches = await Promise.all(
      Object.entries(byOwner).map(async ([ownerId, ids]) => {
        const { data, error } = await client
          .from("sightings")
          .select("*")
          .eq("user_id", ownerId)
          .in("id", ids);
        if (error) return [];
        return data || [];
      })
    );

    return batches.flat();
  }

  // ---------- Collective Species Dex (Privacy-Safe Community Aggregate RPC) ----------
  async function fetchCollectiveSpecies() {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];

    const { data, error } = await client.rpc("get_collective_species");
    if (error) throw error;
    return data || [];
  }

  // ---------- Community Find of the Month / Season / Year Voting ----------
  async function fetchCommunityVoteNominees(scope, periodKey) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];
    const { data, error } = await client.rpc("get_community_vote_nominees", {
      p_scope: String(scope || "month"),
      p_period_key: String(periodKey || "")
    });
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  }

  async function castCommunityVote(scope, periodKey, nomineeOwnerId, nomineeSightingId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in first to vote.");
    if (!nomineeOwnerId || !nomineeSightingId) throw new Error("Invalid nominee.");
    if (String(nomineeOwnerId) === String(user.id)) {
      throw new Error("You can't vote for your own find — pick another explorer's discovery!");
    }
    const { error } = await client
      .from("community_find_votes")
      .upsert(
        {
          voter_id: user.id,
          scope: String(scope),
          period_key: String(periodKey),
          nominee_owner_id: nomineeOwnerId,
          nominee_sighting_id: String(nomineeSightingId)
        },
        { onConflict: "voter_id,scope,period_key" }
      );
    if (error) throw error;
    return true;
  }

  async function removeCommunityVote(scope, periodKey) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return false;
    const { error } = await client
      .from("community_find_votes")
      .delete()
      .eq("voter_id", user.id)
      .eq("scope", String(scope))
      .eq("period_key", String(periodKey));
    if (error) throw error;
    return true;
  }

  // ---------- All-Friends Group Chat Pool (RLS: Self + Accepted Friends Only) ----------
  let poolChannel = null;

  async function fetchPoolMessages(limit = 150) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];

    const { data, error } = await client
      .from("friend_pool_messages")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }

  async function sendPoolMessage(text) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in first to post in the chat pool.");
    const body = String(text || "").trim();
    if (!body) throw new Error("Type a message first.");
    if (body.length > 2000) throw new Error("Message is too long (max 2,000 characters).");

    const { data, error } = await client
      .from("friend_pool_messages")
      .insert({ sender_id: user.id, body })
      .select("*")
      .single();

    if (error) throw error;

    // Best-effort notification to accepted friends
    try {
      const [{ friends }, myProf] = await Promise.all([
        fetchFriendsOverview(),
        ensureMyProfile()
      ]);
      if (friends.length) {
        const who = myProf?.display_name || myProf?.username || "A friend";
        const preview = body.length > 90 ? `${body.slice(0, 87)}...` : body;
        const rows = friends.map((f) => ({
          recipient_id: f.otherId,
          sender_id: user.id,
          type: "message",
          title: `💬 ${who} in All-Friends Chat`,
          body: preview,
          payload: { poolMessageId: data.id, fromUserId: user.id, isPool: true }
        }));
        await client.from("friend_notifications").insert(rows);
      }
    } catch {
      // non-fatal
    }

    return data;
  }

  async function deletePoolMessage(messageId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !messageId) throw new Error("Sign in required.");
    const { error } = await client
      .from("friend_pool_messages")
      .delete()
      .eq("id", messageId)
      .eq("sender_id", user.id);
    if (error) throw error;
  }

  function subscribeToPoolMessages(onInsert, onDelete) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || typeof client.channel !== "function") return null;

    if (poolChannel) {
      try { client.removeChannel(poolChannel); } catch {}
      poolChannel = null;
    }

    poolChannel = client
      .channel(`wildspot-pool-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "friend_pool_messages" },
        (payload) => {
          const row = payload?.new;
          if (row && typeof onInsert === "function") onInsert(row);
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "friend_pool_messages" },
        (payload) => {
          const oldRow = payload?.old;
          if (oldRow?.id && typeof onDelete === "function") onDelete(oldRow.id);
        }
      )
      .subscribe();

    return poolChannel;
  }

  // ---------- Selective Group Chats (RLS: Creator + Selected Accepted Friends Only) ----------
  let groupMsgChannel = null;

  async function fetchChatGroups() {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) return [];

    const { data: groups, error } = await client
      .from("chat_groups")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;
    if (!groups || !groups.length) return [];

    const gIds = groups.map((g) => g.id);
    const { data: members } = await client
      .from("chat_group_members")
      .select("group_id, user_id")
      .in("group_id", gIds);

    const memMap = {};
    (members || []).forEach((m) => {
      if (!memMap[m.group_id]) memMap[m.group_id] = [];
      memMap[m.group_id].push(m.user_id);
    });

    return groups.map((g) => ({
      ...g,
      memberIds: Array.from(new Set([g.creator_id, ...(memMap[g.id] || [])]))
    }));
  }

  async function createChatGroup(name, memberIds) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user) throw new Error("Sign in first to create a group chat.");
    const cleanName = String(name || "").trim().slice(0, 60);
    if (!cleanName) throw new Error("Enter a group name.");

    const { data: group, error } = await client
      .from("chat_groups")
      .insert({ creator_id: user.id, name: cleanName })
      .select("*")
      .single();

    if (error) throw error;

    const selected = Array.from(new Set([user.id, ...(memberIds || []).filter(Boolean)]));
    const rows = selected.map((uid) => ({ group_id: group.id, user_id: uid }));
    const { error: memErr } = await client.from("chat_group_members").insert(rows);
    if (memErr) throw memErr;

    // Notify invited friends
    const invites = selected.filter((uid) => uid !== user.id);
    if (invites.length) {
      try {
        const myProf = await ensureMyProfile();
        const who = myProf?.display_name || myProf?.username || "A friend";
        await client.from("friend_notifications").insert(
          invites.map((uid) => ({
            recipient_id: uid,
            sender_id: user.id,
            type: "message",
            title: `${who} added you to group "${cleanName}"`,
            body: "Open Friends → Selective Groups to join the chat.",
            payload: { groupId: group.id, isGroupInvite: true }
          }))
        );
      } catch {}
    }

    return { ...group, memberIds: selected };
  }

  async function updateChatGroup(groupId, name, desiredMemberIds) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !groupId) throw new Error("Sign in required.");
    const cleanName = String(name || "").trim().slice(0, 60);
    if (!cleanName) throw new Error("Enter a group name.");

    const { error: upErr } = await client
      .from("chat_groups")
      .update({ name: cleanName })
      .eq("id", groupId)
      .eq("creator_id", user.id);
    if (upErr) throw upErr;

    const { data: existingRows } = await client
      .from("chat_group_members")
      .select("user_id")
      .eq("group_id", groupId);

    const existing = new Set((existingRows || []).map((r) => r.user_id));
    const desired = new Set([user.id, ...(desiredMemberIds || []).filter(Boolean)]);

    const toAdd = Array.from(desired).filter((uid) => !existing.has(uid));
    const toRemove = Array.from(existing).filter((uid) => !desired.has(uid) && uid !== user.id);

    if (toAdd.length) {
      await client.from("chat_group_members").insert(toAdd.map((uid) => ({ group_id: groupId, user_id: uid })));
    }
    if (toRemove.length) {
      await client.from("chat_group_members").delete().eq("group_id", groupId).in("user_id", toRemove);
    }

    return { id: groupId, name: cleanName, memberIds: Array.from(desired) };
  }

  async function deleteChatGroup(groupId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !groupId) throw new Error("Sign in required.");
    const { error } = await client
      .from("chat_groups")
      .delete()
      .eq("id", groupId)
      .eq("creator_id", user.id);
    if (error) throw error;
  }

  async function leaveChatGroup(groupId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !groupId) throw new Error("Sign in required.");
    const { error } = await client
      .from("chat_group_members")
      .delete()
      .eq("group_id", groupId)
      .eq("user_id", user.id);
    if (error) throw error;
  }

  async function fetchGroupMessages(groupId, limit = 150) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !groupId) return [];
    const { data, error } = await client
      .from("chat_group_messages")
      .select("*")
      .eq("group_id", groupId)
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error) throw error;
    return data || [];
  }

  async function sendGroupMessage(groupId, text) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !groupId) throw new Error("Pick a group chat first.");
    const body = String(text || "").trim();
    if (!body) throw new Error("Type a message first.");
    if (body.length > 2000) throw new Error("Message is too long (max 2,000 characters).");

    const { data, error } = await client
      .from("chat_group_messages")
      .insert({ group_id: groupId, sender_id: user.id, body })
      .select("*")
      .single();
    if (error) throw error;

    // Best-effort notification to every other member in this selective group chat
    try {
      const [{ data: grp }, { data: members }, myProf] = await Promise.all([
        client.from("chat_groups").select("name, creator_id").eq("id", groupId).single(),
        client.from("chat_group_members").select("user_id").eq("group_id", groupId),
        ensureMyProfile()
      ]);
      const recipientIds = Array.from(new Set([
        grp?.creator_id,
        ...(members || []).map((m) => m.user_id)
      ].filter((uid) => uid && uid !== user.id)));

      if (recipientIds.length) {
        const who = myProf?.display_name || myProf?.username || "A friend";
        const grpName = grp?.name || "Group Chat";
        const preview = body.length > 90 ? `${body.slice(0, 87)}...` : body;
        const rows = recipientIds.map((uid) => ({
          recipient_id: uid,
          sender_id: user.id,
          type: "message",
          title: `💬 ${who} in ${grpName}`,
          body: preview,
          payload: { groupId, groupMessageId: data.id, fromUserId: user.id, isGroup: true }
        }));
        await client.from("friend_notifications").insert(rows);
      }
    } catch {
      // non-fatal
    }

    return data;
  }

  async function deleteGroupMessage(messageId) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || !messageId) throw new Error("Sign in required.");
    const { error } = await client
      .from("chat_group_messages")
      .delete()
      .eq("id", messageId)
      .eq("sender_id", user.id);
    if (error) throw error;
  }

  function subscribeToGroupMessages(onInsert, onDelete) {
    const client = getActiveClient();
    const user = currentUser();
    if (!client || !user || typeof client.channel !== "function") return null;

    if (groupMsgChannel) {
      try { client.removeChannel(groupMsgChannel); } catch {}
      groupMsgChannel = null;
    }

    groupMsgChannel = client
      .channel(`wildspot-group-msgs-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_group_messages" },
        (payload) => {
          const row = payload?.new;
          if (row && typeof onInsert === "function") onInsert(row);
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "chat_group_messages" },
        (payload) => {
          const oldRow = payload?.old;
          if (oldRow?.id && typeof onDelete === "function") onDelete(oldRow.id);
        }
      )
      .subscribe();

    return groupMsgChannel;
  }

  function unsubscribeChat() {
    const client = getActiveClient();
    if (chatChannel && client && typeof client.removeChannel === "function") {
      try { client.removeChannel(chatChannel); } catch {}
    }
    if (poolChannel && client && typeof client.removeChannel === "function") {
      try { client.removeChannel(poolChannel); } catch {}
    }
    if (groupMsgChannel && client && typeof client.removeChannel === "function") {
      try { client.removeChannel(groupMsgChannel); } catch {}
    }
    if (notifChannel && client && typeof client.removeChannel === "function") {
      try { client.removeChannel(notifChannel); } catch {}
    }
    if (readsChannel && client && typeof client.removeChannel === "function") {
      try { client.removeChannel(readsChannel); } catch {}
    }
    chatChannel = null;
    poolChannel = null;
    groupMsgChannel = null;
    notifChannel = null;
    readsChannel = null;
  }

  return {
    APP_SHARE_URL,
    ensureMyProfile,
    updateMyDisplayName,
    fetchProfilesByIds,
    sendFriendRequest,
    respondToFriendRequest,
    removeFriendship,
    fetchFriendsOverview,
    fetchFriendsOfFriends,
    fetchFriendsSightings,
    fetchFriendsScoreSightings,
    RARITY_TIER_BASE_POINTS,
    isDomesticSighting,
    isCountableWildLiving,
    getVariantMeta,
    getSightingPointsBreakdown,
    getSightingPoints,
    isSameIndividualMarked,
    evaluateSameIndividualCooldowns,
    computeUserScoreSummary,
    fetchNotifications,
    markAllNotificationsRead,
    notifyFriendsOfSighting,
    notifyFriendsOfBadge,
    notifyOwnerOfStar,
    fetchChallenges,
    createChallenge,
    joinChallenge,
    deleteChallenge,
    scoreParticipantForChallenge,
    fetchChatMessages,
    fetchUnreadChatCounts,
    sendChatMessage,
    markChatRead,
    deleteChatMessage,
    fetchMessageReads,
    markMessagesRead,
    subscribeToMessageReads,
    fetchPoolMessages,
    sendPoolMessage,
    deletePoolMessage,
    subscribeToPoolMessages,
    fetchChatGroups,
    createChatGroup,
    updateChatGroup,
    deleteChatGroup,
    leaveChatGroup,
    fetchGroupMessages,
    sendGroupMessage,
    deleteGroupMessage,
    subscribeToGroupMessages,
    fetchStarredSightings,
    starSighting,
    unstarSighting,
    fetchSightingsByRefs,
    fetchCollectiveSpecies,
    fetchCommunityVoteNominees,
    castCommunityVote,
    removeCommunityVote,
    subscribeToIncomingMessages,
    subscribeToNotifications,
    unsubscribeChat
  };
})();
