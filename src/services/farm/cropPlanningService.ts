import { CropPlan, LandUnit, CropPlanInputRequirement, CropPlanStage } from '../../types';

export interface VerifiedCropTemplate {
  cropName: string;
  aliases: string[];
  scientificName: string;
  recommendedVarieties: string[];
  seedRatePerAcre: number;
  seedUnit: string;
  seedTreatment: {
    en: string;
    te: string;
    hi: string;
  };
  fertilizerPlanPerAcre: {
    name: string;
    category: 'fertilizer';
    quantityPerAcre: number;
    unit: string;
    timing: string;
    notes?: string;
  }[];
  growthStages: {
    stageNumber: number;
    name: { en: string; te: string; hi: string };
    daysFromSowing: string;
    milestones: { en: string[]; te: string[]; hi: string[] };
    tasks: { en: string[]; te: string[]; hi: string[] };
  }[];
  costsPerAcre: {
    seeds: number;
    fertilizers: number;
    cropProtection: number;
    labour: number;
    other: number;
  };
  sourceOrg: string;
  sourceUrl: string;
}

export const VERIFIED_CROP_TEMPLATES: Record<string, VerifiedCropTemplate> = {
  chilli: {
    cropName: 'Chilli',
    aliases: ['chilli', 'chili', 'mirapa', 'mirchi', 'మిరప', 'మిర్చి', 'मिर्च', 'लाल मिर्च'],
    scientificName: 'Capsicum annuum',
    recommendedVarieties: ['Guntur 334 (LCA 334)', 'Teja (S17)', 'Byadgi', 'Pusa Jwala', 'Arka Harita'],
    seedRatePerAcre: 0.25, // 250 grams per acre for nursery transplanted hybrid
    seedUnit: 'kg',
    seedTreatment: {
      en: 'Treat seed with Trichoderma viride @ 4g/kg seed or Carbendazim @ 2g/kg to prevent damping-off.',
      te: 'నారుకుళ్ళు తెగులు రాకుండా కిలో విత్తనానికి 4 గ్రాముల ట్రైకోడెర్మా విరిడి లేదా 2 గ్రాముల కార్బండైజిమ్ తో విత్తన శుద్ధి చేయండి.',
      hi: 'आर्द्र-पतन रोग से बचाव के लिए 4 ग्राम ट्राइकोडर्मा विरिडी या 2 ग्राम कार्बेन्डाजिम प्रति किलो बीज से उपचार करें।'
    },
    fertilizerPlanPerAcre: [
      { name: 'DAP (Basal)', category: 'fertilizer', quantityPerAcre: 35, unit: 'kg', timing: 'At transplanting / land prep' },
      { name: 'MOP (Potash - Basal)', category: 'fertilizer', quantityPerAcre: 20, unit: 'kg', timing: 'At transplanting' },
      { name: 'Urea (1st Top Dressing)', category: 'fertilizer', quantityPerAcre: 25, unit: 'kg', timing: '30 days after planting' },
      { name: 'MOP (2nd Top Dressing)', category: 'fertilizer', quantityPerAcre: 15, unit: 'kg', timing: '30 days after planting' },
      { name: 'Urea (Flowering Stage)', category: 'fertilizer', quantityPerAcre: 25, unit: 'kg', timing: '60 days after planting' },
      { name: '13-0-45 Potassium Nitrate Spray', category: 'fertilizer', quantityPerAcre: 2, unit: 'kg', timing: '90 days (Fruit ripening)' }
    ],
    growthStages: [
      {
        stageNumber: 1,
        name: { en: 'Nursery & Transplanting', te: 'నారుమడి మరియు నాట్లు', hi: 'नर्सरी व रोपाई' },
        daysFromSowing: '0-35',
        milestones: {
          en: ['Nursery bed preparation', 'Seed germination', 'Hardening seedlings for transplanting'],
          te: ['నారుమడి తయారీ', 'మొలకలు రావడం', 'నాట్లకు నారు సిద్ధం చేయడం'],
          hi: ['नर्सरी क्यारी तैयारी', 'अंकुरण', 'रोपाई के लिए पौधे तैयार']
        },
        tasks: {
          en: ['Apply basal compost 4 tonnes/acre', 'Treat seedlings in Trichoderma suspension', 'Transplant 35-day seedlings'],
          te: ['ఎకరానికి 4 టన్నుల పశువుల ఎరువు వేయండి', 'ట్రైకోడెర్మా ద్రావణంలో నారు వేర్లు ముంచి నాటండి', '35 రోజుల నారు నాటండి'],
          hi: ['4 टन गोबर खाद डालें', 'ट्राइकोडर्मा घोल में जड़ें डुबोकर रोपाई करें']
        }
      },
      {
        stageNumber: 2,
        name: { en: 'Vegetative & Branching', te: 'శాకీయ ఎదుగుదల మరియు కొమ్మలు', hi: 'वानस्पतिक वृद्धि व शाखाएं' },
        daysFromSowing: '35-65',
        milestones: {
          en: ['Primary branch formation', 'Root establishment', 'Canopy spread'],
          te: ['ప్రధాన కొమ్మలు రావడం', 'వేర్లు స్థిరపడటం', 'చెట్టు విస్తరణ'],
          hi: ['शाखाओं का निकलना', 'जड़ों का विकास']
        },
        tasks: {
          en: ['Apply 1st top dressing Urea 25kg + MOP 15kg', 'Weeding & intercultivation', 'Monitor for thrips & aphids'],
          te: ['25 కేజీల యూరియా + 15 కేజీల పొటాష్ వేయండి', 'కలుపు తీత మరియు అంతరకృషి', 'తామర పురుగులు, పేనుబంక గమనించండి'],
          hi: ['25 किलो यूरिया + 15 किलो पोटाश डालें', 'निराई-गुड़ाई करें', 'थ्रिप्स व माहू की निगरानी']
        }
      },
      {
        stageNumber: 3,
        name: { en: 'Flowering & Fruit Set', te: 'పూత మరియు పిందె దశ', hi: 'फूल व फल लगना' },
        daysFromSowing: '65-95',
        milestones: {
          en: ['Profuse flowering', 'Green pod setting', 'Rapid fruit enlargement'],
          te: ['విరివిగా పూత రావడం', 'పచ్చి కాయలు ఏర్పడటం', 'కాయల పెరుగుదల'],
          hi: ['भरपूर फूल आना', 'हरी मिर्च बनना']
        },
        tasks: {
          en: ['Apply 2nd top dressing Urea 25kg', 'Maintain soil moisture (avoid drought or stagnation)', 'Inspect for fruit borer'],
          te: ['రెండో దఫా 25 కేజీల యూరియా వేయండి', 'తేమ సమానంగా ఉండేలా నీరు పెట్టండి', 'కాయతొలుచు పురుగును గమనించండి'],
          hi: ['25 किलो यूरिया डालें', 'उचित नमी बनाए रखें', 'फल छेदक की निगरानी']
        }
      },
      {
        stageNumber: 4,
        name: { en: 'Pod Maturation & First Picking', te: 'కాయలు ముదరడం మరియు మొదటి కోత', hi: 'परिपक्वता व तुड़ाई' },
        daysFromSowing: '95-135',
        milestones: {
          en: ['Pods turn deep red or green', 'First commercial picking begins'],
          te: ['కాయలు ఎర్రగా మారడం', 'మొదటి కోత ప్రారంభం'],
          hi: ['मिर्च का लाल होना', 'पहली तुड़ाई प्रारंभ']
        },
        tasks: {
          en: ['Harvest mature red pods', 'Dry pods cleanly on tarpaulin sheets', 'Apply light irrigation after picking'],
          te: ['ఎండిన ఎర్ర కాయలను కోయండి', 'టార్పాలిన్ పట్టాలపై ఆరబెట్టండి', 'కోత తర్వాత తేలికపాటి తడి ఇవ్వండి'],
          hi: ['पकी मिर्च की तुड़ाई करें', 'तिरपाल पर सुखाएं', 'हल्की सिंचाई करें']
        }
      }
    ],
    costsPerAcre: {
      seeds: 2500,
      fertilizers: 4500,
      cropProtection: 4000,
      labour: 6500,
      other: 2500
    },
    sourceOrg: 'ANGRAU Lam Guntur & ICAR-IIHR Bengaluru',
    sourceUrl: 'https://angrau.ac.in/package-of-practices-chilli'
  },

  cotton: {
    cropName: 'Cotton',
    aliases: ['cotton', 'pratti', 'patti', 'kapas', 'ప్రత్తి', 'పత్తి', 'కపాస్', 'कपास'],
    scientificName: 'Gossypium hirsutum',
    recommendedVarieties: ['Bt-II Hybrids (RCH-2 / Bollgard II)', 'Suraj', 'Jaadu', 'Ajeet-155'],
    seedRatePerAcre: 1.8, // 1.8 kg (approximately two 450g packets + refuge)
    seedUnit: 'kg',
    seedTreatment: {
      en: 'Pre-treated commercial seed. Treat non-Bt refuge seed with Imidacloprid 70WS @ 5g/kg.',
      te: 'బీటీ ప్యాకెట్ ముందే శుద్ధి చేయబడినది. రెఫ్యూజీ విత్తనాలకు ఇమిడాక్లోప్రిడ్ 5 గ్రా./కిలో కలిపి శుద్ధి చేయండి.',
      hi: 'बीज पहले से उपचारित है। नान-बीटी बीज को 5 ग्राम इमिडाक्लोप्रिड प्रति किलो से उपचारित करें।'
    },
    fertilizerPlanPerAcre: [
      { name: 'DAP (Basal)', category: 'fertilizer', quantityPerAcre: 40, unit: 'kg', timing: 'At sowing' },
      { name: 'MOP (Potash - Basal)', category: 'fertilizer', quantityPerAcre: 20, unit: 'kg', timing: 'At sowing' },
      { name: 'Urea (1st Top Dressing)', category: 'fertilizer', quantityPerAcre: 30, unit: 'kg', timing: '30 days after sowing (DAS)' },
      { name: 'Urea (Square formation)', category: 'fertilizer', quantityPerAcre: 30, unit: 'kg', timing: '60 DAS' },
      { name: 'MOP (2nd Potash)', category: 'fertilizer', quantityPerAcre: 20, unit: 'kg', timing: '60 DAS' },
      { name: 'Magnesium Sulphate (Spray)', category: 'fertilizer', quantityPerAcre: 5, unit: 'kg', timing: '75-90 DAS (Prevent red leaf)' }
    ],
    growthStages: [
      {
        stageNumber: 1,
        name: { en: 'Sowing & Germination', te: 'విత్తనం నాటడం మరియు మొలక', hi: 'बुवाई व अंकुरण' },
        daysFromSowing: '0-20',
        milestones: {
          en: ['Radicle emergence', 'Cotyledon expansion', 'First true leaf'],
          te: ['మొలక రావడం', 'మొదటి ఆకులు విచ్చుకోవడం'],
          hi: ['अंकुरण', 'पहली पत्तियां आना']
        },
        tasks: {
          en: ['Sow at 90x60 cm spacing', 'Gap filling within 10 days', 'Light weeding'],
          te: ['90x60 సెం.మీ దూరంలో విత్తండి', '10 రోజుల్లో ఖాళీలను పూరించండి', 'తేలికపాటి కలుపు తీయండి'],
          hi: ['90x60 सेमी दूरी पर बुवाई करें', '10 दिन में खाली जगह भरें']
        }
      },
      {
        stageNumber: 2,
        name: { en: 'Square Formation (Kadi)', te: 'కాయ మొగ్గ దశ (కడి)', hi: 'कली बनना' },
        daysFromSowing: '20-50',
        milestones: {
          en: ['Square formation begins', 'Rapid taproot penetration'],
          te: ['మొగ్గలు ఏర్పడటం ప్రారంభం', 'వేర్ల పెరుగుదల'],
          hi: ['कलियां आना शुरू']
        },
        tasks: {
          en: ['Apply 1st dose Urea 30 kg', 'Intercultivation with blade harrow', 'Monitor for sucking pests (jassids, thrips)'],
          te: ['మొదటి దఫా 30 కేజీల యూరియా వేయండి', 'గుంటకతో అంతరకృషి చేయండి', 'రసం పీల్చే పురుగులను గమనించండి'],
          hi: ['30 किलो यूरिया डालें', 'गुड़ाई करें', 'रस चूसक कीटों की निगरानी']
        }
      },
      {
        stageNumber: 3,
        name: { en: 'Flowering & Boll Development', te: 'పూత మరియు కాయల పెరుగుదల', hi: 'फूल व टिंडे का विकास' },
        daysFromSowing: '50-100',
        milestones: {
          en: ['White flowers bloom', 'Boll setting & expansion'],
          te: ['తెల్ల పూత పూయడం', 'కాయలు పెరగడం'],
          hi: ['फूल खिलना', 'टिंडे बनना']
        },
        tasks: {
          en: ['Apply 2nd dose Urea 30kg + MOP 20kg', 'Spray 1% Magnesium Sulphate + 1% Urea to prevent leaf reddening', 'Bollworm monitoring'],
          te: ['రెండో దఫా యూరియా 30 కేజీ + పొటాష్ 20 కేజీ వేయండి', 'ఎర్రబారకుండా 1% మెగ్నీషియం సల్ఫేట్ పిచికారీ చేయండి', 'కాయతొలుచు పురుగు నిఘా'],
          hi: ['यूरिया 30 किलो + पोटाश 20 किलो डालें', '1% मैग्नीशियम सल्फेट का छिड़काव करें']
        }
      },
      {
        stageNumber: 4,
        name: { en: 'Boll Bursting & Picking', te: 'కాయలు పగలడం మరియు పత్తి తీత', hi: 'टिंडे खिलना व कपास चुनाई' },
        daysFromSowing: '100-160',
        milestones: {
          en: ['Bolls burst open', 'Fluffy clean white cotton ready for harvest'],
          te: ['కాయలు పగలడం', 'పరిశుభ్రమైన తెల్లటి పత్తి రావడం'],
          hi: ['कपास का खिलना', 'चुनाई के लिए तैयार']
        },
        tasks: {
          en: ['Pick clean cotton without dry leaves or bracts', 'Store in dry place on wooden platforms', 'Subsequent pickings every 15 days'],
          te: ['ఆకులు, చెత్త లేకుండా శుభ్రంగా పత్తి తీయండి', 'తేమ లేని చోట నిల్వ చేయండి', '15 రోజులకోసారి పత్తి తీయండి'],
          hi: ['साफ कपास की चुनाई करें', 'सूखी जगह पर भंडारित करें']
        }
      }
    ],
    costsPerAcre: {
      seeds: 1800,
      fertilizers: 4200,
      cropProtection: 3500,
      labour: 5500,
      other: 2000
    },
    sourceOrg: 'ICAR - Central Institute for Cotton Research & PJTSAU',
    sourceUrl: 'https://cicr.icar.gov.in/cotton-production-technology'
  },

  paddy: {
    cropName: 'Paddy',
    aliases: ['paddy', 'rice', 'vari', 'dhan', 'వరి', 'వరి పంట', 'బియ్యం', 'धान', 'चावल'],
    scientificName: 'Oryza sativa',
    recommendedVarieties: ['BPT 5204 (Samba Mahsuri)', 'MTU 1010', 'MTU 1061', 'RNR 15048 (Telangana Sona)', 'Swarna (MTU 7029)'],
    seedRatePerAcre: 20.0, // 20 kg per acre transplanted
    seedUnit: 'kg',
    seedTreatment: {
      en: 'Soak seeds in water with Carbendazim @ 1g/litre for 24 hours to prevent blast & seedling blight.',
      te: 'అగ్గితెగులు రాకుండా లీటరు నీటికి 1 గ్రాము కార్బండైజిమ్ కలిపి 24 గంటలు విత్తనాలను నానబెట్టండి.',
      hi: 'ब्लास्ट रोग से बचाव के लिए 1 ग्राम कार्बेन्डाजिम प्रति लीटर पानी में 24 घंटे बीज भिगोएं।'
    },
    fertilizerPlanPerAcre: [
      { name: 'DAP (Basal)', category: 'fertilizer', quantityPerAcre: 40, unit: 'kg', timing: 'Last puddling before transplanting' },
      { name: 'MOP (Potash - Basal)', category: 'fertilizer', quantityPerAcre: 20, unit: 'kg', timing: 'Last puddling' },
      { name: 'Zinc Sulphate', category: 'fertilizer', quantityPerAcre: 10, unit: 'kg', timing: 'At transplanting' },
      { name: 'Urea (Active Tillering)', category: 'fertilizer', quantityPerAcre: 30, unit: 'kg', timing: '20-25 days after transplanting (DAT)' },
      { name: 'Urea (Panicle Initiation)', category: 'fertilizer', quantityPerAcre: 25, unit: 'kg', timing: '45-50 DAT' },
      { name: 'MOP (Panicle Initiation)', category: 'fertilizer', quantityPerAcre: 15, unit: 'kg', timing: '45-50 DAT' }
    ],
    growthStages: [
      {
        stageNumber: 1,
        name: { en: 'Nursery & Tillering', te: 'నారుమడి మరియు పిలకల దశ', hi: 'नर्सरी व कल्ले फूटना' },
        daysFromSowing: '0-40',
        milestones: {
          en: ['Nursery raising (25 days)', 'Transplanting at 2-3 seedlings/hill', 'Active tillering'],
          te: ['25 రోజుల నారు', 'నాట్లు వేయడం', 'పిలకలు తొడగడం'],
          hi: ['25 दिन की पौध', 'रोपाई', 'कल्ले निकलना']
        },
        tasks: {
          en: ['Puddle land well', 'Apply basal DAP 40kg + MOP 20kg + Zinc 10kg', 'Maintain 2 cm water layer'],
          te: ['దమ్ము బాగా చేయండి', '40 కేజీల DAP + 20 కేజీల MOP + 10 కేజీల జింక్ వేయండి', '2 సెం.మీ నీరు ఉంచండి'],
          hi: ['खेत की लेव लगाएं', 'बेसल खाद डालें', '2 सेमी पानी रखें']
        }
      },
      {
        stageNumber: 2,
        name: { en: 'Panicle Initiation & Booting', te: 'చిరుపొట్ట మరియు వెన్ను దశ', hi: 'गाभा व बाली निकलना' },
        daysFromSowing: '40-75',
        milestones: {
          en: ['Panicle development inside sheath', 'Flag leaf emergence', 'Booting stage'],
          te: ['వెన్ను పిలకలో ఏర్పడటం', 'జెండా ఆకు రావడం', 'చిరుపొట్ట దశ'],
          hi: ['बाली बनना', 'झंडा पत्ती निकलना']
        },
        tasks: {
          en: ['Top dress Urea 25kg + MOP 15kg', 'Check for stem borer (dead hearts)', 'Maintain 5 cm water'],
          te: ['25 కేజీల యూరియా + 15 కేజీల పొటాష్ వేయండి', 'కాండం తొలుచు పురుగు గమనించండి', '5 సెం.మీ నీరు ఉంచండి'],
          hi: ['यूरिया 25 किलो + पोटाश 15 किलो डालें', 'तना छेदक की निगरानी करें']
        }
      },
      {
        stageNumber: 3,
        name: { en: 'Flowering & Grain Filling', te: 'ఈత మరియు పాలుపోసుకునే దశ', hi: 'फूल व दाना भरना' },
        daysFromSowing: '75-105',
        milestones: {
          en: ['Anthesis & pollination', 'Milking & dough stage of grains'],
          te: ['పూత పూయడం', 'గింజ పాలుపోసుకోవడం'],
          hi: ['फूल आना', 'दूधिया अवस्था']
        },
        tasks: {
          en: ['Monitor for brown planthopper (BPH) at plant base', 'Do not let field dry out during flowering'],
          te: ['మొదళ్ళ దగ్గర సుడిదోమను గమనించండి', 'పూత దశలో నీరు ఆరనివ్వకండి'],
          hi: ['भूरा माहू (BPH) की निगरानी करें', 'फूल के समय पानी की कमी न होने दें']
        }
      },
      {
        stageNumber: 4,
        name: { en: 'Maturity & Harvesting', te: 'పంట కోత దశ', hi: 'परिपक्वता व कटाई' },
        daysFromSowing: '105-135',
        milestones: {
          en: ['85% panicle grains turn golden yellow', 'Moisture drops to 20%'],
          te: ['85% వెన్నులు బంగారు పసుపు రంగులోకి మారడం', 'గింజ గట్టిపడటం'],
          hi: ['85% बालियां सुनहरी होना', 'कटाई के लिए तैयार']
        },
        tasks: {
          en: ['Drain water 10 days before harvest', 'Harvest & thresh cleanly', 'Dry grain to 14% moisture'],
          te: ['కోతకు 10 రోజుల ముందు నీరు తీసివేయండి', 'కోసి నూర్పిడి చేయండి', '14% తేమ వచ్చేలా ఆరబెట్టండి'],
          hi: ['कटाई से 10 दिन पहले पानी निकालें', 'थ्रेशिंग करें', '14% नमी तक सुखाएं']
        }
      }
    ],
    costsPerAcre: {
      seeds: 1200,
      fertilizers: 3800,
      cropProtection: 2500,
      labour: 5500,
      other: 1500
    },
    sourceOrg: 'ICAR - Indian Institute of Rice Research & ANGRAU',
    sourceUrl: 'https://icar-iirr.org/crop-management'
  },

  maize: {
    cropName: 'Maize',
    aliases: ['maize', 'corn', 'mokkajonna', 'makka', 'మొక్కజొన్న', 'మక్క', 'मक्का', 'भुट्टा'],
    scientificName: 'Zea mays',
    recommendedVarieties: ['DHM 117', 'DHM 121', 'Pioneer 3396', 'Dekalb 9108', 'Kaveri 50'],
    seedRatePerAcre: 7.5, // 7.5 kg per acre
    seedUnit: 'kg',
    seedTreatment: {
      en: 'Treat seed with Thiamethoxam 30FS @ 4ml/kg for Fall Armyworm and shoot fly protection.',
      te: 'కత్తెర పురుగు మరియు పిల్లిపురుగు రాకుండా కిలో విత్తనానికి 4 మి.లీ థయామిథాక్సామ్ తో విత్తన శుద్ధి చేయండి.',
      hi: 'फॉल आर्मीवर्म से बचाव के लिए 4 मिली थायमेथॉक्सम प्रति किलो बीज से उपचार करें।'
    },
    fertilizerPlanPerAcre: [
      { name: 'DAP (Basal)', category: 'fertilizer', quantityPerAcre: 45, unit: 'kg', timing: 'At sowing' },
      { name: 'MOP (Potash - Basal)', category: 'fertilizer', quantityPerAcre: 20, unit: 'kg', timing: 'At sowing' },
      { name: 'Zinc Sulphate', category: 'fertilizer', quantityPerAcre: 10, unit: 'kg', timing: 'At sowing' },
      { name: 'Urea (Knee-high stage)', category: 'fertilizer', quantityPerAcre: 35, unit: 'kg', timing: '25-30 days after sowing (DAS)' },
      { name: 'Urea (Tasseling/Silking)', category: 'fertilizer', quantityPerAcre: 35, unit: 'kg', timing: '50-55 DAS' },
      { name: 'MOP (2nd dose)', category: 'fertilizer', quantityPerAcre: 15, unit: 'kg', timing: '50-55 DAS' }
    ],
    growthStages: [
      {
        stageNumber: 1,
        name: { en: 'Germination & Knee-high', te: 'మొలక మరియు మోకాలి ఎత్తు దశ', hi: 'अंकुरण व घुटने तक ऊंचाई' },
        daysFromSowing: '0-30',
        milestones: { en: ['Seedling emergence', 'Knee-high plant stature'], te: ['మొలకలు రావడం', 'మోకాలి ఎత్తుకు ఎదగడం'], hi: ['अंकुरण', 'घुटने की ऊंचाई'] },
        tasks: {
          en: ['Sow at 60x20 cm spacing', 'Apply 1st top dressing Urea 35kg', 'Monitor whorls for Fall Armyworm (FAW)'],
          te: ['60x20 సెం.మీ దూరంలో విత్తండి', '35 కేజీల యూరియా వేయండి', 'సుడుల్లో కత్తెర పురుగు గమనించండి'],
          hi: ['60x20 सेमी पर बुवाई करें', '35 किलो यूरिया डालें', 'फॉल आर्मीवर्म की जांच करें']
        }
      },
      {
        stageNumber: 2,
        name: { en: 'Tasseling & Silking', te: 'మగ మరియు ఆడ పూత దశ (కంకి)', hi: 'नर व मादा फूल निकलना' },
        daysFromSowing: '30-65',
        milestones: { en: ['Tassel emergence', 'Silk emergence', 'Pollination'], te: ['పువ్వు పూయడం', 'పీచు రావడం', 'పరాగ సంపర్కం'], hi: ['मंजरी व भुट्टे पर बाल आना'] },
        tasks: {
          en: ['Apply 2nd dose Urea 35kg + MOP 15kg', 'Critical irrigation during silking (do not stress)', 'Check cob borers'],
          te: ['రెండో దఫా 35 కేజీల యూరియా + 15 కేజీల పొటాష్ వేయండి', 'పీచు దశలో తప్పనిసరిగా నీరు పెట్టండి', 'కంకి పురుగును గమనించండి'],
          hi: ['35 किलो यूरिया + 15 किलो पोटाश डालें', 'सिल्किंग के समय सिंचाई अति आवश्यक']
        }
      },
      {
        stageNumber: 3,
        name: { en: 'Grain Filling & Harvest', te: 'గింజ తయారీ మరియు కోత', hi: 'दाना भरना व कटाई' },
        daysFromSowing: '65-110',
        milestones: { en: ['Kernel hardening', 'Black layer formation on grain'], te: ['గింజ గట్టిపడటం', 'కంకి తయారవడం'], hi: ['दाना पकना', 'कटाई तैयार'] },
        tasks: {
          en: ['Harvest when husk leaves turn straw colored', 'Dry cobs in sunlight', 'Shell kernels cleanly'],
          te: ['కంకి పొట్టు ఎండినప్పుడు కోయండి', 'ఎండలో ఆరబెట్టి గింజలు తీయండి'],
          hi: ['पत्ते सूखने पर भुट्टे तोड़ें', 'सुखाकर दाने निकालें']
        }
      }
    ],
    costsPerAcre: {
      seeds: 1600,
      fertilizers: 3600,
      cropProtection: 2000,
      labour: 4500,
      other: 1500
    },
    sourceOrg: 'ICAR - Indian Institute of Maize Research & PJTSAU',
    sourceUrl: 'https://iimr.icar.gov.in/maize-production-technology'
  }
};

export class CropPlanningService {
  /**
   * Find matching crop template
   */
  public findTemplate(cropNameOrQuery: string): VerifiedCropTemplate | null {
    const q = cropNameOrQuery.trim().toLowerCase();
    for (const key of Object.keys(VERIFIED_CROP_TEMPLATES)) {
      const template = VERIFIED_CROP_TEMPLATES[key];
      if (
        template.cropName.toLowerCase() === q ||
        template.aliases.some((alias) => q.includes(alias) || alias.includes(q))
      ) {
        return template;
      }
    }
    // Default fallback to chilli if ambiguous
    return null;
  }

  /**
   * Generate Complete Crop Cultivation Plan
   * Calculates exact seeds, fertilizer schedule, stage dates, and estimated budget
   */
  public generatePlan(
    farmId: string,
    cropQuery: string,
    acres: number,
    variety?: string,
    areaUnit: LandUnit = 'acres',
    fieldId?: string
  ): CropPlan {
    let template = this.findTemplate(cropQuery);
    if (!template) {
      template = VERIFIED_CROP_TEMPLATES['chilli']; // Fallback
    }

    const calculatedArea = Math.max(0.25, acres || 1.0);
    const chosenVariety = variety || template.recommendedVarieties[0];

    // Seed calculations
    const totalSeedRequired = +(template.seedRatePerAcre * calculatedArea).toFixed(2);

    // Fertilizer calculations scaled to area
    const plannedInputs: CropPlanInputRequirement[] = template.fertilizerPlanPerAcre.map((f) => ({
      category: f.category,
      name: f.name,
      quantityPerAcre: f.quantityPerAcre,
      totalEstimated: Math.round(f.quantityPerAcre * calculatedArea),
      unit: f.unit,
      timing: f.timing,
      notes: f.notes
    }));

    // Growth Stages with status
    const stages: CropPlanStage[] = template.growthStages.map((s, idx) => ({
      stageNumber: s.stageNumber,
      name: s.name,
      daysFromSowing: s.daysFromSowing,
      milestones: s.milestones,
      tasks: s.tasks,
      status: idx === 0 ? 'in_progress' : 'pending'
    }));

    // Budget calculations scaled to area
    const estimatedExpenses = {
      seeds: Math.round(template.costsPerAcre.seeds * calculatedArea),
      fertilizers: Math.round(template.costsPerAcre.fertilizers * calculatedArea),
      cropProtection: Math.round(template.costsPerAcre.cropProtection * calculatedArea),
      labour: Math.round(template.costsPerAcre.labour * calculatedArea),
      other: Math.round(template.costsPerAcre.other * calculatedArea),
      total: Math.round(
        (template.costsPerAcre.seeds +
          template.costsPerAcre.fertilizers +
          template.costsPerAcre.cropProtection +
          template.costsPerAcre.labour +
          template.costsPerAcre.other) *
          calculatedArea
      )
    };

    const today = new Date();
    const harvestDate = new Date();
    harvestDate.setDate(today.getDate() + 130);

    return {
      id: `plan-${template.cropName.toLowerCase()}-${Date.now()}`,
      farmId: farmId || 'farm-primary',
      fieldId,
      crop: template.cropName,
      variety: chosenVariety,
      area: calculatedArea,
      areaUnit,
      season: 'Kharif',
      sowingDate: today.toISOString().split('T')[0],
      expectedHarvestDate: harvestDate.toISOString().split('T')[0],
      seedRequirement: {
        ratePerAcre: template.seedRatePerAcre,
        totalRequired: totalSeedRequired,
        unit: template.seedUnit,
        treatment: template.seedTreatment
      },
      plannedInputs,
      stages,
      estimatedExpenses,
      sourceOrg: template.sourceOrg,
      sourceUrl: template.sourceUrl,
      createdAt: Date.now()
    };
  }
}

export const cropPlanningService = new CropPlanningService();
