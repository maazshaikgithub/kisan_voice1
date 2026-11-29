import { AgriculturalRecord } from '../types';

export const AGRICULTURAL_KNOWLEDGE: AgriculturalRecord[] = [
  // 1. COTTON - Magnesium Deficiency (Reddening & Yellowing)
  {
    id: 'cotton-mg-deficiency',
    crop: 'Cotton',
    variety: 'Bt Cotton / Hybrid varieties',
    state: 'Andhra Pradesh & Telangana, Maharashtra, Gujarat',
    district: 'Guntur, Warangal, Nalgonda, Adilabad, Kurnool',
    season: 'Kharif',
    category: 'fertilizer',
    problemName: {
      en: 'Magnesium Deficiency & Leaf Reddening',
      te: 'ప్రత్తిలో మెగ్నీషియం లోపం మరియు ఆకు ఎరుపు/పసుపు మచ్చలు',
      hi: 'कपास में मैग्नीशियम की कमी और पत्तियों का लाल/पीला होना'
    },
    symptoms: {
      en: [
        'Lower and middle leaves show purplish-red or yellow discoloration between veins',
        'Leaf veins remain green while interveinal areas turn yellow and eventually reddish-purple',
        'Affected leaves become brittle and drop prematurely',
        'Boll development and lint quality are reduced'
      ],
      te: [
        'మొక్క క్రింది మరియు మధ్య ఆకులు ఈనెలు ఆకుపచ్చగా ఉండి మధ్య భాగం పసుపు లేదా ఎరుపు-ఊదా రంగులోకి మారుతుంది',
        'ఈనెల మధ్య భాగం ఎండి రాలిపోవడం',
        'కాయలు చిన్నవిగా మారి దిగుబడి తగ్గడం'
      ],
      hi: [
        'निचली और मध्यम पत्तियों की नसें हरी रहती हैं जबकि बीच का भाग पीला और बाद में लाल-बैंगनी हो जाता है',
        'प्रभावित पत्तियां सूखकर जल्दी गिरने लगती हैं',
        'टिंडों का आकार छोटा रह जाता है'
      ]
    },
    causes: {
      en: 'Heavy leaching of magnesium in sandy or light soils during continuous rains, high potassium fertilization competing with Mg uptake, and peak boll load demand.',
      te: 'తేలికపాటి నేలల్లో అధిక వర్షాల వల్ల మెగ్నీషియం లీచింగ్ కావడం, అధిక పొటాష్ ఎరువులు వాడటం మరియు కాయల సమయంలో పోషకాల డిమాండ్ పెరగడం.',
      hi: 'हल्की बलुई मिट्टी में अधिक वर्षा से मैग्नीशियम का बह जाना तथा पोटाश की अधिक मात्रा से मैग्नीशियम के अवशोषण में बाधा।'
    },
    diagnosticChecks: {
      en: [
        'Are the lower or older leaves affected first?',
        'Do the leaf veins stay green while the leaf tissue turns reddish-yellow?',
        'Is the crop currently in flowering or boll formation stage?'
      ],
      te: [
        'ముందుగా క్రింది లేదా పాత ఆకులలోనే మార్పు కనిపిస్తోందా?',
        'ఈనెలు ఆకుపచ్చగా ఉండి మధ్య భాగం మాత్రమే పసుపు లేదా ఎరుపుగా మారిందా?',
        'పంట ప్రస్తుతం పూత లేదా కాయ దశలో ఉందా?'
      ],
      hi: [
        'क्या यह लक्षण सबसे पहले निचली या पुरानी पत्तियों पर दिखाई दे रहे हैं?',
        'क्या पत्तियों की नसें हरी हैं और केवल बीच का हिस्सा पीला या लाल हो रहा है?',
        'क्या फसल इस समय फूल या टिंडे बनने की अवस्था में है?'
      ]
    },
    practicalPrecautions: {
      en: [
        'Foliar spray of 1% Magnesium Sulphate (10g per liter of water) mixed with 1% Urea at flowering and boll development stages',
        'Repeat the spray after 15 days if symptoms persist',
        'Avoid excess application of potassium fertilizers alone; balance with organic manure',
        'Ensure proper field drainage during continuous rainy periods'
      ],
      te: [
        'లీటరు నీటికి 10 గ్రాముల మెగ్నీషియం సల్ఫేట్ మరియు 10 గ్రాముల యూరియా కలిపి పూత, కాయ దశలో పిచికారీ చేయాలి',
        'లక్షణాలు తగ్గకపోతే 15 రోజుల వ్యవధిలో మళ్ళీ పిచికారీ చేసుకోవచ్చు',
        'వర్షపు నీరు పొలంలో నిల్వ ఉండకుండా మురుగు కాలువలు ఏర్పాటు చేసుకోవాలి'
      ],
      hi: [
        'प्रति लीटर पानी में 10 ग्राम मैग्नीशियम सल्फेट और 10 ग्राम यूरिया मिलाकर फूल और टिंडे बनने की अवस्था में छिड़काव करें',
        '15 दिन बाद आवश्यकतानुसार दूसरा छिड़काव दोहराएं',
        'खेत में जलभराव न होने दें, जल निकासी की उचित व्यवस्था रखें'
      ]
    },
    guidance: {
      en: 'This is a nutritional deficiency rather than a viral infection. Leaf veins staying green confirms magnesium deficiency. A foliar spray of Magnesium Sulphate (1%) provides rapid relief.',
      te: 'ఇది వైరస్ తెగులు కాదు, కేవలం పోషక లోపం మాత్రమే. ఈనెలు ఆకుపచ్చగా ఉండి మధ్య భాగం రంగు మారడం దీని ప్రధాన లక్షణం. మెగ్నీషియం సల్ఫేట్ పిచికారీతో త్వరగా నివారించవచ్చు.',
      hi: 'यह कोई विषाणु जनित रोग नहीं बल्कि पोषक तत्व की कमी है। नसों का हरा रहना इसकी मुख्य पहचान है। मैग्नीशियम सल्फेट का छिड़काव तुरंत राहत देता है।'
    },
    sourceOrg: 'ICAR - Central Institute for Cotton Research (CICR) & ANGRAU',
    sourceUrl: 'https://cicr.icar.gov.in/advisories',
    publicationDate: '2024-07-15',
    lastVerifiedDate: '2026-05-10',
    confidence: 'confirmed',
    packId: 'pack-ap-ts-cotton-chilli',
    keywords: ['cotton', 'magnesium', 'yellow', 'red', 'leaves', 'pratti', 'aakulu', 'kapas', 'peeli']
  },

  // 2. COTTON - Pink Bollworm (Pest)
  {
    id: 'cotton-pink-bollworm',
    crop: 'Cotton',
    variety: 'All Hybrids and Desi varieties',
    state: 'Telangana, Andhra Pradesh, Maharashtra, Karnataka, Gujarat',
    district: 'Warangal, Karimnagar, Guntur, Khammam, Yavatmal',
    season: 'Kharif',
    category: 'pest',
    problemName: {
      en: 'Pink Bollworm (Pectinophora gossypiella)',
      te: 'ప్రత్తిలో గులాబీ రంగు కాయ తొలుచు పురుగు',
      hi: 'कपास में गुलाबी सुंडी (पिंक बॉलवॉर्म)'
    },
    symptoms: {
      en: [
        'Rosetted flowers (petals twist together and fail to open normally)',
        'Small boreholes on developing bolls plugged with excreta',
        'Immature bolls drop or open prematurely with stained lint',
        'Larva inside the boll feeding on seeds and fibers'
      ],
      te: [
        'పూత విచ్చుకోకుండా ముడుచుకుపోయి రోజెట్ ఆకారంలో కనిపించడం (ముడుచుకున్న పూలు)',
        'కాయలపై చిన్న రంధ్రాలు చేసి లోపలికి ప్రవేశించి విత్తనాలను తినడం',
        'కాయలు చిన్నప్పుడే పగిలి పత్తి నాణ్యత దెబ్బతినడం'
      ],
      hi: [
        'फूल खिल नहीं पाते और पंखुड़ियां आपस में मुड़कर गुलाब के आकार जैसी (रोजेट फूल) हो जाती हैं',
        'छोटे टिंडों में छेद करके अंदर प्रवेश करना और बीजों को खाना',
        'टिंडे समय से पहले खुलना और रुई की गुणवत्ता खराब होना'
      ]
    },
    causes: {
      en: 'Continuous mono-cropping of cotton, survival of diapausing larvae in cotton stalks and ginning trash, and non-destruction of off-season volunteer plants.',
      te: 'ప్రత్తి తర్వాత ప్రత్తి పంటనే నిరంతరం వేయడం, పాత పంట మోళ్ళను పొలంలోనే వదిలేయడం వల్ల పురుగు సంతతి పెరగడం.',
      hi: 'लगातार कपास की खेती, पुराने डंठलों को न हटाना और जिनिंग मिलों के कचरे में सुंडी का जीवित रहना।'
    },
    diagnosticChecks: {
      en: [
        'Do you notice twisted, unopened rosetted flowers in the morning?',
        'When you cut open 20 green bolls, do you find white or pink caterpillars inside?',
        'Are there pheromone trap catches exceeding 8 moths per trap for 3 consecutive days?'
      ],
      te: [
        'ఉదయం పూట పరిశీలిస్తే పూలు విచ్చుకోకుండా రోజెట్ ఆకారంలో కనిపిస్తున్నాయా?',
        'పచ్చికాయలను కోసి చూసినప్పుడు లోపల గులాబీ రంగు పురుగులు కనిపిస్తున్నాయా?',
        'లింగాకర్షక బుట్టలలో రోజుకు 8 కంటే ఎక్కువ రెక్కల పురుగులు పడుతున్నాయా?'
      ],
      hi: [
        'क्या फूल ठीक से खिलने के बजाय आपस में चिपके हुए दिख रहे हैं?',
        'हरे टिंडों को काटकर देखने पर क्या अंदर गुलाबी सुंडी दिखाई दे रही है?',
        'क्या फेरोमोन ट्रैप में लगातार 3 दिन तक 8 से अधिक पतंगे आ रहे हैं?'
      ]
    },
    practicalPrecautions: {
      en: [
        'Install 8 to 10 Pheromone traps per acre at 45 days after sowing for timely monitoring',
        'Erect 10 bird perches per acre to naturally control early larval stages',
        'Release Trichogramma bactrae egg parasitoids @ 60,000 per acre starting from flowering',
        'Collect and destroy rosetted flowers manually twice a week',
        'Spray Neem Oil (Azadirachtin 1500 ppm @ 5ml/L) as an oviposition deterrent',
        'Consult local KVK or Agriculture Officer before applying synthetic chemical sprays'
      ],
      te: [
        'ఎకరాకు 8 నుండి 10 లింగాకర్షక బుట్టలను అమర్చి పురుగు ఉధృతిని గమనించాలి',
        'ఎకరాకు 10 పక్షి స్థావరాలు ఏర్పాటు చేసుకోవాలి',
        'ముడుచుకున్న పూలను మరియు రాలిన కాయలను ఏరి నాశనం చేయాలి',
        'వేప నూనె 1500 ppm లీటరు నీటికి 5 మి.లీ కలిపి పిచికారీ చేయాలి',
        'తీవ్రత ఎక్కువగా ఉంటే వెంటనే స్థానిక కృషి విజ్ఞాన కేంద్రం (KVK) శాస్త్రవేత్తలను సంప్రదించాలి'
      ],
      hi: [
        'बुवाई के 45 दिन बाद प्रति एकड़ 8-10 फेरोमोन ट्रैप लगाएं',
        'खेत में पक्षियों के बैठने के लिए टी-आकार के बांस लगाएं',
        'रोजेट फूलों को तोड़कर नष्ट कर दें',
        'नीम का तेल (1500 पीपीएम) 5 मिली प्रति लीटर पानी की दर से छिड़काव करें',
        'अधिक प्रकोप होने पर नजदीकी कृषि विज्ञान केंद्र (KVK) से संपर्क करें'
      ]
    },
    guidance: {
      en: 'Pink bollworm is best managed via Integrated Pest Management (IPM). Pheromone trap monitoring and mechanical destruction of rosetted flowers should begin at 45-60 days.',
      te: 'గులాబీ రంగు పురుగు నివారణకు సమగ్ర సస్యరక్షణ పద్ధతులు పాటించాలి. లింగాకర్షక బుట్టలు మరియు రోజెట్ పూల నిర్మూలన ప్రాథమిక దశలోనే చేపట్టాలి.',
      hi: 'गुलाबी सुंडी का प्रबंधन एकीकृत कीट प्रबंधन (आईपीएम) से ही संभव है। फेरोमोन ट्रैप और रोजेट फूलों को हटाना सबसे कारगर उपाय है।'
    },
    sourceOrg: 'ICAR - CICR & PJTSAU University Advisory',
    sourceUrl: 'https://pjtsau.edu.in/crop-protection-cotton',
    publicationDate: '2024-08-01',
    lastVerifiedDate: '2026-06-20',
    confidence: 'confirmed',
    packId: 'pack-ap-ts-cotton-chilli',
    keywords: ['cotton', 'pink bollworm', 'pest', 'rosetted flower', 'pratti', 'purugu', 'gulabi sundi', 'kapas']
  },

  // 3. PADDY (RICE) - Blast Disease (Magnaporthe oryzae)
  {
    id: 'paddy-blast-disease',
    crop: 'Paddy / Rice',
    variety: 'BPT 5204 (Samba Mahsuri), MTU 1010, Swarna, Basmati',
    state: 'Andhra Pradesh, Telangana, Punjab, West Bengal, Odisha, Tamil Nadu',
    district: 'Krishna, West Godavari, Nalgonda, Amritsar, Burdwan',
    season: 'Kharif',
    category: 'disease',
    problemName: {
      en: 'Rice Blast Disease (Leaf, Node & Neck Blast)',
      te: 'వరిలో అగ్గితెగులు (ఆకు, కణుపు మరియు మెడ విరుపు తెగులు)',
      hi: 'धान का झुलसा रोग / ब्लास्ट रोग (पत्ती, गांठ और गर्दन तोड़)'
    },
    symptoms: {
      en: [
        'Spindle-shaped / diamond-shaped lesions with grey or whitish centers and brownish-red borders on leaves',
        'Lesions enlarge and coalesce, causing entire leaves to dry and wither like burnt patches',
        'Neck of the panicle turns blackish-brown and breaks, resulting in chaffy, empty grains (Neck blast)',
        'Node turns black and breaks easily'
      ],
      te: [
        'ఆకులపై కండె లేదా నూలుకండె ఆకారంలో మచ్చలు ఏర్పడి, మధ్యలో బూడిద రంగు మరియు అంచులు గోధుమ రంగులో ఉంటాయి',
        'మచ్చలు కలిసిపోయి ఆకులు కాలిపోయినట్లు ఎండిపోతాయి',
        'వెన్ను మెడ వద్ద నల్లటి మచ్చ ఏర్పడి వెన్ను విరిగి తాలు గింజలుగా మారుతుంది (మెడవిరుపు)'
      ],
      hi: [
        'पत्तियों पर आंख या नाव के आकार के धब्बे जिनके बीच का भाग भूरा-सफेद और किनारे गहरे कत्थई होते हैं',
        'पत्तियां झुलसी हुई दिखाई देती हैं जैसे आग से जल गई हों',
        'बाली निकलने पर गर्दन के पास काला घेरा बनकर बाली टूट जाती है और दाने नहीं भरते (गर्दन तोड़)'
      ]
    },
    causes: {
      en: 'Fungus Magnaporthe oryzae favored by high humidity (>90%), cool night temperatures (18-22°C), dew formation, and excessive nitrogenous fertilizer application.',
      te: 'వాతావరణంలో అధిక తేమ, రాత్రి పూట చల్లని వాతావరణం, మంచు కురవడం మరియు యూరియా ఎరువును మోతాదుకు మించి వాడటం వల్ల ఈ ఫంగస్ వేగంగా వ్యాపిస్తుంది.',
      hi: 'हवा में 90% से अधिक नमी, रात का कम तापमान (18-22 डिग्री सेल्सियस), अधिक ओस और यूरिया का अत्यधिक उपयोग।'
    },
    diagnosticChecks: {
      en: [
        'Are the spots shaped like eyes or spindles with greyish centers?',
        'Did the symptoms appear after cloudy weather or heavy dew nights?',
        'Have you applied heavy split doses of urea recently?'
      ],
      te: [
        'ఆకులపై మచ్చలు కండె ఆకారంలో ఉండి మధ్యలో బూడిద రంగులో ఉన్నాయా?',
        'మంచు ఎక్కువగా కురిసిన తర్వాత ఈ మచ్చలు పెరిగాయా?',
        'ఇటీవల యూరియా ఎరువును ఎక్కువగా వేశారా?'
      ],
      hi: [
        'क्या पत्तियों पर धब्बे नाव या आंख के आकार के हैं?',
        'क्या यह लक्षण ओस और बादलों वाले मौसम के बाद तेजी से बढ़े हैं?',
        'क्या आपने हाल ही में यूरिया की अधिक मात्रा डाली है?'
      ]
    },
    practicalPrecautions: {
      en: [
        'Immediately withhold further application of nitrogenous fertilizers (Urea) until disease is checked',
        'Maintain proper field aeration; avoid continuous high stagnant water during blast spread',
        'Apply bio-fungicide Pseudomonas fluorescens @ 10g per liter or Tricyclazole 75% WP @ 0.6g per liter as recommended by university advisory',
        'Spray when spindle spots first appear; repeat at 50% flowering stage to prevent neck blast'
      ],
      te: [
        'తెగులు కనిపించిన వెంటనే యూరియా వేయడం పూర్తిగా ఆపివేయాలి',
        'పొలంలో నీటిని తీసివేసి ఆరబెట్టాలి',
        'లీటరు నీటికి ట్రైసైక్లాజోల్ 75% WP 0.6 గ్రాములు కలిపి పిచికారీ చేయాలి',
        'మెడవిరుపు రాకుండా వెన్ను బయటకు వచ్చే సమయంలో మరోసారి పిచికారీ చేసుకోవాలి'
      ],
      hi: [
        'रोग दिखते ही यूरिया का प्रयोग तुरंत बंद कर दें',
        'खेत से अतिरिक्त पानी निकालकर खेत को हल्का सूखने दें',
        'ट्राइसाइक्लाजोल 75% डब्ल्यूपी 0.6 ग्राम प्रति लीटर पानी में मिलाकर छिड़काव करें',
        'बाली निकलते समय गर्दन तोड़ से बचाव के लिए एक बार अवश्य छिड़काव करें'
      ]
    },
    guidance: {
      en: 'Rice blast requires immediate intervention because neck blast can wipe out 80% of yield. Stopping urea and applying Tricyclazole or valid fungicide before panicle emergence is critical.',
      te: 'అగ్గితెగులు మెడవిరుపుగా మారితే తీవ్ర నష్టం కలుగుతుంది. యూరియా వాడకాన్ని తగ్గించడం మరియు సకాలంలో పిచికారీ చేయడం అత్యంత ముఖ్యం.',
      hi: 'ब्लास्ट रोग में गर्दन तोड़ लगने पर भारी नुकसान होता है। यूरिया रोकना और समय पर संस्तुत फफूंदनाशी का छिड़काव आवश्यक है।'
    },
    sourceOrg: 'ICAR - National Rice Research Institute (NRRI) & ANGRAU',
    sourceUrl: 'https://crri.icar.gov.in/crop-protection',
    publicationDate: '2024-06-25',
    lastVerifiedDate: '2026-05-18',
    confidence: 'confirmed',
    packId: 'pack-south-paddy-pulses',
    keywords: ['paddy', 'rice', 'blast', 'disease', 'vari', 'aggitegulu', 'dhan', 'jhulsa']
  },

  // 4. CHILLI - Chilli Leaf Curl & Thrips (Murda Disease)
  {
    id: 'chilli-leaf-curl-thrips',
    crop: 'Chilli',
    variety: 'Guntur Hope, Teja, Byadgi, LCA 334',
    state: 'Andhra Pradesh, Telangana, Karnataka, Madhya Pradesh',
    district: 'Guntur, Prakasam, Khammam, Bellary, Dharwad',
    season: 'Rabi',
    category: 'pest',
    problemName: {
      en: 'Chilli Murda Disease (Thrips & Gemini Virus Leaf Curl)',
      te: 'మిరపలో ఆకుముడత మరియు తామర పురుగుల ఉధృతి (బొబ్బర / ముర్దా తెగులు)',
      hi: 'मिर्च का पत्ता मरोड़ रोग / थ्रिप्स एवं माइट्स (मुर्रा रोग)'
    },
    symptoms: {
      en: [
        'Upward curling of leaves (boat-shaped) caused by Thrips feeding on leaf undersides',
        'Downward curling of leaves (inverted boat) caused by Mite infestation',
        'Leaves become small, thickened, brittle and crinkled',
        'Severe stunting of plants and dropping of flower buds and small pods'
      ],
      te: [
        'ఆకులు పైకి దోనెలా ముడుచుకుపోవడం (తామర పురుగుల వల్ల)',
        'ఆకులు క్రిందికి గొడుగులా ముడుచుకుపోవడం (నల్లి పురుగుల వల్ల)',
        'ఆకులు దళసరిగా, గరుకుగా మారి మొక్క ఎదుగుదల ఆగిపోవడం',
        'పూత మరియు పిందె రాలిపోవడం'
      ],
      hi: [
        'पत्तियों का किनारों से ऊपर की ओर मुड़ना (नाव जैसी आकृति - थ्रिप्स के कारण)',
        'पत्तियों का नीचे की ओर मुड़ना (उलटी नाव जैसी - माइट्स के कारण)',
        'पत्तियां मोटी और खुरदरी होकर पौधे का विकास रुक जाना',
        'फूल और फलियों का झड़ जाना'
      ]
    },
    causes: {
      en: 'Sucking pests like Scirtothrips dorsalis (Thrips), Polyphagotarsonemus latus (Yellow Mites) and Whitefly vector transmitting leaf curl geminivirus under dry, warm conditions.',
      te: 'పొడి మరియు వేడి వాతావరణంలో తామర పురుగులు, తెల్లదోమ మరియు పచ్చదోమ వంటి రసం పీల్చే పురుగులు రసం పీల్చి వైరస్ వ్యాపింపజేయడం.',
      hi: 'शुष्क और गर्म मौसम में थ्रिप्स और पीली मकड़ी (माइट्स) का प्रकोप जो पत्तियों का रस चूसकर वायरस फैलाते हैं।'
    },
    diagnosticChecks: {
      en: [
        'Are leaves curling upward like a boat or downward like an umbrella?',
        'When tapping the leaf over a white paper, do you see tiny yellowish crawling insects?',
        'Is there severe flower dropping?'
      ],
      te: [
        'ఆకులు పైకి దోనెలా ముడుచుకున్నాయా లేక క్రిందికి ముడుచుకున్నాయా?',
        'తెల్ల కాగితంపై ఆకును తట్టినప్పుడు చిన్న పసుపు రంగు పురుగులు కదులుతూ కనిపిస్తున్నాయా?',
        'పూత రాలడం ఎక్కువగా ఉందా?'
      ],
      hi: [
        'क्या पत्तियां ऊपर की ओर मुड़ी हैं या नीचे की तरफ?',
        'सफेद कागज पर पत्ती को झटकने पर क्या बारीक पीले कीड़े चलते दिख रहे हैं?',
        'क्या फूल झड़ रहे हैं?'
      ]
    },
    practicalPrecautions: {
      en: [
        'Install 25 Blue sticky traps per acre for Thrips and Yellow sticky traps for Whiteflies',
        'Spray Neem seed kernel extract (NSKE 5%) or Neem oil 10,000 ppm @ 3ml/L in the evening',
        'Erect 4 rows of maize or sorghum as border crop to prevent insect vector movement',
        'For mites, spray Wettable Sulphur 80% WDG @ 3g/L',
        'Consult nearest KVK scientist before using any combination chemical insecticides'
      ],
      te: [
        'ఎకరాకు 25 నీలి రంగు జిగురు అట్టలు (తామర పురుగుల కోసం) మరియు పసుపు రంగు అట్టలు అమర్చాలి',
        'ఎకరాకు 4 వరుసల్లో జొన్న లేదా మొక్కజొన్న పంటను రక్షణ పంటగా వేయాలి',
        'వేప నూనె 10000 ppm లీటరు నీటికి 3 మి.లీ కలిపి సాయంత్రం వేళ పిచికారీ చేయాలి',
        'నల్లి నివారణకు నీటిలో కరిగే గంధకం 3 గ్రాములు లీటరు నీటికి కలపాలి'
      ],
      hi: [
        'प्रति एकड़ 25 नीले चिपचिपे ट्रैप (थ्रिप्स के लिए) और पीले ट्रैप लगाएं',
        'खेत के चारों ओर मक्का या ज्वार की 3-4 लाइनें बॉर्डर क्रॉप के रूप में लगाएं',
        'नीम तेल 10000 पीपीएम 3 मिली प्रति लीटर पानी में शाम के समय छिड़कें',
        'माइट्स के लिए घुलनशील गंधक (सल्फर) 3 ग्राम प्रति लीटर का छिड़काव करें'
      ]
    },
    guidance: {
      en: 'Identifying whether leaves curl upward (Thrips) or downward (Mites) is crucial. Blue sticky traps and border crops form the essential first line of defense.',
      te: 'ఆకు పైకి ముడిచిందా లేదా క్రిందికి ముడిచిందా అనే తేడాను గుర్తించడం చాలా ముఖ్యం. నీలి రంగు జిగురు అట్టలు అమర్చడం వల్ల తామర పురుగులను అరికట్టవచ్చు.',
      hi: 'यह पहचानना जरूरी है कि पत्ती ऊपर मुड़ रही है (थ्रिप्स) या नीचे (माइट्स)। नीले ट्रैप लगाना बहुत प्रभावी उपाय है।'
    },
    sourceOrg: 'ICAR - Indian Institute of Horticultural Research (IIHR) & ANGRAU',
    sourceUrl: 'https://iihr.res.in/chilli-advisory',
    publicationDate: '2024-09-10',
    lastVerifiedDate: '2026-07-12',
    confidence: 'confirmed',
    packId: 'pack-ap-ts-cotton-chilli',
    keywords: ['chilli', 'mirapa', 'leaf curl', 'thrips', 'mirch', 'aakumuḍata', 'pest', 'disease']
  },

  // 5. WHEAT - Yellow Rust / Stripe Rust (Puccinia striiformis)
  {
    id: 'wheat-yellow-rust',
    crop: 'Wheat',
    variety: 'HD 2967, HD 3086, PBW 550, DBW 187',
    state: 'Punjab, Haryana, Uttar Pradesh, Himachal Pradesh',
    district: 'Ludhiana, Karnal, Meerut, Patiala, Ambala',
    season: 'Rabi',
    category: 'disease',
    problemName: {
      en: 'Stripe Rust / Yellow Rust of Wheat (Puccinia striiformis)',
      te: 'గోధుమలో పసుపు రంగు కుంకుమ తెగులు (స్ట్రైప్ రస్ట్)',
      hi: 'गेहूं का पीला रतुआ रोग (स्ट्राइप रस्ट / पीला कुंगी)'
    },
    symptoms: {
      en: [
        'Bright yellow powdery pustules arranged in parallel linear stripes on leaf blades',
        'Pustules burst releasing yellow powder that sticks to clothes or fingers when touched',
        'Leaves turn chlorotic and dry prematurely',
        'Severe reduction in grain size and shrivelled grains'
      ],
      te: [
        'ఆకులపై పసుపు రంగు పొడి వంటి మచ్చలు పొడవైన సమాంతర వరుసలలో ఏర్పడతాయి',
        'తాకినప్పుడు వేళ్లకు పసుపు రంగు పొడి అంటుకుంటుంది',
        'ఆకులు ఎండిపోయి గింజలు పాలు పోసుకోక ముందే గిడసబారిపోతాయి'
      ],
      hi: [
        'पत्तियों पर चमकदार पीले रंग की धारियों में पाउडर जैसी फफोलेदार पंक्तियां बन जाती हैं',
        'हाथ लगाने पर उंगलियों या कपड़ों पर पीला पाउडर लग जाता है',
        'पत्तियां सूख जाती हैं और दाने सिकुड़कर हल्के रह जाते हैं'
      ]
    },
    causes: {
      en: 'Airborne fungal spores blown from Himalayan foothills during cool, damp, cloudy weather with temperatures between 10-15°C and morning dew.',
      te: 'చల్లని మరియు తేమతో కూడిన వాతావరణం, మంచు మరియు ఉష్ణోగ్రత 10-15 డిగ్రీల సెల్సియస్ ఉన్నప్పుడు గాలి ద్వారా ఈ ఫంగస్ వ్యాపిస్తుంది.',
      hi: 'ठंडे, नम और कोहरे वाले मौसम (10-15°C) में हवा द्वारा पहाड़ी क्षेत्रों से फफूंद के बीजाणुओं का आना।'
    },
    diagnosticChecks: {
      en: [
        'When you rub the leaf between two fingers, does yellow powder stick to your fingers?',
        'Are the yellow pustules arranged in distinct straight stripes along the veins?',
        'Are the symptoms appearing in circular focus patches in the field?'
      ],
      te: [
        'ఆకుపై వేలితో రాసినప్పుడు పసుపు రంగు పొడి వేలికి అంటుకుంటోందా?',
        'పసుపు రంగు మచ్చలు నిలువు వరుసలలో ఉన్నాయా?',
        'పొలంలో అక్కడక్కడా గుండ్రటి మచ్చల రూపంలో మొదలైందా?'
      ],
      hi: [
        'क्या पत्ती को उंगली से छूने पर उंगली पर पीला पाउडर लग जाता है?',
        'क्या पीले धब्बे पत्तियों की नसों के समानांतर लंबी धारियों में हैं?',
        'क्या खेत में कुछ गोल घेरों में यह रोग शुरू हुआ है?'
      ]
    },
    practicalPrecautions: {
      en: [
        'Conduct regular morning surveys in January and February to spot initial foci',
        'Grow resistant varieties recommended for your agro-climatic zone (e.g. DBW 303, DBW 187, PBW 725)',
        'On spotting initial yellow stripes, spray Propiconazole 25% EC @ 1ml per liter of water immediately',
        'Ensure spray coverage of the whole canopy with 200 liters of water per acre'
      ],
      te: [
        'జనవరి, ఫిబ్రవరి నెలల్లో ఉదయాన్నే పొలాన్ని పరిశీలించి తెగులును ముందుగానే గుర్తించాలి',
        'నిరోధక రకాలను ఎంచుకోవాలి',
        'తెగులు కనిపించిన వెంటనే ప్రొపికొనజోల్ 25% EC లీటరు నీటికి 1 మి.లీ కలిపి పిచికారీ చేయాలి'
      ],
      hi: [
        'जनवरी-फरवरी में सुबह के समय खेत की निगरानी करें ताकि शुरुआती फैलाव को पकड़ा जा सके',
        'पीला रतुआ रोधी किस्में (जैसे डीबीडब्ल्यू 187, डीबीडब्ल्यू 303, पीबीडब्ल्यू 725) लगाएं',
        'लक्षण दिखते ही प्रोपिकोनाजोल 25% ईसी 1 मिली प्रति लीटर पानी की दर से तुरंत छिड़कें',
        'प्रति एकड़ 200 लीटर पानी का उपयोग करके पूरा छिड़काव करें'
      ]
    },
    guidance: {
      en: 'Yellow rust spreads very rapidly through wind currents. Rubbing the leaf to verify yellow dust on fingers is the quickest confirmation test. Spraying promptly prevents massive yield loss.',
      te: 'పసుపు కుంకుమ తెగులు గాలి ద్వారా వేగంగా వ్యాపిస్తుంది. వేలితో తాకి పసుపు పొడిని నిర్ధారించుకోవడం సులువైన మార్గం. వెంటనే పిచికారీ చేయాలి.',
      hi: 'पीला रतुआ बहुत तेजी से फैलता है। उंगली से छूकर पीले पाउडर की जांच इसका पक्का प्रमाण है। लक्षण दिखते ही तुरंत छिड़काव करें।'
    },
    sourceOrg: 'ICAR - Indian Institute of Wheat and Barley Research (IIWBR) Karnal & PAU',
    sourceUrl: 'https://iiwbr.icar.gov.in/crop-protection',
    publicationDate: '2024-01-15',
    lastVerifiedDate: '2026-02-10',
    confidence: 'confirmed',
    packId: 'pack-north-wheat-mustard',
    keywords: ['wheat', 'yellow rust', 'stripe rust', 'gehu', 'peela ratua', 'godhuma', 'paspurangu']
  },

  // 6. TOMATO - Early Blight & Fruit Borer
  {
    id: 'tomato-early-blight',
    crop: 'Tomato',
    variety: 'Arka Rakshak, Pusa Ruby, Vaishali',
    state: 'Karnataka, Andhra Pradesh, Maharashtra, Punjab',
    district: 'Kolar, Chittoor, Pune, Nashik',
    season: 'Rabi',
    category: 'disease',
    problemName: {
      en: 'Tomato Early Blight (Alternaria solani)',
      te: 'టమాటలో ముందస్తు ఆకుమచ్చ తెగులు (ఆల్టర్నేరియా బ్లైట్)',
      hi: 'टमाटर का अगेती झुलसा रोग (अर्ली ब्लाइट)'
    },
    symptoms: {
      en: [
        'Concentric target-board ring spots on older lower leaves',
        'Spots surrounded by a yellow chlorotic halo',
        'Dark, sunken, leathery spots at stem-end of green and ripe fruits',
        'Lower leaves yellow, dry and drop, exposing fruits to sunscald'
      ],
      te: [
        'క్రింది పాత ఆకులపై రింగులు రింగులుగా (టార్గెట్ బోర్డు వలె) గోధుమ రంగు మచ్చలు',
        'మచ్చ చుట్టూ పసుపు రంగు వలయం ఏర్పడటం',
        'కాయల తొడిమ వద్ద నల్లటి మచ్చలు ఏర్పడి కాయలు కుళ్ళిపోవడం'
      ],
      hi: [
        'पुरानी निचली पत्तियों पर गोल छल्लेदार (टारगेट बोर्ड जैसे) कत्थई धब्बे',
        'धब्बों के चारों ओर हल्का पीला घेरा बन जाना',
        'फलों के डंठल के पास काले, धंसे हुए धब्बे पड़ना'
      ]
    },
    causes: {
      en: 'Fungus Alternaria solani surviving in crop debris, promoted by intermittent rain, high humidity and warm temperatures (24-29°C).',
      te: 'పాత పంట అవశేషాలలో ఉండే ఫంగస్ వల్ల, అధిక తేమ మరియు వెచ్చని వాతావరణంలో ఈ తెగులు వ్యాపిస్తుంది.',
      hi: 'फसल के पुराने अवशेषों में फफूंद का जीवित रहना तथा गर्म और नम मौसम में तेजी से पनपना।'
    },
    diagnosticChecks: {
      en: [
        'Are the leaf spots displaying concentric circular rings like a target board?',
        'Did the spots appear first on the lowest leaves touching or close to the ground?'
      ],
      te: [
        'ఆకుపై మచ్చలు చక్రం లేదా టార్గెట్ బోర్డు వలె గుండ్రని గీతలతో ఉన్నాయా?',
        'నేలకి దగ్గరగా ఉన్న క్రింది ఆకులపైనే మొదట కనిపించాయా?'
      ],
      hi: [
        'क्या धब्बों में चक्राकार गोल छल्ले (टारगेट बोर्ड की तरह) बने हुए हैं?',
        'क्या यह धब्बे सबसे पहले नीचे की पुरानी पत्तियों पर आए हैं?'
      ]
    },
    practicalPrecautions: {
      en: [
        'Prune lower leaves that touch the soil to prevent fungal splash from rain',
        'Apply straw or plastic mulch to reduce soil splashing onto lower foliage',
        'Avoid overhead sprinkler irrigation; prefer drip irrigation',
        'Spray Copper Oxychloride 50% WP @ 3g/L or Mancozeb 75% WP @ 2.5g/L as preventive measure'
      ],
      te: [
        'నేలకు తగిలే క్రింది ఆకులను కత్తిరించి తొలగించాలి',
        'నీరు ఆకులపై పడకుండా బిందు సేద్యం (డ్రిప్) ద్వారా నీరు అందించాలి',
        'కాపర్ ఆక్సీక్లోరైడ్ 3 గ్రాములు లేదా మాంకోజెబ్ 2.5 గ్రాములు లీటరు నీటికి కలిపి పిచికారీ చేయాలి'
      ],
      hi: [
        'जमीन को छूने वाली निचली पत्तियों को काटकर हटा दें',
        'फव्वारे की जगह ड्रिप सिंचाई का प्रयोग करें ताकि पत्तियां गीली न रहें',
        'कॉपर ऑक्सीक्लोराइड 3 ग्राम या मैंकोजेब 2.5 ग्राम प्रति लीटर पानी में मिलाकर छिड़काव करें'
      ]
    },
    guidance: {
      en: 'Concentric ring spots on lower leaves are the hallmark of Early Blight. Pruning bottom leaves and avoiding sprinkler irrigation halts the spread.',
      te: 'టార్గెట్ బోర్డు వంటి రింగుల మచ్చలు ఈ తెగులు యొక్క ముఖ్య లక్షణం. క్రింది ఆకులను తీసివేయడం ద్వారా వ్యాప్తిని అరికట్టవచ్చు.',
      hi: 'पत्तियों पर गोल छल्लेदार धब्बे इस रोग की पहचान हैं। निचली पत्तियां हटाना और पत्तियों को सूखा रखना इसका मुख्य उपचार है।'
    },
    sourceOrg: 'ICAR - Indian Institute of Horticultural Research (IIHR)',
    sourceUrl: 'https://iihr.res.in/tomato-protection',
    publicationDate: '2024-05-12',
    lastVerifiedDate: '2026-04-18',
    confidence: 'confirmed',
    packId: 'pack-south-paddy-pulses',
    keywords: ['tomato', 'tamata', 'early blight', 'leaf spot', 'aakumacha', 'target spot']
  },

  // 7. MAIZE / CORN - Fall Armyworm (Spodoptera frugiperda)
  {
    id: 'maize-fall-armyworm',
    crop: 'Maize / Corn',
    variety: 'Kaveri 50, Pioneer 3396, DKC 9108',
    state: 'Karnataka, Telangana, Andhra Pradesh, Bihar, Maharashtra',
    district: 'Davangere, Mahbubnagar, Karimnagar, Guntur, Samastipur',
    season: 'Kharif',
    category: 'pest',
    problemName: {
      en: 'Fall Armyworm (Spodoptera frugiperda)',
      te: 'మొక్కజొన్నలో కత్తెర పురుగు ఉధృతి (ఫాల్ ఆర్మీవార్మ్)',
      hi: 'मक्का में फॉल आर्मीवॉर्म (सैनिक कीट)'
    },
    symptoms: {
      en: [
        'Pin-holes and parallel shot-holes on leaf whorls',
        'Extensive chewing damage on young leaves with massive sawdust-like fecal frass in the central whorl',
        'Caterpillar has an inverted white "Y" marking on the head and four black spots arranged in a square on the 8th abdominal segment',
        'Boring into tassels and cobs during reproductive stage'
      ],
      te: [
        'సుడులలోని ఆకులపై చిన్న చిన్న రంధ్రాలు మరియు గుళికల వంటి నూక లేదా రంపపు పొట్టు లాంటి మల విసర్జన పేరుకుపోవడం',
        'పురుగు తల భాగంలో తిరగబడిన తెల్లటి "Y" ఆకారపు గుర్తు ఉంటుంది',
        '8వ ఖండంపై చతురస్రాకారంలో 4 నల్లని చుక్కలు ఉంటాయి',
        'మొక్క ఎదుగుదల ఆగిపోయి కంకులు దెబ్బతినడం'
      ],
      hi: [
        'पत्तियों के बीच (पोंगली) में गोल छेद और लकड़ी के बुरादे जैसा मल भरा होना',
        'सुंडी के सिर पर उल्टा सफेद "Y" आकार का निशान और पूंछ के पास 4 काले बिंदुओं का चौकोर निशान होना',
        'पौधों के तने और भुट्टों को खाकर खोखला कर देना'
      ]
    },
    causes: {
      en: 'Invasive migratory pest capable of flying long distances; females lay 1000-1500 eggs in clusters covered with cream scales on leaf surfaces.',
      te: 'గాలి ద్వారా వేగంగా వ్యాపించే కొత్త రకం రెక్కల పురుగు; ఆకుల క్రింది భాగంలో గుడ్ల సముదాయాలను పెడుతుంది.',
      hi: 'तेजी से उड़ने वाला प्रवासी कीट जो पत्तियों पर बालों से ढके गुच्छों में अंडे देता है।'
    },
    diagnosticChecks: {
      en: [
        'Do you see fresh sawdust-like granular excreta inside the central plant whorl?',
        'Does the caterpillar have an inverted "Y" shape mark on its dark head?',
        'Are there ragged shot holes in the expanding leaves?'
      ],
      te: [
        'సుడి లోపల రంపపు పొట్టు లాంటి పురుగు మల పదార్థం కనిపిస్తోందా?',
        'పురుగు తల భాగంలో తెల్లటి "Y" ఆకారం స్పష్టంగా ఉందా?',
        'ఆకులు విస్తరిస్తున్నప్పుడు రంధ్రాలు కనిపిస్తున్నాయా?'
      ],
      hi: [
        'क्या पौधे के बीच वाले हिस्से (पोंगली) में बुरादे जैसा कीट मल भरा हुआ है?',
        'क्या सुंडी के सिर पर उल्टा "Y" का निशान दिख रहा है?',
        'क्या पत्तियों पर छलनी जैसे छेद हैं?'
      ]
    },
    practicalPrecautions: {
      en: [
        'Apply dry sand or fine soil mixed with ash (9:1 ratio) directly into the whorl of infested plants',
        'Spray Bacillus thuringiensis (Bt formulation) @ 2g/L or Metarhizium rileyi @ 5g/L during early instars',
        'Erect 10 Pheromone traps per acre for early moth monitoring',
        'Intercrop maize with cowpea or pigeonpea to attract natural predators',
        'Contact Krishi Vigyan Kendra (KVK) immediately for severe whorl damage'
      ],
      te: [
        'సుడి లోపల ఇసుక మరియు బూడిద మిశ్రమాన్ని (9:1 నిష్పత్తిలో) వేయడం ద్వారా పురుగును సమర్థవంతంగా అరికట్టవచ్చు',
        'ఎకరాకు 10 లింగాకర్షక బుట్టలు పెట్టాలి',
        'మొక్కజొన్నలో అంతరపంటగా అలసందలు లేదా కంది వేయాలి',
        'తీవ్రత ఎక్కువగా ఉంటే కృషి విజ్ఞాన కేంద్రం (KVK) శాస్త్రవేత్తల సలహా తీసుకోవాలి'
      ],
      hi: [
        'संक्रमित पौधों के बीच (पोंगली) में 9 भाग सूखी रेत और 1 भाग राख मिलाकर डालें, इससे सुंडी मर जाती है',
        'प्रति एकड़ 10 फेरोमोन ट्रैप लगाएं',
        'मक्का के साथ लोबिया या अरहर की अंतःफसल लगाएं',
        'गंभीर प्रकोप होने पर कृषि विज्ञान केंद्र से संपर्क करें'
      ]
    },
    guidance: {
      en: 'Look for the inverted "Y" on the head and sawdust-like frass in the whorl. Applying sand + ash directly into the whorl is a proven, chemical-free immediate remedy.',
      te: 'పురుగు తలపై తిరగబడిన "Y" గుర్తు మరియు సుడిలో రంపపు పొట్టు మలం దీని ప్రధాన గుర్తులు. సుడిలో ఇసుక మరియు బూడిద వేయడం అత్యంత ఉత్తమ తక్షణ పరిష్కారం.',
      hi: 'सिर पर उल्टा "Y" और पोंगली में बुरादा इसकी मुख्य पहचान है। पोंगली में रेत और राख डालना इसका तुरंत और कारगर घरेलू उपाय है।'
    },
    sourceOrg: 'ICAR - Indian Institute of Maize Research (IIMR) & PJTSAU',
    sourceUrl: 'https://iimr.icar.gov.in/fall-armyworm-advisory',
    publicationDate: '2024-07-20',
    lastVerifiedDate: '2026-06-15',
    confidence: 'confirmed',
    packId: 'pack-ap-ts-cotton-chilli',
    keywords: ['maize', 'corn', 'fall armyworm', 'kattera purugu', 'makka', 'sainik keet', 'pest']
  }
];

const CROP_ONLY_KEYWORDS = new Set([
  'cotton', 'pratti', 'kapas',
  'paddy', 'rice', 'vari', 'dhan',
  'chilli', 'chili', 'mirapa', 'mirchi', 'mirch',
  'wheat', 'gehu', 'godhuma',
  'tomato', 'tamata',
  'maize', 'corn', 'makka'
]);

const DIAGNOSTIC_STOP_WORDS = new Set([
  'have', 'with', 'from', 'this', 'that', 'they', 'them', 'some', 'more',
  'many', 'much', 'will', 'should', 'could', 'would', 'what', 'which',
  'where', 'when', 'land', 'acre', 'acres', 'farm', 'field', 'crop',
  'crops', 'plant', 'planted', 'planting', 'grow', 'growing', 'kind',
  'type', 'sort', 'about', 'your', 'mine', 'here', 'there', 'please',
  'tell', 'give', 'help', 'need', 'want', 'recommend', 'suggest',
  'suitable', 'best', 'good', 'into', 'onto', 'inventory', 'added',
  'know', 'used', 'bought', 'purchased', 'sold', 'spent', 'money'
]);

function matchesWholeEnglishWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
}

export function searchKnowledgeBase(
  query: string,
  language: string,
  context?: { crop?: string | null; state?: string }
): { record: AgriculturalRecord; score: number }[] {
  const cleanQuery = query.toLowerCase();
  const queryWords = cleanQuery
    .split(/[^a-zA-Z0-9\u0C00-\u0C7F\u0900-\u097F]+/)
    .filter(Boolean);

  // Scoring matches: separate actual symptom/problem signals from crop/region context
  // so non-diagnostic questions (e.g. "Which crop can I plant?") never trigger a disease diagnosis.
  const results = AGRICULTURAL_KNOWLEDGE.map((record) => {
    let diagnosticScore = 0;
    let cropKeywordScore = 0;

    // Check keywords
    record.keywords.forEach((kw) => {
      const kwLower = kw.toLowerCase();
      const matched = /^[a-z0-9\s]+$/i.test(kwLower)
        ? matchesWholeEnglishWord(cleanQuery, kwLower)
        : cleanQuery.includes(kwLower);
      if (matched) {
        if (CROP_ONLY_KEYWORDS.has(kwLower)) {
          cropKeywordScore += 10;
        } else {
          diagnosticScore += 20;
        }
      }
    });

    // Check problem names in all languages
    if (record.problemName.en.toLowerCase().includes(cleanQuery) && cleanQuery.length > 3) diagnosticScore += 30;
    if (cleanQuery.length > 2 && record.problemName.te.includes(cleanQuery)) diagnosticScore += 35;
    if (cleanQuery.length > 2 && record.problemName.hi.includes(cleanQuery)) diagnosticScore += 35;

    // Check symptoms (ignore stop words & require whole-word match for English tokens)
    record.symptoms.en.forEach((s) => {
      if (
        queryWords.some(
          (word) =>
            word.length > 3 &&
            !DIAGNOSTIC_STOP_WORDS.has(word) &&
            !CROP_ONLY_KEYWORDS.has(word) &&
            matchesWholeEnglishWord(s, word)
        )
      ) {
        diagnosticScore += 10;
      }
    });
    record.symptoms.te.forEach((s) => {
      if (queryWords.some((word) => word.length > 2 && !CROP_ONLY_KEYWORDS.has(word) && s.includes(word))) {
        diagnosticScore += 15;
      }
    });
    record.symptoms.hi.forEach((s) => {
      if (queryWords.some((word) => word.length > 2 && !CROP_ONLY_KEYWORDS.has(word) && s.includes(word))) {
        diagnosticScore += 15;
      }
    });

    // Only apply crop/region boosts when the utterance actually carries a diagnostic signal
    let totalScore = 0;
    if (diagnosticScore > 0) {
      totalScore = diagnosticScore + cropKeywordScore;
      if (context?.crop && record.crop.toLowerCase().includes(context.crop.toLowerCase())) {
        totalScore += 40;
      }
      if (context?.state && record.state.toLowerCase().includes(context.state.toLowerCase())) {
        totalScore += 10;
      }
    }

    return { record, score: totalScore };
  });

  return results
    .filter((r) => r.score > 15)
    .sort((a, b) => b.score - a.score);
}
