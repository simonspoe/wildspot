/* ==========================================================================
   WildSpot — Procedural Ambient Soundscape Mixer (Web Audio API, Offline-Ready)
   100% opt-in (OFF by default). Synthesizes realistic biomes, rain, thunder,
   wind, creek, crickets, frogs, distant birds + optional REAL calls from
   species the user has actually discovered in WildSpot!
   ========================================================================== */

window.WILDSPOT_SOUNDSCAPE = (() => {
  "use strict";

  const PREFS_KEY = "wildspot_soundscape_prefs_v1";

  const BIOMES = [
    { id: "none", label: "None (Custom)", emoji: "🎚️", desc: "Weather & critter layers only" },
    { id: "forest", label: "Forest", emoji: "🌲", desc: "Soft canopy breeze & woodland air" },
    { id: "rainforest", label: "Rainforest", emoji: "🌴", desc: "Lush humid canopy, drips & insects" },
    { id: "desert", label: "Desert", emoji: "🏜️", desc: "Warm dry sweeping canyon wind" },
    { id: "ocean", label: "Ocean", emoji: "🌊", desc: "Deep rolling swells & surf crest" },
    { id: "beach", label: "Beach", emoji: "🏖️", desc: "Gentle lapping waves & shore breeze" },
    { id: "swamp", label: "Wetland / Swamp", emoji: "🐸", desc: "Humid night marsh & soft ripples" },
    { id: "mountain", label: "Mountain", emoji: "🏔️", desc: "Crisp high-altitude rushing wind" }
  ];

  const WEATHER_MODES = [
    { id: "clear", label: "Clear / No Rain", emoji: "☀️" },
    { id: "light_rain", label: "Light Rain", emoji: "🌦️" },
    { id: "heavy_rain", label: "Heavy Rain", emoji: "🌧️" },
    { id: "storm", label: "Thunderstorm", emoji: "⛈️" }
  ];

  const PRESETS = [
    { id: "morning_forest", label: "Morning Forest", emoji: "🌲", patch: { biome: "forest", weather: "clear", biomeVol: 0.55, windVol: 0.25, rainVol: 0, creekVol: 0.35, cricketsVol: 0.05, frogsVol: 0, birdsVol: 0.5, realCalls: true } },
    { id: "rainy_rainforest", label: "Rainy Rainforest", emoji: "🌴", patch: { biome: "rainforest", weather: "heavy_rain", biomeVol: 0.6, windVol: 0.15, rainVol: 0.65, creekVol: 0.25, cricketsVol: 0.4, frogsVol: 0.35, birdsVol: 0.25, realCalls: true } },
    { id: "desert_dusk", label: "Desert Dusk", emoji: "🏜️", patch: { biome: "desert", weather: "clear", biomeVol: 0.65, windVol: 0.45, rainVol: 0, creekVol: 0, cricketsVol: 0.35, frogsVol: 0, birdsVol: 0.1, realCalls: false } },
    { id: "stormy_ocean", label: "Stormy Ocean", emoji: "⛈️", patch: { biome: "ocean", weather: "storm", biomeVol: 0.72, windVol: 0.55, rainVol: 0.65, creekVol: 0, cricketsVol: 0, frogsVol: 0, birdsVol: 0, realCalls: false } },
    { id: "peaceful_beach", label: "Peaceful Beach", emoji: "🏖️", patch: { biome: "beach", weather: "clear", biomeVol: 0.75, windVol: 0.2, rainVol: 0, creekVol: 0, cricketsVol: 0, frogsVol: 0, birdsVol: 0.28, realCalls: false } },
    { id: "florida_swamp", label: "Florida Night Swamp", emoji: "🐸", patch: { biome: "swamp", weather: "light_rain", biomeVol: 0.55, windVol: 0.1, rainVol: 0.28, creekVol: 0.18, cricketsVol: 0.6, frogsVol: 0.55, birdsVol: 0, realCalls: true } }
  ];

  const DEFAULT_PREFS = {
    biome: "forest",
    weather: "clear",
    masterVol: 0.65,
    biomeVol: 0.55,
    rainVol: 0.45,
    windVol: 0.25,
    creekVol: 0.2,
    cricketsVol: 0.15,
    frogsVol: 0.1,
    birdsVol: 0.3,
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

  // Dynamic Web Audio nodes
  let layers = {};
  let timers = [];
  let sleepTimeout = null;
  let realCallProvider = null; // async () => [{ url, title }]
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
        // Brown noise (deep waves, thunder, wind)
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

  function triggerThunder() {
    if (!running || prefs.weather !== "storm" || !ctx) return;
    const now = ctx.currentTime;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(160 + Math.random() * 140, now);
    f.frequency.exponentialRampToValueAtTime(45, now + 4.8);
    const s = ctx.createBufferSource();
    s.buffer = noiseBufBrown;
    s.connect(f);
    f.connect(g);
    g.connect(masterGain);
    const peak = 0.25 + 0.55 * (prefs.rainVol || 0.5);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.18 + Math.random() * 0.25);
    g.gain.exponentialRampToValueAtTime(peak * 0.45, now + 1.2);
    g.gain.linearRampToValueAtTime(peak * 0.65, now + 1.6);
    g.gain.exponentialRampToValueAtTime(0.001, now + 4.6 + Math.random() * 2.2);
    s.start(now);
    s.stop(now + 7.2);
  }

  function scheduleThunderLoop() {
    if (!running || prefs.weather !== "storm") return;
    const delay = (9 + Math.random() * 16) * 1000;
    const id = setTimeout(() => {
      triggerThunder();
      scheduleThunderLoop();
    }, delay);
    timers.push(id);
  }

  function triggerRainDrip() {
    if (!running || prefs.biome !== "rainforest" || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const base = 900 + Math.random() * 1400;
    osc.type = "sine";
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.055);
    const vol = 0.018 * (prefs.biomeVol || 0.5);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  function scheduleDripLoop() {
    if (!running || prefs.biome !== "rainforest") return;
    const id = setTimeout(() => {
      triggerRainDrip();
      scheduleDripLoop();
    }, 350 + Math.random() * 1400);
    timers.push(id);
  }

  function triggerCricketChirp() {
    if (!running || !ctx || (prefs.cricketsVol || 0) <= 0.01) return;
    const now = ctx.currentTime;
    const pulses = 3 + Math.floor(Math.random() * 3);
    const freq = 3900 + Math.random() * 650;
    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.058;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      const amp = 0.014 * prefs.cricketsVol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.052);
    }
  }

  function scheduleCricketsLoop() {
    if (!running) return;
    const id = setTimeout(() => {
      triggerCricketChirp();
      scheduleCricketsLoop();
    }, 550 + Math.random() * 1300);
    timers.push(id);
  }

  function triggerFrogCroak() {
    if (!running || !ctx || (prefs.frogsVol || 0) <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    osc.type = "sawtooth";
    const startF = 180 + Math.random() * 240;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.linearRampToValueAtTime(startF * 0.72, now + 0.24);
    f.type = "bandpass";
    f.frequency.value = startF * 2.1;
    f.Q.value = 3.2;
    const amp = 0.045 * prefs.frogsVol;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(f);
    f.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  function scheduleFrogsLoop() {
    if (!running) return;
    const id = setTimeout(() => {
      triggerFrogCroak();
      scheduleFrogsLoop();
    }, 1800 + Math.random() * 4800);
    timers.push(id);
  }

  function triggerBirdChirp() {
    if (!running || !ctx || (prefs.birdsVol || 0) <= 0.01) return;
    const now = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = 1800 + Math.random() * 1600;
    for (let i = 0; i < notes; i++) {
      const t = now + i * (0.11 + Math.random() * 0.06);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.35), t);
      osc.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.3), t + 0.09);
      const amp = 0.02 * prefs.birdsVol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  function scheduleBirdsLoop() {
    if (!running) return;
    const id = setTimeout(() => {
      triggerBirdChirp();
      scheduleBirdsLoop();
    }, 2400 + Math.random() * 5500);
    timers.push(id);
  }

  function scheduleRealCallsLoop() {
    if (!running || !prefs.realCalls || typeof realCallProvider !== "function") return;
    const id = setTimeout(async () => {
      if (!running || !prefs.realCalls) return;
      try {
        const clip = await realCallProvider();
        if (clip?.url && running && prefs.realCalls) {
          const aud = new Audio(clip.url);
          aud.volume = Math.max(0.05, Math.min(1, (prefs.masterVol || 0.6) * (prefs.realCallsVol || 0.5) * 0.75));
          activeRealAudio = aud;
          aud.addEventListener("ended", () => { if (activeRealAudio === aud) activeRealAudio = null; });
          aud.play().catch(() => {});
        }
      } catch {}
      scheduleRealCallsLoop();
    }, 9500 + Math.random() * 14000);
    timers.push(id);
  }

  function buildBiomeNode() {
    const b = prefs.biome || "forest";
    if (b === "none") return;
    if (b === "ocean" || b === "beach") {
      const node = makeLoopedNoise(noiseBufBrown, "lowpass", b === "ocean" ? 360 : 520, 0.5);
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = b === "ocean" ? 0.11 : 0.17;
      lfoGain.gain.value = (b === "ocean" ? 0.28 : 0.18) * (prefs.biomeVol || 0.6);
      lfo.connect(lfoGain);
      lfoGain.connect(node.gain.gain);
      lfo.start();
      node.gain.gain.value = (b === "ocean" ? 0.34 : 0.22) * (prefs.biomeVol || 0.6);
      layers.biome = { ...node, lfo, lfoGain };
    } else if (b === "desert" || b === "mountain") {
      const node = makeLoopedNoise(noiseBufPink, "bandpass", b === "desert" ? 290 : 480, b === "desert" ? 1.8 : 1.1);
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
      const node = makeLoopedNoise(noiseBufPink, "lowpass", 1250, 0.6);
      node.gain.gain.value = 0.28 * (prefs.biomeVol || 0.6);
      layers.biome = node;
      scheduleDripLoop();
    } else if (b === "swamp") {
      const node = makeLoopedNoise(noiseBufPink, "bandpass", 620, 0.7);
      node.gain.gain.value = 0.22 * (prefs.biomeVol || 0.6);
      layers.biome = node;
    } else {
      // Forest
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
      const mult = prefs.weather === "clear" ? 0 : (prefs.weather === "light_rain" ? 0.26 : (prefs.weather === "heavy_rain" ? 0.52 : 0.62));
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
    // Rain layer (used for light_rain / heavy_rain / storm)
    layers.rain = makeLoopedNoise(noiseBufPink, "highpass", prefs.weather === "light_rain" ? 1300 : 720, 0.6);
    // Wind layer
    layers.wind = makeLoopedNoise(noiseBufBrown, "bandpass", 340, 1.4);
    // Stream / Creek layer
    layers.creek = makeLoopedNoise(noiseBufWhite, "bandpass", 1150, 0.9);

    applyGainsSmooth();
    if (prefs.weather === "storm") {
      setTimeout(() => triggerThunder(), 2200);
      scheduleThunderLoop();
    }
    scheduleCricketsLoop();
    scheduleFrogsLoop();
    scheduleBirdsLoop();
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
      try {
        masterGain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      } catch {}
    }
    setTimeout(() => {
      if (!running) stopLayers();
    }, 350);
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
    PRESETS,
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
