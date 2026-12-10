/**
 * Language Case Review must never use: it would turn a question for an attorney into a finding of guilt or of a
 * rights violation, an eligibility claim or a promise about the outcome. Used by tests only, in both languages.
 * It lists statements, not topics: the product's own cautious wording ("not legal advice", "question for an
 * attorney") must pass.
 */
export const FORBIDDEN_CASE_LANGUAGE = new RegExp(
  [
    // English
    'violat',
    'illegal',
    'unlawful',
    'guilty',
    'entitled',
    'you will win',
    'guarantee',
    // Spanish
    'culpab',
    'ilegal',
    'il\\u00edcit',
    'viol(?:a|\\u00f3|o)(?:ron|ci\\u00f3n|r)?\\b',
    'violaci',
    'tiene(?:s)? derecho',
    'usted ganar[\\u00e1a]',
    'garantiz',
    'garant\\u00eda de',
    'es elegible',
    'califica para',
  ].join('|'),
  'iu',
);
