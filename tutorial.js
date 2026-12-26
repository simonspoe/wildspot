/* ==========================================================================
   WildSpot — Complete Interactive Step-by-Step Guided Tutorial (18 Steps)
   Walks new users across EVERY tab, modal, badge, record, chat & tip with
   live spotlights, plain-English explanations, and "Try It!" shortcuts.
   ========================================================================== */

window.WILDSPOT_TUTORIAL = (() => {
  "use strict";

  const SEEN_KEY = "wildspot_tutorial_seen_v1";

  const STEPS = [
    {
      id: "welcome",
      chapter: "Start",
      icon: "👋",
      title: "Welcome to WildSpot!",
      where: "Top bar & 6 Main Workspace Tabs",
      target: ".page-tabs",
      tab: "dashboard",
      body: "WildSpot is your personal wildlife diary, field guide, map, trophy case, and family/friends explorer. This quick 18-step tour shows where everything lives so you never feel lost.",
      bullets: [
        "Use the 6 tabs above to switch between Dashboard, Around You, Encyclopedia, Food Web, Community, and Friends.",
        "Tap Back or Next anytime — or click any step dot below to jump straight to a topic.",
        "You can replay this tour anytime by clicking '🎓 Tutorial' or the '?' Help icon at the top!"
      ]
    },
    {
      id: "account",
      chapter: "Start",
      icon: "☁️",
      title: "Sign In & Cloud Sync (PC + Phone)",
      where: "Top-right Profile / Sign In pill",
      target: "#accountBtn",
      tab: "dashboard",
      body: "Your sightings save automatically on your device AND sync safely to the cloud when you sign in — so you can log on a phone and view on a computer!",
      bullets: [
        "Sign in once on each device to sync photos, videos, audio, stars, friends & chats.",
        "Offline? No problem! New sightings wait in an Offline Sync Queue and upload automatically when you reconnect.",
        "Use the Download icon in the top bar anytime for a full JSON backup or CSV spreadsheet export."
      ]
    },
    {
      id: "camera",
      chapter: "ID & Log",
      icon: "📷",
      title: "Snap & Instant Camera ID",
      where: "Top bar Camera icon",
      target: "#openCameraIdBtn",
      tab: "dashboard",
      tryLabel: "Open Camera ID",
      tryAction: "camera",
      body: "Spot something cool outside? Snap it directly inside WildSpot and let AI identify it immediately!",
      bullets: [
        "Includes camera Flip, Torch/Flash, Tap-to-Focus, Pinch-to-Zoom, and a 30-second Video Clip mode.",
        "Works cleanly on Pixel, Android, iPhone, and desktop webcams (falls back to native camera picker if needed).",
        "After snapping, choose Retake or Use Photo to jump straight into instant identification."
      ]
    },
    {
      id: "log",
      chapter: "ID & Log",
      icon: "➕",
      title: "Log Sightings (Photos, Paste, Sound & Auto-Pin)",
      where: "Top-right red '+ Log Sighting' button",
      target: "#openLogModalBtn",
      tab: "dashboard",
      tryLabel: "Open Log Form",
      tryAction: "log",
      body: "The heart of WildSpot! Log living wildlife, animal signs (tracks, droppings, nests, webs, calls), or even domestic animals for challenges.",
      bullets: [
        "Upload OR paste images (up to 6 angles for 1 accurate AI ID!), attach video clips, or record bird/frog/insect sounds.",
        "No GPS in your photo? Just type a town or beach like 'Waikoloa, Hawaii' and WildSpot auto-places the pin AND scores rarity there!",
        "Check '🔁 Same individual I already logged' for returning backyard visitors so they stay in your diary for 0 duplicate points.",
        "Multi-Subject Scan (OFF by default) can detect up to 10 species inside one single photo!"
      ]
    },
    {
      id: "ai_key",
      chapter: "ID & Log",
      icon: "✨",
      title: "One-Time Free AI Key Setup (Optional)",
      where: "Top bar Sparkle (✦) AI ID button",
      target: "#openAiIdBtn",
      tab: "dashboard",
      tryLabel: "Open AI ID",
      tryAction: "ai",
      body: "AI Photo/Sound ID uses your own free one-time Google Gemini API key so it stays fast, private, and free for everyone.",
      bullets: [
        "You get accurate species, domestic breeds & exact color patterns, morphs, life stage, sex clues, and size/weight estimates!",
        "If AI guesses wrong, tell it why ('wrong beak', 'no spots') and it re-thinks for better suggestions.",
        "No key? Logging, Maps, Encyclopedia, Community, Friends, Records & Soundscape ALL still work!"
      ]
    },
    {
      id: "tools_strip",
      chapter: "ID & Log",
      icon: "🧰",
      title: "Recaps, Wish List & Field Trips",
      where: "Dashboard Quick Tools Strip",
      target: ".dashboard-tools-strip",
      tab: "dashboard",
      tryLabel: "Open Wish List",
      tryAction: "wishlist",
      body: "Right under the main tabs are your quick personal tools — inspired by music-app recaps and real field notebooks!",
      bullets: [
        "✨ Year Recap, 📅 Month Recap & 🍂 Season Recap: animated slideshows of your top group, streak, rarest find & downloadable Share Card PNG!",
        "🎯 Wish List: list dream species you want to find — WildSpot alerts you whenever YOU check one off OR a friend spots one!",
        "🧭 Field Trips: turn on Trip Mode during a hike so every sighting logged gets grouped together automatically."
      ]
    },
    {
      id: "map",
      chapter: "Map & Scores",
      icon: "🗺️",
      title: "Interactive World Map & Friends' Pins",
      where: "Dashboard → Map section",
      target: "#worldMap",
      tab: "dashboard",
      body: "Every sighting with GPS or a location name appears on the dark interactive map — including your accepted friends' pins!",
      bullets: [
        "Click ANY pin (or cluster bubble) to open its photo, rarity score, and full Encyclopedia dossier.",
        "Toggle Friends' Pins, Range/Migration Overlays, Custom Cutoff Dates, and Kingdom → Genus filters right above the map.",
        "Need to move a pin far away? Use Drag Pin — clustering pauses automatically so long-distance drags work at any zoom!",
        "Check the legend right under the map: solid rings = Exact GPS, dashed = Auto-placed, pulsing = Rare+, blue = Friends."
      ]
    },
    {
      id: "regional",
      chapter: "Map & Scores",
      icon: "📍",
      title: "Regional Species Completion (State & Country)",
      where: "Dashboard → Regional Species Completion",
      target: "#geoCoveragePanel",
      tab: "dashboard",
      body: "See what percentage of each life category you've found inside any US State/Territory or Country — using live iNaturalist totals!",
      bullets: [
        "Pick 'State / Territory' or 'Country', type a place (like 'Florida' or 'United States'), and click 'Load %'.",
        "Switch between 'You' and 'You + Friends', filter by any individual category (Snakes, Lizards, Mammals, etc.), and sort.",
        "Regional Badges appear right inside the banner — including ALL 7 taxonomic ranks (so 1 Osprey = 💎 100% Pandion & Pandionidae!)."
      ]
    },
    {
      id: "feed",
      chapter: "Map & Scores",
      icon: "🗂️",
      title: "Your Sightings Feed, Filters & Photo Badges",
      where: "Dashboard → Sightings Feed",
      target: ".feed-section-tabs, #sightingsFeedContainer",
      tab: "dashboard",
      body: "Filter, sort, star, and share every find in Cards or Table view!",
      bullets: [
        "Switch tabs between Wild Living, Signs & Domestic, and ★ Starred Favorites (your own + friends' starred finds!).",
        "Sort by Newest, Oldest, Rarest First, Highest Points, Closest Related, or A–Z — and filter all 7 ranks from Kingdom down to Genus.",
        "Color-coded badges prove photo ownership: emerald = Your Photo, sky-blue = Friend's Photo, purple = Community, amber = Online Reference.",
        "Every card lets you make a shareable Trading Card PNG, open Range/Encyclopedia, edit, or delete."
      ]
    },
    {
      id: "trophies",
      chapter: "Map & Scores",
      icon: "🏆",
      title: "Trophy Case: Medals, Regional & 141 Recordholders",
      where: "Top bar Trophy icon",
      target: "#openTrophiesBtn",
      tab: "dashboard",
      tryLabel: "Open Trophy Case",
      tryAction: "trophy",
      body: "Earn three completely different kinds of collector badges as your life list grows!",
      bullets: [
        "Taxonomic Medals: pure % tiers across EVERY rank — 🥉 Bronze 10%, 🥈 Silver 50%, 🥇 Gold 100% (plus Challenge Badges!).",
        "Regional Badges: easier State/Territory (10/25/50/100%) & Country (5/15/35/100%) tiers across Categories AND all 7 ranks!",
        "141 Real-Life Recordholders: unlock badges for Peregrine Falcon, American Alligator, Eastern Diamondback, Monarch, Bald Cypress & more — tap '+ Add to Wish List' on locked targets!"
      ]
    },
    {
      id: "around",
      chapter: "Explore",
      icon: "☀️",
      title: "Right Now Around You",
      where: "Main Tab → Around You",
      target: "#tabAroundBtn",
      tab: "around",
      body: "Not sure what to look for today? This tab predicts what wildlife is active RIGHT NOW based on your location, season, time of day, and weather!",
      bullets: [
        "Combines confirmed local observations WITH activity-window predictions (dawn, midday, dusk, night, rain/heat).",
        "Every card shows real species photos, peak activity status, and quick buttons to view Info or log it."
      ]
    },
    {
      id: "encyclopedia",
      chapter: "Explore",
      icon: "📖",
      title: "Encyclopedia (Photos, Sounds, First Aid & Health)",
      where: "Main Tab → Encyclopedia (or click any sighting!)",
      target: "#tabEncyclopediaBtn",
      tab: "encyclopedia",
      body: "Every species opens a full built-in dossier automatically — NO waiting to click 'generate'!",
      bullets: [
        "5-Source Photo Gallery with tabs for Color Morphs (Melanistic, Albino, Piebald), Male vs Female, Ages, Tracks, Droppings & Dens.",
        "Real Species Sounds & Calls Library, Interactive Range & Migration Map, and Full Species History (theories clearly labeled as theories!).",
        "Species-specific Safety, First Aid & Safe Home Remedies — plus a new evidence-graded 🧬 Health Benefits & Medical Research section (like Lion's Mane's 10 researched benefits!)."
      ]
    },
    {
      id: "foodweb",
      chapter: "Explore",
      icon: "🕸️",
      title: "Personal Food Web",
      where: "Main Tab → Food Web",
      target: "#tabFoodWebBtn",
      tab: "foodweb",
      body: "See how every single species you've spotted fits together in nature!",
      bullets: [
        "Visualizes Producers, Herbivores, Omnivores, Predators & Decomposers across your life list.",
        "Filter by Predator → Prey, Pollinators & Plants, Decomposers, or Wild Only to discover missing links to hunt for next!"
      ]
    },
    {
      id: "community_hof",
      chapter: "Community",
      icon: "👑",
      title: "Community Hall of Fame & All-Rank Leaders",
      where: "Main Tab → Community",
      target: "#communityRarestCard, #tabCollectiveBtn",
      tab: "collective",
      body: "See EVERYTHING ever discovered by anyone on WildSpot combined — plus who found the rarest species!",
      bullets: [
        "4-Card Headline Spotlight: #1 Rarest Animal, #1 Rarest Plant, #1 Rarest Fungus & #1 Rarest Sign — showing BOTH 👤 Finder & 📍 Location (raw GPS masked!).",
        "Hall of Fame by Taxonomic Rank covers ALL 7 ranks (Kingdom → Genus) with plain-English nicknames like Parrots, Owls & Hawks!",
        "Search by everyday word ('parrot', 'owl', 'snake') or Latin name and click any card to open its Encyclopedia."
      ]
    },
    {
      id: "community_vote",
      chapter: "Community",
      icon: "🗳️",
      title: "Community Vote & 57 Dynamic Recordholders",
      where: "Community tab → Vote & Records sections",
      target: "#communityVotesSection, #communityRecordsSection",
      tab: "collective",
      body: "Vote on the community's coolest finds and see which spotted species hold real-life records!",
      bullets: [
        "Vote for Find of the Month, Season & Year (1 vote per period, switch anytime — you can't vote for your own finds!).",
        "57 Community Recordholders computed strictly from species actually spotted on the app: Lightest/Heaviest, Fastest, Longest, Loudest, Most Venomous, Oldest & Live Stats!",
        "Check the 'Most Community Records' leader strip to see which explorer holds the crown."
      ]
    },
    {
      id: "friends",
      chapter: "Friends",
      icon: "👥",
      title: "Friends, Leaderboards, Challenges & Filters",
      where: "Main Tab → Friends",
      target: "#tabFriendsBtn",
      tab: "friends",
      body: "Connect securely with family & friends — only accepted friends can view your sightings, stars & chats.",
      bullets: [
        "Add friends with Friend Codes OR tap '+ Add Friend' under 'People You May Know' (Friends of Friends).",
        "Compete on Total Points & Average Points Leaderboards (fairly protected by the Same-Individual Cooldown!).",
        "Create Goal-Based or Unlimited ('Most Finds Wins!') Wildlife Challenges — including optional domestic/sign custom rules.",
        "Use Friends' Sightings filters to find 'Unseen by Me', 'Has Video', 'Rarest First', 'Highest Points', or specific friends!"
      ]
    },
    {
      id: "chats",
      chapter: "Friends",
      icon: "💬",
      title: "3 Chat Modes & Live Read Receipts",
      where: "Friends tab → Chat section",
      target: "#friendsChatLayout, #friendsSignedOutCard, #tabFriendsBtn",
      tab: "friends",
      body: "Talk wildlife with friends three different ways — all with live notifications & read receipts!",
      bullets: [
        "1-on-1 Direct Messages, All-Friends Chat Pool (everyone at once), and Selective Group Chats (pick exactly who's in!).",
        "Every sent message shows live '✓ Sent' → '✓✓ Read by [Name]' receipts (hover to see read times!) + gentle read notifications.",
        "Saved/read Friend Notifications neatly collapse to save space."
      ]
    },
    {
      id: "alerts_updates",
      chapter: "Tips",
      icon: "🔔",
      title: "Alerts, Soundscape & 1-Tap Updates",
      where: "Top bar Bell, Speaker, Refresh & Share icons",
      target: "#openAlertsBtn",
      tab: "dashboard",
      tryLabel: "Open Alerts",
      tryAction: "alerts",
      body: "Customize WildSpot so it feels just right — and stay up to date in one tap!",
      bullets: [
        "🔔 Alerts: choose Off, In-App Only (default), or Device Popups (OFF by default!) with separate toggles for Sightings, Badges, Stars, Wish List & Chat.",
        "🔇 Nature Soundscape (OFF by default): turn on biome-authentic rainforest, desert, ocean, storm & species calls while browsing!",
        "↻ Update Button: glows green whenever a new update drops — tap 'Update Now' to update without closing or reopening the app!",
        "📤 Share App: send WildSpot + your Friend Code by text or email in one click. Happy exploring! 🌿"
      ]
    }
  ];

  let activeIndex = 0;
  let isOpen = false;
  let onNavigateTab = null;
  let onTryAction = null;
  let rafId = null;

  function resolveTargetEl(selectorStr) {
    if (!selectorStr) return null;
    const parts = String(selectorStr).split(",").map((s) => s.trim()).filter(Boolean);
    for (const sel of parts) {
      const el = document.querySelector(sel);
      if (!el) continue;
      if (el.closest(".hidden")) continue;
      const st = window.getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width >= 4 && rect.height >= 4) return el;
    }
    return null;
  }

  function scheduleSync() {
    if (!isOpen || rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      if (isOpen) positionCardAndSpotlight();
    });
  }

  function ensureOverlay() {
    let overlay = document.getElementById("tourOverlay");
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "tourOverlay";
    overlay.className = "tour-overlay hidden";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "WildSpot Interactive Tutorial");
    overlay.innerHTML = `
      <div id="tourSpotlight" class="tour-spotlight hidden"></div>
      <div id="tourCard" class="tour-card">
        <div class="tour-progress-track"><div id="tourProgressFill" class="tour-progress-fill"></div></div>
        <div class="tour-card-head">
          <div style="display:flex;align-items:center;gap:0.45rem;min-width:0;">
            <span id="tourStepIcon" class="tour-step-icon"></span>
            <div style="min-width:0;">
              <div id="tourChapterMeta" class="tour-chapter-meta"></div>
              <h3 id="tourStepTitle" class="tour-step-title"></h3>
            </div>
          </div>
          <button type="button" id="tourCloseBtn" class="modal-close" aria-label="Close tutorial">&times;</button>
        </div>
        <div id="tourWherePill" class="tour-where-pill"></div>
        <p id="tourStepBody" class="tour-step-body"></p>
        <ul id="tourStepBullets" class="tour-step-bullets"></ul>
        <div id="tourDotsRow" class="tour-dots-row" aria-label="Tutorial steps"></div>
        <div class="tour-card-footer">
          <label class="tour-dont-show">
            <input type="checkbox" id="tourDontShowAgain" checked />
            <span>Don't auto-show</span>
          </label>
          <div style="display:flex;gap:0.35rem;flex-wrap:wrap;justify-content:flex-end;">
            <button type="button" id="tourTryBtn" class="btn-secondary btn-sm hidden"></button>
            <button type="button" id="tourPrevBtn" class="btn-ghost btn-sm">&larr; Back</button>
            <button type="button" id="tourNextBtn" class="btn-primary btn-sm">Next &rarr;</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    document.getElementById("tourCloseBtn")?.addEventListener("click", () => close());
    document.getElementById("tourPrevBtn")?.addEventListener("click", () => goTo(activeIndex - 1));
    document.getElementById("tourNextBtn")?.addEventListener("click", () => {
      if (activeIndex >= STEPS.length - 1) close();
      else goTo(activeIndex + 1);
    });
    document.getElementById("tourTryBtn")?.addEventListener("click", () => {
      const st = STEPS[activeIndex];
      if (!st?.tryAction) return;
      close();
      if (typeof onTryAction === "function") onTryAction(st.tryAction);
    });

    window.addEventListener("resize", scheduleSync, { passive: true });
    window.addEventListener("scroll", scheduleSync, { passive: true, capture: true });
    document.addEventListener("keydown", (e) => {
      if (!isOpen) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") {
        if (activeIndex < STEPS.length - 1) goTo(activeIndex + 1);
      } else if (e.key === "ArrowLeft") {
        if (activeIndex > 0) goTo(activeIndex - 1);
      }
    });

    return overlay;
  }

  function positionCardAndSpotlight() {
    const step = STEPS[activeIndex];
    const overlay = document.getElementById("tourOverlay");
    const spot = document.getElementById("tourSpotlight");
    const card = document.getElementById("tourCard");
    if (!card || !spot || !overlay) return;

    const el = resolveTargetEl(step?.target);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.min(430, vw - 24);
    card.style.width = `${cardW}px`;

    if (!el) {
      overlay.classList.remove("has-spot");
      spot.classList.add("hidden");
      card.style.left = `${Math.max(12, Math.round((vw - cardW) / 2))}px`;
      card.style.top = `${Math.max(12, Math.round((vh - (card.offsetHeight || 280)) / 2))}px`;
      card.style.bottom = "auto";
      return;
    }

    const r = el.getBoundingClientRect();
    const pad = 6;
    const sx = Math.max(3, Math.round(r.left - pad));
    const sy = Math.max(3, Math.round(r.top - pad));
    const sw = Math.min(vw - sx - 3, Math.round(r.width + pad * 2));
    const sh = Math.min(vh - sy - 3, Math.round(r.height + pad * 2));

    overlay.classList.add("has-spot");
    spot.style.left = `${sx}px`;
    spot.style.top = `${sy}px`;
    spot.style.width = `${Math.max(24, sw)}px`;
    spot.style.height = `${Math.max(24, sh)}px`;
    spot.classList.remove("hidden");

    // Smart card placement so it avoids covering the highlighted target!
    const ch = Math.min(vh - 28, card.offsetHeight || 280);
    const spaceBelow = vh - (sy + sh) - 14;
    const spaceAbove = sy - 14;
    let topPos = 14;
    if (sh > vh * 0.65) {
      // Very tall section: dock tutorial card neatly near the bottom
      topPos = Math.max(12, vh - ch - 14);
    } else if (spaceBelow >= ch || spaceBelow >= spaceAbove) {
      topPos = Math.min(vh - ch - 12, sy + sh + 12);
    } else {
      topPos = Math.max(12, sy - ch - 12);
    }
    if (topPos < 12) topPos = 12;

    let leftPos = r.left + r.width / 2 - cardW / 2;
    leftPos = Math.max(12, Math.min(vw - cardW - 12, leftPos));

    card.style.left = `${Math.round(leftPos)}px`;
    card.style.top = `${Math.round(topPos)}px`;
    card.style.bottom = "auto";
  }

  function renderStep() {
    const step = STEPS[activeIndex];
    if (!step) return;
    if (step.tab && typeof onNavigateTab === "function") {
      onNavigateTab(step.tab);
    }

    document.getElementById("tourStepIcon").textContent = step.icon || "✨";
    document.getElementById("tourChapterMeta").textContent = `Step ${activeIndex + 1} of ${STEPS.length} • ${step.chapter}`;
    document.getElementById("tourStepTitle").textContent = step.title;
    document.getElementById("tourWherePill").textContent = `📍 Where: ${step.where}`;
    document.getElementById("tourStepBody").textContent = step.body;
    document.getElementById("tourStepBullets").innerHTML = (step.bullets || [])
      .map((b) => `<li>${b.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</li>`)
      .join("");

    const pct = ((activeIndex + 1) / STEPS.length) * 100;
    const fill = document.getElementById("tourProgressFill");
    if (fill) fill.style.width = `${pct}%`;

    const dots = document.getElementById("tourDotsRow");
    if (dots) {
      dots.innerHTML = STEPS.map((s, i) =>
        `<button type="button" class="tour-dot${i === activeIndex ? " active" : (i < activeIndex ? " done" : "")}" data-tour-dot="${i}" title="${i + 1}. ${s.title.replace(/"/g, "&quot;")}" aria-label="Jump to step ${i + 1}: ${s.title.replace(/"/g, "&quot;")}"></button>`
      ).join("");
      dots.querySelectorAll("[data-tour-dot]").forEach((btn) => {
        btn.addEventListener("click", () => goTo(Number(btn.dataset.tourDot)));
      });
    }

    const prevBtn = document.getElementById("tourPrevBtn");
    const nextBtn = document.getElementById("tourNextBtn");
    const tryBtn = document.getElementById("tourTryBtn");
    if (prevBtn) prevBtn.disabled = activeIndex === 0;
    if (nextBtn) nextBtn.textContent = activeIndex >= STEPS.length - 1 ? "Finish Tour ✓" : "Next →";
    if (tryBtn) {
      if (step.tryLabel && step.tryAction) {
        tryBtn.textContent = `Try: ${step.tryLabel}`;
        tryBtn.classList.remove("hidden");
      } else {
        tryBtn.classList.add("hidden");
      }
    }

    // Let tab switch & DOM layout settle, then snap scroll accurately under sticky header!
    window.requestAnimationFrame(() => {
      const el = resolveTargetEl(step.target);
      if (el) {
        const hdr = document.querySelector("header");
        const hdrH = hdr ? Math.round(hdr.getBoundingClientRect().height) : 70;
        const rect = el.getBoundingClientRect();
        const isInHeader = Boolean(el.closest("header"));
        if (isInHeader) {
          window.scrollTo({ top: 0, behavior: "auto" });
        } else {
          const isTall = rect.height > window.innerHeight * 0.52;
          const targetTop = isTall
            ? (window.scrollY + rect.top - hdrH - 14)
            : (window.scrollY + rect.top - Math.max(hdrH + 14, (window.innerHeight - rect.height) / 2));
          window.scrollTo({ top: Math.max(0, Math.round(targetTop)), behavior: "auto" });
        }
      }
      positionCardAndSpotlight();
      setTimeout(positionCardAndSpotlight, 120);
      setTimeout(positionCardAndSpotlight, 350);
    });
  }

  function goTo(idx) {
    activeIndex = Math.max(0, Math.min(STEPS.length - 1, idx));
    renderStep();
  }

  function start(opts = {}) {
    if (typeof opts.onNavigateTab === "function") onNavigateTab = opts.onNavigateTab;
    if (typeof opts.onTryAction === "function") onTryAction = opts.onTryAction;
    ensureOverlay();
    isOpen = true;
    activeIndex = Number.isFinite(opts.startIndex) ? opts.startIndex : 0;
    document.getElementById("tourOverlay")?.classList.remove("hidden");
    renderStep();
  }

  function close() {
    isOpen = false;
    document.getElementById("tourOverlay")?.classList.add("hidden");
    const dontShow = document.getElementById("tourDontShowAgain")?.checked;
    if (dontShow !== false) {
      try { localStorage.setItem(SEEN_KEY, "1"); } catch {}
    }
  }

  function hasSeen() {
    try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return true; }
  }

  function markSeen() {
    try { localStorage.setItem(SEEN_KEY, "1"); } catch {}
  }

  return {
    STEPS,
    start,
    close,
    hasSeen,
    markSeen
  };
})();
