import crypto from 'node:crypto';

export const SPECIAL_ROSTER = {
  '1316549466303627324': { characterId: 'kitten', label: 'Cat' },
  '1096536769282965605': { characterId: 'owl', label: 'Owl' },
  '998653069778751549': { characterId: 'phoenix_chick', label: 'Phoenix' },
  '1144247351884644515': { characterId: 'fairy_spring', label: 'Lemon Fairy' },
  '717691101389127710': { characterId: 'grandpa', label: 'Old Man' },
  '1374327854200000572': { characterId: 'fairy_autumn', label: 'Autumn Fairy' },
};

export const CHARACTER_LABELS = {
  kitten: 'Cat',
  owl: 'Owl',
  phoenix_chick: 'Phoenix',
  fairy_spring: 'Lemon Fairy',
  grandpa: 'Old Man',
  fairy_autumn: 'Autumn Fairy',
  boy_striped: 'Winter Wanderer (Boy)',
  girl_pigtails: 'Winter Wanderer (Girl)',
};

export function normalizeUid(raw) {
  return String(raw ?? '').trim();
}

export function isValidUid(uid) {
  return /^[a-zA-Z0-9._-]{3,32}$/.test(uid);
}

export function getSpecialEntry(uid) {
  return SPECIAL_ROSTER[uid] ?? null;
}

export function assignGuestCharacter(uid) {
  const digest = crypto.createHash('sha256').update(`nest-guest-char:${uid}`).digest();
  return digest[0] % 2 === 0 ? 'girl_pigtails' : 'boy_striped';
}

export function deriveInviteKey(uid, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`nest-invite-v1:${uid}`)
    .digest('hex')
    .slice(0, 12);
}

export function verifyInviteKey(uid, providedKey, secret) {
  if (!providedKey || typeof providedKey !== 'string') return false;
  const expected = Buffer.from(deriveInviteKey(uid, secret), 'utf8');
  const actual = Buffer.from(providedKey.trim().toLowerCase(), 'utf8');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function generateDeviceToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashDeviceToken(token) {
  return crypto.createHash('sha256').update(`nest-device:${token}`).digest('hex');
}

export function hashWishVoter(uid, secret) {
  return crypto.createHmac('sha256', secret).update(`nest-wished-v1:${uid}`).digest('hex');
}
