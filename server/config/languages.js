// 10 Indian languages supported end-to-end (+ en-IN base option).
// Note: Odia uses `od-IN` on Sarvam REST/Batch APIs.
// Verified Bulbul v4-flash persona IDs per Sarvam TTS docs; ml-IN and od-IN
// do not have dedicated v4 personas, so any valid v4 persona speaks them
// when language_code is set explicitly.

export const SUPPORTED_LANGUAGES = [
  {
    code: 'en-IN',
    label: 'English',
    nativeLabel: 'English',
    short: 'EN',
    ttsSpeaker: 'simran_en_customer',
    isIndicGoal: false,
  },
  {
    code: 'hi-IN',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    short: 'HI',
    ttsSpeaker: 'aparna_hi_customer',
    isIndicGoal: true,
  },
  {
    code: 'kn-IN',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    short: 'KN',
    ttsSpeaker: 'chaitra_kn_conversation',
    isIndicGoal: true,
  },
  {
    code: 'ta-IN',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    short: 'TA',
    ttsSpeaker: 'gokul_ta_narration',
    isIndicGoal: true,
  },
  {
    code: 'te-IN',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    short: 'TE',
    ttsSpeaker: 'kavitha_te_conversation',
    isIndicGoal: true,
  },
  {
    code: 'ml-IN',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    short: 'ML',
    ttsSpeaker: 'simran_en_customer',
    isIndicGoal: true,
  },
  {
    code: 'mr-IN',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    short: 'MR',
    ttsSpeaker: 'ishita_mr_conversational',
    isIndicGoal: true,
  },
  {
    code: 'gu-IN',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી',
    short: 'GU',
    ttsSpeaker: 'bhavik_gu_conversation',
    isIndicGoal: true,
  },
  {
    code: 'bn-IN',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    short: 'BN',
    ttsSpeaker: 'roopa_bn_conversational',
    isIndicGoal: true,
  },
  {
    code: 'pa-IN',
    label: 'Punjabi',
    nativeLabel: 'ਪੰਜਾਬੀ',
    short: 'PA',
    ttsSpeaker: 'anand_pa_conversation',
    isIndicGoal: true,
  },
  {
    code: 'od-IN',
    label: 'Odia',
    nativeLabel: 'ଓଡ଼ିଆ',
    short: 'OD',
    ttsSpeaker: 'simran_en_customer',
    isIndicGoal: true,
  },
];

export const LANGUAGE_MAP = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang])
);

export const INDIC_LANGUAGE_COUNT = SUPPORTED_LANGUAGES.filter(
  (lang) => lang.isIndicGoal
).length;

export function resolveLanguage(code) {
  if (code && LANGUAGE_MAP[code]) return LANGUAGE_MAP[code];
  // Accept legacy Odia code gracefully
  if (code === 'or-IN') return LANGUAGE_MAP['od-IN'];
  return LANGUAGE_MAP['en-IN'];
}
