import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const KEY_PATTERN = /^bt_[A-Za-z0-9_-]{32}$/;

export const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export function safeEqual(a, b) {
  const digest = (value) => createHash('sha256').update(String(value)).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function createDeviceKey() {
  const key = `bt_${randomBytes(24).toString('base64url')}`;
  return { key, hash: sha256(key), hint: key.slice(-4) };
}

export const looksLikeDeviceKey = (value) => typeof value === 'string' && KEY_PATTERN.test(value);

export const createSessionToken = () => randomBytes(32).toString('base64url');

export const credentialTag = (username, password) =>
  scryptSync(`${username}\0${password}`, 'bus-tracker-session', 16).toString('hex');
