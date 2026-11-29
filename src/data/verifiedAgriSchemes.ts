/**
 * Verified Indian Agricultural Schemes, Market Portals & Institutional Advisories
 * Traceable to official portals. Never fabricates live beneficiary eligibility or daily mandi rates.
 */

export interface VerifiedAgriScheme {
  id: string;
  name: string;
  shortDesc: {
    en: string;
    te: string;
    hi: string;
  };
  officialPortal: string;
  keywords: string[];
}

export const VERIFIED_AGRI_SCHEMES: VerifiedAgriScheme[] = [
  {
    id: 'pm-kisan',
    name: 'PM-KISAN (Pradhan Mantri Kisan Samman Nidhi)',
    shortDesc: {
      en: 'Central income support scheme for eligible landholding farmer families; confirm your installment status and e-KYC on the official portal or nearest Common Service Centre (CSC).',
      te: 'అర్హులైన భూమి ఉన్న రైతు కుటుంబాలకు కేంద్ర ఆదాయ సహాయ పథకం; మీ స్టేటస్ మరియు e-KYC ను అధికారిక పోర్టల్ లేదా మీ సేవ / CSC లో తనిఖీ చేసుకోండి.',
      hi: 'पात्र भूमिधारक किसान परिवारों के लिए केंद्रीय आय सहायता योजना; अपनी किस्त की स्थिति और e-KYC आधिकारिक पोर्टल या नजदीकी CSC केंद्र पर जांचें।'
    },
    officialPortal: 'https://pmkisan.gov.in',
    keywords: ['pm kisan', 'pm-kisan', 'kisan samman', 'పిఎం కిసాన్', 'पीएम किसान']
  },
  {
    id: 'pmfby',
    name: 'PMFBY (Pradhan Mantri Fasal Bima Yojana)',
    shortDesc: {
      en: 'Government crop insurance scheme covering natural calamities, pests, and post-harvest losses for notified crops and areas; check season cut-off dates via your bank, CSC, or portal.',
      te: 'ప్రకృతి వైపరీత్యాలు మరియు చీడపీడల నష్టాల నుండి రక్షణ కల్పించే పంట బీమా పథకం; పంట కాలానుగుణ గడువు తేదీలను బ్యాంకు లేదా పోర్టల్ లో నిర్ధారించుకోండి.',
      hi: 'प्राकृतिक आपदाओं और कीट नुकसान से फसल सुरक्षा देने वाली फसल बीमा योजना; सीजन की अंतिम तिथि अपने बैंक, CSC या पोर्टल पर जांचें।'
    },
    officialPortal: 'https://pmfby.gov.in',
    keywords: ['pmfby', 'fasal bima', 'crop insurance', 'బీమా', 'फसल बीमा', 'बीमा']
  },
  {
    id: 'soil-health-card',
    name: 'Soil Health Card Scheme',
    shortDesc: {
      en: 'Provides soil nutrient testing reports and crop-wise fertilizer recommendations through local soil testing laboratories and KVKs.',
      te: 'సమీప మట్టి పరీక్షా కేంద్రాలు మరియు KVK ద్వారా భూసార పరీక్ష నివేదిక మరియు ఎరువుల సిఫార్సులను అందిస్తుంది.',
      hi: 'नजदीकी मृदा परीक्षण प्रयोगशाला और KVK के माध्यम से मिट्टी की जांच और खाद की सिफारिशें प्रदान करता है।'
    },
    officialPortal: 'https://soilhealth.dac.gov.in',
    keywords: ['soil health', 'soil test', 'మట్టి పరీక్ష', 'భూసార కార్డు', 'मृदा स्वास्थ्य', 'मिट्टी जांच']
  },
  {
    id: 'kcc',
    name: 'Kisan Credit Card (KCC)',
    shortDesc: {
      en: 'Institutional short-term agricultural credit through public, cooperative, and regional rural banks for crop production and allied farm activities; contact your local bank branch for current norms.',
      te: 'పంట సాగు మరియు అనుబంధ అవసరాలకు బ్యాంకుల ద్వారా తక్కువ వడ్డీ వ్యవసాయ రుణ కార్డు; ప్రస్తుత నిబంధనల కోసం మీ సమీప బ్యాంకును సంప్రదించండి.',
      hi: 'फसल उत्पादन और कृषि कार्यों के लिए बैंकों से संस्थागत कृषि ऋण कार्ड; वर्तमान नियमों के लिए अपनी बैंक शाखा से संपर्क करें।'
    },
    officialPortal: 'https://pmkisan.gov.in',
    keywords: ['kcc', 'credit card', 'farm loan', 'crop loan', 'రుణం', 'రైతు రుణ', 'किसान क्रेडिट कार्ड', 'लोन']
  }
];

export const OFFICIAL_MARKET_PORTALS = {
  enam: 'https://enam.gov.in',
  agmarknet: 'https://agmarknet.gov.in',
  kccHelpline: '1800-180-1551'
};
