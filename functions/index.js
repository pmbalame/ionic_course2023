'use strict';

/**
 * Payments for Stay+:
 *  - e2Payments: M-Pesa / e-Mola. The customer gets a prompt on the phone and types the PIN
 *    (payMobile). Simple sign-up for small businesses.
 *  - PaySuite (optional): its own payment page, also for cards (createPayment + webhook).
 * Each one is switched on simply by setting its secrets; "none" keeps it off.
 *
 * PaySuite details:
 *
 * Why this runs on a server: the PaySuite API token is secret. If it were in the
 * Ionic app, anyone could read it in the browser and create or refund payments.
 *
 *  createPayment    app -> here -> PaySuite. Returns the secure checkout page URL.
 *  paysuiteWebhook  PaySuite -> here. Tells us if the payment succeeded or failed.
 *
 * The customer pays on PaySuite's own page (M-Pesa, e-Mola, mKesh, card), so the
 * app never sees wallet numbers or card numbers.
 */

const crypto = require('crypto');
const { initializeApp } = require('firebase-admin/app');
const { getDatabase, ServerValue } = require('firebase-admin/database');
const { getAuth } = require('firebase-admin/auth');
const { getStorage } = require('firebase-admin/storage');
const Busboy = require('busboy');
const pricing = require('./pricing');
const functions = require('firebase-functions/v1');
const { defineSecret } = require('firebase-functions/params');

initializeApp();

const REGION = 'us-central1';
const PAYSUITE_API = 'https://paysuite.tech/api/v1';

// Set with:  firebase functions:secrets:set PAYSUITE_TOKEN   (never write them in code)
const PAYSUITE_TOKEN = defineSecret('PAYSUITE_TOKEN');
const PAYSUITE_WEBHOOK_SECRET = defineSecret('PAYSUITE_WEBHOOK_SECRET');
// e2Payments (M-Pesa / e-Mola push to the phone). Answer "none" for any you do not have yet.
const E2PAYMENTS_CLIENT_ID = defineSecret('E2PAYMENTS_CLIENT_ID');
const E2PAYMENTS_CLIENT_SECRET = defineSecret('E2PAYMENTS_CLIENT_SECRET');
const E2PAYMENTS_MPESA_WALLET = defineSecret('E2PAYMENTS_MPESA_WALLET');
const E2PAYMENTS_EMOLA_WALLET = defineSecret('E2PAYMENTS_EMOLA_WALLET');

// Where PaySuite may send the customer back after paying: local tests, this project's
// Firebase Hosting site, and the entities' own domains (checked in safeReturnUrl).
const PROJECT_ID = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || '';
const ALLOWED_RETURN_ORIGINS = [
  'http://localhost:8100',
  'http://localhost:8101',
  `https://${PROJECT_ID}.web.app`,
  `https://${PROJECT_ID}.firebaseapp.com`
];

// Methods PaySuite accepts in the "method" field. Leave it out to let the customer choose.
const ALLOWED_METHODS = ['mpesa', 'emola', 'credit_card'];

// If a payment for the same booking is still waiting and is recent, reuse its link.
// This also stops someone from flooding PaySuite (limit: 100 requests per minute).
const REUSE_PENDING_MS = 30 * 60 * 1000;

const db = () => getDatabase();

/** CORS headers; answers the browser's OPTIONS check. */
function cors(req, res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return true;
  }
  return false;
}

/** JSON error answer. */
function fail(res, code, message) {
  return res.status(code).json({ status: 'error', message });
}

/**
 * The amount is ALWAYS calculated here from the saved data. The app never sends a
 * price, so nobody can pay less by editing the request.
 * Assumption: price per night (offered-places/{id}/price) x number of nights.
 * Change this one function if your pricing works differently (guests, fees...).
 */
function computeAmount(booking, offer) {
  const pricePerNight = Number(offer && offer.price);
  const from = new Date(booking.bookedFrom);
  const to = new Date(booking.bookedTo);
  if (!pricePerNight || isNaN(from.getTime()) || isNaN(to.getTime())) {
    return 0;
  }
  const nights = Math.max(1, Math.ceil((to.getTime() - from.getTime()) / 86400000));
  return Math.round(pricePerNight * nights * 100) / 100;
}

/*
 * Discounts are NOT taken from the booking (the app could send anything): they are worked
 * out again here, from the client's plan and from a raffle promotion he really won.
 * Keep PREMIUM_CLIENT_DISCOUNT in step with CLIENT_PLANS.premium in src/app/shared/saas/plans.ts.
 */
const PREMIUM_CLIENT_DISCOUNT = 5;
const MAX_DISCOUNT = 90;

/** Discount worked out on the server (Premium + valid prize). */
async function serverDiscount(booking, offer, uid, bookingId) {
  let percent = 0;
  const sub = (await db().ref(`subscriptions/${uid}`).get()).val();
  const premium = sub && sub.plan === 'premium' && (!sub.until || new Date(sub.until).getTime() >= Date.now());
  if (premium) {
    percent += PREMIUM_CLIENT_DISCOUNT;
  }
  if (booking.promoId) {
    const promo = (await db().ref(`promotions/${booking.promoId}`).get()).val();
    const valid =
      promo &&
      promo.uid === uid &&
      promo.entityId &&
      offer && promo.entityId === offer.entityId &&
      new Date(promo.validUntil).getTime() >= new Date(booking.createdAt || Date.now()).getTime() &&
      (!promo.used || promo.usedOnBooking === bookingId);
    if (valid) {
      percent += Number(promo.discountPercent) || 0;
    }
  }
  return Math.min(MAX_DISCOUNT, Math.max(0, percent));
}

/** Return address after paying: only Stay+ itself or an entity's own domain. */
async function safeReturnUrl(value) {
  let url;
  try {
    url = new URL(String(value));
  } catch (e) {
    return undefined;
  }
  if (ALLOWED_RETURN_ORIGINS.includes(url.origin)) {
    return url.toString();
  }
  if (url.protocol !== 'https:') {
    return undefined;
  }
  const owner = (await db().ref(`entityDomains/${url.hostname.replace(/\./g, ',')}`).get()).val();
  return owner ? url.toString() : undefined;
}

/* ------------------------------------------------------------------ */
/* 1) App asks for a payment link                                       */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* Which payment services are set up                                    */
/* ------------------------------------------------------------------ */
/*
 * A secret left as "none" (or anything too short) means "not contracted yet".
 * The app asks paymentMethods first and only offers what really works.
 */
function secretSet(secret, minLength) {
  let value = '';
  try {
    value = (secret.value() || '').trim();
  } catch (e) {
    return false;
  }
  return value.length >= (minLength || 3) && !/^(none|nenhum|placeholder|x+|-)$/i.test(value);
}

/** True when PaySuite has a real token. */
function paysuiteConfigured() {
  return secretSet(PAYSUITE_TOKEN, 20);
}

/** True when e2Payments is set up for this method. */
function e2Configured(method) {
  const wallet = method === 'emola' ? E2PAYMENTS_EMOLA_WALLET : E2PAYMENTS_MPESA_WALLET;
  return secretSet(E2PAYMENTS_CLIENT_ID, 6) && secretSet(E2PAYMENTS_CLIENT_SECRET, 10) && secretSet(wallet, 3);
}

class HttpError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Who is asking? Verify the Firebase login token. */
async function callerUid(req) {
  const idToken = (req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  try {
    return (await getAuth().verifyIdToken(idToken)).uid;
  } catch (e) {
    throw new HttpError(401, 'Sessão inválida. Inicie sessão novamente.');
  }
}

/**
 * Everything both payment services check first: the booking exists, is the caller's,
 * is not paid or blocked, and the amount (worked out HERE, never sent by the app).
 */
async function loadPayableBooking(uid, bookingId) {
  if (typeof bookingId !== 'string' || !/^[-\w]{10,40}$/.test(bookingId)) {
    throw new HttpError(400, 'Reserva inválida.');
  }
  const bookingSnap = await db().ref(`bookings/${bookingId}`).get();
  if (!bookingSnap.exists()) {
    throw new HttpError(404, 'Reserva não encontrada.');
  }
  const booking = bookingSnap.val();
  if (booking.userId !== uid) {
    throw new HttpError(403, 'Esta reserva não é sua.');
  }
  if (booking.paymentStatus === 'paid') {
    throw new HttpError(409, 'Esta reserva já foi paga.');
  }
  if (booking.blocked) {
    throw new HttpError(409, 'Esta reserva excede o limite anual do plano grátis e não pode ser paga.');
  }

  const offer = (await db().ref(`offered-places/${booking.placeId}`).get()).val();
  // M-Pesa, e-Mola and PaySuite only take meticais.
  if (offer && offer.currency && offer.currency !== 'MZN') {
    throw new HttpError(422, `Este alojamento cobra em ${offer.currency}: o pagamento é feito no local.`);
  }
  const fullAmount = computeAmount(booking, offer);
  const discount = await serverDiscount(booking, offer, uid, bookingId);
  const amount = Math.round(fullAmount * (100 - discount)) / 100;
  if (!(amount >= 1)) {
    throw new HttpError(422, 'Não foi possível calcular o valor desta reserva.');
  }
  // More guests than the place allows? (50 when the place sets no limit)
  const maxGuests = Number(offer && offer.maxGuests) >= 1 ? Number(offer.maxGuests) : 50;
  const guests = Number(booking.guestNumber);
  if (!(guests >= 1 && guests <= maxGuests)) {
    throw new HttpError(422, 'Número de hóspedes inválido para este alojamento.');
  }
  return { booking, offer, fullAmount, discount, amount };
}

/** Unique reference (letters and numbers only, max 50 characters). */
function newReference(bookingId) {
  return ('BK' + bookingId.replace(/[^A-Za-z0-9]/g, '') + Date.now().toString(36)).slice(0, 50);
}

/**
 * The money arrived: confirm the booking, once. Used by the PaySuite webhook and by the
 * M-Pesa / e-Mola push. Returns 'paid', 'already' or the reason it was not confirmed.
 */
async function confirmPaid(reference, record, collectedAmount, extra) {
  const paymentRef = db().ref(`payments/${reference}`);
  if (Math.abs(Number(collectedAmount) - Number(record.amount)) > 0.009) {
    console.error('[confirmPaid] amount mismatch', reference, collectedAmount, record.amount);
    await paymentRef.update({ flag: 'amount_mismatch', reportedAmount: Number(collectedAmount) });
    return 'amount_mismatch';
  }
  // The booking must still be what was paid for (same place and dates). If it changed,
  // the money arrived but the booking is NOT confirmed: an admin reviews the "flag".
  const current = (await db().ref(`bookings/${record.bookingId}`).get()).val();
  const snap = record.snapshot || {};
  if (
    !current ||
    current.placeId !== snap.placeId ||
    current.bookedFrom !== snap.bookedFrom ||
    current.bookedTo !== snap.bookedTo
  ) {
    console.error('[confirmPaid] booking changed after the payment started', reference);
    await paymentRef.update({ flag: 'booking_changed' });
    return 'booking_changed';
  }
  // Only the first success counts (a service may report the same payment twice).
  const tx = await paymentRef.child('status').transaction(cur => (cur === 'paid' ? undefined : 'paid'));
  if (!tx.committed) {
    return 'already';
  }
  await paymentRef.update(Object.assign({ paidAt: ServerValue.TIMESTAMP }, extra || {}));
  await db().ref(`bookings/${record.bookingId}`).update({
    paymentStatus: 'paid',
    paidAt: ServerValue.TIMESTAMP,
    paymentReference: reference
  });
  return 'paid';
}

/** Marks a pending payment (and its booking) as failed. */
async function markFailed(reference, record, extra) {
  const paymentRef = db().ref(`payments/${reference}`);
  // The first try may see null (no local copy yet): the database then retries with the real value.
  const tx = await paymentRef.child('status').transaction(cur => (cur === null || cur === 'pending' ? 'failed' : undefined));
  if (tx.committed) {
    if (extra) {
      await paymentRef.update(extra);
    }
    // Do not overwrite a newer attempt that already replaced this one.
    const booking = (await db().ref(`bookings/${record.bookingId}`).get()).val();
    if (booking && booking.paymentReference === reference) {
      await db().ref(`bookings/${record.bookingId}`).update({ paymentStatus: 'failed' });
    }
  }
}

/** Sends an HttpError, or 500 for anything else. */
function sendError(res, err, where) {
  if (err instanceof HttpError) {
    return fail(res, err.code, err.message);
  }
  console.error(`[${where}] unexpected error`, err);
  return fail(res, 500, 'Erro inesperado. Tente novamente.');
}

/* ------------------------------------------------------------------ */
/* 0) What can the customer pay with?                                   */
/* ------------------------------------------------------------------ */
exports.paymentMethods = functions
  .region(REGION)
  .runWith({ secrets: [PAYSUITE_TOKEN, E2PAYMENTS_CLIENT_ID, E2PAYMENTS_CLIENT_SECRET, E2PAYMENTS_MPESA_WALLET, E2PAYMENTS_EMOLA_WALLET] })
  .https.onRequest(async (req, res) => {
    if (cors(req, res)) {
      return;
    }
    const paysuite = paysuiteConfigured();
    return res.json({
      status: 'success',
      // direct push to the phone (e2Payments) when set up, else through the PaySuite page
      mpesa: e2Configured('mpesa') ? 'push' : paysuite ? 'checkout' : false,
      emola: e2Configured('emola') ? 'push' : paysuite ? 'checkout' : false,
      card: paysuite ? 'checkout' : false,
      other: paysuite ? 'checkout' : false
    });
  });

/* ------------------------------------------------------------------ */
/* 1) PaySuite: app asks for a payment page link                        */
/* ------------------------------------------------------------------ */
exports.createPayment = functions
  .region(REGION)
  .runWith({ secrets: [PAYSUITE_TOKEN] })
  .https.onRequest(async (req, res) => {
    if (cors(req, res)) {
      return;
    }
    if (req.method !== 'POST') {
      return fail(res, 405, 'Use POST.');
    }
    // No PaySuite contract yet (token left as a placeholder such as "none").
    if (!paysuiteConfigured()) {
      return fail(res, 503, 'Pagamentos online ainda não disponíveis. Escolha pagar depois / no local.');
    }

    try {
      const uid = await callerUid(req);
      const { bookingId, method, returnUrl } = req.body || {};
      if (method !== undefined && method !== null && !ALLOWED_METHODS.includes(method)) {
        return fail(res, 400, 'Método de pagamento inválido.');
      }
      const { booking, fullAmount, discount, amount } = await loadPayableBooking(uid, bookingId);

      // Still-valid link for the same booking? Hand it back instead of creating another.
      if (booking.paymentReference) {
        const prev = (await db().ref(`payments/${booking.paymentReference}`).get()).val();
        if (
          prev &&
          prev.provider !== 'e2payments' &&
          prev.status === 'pending' &&
          prev.uid === uid &&
          prev.checkoutUrl &&
          (!method || prev.method === method) &&
          Date.now() - Number(prev.createdAt) < REUSE_PENDING_MS
        ) {
          return res.json({
            status: 'success',
            checkoutUrl: prev.checkoutUrl,
            reference: booking.paymentReference,
            amount: prev.amount,
            reused: true
          });
        }
      }

      const reference = newReference(bookingId);
      const payload = {
        amount: amount.toFixed(2),
        reference,
        description: ('Reserva: ' + (booking.placeTitle || bookingId)).slice(0, 125)
      };
      if (method) {
        payload.method = method;
      }
      const back = await safeReturnUrl(returnUrl);
      if (back) {
        payload.return_url = back;
      }

      const response = await fetch(`${PAYSUITE_API}/payments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${PAYSUITE_TOKEN.value()}`,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const json = await response.json().catch(() => null);

      if (!response.ok || !json || json.status !== 'success' || !json.data || !json.data.checkout_url) {
        console.error('[createPayment] PaySuite refused the request', response.status, json);
        return fail(res, 502, 'O serviço de pagamentos não respondeu. Tente novamente.');
      }

      await db().ref(`payments/${reference}`).set({
        uid,
        bookingId,
        provider: 'paysuite',
        amount,
        fullAmount,
        discountPercent: discount,
        method: method || null,
        status: 'pending',
        paysuiteId: json.data.id,
        checkoutUrl: json.data.checkout_url,
        // What the price was calculated from. The webhook checks the booking still matches.
        snapshot: { placeId: booking.placeId, bookedFrom: booking.bookedFrom, bookedTo: booking.bookedTo },
        createdAt: ServerValue.TIMESTAMP
      });
      await db().ref(`bookings/${bookingId}`).update({ paymentStatus: 'pending', paymentReference: reference });

      return res.json({ status: 'success', checkoutUrl: json.data.checkout_url, reference, amount });
    } catch (err) {
      return sendError(res, err, 'createPayment');
    }
  });

/* ------------------------------------------------------------------ */
/* 2) PaySuite tells us the result                                      */
/* ------------------------------------------------------------------ */
function signatureMatches(rawBody, received, secret) {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(String(received || ''));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** PaySuite calls this with the payment result. */
exports.paysuiteWebhook = functions
  .region(REGION)
  .runWith({ secrets: [PAYSUITE_WEBHOOK_SECRET] })
  .https.onRequest(async (req, res) => {
    if (req.method !== 'POST') {
      return res.status(405).send('Use POST.');
    }
    if (!secretSet(PAYSUITE_WEBHOOK_SECRET, 8)) {
      return res.status(503).send('Not configured.');
    }
    // Only believe messages that PaySuite signed with our secret.
    if (!req.rawBody || !signatureMatches(req.rawBody, req.get('X-Signature'), PAYSUITE_WEBHOOK_SECRET.value())) {
      console.warn('[paysuiteWebhook] bad signature');
      return res.status(401).send('Invalid signature.');
    }

    try {
      const { event, data } = req.body || {};
      if (!data || typeof data.reference !== 'string') {
        return res.status(200).json({ ignored: 'no reference' });
      }
      const record = (await db().ref(`payments/${data.reference}`).get()).val();
      if (!record) {
        // Not ours (or already cleaned up). Answer 200 so PaySuite stops retrying.
        return res.status(200).json({ ignored: 'unknown reference' });
      }
      if (event === 'payment.success') {
        const result = await confirmPaid(data.reference, record, data.amount, { paysuiteId: data.id || record.paysuiteId || null });
        return res.status(200).json({ received: true, result });
      }
      if (event === 'payment.failed') {
        await markFailed(data.reference, record);
      }
      return res.status(200).json({ received: true });
    } catch (err) {
      console.error('[paysuiteWebhook] unexpected error', err);
      // 500 makes PaySuite retry later (it retries up to 5 times).
      return res.status(500).send('Error');
    }
  });

/* ------------------------------------------------------------------ */
/* 3) e2Payments: M-Pesa / e-Mola push straight to the customer's phone */
/* ------------------------------------------------------------------ */
/*
 * How it works (from e2Payments' official SDK, github.com/Explicador/e2Payments-php-sdk):
 *   POST {E2_API}/oauth/token  {grant_type:'client_credentials', client_id, client_secret}
 *        -> {token_type, access_token, expires_in}
 *   POST {E2_API}/v1/c2b/mpesa-payment/{walletId}  {client_id, amount, phone, reference}
 * The customer gets a prompt on the phone and types the PIN. The call only answers when the
 * payment is done or refused (up to ~3 minutes): 200/201 = paid, 400 = refused (no balance,
 * wrong PIN, time out), 401/403 = our credentials or wallet are wrong.
 * e-Mola uses the same call on /v1/c2b/emola-payment/{walletId} with an e-Mola wallet.
 */
const E2_API = 'https://e2payments.explicador.co.mz';
const E2_PATHS = { mpesa: 'mpesa-payment', emola: 'emola-payment' };
// Mozambique: M-Pesa (Vodacom) 84/85, e-Mola (Movitel) 86/87.
const E2_PREFIXES = { mpesa: ['84', '85'], emola: ['86', '87'] };
const E2_WAIT_MS = 170 * 1000;
// One push at a time per booking (a second tap must not charge twice).
const E2_LOCK_MS = 4 * 60 * 1000;

let e2Token = null; // { value, expiresAt } cached while the function instance is warm

/** e2Payments access token (cached while valid). */
async function e2AccessToken() {
  if (e2Token && e2Token.expiresAt > Date.now() + 60000) {
    return e2Token.value;
  }
  const response = await fetch(`${E2_API}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: E2PAYMENTS_CLIENT_ID.value().trim(),
      client_secret: E2PAYMENTS_CLIENT_SECRET.value().trim()
    })
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json || !json.access_token) {
    console.error('[e2Payments] token refused', response.status, json && (json.message || json.error));
    throw new HttpError(502, 'O serviço de pagamentos não aceitou as credenciais. Contacte o suporte.');
  }
  const seconds = Number(json.expires_in) > 0 ? Number(json.expires_in) : 3600;
  e2Token = { value: `${json.token_type || 'Bearer'} ${json.access_token}`, expiresAt: Date.now() + seconds * 1000 };
  return e2Token.value;
}

/** "+258 84 123 4567" -> "841234567". Empty string when it is not a number of that wallet. */
function normalizePhone(value, method) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('258')) {
    digits = digits.slice(3);
  }
  return digits.length === 9 && E2_PREFIXES[method].includes(digits.slice(0, 2)) ? digits : '';
}

/** Readable reason from e2Payments' answer (it varies), without leaking internals. */
function e2Reason(json) {
  const text = json && (json.message || json.error || (json.response && json.response.message));
  return typeof text === 'string' ? text.slice(0, 160) : '';
}

/** M-Pesa / e-Mola: prompt on the customer's phone, waits for the PIN. */
exports.payMobile = functions
  .region(REGION)
  .runWith({
    secrets: [E2PAYMENTS_CLIENT_ID, E2PAYMENTS_CLIENT_SECRET, E2PAYMENTS_MPESA_WALLET, E2PAYMENTS_EMOLA_WALLET],
    timeoutSeconds: 240
  })
  .https.onRequest(async (req, res) => {
    if (cors(req, res)) {
      return;
    }
    if (req.method !== 'POST') {
      return fail(res, 405, 'Use POST.');
    }
    const { bookingId, method, phone } = req.body || {};
    if (!E2_PATHS[method]) {
      return fail(res, 400, 'Método de pagamento inválido.');
    }
    if (!e2Configured(method)) {
      return fail(res, 503, 'Este método de pagamento ainda não está disponível. Escolha pagar depois / no local.');
    }

    let lockRef = null;
    try {
      const uid = await callerUid(req);
      const msisdn = normalizePhone(phone, method);
      if (!msisdn) {
        return fail(res, 400, method === 'mpesa'
          ? 'Número M-Pesa inválido (deve começar por 84 ou 85, 9 dígitos).'
          : 'Número e-Mola inválido (deve começar por 86 ou 87, 9 dígitos).');
      }
      const { booking, fullAmount, discount, amount } = await loadPayableBooking(uid, bookingId);
      // Mobile wallets charge whole meticais.
      const charge = Math.round(amount);

      lockRef = db().ref(`paymentLocks/${bookingId}`);
      const lock = await lockRef.transaction(cur => (cur && Date.now() - Number(cur) < E2_LOCK_MS ? undefined : Date.now()));
      if (!lock.committed) {
        lockRef = null; // not ours: leave it
        return fail(res, 409, 'Já existe um pagamento em curso para esta reserva. Confirme no telemóvel ou aguarde alguns minutos.');
      }

      const reference = newReference(bookingId);
      const record = {
        uid,
        bookingId,
        provider: 'e2payments',
        method,
        // only the last 3 digits are kept, the full number is not needed afterwards
        phoneEnd: msisdn.slice(-3),
        amount: charge,
        fullAmount,
        discountPercent: discount,
        status: 'pending',
        snapshot: { placeId: booking.placeId, bookedFrom: booking.bookedFrom, bookedTo: booking.bookedTo },
        createdAt: ServerValue.TIMESTAMP
      };
      await db().ref(`payments/${reference}`).set(record);
      await db().ref(`bookings/${bookingId}`).update({ paymentStatus: 'pending', paymentReference: reference });

      const wallet = (method === 'emola' ? E2PAYMENTS_EMOLA_WALLET : E2PAYMENTS_MPESA_WALLET).value().trim().replace(/^#/, '');
      const token = await e2AccessToken();

      let response;
      let json = null;
      try {
        response = await fetch(`${E2_API}/v1/c2b/${E2_PATHS[method]}/${encodeURIComponent(wallet)}`, {
          method: 'POST',
          headers: { Authorization: token, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            client_id: E2PAYMENTS_CLIENT_ID.value().trim(),
            amount: String(charge),
            phone: msisdn,
            reference: reference.slice(0, 20)
          }),
          signal: AbortSignal.timeout(E2_WAIT_MS)
        });
        json = await response.json().catch(() => null);
      } catch (e) {
        // No answer in time: we do not know if the customer paid. Keep it pending and flagged,
        // an admin checks it in the e2Payments panel with the reference.
        console.error('[payMobile] no answer from e2Payments', reference, e && e.name);
        await db().ref(`payments/${reference}`).update({ flag: 'no_answer' });
        return fail(res, 504, `Não recebemos a confirmação a tempo. Se o valor foi descontado, contacte o suporte com a referência ${reference}.`);
      }

      if (response.status === 200 || response.status === 201) {
        const result = await confirmPaid(reference, record, charge, {
          e2Id: (json && (json.id || json.transaction_id || (json.response && json.response.transaction_id))) || null
        });
        if (result === 'paid' || result === 'already') {
          return res.json({ status: 'success', paid: true, reference, amount: charge });
        }
        return fail(res, 409, `Pagamento recebido, mas a reserva mudou entretanto. O suporte vai rever (referência ${reference}).`);
      }

      if (response.status === 401 || response.status === 403) {
        e2Token = null;
        console.error('[payMobile] e2Payments refused our credentials or wallet', response.status, e2Reason(json));
        await markFailed(reference, record, { failReason: 'config' });
        return fail(res, 502, 'O serviço de pagamentos não está bem configurado. Contacte o suporte.');
      }

      console.warn('[payMobile] payment refused', reference, response.status, e2Reason(json));
      await markFailed(reference, record, { failReason: e2Reason(json) || `http_${response.status}` });
      return fail(res, 402, 'O pagamento não foi concluído (saldo insuficiente, PIN errado, pedido recusado ou tempo esgotado). Tente novamente.');
    } catch (err) {
      return sendError(res, err, 'payMobile');
    } finally {
      if (lockRef) {
        await lockRef.remove().catch(() => undefined);
      }
    }
  });


/* ------------------------------------------------------------------ */
/* 3b) Offer photos                                                     */
/* ------------------------------------------------------------------ */
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Reads the one file of a multipart upload ("image"): { buffer, mimeType } or null. */
function readUpload(req) {
  return new Promise((resolve, reject) => {
    let file = null;
    let tooBig = false;
    const bb = Busboy({ headers: req.headers, limits: { files: 1, fileSize: MAX_IMAGE_BYTES } });
    bb.on('file', (name, stream, info) => {
      const chunks = [];
      stream.on('data', d => chunks.push(d));
      stream.on('limit', () => (tooBig = true));
      stream.on('end', () => (file = { buffer: Buffer.concat(chunks), mimeType: info.mimeType }));
    });
    bb.on('error', reject);
    bb.on('close', () => (tooBig ? reject(new HttpError(413, 'Imagem demasiado grande (máx. 8 MB).')) : resolve(file)));
    bb.end(req.rawBody);
  });
}

/** Saves an offer photo in Cloud Storage and returns its public link. */
exports.storeImage = functions
  .region(REGION)
  .runWith({ memory: '512MB' })
  .https.onRequest(async (req, res) => {
    if (cors(req, res)) {
      return;
    }
    if (req.method !== 'POST') {
      return fail(res, 405, 'Use POST.');
    }
    try {
      const uid = await callerUid(req);
      const file = await readUpload(req);
      const ext = file && IMAGE_TYPES[file.mimeType];
      if (!file || !ext || !file.buffer.length) {
        return fail(res, 400, 'Envie uma imagem JPG, PNG ou WebP.');
      }
      const imagePath = `offers/${uid}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const token = crypto.randomUUID();
      const bucket = getStorage().bucket();
      await bucket.file(imagePath).save(file.buffer, {
        contentType: file.mimeType,
        metadata: { cacheControl: 'public, max-age=31536000', metadata: { firebaseStorageDownloadTokens: token } }
      });
      const imageUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(imagePath)}?alt=media&token=${token}`;
      return res.status(201).json({ imageUrl, imagePath });
    } catch (err) {
      return sendError(res, err, 'storeImage');
    }
  });

/* ------------------------------------------------------------------ */
/* 3c) Buying Premium (weekly / monthly / yearly) or a top-up pack      */
/* ------------------------------------------------------------------ */
/*
 * The app sends only WHAT to buy (kind + item); the price comes from pricing.js.
 * Paid by M-Pesa / e-Mola push. On success:
 *   Premium -> subscriptions/{id}.until moves forward (weekly 7, monthly 30, yearly 365 days)
 *   pack    -> planExtras/{id}/{year}/{bookings|offers} grows
 * id = the client's uid, or the entity the caller owns.
 */

/** The entity owned by this user (id), or null. */
async function ownedEntityId(uid) {
  const snap = await db().ref('entities').orderByChild('ownerUid').equalTo(uid).limitToFirst(1).get();
  const all = snap.val();
  return all ? Object.keys(all)[0] : null;
}

/** M-Pesa / e-Mola push; waits for the PIN. Returns { status, json } (status 0 = no answer in time). */
async function e2Push(method, msisdn, charge, reference) {
  const wallet = (method === 'emola' ? E2PAYMENTS_EMOLA_WALLET : E2PAYMENTS_MPESA_WALLET).value().trim().replace(/^#/, '');
  const token = await e2AccessToken();
  try {
    const response = await fetch(`${E2_API}/v1/c2b/${E2_PATHS[method]}/${encodeURIComponent(wallet)}`, {
      method: 'POST',
      headers: { Authorization: token, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ client_id: E2PAYMENTS_CLIENT_ID.value().trim(), amount: String(charge), phone: msisdn, reference: reference.slice(0, 20) }),
      signal: AbortSignal.timeout(E2_WAIT_MS)
    });
    return { status: response.status, json: await response.json().catch(() => null) };
  } catch (e) {
    return { status: 0, json: null };
  }
}

/** Gives what was paid for (once). Returns what changed: { until } or { extra }. */
async function grantPurchase(record) {
  if (record.type === 'premium') {
    let until = '';
    await db().ref(`subscriptions/${record.subjectId}`).transaction(cur => {
      const running = cur && cur.plan === 'premium' && cur.until && new Date(cur.until).getTime() > Date.now();
      until = pricing.extendUntil(running ? cur.until : '', record.days);
      return Object.assign({}, cur || {}, { plan: 'premium', kind: record.kind, until, updatedAt: new Date().toISOString(), lastPayment: record.reference });
    });
    return { until };
  }
  const year = new Date().getUTCFullYear();
  const tx = await db().ref(`planExtras/${record.subjectId}/${year}/${record.adds}`).transaction(n => (Number(n) || 0) + record.count);
  return { extra: tx.snapshot.val() };
}

/** Buy Premium for a period, or a pack, with M-Pesa / e-Mola. */
exports.buyPlan = functions
  .region(REGION)
  .runWith({
    secrets: [E2PAYMENTS_CLIENT_ID, E2PAYMENTS_CLIENT_SECRET, E2PAYMENTS_MPESA_WALLET, E2PAYMENTS_EMOLA_WALLET],
    timeoutSeconds: 240
  })
  .https.onRequest(async (req, res) => {
    if (cors(req, res)) {
      return;
    }
    if (req.method !== 'POST') {
      return fail(res, 405, 'Use POST.');
    }
    const { kind, item, method, phone } = req.body || {};
    const what = pricing.itemFor(kind, item);
    if (!what) {
      return fail(res, 400, 'Plano ou pacote inválido.');
    }
    if (!E2_PATHS[method]) {
      return fail(res, 400, 'Método de pagamento inválido.');
    }
    if (!e2Configured(method)) {
      return fail(res, 503, 'Este método de pagamento ainda não está disponível.');
    }
    let lockRef = null;
    try {
      const uid = await callerUid(req);
      const subjectId = kind === 'client' ? uid : await ownedEntityId(uid);
      if (!subjectId) {
        return fail(res, 404, 'Crie primeiro a sua entidade.');
      }
      const sub = (await db().ref(`subscriptions/${subjectId}`).get()).val();
      if (sub && sub.plan === 'premium' && !sub.until) {
        return fail(res, 409, 'Já tem o Premium sem data de fim.');
      }
      const msisdn = normalizePhone(phone, method);
      if (!msisdn) {
        return fail(res, 400, method === 'mpesa'
          ? 'Número M-Pesa inválido (deve começar por 84 ou 85, 9 dígitos).'
          : 'Número e-Mola inválido (deve começar por 86 ou 87, 9 dígitos).');
      }
      lockRef = db().ref(`planLocks/${subjectId}`);
      const lock = await lockRef.transaction(cur => (cur && Date.now() - Number(cur) < E2_LOCK_MS ? undefined : Date.now()));
      if (!lock.committed) {
        lockRef = null;
        return fail(res, 409, 'Já existe um pagamento em curso. Confirme no telemóvel ou aguarde alguns minutos.');
      }
      const reference = ('PL' + subjectId.replace(/[^A-Za-z0-9]/g, '') + Date.now().toString(36)).slice(0, 50);
      const record = Object.assign({}, what, {
        reference, uid, subjectId, method, phoneEnd: msisdn.slice(-3), amount: what.price, status: 'pending', createdAt: ServerValue.TIMESTAMP
      });
      const payRef = db().ref(`planPayments/${reference}`);
      await payRef.set(record);

      const { status, json } = await e2Push(method, msisdn, what.price, reference);
      if (status === 0) {
        await payRef.update({ flag: 'no_answer' });
        return fail(res, 504, `Não recebemos a confirmação a tempo. Se o valor foi descontado, contacte o suporte com a referência ${reference}.`);
      }
      if (status === 200 || status === 201) {
        const tx = await payRef.child('status').transaction(cur => (cur === 'paid' ? undefined : 'paid'));
        if (!tx.committed) {
          return res.json({ status: 'success', paid: true, reference, amount: what.price });
        }
        const granted = await grantPurchase(record);
        await payRef.update(Object.assign({ paidAt: ServerValue.TIMESTAMP }, granted));
        return res.json(Object.assign({ status: 'success', paid: true, reference, amount: what.price }, granted));
      }
      await payRef.update({ status: 'failed', failReason: e2Reason(json) || `http_${status}` });
      if (status === 401 || status === 403) {
        e2Token = null;
        return fail(res, 502, 'O serviço de pagamentos não está bem configurado. Contacte o suporte.');
      }
      return fail(res, 402, 'O pagamento não foi concluído (saldo insuficiente, PIN errado, pedido recusado ou tempo esgotado). Tente novamente.');
    } catch (err) {
      return sendError(res, err, 'buyPlan');
    } finally {
      if (lockRef) {
        await lockRef.remove().catch(() => undefined);
      }
    }
  });

/* ------------------------------------------------------------------ */
/* 3d) Watch an ad, earn +1 booking (free clients)                      */
/* ------------------------------------------------------------------ */
/*
 * action 'start': the app shows an ad; we note the time.
 * action 'claim': after watchSeconds, +1 booking for this year (at most perDay a day).
 */
exports.adReward = functions
  .region(REGION)
  .https.onRequest(async (req, res) => {
    if (cors(req, res)) {
      return;
    }
    if (req.method !== 'POST') {
      return fail(res, 405, 'Use POST.');
    }
    try {
      const uid = await callerUid(req);
      const rule = pricing.AD_REWARD;
      const day = new Date().toISOString().slice(0, 10);
      const dayRef = db().ref(`adRewards/${uid}/days/${day}`);
      const pendingRef = db().ref(`adRewards/${uid}/pending`);
      if (await isPremium(uid)) {
        return fail(res, 409, 'O Premium já não tem limite de reservas.');
      }
      const usedToday = Number((await dayRef.get()).val()) || 0;
      const action = (req.body || {}).action;
      if (action === 'start') {
        if (usedToday >= rule.perDay) {
          return fail(res, 429, 'Já usou os anúncios de hoje. Volte amanhã.');
        }
        const nonce = crypto.randomBytes(8).toString('hex');
        await pendingRef.set({ nonce, startedAt: Date.now() });
        return res.json({ status: 'success', nonce, watchSeconds: rule.watchSeconds, leftToday: rule.perDay - usedToday });
      }
      if (action === 'claim') {
        const pending = (await pendingRef.get()).val();
        const elapsed = pending ? Date.now() - Number(pending.startedAt) : -1;
        if (!pending || pending.nonce !== (req.body || {}).nonce || elapsed < rule.watchSeconds * 1000 - 500 || elapsed > 10 * 60 * 1000) {
          return fail(res, 400, 'Veja o anúncio até ao fim para ganhar a reserva.');
        }
        await pendingRef.remove();
        const tx = await dayRef.transaction(n => ((Number(n) || 0) >= rule.perDay ? undefined : (Number(n) || 0) + 1));
        if (!tx.committed) {
          return fail(res, 429, 'Já usou os anúncios de hoje. Volte amanhã.');
        }
        const year = new Date().getUTCFullYear();
        const extra = await db().ref(`planExtras/${uid}/${year}/${rule.adds}`).transaction(n => (Number(n) || 0) + rule.amount);
        return res.json({ status: 'success', granted: rule.amount, extra: extra.snapshot.val(), leftToday: rule.perDay - tx.snapshot.val() });
      }
      return fail(res, 400, 'Acção inválida.');
    } catch (err) {
      return sendError(res, err, 'adReward');
    }
  });

/* ------------------------------------------------------------------ */
/* 4) Stay+ SaaS: yearly usage and free-plan limits                     */
/* ------------------------------------------------------------------ */
// Free limits live in pricing.js (one place for the server).
const FREE_ENTITY_BOOKINGS_PER_YEAR = pricing.FREE_LIMITS.entity.bookings;
const FREE_CLIENT_BOOKINGS_PER_YEAR = pricing.FREE_LIMITS.client.bookings;

/** Extras bought (packs) or earned (ads) this year: planExtras/{id}/{year}/{what}. */
async function extrasOf(id, what, year) {
  const n = (await db().ref(`planExtras/${id}/${year || new Date().getUTCFullYear()}/${what}`).get()).val();
  return Number(n) || 0;
}

/** True when subscriptions/{id} is an active Premium. */
async function isPremium(id) {
  const sub = (await db().ref(`subscriptions/${id}`).get()).val();
  return !!(sub && sub.plan === 'premium' && (!sub.until || new Date(sub.until).getTime() >= Date.now()));
}

/**
 * Every new booking:
 *  - counts it in entityUsage/{entityId}/{year}/bookings and clientUsage/{uid}/{year}/bookings
 *    (public counters, so the app can check limits without reading other people's bookings);
 *  - if it goes over a free-plan limit, marks it blocked (it stays, but cannot be paid).
 * The app already checks the limits before booking; this is the server-side guarantee.
 */
exports.onBookingCreated = functions
  .region(REGION)
  .database.ref('/bookings/{bookingId}')
  .onCreate(async (snap, context) => {
    const booking = snap.val() || {};
    const year = new Date().getUTCFullYear();
    let blocked = '';

    if (booking.userId) {
      const res = await db().ref(`clientUsage/${booking.userId}/${year}/bookings`).transaction(n => (n || 0) + 1);
      const count = res.snapshot.val();
      if (count > FREE_CLIENT_BOOKINGS_PER_YEAR + (await extrasOf(booking.userId, 'bookings', year)) && !(await isPremium(booking.userId))) {
        blocked = 'limit-client';
      }
    }
    if (booking.entityId) {
      const res = await db().ref(`entityUsage/${booking.entityId}/${year}/bookings`).transaction(n => (n || 0) + 1);
      const count = res.snapshot.val();
      if (!blocked && count > FREE_ENTITY_BOOKINGS_PER_YEAR + (await extrasOf(booking.entityId, 'bookings', year)) && !(await isPremium(booking.entityId))) {
        blocked = 'limit-entity';
      }
    }
    if (blocked) {
      await snap.ref.update({ blocked, blockedAt: ServerValue.TIMESTAMP });
    }
    // The server is the clock: createdAt as the server saw it.
    await snap.ref.update({ serverCreatedAt: ServerValue.TIMESTAMP });
    return null;
  });

/* ------------------------------------------------------------------ */
/* 5) Integration API for Premium entities: Power BI, Primavera, DHIS2  */
/* ------------------------------------------------------------------ */
// The code is in integrations.js; it receives the helpers it needs from here.
Object.assign(exports, require('./integrations').createIntegrationFunctions({
  functions, REGION, db, HttpError, callerUid, fail, sendError, isPremium, ownedEntityId
}));
