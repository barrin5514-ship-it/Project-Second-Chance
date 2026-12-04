/**
 * Current live-avatar provider disclosures. Anam replaced the previous Nuance
 * prototype as the provider for Myra's live avatar and voice. Keep these links
 * official and do not make retention claims beyond the controls we request.
 */
export const ANAM_PROVIDER_NAME = 'Anam AI Ltd';

export const ANAM_PRIVACY_URL = 'https://anam.ai/privacy-policy';
export const ANAM_TERMS_URL = 'https://anam.ai/terms-of-service';
export const ANAM_DPA_URL = 'https://anam.ai/data-processing';
export const ANAM_RECORDINGS_URL = 'https://anam.ai/docs/personas/session/recordings';

/**
 * Plain-language summary verified against Anam's current documentation on
 * 2026-12-04:
 * - Anam processes microphone audio to produce the avatar response.
 * - The app requests recording:false and transcripts:false.
 * - That is not Zero Data Retention; Anam says the rest of the session report
 *   and operational metadata may still be stored.
 */
export const ANAM_PLAIN_LANGUAGE_SUMMARY =
  "When you start a live conversation, Anam receives your microphone audio and any typed messages so it can create Myra's voice and animated face. Your camera stays off. This app asks Anam to turn off session recording and transcripts, but that is not Anam's Zero Data Retention. Anam says it may still keep the rest of the session report, analytics and operational data. Anam's Privacy Policy and Terms of Service apply.";
