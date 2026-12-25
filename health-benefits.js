/* ==========================================================================
   WildSpot — Evidence-Graded Health Benefits & Medical Research Database
   Curated offline profiles (works with zero AI key) + AI schema helper.
   ALWAYS separates Human Clinical Studies vs Lab/Animal Research vs
   Traditional Use vs Medical/Biotech Discoveries, with strict safety &
   lookalike warnings. Educational only — never medical advice.
   ========================================================================== */

window.WILDSPOT_HEALTH = (() => {
  "use strict";

  const EVIDENCE_META = {
    human: { label: "Human Studies", cls: "hb-ev-human" },
    lab: { label: "Lab / Animal Research", cls: "hb-ev-lab" },
    traditional: { label: "Traditional Use", cls: "hb-ev-trad" },
    biotech: { label: "Medical / Biotech Discovery", cls: "hb-ev-bio" }
  };

  // Curated profiles (strict kingdom guard so e.g. insects never match host plants!)
  const HEALTH_PROFILES = [
    {
      id: "lions_mane",
      title: "Lion's Mane Mushroom",
      kingdom: "fungi",
      match: {
        sci: ["hericium erinaceus", "hericium americanum", "hericium coralloides"],
        common: ["lion's mane", "lions mane", "bearded tooth", "pom pom mushroom", "yamabushitake", "bear's head tooth", "coral tooth"]
      },
      summary: "One of the most widely studied functional mushrooms in the world — famous for unique compounds (hericenones & erinacines) researched for brain, nerve, mood, gut, and immune health.",
      compounds: ["Hericenones", "Erinacines", "Beta-glucans", "Ergothioneine", "Polysaccharides", "B Vitamins", "Zinc", "Potassium"],
      benefits: [
        { icon: "🧠", title: "Cognitive Function & Memory Support", evidence: "human", detail: "Small randomized human trials (mostly in older adults with mild cognitive complaints) reported modest improvements in memory and cognitive test scores while taking Lion's Mane consistently, with scores returning toward baseline after stopping." },
        { icon: "⚡", title: "Nerve Growth Factor (NGF) Stimulation", evidence: "lab", detail: "Compounds called hericenones (fruiting body) and erinacines (mycelium) stimulated Nerve Growth Factor (NGF) production in lab and animal studies — a key protein that helps maintain and repair neurons." },
        { icon: "😌", title: "Mood, Stress & Mild Anxiety Support", evidence: "human", detail: "Preliminary small human studies found reduced self-reported feelings of mild anxiety, irritability, and stress after 4 weeks of Lion's Mane intake, possibly linked to reduced inflammation and neurogenesis support." },
        { icon: "🛡️", title: "Immune System Modulation", evidence: "lab", detail: "Rich in beta-glucan polysaccharides that interact with gut-associated immune cells and macrophages in animal/cell research, helping support balanced immune responses." },
        { icon: "🦠", title: "Gut Lining & Digestive Microbiome Support", evidence: "lab", detail: "Preclinical studies show Lion's Mane extracts act as a prebiotic, help protect the stomach/intestinal lining from ulcer-like irritation, and may inhibit H. pylori growth in vitro." },
        { icon: "🔥", title: "Anti-Inflammatory & Antioxidant Activity", evidence: "lab", detail: "Contains ergothioneine, glutathione precursors, and phenolics that help neutralize oxidative stress and lower inflammatory signaling markers in cell and animal models." },
        { icon: "🩹", title: "Peripheral Nerve Recovery Research", evidence: "lab", detail: "Animal injury models suggest Lion's Mane extracts may accelerate functional recovery and myelin regeneration after crush-type peripheral nerve injuries." },
        { icon: "❤️", title: "Metabolic & Heart Health Research", evidence: "lab", detail: "Preclinical studies report possible support for healthy blood-sugar regulation (alpha-glucosidase inhibition), triglyceride balance, and reduced LDL oxidation." },
        { icon: "😴", title: "Sleep Quality & Alertness Research", evidence: "human", detail: "Small exploratory human studies noticed slight improvements in subjective sleep quality and perceived daytime focus, though much larger trials are needed." },
        { icon: "🍳", title: "Nutrient-Dense Culinary Superfood", evidence: "human", detail: "Delicious lobster/crab-like texture packed with plant-like protein, dietary fiber, potassium, phosphorus, zinc, copper, and B vitamins — low in calories and naturally sodium-free." }
      ],
      safety: "Generally well-tolerated as a cooked food. Mild skin itchiness or stomach upset can occur in rare sensitive individuals. Stop before surgery if advised and consult a doctor if taking blood thinners, diabetes meds, or immunosuppressants — or if you have mushroom allergies. Lookalike note: Hericium species have NO deadly lookalikes in North America, though always verify cascading white spines on hardwood."
    },
    {
      id: "reishi",
      title: "Reishi / Lingzhi Mushroom",
      kingdom: "fungi",
      match: {
        sci: ["ganoderma lucidum", "ganoderma curtisii", "ganoderma tsugae", "ganoderma sessile", "ganoderma applanatum"],
        common: ["reishi", "lingzhi", "golden reishi", "varnish shelf", "hemlock varnish shelf", "artist's conk"]
      },
      summary: "Used for over 2,000 years in East Asian herbal traditions as the 'Mushroom of Immortality' — prized for bitter triterpenes and beta-glucans.",
      compounds: ["Triterpenes (Ganoderic Acids)", "Beta-glucans", "Peptidoglycans", "Sterols"],
      benefits: [
        { icon: "🛡️", title: "Immune Modulation & Support", evidence: "human", detail: "Beta-glucan polysaccharides have been studied in small clinical trials for supporting white blood cell activity and immune resilience." },
        { icon: "😌", title: "Fatigue, Stress & Well-Being", evidence: "human", detail: "Small human studies suggest modest reductions in fatigue and improved subjective well-being in adults experiencing chronic stress." },
        { icon: "😴", title: "Restful Sleep Support (Traditional)", evidence: "traditional", detail: "Traditionally steeped as a calming evening tea or extract to promote relaxation and sleep quality." },
        { icon: "🔥", title: "Antioxidant & Liver-Protective Lab Findings", evidence: "lab", detail: "Ganoderic acid triterpenes demonstrate strong antioxidant and liver-supporting activity in cell and animal studies." },
        { icon: "❤️", title: "Cardiovascular & Blood Pressure Research", evidence: "lab", detail: "Preliminary studies explore modest effects on blood lipids and blood pressure, though human results remain mixed." }
      ],
      safety: "Woody & very bitter — prepared as tea, decoction, or extract (not eaten raw). May interact with blood thinners, blood-pressure meds, and diabetes drugs. Rare reports of liver irritation exist with concentrated long-term powdered supplements."
    },
    {
      id: "turkey_tail",
      title: "Turkey Tail Mushroom",
      kingdom: "fungi",
      match: {
        sci: ["trametes versicolor", "coriolus versicolor"],
        common: ["turkey tail"]
      },
      summary: "One of the most rigorously researched medicinal mushrooms in modern oncology-adjacent immunology due to its PSK & PSP polysaccharide peptides.",
      compounds: ["PSK (Krestin)", "PSP", "Beta-glucans", "Phenolic Antioxidants", "Flavonoids"],
      benefits: [
        { icon: "🛡️", title: "Clinically Studied Immune Adjunct (PSK)", evidence: "human", detail: "Purified polysaccharide-K (PSK) from Turkey Tail has been an approved supportive cancer-therapy adjunct in Japan for decades alongside conventional care." },
        { icon: "🦠", title: "Prebiotic Gut Microbiome Support", evidence: "human", detail: "Small human feeding studies show PSP acts as a prebiotic that helps beneficial gut bacteria (like Bifidobacterium & Lactobacillus) thrive." },
        { icon: "🔥", title: "Rich Antioxidant Profile", evidence: "lab", detail: "Contains 35+ phenolic compounds including quercetin and baicalein, supporting oxidative-stress defense." },
        { icon: "☕", title: "Traditional Immune Tea", evidence: "traditional", detail: "Long steeped as a hardy broth or medicinal tea during cold/winter seasons." }
      ],
      safety: "Too tough/leathery to chew like a button mushroom — typically simmered into teas/broths. Consult an oncologist or physician before taking supplements alongside medical treatment. Verify true Turkey Tail has tiny bright-white pores underneath (not smooth/brown like false turkey tail)."
    },
    {
      id: "chicken_of_the_woods",
      title: "Chicken of the Woods",
      kingdom: "fungi",
      match: {
        sci: ["laetiporus sulphureus", "laetiporus cincinnatus"],
        common: ["chicken of the woods", "sulfur shelf", "sulphur shelf"]
      },
      summary: "A vivid orange-yellow bracket mushroom prized for its poultry-like culinary texture and studied antioxidants.",
      compounds: ["Beta-glucans", "Protein", "Potassium", "Fiber", "Carotenoids"],
      benefits: [
        { icon: "🍳", title: "High-Fiber Culinary Protein Alternative", evidence: "human", detail: "Low in calories and fat with satisfying meaty texture, dietary fiber, potassium, and Vitamin C." },
        { icon: "🔥", title: "Antioxidant & Antimicrobial Lab Studies", evidence: "lab", detail: "Extracts demonstrate antioxidant and mild antibacterial activity in vitro." }
      ],
      safety: "Must be thoroughly cooked! Never eat specimens growing on conifers, eucalyptus, locust, or toxic yew trees (can cause GI upset). Try a tiny cooked bite first because ~10% of people experience digestive sensitivity."
    },
    {
      id: "chaga",
      title: "Chaga Mushroom",
      kingdom: "fungi",
      match: {
        sci: ["inonotus obliquus"],
        common: ["chaga"]
      },
      summary: "A charcoal-black sterile conk growing on northern birch trees, exceptionally rich in melanin and antioxidant polyphenols.",
      compounds: ["Betulin / Betulinic Acid", "Melanin", "Beta-glucans", "Polyphenols"],
      benefits: [
        { icon: "🔥", title: "Exceptionally High Antioxidant Capacity", evidence: "lab", detail: "Ranks among the highest natural ORAC antioxidant scores studied in vitro." },
        { icon: "🛡️", title: "Immune & Inflammation Lab Research", evidence: "lab", detail: "Polysaccharides and betulinic acid are studied for modulating inflammatory cytokines in animal models." },
        { icon: "☕", title: "Traditional Northern Birch Tea", evidence: "traditional", detail: "Historically brewed for centuries across Siberia, Russia, and Northern Europe as a warming tonic." }
      ],
      safety: "HIGH in oxalates — excessive concentrated use has been linked to kidney stones and kidney damage. May interact with blood thinners and diabetes medications."
    },
    {
      id: "shiitake",
      title: "Shiitake Mushroom",
      kingdom: "fungi",
      match: {
        sci: ["lentinula edodes"],
        common: ["shiitake"]
      },
      summary: "A globally beloved edible mushroom with strong clinical data supporting heart, immune, and Vitamin D nutrition.",
      compounds: ["Lentinan", "Eritadenine", "Ergosterol (Vitamin D2)", "Beta-glucans", "B Vitamins"],
      benefits: [
        { icon: "🛡️", title: "Immune Function Support", evidence: "human", detail: "A 4-week human trial found daily cooked shiitake improved key immune markers (sIgA, T-cell proliferation) and lowered CRP inflammation." },
        { icon: "❤️", title: "Cholesterol & Heart Support", evidence: "lab", detail: "Contains eritadenine and beta-glucans that help support healthy cholesterol levels in animal studies." },
        { icon: "☀️", title: "Natural Vitamin D2 Source", evidence: "human", detail: "Sun-exposed or UV-treated shiitakes supply substantial plant-friendly Vitamin D2." }
      ],
      safety: "Always cook thoroughly — raw or undercooked shiitake can trigger 'shiitake dermatitis', an itchy whiplash-like skin rash in sensitive people."
    },
    {
      id: "maitake",
      title: "Maitake / Hen of the Woods",
      kingdom: "fungi",
      match: {
        sci: ["grifola frondosa"],
        common: ["maitake", "hen of the woods", "sheep's head"]
      },
      summary: "Delicate clustered autumn oak mushroom studied for immune D-fraction polysaccharides and metabolic support.",
      compounds: ["D-Fraction Beta-glucans", "Potassium", "Vitamin D2", "B Vitamins", "Antioxidants"],
      benefits: [
        { icon: "🛡️", title: "Immune Support (D-Fraction)", evidence: "lab", detail: "Unique protein-bound beta-glucan fractions stimulate immune NK cells and macrophages in lab models." },
        { icon: "🩸", title: "Healthy Blood Sugar Research", evidence: "lab", detail: "Animal and early exploratory studies suggest possible improvements in insulin sensitivity." },
        { icon: "🍳", title: "Nutrient-Dense Edible", evidence: "human", detail: "Provides fiber, Vitamin D, niacin, riboflavin, and potassium with rich savory flavor." }
      ],
      safety: "Monitor carefully if taking blood-sugar or blood-pressure medications. Cook thoroughly before eating."
    },
    {
      id: "giant_puffball",
      title: "Giant Puffball",
      kingdom: "fungi",
      match: {
        sci: ["calvatia gigantea"],
        common: ["giant puffball"]
      },
      summary: "Soccer-ball-sized white mushroom known as a mild culinary favorite and historic folk wound dressing.",
      compounds: ["Protein", "Fiber", "Iron", "Potassium", "Calvacin (researched)"],
      benefits: [
        { icon: "🍳", title: "Low-Calorie Culinary Sponge", evidence: "human", detail: "Mild flavor and tofu-like texture — rich in protein, dietary fiber, and minerals when pure white inside." },
        { icon: "🩹", title: "Historical Styptic Lore (Folk Use)", evidence: "traditional", detail: "Dry mature spores were historically dusted on minor scrapes in folk traditions (not sterile — do not use today!)." }
      ],
      safety: "ALWAYS slice straight down the middle! Only pure, uniform, marshmallow-white flesh is edible — discard immediately if yellow/purple/brown or if you see ANY hint of gills/mushroom outline inside (could be a deadly Amanita egg!)."
    },
    {
      id: "chanterelle",
      title: "Chanterelle Mushroom",
      kingdom: "fungi",
      match: {
        sci: ["cantharellus cibarius", "cantharellus lateritius"],
        common: ["chanterelle", "golden chanterelle", "smooth chanterelle"]
      },
      summary: "Apricot-scented golden forest mushroom naturally rich in carotenoids and Vitamin D.",
      compounds: ["Beta-carotene", "Vitamin D2", "Potassium", "Iron", "Fiber"],
      benefits: [
        { icon: "👁️", title: "Vitamin A / Carotenoids & Vitamin D2", evidence: "human", detail: "Provides beta-carotene (Vitamin A precursor for eye/skin health) and naturally occurring Vitamin D2." },
        { icon: "🔥", title: "Antioxidant & Iron Nutrition", evidence: "lab", detail: "Contains modest iron, potassium, and antioxidant phenolics." }
      ],
      safety: "Know the difference from the toxic Jack-o'-lantern mushroom (Omphalotus): true chanterelles have blunt, forked false ridges, white flesh inside, and grow on soil (not clustered on wood)."
    },
    {
      id: "elderberry",
      title: "Elderberry",
      kingdom: "plantae",
      match: {
        sci: ["sambucus canadensis", "sambucus nigra"],
        common: ["elderberry", "american elderberry", "black elderberry"]
      },
      summary: "Deep-purple antioxidant berries clinically studied for helping shorten common cold and flu symptoms when properly cooked.",
      compounds: ["Anthocyanins", "Vitamin C", "Quercetin", "Flavonoids", "Dietary Fiber"],
      benefits: [
        { icon: "🤧", title: "Cold & Flu Symptom Duration", evidence: "human", detail: "Several small randomized clinical trials reported shorter duration and reduced severity of cold/flu symptoms when standardized elderberry syrup was started within 48 hours." },
        { icon: "🔥", title: "Powerful Anthocyanin Antioxidants", evidence: "lab", detail: "Contains higher anthocyanin density than many common berries, helping combat oxidative stress." },
        { icon: "🛡️", title: "Vitamin C & Immune Support", evidence: "human", detail: "Rich in Vitamin C, potassium, and flavonols supporting everyday immune nutrition." }
      ],
      safety: "CRITICAL SAFETY: NEVER eat raw elderberries, stems, bark, leaves, or roots — they contain cyanogenic glycosides that cause nausea/vomiting! Always cook ripe dark-purple/black berries thoroughly and strain seeds/stems."
    },
    {
      id: "saw_palmetto",
      title: "Saw Palmetto",
      kingdom: "plantae",
      match: {
        sci: ["serenoa repens"],
        common: ["saw palmetto"]
      },
      summary: "Florida's iconic hardy fan palm whose berries have been widely researched for prostate and hair-follicle biology.",
      compounds: ["Fatty Acids", "Phytosterols", "Flavonoids", "Beta-sitosterol"],
      benefits: [
        { icon: "🩺", title: "Prostate / Urinary Support (Mixed Evidence)", evidence: "human", detail: "Widely studied for benign prostatic hyperplasia (BPH) symptoms; some trials show mild relief while major reviews note results are mixed compared to prescription meds." },
        { icon: "💇", title: "Hair-Density Research (DHT Pathway)", evidence: "human", detail: "Small clinical studies suggest mild 5-alpha-reductase inhibition may modestly support hair fullness in pattern hair loss." }
      ],
      safety: "Can interact with hormone therapies and blood thinners. Not recommended during pregnancy or nursing. Sharp leaf petioles can slice skin when harvesting."
    },
    {
      id: "dandelion",
      title: "Dandelion",
      kingdom: "plantae",
      match: {
        sci: ["taraxacum officinale"],
        common: ["dandelion", "common dandelion"]
      },
      summary: "Far more than a lawn 'weed' — an ultra-nutritious edible plant packed with vitamins, minerals, and prebiotic root fiber.",
      compounds: ["Vitamins A, C & K", "Potassium", "Inulin (Prebiotic)", "Iron", "Calcium", "Luteolin"],
      benefits: [
        { icon: "🥬", title: "Vitamin & Mineral Powerhouse", evidence: "human", detail: "Leaves rival spinach and kale for Vitamins K, A, and C, calcium, iron, and potassium." },
        { icon: "🦠", title: "Prebiotic Gut Fiber (Inulin)", evidence: "human", detail: "Roasted/dried roots contain abundant inulin fiber that feeds beneficial gut bacteria." },
        { icon: "💧", title: "Gentle Diuretic & Liver Tradition", evidence: "traditional", detail: "Traditionally used as a potassium-rich spring tonic and mild natural diuretic." }
      ],
      safety: "Avoid picking lawns sprayed with herbicides or pet waste. Use caution if allergic to ragweed/daisies or taking diuretic/lithium medications."
    },
    {
      id: "prickly_pear",
      title: "Prickly Pear Cactus",
      kingdom: "plantae",
      match: {
        sci: ["opuntia humifusa", "opuntia ficus-indica", "opuntia"],
        common: ["prickly pear", "eastern prickly pear", "nopal"]
      },
      summary: "Desert and coastal cactus offering hydrating fruits (tunas) and fiber-rich pads (nopales).",
      compounds: ["Soluble Fiber (Mucilage)", "Betalain Antioxidants", "Vitamin C", "Magnesium", "Potassium"],
      benefits: [
        { icon: "🩸", title: "Post-Meal Blood Sugar Support", evidence: "human", detail: "Small clinical studies show cooked nopal pads help blunt post-meal blood-sugar spikes thanks to viscous soluble fiber." },
        { icon: "🔥", title: "Betalain Antioxidant Activity", evidence: "lab", detail: "Deep magenta fruits contain potent betalain pigments studied for inflammation and oxidative-stress reduction." },
        { icon: "💧", title: "Hydration & Digestive Fiber", evidence: "human", detail: "Low-calorie source of fiber, electrolytes, and Vitamin C." }
      ],
      safety: "Watch out for tiny barbed hair-spines (glochids) on pads and fruits — singe, peel, and wear thick gloves before handling."
    },
    {
      id: "yaupon_holly",
      title: "Yaupon Holly",
      kingdom: "plantae",
      match: {
        sci: ["ilex vomitoria"],
        common: ["yaupon holly", "yaupon"]
      },
      summary: "North America's ONLY native caffeinated plant — roasted leaves brew a smooth, low-tannin antioxidant herbal tea.",
      compounds: ["Caffeine", "Theobromine", "Polyphenols", "Chlorogenic Acid", "Rutin"],
      benefits: [
        { icon: "⚡", title: "Smooth Natural Energy & Focus", evidence: "human", detail: "Pairs natural caffeine with cacao-like theobromine for gentler alertness without harsh bitterness." },
        { icon: "🔥", title: "Rich Antioxidant Polyphenols", evidence: "lab", detail: "Contains antioxidant levels comparable to green tea and yerba mate." },
        { icon: "🍵", title: "Indigenous Ceremonial Tea Heritage", evidence: "traditional", detail: "Brewed for centuries by Southeastern Native American nations." }
      ],
      safety: "Use ONLY the toasted/dried leaves for tea — the bright red berries can cause severe stomach upset and vomiting if swallowed."
    },
    {
      id: "pine_tree",
      title: "Pine Trees (Needles & Bark)",
      kingdom: "plantae",
      match: {
        sci: ["pinus palustris", "pinus elliottii", "pinus taeda", "pinus strobus", "pinus"],
        common: ["longleaf pine", "slash pine", "loblolly pine", "eastern white pine", "pine"]
      },
      summary: "Evergreen conifers rich in Vitamin C, antioxidant polyphenols, and stress-lowering aromatic phytoncides.",
      compounds: ["Vitamin C", "Phytoncides (Pinene)", "Polyphenols", "Shikimic Acid", "Proanthocyanidins"],
      benefits: [
        { icon: "🌲", title: "Forest Bathing & Stress Reduction", evidence: "human", detail: "Aromatic pinene phytoncides inhaled in pine forests are linked in Japanese/Korean clinical studies to lower cortisol and calmer blood pressure." },
        { icon: "🍊", title: "Historical Vitamin C Tea", evidence: "traditional", detail: "Steeped needles provided vital Vitamin C for Indigenous peoples and winter travelers." },
        { icon: "🔥", title: "Antioxidant Bark Extract Research", evidence: "human", detail: "Standardized maritime pine bark extract (Pycnogenol) has human research supporting circulation and inflammation balance." }
      ],
      safety: "CRITICAL: Avoid toxic Yew (Taxus), Norfolk Island Pine, and Ponderosa Pine needles (unsafe during pregnancy). Never boil needles — steep in hot (not boiling) water."
    },
    {
      id: "live_oak",
      title: "Oak Trees (Live / White Oak)",
      kingdom: "plantae",
      match: {
        sci: ["quercus virginiana", "quercus alba", "quercus"],
        common: ["southern live oak", "live oak", "white oak"]
      },
      summary: "Iconic canopy trees whose bark tannins have classic astringent heritage and whose leached acorns are a mineral-rich food.",
      compounds: ["Tannins", "Quercetin", "Fiber", "Healthy Unsaturated Fats (leached acorns)"],
      benefits: [
        { icon: "🩹", title: "Traditional Astringent Bark Compresses", evidence: "traditional", detail: "Tannin-rich bark washes were historically used topically for minor rashes, scrapes, and irritated skin." },
        { icon: "🌰", title: "Nutrient-Dense Acorns (When Leached)", evidence: "traditional", detail: "Once tannins are completely leached out in water, acorn flour provides healthy fats, fiber, and minerals." }
      ],
      safety: "NEVER eat raw unleached acorns — high tannins cause bitter stomach pain and can harm kidneys in excess."
    },
    {
      id: "beautyberry",
      title: "American Beautyberry",
      kingdom: "plantae",
      match: {
        sci: ["callicarpa americana"],
        common: ["american beautyberry", "beautyberry"]
      },
      summary: "Electric-purple autumn shrub studied by USDA scientists for a remarkably effective natural insect-repelling leaf compound.",
      compounds: ["Callicarpenal", "Intermedeol", "Anthocyanins", "Vitamin C"],
      benefits: [
        { icon: "🦟", title: "Natural Mosquito-Repelling Leaf Compounds", evidence: "lab", detail: "USDA research found crushed leaves contain callicarpenal and intermedeol — compounds comparable to DEET in preliminary lab mosquito-repellency tests!" },
        { icon: "🔥", title: "Anthocyanin Berry Antioxidants", evidence: "lab", detail: "Cooked purple berries are packed with antioxidant pigments and traditionally made into jelly." }
      ],
      safety: "Test a small patch of crushed leaf on skin first if sensitive. Raw berries are bitter/astringent and best eaten cooked into jelly in moderation."
    },
    {
      id: "magnolia",
      title: "Magnolia Tree",
      kingdom: "plantae",
      match: {
        sci: ["magnolia grandiflora", "magnolia virginiana", "magnolia officinalis"],
        common: ["southern magnolia", "magnolia", "sweetbay magnolia"]
      },
      summary: "Ancient flowering trees containing aromatic compounds (honokiol & magnolol) studied for calm, sleep, and anti-inflammatory balance.",
      compounds: ["Honokiol", "Magnolol", "Aromatic Volatile Oils"],
      benefits: [
        { icon: "😌", title: "Calming & Sleep Support Research", evidence: "human", detail: "Standardized Magnolia officinalis bark extracts show modest reductions in stress/cortisol and sleep-onset support in small human trials." },
        { icon: "🔥", title: "Anti-Inflammatory & Antioxidant Activity", evidence: "lab", detail: "Honokiol and magnolol exhibit strong anti-inflammatory activity in preclinical models." }
      ],
      safety: "Concentrated bark extracts can cause drowsiness and interact with sedative medications. Avoid self-medicating during pregnancy."
    },
    {
      id: "white_clover",
      title: "White / Red Clover",
      kingdom: "plantae",
      match: {
        sci: ["trifolium repens", "trifolium pratense"],
        common: ["white clover", "red clover", "clover"]
      },
      summary: "Edible lawn legumes rich in trace minerals and isoflavones studied for gentle antioxidant and hormonal-balance support.",
      compounds: ["Isoflavones", "Calcium", "Magnesium", "Vitamin C", "Protein"],
      benefits: [
        { icon: "🌸", title: "Isoflavone Menopause Symptom Research", evidence: "human", detail: "Red clover extracts have mixed-to-modest human trial evidence for easing mild hot flashes." },
        { icon: "🍵", title: "Mineral-Rich Traditional Tea", evidence: "traditional", detail: "Dried blossoms were traditionally brewed as soothing spring tonics." }
      ],
      safety: "Avoid concentrated extracts if pregnant, nursing, taking blood thinners, or managing hormone-sensitive conditions. Never harvest sprayed lawns."
    },
    {
      id: "honey_bee",
      title: "Western Honey Bee (Raw Honey)",
      kingdom: "animalia",
      match: {
        sci: ["apis mellifera"],
        common: ["western honey bee", "honey bee", "honeybee"]
      },
      summary: "Beyond pollinating ~1/3 of our food crops, honey bees produce raw honey, propolis, and medical-grade dressings backed by human clinical trials.",
      compounds: ["Enzymes", "Hydrogen Peroxide Activity", "Polyphenols", "Propolis Flavonoids"],
      benefits: [
        { icon: "🍯", title: "Soothing Coughs (Age 1+)", evidence: "human", detail: "Multiple clinical studies show a spoonful of honey can soothe nighttime coughs in children over 1 and adults as effectively as some OTC syrups." },
        { icon: "🩹", title: "Medical-Grade Wound Care", evidence: "human", detail: "Sterilized medical-grade honey (e.g. Manuka) is FDA-cleared for certain burns and chronic wounds due to gentle antibacterial properties." },
        { icon: "🛡️", title: "Propolis Oral & Throat Research", evidence: "lab", detail: "Bee propolis resin exhibits strong antimicrobial and antioxidant activity in lab and small oral-care studies." }
      ],
      safety: "CRITICAL: NEVER give honey to infants under 12 months old due to deadly infant botulism risk! Bee stings can trigger life-threatening anaphylaxis — call 911 immediately for throat/face swelling or trouble breathing."
    },
    {
      id: "horseshoe_crab",
      title: "Atlantic Horseshoe Crab",
      kingdom: "animalia",
      match: {
        sci: ["limulus polyphemus"],
        common: ["horseshoe crab", "atlantic horseshoe crab"]
      },
      summary: "One of modern medicine's greatest unsung heroes — its bright blue blood literally helps keep vaccines, IV lines, and surgeries safe worldwide!",
      compounds: ["LAL (Limulus Amebocyte Lysate)", "Hemocyanin (Copper-based Blue Blood)"],
      benefits: [
        { icon: "💉", title: "Vaccine & IV Endotoxin Safety Testing", evidence: "biotech", detail: "Special cells in horseshoe crab blue blood clot instantly around microscopic bacterial endotoxins — used globally to verify safety of virtually every vaccine, injectable drug, and medical implant." },
        { icon: "👁️", title: "Nobel-Prize Vision Research", evidence: "biotech", detail: "Its huge optic nerve helped scientists win the 1967 Nobel Prize for discovering how eyes process contrast and signals." }
      ],
      safety: "Protected living marvel — never disturb nesting crabs or remove them from beaches. Modern synthetic alternatives (rFC) are actively helping reduce wild harvesting!"
    },
    {
      id: "axolotl",
      title: "Axolotl",
      kingdom: "animalia",
      match: {
        sci: ["ambystoma mexicanum"],
        common: ["axolotl"]
      },
      summary: "Superstar of regenerative medicine research — capable of rebuilding entire limbs, jaws, heart muscle, and spinal cord without scars.",
      compounds: ["Regenerative Blastema Signals", "Macrophage Repair Pathways"],
      benefits: [
        { icon: "🧬", title: "Scar-Free Tissue & Organ Regeneration Model", evidence: "biotech", detail: "Scientists study its genome and immune signaling to unlock future human therapies for spinal cord injuries, heart damage, and burn scarring." }
      ],
      safety: "Critically endangered in its native Mexico City lakes — admire responsibly and never release captive pets into the wild."
    },
    {
      id: "tardigrade",
      title: "Tardigrade (Water Bear)",
      kingdom: "animalia",
      match: {
        sci: ["hypsibius exemplaris", "milnesium tardigradum"],
        common: ["tardigrade", "water bear"]
      },
      summary: "Microscopic extremophile inspiring futuristic medicine preservation and cellular radiation protection.",
      compounds: ["Dsup (Damage Suppressor Protein)", "CAHS Bioglass Proteins"],
      benefits: [
        { icon: "🧬", title: "Radiation Protection & Vaccine Preservation", evidence: "biotech", detail: "Dsup proteins shielded human DNA from radiation in lab cells, and bioglass proteins are studied to keep life-saving vaccines stable without refrigerators!" }
      ],
      safety: "Completely harmless microscopic wildlife living on damp moss and lichen worldwide."
    },
    {
      id: "pit_vipers",
      title: "Pit Vipers / Copperhead / Rattlesnakes",
      kingdom: "animalia",
      match: {
        sci: ["crotalus adamanteus", "agkistrodon contortrix", "agkistrodon piscivorus", "crotalus horridus"],
        common: ["eastern diamondback rattlesnake", "copperhead", "cottonmouth", "timber rattlesnake"]
      },
      summary: "While dangerous to handle, pit viper venom proteins have directly inspired major modern heart, stroke, and clotting medications!",
      compounds: ["Metalloproteinases", "Disintegrins", "ACE-Inhibiting Peptides (related vipers)"],
      benefits: [
        { icon: "❤️", title: "Blood-Pressure & Anti-Clotting Drug Inspiration", evidence: "biotech", detail: "Viper venom peptides led directly to ACE inhibitors (like captopril) and anti-platelet heart medications used by millions daily worldwide." },
        { icon: "🔬", title: "Cancer & Nerve Research", evidence: "lab", detail: "Venom disintegrin proteins are actively studied to block blood-vessel growth and metastasis in lab cancer models." }
      ],
      safety: "EXTREME CAUTION: Admire from 15+ ft away! Never attempt to touch, catch, or kill — most bites happen during handling. Call 911 immediately if bitten."
    }
  ];

  // Kingdom guard matching records.js
  function inferKingdom(sp) {
    const k = String(sp?.kingdom || "").trim().toLowerCase();
    if (k === "animalia" || k === "plantae" || k === "fungi") return k;
    const cls = String(sp?.taxClass || sp?.tax_class || "").trim().toLowerCase();
    const grp = String(sp?.group || sp?.tax_group || "").trim().toLowerCase();
    if (/aves|mammalia|reptilia|amphibia|actinopterygii|chondrichthyes|insecta|arachnida|malacostraca|bivalvia|gastropoda|cephalopoda|merostomata/.test(cls)) return "animalia";
    if (/bird|mammal|reptil|amphib|fish|shark|insect|butterfl|moth|spider|arachn|crustac|mollusk|shell/.test(grp)) return "animalia";
    if (/magnoliopsida|liliopsida|pinopsida|polypodiopsida|bryopsida/.test(cls) || /tree|plant|flower|fern|moss|grass|cactus|palm|vine/.test(grp)) return "plantae";
    if (/agaricomycetes|sordariomycetes/.test(cls) || /fung|mushroom|lichen/.test(grp)) return "fungi";
    return "";
  }

  function escapeRe(s) {
    return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function getHealthBenefits(sp) {
    if (!sp) return null;
    const rk = inferKingdom(sp);
    const sci = String(sp.scientificName || sp.scientific_name || "").trim().toLowerCase();
    const com = String(sp.commonName || sp.common_name || "").trim().toLowerCase();

    for (const p of HEALTH_PROFILES) {
      if (rk && p.kingdom && rk !== p.kingdom) continue;
      if (sci && (p.match.sci || []).some((m) => sci === m || sci.startsWith(m + " ") || (m.includes(" ") && sci.includes(m)))) {
        return p;
      }
      if (com && (p.match.common || []).some((m) => com === m || (m.length >= 6 && new RegExp(`(?:^|\\s|\\()${escapeRe(m)}(?:$|\\s|\\))`).test(com)))) {
        return p;
      }
    }
    return null;
  }

  return {
    EVIDENCE_META,
    HEALTH_PROFILES,
    getHealthBenefits
  };
})();
