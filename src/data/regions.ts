export interface DistrictInfo {
  name: string;
  nameTe: string;
  nameHi: string;
  majorCrops: string[];
  lat: number;
  lon: number;
}

export interface StateInfo {
  name: string;
  nameTe: string;
  nameHi: string;
  code: string;
  districts: DistrictInfo[];
}

export const INDIAN_STATES: StateInfo[] = [
  {
    name: 'Andhra Pradesh',
    nameTe: 'ఆంధ్రప్రదేశ్',
    nameHi: 'आंध्र प्रदेश',
    code: 'AP',
    districts: [
      { name: 'Guntur', nameTe: 'గుంటూరు', nameHi: 'गुंटूर', majorCrops: ['Chilli', 'Cotton', 'Paddy', 'Tobacco'], lat: 16.3067, lon: 80.4365 },
      { name: 'Krishna', nameTe: 'కృష్ణా', nameHi: 'कृष्णा', majorCrops: ['Paddy', 'Sugarcane', 'Cotton', 'Mango'], lat: 16.5062, lon: 80.6480 },
      { name: 'Kurnool', nameTe: 'కర్నూలు', nameHi: 'कर्नूल', majorCrops: ['Cotton', 'Groundnut', 'Sunflower', 'Jowar'], lat: 15.8281, lon: 78.0373 },
      { name: 'Prakasam', nameTe: 'ప్రకాశం', nameHi: 'प्रकाशम', majorCrops: ['Tobacco', 'Chilli', 'Cotton', 'Bengal Gram'], lat: 15.5057, lon: 80.0499 },
      { name: 'West Godavari', nameTe: 'పశ్చిమ గోదావరి', nameHi: 'पश्चिम गोदावरी', majorCrops: ['Paddy', 'Oil Palm', 'Coconut', 'Cocoa'], lat: 16.7107, lon: 81.0952 }
    ]
  },
  {
    name: 'Telangana',
    nameTe: 'తెలంగాణ',
    nameHi: 'तेलंगाना',
    code: 'TG',
    districts: [
      { name: 'Warangal', nameTe: 'వరంగల్', nameHi: 'वारंगल', majorCrops: ['Cotton', 'Chilli', 'Paddy', 'Maize'], lat: 17.9689, lon: 79.5941 },
      { name: 'Karimnagar', nameTe: 'కరీంనగర్', nameHi: 'करीमनगर', majorCrops: ['Paddy', 'Cotton', 'Maize', 'Turmeric'], lat: 18.4386, lon: 79.1288 },
      { name: 'Nalgonda', nameTe: 'నల్గొండ', nameHi: 'नलगोंडा', majorCrops: ['Paddy', 'Cotton', 'Sweet Orange', 'Castor'], lat: 17.0575, lon: 79.2684 },
      { name: 'Khammam', nameTe: 'ఖమ్మం', nameHi: 'खम्मम', majorCrops: ['Chilli', 'Cotton', 'Paddy', 'Maize'], lat: 17.2473, lon: 80.1514 },
      { name: 'Mahabubnagar', nameTe: 'మహబూబ్ నగర్', nameHi: 'महबूबनगर', majorCrops: ['Cotton', 'Maize', 'Castor', 'Groundnut'], lat: 16.7488, lon: 78.0035 }
    ]
  },
  {
    name: 'Punjab',
    nameTe: 'పంజాబ్',
    nameHi: 'पंजाब',
    code: 'PB',
    districts: [
      { name: 'Ludhiana', nameTe: 'లూధియానా', nameHi: 'लुधियाना', majorCrops: ['Wheat', 'Paddy', 'Maize', 'Mustard'], lat: 30.9010, lon: 75.8573 },
      { name: 'Amritsar', nameTe: 'అమృత్‌సర్', nameHi: 'अमृतसर', majorCrops: ['Wheat', 'Basmati Rice', 'Potato'], lat: 31.6340, lon: 74.8723 },
      { name: 'Patiala', nameTe: 'పాటియాలా', nameHi: 'पटियाला', majorCrops: ['Wheat', 'Paddy', 'Sunflower', 'Sugarcane'], lat: 30.3398, lon: 76.3869 }
    ]
  },
  {
    name: 'Haryana',
    nameTe: 'హర్యానా',
    nameHi: 'हरियाणा',
    code: 'HR',
    districts: [
      { name: 'Karnal', nameTe: 'కర్నాల్', nameHi: 'करनाल', majorCrops: ['Wheat', 'Basmati Rice', 'Mustard', 'Sugarcane'], lat: 29.6857, lon: 76.9905 },
      { name: 'Hisar', nameTe: 'హిసార్', nameHi: 'हिसार', majorCrops: ['Cotton', 'Wheat', 'Mustard', 'Guar'], lat: 29.1492, lon: 75.7217 }
    ]
  },
  {
    name: 'Maharashtra',
    nameTe: 'మహారాష్ట్ర',
    nameHi: 'महाराष्ट्र',
    code: 'MH',
    districts: [
      { name: 'Yavatmal', nameTe: 'యావత్మాల్', nameHi: 'यवतमाल', majorCrops: ['Cotton', 'Soybean', 'Pigeonpea'], lat: 20.3888, lon: 78.1204 },
      { name: 'Nashik', nameTe: 'నాసిక్', nameHi: 'नासिक', majorCrops: ['Onion', 'Grapes', 'Tomato', 'Pomegranate'], lat: 19.9975, lon: 73.7898 },
      { name: 'Pune', nameTe: 'పూణే', nameHi: 'पुणे', majorCrops: ['Sugarcane', 'Soybean', 'Vegetables', 'Flowers'], lat: 18.5204, lon: 73.8567 }
    ]
  },
  {
    name: 'Uttar Pradesh',
    nameTe: 'ఉత్తర ప్రదేశ్',
    nameHi: 'उत्तर प्रदेश',
    code: 'UP',
    districts: [
      { name: 'Meerut', nameTe: 'మీరట్', nameHi: 'मेरठ', majorCrops: ['Sugarcane', 'Wheat', 'Mustard', 'Potato'], lat: 28.9845, lon: 77.7064 },
      { name: 'Varanasi', nameTe: 'వారణాసి', nameHi: 'वाराणसी', majorCrops: ['Paddy', 'Wheat', 'Vegetables', 'Pulses'], lat: 25.3176, lon: 82.9739 }
    ]
  },
  {
    name: 'Karnataka',
    nameTe: 'కర్ణాటక',
    nameHi: 'कर्नाटक',
    code: 'KA',
    districts: [
      { name: 'Dharwad', nameTe: 'ధార్వాడ్', nameHi: 'धारवाड़', majorCrops: ['Cotton', 'Chilli', 'Groundnut', 'Soybean'], lat: 15.4589, lon: 75.0078 },
      { name: 'Bellary', nameTe: 'బళ్లారి', nameHi: 'बेल्लारी', majorCrops: ['Chilli', 'Cotton', 'Paddy', 'Maize'], lat: 15.1394, lon: 76.9214 },
      { name: 'Kolar', nameTe: 'కోలార్', nameHi: 'कोलार', majorCrops: ['Tomato', 'Potato', 'Mulberry', 'Ragi'], lat: 13.1367, lon: 78.1291 }
    ]
  },
  {
    name: 'Tamil Nadu',
    nameTe: 'తమిళనాడు',
    nameHi: 'तमिलनाडु',
    code: 'TN',
    districts: [
      { name: 'Thanjavur', nameTe: 'తంజావూరు', nameHi: 'तंजावुर', majorCrops: ['Paddy', 'Blackgram', 'Coconut', 'Banana'], lat: 10.7870, lon: 79.1378 },
      { name: 'Coimbatore', nameTe: 'కోయంబత్తూరు', nameHi: 'कोयंबटूर', majorCrops: ['Cotton', 'Sugarcane', 'Maize', 'Turmeric'], lat: 11.0168, lon: 76.9558 }
    ]
  }
];

export function getDefaultDistrict(): DistrictInfo {
  return INDIAN_STATES[0].districts[0]; // Guntur, Andhra Pradesh
}
