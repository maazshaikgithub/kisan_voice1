import { KnowledgePack } from '../types';
import { AGRICULTURAL_KNOWLEDGE } from './agriculturalKnowledge';

export const INITIAL_KNOWLEDGE_PACKS: KnowledgePack[] = [
  {
    id: 'pack-ap-ts-cotton-chilli',
    title: {
      en: 'Andhra & Telangana — Cotton, Chilli & Maize Intelligence Pack',
      te: 'ఆంధ్రప్రదేశ్ & తెలంగాణ — ప్రత్తి, మిరప, మొక్కజొన్న విజ్ఞాన ప్యాక్',
      hi: 'आंध्र प्रदेश एवं तेलंगाना — कपास, मिर्च और मक्का ज्ञान पैक'
    },
    description: {
      en: 'Verified ICAR, ANGRAU & PJTSAU advisories covering Cotton Magnesium deficiency, Pink bollworm, Chilli Leaf curl/thrips and Maize Fall armyworm.',
      te: 'ప్రత్తి మెగ్నీషియం లోపం, గులాబీ పురుగు, మిరప తామర పురుగులు మరియు మొక్కజొన్న కత్తెర పురుగుల ప్రామాణిక నివారణ చర్యలు.',
      hi: 'कपास मैग्नीशियम कमी, गुलाबी सुंडी, मिर्च पत्ता मरोड़ और मक्का सैनिक कीट के प्रामाणिक समाधान।'
    },
    region: 'South Central Agro-Climatic Zone',
    states: ['Andhra Pradesh', 'Telangana'],
    crops: ['Cotton', 'Chilli', 'Maize', 'Paddy'],
    version: '2026.1.4',
    sizeBytes: 184000,
    recordCount: 4,
    downloaded: true, // Seeded by default for offline readiness
    downloadDate: '2026-11-28',
    lastUpdated: '2026-11-15',
    records: AGRICULTURAL_KNOWLEDGE.filter((r) => r.packId === 'pack-ap-ts-cotton-chilli')
  },
  {
    id: 'pack-north-wheat-mustard',
    title: {
      en: 'North India — Wheat, Mustard & Sugarcane Intelligence Pack',
      te: 'ఉత్తర భారతదేశం — గోధుమ, ఆవాలు మరియు చెరకు ప్యాక్',
      hi: 'उत्तर भारत — गेहूं, सरसों और गन्ना विशेष ज्ञान पैक'
    },
    description: {
      en: 'Verified ICAR-IIWBR Karnal and PAU advisories for Yellow/Stripe Rust, Karnal Bunt, White Rust and Irrigation scheduling at CRI stage.',
      te: 'గోధుమ పసుపు రంగు కుంకుమ తెగులు మరియు కర్నాల్ బంట్ నివారణ ప్రామాణిక సమాచారం.',
      hi: 'पीला रतुआ (येलो रस्ट), करनाल बंट और सीआरआई सिंचाई प्रबंधन की भारतीय कृषि अनुसंधान परिषद संस्तुतियां।'
    },
    region: 'Trans-Gangetic Plains & North-Western Plains',
    states: ['Punjab', 'Haryana', 'Uttar Pradesh', 'Rajasthan'],
    crops: ['Wheat', 'Mustard', 'Sugarcane'],
    version: '2026.1.2',
    sizeBytes: 142000,
    recordCount: 1,
    downloaded: true, // Also available offline
    downloadDate: '2026-11-28',
    lastUpdated: '2026-11-10',
    records: AGRICULTURAL_KNOWLEDGE.filter((r) => r.packId === 'pack-north-wheat-mustard')
  },
  {
    id: 'pack-south-paddy-pulses',
    title: {
      en: 'South India — Paddy, Groundnut, Tomato & Pulses Intelligence Pack',
      te: 'దక్షిణ భారతదేశం — వరి, వేరుశనగ, టమాట మరియు పప్పుధాన్యాల ప్యాక్',
      hi: 'दक्षिण भारत — धान, मूंगफली, टमाटर और दलहन ज्ञान पैक'
    },
    description: {
      en: 'Comprehensive guides for Rice Blast, Stem Borer, Tomato Early Blight and Groundnut Tikka spot from NRRI, IIHR & TNAU.',
      te: 'వరి అగ్గితెగులు, కాండం తొలుచు పురుగు మరియు టమాట ఆకుమచ్చ తెగుళ్ళ అధికారిక సమాచారం.',
      hi: 'धान झुलसा रोग, तना छेदक और टमाटर अगेती झुलसा के आधिकारिक अनुसंधान समाधान।'
    },
    region: 'Southern Plateau & Coastal Zone',
    states: ['Andhra Pradesh', 'Telangana', 'Tamil Nadu', 'Karnataka', 'Kerala'],
    crops: ['Paddy / Rice', 'Tomato', 'Groundnut', 'Blackgram'],
    version: '2026.2.0',
    sizeBytes: 196000,
    recordCount: 2,
    downloaded: true,
    downloadDate: '2026-11-28',
    lastUpdated: '2026-11-20',
    records: AGRICULTURAL_KNOWLEDGE.filter((r) => r.packId === 'pack-south-paddy-pulses')
  },
  {
    id: 'pack-west-cotton-soybean',
    title: {
      en: 'West & Central India — Soybean, Cotton & Onion Pack',
      te: 'పశ్చిమ భారతదేశం — సోయాబీన్, ప్రత్తి మరియు ఉల్లి ప్యాక్',
      hi: 'पश्चिम एवं मध्य भारत — सोयाबीन, कपास और प्याज ज्ञान पैक'
    },
    description: {
      en: 'Advisories from MPKV Rahuri and ICAR-IISR for Soybean yellow mosaic, Cotton sucking pests and Onion thrips.',
      te: 'సోయాబీన్, ఉల్లి తామర పురుగులు మరియు ప్రత్తి రసం పీల్చే పురుగుల సమాచారం.',
      hi: 'सोयाबीन पीला मोजेक, प्याज के थ्रिप्स और कपास के कीट प्रबंधन की जानकारी।'
    },
    region: 'Western & Central Plateau Zone',
    states: ['Maharashtra', 'Madhya Pradesh', 'Gujarat'],
    crops: ['Cotton', 'Soybean', 'Onion'],
    version: '2026.1.1',
    sizeBytes: 158000,
    recordCount: 1,
    downloaded: false,
    lastUpdated: '2026-10-28',
    records: []
  }
];
