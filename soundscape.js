/* ==========================================================================
   WildSpot — Procedural Biome-Authentic Nature Soundscape Mixer (Web Audio API)
   100% opt-in (OFF by default). Each biome synthesizes genuinely distinct
   species voices matching that exact habitat + Day/Night shifts + weather
   (Clear, Light Rain, Heavy Rain, Thunderstorm) + optional REAL calls!
   ========================================================================== */

window.WILDSPOT_SOUNDSCAPE = (() => {
  "use strict";

  const PREFS_KEY = "wildspot_soundscape_prefs_v2";

  const BIOMES = [
    { id: "none", label: "None (Custom)", emoji: "🎚️", desc: "Weather & custom sliders only", creatures: "Generic subtle wildlife", creaturesDay: "Generic daytime ambience" },
    { id: "forest", label: "Forest", emoji: "🌲", desc: "Woodland breeze & leaf rustle", creatures: "Barred Owl, night crickets, woodland wind", creaturesDay: "Songbirds, woodpecker taps, rustling leaves" },
    { id: "rainforest", label: "Rainforest (Amazon)", emoji: "🌴", desc: "Lush humid canopy & leaf drips", creatures: "Coqui & túngara treefrogs, howler monkey, potoo, katydids", creaturesDay: "Tropical macaws & tanagers, buzzing cicadas, canopy drips" },
    { id: "desert", label: "Desert", emoji: "🏜️", desc: "Warm dry canyon wind & stillness", creatures: "Distant coyote yip-howl, burrowing owl, dry desert cicadas", creaturesDay: "Canyon wren, hawk cries, dry wind & sparse cicadas" },
    { id: "ocean", label: "Ocean", emoji: "🌊", desc: "Deep rolling swells & surf wash", creatures: "Distant humpback whale song, deep swells, night current", creaturesDay: "Distant humpback whales, seabird cries, rolling surf" },
    { id: "beach", label: "Beach", emoji: "🏖️", desc: "Gentle lapping waves & sea breeze", creatures: "Gentle night surf, distant shorebird peeps, sea breeze", creaturesDay: "Laughing gulls, sandpiper peeps, distant osprey whistles" },
    { id: "swamp", label: "Wetland / Swamp", emoji: "🐸", desc: "Humid Florida marsh & ripples", creatures: "Spring peepers, bullfrogs, alligator rumble, barred owl, swamp chorus", creaturesDay: "Marsh birds, buzzing dragonflies, lapping water & bullfrogs" },
    { id: "mountain", label: "Mountain", emoji: "🏔️", desc: "Crisp high-altitude rushing wind", creatures: "Distant elk bugle, loon echoes, sparse alpine crickets", creaturesDay: "Alpine hawk echoes, pine wind, distant elk bugle" }
  ];

  const WEATHER_MODES = [
    { id: "clear", label: "Clear / No Rain", emoji: "☀️" },
    { id: "light_rain", label: "Light Rain", emoji: "🌦️" },
    { id: "heavy_rain", label: "Heavy Rain", emoji: "🌧️" },
    { id: "storm", label: "Thunderstorm", emoji: "⛈️" }
  ];

  const TIME_MODES = [
    { id: "night", label: "Night", emoji: "🌙" },
    { id: "day", label: "Day", emoji: "☀️" }
  ];

  const PRESETS = [
    { id: "amazon_night", label: "Amazon Night", emoji: "🌴", patch: { biome: "rainforest", timeMode: "night", weather: "light_rain", biomeVol: 0.68, windVol: 0.12, rainVol: 0.3, creekVol: 0.2, cricketsVol: 0.62, frogsVol: 0.68, birdsVol: 0.32, realCalls: false } },
    { id: "morning_forest", label: "Morning Forest", emoji: "🌲", patch: { biome: "forest", timeMode: "day", weather: "clear", biomeVol: 0.55, windVol: 0.22, rainVol: 0, creekVol: 0.35, cricketsVol: 0.08, frogsVol: 0, birdsVol: 0.62, realCalls: false } },
    { id: "desert_dusk", label: "Desert Night", emoji: "🏜️", patch: { biome: "desert", timeMode: "night", weather: "clear", biomeVol: 0.62, windVol: 0.42, rainVol: 0, creekVol: 0, cricketsVol: 0.38, frogsVol: 0, birdsVol: 0.2, realCalls: false } },
    { id: "whale_ocean", label: "Deep Ocean + Whales", emoji: "🐋", patch: { biome: "ocean", timeMode: "night", weather: "clear", biomeVol: 0.72, windVol: 0.3, rainVol: 0, creekVol: 0, cricketsVol: 0, frogsVol: 0, birdsVol: 0.45, realCalls: false } },
    { id: "stormy_ocean", label: "Stormy Ocean", emoji: "⛈️", patch: { biome: "ocean", timeMode: "night", weather: "storm", biomeVol: 0.74, windVol: 0.58, rainVol: 0.65, creekVol: 0, cricketsVol: 0, frogsVol: 0, birdsVol: 0.15, realCalls: false } },
    { id: "peaceful_beach", label: "Sunny Beach + Gulls", emoji: "🏖️", patch: { biome: "beach", timeMode: "day", weather: "clear", biomeVol: 0.76, windVol: 0.22, rainVol: 0, creekVol: 0, cricketsVol: 0, frogsVol: 0, birdsVol: 0.55, realCalls: false } },
    { id: "florida_swamp", label: "Florida Night Swamp", emoji: "🐸", patch: { biome: "swamp", timeMode: "night", weather: "clear", biomeVol: 0.58, windVol: 0.1, rainVol: 0, creekVol: 0.15, cricketsVol: 0.68, frogsVol: 0.72, birdsVol: 0.28, realCalls: false } },
    { id: "alpine_peak", label: "Mountain Echoes", emoji: "🏔️", patch: { biome: "mountain", timeMode: "day", weather: "clear", biomeVol: 0.64, windVol: 0.45, rainVol: 0, creekVol: 0.25, cricketsVol: 0.1, frogsVol: 0, birdsVol: 0.55, realCalls: false } }
  ];

  // Signature real-world species keywords for each biome when "Mix In Real Calls" is enabled
  const BIOME_REAL_SPECIES = {
    rainforest: [
      { commonName: "Coqui", scientificName: "Eleutherodactylus coqui" },
      { commonName: "Red-eyed Tree Frog", scientificName: "Agalychnis callidryas" },
      { commonName: "Mantled Howler", scientificName: "Alouatta palliata" },
      { commonName: "Common Potoo", scientificName: "Nyctibius griseus" },
      { commonName: "Great Tinamou", scientificName: "Tinamus major" },
      { commonName: "Screaming Piha", scientificName: "Lipaugus vociferans" }
    ],
    forest: [
      { commonName: "Barred Owl", scientificName: "Strix varia" },
      { commonName: "Wood Thrush", scientificName: "Hylocichla mustelina" },
      { commonName: "Carolina Wren", scientificName: "Thryothorus ludovicianus" },
      { commonName: "Northern Cardinal", scientificName: "Cardinalis cardinalis" },
      { commonName: "Red-shouldered Hawk", scientificName: "Buteo lineatus" }
    ],
    desert: [
      { commonName: "Coyote", scientificName: "Canis latrans" },
      { commonName: "Cactus Wren", scientificName: "Campylorhynchus brunneicapillus" },
      { commonName: "Burrowing Owl", scientificName: "Athene cunicularia" },
      { commonName: "Common Poorwill", scientificName: "Phalaenoptilus nuttallii" },
      { commonName: "Curve-billed Thrasher", scientificName: "Toxostoma curvirostre" }
    ],
    ocean: [
      { commonName: "Humpback Whale", scientificName: "Megaptera novaeangliae" },
      { commonName: "Common Loon", scientificName: "Gavia immer" },
      { commonName: "Herring Gull", scientificName: "Larus argentatus" }
    ],
    beach: [
      { commonName: "Laughing Gull", scientificName: "Leucophaeus atricilla" },
      { commonName: "Osprey", scientificName: "Pandion haliaetus" },
      { commonName: "Killdeer", scientificName: "Charadrius vociferus" },
      { commonName: "Royal Tern", scientificName: "Thalasseus maximus" }
    ],
    swamp: [
      { commonName: "American Green Tree Frog", scientificName: "Dryophytes cinereus" },
      { commonName: "Spring Peeper", scientificName: "Pseudacris crucifer" },
      { commonName: "American Bullfrog", scientificName: "Lithobates catesbeianus" },
      { commonName: "American Alligator", scientificName: "Alligator mississippiensis" },
      { commonName: "Barred Owl", scientificName: "Strix varia" }
    ],
    mountain: [
      { commonName: "Common Loon", scientificName: "Gavia immer" },
      { commonName: "Elk", scientificName: "Cervus canadensis" },
      { commonName: "Hermit Thrush", scientificName: "Catharus guttatus" },
      { commonName: "Red-tailed Hawk", scientificName: "Buteo jamaicensis" },
      { commonName: "Steller's Jay", scientificName: "Cyanocitta stelleri" }
    ]
  };

  const DEFAULT_PREFS = {
    biome: "rainforest",
    timeMode: "night",
    weather: "light_rain",
    masterVol: 0.65,
    biomeVol: 0.62,
    rainVol: 0.3,
    windVol: 0.14,
    creekVol: 0.18,
    cricketsVol: 0.55,
    frogsVol: 0.6,
    birdsVol: 0.32,
    realCalls: false,
    realCallsVol: 0.5,
    sleepMinutes: 0
  };

  function loadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      return { ...DEFAULT_PREFS, ...(raw && typeof raw === "object" ? raw : {}) };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  let prefs = loadPrefs();
  let ctx = null;
  let masterGain = null;
  let noiseBufBrown = null;
  let noiseBufPink = null;
  let noiseBufWhite = null;
  let running = false;

  let layers = {};
  let timers = [];
  let sleepTimeout = null;
  let realCallProvider = null;
  let activeRealAudio = null;
  let stateListeners = [];

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
  }

  function emitState() {
    stateListeners.forEach((fn) => {
      try { fn({ running, prefs: { ...prefs } }); } catch {}
    });
  }

  function onStateChange(fn) {
    if (typeof fn === "function") stateListeners.push(fn);
  }

  function createNoiseBuffer(audioCtx, type) {
    const sampleRate = audioCtx.sampleRate;
    const len = sampleRate * 4;
    const buf = audioCtx.createBuffer(2, len, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      if (type === "white") {
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      } else if (type === "pink") {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.055;
          b6 = w * 0.115926;
        }
      } else {
        let last = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          data[i] = (last + 0.02 * w) / 1.02;
          last = data[i];
          data[i] *= 2.4;
        }
      }
    }
    return buf;
  }

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error("Web Audio API is not supported in this browser.");
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(ctx.destination);
      noiseBufBrown = createNoiseBuffer(ctx, "brown");
      noiseBufPink = createNoiseBuffer(ctx, "pink");
      noiseBufWhite = createNoiseBuffer(ctx, "white");
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  }

  function makeLoopedNoise(buf, filterType, freq, q = 0.7) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start();
    return { src, filter, gain };
  }

  function clearTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  function stopLayers() {
    clearTimers();
    Object.values(layers).forEach((l) => {
      try { if (l.src) l.src.stop(); } catch {}
      try { if (l.lfo) l.lfo.stop(); } catch {}
      try { if (l.gain) l.gain.disconnect(); } catch {}
    });
    layers = {};
    if (activeRealAudio) {
      try { activeRealAudio.pause(); } catch {}
      activeRealAudio = null;
    }
  }

  function loopEvery(minMs, maxMs, fn) {
    if (!running) return;
    const id = setTimeout(() => {
      if (!running) return;
      try { fn(); } catch {}
      loopEvery(minMs, maxMs, fn);
    }, minMs + Math.random() * (maxMs - minMs));
    timers.push(id);
  }

  function playTone(type, fStart, fEnd, dur, amp, delay = 0, filterType = "", filterFreq = 0, q = 2) {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, t);
    if (fEnd !== fStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + Math.min(0.04, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (filterType) {
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = filterFreq;
      f.Q.value = q;
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  // ---------- Weather: Thunder & Rainforest Leaf Drips ----------
  function triggerThunder() {
    if (!running || !ctx) return;
    const now = ctx.currentTime;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(160 + Math.random() * 140, now);
    f.frequency.exponentialRampToValueAtTime(42, now + 5.2);
    const s = ctx.createBufferSource();
    s.buffer = noiseBufBrown;
    s.connect(f);
    f.connect(g);
    g.connect(masterGain);
    const peak = 0.28 + 0.55 * (prefs.rainVol || 0.5);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.16 + Math.random() * 0.22);
    g.gain.exponentialRampToValueAtTime(peak * 0.42, now + 1.2);
    g.gain.linearRampToValueAtTime(peak * 0.65, now + 1.7);
    g.gain.exponentialRampToValueAtTime(0.001, now + 5.0 + Math.random() * 2.0);
    s.start(now);
    s.stop(now + 7.4);
  }

  // ---------- BIOME-AUTHENTIC INSECT CHORUS ----------
  function playBiomeInsect() {
    const v = prefs.cricketsVol || 0;
    if (v <= 0.01) return;
    const b = prefs.biome;
    if (b === "ocean" || b === "beach") return; // No crickets on open ocean or surf!

    if (b === "rainforest") {
      // Dense rapid Amazon katydid / cicada metallic pulses!
      const pulses = 6 + Math.floor(Math.random() * 6);
      const base = 4600 + Math.random() * 1600;
      for (let i = 0; i < pulses; i++) {
        playTone("sawtooth", base, base * 0.94, 0.045, 0.014 * v, i * 0.072, "bandpass", base, 4);
      }
    } else if (b === "swamp") {
      // Thick warm pulsing Florida swamp cricket trill
      const pulses = 5 + Math.floor(Math.random() * 5);
      const base = 3600 + Math.random() * 550;
      for (let i = 0; i < pulses; i++) {
        playTone("triangle", base, base * 1.03, 0.048, 0.016 * v, i * 0.056);
      }
    } else if (b === "desert") {
      // Dry sparse desert cicada/cricket clicks
      const base = 5200 + Math.random() * 1400;
      playTone("sine", base, base * 0.9, 0.032, 0.01 * v, 0);
      playTone("sine", base * 1.02, base * 0.92, 0.032, 0.009 * v, 0.14);
    } else if (b === "mountain") {
      // Very sparse crisp alpine chirp
      playTone("sine", 3400 + Math.random() * 400, 3200, 0.04, 0.009 * v, 0);
    } else {
      // Classic woodland evening cricket
      const pulses = 3 + Math.floor(Math.random() * 3);
      const base = 3900 + Math.random() * 500;
      for (let i = 0; i < pulses; i++) {
        playTone("triangle", base, base, 0.044, 0.013 * v, i * 0.062);
      }
    }
  }

  // ---------- BIOME-AUTHENTIC FROGS & AMPHIBIANS ----------
  function playBiomeFrog() {
    const v = prefs.frogsVol || 0;
    if (v <= 0.01) return;
    const b = prefs.biome;
    if (b === "desert" || b === "ocean" || b === "beach" || b === "mountain") return; // Realistic habitats only!

    if (b === "rainforest") {
      const pick = Math.random();
      if (pick < 0.48) {
        // Classic tropical treefrog / Coqui bright 2-note "ko-KEE!"
        const f1 = 1050 + Math.random() * 160;
        playTone("sine", f1, f1 * 1.08, 0.095, 0.042 * v, 0);
        playTone("sine", f1 * 1.75, f1 * 2.25, 0.13, 0.052 * v, 0.14);
      } else if (pick < 0.8) {
        // Túngara / Amazon pond frog liquid "pew-chuck!"
        playTone("sine", 820 + Math.random() * 180, 290, 0.16, 0.05 * v, 0);
        playTone("sawtooth", 240, 150, 0.08, 0.03 * v, 0.17, "lowpass", 650, 2.5);
      } else {
        // Distant rapid chorus of tiny Amazon glass frogs
        const base = 2400 + Math.random() * 500;
        for (let i = 0; i < 4; i++) {
          playTone("sine", base, base * 1.15, 0.045, 0.018 * v, i * 0.12);
        }
      }
    } else if (b === "swamp") {
      const pick = Math.random();
      if (pick < 0.55) {
        // Spring Peeper bright high marsh bells ("peep! peep!")
        const f = 2200 + Math.random() * 450;
        playTone("sine", f, f * 1.12, 0.095, 0.03 * v, 0);
        playTone("sine", f * 0.96, f * 1.08, 0.095, 0.025 * v, 0.48 + Math.random() * 0.2);
      } else if (pick < 0.85) {
        // Deep Florida Bullfrog / Pig Frog grunt
        const sf = 105 + Math.random() * 45;
        playTone("sawtooth", sf, sf * 0.78, 0.36, 0.065 * v, 0, "bandpass", sf * 2.4, 3.2);
        playTone("sawtooth", sf * 0.96, sf * 0.74, 0.34, 0.055 * v, 0.45, "bandpass", sf * 2.2, 3.2);
      } else {
        // Leopard frog chuckle
        for (let i = 0; i < 3; i++) {
          playTone("sawtooth", 260, 190, 0.09, 0.035 * v, i * 0.14, "bandpass", 580, 3);
        }
      }
    } else {
      // Forest pond gentle frog
      const sf = 210 + Math.random() * 140;
      playTone("sawtooth", sf, sf * 0.74, 0.24, 0.04 * v, 0, "bandpass", sf * 2.0, 3.2);
    }
  }

  // ---------- BIOME-AUTHENTIC BIRDS & SIGNATURE MAMMALS / WHALES ----------
  function playBiomeWildlife() {
    const v = prefs.birdsVol || 0;
    if (v <= 0.01) return;
    const b = prefs.biome;
    const isNight = prefs.timeMode === "night";

    if (b === "rainforest") {
      if (isNight) {
        const pick = Math.random();
        if (pick < 0.45) {
          // Haunting Amazon Potoo descending night whistle
          const base = 1150 + Math.random() * 200;
          playTone("sine", base, base * 0.86, 0.55, 0.028 * v, 0);
          playTone("sine", base * 0.82, base * 0.7, 0.45, 0.024 * v, 0.62);
          playTone("sine", base * 0.66, base * 0.54, 0.42, 0.02 * v, 1.15);
        } else if (pick < 0.72) {
          // Distant eerie Howler Monkey guttural low jungle roar!
          const now = ctx.currentTime;
          const s = ctx.createBufferSource();
          s.buffer = noiseBufBrown;
          const f = ctx.createBiquadFilter();
          f.type = "bandpass";
          f.frequency.setValueAtTime(140, now);
          f.frequency.linearRampToValueAtTime(220, now + 0.9);
          f.frequency.linearRampToValueAtTime(110, now + 2.6);
          f.Q.value = 3.5;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.095 * v, now + 0.55);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
          s.connect(f); f.connect(g); g.connect(masterGain);
          s.start(now); s.stop(now + 2.9);
        } else {
          // Tropical night owl hoot
          playTone("sine", 340, 315, 0.3, 0.032 * v, 0);
          playTone("sine", 320, 290, 0.36, 0.028 * v, 0.42);
        }
      } else {
        // Daytime Amazon bright toucan/macaw/tanager bursts
        const base = 1500 + Math.random() * 1400;
        playTone("triangle", base, base * 1.35, 0.14, 0.028 * v, 0, "bandpass", base * 1.2, 2);
        playTone("triangle", base * 1.18, base * 0.85, 0.16, 0.025 * v, 0.19, "bandpass", base, 2);
      }
    } else if (b === "ocean") {
      if (Math.random() < 0.6) {
        // Deep distant Humpback Whale haunting rising/falling moan under the waves!
        const f0 = 135 + Math.random() * 90;
        playTone("sine", f0, f0 * 1.65, 2.2, 0.042 * v, 0, "lowpass", 420);
        playTone("sine", f0 * 1.55, f0 * 0.88, 2.6, 0.034 * v, 2.1, "lowpass", 380);
      } else {
        // Distant pelagic seabird long soft cry
        playTone("sine", 2100 + Math.random() * 350, 1500, 0.45, 0.014 * v, 0);
      }
    } else if (b === "beach") {
      if (Math.random() < 0.62) {
        // Classic Laughing Gull nasal descending cries ("ha-ha-ha-haah")
        const start = 1480 + Math.random() * 240;
        for (let i = 0; i < 4; i++) {
          const drop = 1 - i * 0.08;
          playTone("sawtooth", start * drop, start * drop * 0.82, 0.18, 0.016 * v, i * 0.24, "bandpass", start * drop, 3.2);
        }
      } else {
        // Crisp shorebird / sandpiper / killdeer double peep
        const f = 2500 + Math.random() * 450;
        playTone("sine", f, f * 1.18, 0.09, 0.018 * v, 0);
        playTone("sine", f * 1.05, f * 1.24, 0.11, 0.016 * v, 0.17);
      }
    } else if (b === "desert") {
      if (isNight && Math.random() < 0.55) {
        // Lonely distant Coyote yip-howl!
        playTone("sine", 620, 980, 0.18, 0.02 * v, 0, "bandpass", 900, 3);
        playTone("sine", 780, 1180, 0.65, 0.024 * v, 0.22, "bandpass", 1050, 3.5);
        playTone("sine", 1180, 720, 0.85, 0.02 * v, 0.85, "bandpass", 820, 3.5);
      } else {
        // Burrowing / Elf owl quick soft desert hoot
        playTone("sine", 540, 480, 0.2, 0.022 * v, 0);
        playTone("sine", 510, 440, 0.24, 0.018 * v, 0.34);
      }
    } else if (b === "swamp") {
      if (isNight && Math.random() < 0.4) {
        // Distant Florida Alligator sub-bass chest rumble / bellow!
        playTone("sawtooth", 58, 42, 1.8, 0.08 * v, 0, "lowpass", 125, 1.5);
      } else {
        // Swamp Barred Owl ("who-cooks-for-you")
        const f = 430 + Math.random() * 50;
        playTone("sine", f, f * 0.94, 0.22, 0.026 * v, 0);
        playTone("sine", f * 1.02, f * 0.95, 0.22, 0.024 * v, 0.32);
        playTone("sine", f * 0.96, f * 0.8, 0.42, 0.028 * v, 0.68);
      }
    } else if (b === "mountain") {
      if (Math.random() < 0.4) {
        // Haunting distant Elk bugle across mountain valley!
        playTone("triangle", 480, 1680, 0.85, 0.022 * v, 0, "bandpass", 1200, 3);
        playTone("triangle", 1680, 820, 1.15, 0.02 * v, 0.82, "bandpass", 980, 3);
      } else {
        // Lonely alpine hawk / loon whistle
        const f = 1400 + Math.random() * 400;
        playTone("sine", f, f * 0.72, 0.65, 0.02 * v, 0);
      }
    } else {
      // Forest (day = melodious songbirds, night = owls!)
      if (isNight) {
        const f = 360 + Math.random() * 80;
        playTone("sine", f, f * 0.92, 0.26, 0.026 * v, 0);
        playTone("sine", f * 0.95, f * 0.88, 0.3, 0.022 * v, 0.42);
      } else {
        const notes = 2 + Math.floor(Math.random() * 3);
        const base = 1850 + Math.random() * 1400;
        for (let i = 0; i < notes; i++) {
          playTone("sine", base * (0.9 + Math.random() * 0.3), base * (1.2 + Math.random() * 0.3), 0.1, 0.02 * v, i * 0.13);
        }
      }
    }
  }

  function scheduleRealCallsLoop() {
    if (!running || !prefs.realCalls || typeof realCallProvider !== "function") return;
    loopEvery(9000, 21000, async () => {
      if (!running || !prefs.realCalls) return;
      try {
        const clip = await realCallProvider(prefs.biome, prefs.timeMode);
        if (clip?.url && running && prefs.realCalls) {
          const aud = new Audio(clip.url);
          aud.volume = Math.max(0.05, Math.min(1, (prefs.masterVol || 0.6) * (prefs.realCallsVol || 0.5) * 0.75));
          activeRealAudio = aud;
          aud.addEventListener("ended", () => { if (activeRealAudio === aud) activeRealAudio = null; });
          aud.play().catch(() => {});
        }
      } catch {}
    });
  }

  function buildBiomeNode() {
    const b = prefs.biome || "rainforest";
    if (b === "none") return;
    if (b === "ocean" || b === "beach") {
      const node = makeLoopedNoise(noiseBufBrown, "lowpass", b === "ocean" ? 360 : 540, 0.5);
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = b === "ocean" ? 0.11 : 0.17;
      lfoGain.gain.value = (b === "ocean" ? 0.3 : 0.19) * (prefs.biomeVol || 0.6);
      lfo.connect(lfoGain);
      lfoGain.connect(node.gain.gain);
      lfo.start();
      node.gain.gain.value = (b === "ocean" ? 0.36 : 0.23) * (prefs.biomeVol || 0.6);
      layers.biome = { ...node, lfo, lfoGain };
    } else if (b === "desert" || b === "mountain") {
      const node = makeLoopedNoise(noiseBufPink, "bandpass", b === "desert" ? 280 : 490, b === "desert" ? 1.9 : 1.1);
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = b === "desert" ? 0.08 : 0.14;
      lfoGain.gain.value = 0.16 * (prefs.biomeVol || 0.6);
      lfo.connect(lfoGain);
      lfoGain.connect(node.gain.gain);
      lfo.start();
      node.gain.gain.value = 0.38 * (prefs.biomeVol || 0.6);
      layers.biome = { ...node, lfo, lfoGain };
    } else if (b === "rainforest") {
      const node = makeLoopedNoise(noiseBufPink, "lowpass", 1320, 0.55);
      node.gain.gain.value = 0.28 * (prefs.biomeVol || 0.6);
      layers.biome = node;
      // Steady lush rainforest canopy leaf drips!
      loopEvery(260, 1100, () => {
        const base = 950 + Math.random() * 1450;
        playTone("sine", base, base * 1.48, 0.075, 0.02 * (prefs.biomeVol || 0.5), 0);
      });
    } else if (b === "swamp") {
      const node = makeLoopedNoise(noiseBufPink, "bandpass", 620, 0.7);
      node.gain.gain.value = 0.22 * (prefs.biomeVol || 0.6);
      layers.biome = node;
    } else {
      const node = makeLoopedNoise(noiseBufPink, "lowpass", 780, 0.6);
      node.gain.gain.value = 0.26 * (prefs.biomeVol || 0.6);
      layers.biome = node;
    }
  }

  function applyGainsSmooth() {
    if (!ctx || !running) return;
    const now = ctx.currentTime;
    masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, prefs.masterVol || 0.65)), now, 0.12);
    if (layers.rain) {
      const mult = prefs.weather === "clear" ? 0 : (prefs.weather === "light_rain" ? 0.26 : (prefs.weather === "heavy_rain" ? 0.54 : 0.64));
      layers.rain.gain.gain.setTargetAtTime(mult * (prefs.rainVol || 0), now, 0.15);
    }
    if (layers.wind) {
      layers.wind.gain.gain.setTargetAtTime(0.32 * (prefs.windVol || 0), now, 0.15);
    }
    if (layers.creek) {
      layers.creek.gain.gain.setTargetAtTime(0.24 * (prefs.creekVol || 0), now, 0.15);
    }
  }

  function startInternal() {
    ensureCtx();
    stopLayers();
    running = true;

    buildBiomeNode();
    layers.rain = makeLoopedNoise(noiseBufPink, "highpass", prefs.weather === "light_rain" ? 1300 : 720, 0.6);
    layers.wind = makeLoopedNoise(noiseBufBrown, "bandpass", 340, 1.4);
    layers.creek = makeLoopedNoise(noiseBufWhite, "bandpass", 1150, 0.9);
    applyGainsSmooth();

    if (prefs.weather === "storm") {
      setTimeout(() => triggerThunder(), 2000);
      loopEvery(9000, 24000, triggerThunder);
    }

    // Play an immediate welcoming hint of the biome's wildlife so switching sounds INSTANTLY distinct!
    setTimeout(() => { if (running) playBiomeFrog(); }, 450);
    setTimeout(() => { if (running) playBiomeWildlife(); }, 1100);

    const insectPace = prefs.biome === "rainforest" ? [280, 950] : (prefs.biome === "swamp" ? [400, 1100] : [750, 2100]);
    const frogPace = prefs.biome === "rainforest" ? [900, 2600] : (prefs.biome === "swamp" ? [1100, 3200] : [2200, 5600]);
    const birdPace = prefs.biome === "ocean" ? [3800, 8200] : (prefs.biome === "beach" ? [2200, 5400] : [2600, 6200]);

    loopEvery(insectPace[0], insectPace[1], playBiomeInsect);
    loopEvery(frogPace[0], frogPace[1], playBiomeFrog);
    loopEvery(birdPace[0], birdPace[1], playBiomeWildlife);

    if (prefs.realCalls) scheduleRealCallsLoop();
    updateSleepTimer();
    emitState();
  }

  function start() {
    try { startInternal(); } catch (err) { running = false; emitState(); throw err; }
  }

  function stop() {
    running = false;
    if (sleepTimeout) { clearTimeout(sleepTimeout); sleepTimeout = null; }
    if (ctx && masterGain) {
      try { masterGain.gain.setTargetAtTime(0, ctx.currentTime, 0.15); } catch {}
    }
    setTimeout(() => { if (!running) stopLayers(); }, 350);
    emitState();
  }

  function toggle() {
    if (running) stop();
    else start();
    return running;
  }

  function updateSleepTimer() {
    if (sleepTimeout) { clearTimeout(sleepTimeout); sleepTimeout = null; }
    const mins = Number(prefs.sleepMinutes || 0);
    if (running && mins > 0) {
      sleepTimeout = setTimeout(() => {
        if (ctx && masterGain) {
          try { masterGain.gain.setTargetAtTime(0, ctx.currentTime, 1.2); } catch {}
        }
        setTimeout(() => stop(), 3200);
      }, mins * 60 * 1000);
    }
  }

  function updatePrefs(patch, rebuild = false) {
    prefs = { ...prefs, ...(patch || {}) };
    savePrefs();
    if (running) {
      if (rebuild) startInternal();
      else {
        applyGainsSmooth();
        updateSleepTimer();
      }
    }
    emitState();
  }

  function applyPreset(presetId) {
    const p = PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    prefs = { ...prefs, ...p.patch };
    savePrefs();
    start();
  }

  function setRealCallProvider(fn) {
    realCallProvider = typeof fn === "function" ? fn : null;
  }

  return {
    BIOMES,
    WEATHER_MODES,
    TIME_MODES,
    PRESETS,
    BIOME_REAL_SPECIES,
    getState: () => ({ running, prefs: { ...prefs } }),
    onStateChange,
    start,
    stop,
    toggle,
    updatePrefs,
    applyPreset,
    triggerThunderNow: triggerThunder,
    setRealCallProvider
  };
})();
