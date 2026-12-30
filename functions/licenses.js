/**
 * Premium by LICENSE KEY: the customer pays the seller (M-Pesa, bank transfer, cash...),
 * an admin creates a key ("SPLS-7K4Q-X9TD-2MRB-H6WF"), the customer types it in the app.
 * Only a hash of the key is stored, so a key cannot be read back from the database.
 */
const crypto = require('crypto');

// No 0/O, 1/I/L: easy to read and type.
const KEY_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PREFIX = 'SPLS';
const MIN_DAYS = 7;
const MAX_DAYS = 730;
const MAX_COUNT = 50;

/** A new random key: SPLS-XXXX-XXXX-XXXX-XXXX. */
function makeKey() {
  const bytes = crypto.randomBytes(16);
  const chars = Array.from(bytes, b => KEY_CHARS[b % KEY_CHARS.length]).join('');
  return [PREFIX, chars.slice(0, 4), chars.slice(4, 8), chars.slice(8, 12), chars.slice(12, 16)].join('-');
}

/** What the customer typed -> "SPLS-XXXX-XXXX-XXXX-XXXX", or '' when it cannot be a key. */
function normKey(text) {
  const raw = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = raw.startsWith(PREFIX) ? raw.slice(4) : raw;
  if (body.length !== 16 || [...body].some(c => !KEY_CHARS.includes(c))) return '';
  return [PREFIX, body.slice(0, 4), body.slice(4, 8), body.slice(8, 12), body.slice(12, 16)].join('-');
}

/** Database id of a key (sha256). */
function hashKey(key) {
  return crypto.createHash('sha256').update(normKey(key)).digest('hex');
}

/** Checks an admin's request to create keys. Returns { kind, days, count, note } or an error text. */
function checkCreate(body) {
  const kind = body && body.kind;
  const days = Math.floor(Number(body && body.days));
  const count = Math.floor(Number((body && body.count) || 1));
  if (kind !== 'client' && kind !== 'entity') return 'Tipo inválido (cliente ou entidade).';
  if (!(days >= MIN_DAYS && days <= MAX_DAYS)) return `Duração inválida (${MIN_DAYS} a ${MAX_DAYS} dias).`;
  if (!(count >= 1 && count <= MAX_COUNT)) return `Quantidade inválida (1 a ${MAX_COUNT}).`;
  return { kind, days, count, note: String((body && body.note) || '').slice(0, 80) };
}

module.exports = { makeKey, normKey, hashKey, checkCreate, KEY_CHARS };
