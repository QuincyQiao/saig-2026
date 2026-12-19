// A fresh content key per letter. Neither stored login verifier is a decryption key.
// Authenticated metadata binds a sealed envelope to its id, date and fingerprint.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';

const confidential = [
  'title', 'salutation', 'authorAlias', 'answers', 'keywords', 'letterText', 'fidelityReport',
  'tone', 'toneLabel', 'moodTag', 'seasonTag',
];
const context = c => Buffer.from(JSON.stringify([c.id, c.createdAt, c.unlockAt, c.sealDigest, c.ownerOnly]));
const passKey = (secret, c) => scryptSync(secret, 'letter-v1:' + c.passphraseSalt, 32);
const tokenKey = (secret, c) => createHash('sha256').update('letter-v1:' + c.id + ':' + secret).digest();
function enclose(bytes, key, c) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(context(c));
  return Buffer.concat([iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]).toString('base64');
}

function open(value, key, c) {
  const bytes = Buffer.from(value, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  decipher.setAAD(context(c));
  decipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
}

export function protectLetter(capsule, passphrase, ownerToken) {
  const copy = { ...capsule };
  const content = { ownerToken };
  for (const name of confidential) {
    content[name] = copy[name];
    delete copy[name];
  }
  const key = randomBytes(32);
  copy.envelope = {
    version: 1,
    content: enclose(Buffer.from(JSON.stringify(content)), key, copy),
    byPass: enclose(key, passKey(passphrase, copy), copy),
    byToken: enclose(key, tokenKey(ownerToken, copy), copy),
  };
  return copy;
}

// Call only after verifying the supplied credential with the common rate limiter.
export function revealLetter(capsule, auth) {
  const box = capsule.envelope;
  if (!box) return capsule;
  const key = auth.token
    ? open(box.byToken, tokenKey(auth.token, capsule), capsule)
    : open(box.byPass, passKey(auth.passphrase, capsule), capsule);
  return { ...capsule, ...JSON.parse(open(box.content, key, capsule).toString()) };
}

// Legacy opt-in API only. A revoked grant removes all public fields on disk.
export function setLegacyExcerpt(stored, readable) {
  if (!stored.envelope) return;
  for (const name of confidential) {
    delete stored[name];
    if (!readable || name === 'answers' || name === 'salutation') continue;
    const { summary, fidelityScore } = readable.fidelityReport;
    stored[name] = name === 'fidelityReport' ? { summary, fidelityScore } : readable[name];
  }
}
