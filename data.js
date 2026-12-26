/* ==========================================================================
   WildSpot — Pre-Loaded Data, Local Florida Panhandle DB & Taxonomic Constants
   ========================================================================== */

window.WILDSPOT_DATA = (() => {
  "use strict";

  const STORAGE_KEYS = {
    sightings: "wildspot_local_backup_v1",
    alertPrefs: "wildspot_alert_prefs_v1",
    alertFeed: "wildspot_nearby_feed_v1",
    geocodeCache: "wildspot_geocode_cache_v1",
    mapKey: "wildspot_map_key_v1"
  };

  const DEFAULT_LOCATION = "Lynn Haven, FL, USA";

  const CONSERVATION_META = {
    CR: { code: "CR", label: "Critically Endangered", color: "#f43f5e", badgeClass: "badge-cr" },
    EN: { code: "EN", label: "Endangered", color: "#ef4444", badgeClass: "badge-en" },
    VU: { code: "VU", label: "Vulnerable", color: "#f97316", badgeClass: "badge-vu" },
    NT: { code: "NT", label: "Near Threatened", color: "#f59e0b", badgeClass: "badge-nt" },
    LC: { code: "LC", label: "Least Concern", color: "#10b981", badgeClass: "badge-lc" },
    INV: { code: "INV", label: "Invasive", color: "#a855f7", badgeClass: "badge-inv" },
    DD: { code: "DD", label: "Data Deficient", color: "#94a3b8", badgeClass: "badge-dd" }
  };

  const CONDITION_OPTIONS = [
    { value: "alive", label: "Alive", fullLabel: "Alive (Direct Sighting)", badgeClass: "badge-alive" },
    { value: "call", label: "Call / Sound", fullLabel: "Call / Song / Sound Recording", badgeClass: "badge-sign" },
    { value: "tracks", label: "Tracks", fullLabel: "Tracks / Footprints", badgeClass: "badge-sign" },
    { value: "trail", label: "Trail / Slide", fullLabel: "Trail / Slide / Slime Trail", badgeClass: "badge-sign" },
    { value: "scat", label: "Droppings", fullLabel: "Scat / Droppings", badgeClass: "badge-sign" },
    { value: "pellet", label: "Pellet", fullLabel: "Pellet / Regurgitation", badgeClass: "badge-sign" },
    { value: "nest", label: "Nest", fullLabel: "Nest (Bird / Mammal / Reptile)", badgeClass: "badge-sign" },
    { value: "burrow", label: "Burrow / Den", fullLabel: "Burrow / Den / Tunnel", badgeClass: "badge-sign" },
    { value: "web", label: "Web / Cocoon", fullLabel: "Web / Silk Case / Cocoon", badgeClass: "badge-sign" },
    { value: "hive", label: "Hive / Mound", fullLabel: "Hive / Wasp Nest / Ant Mound", badgeClass: "badge-sign" },
    { value: "lodge", label: "Lodge / Dam", fullLabel: "Lodge / Dam / Drey", badgeClass: "badge-sign" },
    { value: "eggs", label: "Eggs", fullLabel: "Eggs / Egg Case / Clutch", badgeClass: "badge-sign" },
    { value: "shed", label: "Shed / Molt", fullLabel: "Shed Skin / Molt / Exoskeleton", badgeClass: "badge-sign" },
    { value: "antlers", label: "Antlers / Quills", fullLabel: "Antlers / Horns / Quills", badgeClass: "badge-sign" },
    { value: "feather", label: "Feathers / Fur", fullLabel: "Feathers / Fur / Hair", badgeClass: "badge-sign" },
    { value: "chew", label: "Chew / Rub", fullLabel: "Bite / Chew / Scratch / Rub Marks", badgeClass: "badge-sign" },
    { value: "gall", label: "Gall / Leafmine", fullLabel: "Plant Gall / Leafmine", badgeClass: "badge-sign" },
    { value: "remains", label: "Remains", fullLabel: "Remains (Shell / Bone / Skull)", badgeClass: "badge-remains" },
    { value: "fossil", label: "Fossil", fullLabel: "Fossil / Petrified", badgeClass: "badge-remains" },
    { value: "deceased", label: "Deceased", fullLabel: "Deceased", badgeClass: "badge-deceased" },
    { value: "other_sign", label: "Other Sign", fullLabel: "Other Sign", badgeClass: "badge-sign" }
  ];

  const TAXON_RANKS = [
    { key: "kingdom", label: "Kingdom" },
    { key: "phylum", label: "Phylum" },
    { key: "taxClass", label: "Class" },
    { key: "order", label: "Order" },
    { key: "group", label: "Group" },
    { key: "family", label: "Family" },
    { key: "genus", label: "Genus" }
  ];

  // Offline-safe crisp SVG species badge generator (zero broken image links)
  function makeSpeciesIcon(emoji, c1, c2, tag) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="22" fill="url(#g)"/>
      <rect x="4" y="4" width="112" height="112" rx="18" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="2"/>
      <text x="60" y="66" text-anchor="middle" dominant-baseline="middle" font-size="48">${emoji}</text>
      <text x="60" y="102" text-anchor="middle" font-family="monospace" font-size="11" font-weight="700" fill="rgba(255,255,255,0.8)" letter-spacing="1">${tag}</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function getGroupIcon(groupName, taxClass) {
    const g = `${groupName || ""} ${taxClass || ""}`.toLowerCase();
    if (g.includes("bird") || g.includes("aves")) return makeSpeciesIcon("🦅", "#5a1420", "#1e1b2e", "AVES");
    if (g.includes("insect") || g.includes("bug")) return makeSpeciesIcon("🪲", "#1b3b2c", "#141c24", "INSECTA");
    if (g.includes("reptil") || g.includes("snake") || g.includes("turtle") || g.includes("lizard")) return makeSpeciesIcon("🦎", "#1f3a2e", "#18241d", "REPTILIA");
    if (g.includes("amphib") || g.includes("frog")) return makeSpeciesIcon("🐸", "#164e3d", "#0f2027", "AMPHIBIA");
    if (g.includes("mammal")) return makeSpeciesIcon("🦌", "#4b2c20", "#1c1917", "MAMMALIA");
    if (g.includes("fish") || g.includes("actinopterygii")) return makeSpeciesIcon("🐟", "#123456", "#0f172a", "PISCES");
    if (g.includes("plant") || g.includes("magnoliopsida")) return makeSpeciesIcon("🌿", "#14452f", "#0d1f18", "PLANTAE");
    if (g.includes("fung") || g.includes("mushroom")) return makeSpeciesIcon("🍄", "#5b2333", "#1e1418", "FUNGI");
    if (g.includes("arachn") || g.includes("spider")) return makeSpeciesIcon("🕷️", "#3b1d2a", "#17131a", "ARACHNIDA");
    if (g.includes("mollus")) return makeSpeciesIcon("🐚", "#273b4a", "#121a21", "MOLLUSCA");
    return makeSpeciesIcon("🧬", "#4c1420", "#14141b", "TAXON");
  }

  // No default preloaded sightings — every new user/friend starts with a clean empty life list.
  const VARIANT_MUTATION_OPTIONS = [
    { key: "standard", label: "Standard / Wild-Type", bonus: 0, tier: "Standard", badgeClass: "badge-lc" },
    { key: "seasonal_plumage", label: "Seasonal / Breeding Phase (normal, +0 pts)", bonus: 0, tier: "Seasonal", badgeClass: "badge-sign" },
    { key: "color_morph_common", label: "Color Morph (Common Variant)", bonus: 60, tier: "Morph", badgeClass: "badge-sign" },
    { key: "dark_light_morph", label: "Rare Dark / Light / Rufous Morph", bonus: 150, tier: "Rare Morph", badgeClass: "badge-nt" },
    { key: "piebald", label: "Piebald / Partial Leucistic", bonus: 350, tier: "Very Rare", badgeClass: "badge-inv" },
    { key: "melanistic", label: "Melanistic (All-Black / Dark)", bonus: 500, tier: "Very Rare", badgeClass: "badge-inv" },
    { key: "erythristic", label: "Erythristic / Xanthic / Golden", bonus: 650, tier: "Mythic", badgeClass: "badge-vu" },
    { key: "axanthic", label: "Axanthic / Blue-Phase Mutation", bonus: 750, tier: "Mythic", badgeClass: "badge-en" },
    { key: "leucistic", label: "Leucistic (Full White, Dark Eyes)", bonus: 800, tier: "Mythic", badgeClass: "badge-en" },
    { key: "albino", label: "True Albino (Amelanistic)", bonus: 1000, tier: "Legendary", badgeClass: "badge-cr" },
    { key: "calico_chimaera", label: "Chimera / Genetic Mosaic", bonus: 1200, tier: "Legendary", badgeClass: "badge-cr" },
    { key: "gynandromorph", label: "Bilateral Gynandromorph", bonus: 1500, tier: "Ultra-Mythic", badgeClass: "badge-cr" }
  ];

  const PRELOADED_SIGHTINGS = [];

  // Fast Local Quick-Search DB (11 required Florida Panhandle species)
  const LOCAL_SPECIES_DB = [
    {
      commonName: "Florida Red-shouldered Hawk",
      scientificName: "Buteo lineatus extimus",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Aves",
      order: "Accipitriformes",
      group: "Birds",
      family: "Accipitridae",
      genus: "Buteo",
      conservation: "LC",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🦅", "#7c1d26", "#231116", "HAWK")
    },
    {
      commonName: "Milkweed Assassin Bug",
      scientificName: "Zelus longipes",
      kingdom: "Animalia",
      phylum: "Arthropoda",
      taxClass: "Insecta",
      order: "Hemiptera",
      group: "Insects",
      family: "Reduviidae",
      genus: "Zelus",
      conservation: "LC",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🪲", "#7c2d12", "#1c130e", "BUG")
    },
    {
      commonName: "American Alligator",
      scientificName: "Alligator mississippiensis",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Reptilia",
      order: "Crocodilia",
      group: "Reptiles",
      family: "Alligatoridae",
      genus: "Alligator",
      conservation: "LC",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🐊", "#14532d", "#0b1f14", "GATOR")
    },
    {
      commonName: "Green Anole",
      scientificName: "Anolis carolinensis",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Reptilia",
      order: "Squamata",
      group: "Reptiles",
      family: "Dactyloidae",
      genus: "Anolis",
      conservation: "LC",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🦎", "#15803d", "#0e2217", "ANOLE")
    },
    {
      commonName: "Green Tree Frog",
      scientificName: "Hyla cinerea",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Amphibia",
      order: "Anura",
      group: "Amphibians",
      family: "Hylidae",
      genus: "Hyla",
      conservation: "LC",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🐸", "#166534", "#0f2419", "FROG")
    },
    {
      commonName: "Osprey",
      scientificName: "Pandion haliaetus",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Aves",
      order: "Accipitriformes",
      group: "Birds",
      family: "Pandionidae",
      genus: "Pandion",
      conservation: "LC",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🦅", "#1d4ed8", "#101b33", "OSPREY")
    },
    {
      commonName: "Eastern Indigo Snake",
      scientificName: "Drymarchon couperi",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Reptilia",
      order: "Squamata",
      group: "Reptiles",
      family: "Colubridae",
      genus: "Drymarchon",
      conservation: "VU",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🐍", "#312e81", "#121226", "INDIGO")
    },
    {
      commonName: "Barred Owl",
      scientificName: "Strix varia",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Aves",
      order: "Strigiformes",
      group: "Birds",
      family: "Strigidae",
      genus: "Strix",
      conservation: "LC",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🦉", "#52525b", "#18181b", "OWL")
    },
    {
      commonName: "Cedar Waxwing",
      scientificName: "Bombycilla cedrorum",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Aves",
      order: "Passeriformes",
      group: "Birds",
      family: "Bombycillidae",
      genus: "Bombycilla",
      conservation: "LC",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🐦", "#92400e", "#22160c", "WAXWING")
    },
    {
      commonName: "Gopher Tortoise",
      scientificName: "Gopherus polyphemus",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Reptilia",
      order: "Testudines",
      group: "Reptiles",
      family: "Testudinidae",
      genus: "Gopherus",
      conservation: "VU",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🐢", "#78350f", "#1e1610", "TORTOISE")
    },
    {
      commonName: "Red-cockaded Woodpecker",
      scientificName: "Dryobates borealis",
      kingdom: "Animalia",
      phylum: "Chordata",
      taxClass: "Aves",
      order: "Piciformes",
      group: "Birds",
      family: "Picidae",
      genus: "Dryobates",
      conservation: "NT",
      status: "native",
      origin: "wild",
      thumb: makeSpeciesIcon("🐦", "#991b1b", "#1f1012", "RCW")
    }
  ];

  // Approximate global described species counts for Taxonomic Completion %
  const GLOBAL_SPECIES_COUNTS = {
    // Kingdoms
    Animalia: 1550000,
    Plantae: 390000,
    Fungi: 150000,
    Chromista: 25000,
    Protozoa: 15000,
    Bacteria: 10000,
    // Phyla
    Chordata: 75000,
    Arthropoda: 1250000,
    Mollusca: 85000,
    Tracheophyta: 320000,
    Cnidaria: 12000,
    Annelida: 22000,
    Basidiomycota: 50000,
    Ascomycota: 90000,
    // Classes
    Aves: 11100,
    Mammalia: 6600,
    Reptilia: 12000,
    Amphibia: 8800,
    Insecta: 1050000,
    Arachnida: 110000,
    Actinopterygii: 34000,
    Magnoliopsida: 240000,
    Liliopsida: 70000,
    Gastropoda: 65000,
    // Groups
    Birds: 11100,
    Mammals: 6600,
    Reptiles: 12000,
    Amphibians: 8800,
    Insects: 1050000,
    Arachnids: 110000,
    Fish: 36000,
    Plants: 390000,
    Mollusks: 85000,
    // Orders
    Accipitriformes: 266,
    Strigiformes: 250,
    Passeriformes: 6600,
    Piciformes: 450,
    Crocodilia: 27,
    Squamata: 11500,
    Testudines: 360,
    Anura: 7600,
    Hemiptera: 104000,
    Lepidoptera: 180000,
    Coleoptera: 400000,
    Hymenoptera: 153000,
    Odonata: 6400,
    Carnivora: 300,
    Rodentia: 2600,
    Artiodactyla: 340,
    // Families
    Accipitridae: 255,
    Pandionidae: 1,
    Strigidae: 230,
    Bombycillidae: 3,
    Picidae: 240,
    Reduviidae: 7000,
    Alligatoridae: 8,
    Dactyloidae: 430,
    Hylidae: 1050,
    Colubridae: 2050,
    Testudinidae: 65,
    // Genera
    Buteo: 29,
    Zelus: 71,
    Alligator: 2,
    Anolis: 430,
    Hyla: 17,
    Pandion: 1,
    Drymarchon: 5,
    Strix: 22,
    Bombycilla: 3,
    Gopherus: 6,
    Dryobates: 5
  };

  const RANK_FALLBACK_COUNTS = {
    kingdom: 200000,
    phylum: 50000,
    taxClass: 15000,
    order: 1200,
    group: 15000,
    family: 120,
    genus: 12
  };

  // Built-in coordinate dictionary (zero network delay for common US / FL / global cities)
  const CITY_COORDS = {
    "lynn haven, fl, usa": [30.2455, -85.6483],
    "lynn haven, fl": [30.2455, -85.6483],
    "panama city, fl, usa": [30.1588, -85.6602],
    "panama city beach, fl, usa": [30.1766, -85.8055],
    "destin, fl, usa": [30.3935, -86.4958],
    "pensacola, fl, usa": [30.4213, -87.2169],
    "tallahassee, fl, usa": [30.4383, -84.2807],
    "apalachicola, fl, usa": [29.7258, -84.9832],
    "st. marks, fl, usa": [30.1608, -84.2063],
    "gainesville, fl, usa": [29.6516, -82.3248],
    "jacksonville, fl, usa": [30.3322, -81.6557],
    "orlando, fl, usa": [28.5383, -81.3792],
    "tampa, fl, usa": [27.9506, -82.4572],
    "miami, fl, usa": [25.7617, -80.1918],
    "everglades, fl, usa": [25.2866, -80.8987],
    "key west, fl, usa": [24.5551, -81.78],
    "atlanta, ga, usa": [33.749, -84.388],
    "savannah, ga, usa": [32.0809, -81.0912],
    "mobile, al, usa": [30.6954, -88.0399],
    "new orleans, la, usa": [29.9511, -90.0715],
    "houston, tx, usa": [29.7604, -95.3698],
    "austin, tx, usa": [30.2672, -97.7431],
    "dallas, tx, usa": [32.7767, -96.797],
    "new york, ny, usa": [40.7128, -74.006],
    "washington, dc, usa": [38.9072, -77.0369],
    "boston, ma, usa": [42.3601, -71.0589],
    "chicago, il, usa": [41.8781, -87.6298],
    "denver, co, usa": [39.7392, -104.9903],
    "phoenix, az, usa": [33.4484, -112.074],
    "los angeles, ca, usa": [34.0522, -118.2437],
    "san francisco, ca, usa": [37.7749, -122.4194],
    "seattle, wa, usa": [47.6062, -122.3321],
    "yellowstone, wy, usa": [44.428, -110.5885],
    "honolulu, hi, usa": [21.3069, -157.8583],
    "anchorage, ak, usa": [61.2181, -149.9003],
    "london, uk": [51.5072, -0.1276],
    "paris, france": [48.8566, 2.3522],
    "tokyo, japan": [35.6762, 139.6503],
    "sydney, australia": [-33.8688, 151.2093],
    "toronto, canada": [43.6532, -79.3832],
    "san jose, costa rica": [9.9281, -84.0907]
  };

  // Pool for "Simulate Nearby Sighting" Alerts test button
  const SIMULATED_NEARBY_POOL = [
    {
      commonName: "Gopher Tortoise",
      scientificName: "Gopherus polyphemus",
      conservation: "VU",
      status: "native",
      location: "Panama City, FL, USA",
      distance: "4.2 mi away",
      kingdom: "Animalia", phylum: "Chordata", taxClass: "Reptilia", order: "Testudines", group: "Reptiles", family: "Testudinidae", genus: "Gopherus"
    },
    {
      commonName: "Red-cockaded Woodpecker",
      scientificName: "Dryobates borealis",
      conservation: "NT",
      status: "native",
      location: "Tallahassee, FL, USA",
      distance: "6.8 mi away",
      kingdom: "Animalia", phylum: "Chordata", taxClass: "Aves", order: "Piciformes", group: "Birds", family: "Picidae", genus: "Dryobates"
    },
    {
      commonName: "Florida Panther",
      scientificName: "Puma concolor coryi",
      conservation: "CR",
      status: "native",
      location: "Apalachicola, FL, USA",
      distance: "14.5 mi away",
      kingdom: "Animalia", phylum: "Chordata", taxClass: "Mammalia", order: "Carnivora", group: "Mammals", family: "Felidae", genus: "Puma"
    },
    {
      commonName: "Kemp's Ridley Sea Turtle",
      scientificName: "Lepidochelys kempii",
      conservation: "CR",
      status: "native",
      location: "Panama City Beach, FL, USA",
      distance: "8.1 mi away",
      kingdom: "Animalia", phylum: "Chordata", taxClass: "Reptilia", order: "Testudines", group: "Reptiles", family: "Cheloniidae", genus: "Lepidochelys"
    },
    {
      commonName: "Smalltooth Sawfish",
      scientificName: "Pristis pectinata",
      conservation: "EN",
      status: "native",
      location: "St. Marks, FL, USA",
      distance: "11.3 mi away",
      kingdom: "Animalia", phylum: "Chordata", taxClass: "Elasmobranchii", order: "Rhinopristiformes", group: "Fish", family: "Pristidae", genus: "Pristis"
    },
    {
      commonName: "Cuban Brown Anole",
      scientificName: "Anolis sagrei",
      conservation: "INV",
      status: "invasive",
      location: "Lynn Haven, FL, USA",
      distance: "1.1 mi away",
      kingdom: "Animalia", phylum: "Chordata", taxClass: "Reptilia", order: "Squamata", group: "Reptiles", family: "Dactyloidae", genus: "Anolis"
    },
    {
      commonName: "Osprey",
      scientificName: "Pandion haliaetus",
      conservation: "LC",
      status: "native",
      location: "Lynn Haven, FL, USA",
      distance: "0.9 mi away",
      kingdom: "Animalia", phylum: "Chordata", taxClass: "Aves", order: "Accipitriformes", group: "Birds", family: "Pandionidae", genus: "Pandion"
    },
    {
      commonName: "Gulf Salt Marsh Snake",
      scientificName: "Nerodia clarkii clarkii",
      conservation: "DD",
      status: "native",
      location: "Panama City, FL, USA",
      distance: "5.4 mi away",
      kingdom: "Animalia", phylum: "Chordata", taxClass: "Reptilia", order: "Squamata", group: "Reptiles", family: "Natricidae", genus: "Nerodia"
    }
  ];

  // Chronological app changelog (newest first) — shown in "What's New" Update Log
  const APP_UPDATES = [
    {
      id: "v124",
      version: "v124",
      date: "Dec 25, 2026",
      title: "One-Time 'New to WildSpot?' Tour Popup Fix",
      highlights: [
        "The 'New to WildSpot?' welcome tour popup now only appears for brand-new users with 0 sightings and automatically stops nagging after showing once (even if you ignore or close it).",
        "You can still replay the full 18-step tutorial anytime by clicking the 🎓 Tutorial button or inside the ? Help guide!"
      ]
    },
    {
      id: "v123",
      version: "v123",
      date: "Dec 25, 2026",
      title: "Life-Stage × Season Rarity Bonus (v6)!",
      highlights: [
        "Rarity & points now compare an animal's age/life stage to the time of year & hemisphere — so an out-of-season duckling, hatchling, fawn, tadpole, caterpillar, or juvenile scores up to +12 pts higher even when adults are common!",
        "Automatically scales for Southern Hemisphere, mild climates (Deep South / tropics), and subadults vs newborns — and excludes fungi/plants and year-round pests (House Fly, Roof Rat).",
        "Tap any rarity badge to see the new 🐣 age/season factor alongside all multi-source stats."
      ]
    },
    {
      id: "v122",
      version: "v122",
      date: "Dec 25, 2026",
      title: "Density Caps & iNat Cooldown — No More Fake Vagrant Pests!",
      highlights: [
        "Fixed sparse app logs turning common species into 'vagrants' (House Fly, Greenhouse Slug, Paper Wasp, Bleeding Heart Vine, False Parasol, Canada Goose) — real-world density caps keep them accurately ranked below wildlife like Florida Black Bear (+8 diff., +6 low-density)!",
        "Added a smart 30-second iNaturalist cooldown when 429s hit so GBIF/eBird & OBIS finish cleanly without stalling."
      ]
    },
    {
      id: "v121",
      version: "v121",
      date: "Dec 25, 2026",
      title: "Multi-Source v4 Rarity Engine — iNat + GBIF/eBird + OBIS + Density!",
      highlights: [
        "No longer relies on iNaturalist alone! Every sighting now combines iNaturalist + GBIF (eBird, museums, USFWS/NPS & global surveys) + OBIS (marine ocean records) + real Open-Meteo weather!",
        "Computes true local density (records per 1,000 km²) across sources so one app being rate-limited won't break your scores.",
        "Added a Real-World Population / Observer-Bias Check so under-logged super-abundant species (Greenhouse Slug, Flowerpot Parasol, Cutworm Moth, Roof Rat, Starling) drop down while low-density wildlife (Black Bear, Badger, Sea Turtles, Pelicans) stand out accurately!",
        "Tap any rarity badge to inspect exact counts from every database."
      ]
    },
    {
      id: "v120",
      version: "v120",
      date: "Dec 25, 2026",
      title: "Fairer Top-Finds Ranking — Normal Plumage = +0 Mutation Bonus!",
      highlights: [
        "Set Seasonal / Breeding Phase bonus from +25 to +0 pts and stopped auto-detecting \"breeding plumage\" from AI notes — so everyday Mallards, Northern Shovelers, and European Starlings no longer outrank Florida Black Bears, American White Pelicans, or Near Threatened Killdeer!",
        "True rare color morphs and genetic mutations (Piebald, Melanistic, Albino, Leucistic, etc.) keep their full bonuses!"
      ]
    },
    {
      id: "v119",
      version: "v119",
      date: "Dec 25, 2026",
      title: "Smarter Rarity Refresh — Zero Rate-Limit Dropouts!",
      highlights: [
        "Fixed bulk v3 rarity scoring hitting iNaturalist rate limits (which left Monarch Caterpillar, American White Pelican & Loggerhead Shrike stuck with placeholder estimates instead of real local counts!).",
        "Now paces lookups politely, retries automatically on 429s, saves & syncs every 6 sightings, and retries any old v2 or (est.) scores automatically!",
        "Your own cards & table now show clear (old v2) and (est.) tags until each sighting finishes scoring with live data."
      ]
    },
    {
      id: "v118",
      version: "v118",
      date: "Dec 25, 2026",
      title: "Refined Difficulty Weights in 7-Factor Rarity (v3)!",
      highlights: [
        "Moved American Badger (+8), Elk (+6), Red Cornsnake (+6), and Luna Moth (+4) higher while setting common backyard species (Roof Rat, Armadillo, Leaf-footed Bug, Stink Bug, Cockroach) to +0 difficulty!",
        "Note: friends' old v2 scores refresh automatically as soon as they tap Update to v118 on their device!"
      ]
    },
    {
      id: "v117",
      version: "v117",
      date: "Dec 25, 2026",
      title: "New 7-Factor Fair Rarity & Points Engine (v3)!",
      highlights: [
        "Rebalanced points so common off-season animals (like an LC Oak Toad in December) no longer outscore threatened iconic wildlife (like a Green Sea Turtle in Hawaii)!",
        "Every sighting now scores on ALL 7 real-world factors: 📍 Location Scarcity (blends yr-round + monthly), 🌍 Global Species Rarity, 🛡️ IUCN Rating (CR +28, EN +22, VU +16, NT +10, DD +6), 📅 Time of Year, 🕒 Time of Day, 🌦️ Real Weather at that exact date/hour/spot (Open-Meteo!), and 🕵️ Difficulty to Find!",
        "Tap any rarity badge on a card to see all 7 factors — existing sightings automatically upgrade & re-sync to the new fair v3 formula!"
      ]
    },
    {
      id: "v116",
      version: "v116",
      date: "Dec 25, 2026",
      title: "Fix: Multi-Device Cloud Sync Now Uses True Last-Write-Wins!",
      highlights: [
        "Fixed a critical bug where opening WildSpot on another device (like your phone) could overwrite newer edits from your computer back to the old location (e.g. Tacoma, WA reverting to Lynn Haven, FL!).",
        "Cloud sync now tracks real 'updated_at' timestamps on every edit and ONLY pushes new or strictly newer sightings — stale local copies now cleanly pull your latest edits instead of overwriting the cloud!"
      ]
    },
    {
      id: "v115",
      version: "v115",
      date: "Dec 25, 2026",
      title: "Fix: Tutorial Spotlights & Borders Now Line Up Pixel-Perfectly!",
      highlights: [
        "Fixed missing tutorial spotlight borders for Sign In / Account (#accountBtn), + Log Sighting (#openLogModalBtn), Trophy Case (#openTrophiesBtn), Sightings Feed (#sightingsFeedContainer), and Friends Chat.",
        "Fixed border drift during scrolling: added live scroll/resize tracking, instant header-aware positioning, and removed the double-dimmed backdrop so every highlighted button pops brightly!"
      ]
    },
    {
      id: "v114",
      version: "v114",
      date: "Dec 25, 2026",
      title: "18-Step Interactive Guided Tutorial for New Users!",
      highlights: [
        "Added a full, friendly 18-step Interactive Spotlight Tour that walks you around EVERY real tab & feature — Camera ID, Logging/Paste/Sound/Auto-Pin, AI Key setup, Recaps/Wish List/Trips, Map & Drag Pin, Regional Completion, Feed & Photo Badges, Trophy Case (Medals + Regional + 141 Recordholders), Around You, Encyclopedia (+ Health Benefits!), Food Web, Community Hall of Fame/Votes/57 Records, Friends/Challenges/Filters, 3 Chat Modes + Read Receipts, Alerts, Soundscape & 1-Tap Updates!",
        "Tap '🎓 Tutorial' in the Dashboard Quick Tools strip or '▶ Start Tour' inside the '?' Complete Guide anytime! Includes 'Where to find it' pills, clickable step dots, arrow-key navigation & 'Try It!' shortcuts."
      ]
    },
    {
      id: "v113",
      version: "v113",
      date: "Dec 25, 2026",
      title: "Fix: Dashboard Regional Badges Banner Now Shows ALL 7 Taxonomic Ranks!",
      highlights: [
        "Fixed the Dashboard's 'State / Territory Badges' & 'Country Badges' banner (previously only showed the 17 broad categories — saying 0 earned even when you had 100% of Pandion & Pandionidae!).",
        "Now BOTH the Dashboard Regional Badges strip AND Trophy Case immediately show your earned Genus, Family, Order, Group, Class, Phylum & Kingdom badges (like 💎 Diamond Pandion & Pandionidae 1/1 in Florida, US & United States!) plus a 1-click 'All in Trophy Case →' shortcut!"
      ]
    },
    {
      id: "v112",
      version: "v112",
      date: "Dec 25, 2026",
      title: "Regional State & Country Badges for ALL 7 Taxonomic Ranks!",
      highlights: [
        "Regional Badges (State/Territory & Country) now track ALL 7 taxonomic ranks (Genus, Family, Order, Group, Class, Phylum & Kingdom) in addition to the 17 broad categories — so finding an Osprey immediately earns 💎 Diamond (100%) for BOTH Pandion & Pandionidae in your State AND Country!",
        "Auto-detects every State/Territory & Country straight from your sightings (no need to click 'Load %' first!) with State/Country filter, Rank tabs & Search right inside the Trophy Case!"
      ]
    },
    {
      id: "v111",
      version: "v111",
      date: "Dec 25, 2026",
      title: "Layout Fix: Challenge Delete Button & Full App Overflow Sweep!",
      highlights: [
        "Fixed the Delete / Join button overflowing outside the Wildlife Challenge card (caused by nowrap text pushing the card header past its border)!",
        "Audited and hardened cards, headers, and action bars across the entire app — Friends list, Friends of Friends, Notifications, Group Chat headers, Leaderboards, Wish List, Field Trips, Community Votes, Records & Hall of Fame — so buttons and text stay cleanly inside their borders on both desktop and phones!"
      ]
    },
    {
      id: "v110",
      version: "v110",
      date: "Dec 25, 2026",
      title: "Same-Individual Anti-Farming Points Protection!",
      highlights: [
        "Added a '🔁 Same individual I already logged' toggle right inside the Log Sighting form so returning backyard animals save to your history & map for 0 pts without stacking duplicate points.",
        "Added automatic same-spot repeat cooldowns applied fairly to Dashboards & Friends Leaderboards: same species + color morph within 24 hours & 250m = 0 pts, within 7 days & 250m = 25% pts! (New morphs/variants, new locations ≥250m away, or >7 days later always earn full 100% points.)",
        "Sighting cards & leaderboards now transparently label repeat cooldowns!"
      ]
    },
    {
      id: "v109",
      version: "v109",
      date: "Dec 25, 2026",
      title: "Live Message Read Receipts & Read Notifications!",
      highlights: [
        "Every sent message across 1-on-1 DMs, All-Friends Chat Pool, and Selective Group Chats now shows live '✓ Sent' → '✓✓ Read by [Name]' receipts (hover to see read timestamps)!",
        "Backed by Supabase Realtime (new chat_message_reads table + read_at column on DMs) so receipts flip live AND send a gentle '✓✓ Read by [Name]' notification toast when someone reads your message!",
        "Also fixed activeChatMode matching for live 1-on-1 DM updates."
      ]
    },
    {
      id: "v108",
      version: "v108",
      date: "Dec 25, 2026",
      title: "1-Tap In-App Update Button & Live Update Alerts!",
      highlights: [
        "No more closing & reopening the app to get updates! WildSpot now automatically checks for new versions when you open, return to the tab, reconnect, and every 3 minutes.",
        "When an update is ready, a glowing green Update Banner appears at the top with a 1-tap 'Update Now' button (plus a pulsing green dot on the header ↻ Update button and inside 'What's New').",
        "Updates clear stale cache files cleanly and reload right in place — keeping all your sightings & login completely safe!"
      ]
    },
    {
      id: "v107",
      version: "v107",
      date: "Dec 25, 2026",
      title: "No Self-Voting in Community Contests + Friends Sightings Filters!",
      highlights: [
        "Blocked voting for your own finds in Find of the Month, Season & Year — enforced both in the UI ('Your Find' badge) AND at the Supabase database RLS level!",
        "Added full filter & sort controls to Friends' Sightings: Search, Type (Wild Living / Signs / Domestic / Unseen by Me), Species Group, Conservation Status, Media (Photo / Video / Audio), Sort (Newest / Oldest / Rarest First / Highest Points / A–Z), and Clear Filters!"
      ]
    },
    {
      id: "v106",
      version: "v106",
      date: "Dec 25, 2026",
      title: "Community Vote: Find of the Month, Season & Year!",
      highlights: [
        "All signed-in WildSpot users can now vote for Find of the Month, Find of the Season, and Find of the Year right inside the Community tab!",
        "Backed by Supabase with privacy-safe nominees (raw GPS masked), 1 vote per user per period, instant vote switching/unvoting, and a live Leading Find crown banner!",
        "Browse past months, seasons & years, filter nominees, and tap any sighting card to open its full Encyclopedia dossier."
      ]
    },
    {
      id: "v105",
      version: "v105",
      date: "Dec 25, 2026",
      title: "Auto-Place Friend Pins & Rarity Scoring by Location Name!",
      highlights: [
        "Friends' sightings that only have a place name (no GPS pin) now automatically geocode and appear on the map — including towns, neighborhoods, beaches & islands (e.g. Waikoloa, Hawaii & Everett, WA)!",
        "Upgraded geocoding with smart progressive fallbacks (strips 'neighborhood'/'area', tries city/state parts, fixes common spellings like Waikaloa → Waikoloa, and falls back to Open-Meteo Geocoding when needed).",
        "Rarity scoring now awaits auto-geocoding first and saves auto-placed coordinates labeled as approximate — never wrongly falling back to your home city!"
      ]
    },
    {
      id: "v104",
      version: "v104",
      date: "Dec 25, 2026",
      title: "Reliable Chat Notifications for All 3 Chat Modes!",
      highlights: [
        "Selective Group Chats now send real Friend Notifications to every other member in the group (matching 1-on-1 DMs & All-Friends Pool)!",
        "Fixed a bug where incoming 1-on-1 DMs were silently muted if you were viewing the Pool or Group chat tab.",
        "Added deduplicated fallback delivery through the notifications stream plus a blue 💬 Chat pill in your Notifications inbox!"
      ]
    },
    {
      id: "v103",
      version: "v103",
      date: "Dec 25, 2026",
      title: "Health Benefits & Medical Research in the Encyclopedia!",
      highlights: [
        "Added a dedicated, evidence-graded 'Health Benefits & Medical Research' section right inside the Encyclopedia — clearly separating Human Studies, Lab/Animal Research, Traditional Use, and Medical/Biotech Discoveries!",
        "Includes rich offline profiles for medicinal fungi & plants — headlined by Lion's Mane Mushroom (10 researched benefits: memory/NGF, mood, gut, immune, antioxidant, nerve recovery, metabolic, sleep & nutrition!), Reishi, Turkey Tail, Chaga, Shiitake, Maitake, Elderberry, Saw Palmetto, Dandelion, Prickly Pear, Yaupon Holly, Pine, Oak, Beautyberry, Magnolia, Clover & Raw Honey — plus biotech heroes like Horseshoe Crab, Axolotl, Tardigrade & Pit Vipers!",
        "Every profile includes active compound chips, strict safety/drug-interaction/lookalike warnings, and AI dossier support for any other species!"
      ]
    },
    {
      id: "v102",
      version: "v102",
      date: "Dec 25, 2026",
      title: "Monthly & Seasonal Recaps + Strict Recordholder Accuracy Fix!",
      highlights: [
        "Added Monthly Recap (daily streak + week-by-week chart + peak day) and Seasonal Recap (Spring / Summer / Fall / Winter 3-month chart) right beside Year Recap — plus quick switcher tabs inside the Recap player!",
        "Fixed cross-kingdom mismatches in Community & World Recordholders (for example, 'Milkweed Assassin Bug' can no longer match 'Milkweed' plants or show up as Smallest Plant!). All lookups now enforce kingdom & class compatibility and whole-word multi-word matching.",
        "Also tightened animal group accuracy: removed unmeasured viral Orca bite-force figure, corrected Atlantic Horseshoe Crab from crustacean to arthropod/chelicerate, and added accurate insect trait profiles for Milkweed Assassin Bug, Large Milkweed Bug & Small Milkweed Bug!"
      ]
    },
    {
      id: "v101",
      version: "v101",
      date: "Dec 25, 2026",
      title: "Hall of Fame: Rarest Discovery Inside Every Taxonomic Rank!",
      highlights: [
        "Added a full 'Hall of Fame: Rarest by Taxonomic Rank' explorer right below the 4-card Community Spotlight covering ALL 7 ranks: Kingdom, Phylum, Class, Order, Group, Family & Genus!",
        "Includes plain-English nicknames for 100+ taxa (like Psittaciformes → Parrots, Macaws & Cockatoos, Strigiformes → Owls, Accipitriformes → Hawks, Eagles & Osprey) so you can search by everyday name or Latin rank!",
        "Supports Wild Living / Signs Only / Wild + Signs switching, rank tabs, Finder Name, Location & one-click Encyclopedia dossiers!"
      ]
    },
    {
      id: "v100",
      version: "v100",
      date: "Dec 25, 2026",
      title: "141 Real-Life Recordholder Badges & 57 Dynamic Community Records!",
      highlights: [
        "Added 141 verified real-life nature recordholder badges in the Trophy Case (Speed, Size & Mass, Length, Smallest & Lightest, Power/Bite/Venom, Senses & Biology, Lifespan & Extremes, Plants & Fungi, and North American Classics) with search, category filters, Earned-Only toggle & + Wish List buttons!",
        "Added a live Community Recordholders board right under the Community Hall of Fame powered by 264 species trait profiles — showing up to 57 dynamic records computed strictly out of species found in the community (Lightest/Heaviest overall & by every group, Fastest Flyer/Runner/Swimmer, Longest/Shortest, Strongest Bite, Most Venomous, Loudest Call, Longest/Shortest-Lived, Deepest Diver, Best Jumper, Tallest/Smallest Plant, Largest Fungus & Live Stats)!",
        "Includes a 'Most Community Records' leaderboard chip strip and sends celebration/friend alerts whenever you unlock a new Recordholder badge!"
      ]
    },
    {
      id: "v99",
      version: "v99",
      date: "Dec 25, 2026",
      title: "New Alerts: Stars on Your Finds, Badge Upgrades & Wish List Matches!",
      highlights: [
        "Get notified right away (and in your Notifications inbox with a ⭐ Starred pill) whenever a friend stars one of your discoveries!",
        "Medal upgrades (Bronze 10% → Silver 50% → Gold 100%), Challenge completions, and new Regional State/Country badges now trigger accurate celebratory alerts & notify your friends!",
        "Get a dedicated 🎯 Wish List Spotted alert (both live and when you return from being offline!) whenever a friend logs a species on your Wish List — even if you mute regular sighting alerts, with separate toggles under Alerts!"
      ]
    },
    {
      id: "v98",
      version: "v98",
      date: "Dec 25, 2026",
      title: "Community Hall of Fame: Rarest Animal, Plant, Fungus & Sign + Finder!",
      highlights: [
        "Upgraded the Community spotlight into a 4-card Hall of Fame showing the #1 Rarest Animal, #1 Rarest Plant, #1 Rarest Fungus, AND #1 Rarest Wildlife Sign!",
        "Every card now shows BOTH 👤 Found by [Explorer Name] AND 📍 Found in [Location] (with raw GPS coordinates masked for privacy) — click any card to open its Encyclopedia dossier!"
      ]
    },
    {
      id: "v97",
      version: "v97",
      date: "Dec 25, 2026",
      title: "Location Shown on Rarest Discovery in the Community",
      highlights: [
        "The '👑 Rarest Discovery in the Community' spotlight card now displays where it was found (general city/state/country, masking raw GPS coordinates for privacy)!"
      ]
    },
    {
      id: "v96",
      version: "v96",
      date: "Dec 25, 2026",
      title: "Unified Medal System: Bronze 10%, Silver 50%, Gold 100%!",
      highlights: [
        "Replaced the old rank-based Bronze/Silver/Gold/Ruby/Mythic 100%-only system with pure completion-percentage medals across ALL regular & Community taxonomic groups!",
        "Now every taxonomic group earns 🥉 Bronze at 10%, 🥈 Silver at 50%, and 🥇 Gold at 100% — keeping each rank's unique crest shape while coloring the rim by your medal metal!"
      ]
    },
    {
      id: "v95",
      version: "v95",
      date: "Dec 25, 2026",
      title: "Separated Regional Category Filter Options",
      highlights: [
        "Split the combined options inside Regional Species Completion's filter dropdown ('Reptiles & Amphibians', 'Birds & Mammals', 'Insects, Butterflies & Spiders', 'Fishes & Mollusks') so every single category can be filtered on its own!"
      ]
    },
    {
      id: "v94",
      version: "v94",
      date: "Dec 25, 2026",
      title: "Full 7-Rank Cascading Filters on ALL Percentage Panels",
      highlights: [
        "Upgraded both Dashboard Taxonomic Completion and Community Taxonomic Completion to include ALL 7 cascading rank filter dropdowns: Kingdom → Phylum → Class → Order → Group → Family → Genus, plus Sort (% High/Low, Most Found, Smallest Group, A–Z)!"
      ]
    },
    {
      id: "v93",
      version: "v93",
      date: "Dec 25, 2026",
      title: "Tiered Regional Badges (State/Territory & Country!)",
      highlights: [
        "Earn easier tiered regional badges for every category of life inside each State/Territory (Bronze 10%, Silver 25%, Gold 50%, Diamond 100%) and Country (Bronze 5%, Silver 15%, Gold 35%, Diamond 100%)!",
        "Shown right inside Regional Species Completion (with 'Closest next badge' hints on every card) AND inside your Trophy Case!"
      ]
    },
    {
      id: "v92",
      version: "v92",
      date: "Dec 25, 2026",
      title: "Kingdom, Group & Sort Controls on ALL Percentage Panels!",
      highlights: [
        "Added Kingdom filter (e.g. show percentages ONLY for Plantae, Animalia, or Fungi!), Group filter, and Sort controls (% High → Low, % Low → High, Most Found, Smallest Group, A–Z) to the Dashboard Taxonomic Completion sidebar, Community Taxonomic Completion, AND Regional Species Completion!"
      ]
    },
    {
      id: "v91",
      version: "v91",
      date: "Dec 25, 2026",
      title: "Community Dex Rename, Rarest Discovery Spotlight & Multi-Subject Toggle!",
      highlights: [
        "Renamed 'Collective' to 'Community' across the navigation tab, page title, badges, completion header, captions, and Quick Guide.",
        "Added a gold '👑 Rarest Discovery in the Community' spotlight card right at the top of Community showing the #1 highest-scoring rare species discovered app-wide (photo, rarity tier/score, first-found date & explorer count — tap to open its Encyclopedia dossier!).",
        "Made Multi-Subject AI Scan an explicit toggle checkbox inside Smart AI ID (OFF by default, remembered on your device)."
      ]
    },
    {
      id: "v90",
      version: "v90",
      date: "Dec 25, 2026",
      title: "Multi-Subject AI Detection (ID Multiple Things in One Photo!)",
      highlights: [
        "Smart AI Photo ID now scans the entire scene (foreground, background, branches, water, leaves & sky) to detect up to 10 distinct animals, domestic breeds, plants, fungi, and wildlife signs in a single photo!",
        "When 2+ things are found, a gold 'Distinct Things Found in This Photo!' grid appears with each item's position, confidence %, size/weight, a one-click 'Log This One →' button (keeps the photo open so you can log every single one!), and 'Focus AI' for a deep-dive ID on that exact item."
      ]
    },
    {
      id: "v89",
      version: "v89",
      date: "Dec 25, 2026",
      title: "Friends-of-Friends Suggestions & Multi-Angle AI Photo ID!",
      highlights: [
        "Added 'People You May Know (Friends of Friends)' right inside Friends & Requests — shows mutual friend count & names with a one-click '+ Add Friend' button (no typing Friend Codes needed!).",
        "Smart AI Photo ID now accepts up to 6 photos/angles at once! Select multiple files, drag & drop, paste extra screenshots (Ctrl+V), or snap extra angles with Take Photo — Gemini compares EVERY angle together for a much sharper ID!"
      ]
    },
    {
      id: "v88",
      version: "v88",
      date: "Dec 25, 2026",
      title: "High-Precision Domestic Breed & Exact Color/Pattern AI ID",
      highlights: [
        "Upgraded Smart AI ID with specialist breed, coat, plumage & color-pattern rules for dogs (AKC/UKC colors & mixes), cats (CFA/TICA tabby/tortie/calico/point patterns), horses, livestock, poultry, pigeons, pet birds, rabbits, captive reptiles & fish!",
        "Added a dedicated 'Color / Pattern' card in the AI Traits grid, puts exact breed + color right in candidate titles, checks nose/eye/pad/lacing clues against shadows, and logs Color/Pattern straight into Field Notes."
      ]
    },
    {
      id: "v87",
      version: "v87",
      date: "Dec 25, 2026",
      title: "Fixed White-on-White Dropdown Menus on Sort & Taxonomy Filters",
      highlights: [
        "Set global dark color-scheme and explicit dark backgrounds on all <select> dropdowns and <option> items so sort, Kingdom-to-Genus, map, and Recap dropdowns stay crisp and readable on Windows Chrome/Edge after changing a selection!"
      ]
    },
    {
      id: "v86",
      version: "v86",
      date: "Dec 25, 2026",
      title: "AI Size & Weight Estimation (US + Metric + Scale Basis!)",
      highlights: [
        "Smart AI Photo ID now estimates approximate Size (length/height/wingspan) and Weight in both US & metric units!",
        "Uses visible scale cues (hands, leaves, grass, coins, fence posts, etc.) when present, or clearly labels when it's using the typical species + age/sex range — and appends both estimates automatically to Field Notes!"
      ]
    },
    {
      id: "v85",
      version: "v85",
      date: "Dec 25, 2026",
      title: "Collapsible Saved Friend Notifications",
      highlights: [
        "Older/saved read Friend Notifications now fold neatly into a compact 'Earlier / Saved Notifications (X) — Show ▾' drawer (collapsed by default) so new unread alerts stay right at the top!",
        "Added a 'Collapse / Expand' toggle button in the Friend Notifications header (remembered across reloads) to fold the whole card whenever you want extra room."
      ]
    },
    {
      id: "v84",
      version: "v84",
      date: "Dec 24, 2026",
      title: "Fixed Regional Place Matching (Florida, US vs. Florida, PR!)",
      highlights: [
        "Fixed a sneaky iNaturalist autocomplete bug where searching 'Florida' picked the tiny municipality 'Florida, PR' (3 snakes!) instead of the real state 'Florida, US' (65 verifiable snake species — 49 native + established exotics!).",
        "Added exact canonical place IDs for major US states/territories & the United States, strictly prioritizes ', US' & largest bbox_area on ties, and cleared old cached totals automatically!"
      ]
    },
    {
      id: "v83",
      version: "v83",
      date: "Dec 24, 2026",
      title: "Regional Species Completion (% per Category in Each State/Territory/Country!)",
      highlights: [
        "Upgraded the Geographic Coverage panel to show your exact % of EACH category of life INSIDE a chosen State/Territory or Country ONLY — e.g. Snakes in Florida, Birds in Texas, Reptiles in Puerto Rico, Mammals in Canada!",
        "Tracks 17 live categories using real iNaturalist regional species counts (All Life, Animals, Birds, Mammals, Reptiles, Snakes, Turtles, Lizards, Amphibians, Frogs/Toads, Fishes, Insects, Butterflies/Moths, Spiders, Mollusks, Plants & Fungi) with a 7-day cache, 'You / You + Friends' toggle & gold 100% badges!"
      ]
    },
    {
      id: "v82",
      version: "v82",
      date: "Dec 24, 2026",
      title: "Far-Range Drag Pin Fix, Unlimited Challenges & State/Country %!",
      highlights: [
        "Fixed Drag Pin when zoomed out: clustering pauses automatically while moving a pin, your current zoom level stays put (no forced zoom-in!), and you can either drag OR click anywhere on the map to teleport the pin across states/countries in one tap!",
        "Added Unlimited Challenge Mode ('Most found in the time set wins — no target cap!'): ranks everyone highest-to-lowest with progress bars scaled to the leader.",
        "Added Geographic Coverage % panel on the Dashboard showing your completion percentage for US States & Territories (out of 56) AND Countries Worldwide (out of 195), with a 'You' / 'You + Friends' toggle!"
      ]
    },
    {
      id: "v81",
      version: "v81",
      date: "Dec 24, 2026",
      title: "Photo Ownership & Originality Badges (Mine vs. Friends vs. Online!)",
      highlights: [
        "Every sighting photo now shows a clear color-coded credit pill: emerald '✓ Your Photo' / 'Original by [Your Name]' on your own captures, sky-blue '[Friend]'s Photo' on friends' sightings, purple 'Community Photo' in Collective, and amber 'Online Reference' in the fullscreen Lightbox for web images (iNaturalist, GBIF, Wikipedia, Wikimedia, Archive.org, Openverse).",
        "Shareable Sighting Trading Cards now stamp an emerald '✓ ORIGINAL PHOTO • BY [YOUR NAME]' badge right on your photo so everyone knows you took it yourself!"
      ]
    },
    {
      id: "v80",
      version: "v80",
      date: "Dec 24, 2026",
      title: "Complete Searchable Quick Guide with One-Click Jump Links!",
      highlights: [
        "Rebuilt the '?' Quick Guide to explain every feature in WildSpot (Camera ID, Sound ID, Year Recap, Food Web, Soundscapes, Wish List, Field Trips, Instant Encyclopedia, Offline Queue, CSV Export, Taxonomy Cleanup & more).",
        "Added a live guide search bar, 19 quick-jump pills, and direct action buttons on every card that take you straight to that tab, modal, or tool!"
      ]
    },
    {
      id: "v78",
      version: "v78",
      date: "Dec 24, 2026",
      title: "Year-in-Review Recap, Wish List, Field Trips, Offline Queue & Polish!",
      highlights: [
        "Added a YouTube Music-style 'Year Recap' full-screen story deck: 8 vibrant animated slides covering total points, top taxonomic group, rarest find photo spotlight, monthly bar chart, spotting streak, signs/badges, top hotspot & a shareable 1080×1920 Recap PNG poster!",
        "Added Target / Wish List (auto-checks off species when you log them!), Field Trip / Outing Mode (auto-tags & tracks finds/points per trip), and a true Offline Sighting Sync Queue that saves without signal and auto-uploads on reconnect!",
        "Added Export CSV Spreadsheet, Standardize Taxonomy ('Fix Typos'), Shareable Sighting Trading Cards ('Card' button), Duplicate Sighting Guard, zero-dependency Map Pin Clustering, and camera upgrades (Tap-to-Focus, Pinch-to-Zoom, 30s Video Clip mode & Retake preview)!",
        "Fixed header wrapping at 1440×900, Soundscape Day/Night 'Now featuring:' text & compact modal layout, duplicate camera Flip button, raw JSON in GBIF audio titles, Food Web 'milkweed' insects, and auto-upgraded pre-v73 cached evolutionary AI dossiers!"
      ]
    },
    {
      id: "v77",
      version: "v77",
      date: "Dec 24, 2026",
      title: "In-App Snap & Instant Camera ID Mode!",
      highlights: [
        "Added a live camera button right in the header, Log Sighting form, and Smart AI ID modal — snap a photo inside WildSpot and instantly run AI species identification automatically!",
        "Supports rear/front camera flip, hardware zoom & torch/flash when available, 'Instant AI ID' vs 'Photo Only' mode toggle, subtle framing reticle, flash feedback, and a built-in native phone camera fallback."
      ]
    },
    {
      id: "v76",
      version: "v76",
      date: "Dec 24, 2026",
      title: "Biome-Authentic Wildlife Soundscapes (Amazon Night & More!)",
      highlights: [
        "Every biome now synthesizes genuinely different native species voices + a Day/Night switch: Amazon Rainforest (coqui & túngara treefrogs, howler monkey, potoo night whistle, katydids & leaf drips!), Ocean (distant humpback whale songs & seabirds — no crickets!), Beach (laughing gulls & shorebirds), Desert (coyote yip-howl & dry cicadas), Florida Swamp (spring peepers, bullfrogs, alligator rumble & barred owl), Mountain (elk bugles & echoes), and Forest!",
        "When 'Mix In Real Calls' is ON, WildSpot now prioritizes verified real recordings of species that actually live in the selected biome!"
      ]
    },
    {
      id: "v74",
      version: "v74",
      date: "Dec 24, 2026",
      title: "Interactive Personal Food Web & Customizable Nature Soundscape!",
      highlights: [
        "Added a brand-new 'Food Web' tab that maps every species you've spotted into trophic layers (Apex Predators, Predators, Omnivores, Herbivores/Pollinators, Plants & Decomposers) with curved arrows, clickable spotlights & 'Missing Links to Find' tips!",
        "Added an opt-in Background Nature Soundscape Mixer (OFF by default!) in the header: choose Forest, Rainforest, Desert, Ocean, Beach, Wetland/Swamp, or Mountain — toggle Clear / Light Rain / Heavy Rain / Thunderstorm, tweak Wind/Creek/Crickets/Frogs/Birds sliders, layer REAL calls from species you've spotted, or pick mood presets & a sleep timer!"
      ]
    },
    {
      id: "v73",
      version: "v73",
      date: "Dec 24, 2026",
      title: "Relabeled Evolution & Deep-Time Claims as Widely Accepted Theories",
      highlights: [
        "Updated every Species History timeline so evolutionary origins, deep-time dates, fossil-lineage interpretations, and asteroid/Ice Age extinction models are labeled 'Widely Accepted Theory' (or 'Active Debate') instead of 'Proven Fact'.",
        "Reserved 'Proven Fact' strictly for directly documented historical events (e.g., 1880s bison hunting crash, 1972 DDT ban, 1935 cane toad release, 1928 penicillin discovery), and instructed AI dossiers to follow the same rule."
      ]
    },
    {
      id: "v72",
      version: "v72",
      date: "Dec 24, 2026",
      title: "Animals Only, Plants Only & Full Kingdom-to-Genus Filters & Sorting",
      highlights: [
        "Added quick one-click Kingdom chips above the Sightings feed: All Life, Animals Only, Plants Only, Fungi Only, plus any other kingdom in your log (with live counts!).",
        "Added cascading filter dropdowns for every taxonomic rank — Kingdom, Phylum, Class, Order, Group, Family & Genus — plus new Sort options (By Kingdom, Phylum, Class, Order, Group, Family & Genus)."
      ]
    },
    {
      id: "v71",
      version: "v71",
      date: "Dec 24, 2026",
      title: "Hotfix: Fixed Photo Galleries & Age/Sex Cards Stuck Loading",
      highlights: [
        "Fixed a scoping bug (isSignTab ReferenceError) that caused Photo Galleries and Age/Sex cards to stall on 'Loading...' — all 6 photo sources, mutations, signs, and Male/Female/Juvenile cards now load immediately!",
        "Added in-flight taxon lookup deduplication (1 iNat lookup per species instead of 5+) and graceful error handling inside every gallery."
      ]
    },
    {
      id: "v70",
      version: "v70",
      date: "Dec 24, 2026",
      title: "Much Faster Sign & Photo Gallery Loading (No More Hanging!)",
      highlights: [
        "Added 3.5–4.5s timeouts to every photo source (iNaturalist, GBIF, Wikipedia, Wikimedia, Archive.org & Openverse) so a single slow server can never stall a gallery.",
        "Parallelized iNaturalist sign searches (removed 4 sequential chained waits and duplicate Openverse calls) so tracks, droppings, dens & sign photos pop in right away."
      ]
    },
    {
      id: "v69",
      version: "v69",
      date: "Dec 24, 2026",
      title: "6+ Picture Sources & Smart OR Search for Every Sign",
      highlights: [
        "Added Internet Archive (Archive.org) natural history & museum images as Source #6 (free, no key!) — great for tracks, skulls, fossils, eggs, nests, burrows & feathers.",
        "Upgraded Wikimedia Commons to real OR queries (e.g. 'track OR footprint OR trail' instead of requiring ALL words at once!) — unlocking way more photos for every single sign.",
        "Upgraded GBIF to query FOSSIL_SPECIMEN for Fossils, PRESERVED_SPECIMEN for Bones/Skulls, and sign keywords for Tracks, Droppings, Dens, Nests, Sheds, Feathers & Chew Marks — plus honest genus-level fallback when an exact species has zero sign photos yet."
      ]
    },
    {
      id: "v68",
      version: "v68",
      date: "Dec 24, 2026",
      title: "Age Stage Photos & Male vs. Female ID Guides",
      highlights: [
        "Added dedicated 'Subadult / Immature' and 'Young / Chick / Baby' photo tabs alongside Adult, Juvenile, Larva, Pupa, Nymph, Egg, Male & Female across Smart AI ID, Log Sighting & Encyclopedia.",
        "Added a visual 'Age Stages & Male vs. Female (How to Tell)' section in every Encyclopedia entry with live side-by-side Male, Female, Young, Juvenile, Subadult & Adult photo cards (click any card to browse all photos of that stage/sex!) plus offline & AI sexing clues (e.g., Osprey female necklace, Cardinal color, Box Turtle eye color, Monarch scent spots, Gopher Tortoise shell shape, and more)."
      ]
    },
    {
      id: "v67",
      version: "v67",
      date: "Dec 24, 2026",
      title: "Dedicated Photo Galleries for Tracks, Droppings, Dens & All Signs",
      highlights: [
        "Split 'Signs / Sheds' into 12 dedicated amber-accented photo tabs right in Smart AI ID, Log Sighting & Encyclopedia: All Signs, Tracks / Prints, Droppings / Scat, Dens / Burrows, Nests / Lodges, Webs / Cocoons, Sheds / Molts, Feathers / Fur, Bones / Skulls, Chew / Rub Marks, Galls / Leafmines & Fossils (plus Eggs!).",
        "Uses exact iNaturalist Evidence-of-Presence annotations + keyword searches alongside GBIF, Wikipedia, Wikimedia Commons & Openverse/Flickr.",
        "Added one-click 'See Sign Photos' buttons right inside every Encyclopedia Field Signs card to jump straight to real photos of each sign."
      ]
    },
    {
      id: "v65",
      version: "v65",
      date: "Dec 24, 2026",
      title: "Known Color Mutations & Morph Photo Galleries",
      highlights: [
        "Expanded every photo gallery (Smart AI ID, Log Sighting & Encyclopedia) with dedicated tabs for Melanistic, Albino, Leucistic, Piebald / Pied, Erythristic / Red, Axanthic / Blue, Xanthic / Golden, Calico / Chimera / Gynandromorph, Seasonal / Breeding, Hybrid / Subspecies, and Morphs & Mutations!",
        "Searches real tagged iNaturalist observations for each exact mutation alongside GBIF, Wikipedia, Wikimedia Commons & Flickr/Openverse — AND automatically highlights rare mutation photos inside the 'All' strip when known for that species."
      ]
    },
    {
      id: "v64",
      version: "v64",
      date: "Dec 24, 2026",
      title: "Species History Timeline & Color-Coded Theory Archive",
      highlights: [
        "Added a fascinating 'History, Origins & Theories' timeline section to every Encyclopedia page — featuring deep stories like the American Bison's Ice Age migration, 30–60M herd peak, 1800s crash & recovery (plus packs for snakes/cobras, eagles/birds, alligators, sharks, turtles, frogs, butterflies, fire ants, spiders, mammals, dogs/cats, plants & fungi!).",
        "Every unproven claim is explicitly color-coded: Proven Fact, Widely Accepted Theory, Active Debate, Less Accepted Hypothesis, or No Longer Believed (Debunked) — including famous overturned ideas & myths!",
        "Auto-pulls History, Evolution, Fossil & Culture sections from Wikipedia, and upgraded AI dossiers to return rich timelines + mixed-certainty theories."
      ]
    },
    {
      id: "v63",
      version: "v63",
      date: "Dec 24, 2026",
      title: "Instant Full Encyclopedia (No Button Clicking Needed!)",
      highlights: [
        "Every species in the Encyclopedia now loads its FULL multi-section Wikipedia article (Description, Taxonomy, Habitat, Behavior, Vocalizations, Diet, Life Cycle, Conservation, Culture & more), GBIF authorship & common aliases, iNaturalist global counts, Field Signs (tracks, droppings, homes), Pest Status, Legality/Permits, and Captive Care automatically — zero API key or button click needed!",
        "Added a Quick Jump section bar and direct links to Wikipedia, iNaturalist, GBIF, Animal Diversity Web & Encyclopedia of Life.",
        "If you have a saved Gemini key, extra AI theories/look-alikes/call repertoires now enrich in the background automatically."
      ]
    },
    {
      id: "v62",
      version: "v62",
      date: "Dec 24, 2026",
      title: "Strict Species-Verified Real Animal Calls",
      highlights: [
        "Every audio source (iNaturalist, GBIF/Xeno-canto, Wikipedia & Wikimedia Commons) now enforces exact species matching — rejecting higher-taxon (genus/family) clips, unverified Needs-ID guesses, spoken Wikipedia articles, pronunciations, and music/non-animal files.",
        "Added a '✓ Verified' badge on every matched recording and honest empty-state notes when a silent or rare species has no verified audio yet."
      ]
    },
    {
      id: "v61",
      version: "v61",
      date: "Dec 24, 2026",
      title: "Species-Specific First Aid, Pain Relief & Healing-Faster Care",
      highlights: [
        "Split generic safety tips into tailored guides for what each exact species does — including Fire Ants (pustule blister care & healing faster!), Honeybees (barbed stinger scraping), Wasps/Hornets/Yellowjackets (multiple stings & vinegar/cold relief), Velvet Ants, Scorpions, Centipedes vs Millipedes, Black Widow vs Brown Recluse, Chiggers vs Ticks vs Mosquitoes, Jellyfish vs Stingray/Catfish hot-water soaks, Snapping Turtles, Poison Ivy vs Stinging Nettles, Sandspurs/Cacti, and Pit Vipers vs Coral Snakes/Cobras.",
        "Added a dedicated 'How to Help It Heal Faster' section in Encyclopedia safety cards and upgraded AI dossiers to tailor recovery & soothing tips to each species' exact venom or injury mechanism."
      ]
    },
    {
      id: "v60",
      version: "v60",
      date: "Dec 24, 2026",
      title: "Real Wildlife Sound Examples & Call Guides for Every Species",
      highlights: [
        "Play real field recordings directly inside every Encyclopedia page, Smart AI ID card (auto-opened for Sound ID!), and Log Sighting modal from iNaturalist, GBIF / Xeno-canto, Wikipedia, and Wikimedia Commons.",
        "Filter recordings by sound type (Song/Chorus, Call/Contact, Alarm/Warning, Mating/Display, Drumming/Mechanical, Juvenile/Begging) and source — plus automatic pause-others playback.",
        "Added a 'What to Listen For (Every Known Sound)' guide in every Encyclopedia entry (works offline & enriched with full AI call repertoires!)."
      ]
    },
    {
      id: "v59",
      version: "v59",
      date: "Dec 24, 2026",
      title: "5+ Online Picture Sources (GBIF, Wikipedia, Wikimedia & Openverse)",
      highlights: [
        "Added GBIF Occurrence Media (eBird, museums, Pl@ntNet, Observation.org & parks), Wikipedia Article Media Galleries, and Openverse (Flickr, Smithsonian, NYPL & museums) alongside iNaturalist and Wikimedia Commons.",
        "Added clickable Source Filter chips right inside every photo gallery (All, iNaturalist, GBIF, Wikipedia, Wikimedia, Openverse/Flickr) plus automatic Needs-ID fallback for rare stages, morphs & signs.",
        "Added the full multi-source browsable Photo Gallery directly inside every Encyclopedia species page, and expanded Around You photo fallbacks to GBIF & Wikimedia."
      ]
    },
    {
      id: "v58",
      version: "v58",
      date: "Dec 24, 2026",
      title: "Interactive AI Helper (Photo, Video & Sound ID)",
      highlights: [
        "When AI suggestions don't quite match, you can now tell the AI why they don't fit (e.g. wrong color, size, beak shape, pitch, or rhythm) using quick chips or your own words.",
        "The AI excludes the ruled-out guesses, re-checks your exact photo/video/audio with your feedback, and returns brand-new closer matches."
      ]
    },
    {
      id: "v56",
      version: "v56",
      date: "Dec 24, 2026",
      title: "Safety, First Aid, Home Remedies, Uses & Obvious Scrollbars",
      highlights: [
        "Made scrollbars clearly visible and high-contrast everywhere (including horizontal tab bars on phones) so nothing gets missed off-screen.",
        "Every Encyclopedia entry (even offline without an AI key!) now shows Safety Tips, Emergency First Aid (e.g. snakebites, stings, ticks, poison ivy, rabies risk), What NOT to Do, and safe homemade soothing remedies for minor stings/bites.",
        "Added a Uses & Cultural History section covering food/edibility warnings, medicine/science, materials/crafts, and ecological uses — plus full AI-powered details in generated dossiers."
      ]
    },
    {
      id: "v55",
      version: "v55",
      date: "Dec 24, 2026",
      title: "Smarter Peak Activity Now Predictions",
      highlights: [
        "Upgraded Around You → Peak Activity Now to combine confirmed iNaturalist & GBIF nearby records WITH real regional ecological predictions based on live temperature, wind, humidity, rain, daylight/night, and season.",
        "Automatically queries nocturnal/crepuscular, rain-loving, or sun-loving wildlife so Peak Activity Now stays genuinely accurate day or night in any weather!"
      ]
    },
    {
      id: "v54",
      version: "v54",
      date: "Dec 24, 2026",
      title: "Multi-Source Ranges & Migration Maps (iNat + GBIF + OBIS)",
      highlights: [
        "Range maps now combine iNaturalist research-grade heatmaps WITH GBIF global hex density maps (3+ billion eBird, museum, herbarium & survey records) plus OBIS marine counts.",
        "Migration maps now blend seasonal GPS medians from both iNaturalist & GBIF with curved directional migration arcs and core seasonal range halos."
      ]
    },
    {
      id: "v53",
      version: "v53",
      date: "Dec 24, 2026",
      title: "Around You Forecast & Top Photo/AI Layout",
      highlights: [
        "Added the Around You tab — see what wildlife is most common near you right now using live Open-Meteo weather, time of day, month/season, and local iNaturalist observations (no API key needed!).",
        "Moved Photo, Video, Sound & Smart AI Identify to the very top of Log Sighting and stopped the form from auto-scrolling down when attaching or pasting a photo."
      ]
    },
    {
      id: "v52",
      version: "v52",
      date: "Dec 24, 2026",
      title: "Wildlife Sound Recorder & AI Sound ID",
      highlights: [
        "Added a new Call / Sound animal sign condition — record bird songs, frog calls, owl hoots, insects, or mammals right from your microphone (or upload audio).",
        "Added Sound / Call ID inside Smart AI ID powered by multimodal Gemini audio analysis, complete with call type, acoustic notes, and real online reference photos.",
        "Audio recordings save privately to your account & accepted friends and play right on sighting cards and in the fullscreen viewer."
      ]
    },
    {
      id: "v51",
      version: "v51",
      date: "Dec 24, 2026",
      title: "Full Image & Video Support",
      highlights: [
        "Attach short wildlife videos (MP4, WebM, MOV up to 25 MB) right in Log Sighting and Smart AI ID — works across Pixel/Android, iPhone, and desktop.",
        "Videos automatically grab a crisp thumbnail frame for map pins, cards, and Smart AI ID, stream privately to accepted friends, and play inside the fullscreen lightbox."
      ]
    },
    {
      id: "v50",
      version: "v50",
      date: "Dec 24, 2026",
      title: "Easy Share via Text, Email & Device Sheet",
      highlights: [
        "Added a Share WildSpot button in the header and Friends tab with one-tap Text (SMS), Email, native Share sheet, Copy Link, and Copy Full Invite.",
        "Optionally includes your private Friend Code automatically so new people can add you right away."
      ]
    },
    {
      id: "v49",
      version: "v49",
      date: "Dec 24, 2026",
      title: "Selective Group Chats & What's New Log",
      highlights: [
        "Added Selective Groups tab right next to All-Friends Chat Pool — pick exactly which friends are in each group chat, rename groups, and add/remove friends anytime.",
        "Added this What's New Update Log in the header so you can see everything updated since your last visit."
      ]
    },
    {
      id: "v48",
      version: "v48",
      date: "Dec 24, 2026",
      title: "Two Friends Chats: 1-on-1 & All-Friends Pool",
      highlights: [
        "Split Friends-Only Chat into 1-on-1 Direct messages and a live All-Friends Chat Pool to message everyone at once (protected by strict friends-only RLS)."
      ]
    },
    {
      id: "v47",
      version: "v47",
      date: "Dec 24, 2026",
      title: "Click Any Sighting or Map Bubble for Full Info",
      highlights: [
        "Clicking any sighting card, table row, friend card, Collective card, or map pin bubble now opens that species' full Encyclopedia dossier automatically.",
        "Added an Info button right inside map pin popups for both your pins and friends' pins."
      ]
    },
    {
      id: "v46",
      version: "v46",
      date: "Dec 24, 2026",
      title: "Collective Completion % & App-Wide Badges",
      highlights: [
        "Added Collective Taxonomic Completion percentages combining every wild living native species discovered across WildSpot.",
        "Added App-Wide 100% Badges with unique photo-crest SVGs and upcoming locked previews — click any bar or badge to filter the Collective Dex."
      ]
    },
    {
      id: "v44",
      version: "v44",
      date: "Dec 24, 2026",
      title: "Collective Sightings Dex & Pixel / Mobile Fixes",
      highlights: [
        "Added the privacy-safe Collective tab listing every unique species ever spotted on WildSpot (zero usernames, GPS, or notes exposed), including an Unseen by Me filter.",
        "Fixed Pixel / Android Chrome photo attach hangs with faster Image decode fallbacks, safe-area support, and disabled heavy mobile blur."
      ]
    },
    {
      id: "v43",
      version: "v43",
      date: "Dec 24, 2026",
      title: "Starred Sightings (Mine & Friends')",
      highlights: [
        "Star any favorite sighting of yours or your friends' with the golden star button.",
        "Added a dedicated Starred tab in the Dashboard feed (with All / Mine / Friends' filters) and a Starred Only toggle in Friends' Sightings."
      ]
    },
    {
      id: "v41",
      version: "v41",
      date: "Dec 24, 2026",
      title: "Faster Photo Uploads & Cleaner Modals",
      highlights: [
        "Added 4s geocoding timeouts, parallel EXIF + WebP compression, 1 MB EXIF slicing, and stopped stacked modals from double-darkening the screen."
      ]
    },
    {
      id: "v39",
      version: "v39",
      date: "Dec 24, 2026",
      title: "Notification Controls & Specific Wildlife Signs",
      highlights: [
        "Added 3-mode notification settings (Off / In-App Only / In-App + Device, device pop-ups OFF by default).",
        "Expanded animal signs to 20 specific conditions including tracks, trails, droppings, pellets, nests, burrows, webs, hives, and more."
      ]
    }
  ];

  return {
    STORAGE_KEYS,
    DEFAULT_LOCATION,
    CONSERVATION_META,
    CONDITION_OPTIONS,
    VARIANT_MUTATION_OPTIONS,
    TAXON_RANKS,
    PRELOADED_SIGHTINGS,
    LOCAL_SPECIES_DB,
    GLOBAL_SPECIES_COUNTS,
    RANK_FALLBACK_COUNTS,
    CITY_COORDS,
    SIMULATED_NEARBY_POOL,
    APP_UPDATES,
    makeSpeciesIcon,
    getGroupIcon
  };
})();
