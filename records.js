/* ==========================================================================
   WildSpot — Real-Life World Recordholders & Community Species Records Engine
   Contains:
   1. WORLD_RECORDS: 105+ real, verified recordholder species across animals,
      plants & fungi (World, Taxon, and North American records).
   2. SPECIES_TRAIT_DB: 200+ typical adult species measurements (mass, length,
      wingspan, height, speed, bite force, venom potency, sound dB, lifespan,
      dive depth, jump distance) for accurate Community Recordholders.
   3. COMMUNITY_RECORD_SLOTS: 50+ dynamic records computed strictly from the
      species actually discovered in the WildSpot Community!
   ========================================================================== */

window.WILDSPOT_RECORDS = (() => {
  "use strict";

  const RECORD_CATEGORIES = [
    { key: "all", label: "All Records" },
    { key: "speed", label: "Speed" },
    { key: "size_mass", label: "Largest & Heaviest" },
    { key: "length", label: "Longest" },
    { key: "smallest", label: "Smallest & Lightest" },
    { key: "power_venom", label: "Power, Bite & Venom" },
    { key: "senses_bio", label: "Senses & Biology" },
    { key: "lifespan_extremes", label: "Lifespan & Extremes" },
    { key: "plants_fungi", label: "Plants & Fungi" },
    { key: "regional_na", label: "North America" }
  ];

  const SCOPE_META = {
    world: { label: "🌍 World Record", cls: "scope-world" },
    taxon: { label: "🧬 Taxon Record", cls: "scope-taxon" },
    north_america: { label: "🌎 North America", cls: "scope-na" }
  };

  // ---------- 1. REAL-LIFE RECORDHOLDER SPECIES (108 verified records) ----------
  const WORLD_RECORDS = [
    // --- SPEED ---
    { id: "fastest_animal", title: "Fastest Animal on Earth", icon: "⚡", category: "speed", scope: "world",
      speciesName: "Peregrine Falcon", scientificName: "Falco peregrinus", stat: "~240 mph (386 km/h) dive",
      match: { sci: ["falco peregrinus"], common: ["peregrine falcon"] },
      fact: "Clocked over 240 mph in a hunting stoop — the fastest recorded speed of any living organism." },
    { id: "fastest_level_flyer", title: "Fastest Level-Flight Bird", icon: "✈️", category: "speed", scope: "world",
      speciesName: "White-throated Needletail", scientificName: "Hirundapus caudacutus", stat: "~105 mph (169 km/h) level",
      match: { sci: ["hirundapus caudacutus"], common: ["white-throated needletail"] },
      fact: "Often cited as the fastest bird in powered horizontal flight (Mexican Free-tailed Bat rivals it among mammals)." },
    { id: "fastest_bat_mammal_flight", title: "Fastest Flying Mammal", icon: "🦇", category: "speed", scope: "world",
      speciesName: "Mexican Free-tailed Bat", scientificName: "Tadarida brasiliensis", stat: "~99 mph (160 km/h) level",
      match: { sci: ["tadarida brasiliensis"], common: ["mexican free-tailed bat", "brazilian free-tailed bat"] },
      fact: "Radar-tracked horizontal speeds near 100 mph — faster than any other mammal in self-powered flight." },
    { id: "fastest_land_animal", title: "Fastest Land Animal", icon: "🐆", category: "speed", scope: "world",
      speciesName: "Cheetah", scientificName: "Acinonyx jubatus", stat: "~65–75 mph (105–120 km/h)",
      match: { sci: ["acinonyx jubatus"], common: ["cheetah"] },
      fact: "Accelerates from 0 to 60 mph in roughly 3 seconds during short sprints." },
    { id: "fastest_land_na", title: "Fastest Land Animal (North America)", icon: "🦌", category: "speed", scope: "north_america",
      speciesName: "Pronghorn", scientificName: "Antilocapra americana", stat: "~55 mph (88 km/h) sustained",
      match: { sci: ["antilocapra americana"], common: ["pronghorn"] },
      fact: "Can sustain speeds over 35–45 mph for miles — the #2 fastest land mammal on Earth." },
    { id: "fastest_flightless_bird", title: "Fastest Running Bird", icon: "🦤", category: "speed", scope: "world",
      speciesName: "Common Ostrich", scientificName: "Struthio camelus", stat: "~43 mph (70 km/h)",
      match: { sci: ["struthio camelus"], common: ["common ostrich", "ostrich"] },
      fact: "Fastest two-legged runner on Earth with 10–16 ft strides." },
    { id: "fastest_swimmer_fish", title: "Fastest Fish (Burst Speed)", icon: "🐟", category: "speed", scope: "world",
      speciesName: "Black Marlin", scientificName: "Istiompax indica", stat: "~80 mph (129 km/h) est.",
      match: { sci: ["istiompax indica", "makaira indica"], common: ["black marlin"] },
      fact: "Top recorded burst estimate in billfish; Sailfish is a close co-contender (~68 mph)." },
    { id: "fastest_sailfish", title: "Fastest Ocean Acrobat (Billfish)", icon: "⛵", category: "speed", scope: "taxon",
      speciesName: "Atlantic / Indo-Pacific Sailfish", scientificName: "Istiophorus platypterus", stat: "~68 mph (110 km/h) est.",
      match: { sci: ["istiophorus platypterus", "istiophorus albicans"], common: ["sailfish", "atlantic sailfish"] },
      fact: "Uses its huge dorsal sail to corral baitfish before high-speed slashes." },
    { id: "fastest_shark", title: "Fastest Shark", icon: "🦈", category: "speed", scope: "world",
      speciesName: "Shortfin Mako Shark", scientificName: "Isurus oxyrinchus", stat: "~45 mph (74 km/h) burst",
      match: { sci: ["isurus oxyrinchus"], common: ["shortfin mako", "mako shark"] },
      fact: "Warm-blooded regional endothermy lets it leap over 20 ft clear out of the water." },
    { id: "fastest_marine_mammal", title: "Fastest Marine Mammal", icon: "🐋", category: "speed", scope: "world",
      speciesName: "Orca (Killer Whale)", scientificName: "Orcinus orca", stat: "~35 mph (56 km/h)",
      match: { sci: ["orcinus orca"], common: ["orca", "killer whale"] },
      fact: "Apex dolphin capable of sustained high-speed pursuit across open oceans." },
    { id: "fastest_reptile_land", title: "Fastest Running Reptile", icon: "🦎", category: "speed", scope: "world",
      speciesName: "Spiny-tailed Iguana", scientificName: "Ctenosaura similis", stat: "~21.7 mph (34.9 km/h)",
      match: { sci: ["ctenosaura similis"], common: ["black spiny-tailed iguana", "spiny-tailed iguana"] },
      fact: "Officially timed as the world's fastest-running lizard (many Ctenosaura species reach 20+ mph)." },
    { id: "fastest_snake", title: "Fastest Snake", icon: "🐍", category: "speed", scope: "world",
      speciesName: "Black Mamba", scientificName: "Dendroaspis polylepis", stat: "~12 mph (20 km/h)",
      match: { sci: ["dendroaspis polylepis"], common: ["black mamba"] },
      fact: "Also delivers one of the fastest-acting neurotoxic venoms of any terrestrial snake." },
    { id: "fastest_turtle_swim", title: "Fastest Swimming Turtle", icon: "🐢", category: "speed", scope: "world",
      speciesName: "Leatherback Sea Turtle", scientificName: "Dermochelys coriacea", stat: "~22 mph (35 km/h) burst",
      match: { sci: ["dermochelys coriacea"], common: ["leatherback sea turtle", "leatherback"] },
      fact: "Also the heaviest living turtle AND deepest-diving reptile on Earth." },
    { id: "fastest_insect_fly", title: "Fastest Flying Insect", icon: "🦟", category: "speed", scope: "world",
      speciesName: "Australian Dragonfly", scientificName: "Austrophlebia costalis", stat: "~36 mph (58 km/h)",
      match: { sci: ["austrophlebia costalis"], common: ["southern giant darner"] },
      fact: "Dragonflies can hover, fly backwards, and intercept prey in mid-air with 95%+ success." },
    { id: "fastest_wingbeat", title: "Fastest Wingbeat (Vertebrate)", icon: "🪽", category: "speed", scope: "world",
      speciesName: "Horned Sungem / Bee Hummingbird", scientificName: "Heliactin bilophus", stat: "~90 beats/sec",
      match: { sci: ["heliactin bilophus", "mellisuga helenae"], common: ["horned sungem", "bee hummingbird"] },
      fact: "Smallest birds beat their wings in a figure-8 up to 80–90 times per second." },
    { id: "fastest_running_insect", title: "Fastest Running Insect (Relative)", icon: "🪲", category: "speed", scope: "world",
      speciesName: "Australian Tiger Beetle", scientificName: "Rivacindela hudsoni", stat: "~120 body lengths/sec",
      match: { sci: ["rivacindela hudsoni", "cicindela hudsoni"], common: ["australian tiger beetle"] },
      fact: "Runs so fast its eyes temporarily lose sight of prey, forcing quick stop-and-look bursts." },
    { id: "fastest_strike_animal", title: "Fastest Punch / Strike in Nature", icon: "🥊", category: "speed", scope: "world",
      speciesName: "Peacock Mantis Shrimp", scientificName: "Odontodactylus scyllarus", stat: "~50 mph strike / 10,400 G",
      match: { sci: ["odontodactylus scyllarus"], common: ["peacock mantis shrimp", "mantis shrimp"] },
      fact: "Accelerates like a .22 caliber bullet, boiling water into light-flashing cavitation bubbles." },
    { id: "fastest_spider_run", title: "Fastest Spider (Relative Speed)", icon: "🕷️", category: "speed", scope: "world",
      speciesName: "Giant House Spider", scientificName: "Eratigena atrica", stat: "~1.7 ft/s (~33 body lengths/s)",
      match: { sci: ["eratigena atrica", "tegenaria atrica"], common: ["giant house spider"] },
      fact: "Fastest-sprinting spider measured per second across short distances." },
    { id: "fastest_jaw_snap", title: "Fastest Animal Movement (Snap)", icon: "🐜", category: "speed", scope: "world",
      speciesName: "Dracula Ant", scientificName: "Mystrium camillae", stat: "~200 mph (320 km/h) snap",
      match: { sci: ["mystrium camillae"], common: ["dracula ant"] },
      fact: "Snaps its mandibles like a human finger snap in 0.000015 seconds — fastest measured animal movement." },
    { id: "fastest_plant_move", title: "Fastest Moving Plant", icon: "🌿", category: "speed", scope: "world", kingdom: "plantae",
      speciesName: "Venus Flytrap", scientificName: "Dionaea muscipula", stat: "~0.1 sec snap",
      match: { sci: ["dionaea muscipula"], common: ["venus flytrap"] },
      fact: "Counts two trigger-hair touches within 20 seconds before slamming shut (native only to the Carolinas!)." },

    // --- LARGEST & HEAVIEST ---
    { id: "heaviest_animal", title: "Largest & Heaviest Animal Ever", icon: "🐋", category: "size_mass", scope: "world",
      speciesName: "Blue Whale", scientificName: "Balaenoptera musculus", stat: "up to 330,000+ lb (150+ t)",
      match: { sci: ["balaenoptera musculus"], common: ["blue whale"] },
      fact: "Believed to be the largest animal known to have ever lived, with a heart weighing ~400 lb." },
    { id: "heaviest_land_animal", title: "Largest Land Animal", icon: "🐘", category: "size_mass", scope: "world",
      speciesName: "African Bush Elephant", scientificName: "Loxodonta africana", stat: "up to 13,000–24,000 lb",
      match: { sci: ["loxodonta africana"], common: ["african bush elephant", "african savanna elephant"] },
      fact: "Largest living terrestrial mammal, reaching up to 13 ft tall at the shoulder." },
    { id: "tallest_animal", title: "Tallest Land Animal", icon: "🦒", category: "size_mass", scope: "world",
      speciesName: "Giraffe", scientificName: "Giraffa camelopardalis", stat: "up to 18–19 ft (5.8 m)",
      match: { sci: ["giraffa camelopardalis", "giraffa"], common: ["giraffe"] },
      fact: "Requires the highest resting blood pressure of any mammal to pump blood up its 6 ft neck." },
    { id: "heaviest_bird", title: "Heaviest Living Bird", icon: "🦤", category: "size_mass", scope: "world",
      speciesName: "Common Ostrich", scientificName: "Struthio camelus", stat: "up to 345 lb (156 kg)",
      match: { sci: ["struthio camelus"], common: ["common ostrich", "ostrich"] },
      fact: "Also lays the largest single cell (egg) of any living land animal." },
    { id: "heaviest_flying_bird", title: "Heaviest Flying Bird (Contender)", icon: "🦢", category: "size_mass", scope: "world",
      speciesName: "Kori Bustard", scientificName: "Ardeotis kori", stat: "up to 42 lb (19 kg)",
      match: { sci: ["ardeotis kori"], common: ["kori bustard"] },
      fact: "Co-holds the record for heaviest flying bird with the Great Bustard & Mute Swan." },
    { id: "largest_bird_wingspan", title: "Largest Bird Wingspan", icon: "🦅", category: "size_mass", scope: "world",
      speciesName: "Wandering Albatross", scientificName: "Diomedea exulans", stat: "up to 11.5–12.1 ft (3.7 m)",
      match: { sci: ["diomedea exulans"], common: ["wandering albatross"] },
      fact: "Can glide for hours and fly thousands of miles across oceans without flapping." },
    { id: "largest_eagle_raptor", title: "Heaviest Living Eagle", icon: "🦅", category: "size_mass", scope: "world",
      speciesName: "Steller's Sea Eagle", scientificName: "Haliaeetus pelagicus", stat: "up to 20 lb (9 kg)",
      match: { sci: ["haliaeetus pelagicus"], common: ["steller's sea eagle", "stellers sea eagle"] },
      fact: "Shares top eagle honors with the Harpy Eagle and Philippine Eagle." },
    { id: "largest_owl", title: "Largest Owl by Length / Mass", icon: "🦉", category: "size_mass", scope: "world",
      speciesName: "Blakiston's Fish Owl", scientificName: "Bubo blakistoni", stat: "up to 10 lb / 6 ft span",
      match: { sci: ["bubo blakistoni", "ketupa blakistoni"], common: ["blakiston's fish owl"] },
      fact: "Largest living owl species; the Eurasian Eagle-Owl is a close runner-up." },
    { id: "heaviest_reptile", title: "Largest & Heaviest Living Reptile", icon: "🐊", category: "size_mass", scope: "world",
      speciesName: "Saltwater Crocodile", scientificName: "Crocodylus porosus", stat: "up to 2,200+ lb / 20+ ft",
      match: { sci: ["crocodylus porosus"], common: ["saltwater crocodile"] },
      fact: "Also holds the strongest measured living animal bite force (3,700 PSI)." },
    { id: "heaviest_snake", title: "Heaviest Snake on Earth", icon: "🐍", category: "size_mass", scope: "world",
      speciesName: "Green Anaconda", scientificName: "Eunectes murinus", stat: "up to 550 lb (250 kg)",
      match: { sci: ["eunectes murinus"], common: ["green anaconda"] },
      fact: "Far bulkier and heavier than the longer Reticulated Python." },
    { id: "largest_lizard", title: "Largest & Heaviest Lizard", icon: "🦎", category: "size_mass", scope: "world",
      speciesName: "Komodo Dragon", scientificName: "Varanus komodoensis", stat: "up to 150–200+ lb / 10 ft",
      match: { sci: ["varanus komodoensis"], common: ["komodo dragon"] },
      fact: "Apex venomous monitor lizard of Indonesia capable of taking down deer and buffalo." },
    { id: "heaviest_turtle", title: "Heaviest Living Turtle", icon: "🐢", category: "size_mass", scope: "world",
      speciesName: "Leatherback Sea Turtle", scientificName: "Dermochelys coriacea", stat: "up to 2,000 lb (916 kg)",
      match: { sci: ["dermochelys coriacea"], common: ["leatherback sea turtle", "leatherback"] },
      fact: "Has a leathery carapace instead of a bony shell, allowing dives past 4,000 ft." },
    { id: "heaviest_tortoise", title: "Largest Living Tortoise", icon: "🐢", category: "size_mass", scope: "world",
      speciesName: "Galápagos Giant Tortoise", scientificName: "Chelonoidis niger", stat: "up to 919 lb (417 kg)",
      match: { sci: ["chelonoidis niger", "chelonoidis nigra"], common: ["galapagos tortoise", "galápagos giant tortoise"] },
      fact: "Can live over 150 years and survive months without food or water." },
    { id: "heaviest_frog", title: "Largest & Heaviest Frog", icon: "🐸", category: "size_mass", scope: "world",
      speciesName: "Goliath Frog", scientificName: "Conraua goliath", stat: "up to 7.2 lb (3.3 kg)",
      match: { sci: ["conraua goliath"], common: ["goliath frog"] },
      fact: "Builds stone rock nests in African river rapids and can leap nearly 10 ft." },
    { id: "largest_amphibian", title: "Largest Living Amphibian", icon: "🦎", category: "size_mass", scope: "world",
      speciesName: "Chinese / South China Giant Salamander", scientificName: "Andrias davidianus", stat: "up to 5.9 ft / 110 lb",
      match: { sci: ["andrias davidianus", "andrias sligoi"], common: ["chinese giant salamander", "south china giant salamander"] },
      fact: "Critically endangered fully aquatic giant that breathes largely through its skin." },
    { id: "largest_fish", title: "Largest Living Fish", icon: "🦈", category: "size_mass", scope: "world",
      speciesName: "Whale Shark", scientificName: "Rhincodon typus", stat: "up to 40+ ft / 47,000 lb",
      match: { sci: ["rhincodon typus"], common: ["whale shark"] },
      fact: "Gentle filter-feeding shark with unique spot patterns like human fingerprints." },
    { id: "heaviest_bony_fish", title: "Heaviest Bony Fish", icon: "🐟", category: "size_mass", scope: "world",
      speciesName: "Bump-head / Ocean Sunfish", scientificName: "Mola alexandrini", stat: "up to 6,050 lb (2,744 kg)",
      match: { sci: ["mola alexandrini", "mola mola"], common: ["ocean sunfish", "southern sunfish", "mola mola"] },
      fact: "Females produce up to 300 million eggs at once — the most of any vertebrate." },
    { id: "largest_ray", title: "Largest Living Ray", icon: "🦈", category: "size_mass", scope: "world",
      speciesName: "Giant Oceanic Manta Ray", scientificName: "Mobula birostris", stat: "up to 23–29 ft disc width",
      match: { sci: ["mobula birostris", "manta birostris"], common: ["giant oceanic manta ray", "manta ray"] },
      fact: "Has the largest brain-to-body ratio of any cold-blooded fish." },
    { id: "largest_invertebrate", title: "Heaviest Living Invertebrate", icon: "🦑", category: "size_mass", scope: "world",
      speciesName: "Colossal Squid", scientificName: "Mesonychoteuthis hamiltoni", stat: "up to 1,090+ lb (495 kg)",
      match: { sci: ["mesonychoteuthis hamiltoni"], common: ["colossal squid"] },
      fact: "Also possesses the largest known eyes of any animal (~11 inches across)." },
    { id: "largest_arthropod_span", title: "Largest Arthropod Leg Span", icon: "🦀", category: "size_mass", scope: "world",
      speciesName: "Japanese Spider Crab", scientificName: "Macrocheira kaempferi", stat: "up to 12.5 ft (3.8 m) span",
      match: { sci: ["macrocheira kaempferi"], common: ["japanese spider crab"] },
      fact: "Deep-sea crustacean that can live up to 100 years." },
    { id: "heaviest_crustacean", title: "Heaviest Living Crustacean", icon: "🦞", category: "size_mass", scope: "world",
      speciesName: "American Lobster", scientificName: "Homarus americanus", stat: "up to 44 lb (20 kg) record",
      match: { sci: ["homarus americanus"], common: ["american lobster"] },
      fact: "Exhibits negligible senescence and keeps growing throughout its life." },
    { id: "heaviest_insect", title: "Heaviest Adult Insect", icon: "🪲", category: "size_mass", scope: "world",
      speciesName: "Giant Weta", scientificName: "Deinacrida heteracantha", stat: "up to 2.5 oz (71 g)",
      match: { sci: ["deinacrida heteracantha"], common: ["giant weta", "little barrier giant weta"] },
      fact: "Heavier than a house mouse — adult Goliath Beetles rival it in mass." },
    { id: "heaviest_beetle", title: "Heaviest Beetle (Larva / Adult)", icon: "🪲", category: "size_mass", scope: "world",
      speciesName: "Goliath Beetle", scientificName: "Goliathus goliatus", stat: "up to 3.5 oz (100 g) larva",
      match: { sci: ["goliathus goliatus", "goliathus regius"], common: ["goliath beetle"] },
      fact: "One of Earth's heaviest insects with dramatic winged bulk." },
    { id: "largest_spider", title: "Largest Spider by Mass", icon: "🕷️", category: "size_mass", scope: "world",
      speciesName: "Goliath Birdeater", scientificName: "Theraphosa blondi", stat: "up to 6.2 oz (175 g) / 11 in",
      match: { sci: ["theraphosa blondi"], common: ["goliath birdeater"] },
      fact: "Heavy enough to produce audible footsteps on dry rainforest leaves." },
    { id: "largest_butterfly_span", title: "Largest Butterfly Wingspan", icon: "🦋", category: "size_mass", scope: "world",
      speciesName: "Queen Alexandra's Birdwing", scientificName: "Ornithoptera alexandrae", stat: "up to 11 in (28 cm) span",
      match: { sci: ["ornithoptera alexandrae"], common: ["queen alexandra's birdwing"] },
      fact: "World's largest butterfly — found only in a small rainforest area of Papua New Guinea." },
    { id: "largest_moth_area", title: "Largest Moth Wing Area", icon: "🦋", category: "size_mass", scope: "world",
      speciesName: "Atlas Moth", scientificName: "Attacus atlas", stat: "up to 25 sq in wing area",
      match: { sci: ["attacus atlas"], common: ["atlas moth"] },
      fact: "Adults have no mouthparts and survive purely on stored larval energy." },
    { id: "largest_rodent", title: "Largest Living Rodent", icon: "🐹", category: "size_mass", scope: "world",
      speciesName: "Capybara", scientificName: "Hydrochoerus hydrochaeris", stat: "up to 145 lb (66 kg)",
      match: { sci: ["hydrochoerus hydrochaeris"], common: ["capybara"] },
      fact: "Semi-aquatic social South American rodent with webbed feet." },
    { id: "largest_carnivore_land", title: "Largest Land Carnivore", icon: "🐻‍❄️", category: "size_mass", scope: "world",
      speciesName: "Polar Bear", scientificName: "Ursus maritimus", stat: "up to 1,700+ lb (800 kg)",
      match: { sci: ["ursus maritimus"], common: ["polar bear"] },
      fact: "Shares top land carnivore mass with the Kodiak Brown Bear." },
    { id: "largest_cat", title: "Largest Wild Cat", icon: "🐯", category: "size_mass", scope: "world",
      speciesName: "Tiger (Siberian / Bengal)", scientificName: "Panthera tigris", stat: "up to 660+ lb (300 kg)",
      match: { sci: ["panthera tigris"], common: ["tiger", "siberian tiger", "bengal tiger"] },
      fact: "Largest living felid; every tiger has a completely unique stripe pattern." },
    { id: "largest_marsupial", title: "Largest Living Marsupial", icon: "🦘", category: "size_mass", scope: "world",
      speciesName: "Red Kangaroo", scientificName: "Osphranter rufus", stat: "up to 200 lb (90 kg)",
      match: { sci: ["osphranter rufus", "macropus rufus"], common: ["red kangaroo"] },
      fact: "Cruises at 35 mph using elastic Achilles tendons to recycle hop energy." },
    { id: "largest_primate", title: "Largest Living Primate", icon: "🦍", category: "size_mass", scope: "world",
      speciesName: "Eastern Gorilla", scientificName: "Gorilla beringei", stat: "up to 485 lb (220 kg)",
      match: { sci: ["gorilla beringei"], common: ["eastern gorilla", "mountain gorilla"] },
      fact: "Gentle herbivorous giant sharing ~98% of DNA with humans." },
    { id: "largest_pinniped", title: "Largest Seal (Pinniped)", icon: "🦭", category: "size_mass", scope: "world",
      speciesName: "Southern Elephant Seal", scientificName: "Mirounga leonina", stat: "up to 8,800 lb (4,000 kg)",
      match: { sci: ["mirounga leonina"], common: ["southern elephant seal"] },
      fact: "Bulls outweigh a full-size SUV and dive past 7,800 ft deep." },
    { id: "heaviest_mollusk_bivalve", title: "Largest Living Bivalve Mollusk", icon: "🐚", category: "size_mass", scope: "world",
      speciesName: "Giant Clam", scientificName: "Tridacna gigas", stat: "up to 440+ lb (200 kg)",
      match: { sci: ["tridacna gigas"], common: ["giant clam"] },
      fact: "Lives over 100 years in coral reefs powered partly by symbiotic algae." },

    // --- LENGTH ---
    { id: "longest_animal", title: "Longest Recorded Animal", icon: "📏", category: "length", scope: "world",
      speciesName: "Bootlace Worm", scientificName: "Lineus longissimus", stat: "up to 180 ft (55 m)",
      match: { sci: ["lineus longissimus"], common: ["bootlace worm"] },
      fact: "A ribbon worm even longer than the Lion's Mane Jellyfish (120 ft) and Blue Whale (~100 ft)." },
    { id: "longest_jellyfish", title: "Longest Jellyfish Tentacles", icon: "🪼", category: "length", scope: "world",
      speciesName: "Lion's Mane Jellyfish", scientificName: "Cyanea capillata", stat: "up to 120 ft (36.5 m)",
      match: { sci: ["cyanea capillata"], common: ["lion's mane jellyfish", "lions mane jellyfish"] },
      fact: "Trails over a thousand stinging tentacles longer than a blue whale." },
    { id: "longest_snake", title: "Longest Snake on Earth", icon: "🐍", category: "length", scope: "world",
      speciesName: "Reticulated Python", scientificName: "Malayopython reticulatus", stat: "up to 23–32 ft (10 m)",
      match: { sci: ["malayopython reticulatus", "python reticulatus"], common: ["reticulated python"] },
      fact: "Verified longest living reptile by body length." },
    { id: "longest_venomous_snake", title: "Longest Venomous Snake", icon: "🐍", category: "length", scope: "world",
      speciesName: "King Cobra", scientificName: "Ophiophagus hannah", stat: "up to 18.5 ft (5.6 m)",
      match: { sci: ["ophiophagus hannah"], common: ["king cobra"] },
      fact: "Can raise a third of its body upright to look a standing human in the eye — and builds nests!" },
    { id: "longest_insect", title: "Longest Living Insect", icon: "🦗", category: "length", scope: "world",
      speciesName: "Giant Stick Insect", scientificName: "Phryganistria chinensis", stat: "up to 24.6 in (62.4 cm)",
      match: { sci: ["phryganistria chinensis", "phobaeticus chani"], common: ["chan's megastick", "giant stick insect"] },
      fact: "Body and legs span over two feet long, camouflaged like a forest twig." },
    { id: "longest_migration", title: "Longest Animal Migration", icon: "🧭", category: "length", scope: "world",
      speciesName: "Arctic Tern", scientificName: "Sterna paradisaea", stat: "~44,000+ mi/year round-trip",
      match: { sci: ["sterna paradisaea"], common: ["arctic tern"] },
      fact: "Sees two summers every year flying from the Arctic to Antarctica and back." },
    { id: "longest_insect_migration", title: "Longest Multi-Gen Insect Migration", icon: "🦋", category: "length", scope: "world",
      speciesName: "Monarch Butterfly", scientificName: "Danaus plexippus", stat: "~3,000 mi (4,800 km)",
      match: { sci: ["danaus plexippus"], common: ["monarch butterfly", "monarch"] },
      fact: "Flies from Canada/US to central Mexico overwintering mountains across multiple generations." },
    { id: "longest_tooth_tusk", title: "Longest Tooth / Tusk (Relative)", icon: "🦷", category: "length", scope: "world",
      speciesName: "Narwhal", scientificName: "Monodon monoceros", stat: "up to 10 ft (3 m) spiral tusk",
      match: { sci: ["monodon monoceros"], common: ["narwhal"] },
      fact: "The 'unicorn horn' is actually a spiral canine tooth packed with 10 million nerve endings." },
    { id: "longest_bird_tail", title: "Longest Tail Feathers (Relative)", icon: "🦚", category: "length", scope: "world",
      speciesName: "Long-tailed Widowbird / Peacock", scientificName: "Euplectes progne", stat: "up to 20 in on 8 in body",
      match: { sci: ["euplectes progne"], common: ["long-tailed widowbird"] },
      fact: "Males grow trailing tail plumes over twice their body length each breeding season." },
    { id: "longest_horns", title: "Largest Horn Spread", icon: "🐃", category: "length", scope: "world",
      speciesName: "Wild Water Buffalo", scientificName: "Bubalus arnee", stat: "up to 6.5 ft (2 m) span",
      match: { sci: ["bubalus arnee"], common: ["wild water buffalo"] },
      fact: "Broadest sweeping horn arc of any living mammal." },
    { id: "longest_antlers", title: "Largest Antlers", icon: "🫎", category: "length", scope: "world",
      speciesName: "Moose", scientificName: "Alces alces", stat: "up to 6 ft / 77 lb shed yearly",
      match: { sci: ["alces alces"], common: ["moose"] },
      fact: "Fastest-growing bone tissue in nature — up to an inch per day in summer." },

    // --- SMALLEST & LIGHTEST ---
    { id: "smallest_bird", title: "Smallest & Lightest Bird", icon: "🪶", category: "smallest", scope: "world",
      speciesName: "Bee Hummingbird", scientificName: "Mellisuga helenae", stat: "~0.07 oz (1.95 g) / 2.2 in",
      match: { sci: ["mellisuga helenae"], common: ["bee hummingbird"] },
      fact: "Weighs less than a US penny and lays eggs the size of peas." },
    { id: "smallest_mammal_mass", title: "Lightest Mammal on Earth", icon: "🐭", category: "smallest", scope: "world",
      speciesName: "Etruscan Shrew", scientificName: "Suncus etruscus", stat: "~0.06 oz (1.8 g)",
      match: { sci: ["suncus etruscus"], common: ["etruscan shrew"] },
      fact: "Heart beats over 1,500 times per minute — fastest heartbeat of any mammal." },
    { id: "smallest_mammal_length", title: "Smallest Mammal by Skull/Length", icon: "🦇", category: "smallest", scope: "world",
      speciesName: "Bumblebee Bat", scientificName: "Craseonycteris thonglongyai", stat: "~1.1 in (29 mm) / 2 g",
      match: { sci: ["craseonycteris thonglongyai"], common: ["bumblebee bat", "kitti's hog-nosed bat"] },
      fact: "Tiny cave-roosting bat roughly the size of a large bumblebee." },
    { id: "smallest_reptile", title: "Smallest Known Reptile", icon: "🦎", category: "smallest", scope: "world",
      speciesName: "Nano-chameleon", scientificName: "Brookesia nana", stat: "~0.85 in (21.6 mm) total",
      match: { sci: ["brookesia nana"], common: ["nano-chameleon", "brookesia nana"] },
      fact: "Fits effortlessly on the tip of a human fingernail!" },
    { id: "smallest_snake", title: "Smallest Snake on Earth", icon: "🐍", category: "smallest", scope: "world",
      speciesName: "Barbados Threadsnake", scientificName: "Tetracheilostoma carlae", stat: "~4 in (10 cm) / spaghetti-thin",
      match: { sci: ["tetracheilostoma carlae"], common: ["barbados threadsnake"] },
      fact: "Coils easily on a single US quarter." },
    { id: "smallest_frog", title: "Smallest Frog & Vertebrate", icon: "🐸", category: "smallest", scope: "world",
      speciesName: "Paedophryne amauensis", scientificName: "Paedophryne amauensis", stat: "~0.30 in (7.7 mm)",
      match: { sci: ["paedophryne amauensis", "brachycephalus pulex"], common: ["paedophryne amauensis", "brazilian flea toad"] },
      fact: "Smaller than a housefly; shares tiniest vertebrate honors with the Brazilian Flea Toad." },
    { id: "smallest_insect", title: "Smallest Known Insect", icon: "🦟", category: "smallest", scope: "world",
      speciesName: "Tinkerbell Fairyfly", scientificName: "Dicopomorpha echmepterygis", stat: "~0.005 in (0.14 mm)",
      match: { sci: ["dicopomorpha echmepterygis", "kikiki huna"], common: ["fairyfly", "tinkerbell fairyfly"] },
      fact: "Smaller than a single-celled amoeba — tinier than the period at the end of this sentence." },
    { id: "smallest_fish", title: "Smallest Fish (Adult)", icon: "🐠", category: "smallest", scope: "world",
      speciesName: "Paedocypris / Photocorynus", scientificName: "Paedocypris progenetica", stat: "~0.31 in (7.9 mm)",
      match: { sci: ["paedocypris progenetica", "photocorynus spiniceps"], common: ["paedocypris"] },
      fact: "Lives in acidic peat swamps in Sumatra and Indonesia." },
    { id: "smallest_shark", title: "Smallest Shark", icon: "🦈", category: "smallest", scope: "world",
      speciesName: "Dwarf Lanternshark", scientificName: "Etmopterus perryi", stat: "~8 in (20 cm)",
      match: { sci: ["etmopterus perryi"], common: ["dwarf lanternshark"] },
      fact: "Deep-sea glowing shark small enough to hold in one palm." },
    { id: "smallest_spider", title: "Smallest Known Spider", icon: "🕷️", category: "smallest", scope: "world",
      speciesName: "Patu digua", scientificName: "Patu digua", stat: "~0.015 in (0.37 mm)",
      match: { sci: ["patu digua"], common: ["patu digua"] },
      fact: "Roughly the size of the tip of a sharp pencil." },
    { id: "smallest_turtle", title: "Smallest Turtle / Tortoise", icon: "🐢", category: "smallest", scope: "world",
      speciesName: "Speckled Padloper Tortoise", scientificName: "Chersobius signatus", stat: "~3–4 in (8–10 cm)",
      match: { sci: ["chersobius signatus", "homopus signatus"], common: ["speckled padloper", "speckled cape tortoise"] },
      fact: "Weighs only 3–5 oz and squeezes into narrow rocky crevices." },

    // --- POWER, BITE & VENOM ---
    { id: "strongest_bite", title: "Strongest Measured Bite Force", icon: "🦷", category: "power_venom", scope: "world",
      speciesName: "Saltwater Crocodile", scientificName: "Crocodylus porosus", stat: "3,700 PSI",
      match: { sci: ["crocodylus porosus"], common: ["saltwater crocodile"] },
      fact: "More than 20× stronger than an average human bite (~160 PSI)." },
    { id: "strongest_bite_mammal", title: "Strongest Mammal Bite Force", icon: "🦛", category: "power_venom", scope: "world",
      speciesName: "Hippopotamus", scientificName: "Hippopotamus amphibius", stat: "~1,800 PSI",
      match: { sci: ["hippopotamus amphibius"], common: ["hippopotamus", "hippo"] },
      fact: "Opens its jaws nearly 150° — widest gape of any terrestrial mammal." },
    { id: "strongest_bite_cat", title: "Strongest Big Cat Bite", icon: "🐆", category: "power_venom", scope: "taxon",
      speciesName: "Jaguar", scientificName: "Panthera onca", stat: "~1,500 PSI",
      match: { sci: ["panthera onca"], common: ["jaguar"] },
      fact: "Only big cat that routinely pierces straight through turtle shells and skulls." },
    { id: "strongest_animal_relative", title: "Strongest Animal (Relative to Weight)", icon: "🪲", category: "power_venom", scope: "world",
      speciesName: "Horned Dung Beetle", scientificName: "Onthophagus taurus", stat: "pulls 1,141× its body weight",
      match: { sci: ["onthophagus taurus"], common: ["horned dung beetle", "taurus scarab"] },
      fact: "Equivalent to a human dragging six double-decker buses full of people." },
    { id: "loudest_animal", title: "Loudest Living Animal", icon: "🔊", category: "power_venom", scope: "world",
      speciesName: "Sperm Whale", scientificName: "Physeter macrocephalus", stat: "up to 230 dB underwater clicks",
      match: { sci: ["physeter macrocephalus"], common: ["sperm whale"] },
      fact: "Echolocation clicks carry hundreds of miles — Blue Whales are loudest sustained callers (188 dB)." },
    { id: "loudest_land_mammal", title: "Loudest Land Animal", icon: "🐒", category: "power_venom", scope: "world",
      speciesName: "Howler Monkey", scientificName: "Alouatta palliata", stat: "~140 dB (heard 3 mi away)",
      match: { sci: ["alouatta", "alouatta palliata", "alouatta seniculus"], common: ["howler monkey"] },
      fact: "Amplifies its voice using an oversized hollow hyoid bone in its throat." },
    { id: "loudest_bird", title: "Loudest Bird Call", icon: "📢", category: "power_venom", scope: "world",
      speciesName: "White Bellbird", scientificName: "Procnias albus", stat: "up to 125.4 dB",
      match: { sci: ["procnias albus"], common: ["white bellbird"] },
      fact: "Louder than a rock concert or chainsaw — even when singing right beside its mate!" },
    { id: "loudest_insect", title: "Loudest Insect", icon: "🦗", category: "power_venom", scope: "world",
      speciesName: "African Cicada", scientificName: "Brevisana brevis", stat: "up to 106.7 dB at 50 cm",
      match: { sci: ["brevisana brevis"], common: ["african cicada"] },
      fact: "Buckling abdominal membranes act like miniature resonant drumheads." },
    { id: "most_venomous_snake", title: "Most Venomous Land Snake (LD50)", icon: "☠️", category: "power_venom", scope: "world",
      speciesName: "Inland Taipan", scientificName: "Oxyuranus microlepidotus", stat: "0.025 mg/kg LD50",
      match: { sci: ["oxyuranus microlepidotus"], common: ["inland taipan", "fierce snake"] },
      fact: "Single bite holds enough venom toxicity to theoretically harm ~100 adult humans, though bites are extremely rare." },
    { id: "most_venomous_marine", title: "Most Venomous Marine Animal", icon: "🪼", category: "power_venom", scope: "world",
      speciesName: "Australian Box Jellyfish", scientificName: "Chironex fleckeri", stat: "cardiotoxic rapid-acting",
      match: { sci: ["chironex fleckeri"], common: ["box jellyfish", "sea wasp"] },
      fact: "Armed with millions of microscopic spring-loaded nematocyst harpoons." },
    { id: "most_poisonous_frog", title: "Most Poisonous Vertebrate", icon: "🐸", category: "power_venom", scope: "world",
      speciesName: "Golden Poison Frog", scientificName: "Phyllobates terribilis", stat: "~1 mg batrachotoxin",
      match: { sci: ["phyllobates terribilis"], common: ["golden poison frog", "golden poison dart frog"] },
      fact: "Gets its lethal skin toxins from eating wild rainforest beetles and ants." },
    { id: "most_venomous_spider", title: "Most Venomous Spider (Medically)", icon: "🕷️", category: "power_venom", scope: "world",
      speciesName: "Sydney Funnel-web Spider", scientificName: "Atrax robustus", stat: "potent primate neurotoxin",
      match: { sci: ["atrax robustus"], common: ["sydney funnel-web spider"] },
      fact: "Co-ranked with Brazilian Wandering Spiders for medical severity (antivenom introduced in 1981)." },
    { id: "most_painful_sting", title: "Most Painful Insect Sting", icon: "🐜", category: "power_venom", scope: "world",
      speciesName: "Bullet Ant", scientificName: "Paraponera clavata", stat: "Schmidt Pain Index: 4.0+",
      match: { sci: ["paraponera clavata"], common: ["bullet ant"] },
      fact: "Throbbing pain compared to being shot can last up to 24 hours." },
    { id: "most_electric", title: "Strongest Electric Shock", icon: "⚡", category: "power_venom", scope: "world",
      speciesName: "Electric Eel", scientificName: "Electrophorus voltai", stat: "up to 860 volts",
      match: { sci: ["electrophorus voltai", "electrophorus electricus"], common: ["electric eel"] },
      fact: "Generates power using thousands of specialized muscle cells acting like living batteries." },
    { id: "best_jumper_relative", title: "Best Jumper (Relative to Body Size)", icon: "🦘", category: "power_venom", scope: "world",
      speciesName: "Froghopper / Spittlebug", scientificName: "Philaenus spumarius", stat: "jumps 115× body length (400 G)",
      match: { sci: ["philaenus spumarius"], common: ["meadow froghopper", "spittlebug"] },
      fact: "Stores catapult energy in elastic protein pads to out-jump fleas relative to mass." },
    { id: "longest_fangs", title: "Longest Fangs of Any Snake", icon: "🐍", category: "power_venom", scope: "world",
      speciesName: "Gaboon Viper", scientificName: "Bitis gabonica", stat: "up to 2 in (5 cm) fangs",
      match: { sci: ["bitis gabonica"], common: ["gaboon viper"] },
      fact: "Also delivers the largest venom yield per bite of any snake." },

    // --- SENSES & BIOLOGY ---
    { id: "best_color_vision", title: "Most Color Receptors in Eyes", icon: "👁️", category: "senses_bio", scope: "world",
      speciesName: "Peacock Mantis Shrimp", scientificName: "Odontodactylus scyllarus", stat: "12–16 photoreceptor types",
      match: { sci: ["odontodactylus scyllarus"], common: ["peacock mantis shrimp", "mantis shrimp"] },
      fact: "Detects polarized & ultraviolet light directly (humans have only 3 cone types)." },
    { id: "best_eyesight_bird", title: "Sharpest Long-Distance Vision", icon: "🦅", category: "senses_bio", scope: "world",
      speciesName: "Wedge-tailed / Golden Eagle", scientificName: "Aquila chrysaetos", stat: "~4–8× sharper than humans",
      match: { sci: ["aquila chrysaetos", "aquila audax"], common: ["golden eagle", "wedge-tailed eagle"] },
      fact: "Can spot a moving rabbit from over 2 miles away." },
    { id: "most_hearts", title: "Most Hearts in One Animal", icon: "❤️", category: "senses_bio", scope: "world",
      speciesName: "Octopus", scientificName: "Octopus vulgaris", stat: "3 hearts + 9 brains",
      match: { sci: ["octopus vulgaris", "enteroctopus dofleini"], common: ["octopus", "common octopus", "giant pacific octopus"] },
      fact: "Pumps blue copper-rich blood; each arm holds its own mini-brain of neurons!" },
    { id: "most_legs", title: "Most Legs of Any Animal", icon: "🐛", category: "senses_bio", scope: "world",
      speciesName: "Eumillipes persephone", scientificName: "Eumillipes persephone", stat: "1,306 legs",
      match: { sci: ["eumillipes persephone"], common: ["eumillipes persephone"] },
      fact: "The first true millipede with over 1,000 legs — discovered 200 ft underground in Australia." },
    { id: "most_teeth", title: "Most Teeth in a Mammal / Animal", icon: "🐌", category: "senses_bio", scope: "world",
      speciesName: "Garden Snail (Radula)", scientificName: "Cornu aspersum", stat: "14,000+ microscopic teeth",
      match: { sci: ["cornu aspersum", "helix aspersa"], common: ["garden snail"] },
      fact: "Uses a ribbon-like tongue (radula) lined with thousands of chitin teeth; Giant Armadillo leads mammals (~100)." },
    { id: "largest_brain", title: "Largest Brain on Earth", icon: "🧠", category: "senses_bio", scope: "world",
      speciesName: "Sperm Whale", scientificName: "Physeter macrocephalus", stat: "~17–20 lb (8–9 kg)",
      match: { sci: ["physeter macrocephalus"], common: ["sperm whale"] },
      fact: "More than 5× heavier than an adult human brain (~3 lb)." },
    { id: "best_memory_smell", title: "Best Sense of Smell (Mammal)", icon: "🐻", category: "senses_bio", scope: "world",
      speciesName: "African Bush Elephant / Polar Bear", scientificName: "Loxodonta africana", stat: "~2,000 olfactory genes",
      match: { sci: ["loxodonta africana", "ursus maritimus"], common: ["african bush elephant", "polar bear"] },
      fact: "Can smell water or prey from miles downwind." },
    { id: "regeneration_champ", title: "Master of Full Regeneration", icon: "🦎", category: "senses_bio", scope: "world",
      speciesName: "Axolotl", scientificName: "Ambystoma mexicanum", stat: "limbs, heart & spinal cord",
      match: { sci: ["ambystoma mexicanum"], common: ["axolotl"] },
      fact: "Retains youthful gills all its life (neoteny) and rebuilds whole organs without scarring." },
    { id: "master_vocal_mimic", title: "Master Natural Vocal Mimic", icon: "🐦", category: "senses_bio", scope: "world",
      speciesName: "Superb Lyrebird / Mockingbird", scientificName: "Menura novaehollandiae", stat: "mimics 20–200+ species",
      match: { sci: ["menura novaehollandiae"], common: ["superb lyrebird"] },
      fact: "Imitates kookaburras, camera shutters, chainsaws, and car alarms with uncanny precision." },

    // --- LIFESPAN & EXTREMES ---
    { id: "immortal_animal", title: "Biologically 'Immortal' Animal", icon: "♾️", category: "lifespan_extremes", scope: "world",
      speciesName: "Immortal Jellyfish", scientificName: "Turritopsis dohrnii", stat: "resets life cycle",
      match: { sci: ["turritopsis dohrnii"], common: ["immortal jellyfish"] },
      fact: "When stressed or injured, can revert adult cells back to its juvenile polyp stage indefinitely." },
    { id: "longest_lived_nonclonal", title: "Longest-Lived Non-Colonial Animal", icon: "🐚", category: "lifespan_extremes", scope: "world",
      speciesName: "Ocean Quahog Clam", scientificName: "Arctica islandica", stat: "507 years verified ('Ming')",
      match: { sci: ["arctica islandica"], common: ["ocean quahog"] },
      fact: "Growth rings in its shell reveal lifespans exceeding five centuries." },
    { id: "longest_lived_vertebrate", title: "Longest-Lived Vertebrate", icon: "🦈", category: "lifespan_extremes", scope: "world",
      speciesName: "Greenland Shark", scientificName: "Somniosus microcephalus", stat: "250–500+ years est.",
      match: { sci: ["somniosus microcephalus"], common: ["greenland shark"] },
      fact: "Slowest-swimming large shark (~0.7 mph cruise); may not reach adulthood until ~150 years old." },
    { id: "longest_lived_mammal", title: "Longest-Lived Mammal", icon: "🐋", category: "lifespan_extremes", scope: "world",
      speciesName: "Bowhead Whale", scientificName: "Balaena mysticetus", stat: "200+ years verified",
      match: { sci: ["balaena mysticetus"], common: ["bowhead whale"] },
      fact: "Arctic whales have been found carrying 19th-century stone harpoon tips." },
    { id: "deepest_diving_mammal", title: "Deepest Diving Mammal", icon: "🌊", category: "lifespan_extremes", scope: "world",
      speciesName: "Cuvier's Beaked Whale", scientificName: "Ziphius cavirostris", stat: "9,816 ft (2,992 m) / 3h 42m",
      match: { sci: ["ziphius cavirostris"], common: ["cuvier's beaked whale"] },
      fact: "Holds both the deepest dive AND longest breath-hold records ever logged for a mammal." },
    { id: "highest_flying_bird", title: "Highest Flying Bird", icon: "🏔️", category: "lifespan_extremes", scope: "world",
      speciesName: "Rüppell's Griffon Vulture", scientificName: "Gyps rueppelli", stat: "37,000 ft (11.3 km)",
      match: { sci: ["gyps rueppelli"], common: ["ruppell's vulture", "rüppell's griffon vulture"] },
      fact: "Cruises at commercial jetliner altitude thanks to super-efficient hemoglobin." },
    { id: "slowest_mammal", title: "Slowest Mammal", icon: "🦥", category: "lifespan_extremes", scope: "world",
      speciesName: "Three-toed Sloth", scientificName: "Bradypus variegatus", stat: "~0.15 mph (0.24 km/h)",
      match: { sci: ["bradypus variegatus", "bradypus tridactylus"], common: ["three-toed sloth", "brown-throated sloth"] },
      fact: "Moves so slowly that green algae naturally grows in its fur for rainforest camouflage." },
    { id: "longest_gestation", title: "Longest Mammal Gestation", icon: "🐘", category: "lifespan_extremes", scope: "world",
      speciesName: "African Bush Elephant", scientificName: "Loxodonta africana", stat: "~22 months",
      match: { sci: ["loxodonta africana"], common: ["african bush elephant"] },
      fact: "Nearly two full years of pregnancy so calves can walk within an hour of birth." },
    { id: "toughest_extremophile", title: "Toughest Animal Survivor", icon: "🦠", category: "lifespan_extremes", scope: "world",
      speciesName: "Tardigrade (Water Bear)", scientificName: "Hypsibius exemplaris", stat: "space, -328°F to 300°F",
      match: { sci: ["hypsibius exemplaris", "milnesium tardigradum"], common: ["tardigrade", "water bear"] },
      fact: "Enters glass-like cryptobiosis to survive radiation, boiling heat, deep freeze, and vacuum." },
    { id: "coldest_freeze_frog", title: "Freezes Solid & Wakes Up Alive", icon: "❄️", category: "lifespan_extremes", scope: "world",
      speciesName: "Wood Frog", scientificName: "Lithobates sylvaticus", stat: "up to 65% frozen solid",
      match: { sci: ["lithobates sylvaticus", "rana sylvatica"], common: ["wood frog"] },
      fact: "Floods cells with natural glucose antifreeze so its heart can literally stop all winter." },

    // --- PLANTS & FUNGI ---
    { id: "tallest_tree", title: "Tallest Living Tree", icon: "🌲", category: "plants_fungi", scope: "world", kingdom: "plantae",
      speciesName: "Coast Redwood", scientificName: "Sequoia sempervirens", stat: "380.1 ft (115.9 m) 'Hyperion'",
      match: { sci: ["sequoia sempervirens"], common: ["coast redwood"] },
      fact: "Taller than the Statue of Liberty and Big Ben!" },
    { id: "largest_tree_volume", title: "Largest Single-Stem Tree (Volume)", icon: "🌳", category: "plants_fungi", scope: "world", kingdom: "plantae",
      speciesName: "Giant Sequoia", scientificName: "Sequoiadendron giganteum", stat: "52,500 cu ft 'General Sherman'",
      match: { sci: ["sequoiadendron giganteum"], common: ["giant sequoia"] },
      fact: "Most massive individual living tree by trunk volume on Earth." },
    { id: "oldest_single_tree", title: "Oldest Non-Clonal Living Tree", icon: "⏳", category: "plants_fungi", scope: "world", kingdom: "plantae",
      speciesName: "Great Basin Bristlecone Pine", scientificName: "Pinus longaeva", stat: "~4,850+ years ('Methuselah')",
      match: { sci: ["pinus longaeva"], common: ["bristlecone pine", "great basin bristlecone pine"] },
      fact: "Already alive when the Great Pyramid of Giza was built." },
    { id: "largest_organism_fungus", title: "Largest Living Organism by Area", icon: "🍄", category: "plants_fungi", scope: "world", kingdom: "fungi",
      speciesName: "Honey Fungus (Humongous Fungus)", scientificName: "Armillaria ostoyae", stat: "~2,385 acres (Oregon)",
      match: { sci: ["armillaria ostoyae", "armillaria solidipes"], common: ["honey fungus", "humongous fungus"] },
      fact: "Single underground mycelial network estimated at 2,400+ years old." },
    { id: "largest_single_flower", title: "Largest Single Flower", icon: "🌺", category: "plants_fungi", scope: "world", kingdom: "plantae",
      speciesName: "Corpse Flower (Rafflesia)", scientificName: "Rafflesia arnoldii", stat: "up to 3.3 ft wide / 24 lb",
      match: { sci: ["rafflesia arnoldii"], common: ["rafflesia", "stinking corpse lily"] },
      fact: "Parasitic vine with no roots, stems, or leaves — smells like rotting meat to attract flies." },
    { id: "smallest_flowering_plant", title: "Smallest Flowering Plant", icon: "🌱", category: "plants_fungi", scope: "world", kingdom: "plantae",
      speciesName: "Watermeal (Duckweed)", scientificName: "Wolffia globosa", stat: "~0.02 in (0.6 mm)",
      match: { sci: ["wolffia globosa", "wolffia arrhiza", "wolffia"], common: ["watermeal", "asian watermeal"] },
      fact: "Doubles its population every 24–48 hours and packs rich protein." },
    { id: "largest_clonal_colony", title: "Heaviest Single Organism (Clonal)", icon: "🍂", category: "plants_fungi", scope: "world", kingdom: "plantae",
      speciesName: "Quaking Aspen ('Pando')", scientificName: "Populus tremuloides", stat: "~13 million lb (47,000 trunks)",
      match: { sci: ["populus tremuloides"], common: ["quaking aspen", "pando"] },
      fact: "An entire Utah forest linked by one ancient shared root system." },
    { id: "resurrection_plant", title: "Master Plant Survivor (Resurrection)", icon: "🌿", category: "plants_fungi", scope: "taxon", kingdom: "plantae",
      speciesName: "Resurrection Fern", scientificName: "Pleopeltis polypodioides", stat: "loses 97% water & revives",
      match: { sci: ["pleopeltis polypodioides", "polypodium polypodioides"], common: ["resurrection fern"] },
      fact: "Turns brown and crisp for months on Southern live oaks, then turns bright green hours after rain." },

    // --- NORTH AMERICA & LOCAL WILDLIFE CLASSICS (Unlockable in FL, WA, US!) ---
    { id: "na_largest_reptile", title: "Largest Reptile in North America", icon: "🐊", category: "regional_na", scope: "north_america",
      speciesName: "American Alligator", scientificName: "Alligator mississippiensis", stat: "up to 15+ ft / 1,000+ lb",
      match: { sci: ["alligator mississippiensis"], common: ["american alligator"] },
      fact: "Measured at ~2,125 PSI bite force in lab studies — strongest bite of any living North American animal." },
    { id: "na_longest_snake", title: "Longest Native Snake (North America)", icon: "🐍", category: "regional_na", scope: "north_america",
      speciesName: "Eastern Indigo Snake", scientificName: "Drymarchon couperi", stat: "up to 8.6 ft (2.6 m)",
      match: { sci: ["drymarchon couperi"], common: ["eastern indigo snake"] },
      fact: "Iconic threatened SE US predator immune to rattlesnake venom — frequently shares Gopher Tortoise burrows!" },
    { id: "world_heaviest_venomous_snake", title: "Heaviest Venomous Snake on Earth", icon: "🐍", category: "regional_na", scope: "world",
      speciesName: "Eastern Diamondback Rattlesnake", scientificName: "Crotalus adamanteus", stat: "up to 34 lb / 8 ft record",
      match: { sci: ["crotalus adamanteus"], common: ["eastern diamondback rattlesnake"] },
      fact: "Heaviest venomous snake in the world AND the largest rattlesnake species." },
    { id: "na_largest_fw_turtle", title: "Heaviest Freshwater Turtle (NA)", icon: "🐢", category: "regional_na", scope: "north_america",
      speciesName: "Alligator Snapping Turtle", scientificName: "Macrochelys temminckii", stat: "up to 249 lb (113 kg)",
      match: { sci: ["macrochelys temminckii"], common: ["alligator snapping turtle"] },
      fact: "Wiggles a bright pink worm-shaped tongue lure to ambush fish underwater." },
    { id: "na_largest_bird_nest", title: "Largest Tree Nest (North America)", icon: "🦅", category: "regional_na", scope: "north_america",
      speciesName: "Bald Eagle", scientificName: "Haliaeetus leucocephalus", stat: "record nest: 2 tons / 9.5 ft wide",
      match: { sci: ["haliaeetus leucocephalus"], common: ["bald eagle"] },
      fact: "Pairs reuse and expand the same stick nest year after year for decades." },
    { id: "na_widest_bird_wingspan", title: "Top Wingspan in North America", icon: "🦅", category: "regional_na", scope: "north_america",
      speciesName: "American White Pelican", scientificName: "Pelecanus erythrorhynchos", stat: "up to 9.5–10 ft span",
      match: { sci: ["pelecanus erythrorhynchos"], common: ["american white pelican"] },
      fact: "Second-largest wingspan of any North American bird after the California Condor!" },
    { id: "na_best_mimic_bird", title: "Vocal Champion (North America)", icon: "🎵", category: "regional_na", scope: "north_america",
      speciesName: "Northern Mockingbird", scientificName: "Mimus polyglottos", stat: "200+ songs learned",
      match: { sci: ["mimus polyglottos"], common: ["northern mockingbird"] },
      fact: "Learns new songs its entire life — even imitating frogs, squeaky gates, and car alarms." },
    { id: "na_loudest_small_bird", title: "Loudest Backyard Songbird (per size)", icon: "🔊", category: "regional_na", scope: "north_america",
      speciesName: "Carolina Wren", scientificName: "Thryothorus ludovicianus", stat: "~80–90 dB on 0.7 oz body",
      match: { sci: ["thryothorus ludovicianus"], common: ["carolina wren"] },
      fact: "Produces astonishing volume — 'teakettle-teakettle-teakettle!' — from a bird weighing less than a golf ball." },
    { id: "na_most_venomous_spider", title: "Most Venomous Spider (North America)", icon: "🕷️", category: "regional_na", scope: "north_america",
      speciesName: "Black Widow Spider", scientificName: "Latrodectus mactans", stat: "~15× stronger than rattlesnake (per mg)",
      match: { sci: ["latrodectus mactans", "latrodectus variolus", "latrodectus hesperus"], common: ["black widow", "southern black widow", "northern black widow"] },
      fact: "Tiny venom dose makes bites painful but rarely fatal; famous for its red hourglass marking." },
    { id: "na_oldest_lineage", title: "Ancient 'Living Fossil' Lineage", icon: "🦀", category: "regional_na", scope: "world",
      speciesName: "Atlantic Horseshoe Crab", scientificName: "Limulus polyphemus", stat: "~450M yr lineage (fossil est.)",
      match: { sci: ["limulus polyphemus"], common: ["horseshoe crab", "atlantic horseshoe crab"] },
      fact: "Blue copper-based blood saves human lives in medical sterility testing (lineage age is a fossil-record estimate / widely accepted theory)." },
    { id: "na_largest_rodent", title: "Largest Rodent in North America", icon: "🦫", category: "regional_na", scope: "north_america",
      speciesName: "North American Beaver", scientificName: "Castor canadensis", stat: "up to 70–100 lb record",
      match: { sci: ["castor canadensis"], common: ["north american beaver", "american beaver"] },
      fact: "Built the world's largest animal dam — over 2,790 ft long, visible from space!" },
    { id: "na_keystone_tortoise", title: "Ecosystem Architect (350+ Species)", icon: "🐢", category: "regional_na", scope: "north_america",
      speciesName: "Gopher Tortoise", scientificName: "Gopherus polyphemus", stat: "burrows up to 40 ft / 60+ yr life",
      match: { sci: ["gopherus polyphemus"], common: ["gopher tortoise"] },
      fact: "Its deep sandy burrows shelter over 350 other wildlife species from fire and heat." },
    { id: "na_osprey_fisher", title: "Ultimate Plunge-Diving Fisher", icon: "🦅", category: "regional_na", scope: "taxon",
      speciesName: "Osprey", scientificName: "Pandion haliaetus", stat: "only hawk with reversible outer toe",
      match: { sci: ["pandion haliaetus"], common: ["osprey"] },
      fact: "Turns captured fish head-first like a torpedo to cut wind drag back to the nest." },
    { id: "na_most_eastern_hummingbird", title: "Smallest Breeding Bird (Eastern US)", icon: "🪶", category: "regional_na", scope: "north_america",
      speciesName: "Ruby-throated Hummingbird", scientificName: "Archilochus colubris", stat: "~0.11 oz (3.1 g) / 53 beats/sec",
      match: { sci: ["archilochus colubris"], common: ["ruby-throated hummingbird"] },
      fact: "Flies non-stop ~500 miles across the Gulf of Mexico in a single ~20-hour flight." },
    { id: "na_largest_woodpecker_living", title: "Largest Living US Woodpecker", icon: "🐦", category: "regional_na", scope: "north_america",
      speciesName: "Pileated Woodpecker", scientificName: "Dryocopus pileatus", stat: "16–19 in / rectangular tree holes",
      match: { sci: ["dryocopus pileatus"], common: ["pileated woodpecker"] },
      fact: "Carves massive rectangular foraging holes deep into dead trees — creating homes for owls & ducks." },
    { id: "na_longest_lived_se_tree", title: "Longest-Lived Tree (Eastern NA)", icon: "🌲", category: "regional_na", scope: "north_america", kingdom: "plantae",
      speciesName: "Bald Cypress", scientificName: "Taxodium distichum", stat: "2,624+ years (Black River, NC)",
      match: { sci: ["taxodium distichum"], common: ["bald cypress"] },
      fact: "Oldest known living tree east of the Rocky Mountains — thrives standing straight in swamp water." },
    { id: "na_largest_broadleaf_spread", title: "Widest Coastal Oak Canopy Icon", icon: "🌳", category: "regional_na", scope: "north_america", kingdom: "plantae",
      speciesName: "Southern Live Oak", scientificName: "Quercus virginiana", stat: "130+ ft canopy spread",
      match: { sci: ["quercus virginiana"], common: ["southern live oak", "live oak"] },
      fact: "Dense curved timber was nicknamed 'Old Ironsides' after deflecting cannonballs in naval battles." },
    { id: "na_only_siren_mammal", title: "Only North American Sirenian", icon: "🐋", category: "regional_na", scope: "north_america",
      speciesName: "West Indian / Florida Manatee", scientificName: "Trichechus manatus", stat: "up to 1,200–3,500 lb",
      match: { sci: ["trichechus manatus"], common: ["west indian manatee", "florida manatee", "manatee"] },
      fact: "Closest living terrestrial relatives are elephants & hyraxes (widely accepted evolutionary theory)." },
    { id: "na_deepest_dive_pelican", title: "Plunge-Dive Specialist (Coastal NA)", icon: "🐦", category: "regional_na", scope: "taxon",
      speciesName: "Brown Pelican", scientificName: "Pelecanus occidentalis", stat: "dives from 65 ft up (3-gal pouch)",
      match: { sci: ["pelecanus occidentalis"], common: ["brown pelican"] },
      fact: "Bill pouch holds up to 3 gallons of water — 3× more than its entire stomach!" },
    { id: "na_color_shifting_lizard", title: "North America's Color-Shifting Lizard", icon: "🦎", category: "regional_na", scope: "north_america",
      speciesName: "Green Anole", scientificName: "Anolis carolinensis", stat: "shifts emerald green ↔ brown in mins",
      match: { sci: ["anolis carolinensis"], common: ["green anole"] },
      fact: "Only native US anole — uses color & a bright pink throat dewlap to communicate." },
    { id: "na_strongest_spider_silk", title: "Tough-Silk Golden Orbweaver", icon: "🕸️", category: "regional_na", scope: "taxon",
      speciesName: "Joro / Golden Silk Orbweaver", scientificName: "Trichonephila clavipes", stat: "3 ft golden tensile web",
      match: { sci: ["trichonephila clavipes", "nephila clavipes", "trichonephila clavata"], common: ["golden silk orb-weaver", "banana spider", "joro spider"] },
      fact: "Golden dragline silk has higher tensile strength per weight than standard steel cable." },
    { id: "na_deep_voiced_frog", title: "Largest Native North American Frog", icon: "🐸", category: "regional_na", scope: "north_america",
      speciesName: "American Bullfrog", scientificName: "Lithobates catesbeianus", stat: "up to 1.5 lb / 8 in body",
      match: { sci: ["lithobates catesbeianus", "rana catesbeiana"], common: ["american bullfrog"] },
      fact: "Deep 'jug-o-rum' call carries over half a mile across ponds." },
    { id: "na_largest_freshwater_bird", title: "Tallest Flying Bird in North America", icon: "🪶", category: "regional_na", scope: "north_america",
      speciesName: "Whooping / Sandhill Crane", scientificName: "Grus americana", stat: "up to 5 ft tall / 7.5 ft span",
      match: { sci: ["grus americana", "antigone canadensis"], common: ["whooping crane", "sandhill crane"] },
      fact: "Loud unison bugle calls carry over 2 miles across open wetlands." }
  ];

  // ---------- 2. SPECIES TRAIT DATABASE (typical adult metrics for Community Records) ----------
  // Units: massG (grams), lengthCm (cm), wingspanCm (cm), heightCm (cm), speedKmh (km/h),
  //        speedMode ("dive"|"fly"|"run"|"swim"), bitePsi (PSI), venomScore (1-100),
  //        loudDb (dB @ 1m), lifespanYrs (years), diveM (meters), jumpM (meters)
  // Source keys are matched by: 1) scientificName exact, 2) commonName exact, 3) genus fallback.
  const TRAIT_ENTRIES = [
    // --- BIRDS ---
    { k: ["falco peregrinus", "peregrine falcon"], g: "bird", massG: 900, lengthCm: 42, wingspanCm: 105, speedKmh: 386, speedMode: "dive", lifespanYrs: 16 },
    { k: ["haliaeetus leucocephalus", "bald eagle"], g: "bird", massG: 4800, lengthCm: 88, wingspanCm: 205, speedKmh: 160, speedMode: "dive", bitePsi: 400, lifespanYrs: 28 },
    { k: ["pandion haliaetus", "osprey"], g: "bird", massG: 1600, lengthCm: 58, wingspanCm: 160, speedKmh: 128, speedMode: "dive", lifespanYrs: 20 },
    { k: ["pelecanus erythrorhynchos", "american white pelican"], g: "bird", massG: 7500, lengthCm: 150, wingspanCm: 275, speedKmh: 65, speedMode: "fly", lifespanYrs: 26 },
    { k: ["pelecanus occidentalis", "brown pelican"], g: "bird", massG: 3600, lengthCm: 120, wingspanCm: 210, speedKmh: 72, speedMode: "dive", lifespanYrs: 28 },
    { k: ["ardea herodias", "great blue heron"], g: "bird", massG: 2400, lengthCm: 115, wingspanCm: 185, speedKmh: 48, speedMode: "fly", lifespanYrs: 17 },
    { k: ["ardea alba", "great egret"], g: "bird", massG: 1000, lengthCm: 95, wingspanCm: 145, speedKmh: 45, speedMode: "fly", lifespanYrs: 22 },
    { k: ["egretta thula", "snowy egret"], g: "bird", massG: 370, lengthCm: 61, wingspanCm: 100, speedKmh: 40, speedMode: "fly", lifespanYrs: 18 },
    { k: ["egretta caerulea", "little blue heron"], g: "bird", massG: 340, lengthCm: 64, wingspanCm: 102, speedKmh: 40, speedMode: "fly", lifespanYrs: 13 },
    { k: ["egretta tricolor", "tricolored heron"], g: "bird", massG: 380, lengthCm: 66, wingspanCm: 96, speedKmh: 40, speedMode: "fly", lifespanYrs: 17 },
    { k: ["butorides virescens", "green heron"], g: "bird", massG: 210, lengthCm: 44, wingspanCm: 66, speedKmh: 38, speedMode: "fly", lifespanYrs: 11 },
    { k: ["eudocimus albus", "white ibis", "american white ibis"], g: "bird", massG: 900, lengthCm: 63, wingspanCm: 94, speedKmh: 50, speedMode: "fly", lifespanYrs: 16 },
    { k: ["platalea ajaja", "roseate spoonbill"], g: "bird", massG: 1500, lengthCm: 80, wingspanCm: 127, speedKmh: 55, speedMode: "fly", lifespanYrs: 16 },
    { k: ["mycteria americana", "wood stork"], g: "bird", massG: 2600, lengthCm: 100, wingspanCm: 165, speedKmh: 48, speedMode: "fly", lifespanYrs: 18 },
    { k: ["antigone canadensis", "sandhill crane"], g: "bird", massG: 4500, lengthCm: 110, wingspanCm: 195, speedKmh: 56, speedMode: "fly", loudDb: 96, lifespanYrs: 25 },
    { k: ["grus americana", "whooping crane"], g: "bird", massG: 6500, lengthCm: 150, wingspanCm: 220, speedKmh: 60, speedMode: "fly", loudDb: 100, lifespanYrs: 30 },
    { k: ["branta canadensis", "canada goose"], g: "bird", massG: 4500, lengthCm: 95, wingspanCm: 160, speedKmh: 96, speedMode: "fly", lifespanYrs: 24 },
    { k: ["anas platyrhynchos", "mallard"], g: "bird", massG: 1100, lengthCm: 58, wingspanCm: 88, speedKmh: 88, speedMode: "fly", lifespanYrs: 20 },
    { k: ["spatula clypeata", "northern shoveler", "shoveler"], g: "bird", massG: 610, lengthCm: 48, wingspanCm: 76, speedKmh: 75, speedMode: "fly", lifespanYrs: 16 },
    { k: ["aix sponsa", "wood duck"], g: "bird", massG: 680, lengthCm: 50, wingspanCm: 72, speedKmh: 80, speedMode: "fly", lifespanYrs: 15 },
    { k: ["lophodytes cucullatus", "hooded merganser"], g: "bird", massG: 620, lengthCm: 45, wingspanCm: 64, speedKmh: 75, speedMode: "fly", diveM: 5, lifespanYrs: 12 },
    { k: ["anhinga anhinga", "anhinga"], g: "bird", massG: 1250, lengthCm: 85, wingspanCm: 114, speedKmh: 45, speedMode: "fly", diveM: 8, lifespanYrs: 12 },
    { k: ["nannopterum auritum", "phalacrocorax auritus", "double-crested cormorant"], g: "bird", massG: 1700, lengthCm: 82, wingspanCm: 132, speedKmh: 56, speedMode: "fly", diveM: 15, lifespanYrs: 18 },
    { k: ["fregata magnificens", "magnificent frigatebird"], g: "bird", massG: 1500, lengthCm: 102, wingspanCm: 230, speedKmh: 153, speedMode: "fly", lifespanYrs: 30 },
    { k: ["diomedea exulans", "wandering albatross"], g: "bird", massG: 9000, lengthCm: 120, wingspanCm: 340, speedKmh: 108, speedMode: "fly", lifespanYrs: 60 },
    { k: ["struthio camelus", "common ostrich", "ostrich"], g: "bird", massG: 120000, lengthCm: 240, wingspanCm: 200, speedKmh: 70, speedMode: "run", loudDb: 95, lifespanYrs: 45 },
    { k: ["meleagris gallopavo", "wild turkey"], g: "bird", massG: 7200, lengthCm: 110, wingspanCm: 155, speedKmh: 88, speedMode: "fly", lifespanYrs: 13 },
    { k: ["cathartes aura", "turkey vulture"], g: "bird", massG: 1550, lengthCm: 72, wingspanCm: 175, speedKmh: 60, speedMode: "fly", lifespanYrs: 17 },
    { k: ["coragyps atratus", "black vulture"], g: "bird", massG: 1900, lengthCm: 65, wingspanCm: 150, speedKmh: 55, speedMode: "fly", lifespanYrs: 25 },
    { k: ["buteo jamaicensis", "red-tailed hawk"], g: "bird", massG: 1100, lengthCm: 52, wingspanCm: 124, speedKmh: 190, speedMode: "dive", lifespanYrs: 21 },
    { k: ["buteo lineatus", "red-shouldered hawk"], g: "bird", massG: 620, lengthCm: 46, wingspanCm: 102, speedKmh: 80, speedMode: "fly", lifespanYrs: 19 },
    { k: ["accipiter cooperii", "cooper's hawk"], g: "bird", massG: 450, lengthCm: 42, wingspanCm: 78, speedKmh: 88, speedMode: "fly", lifespanYrs: 12 },
    { k: ["falco sparverius", "american kestrel"], g: "bird", massG: 115, lengthCm: 25, wingspanCm: 56, speedKmh: 63, speedMode: "fly", lifespanYrs: 11 },
    { k: ["strix varia", "barred owl"], g: "bird", massG: 720, lengthCm: 50, wingspanCm: 108, speedKmh: 64, speedMode: "fly", lifespanYrs: 18 },
    { k: ["bubo virginianus", "great horned owl"], g: "bird", massG: 1450, lengthCm: 55, wingspanCm: 125, speedKmh: 64, speedMode: "fly", bitePsi: 300, lifespanYrs: 28 },
    { k: ["megascops asio", "eastern screech-owl", "eastern screech owl"], g: "bird", massG: 170, lengthCm: 22, wingspanCm: 53, speedKmh: 50, speedMode: "fly", lifespanYrs: 14 },
    { k: ["dryocopus pileatus", "pileated woodpecker"], g: "bird", massG: 290, lengthCm: 44, wingspanCm: 72, speedKmh: 50, speedMode: "fly", lifespanYrs: 12 },
    { k: ["melanerpes carolinus", "red-bellied woodpecker"], g: "bird", massG: 65, lengthCm: 24, wingspanCm: 41, speedKmh: 45, speedMode: "fly", lifespanYrs: 12 },
    { k: ["melanerpes erythrocephalus", "red-headed woodpecker"], g: "bird", massG: 72, lengthCm: 22, wingspanCm: 42, speedKmh: 45, speedMode: "fly", lifespanYrs: 10 },
    { k: ["picoides pubescens", "dryobates pubescens", "downy woodpecker"], g: "bird", massG: 27, lengthCm: 16, wingspanCm: 29, speedKmh: 42, speedMode: "fly", lifespanYrs: 11 },
    { k: ["megaceryle alcyon", "belted kingfisher"], g: "bird", massG: 150, lengthCm: 31, wingspanCm: 52, speedKmh: 58, speedMode: "dive", lifespanYrs: 8 },
    { k: ["archilochus colubris", "ruby-throated hummingbird"], g: "bird", massG: 3.1, lengthCm: 8.5, wingspanCm: 10.5, speedKmh: 85, speedMode: "fly", lifespanYrs: 9 },
    { k: ["calypte anna", "anna's hummingbird"], g: "bird", massG: 4.3, lengthCm: 10, wingspanCm: 12, speedKmh: 98, speedMode: "dive", lifespanYrs: 8 },
    { k: ["mellisuga helenae", "bee hummingbird"], g: "bird", massG: 1.95, lengthCm: 5.5, wingspanCm: 7.5, speedKmh: 48, speedMode: "fly", lifespanYrs: 7 },
    { k: ["cardinalis cardinalis", "northern cardinal"], g: "bird", massG: 45, lengthCm: 22, wingspanCm: 30, speedKmh: 40, speedMode: "fly", lifespanYrs: 15 },
    { k: ["cyanocitta cristata", "blue jay"], g: "bird", massG: 85, lengthCm: 28, wingspanCm: 38, speedKmh: 42, speedMode: "fly", lifespanYrs: 17 },
    { k: ["corvus brachyrhynchos", "american crow"], g: "bird", massG: 450, lengthCm: 45, wingspanCm: 93, speedKmh: 56, speedMode: "fly", lifespanYrs: 14 },
    { k: ["corvus ossifragus", "fish crow"], g: "bird", massG: 290, lengthCm: 38, wingspanCm: 85, speedKmh: 52, speedMode: "fly", lifespanYrs: 14 },
    { k: ["mimus polyglottos", "northern mockingbird"], g: "bird", massG: 49, lengthCm: 24, wingspanCm: 34, speedKmh: 45, speedMode: "fly", lifespanYrs: 14 },
    { k: ["turdus migratorius", "american robin"], g: "bird", massG: 77, lengthCm: 25, wingspanCm: 36, speedKmh: 50, speedMode: "fly", lifespanYrs: 14 },
    { k: ["bombycilla cedrorum", "cedar waxwing"], g: "bird", massG: 32, lengthCm: 16, wingspanCm: 25, speedKmh: 55, speedMode: "fly", lifespanYrs: 8 },
    { k: ["thryothorus ludovicianus", "carolina wren"], g: "bird", massG: 20, lengthCm: 13.5, wingspanCm: 18, speedKmh: 32, speedMode: "fly", loudDb: 86, lifespanYrs: 6 },
    { k: ["sitta carolinensis", "white-breasted nuthatch"], g: "bird", massG: 21, lengthCm: 14, wingspanCm: 24, speedKmh: 35, speedMode: "fly", lifespanYrs: 9 },
    { k: ["baeolophus bicolor", "tufted titmouse"], g: "bird", massG: 21, lengthCm: 15, wingspanCm: 24, speedKmh: 35, speedMode: "fly", lifespanYrs: 13 },
    { k: ["poecile carolinensis", "carolina chickadee"], g: "bird", massG: 10, lengthCm: 12, wingspanCm: 18, speedKmh: 32, speedMode: "fly", lifespanYrs: 10 },
    { k: ["polioptila caerulea", "blue-gray gnatcatcher"], g: "bird", massG: 6, lengthCm: 11, wingspanCm: 16, speedKmh: 30, speedMode: "fly", lifespanYrs: 5 },
    { k: ["zenaida macroura", "mourning dove"], g: "bird", massG: 125, lengthCm: 30, wingspanCm: 45, speedKmh: 88, speedMode: "fly", lifespanYrs: 19 },
    { k: ["columba livia", "rock pigeon", "pigeon"], g: "bird", massG: 340, lengthCm: 33, wingspanCm: 67, speedKmh: 95, speedMode: "fly", lifespanYrs: 15 },
    { k: ["sturnus vulgaris", "european starling"], g: "bird", massG: 82, lengthCm: 21, wingspanCm: 37, speedKmh: 77, speedMode: "fly", lifespanYrs: 15 },
    { k: ["passer domesticus", "house sparrow"], g: "bird", massG: 28, lengthCm: 16, wingspanCm: 22, speedKmh: 45, speedMode: "fly", lifespanYrs: 13 },
    { k: ["agelaius phoeniceus", "red-winged blackbird"], g: "bird", massG: 55, lengthCm: 22, wingspanCm: 34, speedKmh: 50, speedMode: "fly", lifespanYrs: 15 },
    { k: ["quiscalus major", "boat-tailed grackle"], g: "bird", massG: 170, lengthCm: 38, wingspanCm: 50, speedKmh: 50, speedMode: "fly", lifespanYrs: 14 },
    { k: ["larus atricilla", "leucophaeus atricilla", "laughing gull"], g: "bird", massG: 325, lengthCm: 40, wingspanCm: 102, speedKmh: 52, speedMode: "fly", lifespanYrs: 22 },
    { k: ["larus delawarensis", "ring-billed gull"], g: "bird", massG: 515, lengthCm: 48, wingspanCm: 122, speedKmh: 56, speedMode: "fly", lifespanYrs: 27 },
    { k: ["thalasseus maximus", "royal tern"], g: "bird", massG: 470, lengthCm: 48, wingspanCm: 130, speedKmh: 62, speedMode: "dive", lifespanYrs: 30 },
    { k: ["sialia sialis", "eastern bluebird"], g: "bird", massG: 30, lengthCm: 18, wingspanCm: 28, speedKmh: 45, speedMode: "fly", lifespanYrs: 10 },
    { k: ["passerina ciris", "painted bunting"], g: "bird", massG: 16, lengthCm: 13, wingspanCm: 22, speedKmh: 38, speedMode: "fly", lifespanYrs: 12 },
    { k: ["passerina cyanea", "indigo bunting"], g: "bird", massG: 14.5, lengthCm: 13, wingspanCm: 20, speedKmh: 38, speedMode: "fly", lifespanYrs: 13 },
    { k: ["setophaga coronata", "yellow-rumped warbler"], g: "bird", massG: 12, lengthCm: 14, wingspanCm: 21, speedKmh: 35, speedMode: "fly", lifespanYrs: 7 },
    { k: ["hirundo rustica", "barn swallow"], g: "bird", massG: 19, lengthCm: 17, wingspanCm: 33, speedKmh: 56, speedMode: "fly", lifespanYrs: 8 },
    { k: ["progne subis", "purple martin"], g: "bird", massG: 52, lengthCm: 20, wingspanCm: 40, speedKmh: 64, speedMode: "fly", lifespanYrs: 13 },
    { k: ["dumetella carolinensis", "gray catbird"], g: "bird", massG: 36, lengthCm: 22, wingspanCm: 28, speedKmh: 40, speedMode: "fly", lifespanYrs: 17 },
    { k: ["toxostoma rufum", "brown thrasher"], g: "bird", massG: 69, lengthCm: 29, wingspanCm: 33, speedKmh: 45, speedMode: "fly", lifespanYrs: 12 },
    { k: ["troglodytes aedon", "house wren"], g: "bird", massG: 11, lengthCm: 12, wingspanCm: 15, speedKmh: 30, speedMode: "fly", lifespanYrs: 9 },
    { k: ["regulus calendula", "corthylio calendula", "ruby-crowned kinglet"], g: "bird", massG: 6.7, lengthCm: 10, wingspanCm: 17, speedKmh: 30, speedMode: "fly", lifespanYrs: 5 },
    { k: ["calidris alba", "sanderling"], g: "bird", massG: 60, lengthCm: 19, wingspanCm: 36, speedKmh: 60, speedMode: "fly", lifespanYrs: 13 },
    { k: ["charadrius vociferus", "killdeer"], g: "bird", massG: 95, lengthCm: 25, wingspanCm: 46, speedKmh: 55, speedMode: "fly", lifespanYrs: 11 },
    { k: ["chordeiles minor", "common nighthawk"], g: "bird", massG: 75, lengthCm: 24, wingspanCm: 57, speedKmh: 65, speedMode: "dive", lifespanYrs: 9 },
    { k: ["sterna paradisaea", "arctic tern"], g: "bird", massG: 110, lengthCm: 36, wingspanCm: 80, speedKmh: 48, speedMode: "fly", lifespanYrs: 34 },

    // --- MAMMALS ---
    { k: ["balaenoptera musculus", "blue whale"], g: "mammal", massG: 130000000, lengthCm: 2700, speedKmh: 37, speedMode: "swim", loudDb: 188, lifespanYrs: 90, diveM: 500 },
    { k: ["physeter macrocephalus", "sperm whale"], g: "mammal", massG: 41000000, lengthCm: 1600, speedKmh: 37, speedMode: "swim", loudDb: 230, lifespanYrs: 70, diveM: 2250 },
    { k: ["orcinus orca", "orca", "killer whale"], g: "mammal", massG: 4500000, lengthCm: 800, speedKmh: 56, speedMode: "swim", lifespanYrs: 80, diveM: 260 },
    { k: ["tursiops truncatus", "bottlenose dolphin", "common bottlenose dolphin"], g: "mammal", massG: 260000, lengthCm: 290, speedKmh: 35, speedMode: "swim", lifespanYrs: 45, diveM: 300 },
    { k: ["trichechus manatus", "florida manatee", "west indian manatee", "manatee"], g: "mammal", massG: 500000, lengthCm: 310, speedKmh: 24, speedMode: "swim", lifespanYrs: 60, diveM: 10 },
    { k: ["loxodonta africana", "african bush elephant", "elephant"], g: "mammal", massG: 5500000, lengthCm: 650, speedKmh: 40, speedMode: "run", loudDb: 117, lifespanYrs: 70 },
    { k: ["acinonyx jubatus", "cheetah"], g: "mammal", massG: 50000, lengthCm: 135, speedKmh: 112, speedMode: "run", bitePsi: 475, lifespanYrs: 14 },
    { k: ["ursus americanus", "american black bear", "florida black bear"], g: "mammal", massG: 135000, lengthCm: 165, speedKmh: 48, speedMode: "run", bitePsi: 800, lifespanYrs: 25 },
    { k: ["ursus arctos", "brown bear", "grizzly bear"], g: "mammal", massG: 270000, lengthCm: 215, speedKmh: 56, speedMode: "run", bitePsi: 1160, lifespanYrs: 30 },
    { k: ["ursus maritimus", "polar bear"], g: "mammal", massG: 450000, lengthCm: 250, speedKmh: 40, speedMode: "run", bitePsi: 1200, lifespanYrs: 25 },
    { k: ["odocoileus virginianus", "white-tailed deer"], g: "mammal", massG: 68000, lengthCm: 180, speedKmh: 56, speedMode: "run", jumpM: 9, lifespanYrs: 14 },
    { k: ["puma concolor", "cougar", "florida panther", "mountain lion"], g: "mammal", massG: 62000, lengthCm: 200, speedKmh: 80, speedMode: "run", bitePsi: 700, jumpM: 12, lifespanYrs: 13 },
    { k: ["lynx rufus", "bobcat"], g: "mammal", massG: 10500, lengthCm: 88, speedKmh: 48, speedMode: "run", lifespanYrs: 15 },
    { k: ["canis latrans", "coyote"], g: "mammal", massG: 14000, lengthCm: 120, speedKmh: 69, speedMode: "run", bitePsi: 200, lifespanYrs: 14 },
    { k: ["vulpes vulpes", "red fox"], g: "mammal", massG: 6000, lengthCm: 105, speedKmh: 50, speedMode: "run", lifespanYrs: 10 },
    { k: ["urocyon cinereoargenteus", "gray fox"], g: "mammal", massG: 4800, lengthCm: 95, speedKmh: 45, speedMode: "run", lifespanYrs: 10 },
    { k: ["procyon lotor", "raccoon", "northern raccoon"], g: "mammal", massG: 7500, lengthCm: 82, speedKmh: 24, speedMode: "run", lifespanYrs: 12 },
    { k: ["didelphis virginiana", "virginia opossum", "opossum"], g: "mammal", massG: 3200, lengthCm: 76, speedKmh: 11, speedMode: "run", lifespanYrs: 4 },
    { k: ["dasypus novemcinctus", "nine-banded armadillo", "armadillo"], g: "mammal", massG: 4500, lengthCm: 78, speedKmh: 48, speedMode: "run", jumpM: 1.2, lifespanYrs: 15 },
    { k: ["lontra canadensis", "north american river otter", "river otter"], g: "mammal", massG: 8500, lengthCm: 115, speedKmh: 29, speedMode: "run", lifespanYrs: 13 },
    { k: ["castor canadensis", "north american beaver", "beaver"], g: "mammal", massG: 22000, lengthCm: 105, speedKmh: 10, speedMode: "swim", lifespanYrs: 20 },
    { k: ["sciurus carolinensis", "eastern gray squirrel", "gray squirrel"], g: "mammal", massG: 500, lengthCm: 48, speedKmh: 32, speedMode: "run", jumpM: 3, lifespanYrs: 12 },
    { k: ["sciurus niger", "fox squirrel", "eastern fox squirrel"], g: "mammal", massG: 850, lengthCm: 58, speedKmh: 28, speedMode: "run", lifespanYrs: 12 },
    { k: ["tamias striatus", "eastern chipmunk", "chipmunk"], g: "mammal", massG: 95, lengthCm: 25, speedKmh: 33, speedMode: "run", lifespanYrs: 5 },
    { k: ["sylvilagus floridanus", "eastern cottontail"], g: "mammal", massG: 1200, lengthCm: 42, speedKmh: 29, speedMode: "run", jumpM: 4.5, lifespanYrs: 4 },
    { k: ["mephitis mephitis", "striped skunk"], g: "mammal", massG: 3000, lengthCm: 65, speedKmh: 16, speedMode: "run", lifespanYrs: 6 },
    { k: ["marmota monax", "groundhog", "woodchuck"], g: "mammal", massG: 4000, lengthCm: 58, speedKmh: 16, speedMode: "run", lifespanYrs: 6 },
    { k: ["sus scrofa", "wild boar", "feral hog", "feral pig"], g: "mammal", massG: 90000, lengthCm: 150, speedKmh: 48, speedMode: "run", bitePsi: 300, lifespanYrs: 12 },
    { k: ["tadarida brasiliensis", "mexican free-tailed bat"], g: "mammal", massG: 12, lengthCm: 9.5, wingspanCm: 30, speedKmh: 160, speedMode: "fly", lifespanYrs: 18 },
    { k: ["blarina brevicauda", "northern short-tailed shrew"], g: "mammal", massG: 20, lengthCm: 12, speedKmh: 8, speedMode: "run", venomScore: 18, lifespanYrs: 2 },
    { k: ["suncus etruscus", "etruscan shrew"], g: "mammal", massG: 1.8, lengthCm: 4, speedKmh: 5, speedMode: "run", lifespanYrs: 2 },
    { k: ["peromyscus leucopus", "white-footed mouse", "deer mouse"], g: "mammal", massG: 22, lengthCm: 17, speedKmh: 12, speedMode: "run", lifespanYrs: 3 },
    { k: ["bradypus variegatus", "three-toed sloth", "sloth"], g: "mammal", massG: 4200, lengthCm: 62, speedKmh: 0.24, speedMode: "run", lifespanYrs: 25 },
    { k: ["antilocapra americana", "pronghorn"], g: "mammal", massG: 50000, lengthCm: 140, speedKmh: 88, speedMode: "run", lifespanYrs: 12 },
    { k: ["alces alces", "moose"], g: "mammal", massG: 480000, lengthCm: 280, speedKmh: 56, speedMode: "run", lifespanYrs: 22 },
    { k: ["bison bison", "american bison", "bison"], g: "mammal", massG: 800000, lengthCm: 320, speedKmh: 56, speedMode: "run", lifespanYrs: 25 },

    // --- REPTILES ---
    { k: ["crocodylus porosus", "saltwater crocodile"], g: "reptile", massG: 700000, lengthCm: 520, speedKmh: 29, speedMode: "swim", bitePsi: 3700, lifespanYrs: 70 },
    { k: ["alligator mississippiensis", "american alligator"], g: "reptile", massG: 270000, lengthCm: 340, speedKmh: 32, speedMode: "swim", bitePsi: 2125, loudDb: 105, lifespanYrs: 50 },
    { k: ["crocodylus acutus", "american crocodile"], g: "reptile", massG: 360000, lengthCm: 400, speedKmh: 32, speedMode: "swim", bitePsi: 2500, lifespanYrs: 65 },
    { k: ["dermochelys coriacea", "leatherback sea turtle", "leatherback"], g: "reptile", massG: 450000, lengthCm: 185, speedKmh: 35, speedMode: "swim", lifespanYrs: 50, diveM: 1280 },
    { k: ["chelonia mydas", "green sea turtle"], g: "reptile", massG: 160000, lengthCm: 110, speedKmh: 35, speedMode: "swim", lifespanYrs: 80, diveM: 140 },
    { k: ["caretta caretta", "loggerhead sea turtle"], g: "reptile", massG: 135000, lengthCm: 100, speedKmh: 24, speedMode: "swim", bitePsi: 1000, lifespanYrs: 70 },
    { k: ["macrochelys temminckii", "alligator snapping turtle"], g: "reptile", massG: 75000, lengthCm: 75, speedKmh: 2, speedMode: "swim", bitePsi: 1000, lifespanYrs: 100 },
    { k: ["chelydra serpentina", "common snapping turtle", "snapping turtle"], g: "reptile", massG: 14000, lengthCm: 42, speedKmh: 3, speedMode: "swim", bitePsi: 650, lifespanYrs: 45 },
    { k: ["gopherus polyphemus", "gopher tortoise"], g: "reptile", massG: 4500, lengthCm: 30, speedKmh: 0.5, speedMode: "run", lifespanYrs: 60 },
    { k: ["trachemys scripta", "pond slider", "red-eared slider", "yellow-bellied slider"], g: "reptile", massG: 1400, lengthCm: 25, speedKmh: 4, speedMode: "swim", lifespanYrs: 35 },
    { k: ["terrapene carolina", "eastern box turtle", "box turtle", "gulf coast box turtle"], g: "reptile", massG: 450, lengthCm: 15, speedKmh: 0.3, speedMode: "run", lifespanYrs: 80 },
    { k: ["malaclemys terrapin", "diamondback terrapin"], g: "reptile", massG: 700, lengthCm: 19, speedKmh: 5, speedMode: "swim", lifespanYrs: 40 },
    { k: ["apalone ferox", "florida softshell turtle"], g: "reptile", massG: 12000, lengthCm: 45, speedKmh: 16, speedMode: "swim", lifespanYrs: 40 },
    { k: ["eunectes murinus", "green anaconda"], g: "reptile", massG: 110000, lengthCm: 520, speedKmh: 16, speedMode: "swim", bitePsi: 900, lifespanYrs: 30 },
    { k: ["malayopython reticulatus", "reticulated python"], g: "reptile", massG: 75000, lengthCm: 650, speedKmh: 10, speedMode: "run", lifespanYrs: 25 },
    { k: ["python bivittatus", "burmese python"], g: "reptile", massG: 55000, lengthCm: 420, speedKmh: 8, speedMode: "swim", lifespanYrs: 25 },
    { k: ["drymarchon couperi", "eastern indigo snake"], g: "reptile", massG: 3200, lengthCm: 215, speedKmh: 11, speedMode: "run", lifespanYrs: 25 },
    { k: ["crotalus adamanteus", "eastern diamondback rattlesnake"], g: "reptile", massG: 4500, lengthCm: 165, speedKmh: 5, speedMode: "run", venomScore: 82, lifespanYrs: 22 },
    { k: ["agkistrodon piscivorus", "cottonmouth", "water moccasin"], g: "reptile", massG: 1100, lengthCm: 110, speedKmh: 5, speedMode: "swim", venomScore: 62, lifespanYrs: 20 },
    { k: ["agkistrodon contortrix", "copperhead", "eastern copperhead"], g: "reptile", massG: 450, lengthCm: 80, speedKmh: 5, speedMode: "run", venomScore: 48, lifespanYrs: 18 },
    { k: ["micrurus fulvius", "eastern coral snake"], g: "reptile", massG: 80, lengthCm: 75, speedKmh: 6, speedMode: "run", venomScore: 88, lifespanYrs: 12 },
    { k: ["pantherophis alleghaniensis", "eastern rat snake", "yellow rat snake", "gray rat snake"], g: "reptile", massG: 1200, lengthCm: 165, speedKmh: 8, speedMode: "run", lifespanYrs: 20 },
    { k: ["pantherophis guttatus", "corn snake", "red rat snake"], g: "reptile", massG: 500, lengthCm: 120, speedKmh: 8, speedMode: "run", lifespanYrs: 23 },
    { k: ["coluber constrictor", "black racer", "southern black racer", "eastern racer"], g: "reptile", massG: 400, lengthCm: 130, speedKmh: 10, speedMode: "run", lifespanYrs: 15 },
    { k: ["thamnophis sirtalis", "common garter snake", "garter snake"], g: "reptile", massG: 140, lengthCm: 75, speedKmh: 6, speedMode: "run", lifespanYrs: 10 },
    { k: ["nerodia fasciata", "banded water snake"], g: "reptile", massG: 480, lengthCm: 95, speedKmh: 8, speedMode: "swim", lifespanYrs: 10 },
    { k: ["opheodrys aestivus", "rough green snake"], g: "reptile", massG: 35, lengthCm: 72, speedKmh: 7, speedMode: "run", lifespanYrs: 8 },
    { k: ["diadophis punctatus", "ring-necked snake"], g: "reptile", massG: 14, lengthCm: 34, speedKmh: 4, speedMode: "run", lifespanYrs: 10 },
    { k: ["storeria dekayi", "dekay's brown snake", "brown snake"], g: "reptile", massG: 8, lengthCm: 28, speedKmh: 3, speedMode: "run", lifespanYrs: 7 },
    { k: ["varanus komodoensis", "komodo dragon"], g: "reptile", massG: 75000, lengthCm: 260, speedKmh: 20, speedMode: "run", bitePsi: 600, venomScore: 55, lifespanYrs: 30 },
    { k: ["iguana iguana", "green iguana"], g: "reptile", massG: 4000, lengthCm: 150, speedKmh: 35, speedMode: "run", lifespanYrs: 20 },
    { k: ["ctenosaura similis", "spiny-tailed iguana"], g: "reptile", massG: 1800, lengthCm: 100, speedKmh: 35, speedMode: "run", lifespanYrs: 15 },
    { k: ["anolis carolinensis", "green anole"], g: "reptile", massG: 5, lengthCm: 16, speedKmh: 10, speedMode: "run", lifespanYrs: 5 },
    { k: ["anolis sagrei", "brown anole"], g: "reptile", massG: 6, lengthCm: 15, speedKmh: 10, speedMode: "run", lifespanYrs: 4 },
    { k: ["sceloporus undulatus", "eastern fence lizard"], g: "reptile", massG: 15, lengthCm: 14, speedKmh: 11, speedMode: "run", lifespanYrs: 5 },
    { k: ["plestiodon fasciatus", "common five-lined skink", "five-lined skink"], g: "reptile", massG: 16, lengthCm: 17, speedKmh: 12, speedMode: "run", lifespanYrs: 6 },
    { k: ["aspidoscelis sexlineatus", "six-lined racerunner"], g: "reptile", massG: 11, lengthCm: 20, speedKmh: 29, speedMode: "run", lifespanYrs: 5 },
    { k: ["hemidactylus turcicus", "mediterranean house gecko", "house gecko"], g: "reptile", massG: 4, lengthCm: 11, speedKmh: 9, speedMode: "run", lifespanYrs: 5 },
    { k: ["ophisaurus ventralis", "eastern glass lizard"], g: "reptile", massG: 160, lengthCm: 72, speedKmh: 6, speedMode: "run", lifespanYrs: 12 },

    // --- AMPHIBIANS ---
    { k: ["lithobates catesbeianus", "american bullfrog"], g: "amphibian", massG: 500, lengthCm: 18, speedKmh: 12, speedMode: "swim", jumpM: 2.1, loudDb: 90, lifespanYrs: 10 },
    { k: ["lithobates clamitans", "green frog"], g: "amphibian", massG: 90, lengthCm: 9, speedKmh: 10, speedMode: "swim", jumpM: 1.5, lifespanYrs: 6 },
    { k: ["lithobates sphenocephalus", "southern leopard frog"], g: "amphibian", massG: 55, lengthCm: 8.5, speedKmh: 10, speedMode: "swim", jumpM: 1.8, lifespanYrs: 6 },
    { k: ["rhinella marina", "cane toad"], g: "amphibian", massG: 450, lengthCm: 15, speedKmh: 3, speedMode: "run", venomScore: 52, lifespanYrs: 15 },
    { k: ["anaxyrus terrestris", "southern toad"], g: "amphibian", massG: 42, lengthCm: 8, speedKmh: 2, speedMode: "run", lifespanYrs: 8 },
    { k: ["hyla cinerea", "green tree frog", "american green tree frog"], g: "amphibian", massG: 7, lengthCm: 5, speedKmh: 4, speedMode: "run", jumpM: 1.2, lifespanYrs: 6 },
    { k: ["hyla squirella", "squirrel tree frog"], g: "amphibian", massG: 3.5, lengthCm: 3.6, speedKmh: 3, speedMode: "run", lifespanYrs: 5 },
    { k: ["hyla femoralis", "pine woods tree frog"], g: "amphibian", massG: 4, lengthCm: 3.8, speedKmh: 3, speedMode: "run", lifespanYrs: 5 },
    { k: ["acris gryllus", "southern cricket frog"], g: "amphibian", massG: 1.5, lengthCm: 2.5, speedKmh: 4, speedMode: "run", jumpM: 1.1, lifespanYrs: 2 },
    { k: ["eleutherodactylus planirostris", "greenhouse frog"], g: "amphibian", massG: 1.2, lengthCm: 2.4, speedKmh: 2, speedMode: "run", lifespanYrs: 3 },
    { k: ["osteopilus septentrionalis", "cuban tree frog"], g: "amphibian", massG: 48, lengthCm: 10, speedKmh: 5, speedMode: "run", lifespanYrs: 10 },
    { k: ["notophthalmus viridescens", "eastern newt", "red-spotted newt"], g: "amphibian", massG: 3.5, lengthCm: 10, speedKmh: 1, speedMode: "swim", venomScore: 30, lifespanYrs: 15 },
    { k: ["conraua goliath", "goliath frog"], g: "amphibian", massG: 2800, lengthCm: 32, jumpM: 3, lifespanYrs: 15 },
    { k: ["amphiuma means", "two-toed amphiuma"], g: "amphibian", massG: 1000, lengthCm: 90, speedKmh: 3, speedMode: "swim", lifespanYrs: 25 },

    // --- FISH & SHARKS ---
    { k: ["rhincodon typus", "whale shark"], g: "fish", massG: 18000000, lengthCm: 1100, speedKmh: 5, speedMode: "swim", lifespanYrs: 100, diveM: 1928 },
    { k: ["carcharodon carcharias", "great white shark"], g: "fish", massG: 1100000, lengthCm: 500, speedKmh: 56, speedMode: "swim", bitePsi: 4000, lifespanYrs: 70, diveM: 1200 },
    { k: ["carcharhinus leucas", "bull shark"], g: "fish", massG: 150000, lengthCm: 280, speedKmh: 40, speedMode: "swim", bitePsi: 1350, lifespanYrs: 30 },
    { k: ["carcharhinus limbatus", "blacktip shark"], g: "fish", massG: 45000, lengthCm: 180, speedKmh: 45, speedMode: "swim", lifespanYrs: 12 },
    { k: ["sphyrna mokarran", "great hammerhead"], g: "fish", massG: 230000, lengthCm: 400, speedKmh: 40, speedMode: "swim", lifespanYrs: 44 },
    { k: ["isurus oxyrinchus", "shortfin mako"], g: "fish", massG: 350000, lengthCm: 320, speedKmh: 74, speedMode: "swim", lifespanYrs: 32 },
    { k: ["istiophorus platypterus", "sailfish"], g: "fish", massG: 65000, lengthCm: 270, speedKmh: 110, speedMode: "swim", lifespanYrs: 15 },
    { k: ["dasyatis", "hypanus sabinus", "atlantic stingray", "southern stingray", "stingray"], g: "fish", massG: 20000, lengthCm: 120, speedKmh: 18, speedMode: "swim", venomScore: 35, lifespanYrs: 15 },
    { k: ["megalops atlanticus", "tarpon", "atlantic tarpon"], g: "fish", massG: 45000, lengthCm: 180, speedKmh: 56, speedMode: "swim", lifespanYrs: 55 },
    { k: ["sciaenops ocellatus", "red drum", "redfish"], g: "fish", massG: 10000, lengthCm: 85, speedKmh: 28, speedMode: "swim", lifespanYrs: 40 },
    { k: ["micropterus salmoides", "largemouth bass"], g: "fish", massG: 2500, lengthCm: 50, speedKmh: 19, speedMode: "swim", lifespanYrs: 16 },
    { k: ["lepomis macrochirus", "bluegill"], g: "fish", massG: 320, lengthCm: 21, speedKmh: 8, speedMode: "swim", lifespanYrs: 8 },
    { k: ["lepisosteus platyrhincus", "lepisosteus osseus", "florida gar", "longnose gar"], g: "fish", massG: 3500, lengthCm: 95, speedKmh: 24, speedMode: "swim", lifespanYrs: 22 },
    { k: ["mugil cephalus", "striped mullet"], g: "fish", massG: 1400, lengthCm: 48, speedKmh: 25, speedMode: "swim", lifespanYrs: 10 },
    { k: ["gambusia holbrooki", "eastern mosquitofish", "mosquitofish"], g: "fish", massG: 1.5, lengthCm: 4.5, speedKmh: 3, speedMode: "swim", lifespanYrs: 2 },
    { k: ["sphyraena barracuda", "great barracuda"], g: "fish", massG: 15000, lengthCm: 130, speedKmh: 58, speedMode: "swim", lifespanYrs: 14 },

    // --- INSECTS ---
    { k: ["danaus plexippus", "monarch butterfly", "monarch"], g: "insect", massG: 0.5, lengthCm: 4, wingspanCm: 9.8, speedKmh: 20, speedMode: "fly", lifespanYrs: 0.6 },
    { k: ["papilio glaucus", "eastern tiger swallowtail"], g: "insect", massG: 0.6, lengthCm: 4.5, wingspanCm: 11.5, speedKmh: 22, speedMode: "fly", lifespanYrs: 0.1 },
    { k: ["papilio polyxenes", "black swallowtail"], g: "insect", massG: 0.4, lengthCm: 3.5, wingspanCm: 9, speedKmh: 20, speedMode: "fly", lifespanYrs: 0.08 },
    { k: ["heliconius charithonia", "zebra longwing"], g: "insect", massG: 0.25, lengthCm: 3, wingspanCm: 8.5, speedKmh: 16, speedMode: "fly", lifespanYrs: 0.5 },
    { k: ["agraulis vanillae", "gulf fritillary"], g: "insect", massG: 0.3, lengthCm: 3.2, wingspanCm: 7.5, speedKmh: 18, speedMode: "fly", lifespanYrs: 0.1 },
    { k: ["junonia coenia", "common buckeye"], g: "insect", massG: 0.22, lengthCm: 2.8, wingspanCm: 5.5, speedKmh: 18, speedMode: "fly", lifespanYrs: 0.08 },
    { k: ["actias luna", "luna moth"], g: "insect", massG: 1.5, lengthCm: 6.5, wingspanCm: 11.4, speedKmh: 16, speedMode: "fly", lifespanYrs: 0.02 },
    { k: ["attacus atlas", "atlas moth"], g: "insect", massG: 4.5, lengthCm: 8, wingspanCm: 25, speedKmh: 15, speedMode: "fly", lifespanYrs: 0.02 },
    { k: ["anax junius", "common green darner"], g: "insect", massG: 1.1, lengthCm: 7.5, wingspanCm: 10.5, speedKmh: 48, speedMode: "fly", lifespanYrs: 0.2 },
    { k: ["pachydiplax longipennis", "blue dasher"], g: "insect", massG: 0.25, lengthCm: 4, wingspanCm: 6.5, speedKmh: 38, speedMode: "fly", lifespanYrs: 0.15 },
    { k: ["erythemis simplicicollis", "eastern pondhawk"], g: "insect", massG: 0.3, lengthCm: 4.2, wingspanCm: 6.8, speedKmh: 40, speedMode: "fly", lifespanYrs: 0.15 },
    { k: ["apis mellifera", "western honey bee", "honey bee"], g: "insect", massG: 0.1, lengthCm: 1.5, speedKmh: 24, speedMode: "fly", venomScore: 22, lifespanYrs: 0.12 },
    { k: ["bombus", "eastern bumble bee", "bumble bee"], g: "insect", massG: 0.25, lengthCm: 2, speedKmh: 20, speedMode: "fly", venomScore: 20, lifespanYrs: 0.15 },
    { k: ["xylocopa virginica", "eastern carpenter bee", "carpenter bee"], g: "insect", massG: 0.65, lengthCm: 2.3, speedKmh: 28, speedMode: "fly", lifespanYrs: 1 },
    { k: ["polistes", "paper wasp"], g: "insect", massG: 0.12, lengthCm: 2, speedKmh: 22, speedMode: "fly", venomScore: 26, lifespanYrs: 0.5 },
    { k: ["solenopsis invicta", "red imported fire ant", "fire ant"], g: "insect", massG: 0.004, lengthCm: 0.45, speedKmh: 0.4, speedMode: "run", venomScore: 28, lifespanYrs: 0.3 },
    { k: ["dynastes tityus", "eastern hercules beetle"], g: "insect", massG: 12, lengthCm: 5.5, speedKmh: 10, speedMode: "fly", lifespanYrs: 0.5 },
    { k: ["cotinis nitida", "green june beetle"], g: "insect", massG: 1.8, lengthCm: 2.3, speedKmh: 18, speedMode: "fly", lifespanYrs: 0.15 },
    { k: ["coccinella septempunctata", "harmonia axyridis", "ladybug", "ladybird beetle"], g: "insect", massG: 0.02, lengthCm: 0.7, speedKmh: 15, speedMode: "fly", lifespanYrs: 1 },
    { k: ["romalea microptera", "eastern lubber grasshopper"], g: "insect", massG: 6.5, lengthCm: 6.8, jumpM: 0.6, lifespanYrs: 0.6 },
    { k: ["stagmomantis carolina", "carolina mantis", "praying mantis"], g: "insect", massG: 2.1, lengthCm: 6, speedKmh: 8, speedMode: "fly", lifespanYrs: 0.5 },
    { k: ["photinus pyralis", "common eastern firefly", "firefly", "lightning bug"], g: "insect", massG: 0.03, lengthCm: 1.3, speedKmh: 10, speedMode: "fly", lifespanYrs: 0.08 },
    { k: ["magicicada", "annual cicada", "dog-day cicada", "cicada"], g: "insect", massG: 1.6, lengthCm: 3.5, loudDb: 96, lifespanYrs: 2 },
    { k: ["aedes", "culex", "mosquito"], g: "insect", massG: 0.0025, lengthCm: 0.6, speedKmh: 2.4, speedMode: "fly", lifespanYrs: 0.08 },
    { k: ["musca domestica", "house fly"], g: "insect", massG: 0.012, lengthCm: 0.7, speedKmh: 7.2, speedMode: "fly", lifespanYrs: 0.08 },
    { k: ["drosophila", "drosophila melanogaster", "fruit fly"], g: "insect", massG: 0.001, lengthCm: 0.3, speedKmh: 3, speedMode: "fly", lifespanYrs: 0.1 },
    { k: ["zelus longipes", "milkweed assassin bug", "assassin bug"], g: "insect", massG: 0.08, lengthCm: 1.7, speedKmh: 6, speedMode: "fly", lifespanYrs: 0.4 },
    { k: ["oncopeltus fasciatus", "large milkweed bug"], g: "insect", massG: 0.07, lengthCm: 1.5, speedKmh: 7, speedMode: "fly", lifespanYrs: 0.3 },
    { k: ["lygaeus kalmii", "small milkweed bug"], g: "insect", massG: 0.04, lengthCm: 1.1, speedKmh: 7, speedMode: "fly", lifespanYrs: 0.3 },

    // --- SPIDERS / ARACHNIDS ---
    { k: ["trichonephila clavipes", "nephila clavipes", "golden silk orb-weaver", "banana spider"], g: "spider", massG: 2.8, lengthCm: 5, lifespanYrs: 1 },
    { k: ["argiope aurantia", "yellow garden spider", "writing spider"], g: "spider", massG: 1.2, lengthCm: 2.8, lifespanYrs: 1 },
    { k: ["gasteracantha cancriformis", "spinybacked orbweaver", "crab spider"], g: "spider", massG: 0.15, lengthCm: 0.9, lifespanYrs: 0.8 },
    { k: ["latrodectus mactans", "black widow", "southern black widow"], g: "spider", massG: 0.9, lengthCm: 1.5, venomScore: 78, lifespanYrs: 3 },
    { k: ["hogna carolinensis", "wolf spider", "carolina wolf spider"], g: "spider", massG: 3.2, lengthCm: 3.5, speedKmh: 2.4, speedMode: "run", lifespanYrs: 2 },
    { k: ["dolomedes triton", "fishing spider", "six-spotted fishing spider"], g: "spider", massG: 2.0, lengthCm: 2.6, speedKmh: 2, speedMode: "swim", lifespanYrs: 2 },
    { k: ["phidippus audax", "bold jumping spider", "jumping spider"], g: "spider", massG: 0.2, lengthCm: 1.3, jumpM: 0.3, lifespanYrs: 1 },
    { k: ["theraphosa blondi", "goliath birdeater"], g: "spider", massG: 150, lengthCm: 13, lifespanYrs: 20 },

    // --- CRUSTACEANS, MOLLUSKS & MARINE INVERTS ---
    { k: ["callinectes sapidus", "blue crab", "atlantic blue crab"], g: "crustacean", massG: 220, lengthCm: 18, speedKmh: 6, speedMode: "swim", lifespanYrs: 3 },
    { k: ["ocypode quadrata", "atlantic ghost crab", "ghost crab"], g: "crustacean", massG: 65, lengthCm: 10, speedKmh: 16, speedMode: "run", lifespanYrs: 3 },
    { k: ["limulus polyphemus", "horseshoe crab", "atlantic horseshoe crab"], g: "arthropod", massG: 2200, lengthCm: 55, speedKmh: 1, speedMode: "swim", lifespanYrs: 20 },
    { k: ["homarus americanus", "american lobster"], g: "crustacean", massG: 2500, lengthCm: 45, speedKmh: 18, speedMode: "swim", lifespanYrs: 50 },
    { k: ["macrocheira kaempferi", "japanese spider crab"], g: "crustacean", massG: 16000, lengthCm: 320, lifespanYrs: 80 },
    { k: ["anomia simplex", "atlantic jingle shell", "jingle shell"], g: "mollusk", massG: 8, lengthCm: 4, lifespanYrs: 4 },
    { k: ["crassostrea virginica", "eastern oyster", "oyster"], g: "mollusk", massG: 110, lengthCm: 12, lifespanYrs: 20 },
    { k: ["mercenaria mercenaria", "hard clam", "quahog"], g: "mollusk", massG: 180, lengthCm: 9, lifespanYrs: 40 },
    { k: ["argopecten irradians", "bay scallop"], g: "mollusk", massG: 65, lengthCm: 7, speedKmh: 1, speedMode: "swim", lifespanYrs: 2 },
    { k: ["pomacea maculata", "giant apple snail", "apple snail"], g: "mollusk", massG: 75, lengthCm: 8, lifespanYrs: 4 },
    { k: ["strombus alatus", "florida fighting conch", "conch"], g: "mollusk", massG: 130, lengthCm: 10, lifespanYrs: 8 },
    { k: ["tridacna gigas", "giant clam"], g: "mollusk", massG: 200000, lengthCm: 120, lifespanYrs: 100 },
    { k: ["mesonychoteuthis hamiltoni", "colossal squid"], g: "mollusk", massG: 450000, lengthCm: 1000, speedKmh: 15, speedMode: "swim", diveM: 2000 },
    { k: ["aurelia aurita", "moon jelly", "moon jellyfish"], g: "other", massG: 250, lengthCm: 30, speedKmh: 0.5, speedMode: "swim", lifespanYrs: 1 },
    { k: ["physalia physalis", "portuguese man o' war", "man o' war"], g: "other", massG: 500, lengthCm: 900, venomScore: 72, lifespanYrs: 1 },

    // --- PLANTS & TREES ---
    { k: ["sequoia sempervirens", "coast redwood"], g: "plant", heightCm: 10000, massG: 500000000, lifespanYrs: 2000 },
    { k: ["sequoiadendron giganteum", "giant sequoia"], g: "plant", heightCm: 8300, massG: 1200000000, lifespanYrs: 3000 },
    { k: ["taxodium distichum", "bald cypress"], g: "plant", heightCm: 3500, massG: 35000000, lifespanYrs: 1500 },
    { k: ["quercus virginiana", "southern live oak", "live oak"], g: "plant", heightCm: 2000, massG: 45000000, lifespanYrs: 400 },
    { k: ["pinus palustris", "longleaf pine"], g: "plant", heightCm: 3200, massG: 12000000, lifespanYrs: 350 },
    { k: ["pinus elliottii", "slash pine"], g: "plant", heightCm: 2800, massG: 9000000, lifespanYrs: 200 },
    { k: ["pinus taeda", "loblolly pine"], g: "plant", heightCm: 3300, massG: 11000000, lifespanYrs: 150 },
    { k: ["magnolia grandiflora", "southern magnolia"], g: "plant", heightCm: 2400, massG: 15000000, lifespanYrs: 250 },
    { k: ["sabal palmetto", "cabbage palm", "sabal palm"], g: "plant", heightCm: 1600, massG: 4000000, lifespanYrs: 150 },
    { k: ["serenoa repens", "saw palmetto"], g: "plant", heightCm: 200, massG: 50000, lifespanYrs: 500 },
    { k: ["tillandsia usneoides", "spanish moss"], g: "plant", heightCm: 200, massG: 200, lifespanYrs: 10 },
    { k: ["pleopeltis polypodioides", "resurrection fern"], g: "plant", heightCm: 25, massG: 30, lifespanYrs: 30 },
    { k: ["dionaea muscipula", "venus flytrap"], g: "plant", heightCm: 12, massG: 15, lifespanYrs: 20 },
    { k: ["opuntia humifusa", "eastern prickly pear", "prickly pear"], g: "plant", heightCm: 45, massG: 3000, lifespanYrs: 25 },
    { k: ["wolffia globosa", "wolffia", "watermeal"], g: "plant", heightCm: 0.1, massG: 0.0002, lifespanYrs: 0.1 },
    { k: ["lemna minor", "common duckweed", "duckweed"], g: "plant", heightCm: 0.4, massG: 0.002, lifespanYrs: 0.2 },
    { k: ["clerodendrum thomsoniae", "bleeding heart vine"], g: "plant", heightCm: 350, massG: 3500, lifespanYrs: 15 },
    { k: ["asclepias", "milkweed", "butterfly weed"], g: "plant", heightCm: 90, massG: 400, lifespanYrs: 10 },
    { k: ["taraxacum officinale", "dandelion"], g: "plant", heightCm: 20, massG: 25, lifespanYrs: 5 },
    { k: ["trifolium repens", "white clover", "clover"], g: "plant", heightCm: 12, massG: 15, lifespanYrs: 3 },
    { k: ["lonicera", "honeysuckle"], g: "plant", heightCm: 400, massG: 4000, lifespanYrs: 20 },

    // --- FUNGI ---
    { k: ["armillaria ostoyae", "honey fungus", "humongous fungus"], g: "fungus", massG: 600000000, heightCm: 25, lifespanYrs: 2400 },
    { k: ["laetiporus sulphureus", "chicken of the woods"], g: "fungus", massG: 6000, heightCm: 45, lifespanYrs: 5 },
    { k: ["ganoderma curtisii", "ganoderma lucidum", "reishi", "artist's conk", "shelf fungus"], g: "fungus", massG: 1500, heightCm: 30, lifespanYrs: 10 },
    { k: ["calvatia gigantea", "giant puffball"], g: "fungus", massG: 8000, heightCm: 40, lifespanYrs: 0.2 },
    { k: ["cantharellus cibarius", "chanterelle"], g: "fungus", massG: 60, heightCm: 10, lifespanYrs: 1 },
    { k: ["amanita muscaria", "fly agaric"], g: "fungus", massG: 180, heightCm: 18, lifespanYrs: 0.1 },
    { k: ["trametes versicolor", "turkey tail"], g: "fungus", massG: 40, heightCm: 8, lifespanYrs: 1 },
    { k: ["clathrus columnatus", "column stinkhorn", "stinkhorn"], g: "fungus", massG: 50, heightCm: 14, lifespanYrs: 0.05 },
    { k: ["schizophyllum commune", "split gill"], g: "fungus", massG: 5, heightCm: 3, lifespanYrs: 0.5 },
    { k: ["coprinellus", "inky cap", "shaggy mane"], g: "fungus", massG: 45, heightCm: 12, lifespanYrs: 0.02 }
  ];

  // Build fast lookup maps
  const traitExactMap = new Map();
  const traitGenusMap = new Map();
  TRAIT_ENTRIES.forEach((entry) => {
    entry.k.forEach((raw) => {
      const clean = String(raw || "").trim().toLowerCase();
      if (!clean) return;
      if (!traitExactMap.has(clean)) traitExactMap.set(clean, entry);
      if (clean.includes(" ")) {
        const gen = clean.split(/\s+/)[0];
        if (gen.length >= 4 && !traitGenusMap.has(gen)) traitGenusMap.set(gen, entry);
      }
    });
  });

  // Strict kingdom / taxon guard so e.g. "Milkweed Assassin Bug" (Animalia/Insecta) can NEVER match "Milkweed" (Plantae)!
  const ANIMAL_NAME_HINTS = /\b(bug|beetle|butterfly|moth|bee|wasp|ant|fly|gnat|mosquito|aphid|cicada|mantis|roach|cricket|grasshopper|katydid|dragonfly|damselfly|weevil|spider|scorpion|tick|mite|crab|lobster|shrimp|crayfish|barnacle|snail|slug|clam|oyster|scallop|conch|squid|octopus|jellyfish|starfish|urchin|worm|fish|shark|ray|eel|bass|trout|gar|mullet|frog|toad|newt|salamander|snake|viper|python|boa|mamba|cobra|lizard|skink|gecko|anole|iguana|turtle|tortoise|terrapin|alligator|crocodile|bird|eagle|hawk|owl|falcon|osprey|pelican|heron|egret|ibis|stork|crane|duck|goose|swan|gull|tern|dove|pigeon|jay|crow|raven|wren|robin|sparrow|cardinal|bunting|warbler|swallow|woodpecker|hummingbird|kingfisher|vulture|turkey|parrot|macaw|cockatoo|mammal|deer|bear|fox|wolf|coyote|cat|dog|lynx|bobcat|panther|cougar|raccoon|opossum|armadillo|squirrel|chipmunk|mouse|rat|shrew|mole|bat|rabbit|hare|otter|beaver|skunk|pig|boar|hog|dolphin|whale|manatee|seal|elephant|giraffe|horse|cow|bison|moose|pronghorn)\b/i;

  function inferRowKingdom(row) {
    const k = String(row?.kingdom || "").trim().toLowerCase();
    if (k === "animalia" || k === "plantae" || k === "fungi") return k;
    const cls = String(row?.tax_class || row?.taxClass || "").trim().toLowerCase();
    const grp = String(row?.tax_group || row?.group || "").trim().toLowerCase();
    if (/aves|mammalia|reptilia|amphibia|actinopterygii|chondrichthyes|insecta|arachnida|malacostraca|bivalvia|gastropoda|cephalopoda|merostomata/.test(cls)) return "animalia";
    if (/bird|mammal|reptil|amphib|fish|shark|insect|butterfl|moth|spider|arachn|crustac|mollusk|shell/.test(grp)) return "animalia";
    if (/magnoliopsida|liliopsida|pinopsida|polypodiopsida|bryopsida/.test(cls) || /tree|plant|flower|fern|moss|grass|cactus|palm|vine/.test(grp)) return "plantae";
    if (/agaricomycetes|sordariomycetes/.test(cls) || /fung|mushroom|lichen/.test(grp)) return "fungi";
    const com = String(row?.common_name || row?.commonName || "").toLowerCase();
    if (ANIMAL_NAME_HINTS.test(com)) return "animalia";
    return "";
  }

  function traitKingdomOf(entry) {
    if (!entry) return "";
    if (entry.g === "plant") return "plantae";
    if (entry.g === "fungus") return "fungi";
    return "animalia";
  }

  function isTraitCompatibleWithRow(row, entry) {
    if (!row || !entry) return false;
    const rk = inferRowKingdom(row);
    const tk = traitKingdomOf(entry);
    if (rk && tk && rk !== tk) return false;

    // Cross-class sanity guard for animals when tax_class is available
    const cls = String(row.tax_class || row.taxClass || "").trim().toLowerCase();
    if (cls && tk === "animalia") {
      if (cls === "insecta" && entry.g !== "insect") return false;
      if (cls === "aves" && entry.g !== "bird") return false;
      if (cls === "mammalia" && entry.g !== "mammal") return false;
      if (cls === "reptilia" && entry.g !== "reptile") return false;
      if (cls === "amphibia" && entry.g !== "amphibian") return false;
      if ((cls.includes("actinopt") || cls.includes("chondricht")) && entry.g !== "fish") return false;
      if (cls === "arachnida" && entry.g !== "spider") return false;
    }
    return true;
  }

  function escapeRegex(str) {
    return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function lookupSpeciesTraits(row) {
    if (!row) return null;
    const sci = String(row.scientific_name || row.scientificName || "").trim().toLowerCase();
    const com = String(row.common_name || row.commonName || "").trim().toLowerCase();
    const genus = String(row.genus || sci.split(/\s+/)[0] || "").trim().toLowerCase();

    // 1. Exact scientific name match (strict kingdom/class compatible)
    if (sci && traitExactMap.has(sci)) {
      const hit = traitExactMap.get(sci);
      if (isTraitCompatibleWithRow(row, hit)) return { traits: hit, exact: true };
    }
    // 2. Exact common name match (strict kingdom/class compatible)
    if (com && traitExactMap.has(com)) {
      const hit = traitExactMap.get(com);
      if (isTraitCompatibleWithRow(row, hit)) return { traits: hit, exact: true };
    }
    // 3. Multi-word boundary match ONLY (prevents "milkweed" matching "milkweed assassin bug"!)
    if (com.length >= 6) {
      for (const [key, val] of traitExactMap.entries()) {
        if (!key.includes(" ")) continue; // single words require exact match above!
        if (!isTraitCompatibleWithRow(row, val)) continue;
        if (sci && (sci === key || sci.startsWith(key + " "))) {
          return { traits: val, exact: true };
        }
        const re = new RegExp(`(?:^|\\s|\\()${escapeRegex(key)}(?:$|\\s|\\))`);
        if (re.test(com)) {
          return { traits: val, exact: true };
        }
      }
    }
    // 4. Tight genus fallback (strict kingdom/class compatible)
    if (genus && traitGenusMap.has(genus)) {
      const hit = traitGenusMap.get(genus);
      if (isTraitCompatibleWithRow(row, hit)) return { traits: hit, exact: false };
    }
    return null;
  }

  // ---------- Formatters (US + metric side by side!) ----------
  function fmtMass(g) {
    if (!Number.isFinite(g) || g <= 0) return "";
    if (g >= 1000000) {
      const tons = g / 907184.74;
      const t = g / 1000000;
      return `${tons >= 10 ? Math.round(tons).toLocaleString() : tons.toFixed(1)} tons (${t >= 10 ? Math.round(t).toLocaleString() : t.toFixed(1)} t)`;
    }
    if (g >= 453.6) {
      const lb = g / 453.592;
      const kg = g / 1000;
      return `${lb >= 10 ? Math.round(lb).toLocaleString() : lb.toFixed(1)} lb (${kg >= 10 ? Math.round(kg).toLocaleString() : kg.toFixed(1)} kg)`;
    }
    if (g >= 28.35) {
      return `${(g / 28.3495).toFixed(1)} oz (${Math.round(g)} g)`;
    }
    if (g >= 1) return `${g.toFixed(1)} g (${(g / 28.3495).toFixed(2)} oz)`;
    if (g >= 0.01) return `${g.toFixed(2)} g (${Math.round(g * 1000)} mg)`;
    return `${(g * 1000).toFixed(1)} mg`;
  }

  function fmtLen(cm) {
    if (!Number.isFinite(cm) || cm <= 0) return "";
    if (cm >= 100) {
      const ft = cm / 30.48;
      const m = cm / 100;
      return `${ft >= 10 ? ft.toFixed(0) : ft.toFixed(1)} ft (${m >= 10 ? m.toFixed(0) : m.toFixed(1)} m)`;
    }
    if (cm >= 2.54) {
      return `${(cm / 2.54).toFixed(1)} in (${cm >= 10 ? Math.round(cm) : cm.toFixed(1)} cm)`;
    }
    return `${(cm * 10).toFixed(1)} mm`;
  }

  function fmtSpeed(kmh, mode) {
    if (!Number.isFinite(kmh) || kmh <= 0) return "";
    const mph = kmh * 0.621371;
    const tag = mode === "dive" ? " dive" : mode === "fly" ? " fly" : mode === "swim" ? " swim" : mode === "run" ? " run" : "";
    return `${mph >= 10 ? Math.round(mph) : mph.toFixed(mph < 1 ? 2 : 1)} mph (${kmh >= 10 ? Math.round(kmh) : kmh.toFixed(kmh < 1 ? 2 : 1)} km/h)${tag}`;
  }

  function fmtLife(yrs) {
    if (!Number.isFinite(yrs) || yrs <= 0) return "";
    if (yrs >= 1) return `~${yrs >= 10 ? Math.round(yrs).toLocaleString() : yrs.toFixed(1)} yrs`;
    const wks = Math.max(1, Math.round(yrs * 52));
    return wks <= 10 ? `~${wks} wk${wks === 1 ? "" : "s"}` : `~${Math.round(yrs * 12)} mos`;
  }

  // ---------- 3. CHECK REAL-LIFE WORLD RECORD BADGES FOR A USER'S SIGHTINGS ----------
  function sightingMatchesRecord(sighting, rec) {
    const rk = inferRowKingdom(sighting);
    const expectedKingdom = rec.kingdom || "animalia";
    if (rk && expectedKingdom && rk !== expectedKingdom) return false;

    const sci = String(sighting.scientificName || sighting.scientific_name || "").trim().toLowerCase();
    const com = String(sighting.commonName || sighting.common_name || "").trim().toLowerCase();
    const sciList = rec.match?.sci || [];
    const comList = rec.match?.common || [];
    if (sci && sciList.some((m) => sci === m || sci.startsWith(m + " ") || (m.includes(" ") && sci.includes(m)))) return true;
    if (com && comList.some((m) => com === m || (m.includes(" ") && m.length >= 8 && new RegExp(`(?:^|\\s|\\()${escapeRegex(m)}(?:$|\\s|\\))`).test(com)))) return true;
    return false;
  }

  function computeUserRecordBadges(sightings) {
    const list = Array.isArray(sightings) ? sightings : [];
    const earned = [];
    const locked = [];
    WORLD_RECORDS.forEach((rec) => {
      const hit = list.find((s) => sightingMatchesRecord(s, rec));
      if (hit) {
        earned.push({
          ...rec,
          unlocked: true,
          sightingId: hit.id,
          sightingPhoto: hit.photo || "",
          foundName: hit.commonName || rec.speciesName,
          foundSci: hit.scientificName || rec.scientificName,
          foundDate: hit.datetime || ""
        });
      } else {
        locked.push({ ...rec, unlocked: false });
      }
    });
    return { earned, locked, total: WORLD_RECORDS.length };
  }

  // ---------- 4. DYNAMIC COMMUNITY RECORDHOLDERS (50+ Slots!) ----------
  function isWildLivingRow(r) {
    return (Number(r.living_count) || 0) > 0 && r.origin !== "domestic";
  }
  function kingdomIs(r, target) {
    const k = inferRowKingdom(r);
    if (!k) return target === "animalia";
    return k === target;
  }
  function groupMatch(r, t, key) {
    const k = inferRowKingdom(r);
    const cls = String(r.tax_class || "").toLowerCase();
    const grp = String(r.tax_group || "").toLowerCase();
    const ord = String(r.tax_order || "").toLowerCase();
    const fam = String(r.family || "").toLowerCase();
    const phy = String(r.phylum || "").toLowerCase();
    const com = String(r.common_name || "").toLowerCase();

    if (key === "plant") return k === "plantae";
    if (key === "fungus") return k === "fungi";
    if (k && k !== "animalia") return false;

    if (key === "bird") return cls === "aves" || (cls === "" && (t?.g === "bird" || grp.includes("bird")));
    if (key === "mammal") return cls === "mammalia" || (cls === "" && (t?.g === "mammal" || grp.includes("mammal")));
    if (key === "reptile") return cls === "reptilia" || (cls === "" && (t?.g === "reptile" || grp.includes("reptil")));
    if (key === "snake") {
      if (/lizard|skink|eel|worm|snakebird|anhinga|plant|weed/.test(com)) return false;
      return (ord === "squamata" || cls === "reptilia" || cls === "") && (grp.includes("snake") || /\b(snake|viper|python|boa|mamba|cobra|krait|cottonmouth|cotton-mouth|copperhead|racer|rattlesnake|moccasin)\b/.test(com));
    }
    if (key === "turtle") {
      if (/dove|beetle|plant|grass|flower/.test(com)) return false;
      return ord === "testudines" || /\b(turtle|tortoise|terrapin|slider)\b/.test(com);
    }
    if (key === "lizard") {
      if (/snake|salamander|newt|dragonfly|sea dragon|bird|plant/.test(com)) return false;
      return (ord === "squamata" || cls === "reptilia" || cls === "") && /\b(anole|lizard|skink|gecko|iguana|racerunner|dragon|chameleon|monitor)\b/.test(com);
    }
    if (key === "amphibian") return cls === "amphibia" || (cls === "" && (t?.g === "amphibian" || grp.includes("amphib")));
    if (key === "fish") {
      if (/crayfish|starfish|jellyfish|cuttlefish|silverfish|shellfish|kingfisher|fish crow|fishing spider|fish owl|fisher\b/.test(com)) return false;
      return cls.includes("actinopt") || cls.includes("chondricht") || (cls === "" && (t?.g === "fish" || grp.includes("fish") || grp.includes("shark")));
    }
    if (key === "insect") return cls === "insecta" || (cls === "" && (t?.g === "insect" || grp.includes("insect") || grp.includes("butterfl")));
    if (key === "spider") {
      if (/spider crab|spider lily|spider plant|spider wasp|sea spider/.test(com)) return false;
      return cls === "arachnida" || (cls === "" && (t?.g === "spider" || grp.includes("spider") || grp.includes("arachn")));
    }
    if (key === "crustacean") {
      if (/horseshoe crab|crab spider|crabapple/.test(com) || cls === "merostomata" || ord === "xiphosura") return false;
      return cls === "malacostraca" || grp.includes("crustac") || fam.includes("portunidae") || (cls === "" && t?.g === "crustacean");
    }
    if (key === "mollusk") {
      if (/tortoiseshell|eggshell|nutshell/.test(com) || cls === "insecta") return false;
      return phy === "mollusca" || cls === "bivalvia" || cls === "gastropoda" || cls === "cephalopoda" || (phy === "" && (t?.g === "mollusk" || grp.includes("mollusk") || grp.includes("shell")));
    }
    return false;
  }

  function pickExtreme(enriched, filterFn, valFn, dir = "max") {
    let best = null;
    let bestVal = dir === "max" ? -Infinity : Infinity;
    for (const item of enriched) {
      if (!filterFn(item)) continue;
      const v = valFn(item);
      if (!Number.isFinite(v) || v <= 0) continue;
      if ((dir === "max" && v > bestVal) || (dir === "min" && v < bestVal)) {
        bestVal = v;
        best = { item, value: v };
      }
    }
    return best;
  }

  function computeCommunityRecords(allRows) {
    const rows = Array.isArray(allRows) ? allRows : [];
    const enriched = rows.map((r) => {
      const hit = lookupSpeciesTraits(r);
      return { row: r, traits: hit?.traits || null, exact: Boolean(hit?.exact) };
    });
    const matchedCount = enriched.filter((e) => e.traits !== null).length;

    const slots = [];
    const pushTraitSlot = (id, category, icon, title, filterFn, valFn, dir, fmtFn, modeTag = "") => {
      const win = pickExtreme(enriched, (e) => e.traits && filterFn(e), valFn, dir);
      if (!win) return;
      const r = win.item.row;
      slots.push({
        id, category, icon, title,
        row: r,
        statText: fmtFn(win.value, win.item.traits),
        sourceLabel: win.item.exact ? "Typical adult est." : "Genus est.",
        finderName: r.best_finder_name || "WildSpot Explorer",
        location: r.best_location || "",
        modeTag
      });
    };

    // Weight & Size — Overall & By Group
    const isWildAnimal = (e) => isWildLivingRow(e.row) && kingdomIs(e.row, "animalia");
    pushTraitSlot("c_heaviest_animal", "size", "🐋", "Heaviest Animal", isWildAnimal, (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_lightest_animal", "size", "🪶", "Lightest Animal", isWildAnimal, (e) => e.traits.massG, "min", fmtMass);
    pushTraitSlot("c_heaviest_mammal", "group", "🐘", "Heaviest Mammal", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "mammal"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_lightest_mammal", "group", "🐭", "Lightest Mammal", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "mammal"), (e) => e.traits.massG, "min", fmtMass);
    pushTraitSlot("c_heaviest_bird", "group", "🦢", "Heaviest Bird", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "bird"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_lightest_bird", "group", "🐦", "Lightest Bird", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "bird"), (e) => e.traits.massG, "min", fmtMass);
    pushTraitSlot("c_heaviest_reptile", "group", "🐊", "Heaviest Reptile", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "reptile"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_lightest_reptile", "group", "🦎", "Lightest Reptile", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "reptile"), (e) => e.traits.massG, "min", fmtMass);
    pushTraitSlot("c_heaviest_snake", "group", "🐍", "Heaviest Snake", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "snake"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_lightest_snake", "group", "🐍", "Lightest Snake", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "snake"), (e) => e.traits.massG, "min", fmtMass);
    pushTraitSlot("c_heaviest_turtle", "group", "🐢", "Heaviest Turtle / Tortoise", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "turtle"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_lightest_turtle", "group", "🐢", "Lightest Turtle / Tortoise", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "turtle"), (e) => e.traits.massG, "min", fmtMass);
    pushTraitSlot("c_heaviest_lizard", "group", "🦎", "Heaviest Lizard", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "lizard"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_heaviest_amphibian", "group", "🐸", "Heaviest Amphibian", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "amphibian"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_lightest_amphibian", "group", "🐸", "Lightest Amphibian", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "amphibian"), (e) => e.traits.massG, "min", fmtMass);
    pushTraitSlot("c_heaviest_fish", "group", "🦈", "Heaviest Fish / Shark", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "fish"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_lightest_fish", "group", "🐠", "Lightest Fish", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "fish"), (e) => e.traits.massG, "min", fmtMass);
    pushTraitSlot("c_heaviest_insect", "group", "🪲", "Heaviest Insect", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "insect"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_lightest_insect", "group", "🦟", "Lightest Insect", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "insect"), (e) => e.traits.massG, "min", fmtMass);
    pushTraitSlot("c_heaviest_spider", "group", "🕷️", "Heaviest Spider", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "spider"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_heaviest_crustacean", "group", "🦀", "Heaviest Crustacean", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "crustacean"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_heaviest_mollusk", "group", "🐚", "Heaviest Mollusk", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "mollusk"), (e) => e.traits.massG, "max", fmtMass);

    // Length & Wingspan
    pushTraitSlot("c_longest_animal", "length", "📏", "Longest Animal", isWildAnimal, (e) => e.traits.lengthCm, "max", fmtLen);
    pushTraitSlot("c_shortest_animal", "length", "🔹", "Shortest Animal", isWildAnimal, (e) => e.traits.lengthCm, "min", fmtLen);
    pushTraitSlot("c_longest_snake", "length", "🐍", "Longest Snake", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "snake"), (e) => e.traits.lengthCm, "max", fmtLen);
    pushTraitSlot("c_longest_lizard", "length", "🦎", "Longest Lizard", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "lizard"), (e) => e.traits.lengthCm, "max", fmtLen);
    pushTraitSlot("c_longest_mammal", "length", "🐋", "Longest Mammal", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "mammal"), (e) => e.traits.lengthCm, "max", fmtLen);
    pushTraitSlot("c_longest_fish", "length", "🐟", "Longest Fish", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "fish"), (e) => e.traits.lengthCm, "max", fmtLen);
    pushTraitSlot("c_longest_insect", "length", "🦗", "Longest Insect", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "insect"), (e) => e.traits.lengthCm, "max", fmtLen);
    pushTraitSlot("c_largest_wingspan_bird", "length", "🦅", "Largest Bird Wingspan", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "bird"), (e) => e.traits.wingspanCm, "max", fmtLen);
    pushTraitSlot("c_smallest_wingspan_bird", "length", "🪶", "Smallest Bird Wingspan", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "bird"), (e) => e.traits.wingspanCm, "min", fmtLen);
    pushTraitSlot("c_largest_wingspan_insect", "length", "🦋", "Largest Insect Wingspan", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "insect"), (e) => e.traits.wingspanCm, "max", fmtLen);

    // Speed
    pushTraitSlot("c_fastest_animal", "speed", "⚡", "Fastest Animal", isWildAnimal, (e) => e.traits.speedKmh, "max", (v, t) => fmtSpeed(v, t.speedMode));
    pushTraitSlot("c_slowest_animal", "speed", "🦥", "Slowest Animal", isWildAnimal, (e) => e.traits.speedKmh, "min", (v, t) => fmtSpeed(v, t.speedMode));
    pushTraitSlot("c_fastest_flyer", "speed", "✈️", "Fastest Flyer", (e) => isWildAnimal(e) && (e.traits.speedMode === "fly" || e.traits.speedMode === "dive"), (e) => e.traits.speedKmh, "max", (v, t) => fmtSpeed(v, t.speedMode));
    pushTraitSlot("c_fastest_runner", "speed", "🏃", "Fastest Runner", (e) => isWildAnimal(e) && e.traits.speedMode === "run", (e) => e.traits.speedKmh, "max", (v, t) => fmtSpeed(v, t.speedMode));
    pushTraitSlot("c_fastest_swimmer", "speed", "🏊", "Fastest Swimmer", (e) => isWildAnimal(e) && e.traits.speedMode === "swim", (e) => e.traits.speedKmh, "max", (v, t) => fmtSpeed(v, t.speedMode));
    pushTraitSlot("c_fastest_bird", "speed", "🦅", "Fastest Bird", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "bird"), (e) => e.traits.speedKmh, "max", (v, t) => fmtSpeed(v, t.speedMode));
    pushTraitSlot("c_fastest_mammal", "speed", "🐆", "Fastest Mammal", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "mammal"), (e) => e.traits.speedKmh, "max", (v, t) => fmtSpeed(v, t.speedMode));
    pushTraitSlot("c_fastest_reptile", "speed", "🦎", "Fastest Reptile", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "reptile"), (e) => e.traits.speedKmh, "max", (v, t) => fmtSpeed(v, t.speedMode));
    pushTraitSlot("c_fastest_fish", "speed", "🐟", "Fastest Fish", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "fish"), (e) => e.traits.speedKmh, "max", (v, t) => fmtSpeed(v, t.speedMode));
    pushTraitSlot("c_fastest_insect", "speed", "🐝", "Fastest Insect", (e) => isWildAnimal(e) && groupMatch(e.row, e.traits, "insect"), (e) => e.traits.speedKmh, "max", (v, t) => fmtSpeed(v, t.speedMode));

    // Power, Venom, Sound, Lifespan & Extremes
    pushTraitSlot("c_strongest_bite", "power", "🦷", "Strongest Bite Force", isWildAnimal, (e) => e.traits.bitePsi, "max", (v) => `~${Math.round(v).toLocaleString()} PSI`);
    pushTraitSlot("c_most_venomous", "power", "☠️", "Most Venomous / Toxic", isWildAnimal, (e) => e.traits.venomScore, "max", (v) => `Potency ${Math.round(v)}/100`);
    pushTraitSlot("c_loudest_animal", "power", "🔊", "Loudest Call", isWildAnimal, (e) => e.traits.loudDb, "max", (v) => `~${Math.round(v)} dB`);
    pushTraitSlot("c_longest_lived", "power", "⏳", "Longest-Lived Species", (e) => isWildLivingRow(e.row), (e) => e.traits.lifespanYrs, "max", fmtLife);
    pushTraitSlot("c_shortest_lived", "power", "⚡", "Shortest-Lived Adult", (e) => isWildLivingRow(e.row), (e) => e.traits.lifespanYrs, "min", fmtLife);
    pushTraitSlot("c_deepest_diver", "power", "🌊", "Deepest Diver", isWildAnimal, (e) => e.traits.diveM, "max", (v) => `~${Math.round(v * 3.28084).toLocaleString()} ft (${Math.round(v).toLocaleString()} m)`);
    pushTraitSlot("c_best_jumper", "power", "🦘", "Longest Jump", isWildAnimal, (e) => e.traits.jumpM, "max", (v) => `~${(v * 3.28084).toFixed(1)} ft (${v.toFixed(1)} m)`);

    // Plants & Fungi
    pushTraitSlot("c_tallest_plant", "plants", "🌲", "Tallest Plant / Tree", (e) => isWildLivingRow(e.row) && groupMatch(e.row, e.traits, "plant"), (e) => e.traits.heightCm, "max", fmtLen);
    pushTraitSlot("c_heaviest_plant", "plants", "🌳", "Largest / Heaviest Plant", (e) => isWildLivingRow(e.row) && groupMatch(e.row, e.traits, "plant"), (e) => e.traits.massG, "max", fmtMass);
    pushTraitSlot("c_smallest_plant", "plants", "🌸", "Smallest Plant", (e) => isWildLivingRow(e.row) && groupMatch(e.row, e.traits, "plant"), (e) => e.traits.heightCm, "min", fmtLen);
    pushTraitSlot("c_largest_fungus", "plants", "🍄", "Largest Fungus", (e) => isWildLivingRow(e.row) && groupMatch(e.row, e.traits, "fungus"), (e) => e.traits.massG, "max", fmtMass);

    // Live Community Stats (100% from real logged sightings!)
    if (rows.length) {
      const mostSighted = rows.slice().sort((a, b) => (Number(b.sighting_count) || 0) - (Number(a.sighting_count) || 0))[0];
      if (mostSighted && Number(mostSighted.sighting_count) > 0) {
        slots.push({
          id: "c_most_sighted", category: "stats", icon: "📸", title: "Most Sightings Logged",
          row: mostSighted,
          statText: `${Number(mostSighted.sighting_count).toLocaleString()} sightings`,
          sourceLabel: "Live Community Stat",
          finderName: mostSighted.best_finder_name || "WildSpot Community",
          location: mostSighted.best_location || ""
        });
      }
      const mostExpl = rows.slice().sort((a, b) => (Number(b.observer_count) || 0) - (Number(a.observer_count) || 0))[0];
      if (mostExpl && Number(mostExpl.observer_count) > 0) {
        slots.push({
          id: "c_most_explorers", category: "stats", icon: "👥", title: "Spotted by Most Explorers",
          row: mostExpl,
          statText: `${Number(mostExpl.observer_count).toLocaleString()} explorer${Number(mostExpl.observer_count) === 1 ? "" : "s"}`,
          sourceLabel: "Live Community Stat",
          finderName: mostExpl.best_finder_name || "WildSpot Community",
          location: mostExpl.best_location || ""
        });
      }
      const withFirst = rows.filter((r) => Boolean(r.first_sighted_at)).sort((a, b) => String(a.first_sighted_at).localeCompare(String(b.first_sighted_at)));
      if (withFirst.length) {
        const first = withFirst[0];
        slots.push({
          id: "c_first_discovery", category: "stats", icon: "📅", title: "First Community Discovery",
          row: first,
          statText: new Date(first.first_sighted_at).toLocaleDateString(),
          sourceLabel: "Live Community Stat",
          finderName: first.best_finder_name || "WildSpot Explorer",
          location: first.best_location || ""
        });
        const newest = withFirst[withFirst.length - 1];
        if (newest !== first) {
          slots.push({
            id: "c_newest_discovery", category: "stats", icon: "🆕", title: "Newest Species Discovered",
            row: newest,
            statText: new Date(newest.last_sighted_at || newest.first_sighted_at).toLocaleDateString(),
            sourceLabel: "Live Community Stat",
            finderName: newest.best_finder_name || "WildSpot Explorer",
            location: newest.best_location || ""
          });
        }
      }
    }

    // Tally record leaders (who holds the most Community records!)
    const leaderMap = new Map();
    slots.forEach((s) => {
      if (s.category === "stats") return;
      const name = String(s.finderName || "").trim();
      if (!name || name === "WildSpot Explorer" || name === "WildSpot Community") return;
      leaderMap.set(name, (leaderMap.get(name) || 0) + 1);
    });
    const leaders = Array.from(leaderMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return { slots, matchedCount, totalRows: rows.length, leaders };
  }

  return {
    RECORD_CATEGORIES,
    SCOPE_META,
    WORLD_RECORDS,
    lookupSpeciesTraits,
    computeUserRecordBadges,
    computeCommunityRecords
  };
})();
