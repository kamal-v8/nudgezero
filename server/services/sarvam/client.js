import { SarvamAIClient } from 'sarvamai';
import { requireApiKey } from '../../middleware/guardrails.js';

let cachedClient = null;
let cachedKey = null;

export function getSarvamClient() {
  const apiKey = requireApiKey();
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new SarvamAIClient({ apiSubscriptionKey: apiKey });
    cachedKey = apiKey;
  }
  return cachedClient;
}
