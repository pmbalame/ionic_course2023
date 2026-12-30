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
const capacity = require('./capacity');
const basicphone = require('./basicphone');
const licenses = require('./licenses');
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
// SMS / USSD for phones without internet (answer "none" to the ones you do not use yet)
const BASICPHONE_TOKEN = defineSecret('BASICPHONE_TOKEN');
const SMS_SEND_URL = defineSecret('SMS_SEND_URL');
const SMS_SEND_KEY = defineSecret('SMS_SEND_KEY');

// Where PaySuite may send the customer back after paying: local tests, this project's
// Firebase Hosting site, and the entities' own domains (checked in safeReturnUrl).
const PROJECT_ID = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || '';
// Public address of Stay+ (same as SITE_DOMAIN in src/app/shared/brand.ts).
const SITE_DOMAIN = 'stayinplus.com';
const ALLOWED_RETURN_ORIGINS = [
  'http://localhost:8100',
  'http://localhost:8101',
  `https://${SITE_DOMAIN}`,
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
  // When the host counts rooms, the price is per room.
  const rooms = (Number(offer.rooms) || 0) > 0 ? Math.max(1, Math.floor(Number(booking.rooms) || 1)) : 1;
  return Math.round(pricePerNight * nights * rooms * 100) / 100;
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
  if (booking.blocked === 'full') {
    throw new HttpError(409, 'Já não há quartos ou camas livres nessas datas.');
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

/**
 * Charges a booking by M-Pesa / e-Mola: a prompt appears on the customer's phone (also on
 * basic phones) and waits for the PIN. Used by the app (payMobile) and by SMS/USSD.
 * Throws HttpError when it fails; returns { reference, amount } when paid.
 */
async function chargeMobile(uid, bookingId, method, msisdn) {
  const { booking, fullAmount, discount, amount } = await loadPayableBooking(uid, bookingId);
  // Mobile wallets charge whole meticais.
  const charge = Math.round(amount);

  let lockRef = db().ref(`paymentLocks/${bookingId}`);
  const lock = await lockRef.transaction(cur => (cur && Date.now() - Number(cur) < E2_LOCK_MS ? undefined : Date.now()));
  if (!lock.committed) {
    throw new HttpError(409, 'Já existe um pagamento em curso para esta reserva. Confirme no telemóvel ou aguarde alguns minutos.');
  }
  try {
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
      throw new HttpError(504, `Não recebemos a confirmação a tempo. Se o valor foi descontado, contacte o suporte com a referência ${reference}.`);
    }

    if (response.status === 200 || response.status === 201) {
      const result = await confirmPaid(reference, record, charge, {
        e2Id: (json && (json.id || json.transaction_id || (json.response && json.response.transaction_id))) || null
      });
      if (result === 'paid' || result === 'already') {
        return { reference, amount: charge };
      }
      throw new HttpError(409, `Pagamento recebido, mas a reserva mudou entretanto. O suporte vai rever (referência ${reference}).`);
    }

    if (response.status === 401 || response.status === 403) {
      e2Token = null;
      console.error('[payMobile] e2Payments refused our credentials or wallet', response.status, e2Reason(json));
      await markFailed(reference, record, { failReason: 'config' });
      throw new HttpError(502, 'O serviço de pagamentos não está bem configurado. Contacte o suporte.');
    }

    console.warn('[payMobile] payment refused', reference, response.status, e2Reason(json));
    await markFailed(reference, record, { failReason: e2Reason(json) || `http_${response.status}` });
    throw new HttpError(402, 'O pagamento não foi concluído (saldo insuficiente, PIN errado, pedido recusado ou tempo esgotado). Tente novamente.');
  } finally {
    await lockRef.remove().catch(() => undefined);
  }
}

/** M-Pesa / e-Mola from the app: prompt on the customer's phone, waits for the PIN. */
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
    try {
      const uid = await callerUid(req);
      const msisdn = normalizePhone(phone, method);
      if (!msisdn) {
        return fail(res, 400, method === 'mpesa'
          ? 'Número M-Pesa inválido (deve começar por 84 ou 85, 9 dígitos).'
          : 'Número e-Mola inválido (deve começar por 86 ou 87, 9 dígitos).');
      }
      const paid = await chargeMobile(uid, bookingId, method, msisdn);
      return res.json({ status: 'success', paid: true, ...paid });
    } catch (err) {
      return sendError(res, err, 'payMobile');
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
    // Rooms and beds: take them now, or block the booking when they are gone.
    if (!blocked && booking.placeId) {
      const taken = await takeCapacity(booking);
      if (taken && !taken.ok) {
        blocked = 'full';
      } else if (taken) {
        // What was taken, so a cancellation gives back exactly that.
        await snap.ref.update({ capacityCounted: true, roomsTaken: taken.rooms });
      }
    }
    if (blocked) {
      await snap.ref.update({ blocked, blockedAt: ServerValue.TIMESTAMP });
    }
    // The server is the clock: createdAt as the server saw it.
    await snap.ref.update({ serverCreatedAt: ServerValue.TIMESTAMP });
    return null;
  });

/**
 * Adds the booking's rooms and guests to occupancy/{placeId} in ONE transaction, so two
 * bookings at the same moment cannot both take the last room.
 * Returns null (offer has no rooms/beds set) or { ok, rooms }.
 */
async function takeCapacity(booking) {
  const offer = (await db().ref(`offered-places/${booking.placeId}`).get()).val();
  if (!capacity.controlled(offer)) return null;
  const nights = capacity.nightsOf(booking.bookedFrom, booking.bookedTo);
  const rooms = bookingRooms(booking, offer);
  const guests = Math.max(1, Number(booking.guestNumber) || 1);
  let ok = false;
  await db().ref(`occupancy/${booking.placeId}`).transaction(occ => {
    ok = capacity.fits(offer, occ, nights, rooms, guests);
    if (!ok) return; // abort: nothing changes
    return capacity.dropBefore(capacity.addUse(occ, nights, rooms, guests, 1), capacity.dayKey(new Date(Date.now() - 86400000)));
  });
  return { ok, rooms };
}

/** Rooms a booking takes: what it asked for, at least 1 when the offer counts rooms. */
function bookingRooms(booking, offer) {
  return (Number(offer && offer.rooms) || 0) > 0 ? Math.max(1, Math.floor(Number(booking.rooms) || 1)) : 0;
}

/** A cancelled (deleted) booking gives its rooms and beds back. */
exports.onBookingDeleted = functions
  .region(REGION)
  .database.ref('/bookings/{bookingId}')
  .onDelete(async snap => {
    const booking = snap.val() || {};
    if (!booking.capacityCounted || !booking.placeId) return null;
    const nights = capacity.nightsOf(booking.bookedFrom, booking.bookedTo);
    const guests = Math.max(1, Number(booking.guestNumber) || 1);
    await db().ref(`occupancy/${booking.placeId}`).transaction(occ =>
      capacity.addUse(occ, nights, Number(booking.roomsTaken) || 0, guests, -1));
    return null;
  });

/**
 * 90 days of Premium for free, once: only when the account has never had a plan.
 * After that it simply goes back to the free plan (with ads), which never ends.
 */
async function grantTrial(id, kind) {
  const until = pricing.extendUntil('', pricing.TRIAL_DAYS);
  const res = await db().ref(`subscriptions/${id}`).transaction(cur => {
    if (cur) return; // already has (or had) a plan: no trial
    return { plan: 'premium', kind, until, trial: true, createdAt: new Date().toISOString() };
  });
  return res.committed;
}

/** Every new account (client) starts with the trial. */
exports.onUserCreated = functions
  .region(REGION)
  .auth.user()
  .onCreate(async user => {
    await grantTrial(user.uid, 'client');
    return null;
  });

/**
 * Account deleted (in the app, or by an admin in the console after an emailed request):
 * removes the person's private data and takes their entities off the public list. Bookings
 * and payments stay for the other party and the law; entities stay for the admins to close.
 */
exports.onAuthUserDeleted = functions
  .region(REGION)
  .auth.user()
  .onDelete(async user => {
    const uid = user.uid;
    await Promise.all(['users', 'paymentProofs', 'clientUsage', 'adRewards', 'roles']
      .map(n => db().ref(`${n}/${uid}`).remove()));
    const mine = (await db().ref('entities').orderByChild('ownerUid').equalTo(uid).get()).val() || {};
    for (const id of Object.keys(mine)) {
      await db().ref(`entityStatus/${id}`).update({
        status: 'suspended', reason: 'Conta do responsável apagada', updatedAt: new Date().toISOString(), updatedBy: 'system'
      });
    }
    await audit('account.deleted', `user:${uid}`, Object.keys(mine).length ? `entities suspended: ${Object.keys(mine).join(', ')}` : '');
    return null;
  });

/** A new entity starts with the trial too: one entity trial per owner. */
exports.onEntityCreated = functions
  .region(REGION)
  .database.ref('/entities/{entityId}')
  .onCreate(async (snap, context) => {
    const entity = snap.val() || {};
    const owner = entity.ownerUid;
    if (!owner) return null;
    const id = context.params.entityId;
    // Governance: a new entity waits for an administrator (unless approval is switched off).
    const requireApproval = (await db().ref('governance/settings/requireApproval').get()).val() !== false;
    // An owner with a suspended entity cannot get round it with a new one: that one waits for an admin too.
    const mine = (await db().ref('entities').orderByChild('ownerUid').equalTo(owner).get()).val() || {};
    const statuses = await Promise.all(Object.keys(mine).filter(k => k !== id)
      .map(k => db().ref(`entityStatus/${k}/status`).get().then(s => s.val())));
    const ownerSuspended = statuses.includes('suspended');
    const status = requireApproval || ownerSuspended ? 'pending' : 'approved';
    await db().ref(`entityStatus/${id}`).transaction(cur => cur || {
      status, verified: false, name: entity.name || '', city: entity.city || '',
      updatedAt: new Date().toISOString(), updatedBy: 'system'
    });
    await audit('entity.created', `entity:${id}`, `${entity.name || ''} (${entity.city || '-'}) -> ${status}${ownerSuspended ? ' (owner has a suspended entity)' : ''}`);
    const first = await db().ref(`trials/${owner}/entity`).transaction(cur => (cur ? undefined : id));
    if (first.committed) await grantTrial(id, 'entity');
    return null;
  });

/** Keeps the public name and city of entityStatus in step with the entity (Discover's area filter). */
exports.onEntityUpdated = functions
  .region(REGION)
  .database.ref('/entities/{entityId}')
  .onUpdate(async (change, context) => {
    const before = change.before.val() || {};
    const after = change.after.val() || {};
    if (before.name === after.name && before.city === after.city) return null;
    const ref = db().ref(`entityStatus/${context.params.entityId}`);
    if ((await ref.child('status').get()).exists()) {
      await ref.update({ name: after.name || '', city: after.city || '' });
    }
    return null;
  });

/** An entity was deleted: its public status goes too. */
exports.onEntityDeleted = functions
  .region(REGION)
  .database.ref('/entities/{entityId}')
  .onDelete(async (snap, context) => {
    await db().ref(`entityStatus/${context.params.entityId}`).remove();
    await audit('entity.deleted', `entity:${context.params.entityId}`, (snap.val() || {}).name || '');
    return null;
  });

/** Append-only audit entry written by the server (by = 'system'). */
async function audit(action, target, details) {
  try {
    await db().ref('auditLog').push({ at: new Date().toISOString(), by: 'system', action, target, details: String(details || '').slice(0, 300) });
  } catch (e) {
    console.error('audit', e);
  }
}

/* ------------------------------------------------------------------ */
/* 4a) Premium by license key (paid to the seller outside the app)      */
/* ------------------------------------------------------------------ */
const LICENSE_TRIES_PER_HOUR = 10;

async function isAdminUid(uid) {
  return (await db().ref(`roles/${uid}`).get()).val() === 'admin';
}

/**
 * Admin: create keys ({ action: 'create', kind, days, count, note } -> { keys }),
 * or list them ({ action: 'list' } -> { licenses }: never the keys themselves, only the last 4 characters).
 */
exports.licenseAdmin = functions
  .region(REGION)
  .https.onRequest(async (req, res) => {
    if (cors(req, res)) return;
    if (req.method !== 'POST') return fail(res, 405, 'Use POST.');
    try {
      const uid = await callerUid(req);
      if (!(await isAdminUid(uid))) return fail(res, 403, 'Só administradores.');
      const body = req.body || {};
      if (body.action === 'list') {
        const all = (await db().ref('licenseKeys').orderByChild('createdAt').limitToLast(200).get()).val() || {};
        const list = Object.values(all).map(k => ({
          kind: k.kind, days: k.days, note: k.note || '', last4: k.last4, createdAt: k.createdAt,
          usedAt: k.usedAt || null, subjectId: k.subjectId || null, revoked: !!k.revoked
        })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        return res.json({ status: 'success', licenses: list });
      }
      if (body.action !== 'create') return fail(res, 400, 'Acção inválida.');
      const spec = licenses.checkCreate(body);
      if (typeof spec === 'string') return fail(res, 400, spec);
      const keys = [];
      const updates = {};
      const createdAt = new Date().toISOString();
      for (let i = 0; i < spec.count; i++) {
        const key = licenses.makeKey();
        keys.push(key);
        updates[licenses.hashKey(key)] = { kind: spec.kind, days: spec.days, note: spec.note, last4: key.slice(-4), createdAt, createdBy: uid };
      }
      await db().ref('licenseKeys').update(updates);
      return res.json({ status: 'success', keys, kind: spec.kind, days: spec.days });
    } catch (err) {
      return sendError(res, err, 'licenseAdmin');
    }
  });

/** Customer: { key } -> Premium for the key's days (client: the caller; entity: the entity he owns). */
exports.redeemLicense = functions
  .region(REGION)
  .https.onRequest(async (req, res) => {
    if (cors(req, res)) return;
    if (req.method !== 'POST') return fail(res, 405, 'Use POST.');
    try {
      const uid = await callerUid(req);
      // a few tries per hour, so keys cannot be guessed
      const hour = new Date().toISOString().slice(0, 13).replace(/\D/g, '');
      const tries = await db().ref(`licenseTries/${uid}/${hour}`).transaction(n => (Number(n) || 0) + 1);
      if (tries.snapshot.val() > LICENSE_TRIES_PER_HOUR) return fail(res, 429, 'Demasiadas tentativas. Tente de novo dentro de uma hora.');

      const key = licenses.normKey((req.body || {}).key);
      if (!key) return fail(res, 400, 'Chave inválida. Confira as letras e os números (ex.: SPLS-7K4Q-X9TD-2MRB-H6WF).');
      const ref = db().ref(`licenseKeys/${licenses.hashKey(key)}`);
      const found = (await ref.get()).val();
      if (!found || found.revoked) return fail(res, 404, 'Chave desconhecida. Confira a chave ou contacte o vendedor.');
      if (found.usedAt) return fail(res, 409, 'Esta chave já foi usada.');
      const subjectId = found.kind === 'entity' ? await ownedEntityId(uid) : uid;
      if (!subjectId) return fail(res, 409, 'Esta chave é para entidades: crie primeiro a sua entidade em «A minha entidade».');

      // use it exactly once, even if two people type it at the same moment
      const useId = crypto.randomBytes(8).toString('hex');
      const tx = await ref.transaction(cur => {
        if (!cur) return cur; // first run has no data yet: the database retries with the real value
        if (cur.usedAt || cur.revoked) return; // abort
        return { ...cur, usedAt: new Date().toISOString(), usedBy: uid, subjectId, useId };
      });
      const after = tx.snapshot.val();
      if (!tx.committed || !after || after.useId !== useId) return fail(res, 409, 'Esta chave já foi usada.');

      let until = '';
      await db().ref(`subscriptions/${subjectId}`).transaction(cur => {
        const running = cur && cur.plan === 'premium' && cur.until && new Date(cur.until).getTime() > Date.now();
        until = pricing.extendUntil(running ? cur.until : '', found.days);
        return { ...(cur || {}), plan: 'premium', kind: found.kind, until, trial: false, updatedAt: new Date().toISOString(), lastLicense: found.last4 };
      });
      return res.json({ status: 'success', kind: found.kind, days: found.days, until });
    } catch (err) {
      return sendError(res, err, 'redeemLicense');
    }
  });

/* ------------------------------------------------------------------ */
/* 4a') Paid outside the app (cash, the host's own M-Pesa number, bank) */
/* ------------------------------------------------------------------ */
const MANUAL_METHODS = ['cash', 'mpesa', 'emola', 'mkesh', 'bank', 'other'];

/**
 * The host (owner of the booking's entity, or of the offer) or an admin says the money arrived:
 * { bookingId, method, note? } -> booking paid. { bookingId, reject: true } -> back to 'unpaid'.
 * Only the server may set 'paid' (database rules), so the customer cannot mark it alone.
 */
exports.confirmManualPayment = functions
  .region(REGION)
  .https.onRequest(async (req, res) => {
    if (cors(req, res)) return;
    if (req.method !== 'POST') return fail(res, 405, 'Use POST.');
    try {
      const uid = await callerUid(req);
      const { bookingId, method, note, reject } = req.body || {};
      if (typeof bookingId !== 'string' || !/^[\w-]{1,64}$/.test(bookingId)) return fail(res, 400, 'Reserva inválida.');
      const ref = db().ref(`bookings/${bookingId}`);
      const booking = (await ref.get()).val();
      if (!booking) return fail(res, 404, 'Reserva não encontrada.');
      const place = (await db().ref(`offered-places/${booking.placeId}`).get()).val() || {};
      const entityId = booking.entityId || place.entityId;
      const entityOwner = entityId ? (await db().ref(`entities/${entityId}/ownerUid`).get()).val() : null;
      const allowed = uid === place.userId || (entityOwner && uid === entityOwner) || (await isAdminUid(uid));
      if (!allowed) return fail(res, 403, 'Só o anfitrião desta oferta pode confirmar o pagamento.');
      if (booking.paymentStatus === 'paid') return fail(res, 409, 'Esta reserva já está paga.');
      if (reject) {
        await ref.update({ paymentStatus: 'unpaid', manualMethod: null, manualRejectedAt: new Date().toISOString() });
        return res.json({ status: 'success', paymentStatus: 'unpaid' });
      }
      const m = MANUAL_METHODS.includes(method) ? method : booking.manualMethod;
      if (!MANUAL_METHODS.includes(m)) return fail(res, 400, 'Forma de pagamento inválida.');
      const reference = `MAN-${bookingId.slice(-6).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
      await db().ref(`payments/${reference}`).set({
        bookingId, userId: booking.userId, entityId: entityId || null, amount: computeAmount(booking, place),
        method: m, manual: true, confirmedBy: uid, note: String(note || '').slice(0, 200),
        status: 'paid', createdAt: ServerValue.TIMESTAMP, paidAt: ServerValue.TIMESTAMP
      });
      await ref.update({ paymentStatus: 'paid', paidAt: ServerValue.TIMESTAMP, paymentReference: reference, manualMethod: m });
      return res.json({ status: 'success', paymentStatus: 'paid', reference });
    } catch (err) {
      return sendError(res, err, 'confirmManualPayment');
    }
  });

/* ------------------------------------------------------------------ */
/* 4b) Phones without internet: SMS and USSD (logic in basicphone.js)   */
/* ------------------------------------------------------------------ */
const PHONE_MAX_PER_HOUR = 30;

function phoneStore() {
  return basicphone.firebaseStore({
    db, ServerValue, salt: PROJECT_ID, freeClientBookings: FREE_CLIENT_BOOKINGS_PER_YEAR, isPremium
  });
}

/** The gateway must call us with ?token=<BASICPHONE_TOKEN>. */
function gatewayAllowed(req) {
  const want = String(BASICPHONE_TOKEN.value() || '').trim();
  const got = String(req.query.token || req.get('x-stayplus-token') || '');
  if (!want || want === 'none' || got.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

/** At most 30 messages / USSD steps per phone per hour. */
async function phoneRateOk(phone) {
  const hour = new Date().toISOString().slice(0, 13).replace(/\D/g, '');
  const res = await db().ref(`phoneRate/${basicphone.phoneUid(phone, PROJECT_ID)}/${hour}`).transaction(n => (Number(n) || 0) + 1);
  return res.snapshot.val() <= PHONE_MAX_PER_HOUR;
}

/** First field that is set: gateways name them differently. */
function pick(body, names) {
  for (const n of names) if (body && body[n] !== undefined && body[n] !== null && body[n] !== '') return String(body[n]);
  return '';
}

/**
 * Sends one SMS (confirmations after a payment). SMS_SEND_URL is either
 *   africastalking:<username>   (SMS_SEND_KEY = API key), or
 *   https://your-gateway/send   (gets JSON { to, message } with "Authorization: Bearer SMS_SEND_KEY").
 */
async function sendSms(to, message) {
  const url = String(SMS_SEND_URL.value() || '').trim();
  const key = String(SMS_SEND_KEY.value() || '').trim();
  if (!url || url === 'none') return false;
  const phone = '+' + basicphone.cleanPhone(to);
  try {
    if (url.startsWith('africastalking:')) {
      const r = await fetch('https://api.africastalking.com/version1/messaging', {
        method: 'POST',
        headers: { apiKey: key, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username: url.slice(15), to: phone, message }).toString(),
        signal: AbortSignal.timeout(15000)
      });
      return r.ok;
    }
    if (!url.startsWith('https://')) return false;
    const r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: phone, message }),
      signal: AbortSignal.timeout(15000)
    });
    return r.ok;
  } catch (e) {
    console.warn('[sendSms] not sent', e && e.name);
    return false;
  }
}

/**
 * Incoming SMS. The answer goes back in the response (plain text; ?format=twiml or ?format=json
 * for gateways that need it). With ?send=1 it is sent with sendSms instead (e.g. Africa's Talking).
 */
exports.smsIncoming = functions
  .region(REGION)
  .runWith({ secrets: [BASICPHONE_TOKEN, SMS_SEND_URL, SMS_SEND_KEY] })
  .https.onRequest(async (req, res) => {
    if (!gatewayAllowed(req)) return res.status(403).send('forbidden');
    const body = { ...(req.query || {}), ...(req.body || {}) };
    const phone = pick(body, ['from', 'From', 'phoneNumber', 'msisdn', 'sender', 'phone']);
    const text = pick(body, ['text', 'Text', 'message', 'Body', 'body', 'content']).slice(0, 320);
    let reply = '';
    try {
      reply = (await phoneRateOk(phone))
        ? await basicphone.handleSms(phoneStore(), phone, text)
        : 'Muitas mensagens. Tente de novo dentro de uma hora.';
    } catch (err) {
      console.error('[smsIncoming]', err);
      reply = 'Erro no servico Stay+. Tente de novo mais tarde.';
    }
    reply = reply.slice(0, 459); // three SMS at most
    if (req.query.send === '1') {
      await sendSms(phone, reply);
      return res.status(200).send('');
    }
    if (req.query.format === 'twiml') {
      const esc = reply.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return res.type('text/xml').send(`<?xml version="1.0" encoding="UTF-8"?><Response><Message>${esc}</Message></Response>`);
    }
    if (req.query.format === 'json') return res.json({ to: phone, reply });
    return res.type('text/plain').send(reply);
  });

/** USSD menu (Africa's Talking style: sessionId, phoneNumber, text -> "CON ..." / "END ..."). */
exports.ussd = functions
  .region(REGION)
  .runWith({ secrets: [BASICPHONE_TOKEN] })
  .https.onRequest(async (req, res) => {
    if (!gatewayAllowed(req)) return res.status(403).send('forbidden');
    const body = { ...(req.query || {}), ...(req.body || {}) };
    const phone = pick(body, ['phoneNumber', 'msisdn', 'from', 'phone']);
    const text = pick(body, ['text', 'input', 'ussdString']).slice(0, 200);
    let reply;
    try {
      reply = (await phoneRateOk(phone))
        ? await basicphone.handleUssd(phoneStore(), phone, text)
        : 'END Muitos pedidos. Tente de novo dentro de uma hora.';
    } catch (err) {
      console.error('[ussd]', err);
      reply = 'END Erro no servico Stay+. Tente mais tarde.';
    }
    return res.type('text/plain').send(reply.slice(0, 182));
  });

/** A payment asked by SMS/USSD: runs the M-Pesa / e-Mola prompt and texts the result. */
exports.onPhonePayJob = functions
  .region(REGION)
  .runWith({
    secrets: [E2PAYMENTS_CLIENT_ID, E2PAYMENTS_CLIENT_SECRET, E2PAYMENTS_MPESA_WALLET, E2PAYMENTS_EMOLA_WALLET, SMS_SEND_URL, SMS_SEND_KEY],
    timeoutSeconds: 240
  })
  .database.ref('/phonePayJobs/{jobId}')
  .onCreate(async snap => {
    const job = snap.val() || {};
    let message;
    try {
      if (!e2Configured(job.method)) throw new HttpError(503, 'Pagamento por telemovel ainda nao disponivel. Pague no local.');
      const paid = await chargeMobile(job.uid, job.bookingId, job.method, job.msisdn);
      message = `Stay+: pagamento de ${paid.amount} MT recebido. Reserva ${job.ref} confirmada. Ref ${paid.reference}`;
    } catch (err) {
      message = `Stay+: reserva ${job.ref} nao paga. ${err instanceof HttpError ? err.message : 'Tente de novo.'}`;
      if (!(err instanceof HttpError)) console.error('[onPhonePayJob]', err);
    }
    await sendSms(job.phone, message.slice(0, 300));
    await snap.ref.remove();
    return null;
  });

/** New offers get their SMS code at once (offers made before get one when first listed). */
exports.onOfferCreated = functions
  .region(REGION)
  .database.ref('/offered-places/{placeId}')
  .onCreate(async (snap, context) => {
    await phoneStore().codeFor(context.params.placeId, snap.val() || {});
    return null;
  });

/* ------------------------------------------------------------------ */
/* 5) Integration API for Premium entities: Power BI, Primavera, DHIS2  */
/* ------------------------------------------------------------------ */
// The code is in integrations.js; it receives the helpers it needs from here.
Object.assign(exports, require('./integrations').createIntegrationFunctions({
  functions, REGION, db, HttpError, callerUid, fail, sendError, isPremium, ownedEntityId
}));
