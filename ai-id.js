/* ==========================================================================
   WildSpot — Smart AI Identification Engine (Gemini Vision + No-Key Clue Search)
   ========================================================================== */

window.WILDSPOT_AI = (() => {
  "use strict";

  const AI_KEY_STORAGE = "wildspot_ai_key_v1";
  const AI_MODEL_STORAGE = "wildspot_ai_model_v1";
  const AI_LIVE_MODELS_STORAGE = "wildspot_ai_live_models_v1";
  const DEFAULT_MODEL = "gemini-flash-latest";

  const DEFAULT_MODELS = [
    { id: "gemini-flash-latest", label: "Gemini Flash Latest (Auto-updated, Fast)" },
    { id: "gemini-pro-latest", label: "Gemini Pro Latest (Deep Morph / Breed ID)" },
    { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
    { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro Preview" }
  ];

  const LEGACY_MODEL_MAP = {
    "gemini-2.5-flash": "gemini-flash-latest",
    "gemini-2.5-pro": "gemini-pro-latest",
    "gemini-2.5-flash-preview": "gemini-flash-latest",
    "gemini-2.0-flash": "gemini-flash-latest",
    "gemini-1.5-flash": "gemini-flash-latest",
    "gemini-1.5-pro": "gemini-pro-latest"
  };

  const VALID_CONDITIONS = new Set([
    "alive", "call", "tracks", "trail", "scat", "pellet", "nest", "burrow", "web", "hive", "lodge",
    "eggs", "shed", "antlers", "feather", "chew", "gall", "remains", "fossil", "deceased", "other_sign"
  ]);
  const VALID_CONSERVATION = new Set(["CR", "EN", "VU", "NT", "LC", "INV", "DD"]);
  const VALID_ORIGINS = new Set(["wild", "domestic"]);
  const VALID_STATUSES = new Set(["native", "invasive", "domestic"]);

  const TRAIT_HINT_TAGS = [
    "Adult",
    "Juvenile / Young",
    "Larva / Nymph",
    "Male",
    "Female",
    "Breed / Domestic",
    "Subspecies",
    "Color Morph",
    "Breeding Plumage",
    "Melanistic / Dark",
    "Leucistic / Pale",
    "Tracks / Scat",
    "Feather / Shed",
    "Shell / Bone"
  ];

  function getApiKey() {
    try {
      return (localStorage.getItem(AI_KEY_STORAGE) || "").trim();
    } catch {
      return "";
    }
  }

  function saveApiKey(key) {
    try {
      const clean = String(key || "").trim();
      if (clean) localStorage.setItem(AI_KEY_STORAGE, clean);
      else localStorage.removeItem(AI_KEY_STORAGE);
    } catch {
      // ignore
    }
  }

  function getModel() {
    try {
      const saved = (localStorage.getItem(AI_MODEL_STORAGE) || "").trim();
      if (!saved) return DEFAULT_MODEL;
      if (LEGACY_MODEL_MAP[saved]) {
        const migrated = LEGACY_MODEL_MAP[saved];
        localStorage.setItem(AI_MODEL_STORAGE, migrated);
        return migrated;
      }
      return saved;
    } catch {
      return DEFAULT_MODEL;
    }
  }

  function saveModel(model) {
    try {
      localStorage.setItem(AI_MODEL_STORAGE, model || DEFAULT_MODEL);
    } catch {
      // ignore
    }
  }

  async function fetchAvailableModels(apiKey) {
    const key = String(apiKey || getApiKey()).trim();
    if (!key) throw new Error("Enter a Gemini API key first to load your live model list.");

    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    if (!res.ok) {
      let msg = `Could not fetch models (HTTP ${res.status})`;
      try {
        const err = await res.json();
        if (err?.error?.message) msg = err.error.message;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const json = await res.json();
    const list = Array.isArray(json.models) ? json.models : [];
    const excludedRe = /embedding|imagen|veo|lyria|tts|audio-only|whisper|aqa/i;

    const liveModels = list
      .filter((m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes("generateContent") &&
        /^models\/gemini/i.test(m.name || "") &&
        !excludedRe.test(m.name || "")
      )
      .map((m) => {
        const id = String(m.name).replace(/^models\//, "");
        return {
          id,
          label: m.displayName ? `${m.displayName} (${id})` : id
        };
      })
      .sort((a, b) => {
        // Keep latest aliases first, then newest versions first
        const aAlias = a.id.includes("latest") ? 0 : 1;
        const bAlias = b.id.includes("latest") ? 0 : 1;
        if (aAlias !== bAlias) return aAlias - bAlias;
        return b.id.localeCompare(a.id);
      });

    const resultModels = liveModels.length ? liveModels : DEFAULT_MODELS;
    try {
      localStorage.setItem(AI_LIVE_MODELS_STORAGE, JSON.stringify(resultModels));
    } catch {
      // ignore
    }
    return resultModels;
  }

  function getFallbackModelQueue(primaryModel) {
    const queue = [];
    const seen = new Set();
    const push = (id) => {
      const clean = String(id || "").trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      queue.push(clean);
    };

    // 1. User's selected model first
    push(primaryModel || getModel() || DEFAULT_MODEL);

    // 2. Built-in modern diverse fallbacks (Flash, Flash-Lite, Pro aliases)
    [
      "gemini-flash-latest",
      "gemini-flash-lite-latest",
      "gemini-3.8-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-pro-preview",
      "gemini-pro-latest"
    ].forEach(push);

    // 3. Cached live models enabled on the user's exact API key
    try {
      const cached = JSON.parse(localStorage.getItem(AI_LIVE_MODELS_STORAGE) || "[]");
      if (Array.isArray(cached)) {
        cached.forEach((m) => {
          if (m && m.id && !/live|audio|tts|image-generation/i.test(m.id)) {
            push(m.id);
          }
        });
      }
    } catch {
      // ignore
    }

    return queue.slice(0, 6);
  }

  function isRetryableModelError(status, msg) {
    if ([404, 429, 500, 502, 503, 504].includes(status)) return true;
    return /high demand|overloaded|unavailable|try again|capacity|rate.?limit|quota|not found|no longer available|deprecated/i.test(String(msg || ""));
  }

  function abortableDelay(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        const err = new Error("Aborted");
        err.name = "AbortError";
        reject(err);
        return;
      }
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        const err = new Error("Aborted");
        err.name = "AbortError";
        reject(err);
      };
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  async function callGeminiWithFallback({ key, primaryModel, bodyObj, signal, onProgress }) {
    const queue = getFallbackModelQueue(primaryModel);
    const errors = [];

    for (let i = 0; i < queue.length; i++) {
      const candidateModel = queue[i];
      if (i > 0 && typeof onProgress === "function") {
        onProgress(`Previous model is busy — automatically trying ${candidateModel} (${i + 1}/${queue.length})...`);
      }

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify(bodyObj)
      });

      if (res.ok) {
        const json = await res.json();
        return { json, usedModel: candidateModel, usedFallback: i > 0 };
      }

      let errMsg = `HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        if (errJson?.error?.message) errMsg = errJson.error.message;
      } catch {
        // keep HTTP status
      }

      // Bad API key or auth error: stop immediately
      if (res.status === 401 || res.status === 403 || /api key not valid|invalid api key/i.test(errMsg)) {
        throw new Error(errMsg);
      }

      errors.push(`${candidateModel}: ${errMsg}`);

      if (!isRetryableModelError(res.status, errMsg) || i === queue.length - 1) {
        break;
      }

      await abortableDelay(850, signal);
    }

    throw new Error(`All tried models are currently busy or unavailable. (${errors[0] || "Try again in a moment."}) Click "Refresh Live List" in Configure Key to load alternate models for your key.`);
  }

  function parseDataUrl(dataUrl) {
    const m = String(dataUrl || "").match(/^data:([^;]+);base64,(.+)$/);
    if (!m) return null;
    return { mimeType: m[1], base64: m[2] };
  }

  function stripCodeFences(text) {
    return String(text || "")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }

  function normalizeCandidate(raw) {
    const c = raw && typeof raw === "object" ? raw : {};
    const confNum = Number(c.confidence);
    const confidence = Number.isFinite(confNum)
      ? Math.max(0, Math.min(100, Math.round(confNum)))
      : 50;

    const categoryRaw = String(c.category || "species").toLowerCase();
    const category = ["species", "subspecies", "breed", "morph"].includes(categoryRaw)
      ? categoryRaw
      : "species";

    const origin = VALID_ORIGINS.has(String(c.origin || "").toLowerCase())
      ? String(c.origin).toLowerCase()
      : "wild";

    const status = VALID_STATUSES.has(String(c.status || "").toLowerCase())
      ? String(c.status).toLowerCase()
      : (origin === "domestic" ? "domestic" : "native");

    const cons = String(c.conservation || "DD").toUpperCase();
    const conservation = VALID_CONSERVATION.has(cons) ? cons : "DD";

    return {
      commonName: String(c.commonName || "Unknown").trim(),
      scientificName: String(c.scientificName || "").trim(),
      confidence,
      category,
      breedMorphDetail: String(c.breedMorphDetail || "").trim(),
      reasoning: String(c.reasoning || "").trim(),
      origin,
      status,
      conservation,
      kingdom: String(c.kingdom || "").trim(),
      phylum: String(c.phylum || "").trim(),
      taxClass: String(c.taxClass || "").trim(),
      order: String(c.order || "").trim(),
      group: String(c.group || "").trim(),
      family: String(c.family || "").trim(),
      genus: String(c.genus || "").trim(),
      source: "ai"
    };
  }

  const VALID_VARIANT_KEYS = new Set([
    "standard", "seasonal_plumage", "color_morph_common", "dark_light_morph",
    "piebald", "melanistic", "erythristic", "axanthic", "leucistic",
    "albino", "calico_chimaera", "gynandromorph"
  ]);

  function normalizeAiResponse(parsed) {
    const traitsRaw = parsed?.traits && typeof parsed.traits === "object" ? parsed.traits : {};
    const condRaw = String(traitsRaw.conditionOrSign || "alive").toLowerCase();
    const conditionOrSign = VALID_CONDITIONS.has(condRaw) ? condRaw : "alive";
    const varRaw = String(traitsRaw.variantMutation || "standard").toLowerCase();
    const variantMutation = VALID_VARIANT_KEYS.has(varRaw) ? varRaw : "standard";
    const keyFieldMarks = Array.isArray(traitsRaw.keyFieldMarks)
      ? traitsRaw.keyFieldMarks.map((m) => String(m).trim()).filter(Boolean).slice(0, 8)
      : [];

    const rawCandidates = Array.isArray(parsed?.candidates) ? parsed.candidates : [];
    const candidates = rawCandidates
      .map(normalizeCandidate)
      .filter((c) => c.commonName && c.commonName !== "Unknown")
      .sort((a, b) => b.confidence - a.confidence);

    const healthRaw = parsed?.health && typeof parsed.health === "object" ? parsed.health : {};
    const healthConf = Number(healthRaw.confidence);
    const observedSigns = Array.isArray(healthRaw.observedSigns)
      ? healthRaw.observedSigns.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
      : [];
    const possibleConditions = Array.isArray(healthRaw.possibleConditions)
      ? healthRaw.possibleConditions
          .filter((p) => p && typeof p === "object" && p.name)
          .map((p) => ({
            name: String(p.name).trim(),
            likelihood: String(p.likelihood || "Possible").trim(),
            signsToWatch: String(p.signsToWatch || "").trim(),
            notes: String(p.notes || "").trim()
          }))
          .slice(0, 6)
      : [];
    const whatItNeeds = Array.isArray(healthRaw.whatItNeeds)
      ? healthRaw.whatItNeeds.map((w) => String(w).trim()).filter(Boolean).slice(0, 8)
      : [];

    const legalityRaw = parsed?.legalityAndPermits && typeof parsed.legalityAndPermits === "object" ? parsed.legalityAndPermits : null;
    const pestRaw = parsed?.pestStatus && typeof parsed.pestStatus === "object" ? parsed.pestStatus : null;

    const rawSubjects = Array.isArray(parsed?.detectedSubjects) ? parsed.detectedSubjects : [];
    const detectedSubjects = rawSubjects
      .filter((s) => s && typeof s === "object" && (s.commonName || s.label))
      .slice(0, 10)
      .map((s) => {
        const confN = Number(s.confidence);
        const condR = String(s.conditionOrSign || "alive").toLowerCase();
        const origR = String(s.origin || "wild").toLowerCase();
        const statR = String(s.status || "").toLowerCase();
        const consR = String(s.conservation || "DD").toUpperCase();
        return {
          label: String(s.label || s.commonName || "Subject").trim(),
          positionHint: String(s.positionHint || "").trim(),
          commonName: String(s.commonName || s.label || "Unknown").trim(),
          scientificName: String(s.scientificName || "").trim(),
          confidence: Number.isFinite(confN) ? Math.max(0, Math.min(100, Math.round(confN))) : 50,
          kind: String(s.kind || (origR === "domestic" ? "domestic" : "living")).toLowerCase(),
          conditionOrSign: VALID_CONDITIONS.has(condR) ? condR : "alive",
          estimatedSize: String(s.estimatedSize || "").trim(),
          estimatedWeight: String(s.estimatedWeight || "").trim(),
          origin: VALID_ORIGINS.has(origR) ? origR : "wild",
          status: VALID_STATUSES.has(statR) ? statR : (origR === "domestic" ? "domestic" : "native"),
          conservation: VALID_CONSERVATION.has(consR) ? consR : "DD",
          kingdom: String(s.kingdom || "").trim(),
          phylum: String(s.phylum || "").trim(),
          taxClass: String(s.taxClass || "").trim(),
          order: String(s.order || "").trim(),
          group: String(s.group || "").trim(),
          family: String(s.family || "").trim(),
          genus: String(s.genus || "").trim()
        };
      });

    return {
      subjectSummary: String(parsed?.subjectSummary || "").trim(),
      detectedSubjects,
      traits: {
        breedOrSubspecies: String(traitsRaw.breedOrSubspecies || "").trim(),
        coatOrColorPattern: String(traitsRaw.coatOrColorPattern || "").trim(),
        morphOrPhase: String(traitsRaw.morphOrPhase || "").trim(),
        lifeStageOrAge: String(traitsRaw.lifeStageOrAge || "").trim(),
        estimatedAge: String(traitsRaw.estimatedAge || "").trim(),
        estimatedSize: String(traitsRaw.estimatedSize || "").trim(),
        estimatedWeight: String(traitsRaw.estimatedWeight || "").trim(),
        sizeBasis: String(traitsRaw.sizeBasis || "").trim(),
        sex: String(traitsRaw.sex || "").trim(),
        conditionOrSign,
        variantMutation,
        keyFieldMarks
      },
      health: {
        overallStatus: String(healthRaw.overallStatus || "Cannot Assess").trim(),
        urgencyLevel: String(healthRaw.urgencyLevel || "None — Leave Be").trim(),
        confidence: Number.isFinite(healthConf) ? Math.max(0, Math.min(100, Math.round(healthConf))) : 0,
        observedSigns,
        possibleConditions,
        whatItNeeds,
        safetyNote: String(healthRaw.safetyNote || "Photo-based assessment is informational only and cannot replace a veterinarian or licensed wildlife rehabilitator.").trim()
      },
      pestStatus: pestRaw ? {
        label: String(pestRaw.label || "Not a Pest").trim(),
        summary: String(pestRaw.summary || "").trim()
      } : null,
      legalityAndPermits: legalityRaw ? {
        status: String(legalityRaw.status || "Check Local Laws").trim(),
        permitsSummary: String(legalityRaw.permitsSummary || "").trim()
      } : null,
      confusingLookAlikes: String(parsed?.confusingLookAlikes || "").trim(),
      candidates
    };
  }

  function buildPrompt({ location, datetime, notes, hint, traitTags, multiSubject = false }) {
    const contextLines = [];
    if (location) contextLines.push(`Location: ${location}`);
    if (datetime) contextLines.push(`Date/Time: ${datetime}`);
    if (notes) contextLines.push(`Existing field notes: ${notes}`);
    if (hint) contextLines.push(`User visual clue / hint: ${hint}`);
    if (Array.isArray(traitTags) && traitTags.length) {
      contextLines.push(`User-flagged traits to pay extra attention to: ${traitTags.join(", ")}`);
    }

    return [
      "You are an expert field biologist, taxonomist, ornithologist, entomologist, herpetologist, botanist, and domestic animal breed specialist.",
      "Carefully inspect the uploaded image to identify ALL plausible organisms, breeds, subspecies, morphs, life stages (ages), sexes, or wildlife signs (tracks, scat, shed skin, eggs, antlers, remains/shell/bone, feathers/fur, deceased).",
      "Pay close attention to:",
      "- Specific breeds & exact colors/patterns (CRITICAL for domestic, farm, or pet animals — NEVER give vague labels like 'Domestic Dog', 'Cat', 'Chicken', or 'Parrot'! Always include BOTH exact breed/variety AND exact color/coat/plumage term in commonName, breedOrSubspecies, and coatOrColorPattern):",
      "  • Dogs: ear set (prick/rose/drop/button), muzzle/stop, tail carriage, coat length/texture (smooth/double/wire/curly/feathered), build, plus exact AKC/UKC color & marking (e.g., 'Blue Merle', 'Red Merle', 'Black & Tan', 'Tri-Color', 'Brindle', 'Sable', 'Fawn', 'Chocolate', 'Liver & White', 'Isabella/Dilute', 'Piebald', 'Tuxedo', 'Ticked/Roan', 'White chest blaze'). If mixed breed, name the top 2–3 most likely parent breeds + exact color/markings.",
      "  • Cats: exact breed/type (Domestic Shorthair/Longhair, Maine Coon, Ragdoll, Siamese, Bengal, British Shorthair, Abyssinian, Russian Blue, Scottish Fold, etc.) + exact CFA/TICA pattern & color (e.g., 'Brown Mackerel Tabby', 'Silver Classic Tabby', 'Orange Spotted Tabby', 'Dilute Calico', 'Blue-Cream Tortoiseshell / Tortie', 'Seal Point', 'Lynx Point', 'Flame Point', 'Bi-Color Tuxedo', 'Smoke', 'Van').",
      "  • Horses/Equines: exact breed (Quarter Horse, Thoroughbred, Arabian, Paint, Appaloosa, Morgan, Friesian, Mustang, etc.) + color & markings (Dark Bay, Dapple Gray, Chestnut/Sorrel, Palomino, Buckskin, Dun, Tobiano/Overo Pinto, Blanket Appaloosa, Roan, Star/Stripe/Blaze/Sock/Stocking).",
      "  • Cattle/Goats/Sheep/Pigs: exact breed (Angus, Hereford, Highland, Brahman, Holstein, Jersey, Boer, Nubian, Nigerian Dwarf, Kunekune, etc.) + exact coat color/spotting & horned vs polled.",
      "  • Chickens/Ducks/Geese/Pigeons/Pet Birds: exact breed/species + exact plumage variety/mutation (e.g., 'Barred Plymouth Rock', 'Buff Orpington', 'Blue-Laced Red Wyandotte', 'Splash Bearded Silkie', 'Green-Cheeked Conure — Pineapple', 'Cockatiel — Lutino Pearl', 'Budgerigar — Opaline Skyblue', 'Rouen Duck', 'Pekin Duck').",
      "  • Rabbits/Cavies/Captive Reptiles/Fish: exact breed & color morph (e.g., 'Holland Lop — Broken Tort', 'Leopard Gecko — Tangerine Tremper Albino', 'Ball Python — Piebald/Banana/Pastel', 'Corn Snake — Amel/Snow', 'Betta — Halfmoon Koi Galaxy').",
      "  • Check nose leather, eye color, paw pads, ear rims, feather lacing, tail tip, undercoat, and lighting cast so you distinguish true dilute colors (blue/lilac/dilute calico) from shadows/black or chocolate from black!",
      "- Subspecies & regional races matching the sighting location.",
      "- Color morphs, phases, and plumage variations (melanistic, leucistic, albino, piebald, dark/light/rufous morph, erythrism, breeding vs non-breeding, winter vs summer).",
      "- Age / life stage (adult, subadult/immature, juvenile, chick/hatchling, caterpillar/larva/nymph, seedling/flowering/fruiting), PLUS an approximate age estimate range when visually feasible (e.g. '~3–6 months (juvenile)', '~2+ years (adult)').",
      "- Estimated size & weight: ALWAYS estimate approximate length/height/wingspan (give US + metric, e.g. '~2.5–3.5 ft / 0.8–1.1 m') and weight (e.g. '~1.2–2.0 lb / 0.5–0.9 kg' or '~0.5 oz / 14 g' for tiny creatures). Look for real scale clues in the photo first (hand, shoe, coin, pine needle, leaf, fence post, blade of grass, road line, water ripples). If no scale object is visible, give the typical size/weight range for that species + detected age/sex and state clearly in sizeBasis that it's a species/stage typical range.",
      "- Sex / sexual dimorphism (male vs female coloration, crests, horns, body shape, eye color, dimorphic markings; say Indeterminate if not reliably distinguishable).",
      "- Subtle diagnostic field marks (beak/bill shape, leg color, wing bars, leaf margins, venation, shell pattern, dorsal striping, eye ring, scale count impressions).",
      "- Health, possible sickness/injury/parasites, and practical needs: inspect posture, plumage/fur/scale/shell/leaf integrity, eye clarity, discharge, wounds, swelling, emaciation, fungal/bacterial spots, mites/ticks, wilting, or nutritional stress. Suggest plausible sicknesses/injuries cautiously (never claim certainty) and clear safe next steps / what it needs (leave undisturbed if healthy wild animal, keep pets back, contact licensed wildlife rehabber/vet if injured/sick, or care notes for domestic species/plants).",
      ...(multiSubject ? [
        "- MULTI-SUBJECT FULL-SCENE SCAN (ENABLED): Scan the ENTIRE photo (foreground, background, branches, leaves, flowers, bark, water, ground, sky) for ALL distinct living organisms, domestic breeds, plants, trees, fungi, and wildlife signs! Put every distinct identifiable thing (up to 10!) inside \"detectedSubjects\" with the main subject first — e.g. if a bird is perched in an oak tree with a butterfly and moss, list ALL of them! If there are multiple animals/breeds/species (e.g. a group of ducks or two dogs), list each one separately with its positionHint (e.g. 'left foreground', 'center', 'right background', 'branch behind bird')."
      ] : []),
      "",
      contextLines.length ? `Sighting Context:\n${contextLines.join("\n")}\n` : "",
      "Return ONLY valid JSON matching this exact schema (include 5 to 8 ranked candidates from most likely to plausible look-alikes):",
      `{
  "subjectSummary": "1-2 concise sentences describing what is visible in the photo.",
  "traits": {
    "breedOrSubspecies": "Specific breed, variety, subspecies, or regional race (e.g., 'Australian Shepherd', 'Domestic Shorthair', 'Barred Plymouth Rock', 'Quarter Horse', or 'Wild-type / Not applicable')",
    "coatOrColorPattern": "Exact coat, fur, scale, or plumage color & pattern (e.g., 'Blue Merle with tan points & white blaze', 'Dilute Calico', 'Dark Bay with star & hind socks', 'Buff Laced', 'Standard wild coloration')",
    "morphOrPhase": "Color morph, seasonal phase, breeding plumage, or 'Standard'",
    "lifeStageOrAge": "Adult | Subadult / Immature | Juvenile | Larva / Nymph | Unknown",
    "estimatedAge": "Approximate age range (e.g., '~6–12 months', 'Mature adult (2+ yrs)', 'Early seedling (~2–4 weeks)', or 'Unable to estimate')",
    "estimatedSize": "Approx. length/height/wingspan in US + metric (e.g., '~3–4 ft / 0.9–1.2 m total length', '~1.8–2.2 in / 4.5–5.5 cm', or 'Unable to estimate')",
    "estimatedWeight": "Approx. weight in US + metric (e.g., '~1.5–2.5 lb / 0.7–1.1 kg', '~0.3–0.5 oz / 8–14 g', or 'Unable to estimate')",
    "sizeBasis": "How size/weight was judged (e.g., 'Scaled against oak leaves & hand in photo' or 'Typical range for adult female — no scale object visible')",
    "sex": "Male | Female | Indeterminate",
    "conditionOrSign": "alive | tracks | trail | scat | pellet | nest | burrow | web | hive | lodge | eggs | shed | antlers | feather | chew | gall | remains | fossil | deceased | other_sign",
    "variantMutation": "standard | seasonal_plumage | color_morph_common | dark_light_morph | piebald | melanistic | erythristic | axanthic | leucistic | albino | calico_chimaera | gynandromorph",
    "keyFieldMarks": ["diagnostic mark 1", "diagnostic mark 2", "diagnostic mark 3"]
  },
  "health": {
    "overallStatus": "Healthy | Mild Concern | Needs Attention | Injured / Sick | Deceased | Cannot Assess",
    "urgencyLevel": "None — Leave Be | Monitor | Consult Vet / Rehab | Urgent Care Recommended",
    "confidence": 68,
    "observedSigns": ["visible health clue 1", "visible health clue 2"],
    "possibleConditions": [
      {
        "name": "Possible sickness, parasite, injury, or deficiency (empty array if appears completely healthy)",
        "likelihood": "Low | Possible | Moderate | High",
        "signsToWatch": "What confirms or rules this out",
        "notes": "Brief calm explanation"
      }
    ],
    "whatItNeeds": ["Safe practical action or habitat/care need 1", "Action 2"],
    "safetyNote": "Short reminder that photo checks cannot replace a vet or licensed wildlife rehabilitator."
  },
  "pestStatus": {
    "label": "Not a Pest | Beneficial Predator | Occasional Nuisance | Common Pest | Invasive / Ecological Pest | Agricultural Pest",
    "summary": "Brief note on whether it is commonly considered a pest or beneficial."
  },
  "legalityAndPermits": {
    "status": "Protected — Illegal to Keep | Permit Required | Legal (Check Local Laws) | Restricted / Invasive | Domestic — Generally Legal",
    "permitsSummary": "Brief note on key laws/permits (e.g., MBTA, ESA, state FWC permit, fishing license, or none)."
  },
  "confusingLookAlikes": "Brief tip explaining what subtle detail separates the top 2-3 candidates.",
  ${multiSubject ? `"detectedSubjects": [
    {
      "label": "Main bird perched center | Tree it is sitting on | Bug on lower leaf",
      "positionHint": "center | left foreground | right background | on branch | on ground",
      "commonName": "Specific Common Name (breed + color if domestic)",
      "scientificName": "Genus species",
      "confidence": 85,
      "kind": "living | plant | fungi | sign | domestic",
      "conditionOrSign": "alive | tracks | nest | web | eggs | shed | remains | other_sign",
      "estimatedSize": "~12–14 in / 30–36 cm",
      "estimatedWeight": "~1–1.5 lb / 0.45–0.7 kg",
      "origin": "wild | domestic",
      "status": "native | invasive | domestic",
      "conservation": "CR | EN | VU | NT | LC | INV | DD",
      "kingdom": "Animalia",
      "phylum": "Chordata",
      "taxClass": "Aves",
      "order": "Passeriformes",
      "group": "Birds",
      "family": "Cardinalidae",
      "genus": "Cardinalis"
    }
  ],` : `"detectedSubjects": [],`}
  "candidates": [
    {
      "commonName": "Common Name (for domestic/pet animals ALWAYS include specific breed + color/pattern, e.g. 'Australian Shepherd — Blue Merle')",
      "scientificName": "Genus species subspecies",
      "confidence": 82,
      "category": "species | subspecies | breed | morph",
      "breedMorphDetail": "Concise breed, morph, age, or sex nuance for this candidate",
      "reasoning": "Why this photo fits this candidate.",
      "origin": "wild | domestic",
      "status": "native | invasive | domestic",
      "conservation": "CR | EN | VU | NT | LC | INV | DD",
      "kingdom": "Animalia",
      "phylum": "Chordata",
      "taxClass": "Aves",
      "order": "Accipitriformes",
      "group": "Birds",
      "family": "Accipitridae",
      "genus": "Buteo"
    }
  ]
}`
    ].join("\n");
  }

  async function identifyPhotoWithGemini({
    dataUrl,
    dataUrls = [],
    location = "",
    datetime = "",
    notes = "",
    hint = "",
    traitTags = [],
    multiSubject = false,
    excludedSpecies = [],
    refinementFeedback = [],
    apiKey = "",
    model = DEFAULT_MODEL,
    signal,
    onProgress
  }) {
    const key = String(apiKey || getApiKey()).trim();
    if (!key) {
      throw new Error("Please enter your Gemini API key first to analyze photo pixels.");
    }
    const rawList = Array.isArray(dataUrls) && dataUrls.length ? dataUrls : (dataUrl ? [dataUrl] : []);
    const imgPartsList = rawList.map(parseDataUrl).filter(Boolean).slice(0, 6);
    if (!imgPartsList.length) {
      throw new Error("Please upload or attach a sighting photo first.");
    }

    let prompt = buildPrompt({ location, datetime, notes, hint, traitTags, multiSubject });
    if (imgPartsList.length > 1) {
      prompt += `\n\n--- MULTI-ANGLE ANALYSIS (${imgPartsList.length} PHOTOS OF THE SAME SUBJECT) ---\n`;
      prompt += `The user attached ${imgPartsList.length} different photos/angles of the EXACT SAME individual organism, breed, or sign. Compare EVERY image together (head, face, ears, beak, back, belly/underside, wings, tail, legs, coat/scale patterns, color in different lighting, and scale cues across all angles) to make ONE unified, much more accurate identification and size/weight/color estimate!`;
    }
    if ((excludedSpecies && excludedSpecies.length) || (refinementFeedback && refinementFeedback.length)) {
      prompt += `\n\n--- INTERACTIVE REFINEMENT ROUND ---\n`;
      prompt += `The user reviewed your previous suggestions and said NONE of them matched cleanly.\n`;
      if (excludedSpecies.length) {
        prompt += `ALREADY RULED OUT (DO NOT suggest these again unless explaining a rare subspecies/morph difference): ${excludedSpecies.join(", ")}\n`;
      }
      if (refinementFeedback.length) {
        prompt += `USER'S EXACT REASONS / OBSERVATIONS:\n${refinementFeedback.map((f, i) => `${i + 1}. "${f}"`).join("\n")}\n`;
      }
      prompt += `Re-examine the image very carefully prioritizing the user's observations above. Return 5 to 8 FRESH, better-matching candidate species/breeds/morphs/life stages, and briefly explain in "subjectSummary" how you adjusted based on their feedback!`;
    }
    const { json, usedModel, usedFallback } = await callGeminiWithFallback({
      key,
      primaryModel: model || DEFAULT_MODEL,
      signal,
      onProgress,
      bodyObj: {
        contents: [{
          parts: [
            { text: prompt },
            ...imgPartsList.map((p) => ({ inline_data: { mime_type: p.mimeType, data: p.base64 } }))
          ]
        }],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: "application/json"
        }
      }
    });

    const rawText = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    if (!rawText) {
      throw new Error("Gemini returned an empty response. Try again with a clearer photo or hint.");
    }

    let parsed;
    try {
      parsed = JSON.parse(stripCodeFences(rawText));
    } catch {
      throw new Error("Could not parse structured AI identification response. Please try again.");
    }

    const normalized = normalizeAiResponse(parsed);
    normalized.usedModel = usedModel;
    normalized.usedFallback = usedFallback;
    return normalized;
  }

  async function generateEncyclopediaDossier({
    commonName = "",
    scientificName = "",
    taxonomy = {},
    location = "",
    apiKey = "",
    model = DEFAULT_MODEL,
    signal,
    onProgress
  }) {
    const key = String(apiKey || getApiKey()).trim();
    if (!key) {
      throw new Error("Add a Gemini API key in Smart AI ID settings to generate the complete dossier.");
    }

    const taxSummary = [
      taxonomy.kingdom, taxonomy.phylum, taxonomy.taxClass,
      taxonomy.order, taxonomy.group, taxonomy.family, taxonomy.genus
    ].filter(Boolean).join(" > ");

    const prompt = [
      "You are an encyclopedic biologist, evolutionary theorist, ecologist, and field naturalist.",
      `Compile a comprehensive, accurate, deeply informative species encyclopedia entry for: ${commonName}${scientificName ? ` (${scientificName})` : ""}.`,
      taxSummary ? `Known taxonomy: ${taxSummary}` : "",
      location ? `User observed near: ${location}` : "",
      "Cover all well-established scientific facts AND clearly label scientific theories, hypotheses, evolutionary debates, and open mysteries.",
      "Also thoroughly cover: (1) whether this species is commonly considered a pest or beneficial, (2) legality of keeping/collecting it and what federal/state/local permits are required (tailor to the user's location if given, e.g. Florida/FWC rules), (3) captive care requirements (enclosure, temperature/lighting/humidity, diet, enrichment, common mistakes — if illegal or unethical to keep as a pet, clearly state that and frame the care notes strictly as licensed rehab/sanctuary/educational reference), (4) SPECIES-SPECIFIC SAFETY, FIRST AID & HEALING (danger level, exact injury/venom/toxin/disease mechanism unique to THIS species — never give generic advice! e.g., fire ant alkaloid pustules & never popping blisters vs honeybee barbed stinger scraping vs wasp multiple stings vs stingray hot-water soak vs brown recluse cool compress vs snakebite ER antivenom — plus exact steps to stay safe, emergency care, what NOT to do, safe home remedies to relieve pain, AND practical steps to help it heal faster without infection), (5) HUMAN USES & HISTORY (what this species has historically been or can be used for: food/edibility with strict toxicity/look-alike warnings, medicine, science/biomimicry, materials/crafts, pollination/pest control, cultural/historical value), and (6) FASCINATING SPECIES HISTORY & MANY THEORIES (like the American Bison's epic rise, Ice Age migration, Indigenous stewardship, near-extinction crash, and recovery!) — include a chronological history timeline AND a rich mix of scientific/historical theories: widely accepted theories, active debates, less-accepted hypotheses, AND famous outdated ideas or myths that are NO LONGER believed to be true. ALWAYS label certainty honestly so nothing unproven is ever presented as proven fact!",
      "Do NOT invent fake citations or pretend unproven hypotheses are established fact.",
      "Return ONLY valid JSON matching this exact schema:",
      `{
  "title": "${commonName || scientificName}",
  "scientificName": "${scientificName}",
  "tagline": "One crisp sentence capturing what makes this organism extraordinary.",
  "quickFacts": [
    { "label": "Lifespan", "value": "..." },
    { "label": "Size / Weight", "value": "..." },
    { "label": "Activity", "value": "Diurnal / Nocturnal / Crepuscular" },
    { "label": "Social", "value": "Solitary / Pairs / Colonial / etc." },
    { "label": "Diet Type", "value": "..." },
    { "label": "Global Range", "value": "..." }
  ],
  "pestStatus": {
    "category": "not_pest | beneficial | occasional | common_pest | invasive_pest | agricultural",
    "label": "Beneficial Predator | Not a Pest | Occasional Nuisance | Common Pest | Invasive / Ecological Pest | Agricultural Pest",
    "reason": "Why it is or is not commonly considered a pest (include ecological value).",
    "safeControl": "Humane, legal deterrence/exclusion tips if it can be a nuisance (mention legal protection if illegal to harm)."
  },
  "legalityAndPermits": {
    "status": "Protected — Illegal to Keep | Permit Required | Legal (Check Local Laws) | Restricted / Invasive — Prohibited | Domestic — Generally Legal",
    "canKeepAsPet": false,
    "summary": "Clear plain-English summary of whether a private citizen can legally keep, catch, or collect this species (or its feathers/shells/nests/eggs).",
    "federalLaws": "e.g., Migratory Bird Treaty Act (MBTA), Endangered Species Act (ESA), Lacey Act, or None",
    "stateAndLocalNotes": "State/local rules (especially tailored to user's sighting region, e.g., Florida / FWC).",
    "permitsNeeded": ["Permit or license 1", "Permit or license 2"],
    "disclaimer": "Wildlife laws vary by state, county, and country — always verify current regulations with your state wildlife agency (e.g., FWC) or USFWS before keeping or moving any wild animal."
  },
  "captiveCare": {
    "recommended": false,
    "difficulty": "Beginner | Intermediate | Advanced | Expert / Rehab Only | Illegal / Not Recommended",
    "enclosure": "Appropriate enclosure size, layout, hides, perches, water, substrate (or licensed facility standard if protected).",
    "temperatureAndLighting": "Day/night temp ranges, basking spot, UVB/light cycle, humidity.",
    "dietAndFeeding": "Specific foods, feeding schedule, calcium/vitamin supplements, fresh water needs.",
    "enrichmentAndSocial": "Solitary vs social housing, mental stimulation, handling sensitivity.",
    "commonMistakes": ["Critical mistake to avoid 1", "Mistake 2", "Mistake 3"],
    "ethicalNote": "Clear note if keeping it as a pet is illegal, harmful, or requires a licensed rehabber/sanctuary."
  },
  "sections": [
    { "heading": "Overview & Evolutionary Story", "content": "Detailed multi-sentence narrative.", "bullets": ["Key fact 1", "Key fact 2"] },
    { "heading": "Identification, Breeds, Subspecies & Morphs", "content": "...", "bullets": ["..."] },
    { "heading": "Habitat, Range & Micro-Ecology", "content": "...", "bullets": ["..."] },
    { "heading": "Diet, Hunting / Foraging & Ecological Role", "content": "...", "bullets": ["..."] },
    { "heading": "Behavior, Communication & Intelligence", "content": "...", "bullets": ["..."] },
    { "heading": "Life Cycle, Aging & Reproduction", "content": "...", "bullets": ["..."] },
    { "heading": "Health, Parasites, Diseases & Needs", "content": "...", "bullets": ["..."] },
    { "heading": "Conservation Status, Threats & Protection", "content": "...", "bullets": ["..."] }
  ],
  "speciesHistory": {
    "summary": "Compelling 2-3 sentence overview of this species' deep evolutionary & human history (ancient origins, dramatic turning points, population booms/crashes, Indigenous/cultural ties, and modern recovery or threats).",
    "milestones": [
      {
        "era": "Timeframe (e.g., ~130,000 yrs ago | 1800s | 1972)",
        "event": "Interesting historical event or scientific model. IMPORTANT: Always label evolution, deep-time origins, prehistoric dates, fossil-lineage interpretations, and mass-extinction models as 'Widely Accepted Theory' or 'Active Debate' — reserve 'Proven Fact' ONLY for directly documented modern historical events (e.g. 1972 DDT ban, 1880s bison crash).",
        "certainty": "Proven Fact | Widely Accepted Theory | Active Debate"
      }
    ]
  },
  "theoriesAndMysteries": [
    {
      "title": "Include 4 to 7 interesting theories/hypotheses/myths — MIX widely accepted theories, active debates, less-accepted hypotheses, AND outdated ideas no longer believed to be true!",
      "status": "Widely Accepted Theory | Active Debate | Less Accepted Hypothesis | No Longer Believed (Debunked)",
      "summary": "Clear, engaging explanation of the theory, what evidence supports or weakens it, and (if debunked) why scientists/historians no longer believe it."
    }
  ],
  "surprisingFacts": ["Surprising verified fact 1", "Fact 2", "Fact 3", "Fact 4"],
  "lookAlikes": [
    { "name": "Similar Species", "howToDistinguish": "Key separating trait" }
  ],
  "fieldSigns": {
    "tracks": "Specific description of footprints/tracks, toe count, claw marks, stride pattern, and size (or N/A if no tracks).",
    "droppings": "Specific description of scat/droppings/pellets (shape, size, color, contents, where left).",
    "homes": "Specific description of homes/shelters (nest, burrow, den, web, hive, mound, lodge, cavity, entrance shape, materials & habitat).",
    "otherSigns": "Specific extra field signs (shed skin, molts, egg cases, feathers/fur, chew/rub/scratch marks, trails, galls, vocalizations, scent)."
  },
  "safetyAndFirstAid": {
    "dangerLevel": "harmless | caution | venomous_toxic | dangerous",
    "dangerLabel": "Harmless | Use Caution | Venomous / Toxic | Dangerous — Keep Distance",
    "risks": "Specific bite, sting, venom chemistry, toxin, spine, rash, or disease mechanism unique to THIS species.",
    "howToStaySafe": ["Practical safety rule 1", "Rule 2", "Rule 3"],
    "firstAidEmergency": "Exact species-specific evidence-based first aid & when to call 911 / Poison Control (1-800-222-1222).",
    "whatNotToDo": ["Dangerous myth or mistake to avoid specific to THIS species (e.g., never pop fire ant blisters, never squeeze a honeybee venom sac, never pee on jellyfish stings)"],
    "soothingHomeRemedies": ["Safe soothing remedy tailored to THIS species to ease pain/burning/itching quickly"],
    "healingFaster": ["Practical recovery step tailored to THIS species to calm inflammation, protect skin, prevent infection, and help it heal faster"]
  },
  "humanUses": {
    "summary": "Overview of how humans have historically used or currently benefit from this species.",
    "categories": [
      { "label": "Food / Edibility", "detail": "Historical or modern culinary uses + STRICT toxicity/look-alike warning if applicable." },
      { "label": "Medicine / Science", "detail": "Pharmacology, venom research, biomimicry, or historical remedies." },
      { "label": "Materials / Crafts", "detail": "Fiber, wood, dye, silk, shell, wax, or tool uses (if any)." },
      { "label": "Ecosystem / Agriculture", "detail": "Pollination, pest control, soil aeration, water filtration, or indicator species value." }
    ]
  },
  "healthBenefits": {
    "hasBenefits": true,
    "summary": "Honest evidence-based summary of ANY researched health benefits, nutritional value, or medical/biotech discoveries linked to this species (or state clearly if none are established and it is inedible/toxic!).",
    "compounds": ["Active compound / nutrient 1", "Compound 2"],
    "benefits": [
      {
        "icon": "🧠",
        "title": "Specific Benefit (list up to 10 real researched benefits for famous medicinal fungi/plants like Lion's Mane, Reishi, Turkey Tail, Elderberry, etc.)",
        "evidence": "human | lab | traditional | biotech",
        "detail": "Honest plain-English explanation. NEVER claim a cure — specify whether findings come from small human trials, animal/cell lab studies, traditional use, or medical drug/biotech discoveries."
      }
    ],
    "safety": "Critical safety warnings, allergies, drug interactions, toxicity, and look-alike dangers."
  },
  "ageAndSexGuide": {
    "canTellExternally": true,
    "sexDiffSummary": "Clear explanation of whether and how you can tell male vs. female in the field for THIS exact species (e.g., color, size, crest, eye color, shell shape, wing spots, vocalizations, or DNA/venting only if monomorphic).",
    "maleTraits": ["Specific male field mark 1", "Specific male field mark 2"],
    "femaleTraits": ["Specific female field mark 1", "Specific female field mark 2"],
    "ageStages": [
      { "stage": "Young / Chick / Larva", "looksLike": "What this exact species looks like when newly hatched/born or larval." },
      { "stage": "Juvenile / Subadult", "looksLike": "Color, pattern, size, or eye changes while growing up." },
      { "stage": "Adult", "looksLike": "Full mature appearance (including breeding vs non-breeding if applicable)." }
    ]
  },
  "soundRepertoire": [
    {
      "name": "Specific call/sound name (list EVERY known vocal & non-vocal sound — song, contact call, flight call, alarm/scold call, mating chorus, juvenile/begging call, warning hiss/rattle, drumming/wing sounds; if silent, state 'Silent / Non-vocal')",
      "type": "song | call | alarm | mating | mechanical | juvenile | other",
      "whatItSoundsLike": "Plain-English description of pitch, rhythm, phonetics, trill/buzz speed, and duration so a tracker knows exactly what to listen for.",
      "whenHeard": "Time of day, season, weather, and behavioral trigger when this sound is made."
    }
  ]
}`
    ].filter(Boolean).join("\n");

    const { json, usedModel } = await callGeminiWithFallback({
      key,
      primaryModel: model || DEFAULT_MODEL,
      signal,
      onProgress,
      bodyObj: {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: "application/json"
        }
      }
    });

    const rawText = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    if (!rawText) throw new Error("Empty encyclopedia response received.");

    let parsed;
    try {
      parsed = JSON.parse(stripCodeFences(rawText));
    } catch {
      throw new Error("Could not parse encyclopedia dossier JSON.");
    }

    return {
      title: String(parsed?.title || commonName || scientificName).trim(),
      scientificName: String(parsed?.scientificName || scientificName).trim(),
      tagline: String(parsed?.tagline || "").trim(),
      quickFacts: Array.isArray(parsed?.quickFacts) ? parsed.quickFacts : [],
      pestStatus: parsed?.pestStatus && typeof parsed.pestStatus === "object" ? parsed.pestStatus : null,
      legalityAndPermits: parsed?.legalityAndPermits && typeof parsed.legalityAndPermits === "object" ? parsed.legalityAndPermits : null,
      captiveCare: parsed?.captiveCare && typeof parsed.captiveCare === "object" ? parsed.captiveCare : null,
      sections: Array.isArray(parsed?.sections) ? parsed.sections : [],
      speciesHistory: parsed?.speciesHistory && typeof parsed.speciesHistory === "object" ? parsed.speciesHistory : null,
      theoriesAndMysteries: Array.isArray(parsed?.theoriesAndMysteries) ? parsed.theoriesAndMysteries : [],
      surprisingFacts: Array.isArray(parsed?.surprisingFacts) ? parsed.surprisingFacts : [],
      lookAlikes: Array.isArray(parsed?.lookAlikes) ? parsed.lookAlikes : [],
      fieldSigns: parsed?.fieldSigns && typeof parsed.fieldSigns === "object" ? parsed.fieldSigns : null,
      safetyAndFirstAid: parsed?.safetyAndFirstAid && typeof parsed.safetyAndFirstAid === "object" ? parsed.safetyAndFirstAid : null,
      humanUses: parsed?.humanUses && typeof parsed.humanUses === "object" ? parsed.humanUses : null,
      healthBenefits: parsed?.healthBenefits && typeof parsed.healthBenefits === "object" ? parsed.healthBenefits : null,
      ageAndSexGuide: parsed?.ageAndSexGuide && typeof parsed.ageAndSexGuide === "object" ? parsed.ageAndSexGuide : null,
      soundRepertoire: Array.isArray(parsed?.soundRepertoire) ? parsed.soundRepertoire.filter((s) => s && s.name).slice(0, 12) : [],
      generatedAt: new Date().toISOString(),
      model: usedModel || model || DEFAULT_MODEL
    };
  }

  function formatTraitsForNotes(result, candidate) {
    const lines = [];
    if (result?.traits) {
      const t = result.traits;
      const parts = [];
      if (t.breedOrSubspecies && !/not applicable/i.test(t.breedOrSubspecies)) parts.push(`Breed/Subspecies: ${t.breedOrSubspecies}`);
      if (t.coatOrColorPattern && !/standard wild/i.test(t.coatOrColorPattern)) parts.push(`Color/Pattern: ${t.coatOrColorPattern}`);
      if (t.morphOrPhase && t.morphOrPhase.toLowerCase() !== "standard") parts.push(`Morph/Phase: ${t.morphOrPhase}`);
      if (t.lifeStageOrAge && t.lifeStageOrAge.toLowerCase() !== "unknown") parts.push(`Stage: ${t.lifeStageOrAge}`);
      if (t.estimatedAge && !/unable to estimate/i.test(t.estimatedAge)) parts.push(`Approx Age: ${t.estimatedAge}`);
      if (t.estimatedSize && !/unable to estimate/i.test(t.estimatedSize)) parts.push(`Est. Size: ${t.estimatedSize}`);
      if (t.estimatedWeight && !/unable to estimate/i.test(t.estimatedWeight)) parts.push(`Est. Weight: ${t.estimatedWeight}`);
      if (t.sex && t.sex.toLowerCase() !== "indeterminate") parts.push(`Sex: ${t.sex}`);
      if (parts.length) lines.push(`[AI Traits] ${parts.join(" | ")}`);
      if (t.sizeBasis) lines.push(`[Size Basis] ${t.sizeBasis}`);
      if (t.keyFieldMarks?.length) lines.push(`[Field Marks] ${t.keyFieldMarks.join(", ")}`);
    }
    if (result?.health) {
      const h = result.health;
      if (h.overallStatus && h.overallStatus !== "Cannot Assess") {
        lines.push(`[Health Check] ${h.overallStatus} (${h.urgencyLevel || "Monitor"})`);
      }
      if (h.possibleConditions?.length) {
        const condNames = h.possibleConditions.map((c) => `${c.name} (${c.likelihood})`).join(", ");
        lines.push(`[Possible Issues] ${condNames}`);
      }
      if (h.whatItNeeds?.length) {
        lines.push(`[Needs / Next Steps] ${h.whatItNeeds.join("; ")}`);
      }
    }
    if (candidate?.breedMorphDetail) {
      lines.push(`[Candidate Detail] ${candidate.breedMorphDetail}`);
    }
    return lines.join("\n");
  }

  async function identifySoundWithGemini({
    apiKey,
    model,
    audioBase64,
    audioMimeType,
    location = "",
    datetime = "",
    notes = "",
    hint = "",
    focusTags = [],
    excludedSpecies = [],
    refinementFeedback = [],
    signal,
    onProgress
  }) {
    const key = String(apiKey || getApiKey()).trim();
    if (!key) throw new Error("Please add your Gemini API key in Configure Key first.");
    if (!audioBase64) throw new Error("Record or upload an audio clip first.");

    // Normalize audio MIME type for Gemini compatibility
    let mime = String(audioMimeType || "audio/webm").split(";")[0].trim().toLowerCase();
    if (mime === "audio/x-m4a" || mime === "audio/m4a") mime = "audio/mp4";
    if (mime === "audio/x-wav") mime = "audio/wav";
    if (mime === "audio/mp3") mime = "audio/mpeg";
    if (!mime.startsWith("audio/")) mime = "audio/webm";

    const contextLines = [];
    if (location) contextLines.push(`Location: ${location}`);
    if (datetime) contextLines.push(`Date/Time: ${datetime}`);
    if (hint) contextLines.push(`Listener hint: ${hint}`);
    if (focusTags.length) contextLines.push(`Focus traits: ${focusTags.join(", ")}`);
    if (notes) contextLines.push(`Field notes: ${notes}`);

    const prompt = `You are an expert wildlife bioacoustician, ornithologist, herpetologist, entomologist, and mammalogist.
Listen carefully to the attached audio recording and identify the most likely wildlife species making the sound(s) (bird songs/calls, owl hoots, frog/toad choruses, cricket/katydid/cicada stridulation, mammal vocalizations, buzzing insects, etc.).
Always treat this as an animal SOUND sign ("conditionOrSign": "call").

${contextLines.length ? `Context:\n${contextLines.join("\n")}\n` : ""}
Pay close attention to pitch, cadence, phrasing, harmonics, buzzing/trilling rate, repetition, time of day, season, and geographic region!
Return STRICT JSON ONLY (no markdown fences) matching this exact schema:
{
  "summary": "Brief 1-2 sentence acoustic assessment describing the sound heard and top match.",
  "traits": {
    "breedOrSubspecies": "Likely subspecies/regional dialect or Not applicable",
    "morphOrPhase": "Call type (e.g. Territorial Song, Alarm Call, Flight Call, Breeding Chorus, Begging Call)",
    "lifeStageOrAge": "Adult / Juvenile / Unknown",
    "estimatedAge": "Best estimate from voice if possible, otherwise Unable to estimate",
    "sex": "Male / Female / Indeterminate",
    "conditionOrSign": "call",
    "variantMutation": "standard",
    "keyFieldMarks": ["3 to 6 acoustic cues such as pitch, rhythm, trill speed, syllable pattern"]
  },
  "health": {
    "overallStatus": "Cannot Assess",
    "urgencyLevel": "None",
    "possibleConditions": [],
    "whatItNeeds": ["Brief note on background noise/confidence or listening tip"]
  },
  "candidates": [
    {
      "commonName": "Exact species common name",
      "scientificName": "Genus species",
      "confidence": 85,
      "category": "species",
      "breedMorphDetail": "e.g. Classic 'tea-kettle' song or harsh alarm rattle",
      "reasoning": "Why the pitch, cadence, location, and season match this species.",
      "origin": "wild",
      "status": "native",
      "conservation": "LC",
      "kingdom": "Animalia",
      "phylum": "Chordata",
      "taxClass": "Aves",
      "order": "Passeriformes",
      "group": "Birds",
      "family": "Troglodytidae",
      "genus": "Thryothorus"
    }
  ]
}
Include up to 5 ranked candidate species ordered highest to lowest confidence.${((excludedSpecies && excludedSpecies.length) || (refinementFeedback && refinementFeedback.length)) ? `\n\n--- INTERACTIVE REFINEMENT ROUND ---\nThe user listened and said your previous sound matches did NOT quite match.\n${excludedSpecies.length ? `ALREADY RULED OUT (DO NOT suggest these again): ${excludedSpecies.join(", ")}\n` : ""}${refinementFeedback.length ? `USER'S SOUND FEEDBACK:\n${refinementFeedback.map((f, i) => `${i + 1}. "${f}"`).join("\n")}\n` : ""}Re-listen closely prioritizing the user's pitch, rhythm, tone, or habitat clues above and return up to 5 FRESH ranked candidate species! Explain how you adjusted in "summary".` : ""}`;

    const { json, usedModel, usedFallback } = await callGeminiWithFallback({
      key,
      primaryModel: model || DEFAULT_MODEL,
      signal,
      onProgress,
      bodyObj: {
        contents: [
          {
            parts: [
              { text: prompt },
              { inlineData: { mimeType: mime, data: audioBase64 } }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: "application/json"
        }
      }
    });

    const rawText = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    if (!rawText) throw new Error("Empty sound ID response received from Gemini.");

    let parsed;
    try {
      parsed = JSON.parse(stripCodeFences(rawText));
    } catch {
      throw new Error("Could not parse AI sound ID response JSON. Try again with a clearer clip.");
    }

    const candidates = Array.isArray(parsed?.candidates)
      ? parsed.candidates.map(normalizeCandidate).filter((c) => c.commonName && c.commonName !== "Unknown").slice(0, 6)
      : [];

    if (!candidates.length) {
      throw new Error("No clear wildlife sound matches found — try recording a closer 5–15 second clip with less wind or background noise.");
    }

    const traitsRaw = parsed?.traits && typeof parsed.traits === "object" ? parsed.traits : {};
    return {
      summary: String(parsed?.summary || "").trim(),
      traits: {
        breedOrSubspecies: String(traitsRaw.breedOrSubspecies || "Not applicable").trim(),
        morphOrPhase: String(traitsRaw.morphOrPhase || "Call / Vocalization").trim(),
        lifeStageOrAge: String(traitsRaw.lifeStageOrAge || "Unknown").trim(),
        estimatedAge: String(traitsRaw.estimatedAge || "Unable to estimate").trim(),
        sex: String(traitsRaw.sex || "Indeterminate").trim(),
        conditionOrSign: "call",
        variantMutation: "standard",
        keyFieldMarks: Array.isArray(traitsRaw.keyFieldMarks) ? traitsRaw.keyFieldMarks.map((x) => String(x || "").trim()).filter(Boolean) : []
      },
      health: parsed?.health && typeof parsed.health === "object" ? parsed.health : null,
      candidates,
      usedModel: usedModel || model || DEFAULT_MODEL,
      usedFallback: Boolean(usedFallback),
      isSoundId: true
    };
  }

  return {
    AI_KEY_STORAGE,
    AI_MODEL_STORAGE,
    DEFAULT_MODEL,
    DEFAULT_MODELS,
    TRAIT_HINT_TAGS,
    getApiKey,
    saveApiKey,
    getModel,
    saveModel,
    fetchAvailableModels,
    identifyPhotoWithGemini,
    identifySoundWithGemini,
    generateEncyclopediaDossier,
    formatTraitsForNotes
  };
})();
