'use strict';

/**
 * INTEGRATION API of Stay+ (Premium entities). One HTTPS function, "api":
 *
 *   GET  /v1/summary?from=YYYY-MM-DD&to=YYYY-MM-DD      totals for the period (JSON)
 *   GET  /v1/bookings?from&to[&format=csv]               one row per booking   (Power BI)
 *   GET  /v1/offers[?format=csv]                         the entity's offers   (Power BI)
 *   GET  /v1/payments?from&to[&format=csv]               paid bookings         (Power BI)
 *   GET  /v1/primavera/sales?from&to                     sales lines, CSV ";"  (Primavera import)
 *   GET  /v1/dhis2/dataValueSets?period=YYYYMM           monthly figures in DHIS2 format
 *   POST /v1/dhis2/push?period=YYYYMM                    sends those figures to the entity's DHIS2
 *
 * Who is asking:
 *   - an API key:   header "X-Api-Key: sp_..."  or  ?key=sp_...   (Power BI, scripts)
 *   - the owner in the app: "Authorization: Bearer <Firebase login token>"
 *
 * Database:
 *   apiKeys/{sha256 of key}      = { entityId, createdAt }        server only
 *   apiKeyIndex/{entityId}       = sha256 of the current key      server only
 *   entityIntegrations/{id}      = { apiKeyLast4, dhis2: {...}, primavera: {...} }   owner
 *   entitySecrets/{id}/dhis2     = { username, password }        owner writes, nobody reads
 */

const crypto = require('crypto');

/* ---------------------------- pure helpers (unit tested) ---------------------------- */

/** "YYYY-MM-DD" or ''. */
function isoDay(value) {
  const s = String(value || '');
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

/** Nights between two dates (at least 1). */
function nightsOf(b) {
  const from = new Date(b.bookedFrom).getTime();
  const to = new Date(b.bookedTo).getTime();
  return isNaN(from) || isNaN(to) ? 0 : Math.max(1, Math.ceil((to - from) / 86400000));
}

/** One flat row per booking (what Power BI and the other exports read). */
function bookingRow(id, b, offer) {
  const nights = nightsOf(b);
  const price = Number(offer && offer.price) || 0;
  const gross = Math.round(price * nights * 100) / 100;
  const discount = Number(b.discountPercent) || 0;
  return {
    id,
    placeId: b.placeId || '',
    place: b.placeTitle || (offer && offer.title) || '',
    guestName: [b.firstName, b.lastName].filter(Boolean).join(' '),
    guests: Number(b.guestNumber) || 0,
    checkIn: isoDay(b.bookedFrom),
    checkOut: isoDay(b.bookedTo),
    nights,
    pricePerNight: price,
    amount: Math.round(gross * (100 - discount)) / 100,
    discountPercent: discount,
    currency: b.currency || (offer && offer.currency) || 'MZN',
    paymentStatus: b.paymentStatus || 'unpaid',
    paymentReference: b.paymentReference || '',
    blocked: b.blocked || '',
    createdAt: isoDay(b.createdAt)
  };
}

/** Rows whose check-in is inside [from, to] (empty = no limit). */
function inPeriod(rows, from, to) {
  return rows.filter(r => (!from || r.checkIn >= from) && (!to || r.checkIn <= to));
}

/** Totals of a list of rows. */
function summarize(rows) {
  const valid = rows.filter(r => !r.blocked);
  const paid = valid.filter(r => r.paymentStatus === 'paid');
  const sum = (list, f) => Math.round(list.reduce((t, r) => t + f(r), 0) * 100) / 100;
  return {
    bookings: valid.length,
    guests: sum(valid, r => r.guests),
    nights: sum(valid, r => r.nights),
    guestNights: sum(valid, r => r.nights * r.guests),
    revenuePaid: sum(paid, r => r.amount),
    revenueExpected: sum(valid, r => r.amount),
    paidBookings: paid.length
  };
}

/** CSV text. sep ',' for Power BI, ';' for Primavera; decimal ',' with ';'. */
function toCsv(rows, columns, sep) {
  const s = sep || ',';
  const cell = v => {
    let t = typeof v === 'number' && s === ';' ? String(v).replace('.', ',') : String(v ?? '');
    if (/^[=+\-@]/.test(t) && typeof v !== 'number') {
      t = "'" + t; // never let a spreadsheet run a formula from the data
    }
    return t.includes(s) || /["\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return [columns.join(s), ...rows.map(r => columns.map(c => cell(r[c])).join(s))].join('\r\n') + '\r\n';
}

/** "YYYYMM" -> ["YYYY-MM-01", "YYYY-MM-last"], or null. */
function monthRange(period) {
  const m = /^(\d{4})(\d{2})$/.exec(String(period || ''));
  if (!m || +m[2] < 1 || +m[2] > 12) {
    return null;
  }
  const last = new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate();
  return [`${m[1]}-${m[2]}-01`, `${m[1]}-${m[2]}-${String(last).padStart(2, '0')}`];
}

/** DHIS2 metrics the entity can map to its data elements. */
const DHIS2_METRICS = ['bookings', 'guests', 'nights', 'guestNights', 'revenuePaid'];

/** DHIS2 dataValueSet for one month (only the metrics with a data element set). */
function buildDataValueSet(config, period, totals) {
  const c = config || {};
  const map = c.dataElements || {};
  const dataValues = DHIS2_METRICS
    .filter(k => /^[A-Za-z][A-Za-z0-9]{10}$/.test(map[k] || ''))
    .map(k => Object.assign(
      { dataElement: map[k], value: String(totals[k] || 0) },
      /^[A-Za-z][A-Za-z0-9]{10}$/.test(c.categoryOptionCombo || '') ? { categoryOptionCombo: c.categoryOptionCombo } : {}
    ));
  return { dataSet: c.dataSet || undefined, period, orgUnit: c.orgUnit || '', completeDate: new Date().toISOString().slice(0, 10), dataValues };
}

/** Primavera sales lines: one per paid booking. Prices include VAT (vatRate %, Mozambique 16). */
function primaveraLines(rows, config) {
  const c = config || {};
  const vat = Number.isFinite(Number(c.vatRate)) ? Number(c.vatRate) : 16;
  return rows
    .filter(r => r.paymentStatus === 'paid' && !r.blocked)
    .map((r, i) => {
      const total = r.amount;
      const net = Math.round((total / (1 + vat / 100)) * 100) / 100;
      return {
        TipoDoc: c.docType || 'FR',
        Serie: c.series || String(new Date().getUTCFullYear()),
        NumLinha: i + 1,
        Data: r.checkIn,
        Cliente: c.customerCode || 'VD',
        Nome: r.guestName,
        Artigo: c.itemCode || 'ALOJ',
        Descricao: `${r.place} (${r.checkIn} a ${r.checkOut})`,
        Quantidade: r.nights,
        PrecoUnitario: r.nights ? Math.round((net / r.nights) * 100) / 100 : net,
        TaxaIVA: vat,
        ValorIVA: Math.round((total - net) * 100) / 100,
        Total: total,
        Moeda: r.currency,
        Referencia: r.paymentReference || r.id
      };
    });
}

const PRIMAVERA_COLUMNS = ['TipoDoc', 'Serie', 'NumLinha', 'Data', 'Cliente', 'Nome', 'Artigo', 'Descricao', 'Quantidade', 'PrecoUnitario', 'TaxaIVA', 'ValorIVA', 'Total', 'Moeda', 'Referencia'];
const BOOKING_COLUMNS = ['id', 'placeId', 'place', 'guestName', 'guests', 'checkIn', 'checkOut', 'nights', 'pricePerNight', 'amount', 'discountPercent', 'currency', 'paymentStatus', 'paymentReference', 'blocked', 'createdAt'];
const OFFER_COLUMNS = ['id', 'title', 'price', 'currency', 'rentalType', 'availableFrom', 'availableTo', 'address'];

/** False for local / private addresses (the server must only call public DHIS2 servers). */
function publicHost(host) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h.includes('.') || h === 'localhost' || /\.(local|internal|localhost)$/.test(h) || h.includes(':')) {
    return false;
  }
  const ip = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (!ip) {
    return true;
  }
  const [a, b] = [+ip[1], +ip[2]];
  return !(a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127));
}

/** sha256 hex of an API key (only the hash is stored). */
function hashKey(key) {
  return crypto.createHash('sha256').update(String(key)).digest('hex');
}

/* ---------------------------- the Cloud Functions ---------------------------- */

/**
 * Builds the functions. h = helpers from index.js:
 * { functions, REGION, db, HttpError, callerUid, fail, sendError, isPremium, ownedEntityId }
 */
function createIntegrationFunctions(h) {
  const { functions, REGION, db, HttpError, callerUid, fail, sendError, isPremium, ownedEntityId } = h;

  /** CORS for GET/POST with the API key header. */
  function cors(req, res) {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Api-Key');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return true;
    }
    return false;
  }

  /** The entity of this request (API key or the owner's login), checked to be Premium. */
  async function entityOf(req) {
    const key = req.get('X-Api-Key') || (req.query && req.query.key) || '';
    let entityId = null;
    if (key) {
      const rec = (await db().ref(`apiKeys/${hashKey(key)}`).get()).val();
      entityId = rec && rec.entityId;
      if (!entityId) {
        throw new HttpError(401, 'Chave de API inválida.');
      }
    } else {
      entityId = await ownedEntityId(await callerUid(req));
      if (!entityId) {
        throw new HttpError(404, 'Crie primeiro a sua entidade.');
      }
    }
    if (!(await isPremium(entityId))) {
      throw new HttpError(402, 'A API de integração é do plano Premium.');
    }
    return entityId;
  }

  /** All booking rows of the entity. */
  async function bookingRows(entityId) {
    const [bookings, offers] = await Promise.all([
      db().ref('bookings').orderByChild('entityId').equalTo(entityId).get(),
      db().ref('offered-places').orderByChild('entityId').equalTo(entityId).get()
    ]);
    const o = offers.val() || {};
    return Object.entries(bookings.val() || {})
      .map(([id, b]) => bookingRow(id, b, o[b.placeId]))
      .sort((a, b) => (a.checkIn < b.checkIn ? -1 : 1));
  }

  /** JSON or CSV answer. */
  function send(res, rows, columns, format, name) {
    if (format === 'csv') {
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="${name}.csv"`);
      return res.status(200).send('\ufeff' + toCsv(rows, columns, ','));
    }
    return res.json(rows);
  }

  /** Creates (or replaces) the entity's API key. The key is shown once; only its hash is kept. */
  const createApiKey = functions.region(REGION).https.onRequest(async (req, res) => {
    if (cors(req, res)) {
      return;
    }
    if (req.method !== 'POST') {
      return fail(res, 405, 'Use POST.');
    }
    try {
      const entityId = await ownedEntityId(await callerUid(req));
      if (!entityId) {
        return fail(res, 404, 'Crie primeiro a sua entidade.');
      }
      if (!(await isPremium(entityId))) {
        return fail(res, 402, 'A API de integração é do plano Premium.');
      }
      const key = 'sp_' + crypto.randomBytes(24).toString('hex');
      const old = (await db().ref(`apiKeyIndex/${entityId}`).get()).val();
      const updates = {};
      if (old) {
        updates[`apiKeys/${old}`] = null; // the old key stops working at once
      }
      updates[`apiKeys/${hashKey(key)}`] = { entityId, createdAt: new Date().toISOString() };
      updates[`apiKeyIndex/${entityId}`] = hashKey(key);
      updates[`entityIntegrations/${entityId}/apiKeyLast4`] = key.slice(-4);
      updates[`entityIntegrations/${entityId}/apiKeyCreatedAt`] = new Date().toISOString();
      await db().ref().update(updates);
      return res.json({ status: 'success', key });
    } catch (err) {
      return sendError(res, err, 'createApiKey');
    }
  });

  /** The integration API (see the top of this file). */
  const api = functions.region(REGION).runWith({ timeoutSeconds: 60 }).https.onRequest(async (req, res) => {
    if (cors(req, res)) {
      return;
    }
    try {
      const path = String(req.path || '/').replace(/\/+$/, '').replace(/^\/api/, '');
      const q = req.query || {};
      const entityId = await entityOf(req);
      const from = isoDay(q.from);
      const to = isoDay(q.to);

      if (req.method === 'GET' && path === '/v1/summary') {
        return res.json(Object.assign({ entityId, from: from || null, to: to || null }, summarize(inPeriod(await bookingRows(entityId), from, to))));
      }
      if (req.method === 'GET' && path === '/v1/bookings') {
        return send(res, inPeriod(await bookingRows(entityId), from, to), BOOKING_COLUMNS, q.format, 'bookings');
      }
      if (req.method === 'GET' && path === '/v1/payments') {
        const rows = inPeriod(await bookingRows(entityId), from, to).filter(r => r.paymentStatus === 'paid');
        return send(res, rows, BOOKING_COLUMNS, q.format, 'payments');
      }
      if (req.method === 'GET' && path === '/v1/offers') {
        const offers = (await db().ref('offered-places').orderByChild('entityId').equalTo(entityId).get()).val() || {};
        const rows = Object.entries(offers).map(([id, o]) => ({
          id, title: o.title || '', price: Number(o.price) || 0, currency: o.currency || 'MZN', rentalType: o.rentalType || '',
          availableFrom: isoDay(o.availableFrom), availableTo: isoDay(o.availableTo), address: (o.location && o.location.address) || ''
        }));
        return send(res, rows, OFFER_COLUMNS, q.format, 'offers');
      }
      if (req.method === 'GET' && path === '/v1/primavera/sales') {
        const config = (await db().ref(`entityIntegrations/${entityId}/primavera`).get()).val();
        const lines = primaveraLines(inPeriod(await bookingRows(entityId), from, to), config);
        res.set('Content-Type', 'text/csv; charset=utf-8');
        res.set('Content-Disposition', 'attachment; filename="primavera-vendas.csv"');
        return res.status(200).send('\ufeff' + toCsv(lines, PRIMAVERA_COLUMNS, ';'));
      }
      if (path === '/v1/dhis2/dataValueSets' || path === '/v1/dhis2/push') {
        const range = monthRange(q.period);
        if (!range) {
          return fail(res, 400, 'Indique o mês: period=AAAAMM (ex.: 202612).');
        }
        const config = (await db().ref(`entityIntegrations/${entityId}/dhis2`).get()).val() || {};
        const totals = summarize(inPeriod(await bookingRows(entityId), range[0], range[1]));
        const set = buildDataValueSet(config, String(q.period), totals);
        if (path === '/v1/dhis2/dataValueSets' && req.method === 'GET') {
          return res.json(set);
        }
        if (req.method !== 'POST') {
          return fail(res, 405, 'Use POST para enviar ao DHIS2.');
        }
        return res.json(await pushToDhis2(entityId, config, set));
      }
      return fail(res, 404, 'Endereço da API desconhecido. Veja /v1/summary, /v1/bookings, /v1/offers, /v1/payments, /v1/primavera/sales, /v1/dhis2/dataValueSets.');
    } catch (err) {
      return sendError(res, err, 'api');
    }
  });

  /** Sends a dataValueSet to the entity's DHIS2 server (POST /api/dataValueSets). */
  async function pushToDhis2(entityId, config, set) {
    let base;
    try {
      base = new URL(String(config.url || ''));
    } catch (e) {
      throw new HttpError(400, 'Configure primeiro o endereço do DHIS2 (https://...).');
    }
    if (base.protocol !== 'https:') {
      throw new HttpError(400, 'O endereço do DHIS2 tem de começar por https://');
    }
    if (!publicHost(base.hostname)) {
      throw new HttpError(400, 'O endereço do DHIS2 tem de ser um servidor público.');
    }
    if (!set.orgUnit || !set.dataValues.length) {
      throw new HttpError(400, 'Configure a unidade organizacional e pelo menos um elemento de dados.');
    }
    const secret = (await db().ref(`entitySecrets/${entityId}/dhis2`).get()).val() || {};
    if (!secret.username || !secret.password) {
      throw new HttpError(400, 'Guarde primeiro o utilizador e a palavra-passe do DHIS2.');
    }
    const url = base.toString().replace(/\/+$/, '') + '/api/dataValueSets';
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + Buffer.from(`${secret.username}:${secret.password}`).toString('base64'),
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(set),
        signal: AbortSignal.timeout(30000)
      });
    } catch (e) {
      throw new HttpError(504, 'O servidor DHIS2 não respondeu.');
    }
    const json = await response.json().catch(() => null);
    const summary = (json && (json.response || json)) || {};
    const counts = summary.importCount || {};
    const log = { at: new Date().toISOString(), period: set.period, http: response.status, status: summary.status || '', imported: counts.imported || 0, updated: counts.updated || 0, ignored: counts.ignored || 0 };
    await db().ref(`entityIntegrations/${entityId}/dhis2Log`).set(log);
    if (response.status === 401 || response.status === 403) {
      throw new HttpError(502, 'O DHIS2 recusou o utilizador ou a palavra-passe.');
    }
    if (!response.ok) {
      throw new HttpError(502, `O DHIS2 não aceitou os dados (HTTP ${response.status}).`);
    }
    return Object.assign({ status: 'success', sent: set.dataValues.length }, log);
  }

  return { createApiKey, api };
}

module.exports = {
  createIntegrationFunctions,
  // pure helpers, exported for the unit tests
  bookingRow, summarize, inPeriod, toCsv, publicHost, monthRange, buildDataValueSet, primaveraLines, hashKey, nightsOf,
  DHIS2_METRICS, PRIMAVERA_COLUMNS, BOOKING_COLUMNS
};
