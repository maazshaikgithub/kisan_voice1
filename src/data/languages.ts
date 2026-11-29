import { LanguageCode, LanguageInfo } from '../types';

export const LANGUAGE_REGISTRY: Record<LanguageCode, LanguageInfo> = {
  te: {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    speechCode: 'te-IN',
    onlineASR: true,
    offlineASR: false, // Browser Web Speech API requires network; offline local text commands & knowledge packs supported
    onlineTTS: true,
    offlineTTS: false, // Dynamically true only when local te-IN OS voice is installed
    agriTerminology: true,
    testedStatus: 'fully_tested',
    sampleQuestions: [
      {
        text: 'నా ప్రత్తి ఆకులు పసుపు రంగులోకి మారుతున్నాయి, ఏం చేయాలి?',
        translation: 'My cotton leaves are turning yellow, what should I do?',
        crop: 'Cotton'
      },
      {
        text: 'వరిలో ఆకుమచ్చ లేదా అగ్గితెగులు లక్షణాలు కనిపిస్తున్నాయి',
        translation: 'Paddy is showing blast or leaf spot symptoms',
        crop: 'Paddy'
      },
      {
        text: 'మిరపలో ఆకుముడత మరియు పేనుబంక నివారణ ఏమిటి?',
        translation: 'What is the remedy for chilli leaf curl and aphids?',
        crop: 'Chilli'
      }
    ]
  },
  hi: {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    speechCode: 'hi-IN',
    onlineASR: true,
    offlineASR: false,
    onlineTTS: true,
    offlineTTS: false,
    agriTerminology: true,
    testedStatus: 'fully_tested',
    sampleQuestions: [
      {
        text: 'कपास की पत्तियां पीली पड़ रही हैं, क्या उपाय करें?',
        translation: 'Cotton leaves are turning yellow, what should I do?',
        crop: 'Cotton'
      },
      {
        text: 'गेहूं में पीला रतुआ (येलो रस्ट) के लक्षण दिख रहे हैं',
        translation: 'Yellow rust symptoms are appearing on wheat',
        crop: 'Wheat'
      },
      {
        text: 'धान की फसल में तना छेदक कीट की रोकथाम कैसे करें?',
        translation: 'How to prevent stem borer in paddy crop?',
        crop: 'Paddy'
      }
    ]
  },
  en: {
    code: 'en',
    name: 'English (Indian)',
    nativeName: 'English (India)',
    speechCode: 'en-IN',
    onlineASR: true,
    offlineASR: false,
    onlineTTS: true,
    offlineTTS: true, // English OS voice is typically installed locally on Windows/macOS/Android
    agriTerminology: true,
    testedStatus: 'fully_tested',
    sampleQuestions: [
      {
        text: 'My cotton leaves are turning yellow and reddening',
        translation: 'Cotton leaves yellowing and reddening',
        crop: 'Cotton'
      },
      {
        text: 'How to control blast disease in paddy crop?',
        translation: 'Paddy blast control',
        crop: 'Paddy'
      },
      {
        text: 'Chilli leaf curl and thrips management guidance',
        translation: 'Chilli leaf curl management',
        crop: 'Chilli'
      }
    ]
  },
  ta: {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    speechCode: 'ta-IN',
    onlineASR: true,
    offlineASR: false,
    onlineTTS: true,
    offlineTTS: false,
    agriTerminology: true,
    testedStatus: 'beta_tested',
    sampleQuestions: [
      {
        text: 'பருத்தி இலைகள் மஞ்சள் நிறமாக மாறுகின்றன',
        translation: 'Cotton leaves turning yellow',
        crop: 'Cotton'
      }
    ]
  },
  kn: {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    speechCode: 'kn-IN',
    onlineASR: true,
    offlineASR: false,
    onlineTTS: true,
    offlineTTS: false,
    agriTerminology: true,
    testedStatus: 'beta_tested',
    sampleQuestions: [
      {
        text: 'ಹತ್ತಿ ಎಲೆಗಳು ಹಳದಿಯಾಗುತ್ತಿವೆ, ಪರಿಹಾರವೇನು?',
        translation: 'Cotton leaves turning yellow, remedy?',
        crop: 'Cotton'
      }
    ]
  },
  mr: {
    code: 'mr',
    name: 'Marathi',
    nativeName: 'मराठी',
    speechCode: 'mr-IN',
    onlineASR: true,
    offlineASR: false,
    onlineTTS: true,
    offlineTTS: false,
    agriTerminology: true,
    testedStatus: 'beta_tested',
    sampleQuestions: [
      {
        text: 'कापसाची पाने पिवळी पडत आहेत, काय उपाय करावा?',
        translation: 'Cotton leaves turning yellow, what remedy?',
        crop: 'Cotton'
      }
    ]
  },
  bn: {
    code: 'bn',
    name: 'Bengali',
    nativeName: 'বাংলা',
    speechCode: 'bn-IN',
    onlineASR: true,
    offlineASR: false,
    onlineTTS: true,
    offlineTTS: false,
    agriTerminology: false,
    testedStatus: 'ready_for_testing',
    sampleQuestions: []
  },
  gu: {
    code: 'gu',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    speechCode: 'gu-IN',
    onlineASR: true,
    offlineASR: false,
    onlineTTS: true,
    offlineTTS: false,
    agriTerminology: false,
    testedStatus: 'ready_for_testing',
    sampleQuestions: []
  },
  pa: {
    code: 'pa',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    speechCode: 'pa-IN',
    onlineASR: true,
    offlineASR: false,
    onlineTTS: true,
    offlineTTS: false,
    agriTerminology: false,
    testedStatus: 'ready_for_testing',
    sampleQuestions: []
  },
  or: {
    code: 'or',
    name: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    speechCode: 'or-IN',
    onlineASR: true,
    offlineASR: false,
    onlineTTS: false,
    offlineTTS: false,
    agriTerminology: false,
    testedStatus: 'planned',
    sampleQuestions: []
  }
};

export const SUPPORTED_LANGUAGES = Object.values(LANGUAGE_REGISTRY);

export function getLanguageInfo(code: LanguageCode): LanguageInfo {
  return LANGUAGE_REGISTRY[code] || LANGUAGE_REGISTRY.en;
}

export function isLanguageTested(code: LanguageCode): boolean {
  return LANGUAGE_REGISTRY[code]?.testedStatus === 'fully_tested';
}
