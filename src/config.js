import { validateConfig } from './sync.js';

export async function loadDefaultConfig() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const config = await response.json();
    return config.url && config.publicKey ? validateConfig(config) : null;
  } catch { return null; }
}
