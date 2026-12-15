'use strict';

/**
 * PaySuite integration for Stay+.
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
const admin = require('firebase-admin');
const functions = require('firebase-functions/v1');
const { defineSecret } = require('firebase-functions/params');

admin.initializeApp();

const REGION = 'us-central1';
const PAYSUITE_API = 'https://paysuite.tech/api/v1';

// Set with:  firebase functions:secrets:set PAYSUITE_TOKEN   (never write them in code)
const PAYSUITE_TOKEN = defineSecret('PAYSUITE_TOKEN');
const PAYSUITE_WEBHOOK_SECRET = defineSecret('PAYSUITE_WEBHOOK_SECRET');

// Where PaySuite may send the customer back after paying. Add your real site address.
const ALLOWED_RETURN_ORIGINS = ['http://localhost:8100', 'http://localhost:8101'];

// Methods PaySuite accepts in the "method" field. Leave it out to let the customer choose.
const ALLOWED_METHODS = ['mpesa', 'emola', 'credit_card'];

// If a payment for the same booking is still waiting and is recent, reuse its link.
// This also stops someone from flooding PaySuite (limit: 100 requests per minute).
const REUSE_PENDING_MS = 30 * 60 * 1000;

const db = () => admin.database();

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

function safeReturnUrl(value) {
  try {
    const url = new URL(String(value));
    return ALLOWED_RETURN_ORIGINS.includes(url.origin) ? url.toString() : undefined;
  } catch (e) {
    return undefined;
  }
}

/* ------------------------------------------------------------------ */
/* 1) App asks for a payment link                                       */
/* ------------------------------------------------------------------ */
function paymentsConfigured() {
  const token = (PAYSUITE_TOKEN.value() || '').trim();
  return token.length >= 20 && !/^(none|nenhum|placeholder|x+)$/i.test(token);
}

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
    // No payment provider contracted yet (token left as a placeholder such as "none").
    if (!paymentsConfigured()) {
      return fail(res, 503, 'Pagamentos online ainda não disponíveis. Escolha pagar depois / no local.');
    }

    try {
      // Who is asking? Verify the Firebase login token.
      const idToken = (req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      let uid;
      try {
        uid = (await admin.auth().verifyIdToken(idToken)).uid;
      } catch (e) {
        return fail(res, 401, 'Sessão inválida. Inicie sessão novamente.');
      }

      const { bookingId, method, returnUrl } = req.body || {};
      if (typeof bookingId !== 'string' || !/^[-\w]{10,40}$/.test(bookingId)) {
        return fail(res, 400, 'Reserva inválida.');
      }
      if (method !== undefined && method !== null && !ALLOWED_METHODS.includes(method)) {
        return fail(res, 400, 'Método de pagamento inválido.');
      }

      // The booking must exist and belong to the person asking.
      const bookingSnap = await db().ref(`bookings/${bookingId}`).get();
      if (!bookingSnap.exists()) {
        return fail(res, 404, 'Reserva não encontrada.');
      }
      const booking = bookingSnap.val();
      if (booking.userId !== uid) {
        return fail(res, 403, 'Esta reserva não é sua.');
      }
      if (booking.paymentStatus === 'paid') {
        return fail(res, 409, 'Esta reserva já foi paga.');
      }
      if (booking.blocked) {
        return fail(res, 409, 'Esta reserva excede o limite anual do plano grátis e não pode ser paga.');
      }

      // Still-valid link for the same booking? Hand it back instead of creating another.
      if (booking.paymentReference) {
        const prev = (await db().ref(`payments/${booking.paymentReference}`).get()).val();
        if (
          prev &&
          prev.status === 'pending' &&
          prev.uid === uid &&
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

      const offer = (await db().ref(`offered-places/${booking.placeId}`).get()).val();
      const fullAmount = computeAmount(booking, offer);
      const discount = await serverDiscount(booking, offer, uid, bookingId);
      const amount = Math.round(fullAmount * (100 - discount)) / 100;
      if (!(amount >= 1)) {
        return fail(res, 422, 'Não foi possível calcular o valor desta reserva.');
      }

      // More guests than the place allows? (10 when the place sets no limit, like the app)
      const maxGuests = Number(offer && offer.maxGuests) >= 1 ? Number(offer.maxGuests) : 50;
      const guests = Number(booking.guestNumber);
      if (!(guests >= 1 && guests <= maxGuests)) {
        return fail(res, 422, 'Número de hóspedes inválido para este alojamento.');
      }

      // Unique reference (letters and numbers only, max 50 characters).
      const reference = ('BK' + bookingId.replace(/[^A-Za-z0-9]/g, '') + Date.now().toString(36)).slice(0, 50);

      const payload = {
        amount: amount.toFixed(2),
        reference,
        description: ('Reserva: ' + (booking.placeTitle || bookingId)).slice(0, 125)
      };
      if (method) {
        payload.method = method;
      }
      const back = safeReturnUrl(returnUrl);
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
        amount,
        fullAmount,
        discountPercent: discount,
        method: method || null,
        status: 'pending',
        paysuiteId: json.data.id,
        checkoutUrl: json.data.checkout_url,
        // What the price was calculated from. The webhook checks the booking still matches.
        snapshot: {
          placeId: booking.placeId,
          bookedFrom: booking.bookedFrom,
          bookedTo: booking.bookedTo
        },
        createdAt: admin.database.ServerValue.TIMESTAMP
      });
      await db().ref(`bookings/${bookingId}`).update({
        paymentStatus: 'pending',
        paymentReference: reference
      });

      return res.json({
        status: 'success',
        checkoutUrl: json.data.checkout_url,
        reference,
        amount
      });
    } catch (err) {
      console.error('[createPayment] unexpected error', err);
      return fail(res, 500, 'Erro inesperado. Tente novamente.');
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

exports.paysuiteWebhook = functions
  .region(REGION)
  .runWith({ secrets: [PAYSUITE_WEBHOOK_SECRET] })
  .https.onRequest(async (req, res) => {
    if (req.method !== 'POST') {
      return res.status(405).send('Use POST.');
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

      const paymentRef = db().ref(`payments/${data.reference}`);
      const record = (await paymentRef.get()).val();
      if (!record) {
        // Not ours (or already cleaned up). Answer 200 so PaySuite stops retrying.
        return res.status(200).json({ ignored: 'unknown reference' });
      }

      if (event === 'payment.success') {
        // The amount PaySuite collected must match what we asked for.
        if (Math.abs(Number(data.amount) - Number(record.amount)) > 0.009) {
          console.error('[paysuiteWebhook] amount mismatch', data, record);
          await paymentRef.update({ flag: 'amount_mismatch', reportedAmount: Number(data.amount) });
          return res.status(200).json({ ignored: 'amount mismatch' });
        }

        // The booking must still be what was paid for (nobody changed the dates or the place
        // after getting the link). If it changed, the money arrived but we do NOT confirm
        // the booking: an admin has to review it (see the "flag" on the payment).
        const current = (await db().ref(`bookings/${record.bookingId}`).get()).val();
        const snap = record.snapshot || {};
        if (
          !current ||
          current.placeId !== snap.placeId ||
          current.bookedFrom !== snap.bookedFrom ||
          current.bookedTo !== snap.bookedTo
        ) {
          console.error('[paysuiteWebhook] booking changed after the link was created', data.reference);
          await paymentRef.update({ flag: 'booking_changed' });
          return res.status(200).json({ ignored: 'booking changed' });
        }

        // Only the first success counts (PaySuite may send the same event again).
        const tx = await paymentRef.child('status').transaction(cur => (cur === 'paid' ? undefined : 'paid'));
        if (tx.committed) {
          await paymentRef.update({
            paidAt: admin.database.ServerValue.TIMESTAMP,
            paysuiteId: data.id || record.paysuiteId
          });
          await db().ref(`bookings/${record.bookingId}`).update({
            paymentStatus: 'paid',
            paidAt: admin.database.ServerValue.TIMESTAMP,
            paymentReference: data.reference
          });
        }
      } else if (event === 'payment.failed') {
        const tx = await paymentRef.child('status').transaction(cur => (cur === 'pending' ? 'failed' : undefined));
        if (tx.committed) {
          // Do not overwrite a newer attempt that already replaced this one.
          const booking = (await db().ref(`bookings/${record.bookingId}`).get()).val();
          if (booking && booking.paymentReference === data.reference) {
            await db().ref(`bookings/${record.bookingId}`).update({ paymentStatus: 'failed' });
          }
        }
      }

      return res.status(200).json({ received: true });
    } catch (err) {
      console.error('[paysuiteWebhook] unexpected error', err);
      // 500 makes PaySuite retry later (it retries up to 5 times).
      return res.status(500).send('Error');
    }
  });


/* ------------------------------------------------------------------ */
/* 3) Stay+ SaaS: yearly usage and free-plan limits                     */
/* ------------------------------------------------------------------ */
/*
 * Keep these numbers in step with src/app/shared/saas/plans.ts
 * (ENTITY_PLANS.free.maxBookingsPerYear and CLIENT_PLANS.free.maxBookingsPerYear).
 */
const FREE_ENTITY_BOOKINGS_PER_YEAR = 60;
const FREE_CLIENT_BOOKINGS_PER_YEAR = 6;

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
      if (count > FREE_CLIENT_BOOKINGS_PER_YEAR && !(await isPremium(booking.userId))) {
        blocked = 'limit-client';
      }
    }
    if (booking.entityId) {
      const res = await db().ref(`entityUsage/${booking.entityId}/${year}/bookings`).transaction(n => (n || 0) + 1);
      const count = res.snapshot.val();
      if (!blocked && count > FREE_ENTITY_BOOKINGS_PER_YEAR && !(await isPremium(booking.entityId))) {
        blocked = 'limit-entity';
      }
    }
    if (blocked) {
      await snap.ref.update({ blocked, blockedAt: admin.database.ServerValue.TIMESTAMP });
    }
    // The server is the clock: createdAt as the server saw it.
    await snap.ref.update({ serverCreatedAt: admin.database.ServerValue.TIMESTAMP });
    return null;
  });
