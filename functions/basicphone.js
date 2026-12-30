/**
 * Stay+ for phones WITHOUT internet: SMS and USSD.
 *
 * SMS (send to the Stay+ number):
 *   PRECOS [cidade]                 offers with price and rooms free tonight
 *   VER 1004                        one offer
 *   RESERVAR 1004 05/01 2 3 [1]     code, arrival day, nights, people, [rooms]
 *   RESERVAS                        my bookings
 *   PAGAR K7Q2M [EMOLA]             M-Pesa (or e-Mola) prompt, confirm with the PIN
 *   CANCELAR K7Q2M                  cancel an unpaid booking
 *   AJUDA                           this list
 * USSD: the same, with menus (Africa's Talking style: "CON ..." keeps the session, "END ..." closes it).
 *
 * The logic below only talks to a `store` (see firebaseStore at the end), so it is tested without Firebase.
 */
const crypto = require('crypto');
const capacity = require('./capacity');

const MAX_LIST = 5;
// Room and bed kinds as the app stores them (src/app/places/room-types.ts), in Portuguese without accents.
const ROOM_PT = { single: 'Quarto individual', double: 'Quarto duplo', twin: 'Quarto twin', triple: 'Quarto triplo', family: 'Quarto familiar', suite: 'Suite', studio: 'Estudio', apartment: 'Apartamento', dormitory: 'Dormitorio', house: 'Casa inteira' };
const BED_PT = { single: 'cama de solteiro', double: 'cama de casal', queen: 'cama queen', king: 'cama king', bunk: 'beliche', sofa: 'sofa-cama' };
const MAX_NIGHTS = 30;
const MAX_PEOPLE = 50;
// Booking references: no 0/O, 1/I/L (easy to read out loud).
const REF_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/* ------------------------------ small helpers ------------------------------ */

/** Upper case, no accents, single spaces. */
function norm(text) {
  return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}

/** "+258 84 123 4567" -> "258841234567" (Mozambican numbers get 258 in front). */
function cleanPhone(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 9 && /^8/.test(d)) d = '258' + d;
  return d.length >= 9 && d.length <= 15 ? d : '';
}

/** Stable account id for a phone number (the number itself is not used as id). */
function phoneUid(phone, salt = '') {
  return 'tel_' + crypto.createHash('sha256').update(salt + cleanPhone(phone)).digest('hex').slice(0, 24);
}

/** New booking reference, e.g. "K7Q2M". */
function newRef() {
  const bytes = crypto.randomBytes(5);
  return Array.from(bytes, b => REF_CHARS[b % REF_CHARS.length]).join('');
}

/** "1 500 MT" / "US$20". */
function money(amount, currency) {
  const n = Math.round(Number(amount) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return currency && currency !== 'MZN' ? `${n} ${currency}` : `${n} MT`;
}

/** "05/01", "0501", "5-1" -> "YYYY-MM-DD" of the next such day (today or later); '' if invalid. */
function parseDay(text, today = new Date()) {
  const m = String(text || '').trim().match(/^(\d{1,2})[\/\-.]?(\d{1,2})(?:[\/\-.](\d{2,4}))?$/);
  if (!m) return '';
  const d = +m[1], mo = +m[2];
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return '';
  const todayKey = capacity.dayKey(today);
  let year = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : +todayKey.slice(0, 4);
  const make = y => {
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : '';
  };
  let key = make(year);
  if (!m[3] && key && key < todayKey) key = make(year + 1);
  return key && key >= todayKey ? key : '';
}

/** "2027-01-05" -> "05/01". */
function shortDay(key) {
  return key ? `${key.slice(8, 10)}/${key.slice(5, 7)}` : '';
}

function addDays(key, n) {
  return new Date(Date.parse(key + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
}

/** Whole number in [min, max], or NaN. */
function intIn(text, min, max) {
  const n = Number(String(text || '').trim());
  return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
}

/** Rooms and beds free tonight, as short text ("3 quartos livres"). */
function freeText(offer, occ, today) {
  if (!capacity.controlled(offer)) return '';
  const f = capacity.freeFor(offer, occ, [capacity.dayKey(today)]);
  if ((f.rooms !== null && f.rooms < 1) || (f.beds !== null && f.beds < 1)) return 'cheio hoje';
  return f.rooms !== null ? `${f.rooms} quartos livres` : `${f.beds} camas livres`;
}

const HELP = 'Stay+ por SMS:\n'
  + 'PRECOS cidade - ver precos\n'
  + 'VER 1004 - detalhes\n'
  + 'RESERVAR 1004 05/01 2 3 - codigo, dia de entrada, noites, pessoas\n'
  + 'RESERVAS - as suas reservas\n'
  + 'PAGAR K7Q2M - pagar com M-Pesa\n'
  + 'CANCELAR K7Q2M';

// Short version for a USSD screen (182 characters at most).
const USSD_HELP = 'SMS para a Stay+:\nPRECOS cidade\nVER 1004\nRESERVAR 1004 05/01 2 3\nRESERVAS\nPAGAR K7Q2M\nCANCELAR K7Q2M';

/* ------------------------------ actions (shared by SMS and USSD) ------------------------------ */

/** Up to 5 offers, cheapest first, optionally matching a city / name. */
async function listPrices(store, query, today) {
  const q = norm(query);
  const offers = (await store.offers())
    .filter(o => !q || norm(`${o.title} ${o.city || ''} ${o.address || ''}`).includes(q))
    // meticais first (cheapest first), then other currencies
    .sort((a, b) => ((a.currency || 'MZN') === 'MZN' ? 0 : 1) - ((b.currency || 'MZN') === 'MZN' ? 0 : 1) || a.price - b.price)
    .slice(0, MAX_LIST);
  if (!offers.length) {
    return q ? `Nao encontramos alojamentos em "${query.trim()}". Envie PRECOS para ver todos.` : 'Ainda nao ha alojamentos disponiveis.';
  }
  const lines = [];
  for (const o of offers) {
    const free = freeText(o, await store.occupancy(o.id), today);
    lines.push(`${o.smsCode} ${o.title}${o.city ? ', ' + o.city : ''}: ${money(o.price, o.currency)}/${o.rentalType === 'long_term' ? 'mes' : 'noite'}${free ? ', ' + free : ''}`);
  }
  return lines.join('\n') + '\nReservar: RESERVAR codigo dia noites pessoas';
}

/** One offer in detail. */
async function offerInfo(store, code, today) {
  const o = await store.offerByCode(String(code || '').trim());
  if (!o) return 'Codigo de alojamento desconhecido. Envie PRECOS para ver os codigos.';
  const free = freeText(o, await store.occupancy(o.id), today);
  return [
    `${o.smsCode} ${o.title}${o.city ? ', ' + o.city : ''}`,
    `${money(o.price, o.currency)}/${o.rentalType === 'long_term' ? 'mes' : 'noite'}${o.rooms ? ' por quarto' : ''}`,
    [ROOM_PT[o.roomType], BED_PT[o.bedType]].filter(Boolean).join(', '),
    o.rooms || o.beds ? `${o.rooms || '-'} quartos, ${o.beds || '-'} camas${free ? ' (' + free + ')' : ''}` : '',
    `Disponivel ${shortDay(capacity.dayKey(o.availableFrom))} a ${shortDay(capacity.dayKey(o.availableTo))}`,
    o.phone ? `Contacto: ${o.phone}` : '',
    `Reservar: RESERVAR ${o.smsCode} dia noites pessoas`
  ].filter(Boolean).join('\n');
}

/**
 * Checks and saves a booking made from a phone. Returns the reply text.
 * args: { code, day, nights, people, rooms }
 */
async function makeBooking(store, phone, args, today) {
  const o = await store.offerByCode(String(args.code || '').trim());
  if (!o) return 'Codigo de alojamento desconhecido. Envie PRECOS para ver os codigos.';
  const from = parseDay(args.day, today);
  if (!from) return 'Data invalida. Escreva o dia de entrada assim: 05/01';
  const nights = intIn(args.nights, 1, MAX_NIGHTS);
  if (isNaN(nights)) return `Numero de noites invalido (1 a ${MAX_NIGHTS}).`;
  const people = intIn(args.people, 1, MAX_PEOPLE);
  if (isNaN(people)) return `Numero de pessoas invalido (1 a ${MAX_PEOPLE}).`;
  const countsRooms = (Number(o.rooms) || 0) > 0;
  const rooms = countsRooms ? (args.rooms ? intIn(args.rooms, 1, 500) : 1) : 0;
  if (isNaN(rooms)) return 'Numero de quartos invalido.';
  const to = addDays(from, nights);

  // inside the period the host offers
  const first = capacity.dayKey(o.availableFrom), last = capacity.dayKey(o.availableTo);
  if ((first && from < first) || (last && to > addDays(last, 1))) {
    return `${o.title} so esta disponivel de ${shortDay(first)} a ${shortDay(last)}.`;
  }
  // rooms and beds (the server checks again when the booking is saved)
  const nightsList = capacity.nightsOf(from, to);
  if (!capacity.fits(o, await store.occupancy(o.id), nightsList, rooms, people)) {
    const f = capacity.freeFor(o, await store.occupancy(o.id), nightsList);
    return `Sem lugar nessas datas: ${f.rooms !== null ? f.rooms + ' quartos' : ''}${f.rooms !== null && f.beds !== null ? ' e ' : ''}${f.beds !== null ? f.beds + ' camas' : ''} livres. Tente outras datas.`;
  }
  // yearly limit of the free plan
  if (await store.overLimit(phone)) {
    return 'Atingiu o limite anual de reservas do plano gratis. Use a app Stay+ para passar ao Premium.';
  }
  const total = (Number(o.price) || 0) * nights * (countsRooms ? rooms : 1);
  const ref = await store.saveBooking(phone, o, { from, to, nights, people, rooms, total });
  const pay = o.currency && o.currency !== 'MZN' ? 'Pagamento no local.' : `Para pagar com M-Pesa envie: PAGAR ${ref}`;
  return `Reserva ${ref}: ${o.title}, ${shortDay(from)} a ${shortDay(to)}, ${people} pessoa(s)${rooms ? ', ' + rooms + ' quarto(s)' : ''}. Total ${money(total, o.currency)}. ${pay}`;
}

/** The phone's bookings (latest first). */
async function myBookings(store, phone) {
  const list = await store.bookingsOf(phone);
  if (!list.length) return 'Nao tem reservas. Envie PRECOS para ver alojamentos.';
  return list.slice(0, MAX_LIST).map(b =>
    `${b.ref} ${b.title} ${shortDay(capacity.dayKey(b.bookedFrom))}-${shortDay(capacity.dayKey(b.bookedTo))}: ${b.blocked ? 'sem lugar/limite' : b.paymentStatus === 'paid' ? 'paga' : b.paymentStatus === 'pending' ? 'a pagar' : 'por pagar'}`
  ).join('\n');
}

/** Starts an M-Pesa / e-Mola charge on this phone. */
async function payBooking(store, phone, ref, methodWord) {
  const b = await store.bookingByRef(phone, ref);
  if (!b) return 'Referencia de reserva desconhecida. Envie RESERVAS para ver as suas.';
  if (b.paymentStatus === 'paid') return `A reserva ${b.ref} ja esta paga.`;
  if (b.blocked) return `A reserva ${b.ref} nao pode ser paga (sem lugar ou limite do plano).`;
  if (b.currency && b.currency !== 'MZN') return 'Este alojamento cobra noutra moeda: pagamento no local.';
  const method = norm(methodWord).startsWith('E') ? 'emola' : 'mpesa';
  const digits = cleanPhone(phone).slice(-9);
  const ok = method === 'mpesa' ? /^8[45]/.test(digits) : /^8[67]/.test(digits);
  if (!ok) {
    return method === 'mpesa'
      ? 'Este numero nao e M-Pesa (84/85). Envie PAGAR ' + b.ref + ' EMOLA para pagar com e-Mola.'
      : 'Este numero nao e e-Mola (86/87). Envie PAGAR ' + b.ref + ' para pagar com M-Pesa.';
  }
  await store.queuePayment(phone, b, method, digits);
  return `Vai receber um pedido ${method === 'mpesa' ? 'M-Pesa' : 'e-Mola'} de ${money(b.total, 'MZN')}. Introduza o PIN para confirmar a reserva ${b.ref}.`;
}

/** Cancels an unpaid booking. */
async function cancelBooking(store, phone, ref) {
  const b = await store.bookingByRef(phone, ref);
  if (!b) return 'Referencia de reserva desconhecida. Envie RESERVAS para ver as suas.';
  if (b.paymentStatus === 'paid' || b.paymentStatus === 'pending') return `A reserva ${b.ref} ja foi paga ou esta a ser paga. Contacte o alojamento.`;
  await store.cancel(b);
  return `Reserva ${b.ref} cancelada.`;
}

/* ------------------------------ SMS ------------------------------ */

/** One SMS in, one reply out. */
async function handleSms(store, phone, text, today = new Date()) {
  if (!cleanPhone(phone)) return '';
  const words = norm(text).split(' ').filter(Boolean);
  const cmd = words[0] || '';
  const rest = words.slice(1);
  if (['PRECOS', 'PRECO', 'PRICES', 'PRICE', 'P'].includes(cmd)) return listPrices(store, rest.join(' '), today);
  if (['VER', 'INFO', 'V'].includes(cmd)) return offerInfo(store, rest[0], today);
  if (['RESERVAR', 'BOOK', 'R'].includes(cmd)) {
    if (rest.length < 4) return 'Escreva: RESERVAR codigo dia noites pessoas. Ex: RESERVAR 1004 05/01 2 3';
    return makeBooking(store, phone, { code: rest[0], day: rest[1], nights: rest[2], people: rest[3], rooms: rest[4] }, today);
  }
  if (['RESERVAS', 'MINHAS', 'BOOKINGS'].includes(cmd)) return myBookings(store, phone);
  if (['PAGAR', 'PAY'].includes(cmd)) return rest[0] ? payBooking(store, phone, rest[0], rest[1]) : 'Escreva: PAGAR referencia. Ex: PAGAR K7Q2M';
  if (['CANCELAR', 'CANCEL'].includes(cmd)) return rest[0] ? cancelBooking(store, phone, rest[0]) : 'Escreva: CANCELAR referencia';
  // A bare offer code is a question about it.
  if (/^\d{4,6}$/.test(cmd)) return offerInfo(store, cmd, today);
  return HELP;
}

/* ------------------------------ USSD ------------------------------ */

const con = text => 'CON ' + text;
const end = text => 'END ' + text;

/**
 * One USSD step. `text` is everything typed so far, joined by "*" (e.g. "2*1004*0501").
 * Menu: 1 prices, 2 book, 3 my bookings, 4 pay, 5 help.
 */
async function handleUssd(store, phone, text, today = new Date()) {
  if (!cleanPhone(phone)) return end('Numero invalido.');
  // "0" goes back to the main menu
  let parts = String(text || '').split('*').map(s => s.trim());
  const back = parts.lastIndexOf('0');
  if (back >= 0 && parts[0] !== '1') parts = parts.slice(back + 1);
  if (parts.length === 1 && parts[0] === '') parts = [];

  const [choice, a, b, c, d, e, f] = parts;
  if (!choice) {
    return con('Stay+\n1 Ver precos\n2 Reservar\n3 As minhas reservas\n4 Pagar reserva\n5 Ajuda');
  }
  if (choice === '1') {
    if (a === undefined) return con('Cidade ou nome (0 = todos):');
    return end(await listPrices(store, a === '0' ? '' : a, today));
  }
  if (choice === '2') {
    if (a === undefined) return con('Codigo do alojamento (ex: 1004):');
    const o = await store.offerByCode(a);
    if (!o) return end('Codigo desconhecido. Veja os codigos em 1 Ver precos.');
    if (b === undefined) return con(`${o.title}: ${money(o.price, o.currency)}/noite\nDia de entrada (DDMM):`);
    if (!parseDay(b, today)) return end('Data invalida. Use DDMM, ex: 0501.');
    if (c === undefined) return con('Quantas noites?');
    if (d === undefined) return con('Quantas pessoas?');
    const countsRooms = (Number(o.rooms) || 0) > 0;
    if (countsRooms && e === undefined) return con('Quantos quartos?');
    const confirm = countsRooms ? f : e;
    const rooms = countsRooms ? e : undefined;
    if (confirm === undefined) {
      const nights = intIn(c, 1, MAX_NIGHTS);
      const total = (Number(o.price) || 0) * (nights || 0) * (countsRooms ? (intIn(rooms, 1, 500) || 1) : 1);
      return con(`${o.title}, ${shortDay(parseDay(b, today))}, ${c} noite(s), ${d} pessoa(s). Total ${money(total, o.currency)}\n1 Confirmar\n2 Cancelar`);
    }
    if (confirm !== '1') return end('Reserva cancelada.');
    return end(await makeBooking(store, phone, { code: a, day: b, nights: c, people: d, rooms }, today));
  }
  if (choice === '3') return end(await myBookings(store, phone));
  if (choice === '4') {
    if (a === undefined) return con('Referencia da reserva (ex: K7Q2M):');
    if (b === undefined) return con('Pagar com:\n1 M-Pesa\n2 e-Mola');
    return end(await payBooking(store, phone, a, b === '2' ? 'EMOLA' : 'MPESA'));
  }
  return end(USSD_HELP);
}

/* ------------------------------ Firebase store ------------------------------ */

/**
 * The real data. deps: { db, ServerValue, salt, freeClientBookings, isPremium }.
 * Offers are read at most once a minute (they change rarely).
 */
function firebaseStore(deps) {
  const { db, ServerValue } = deps;
  let cache = null, cachedAt = 0;

  /** Gives every offer a short SMS code (offerCodes/{code} = placeId) the first time it is listed. */
  async function codeFor(id, offer) {
    if (offer.smsCode && (await db().ref(`offerCodes/${offer.smsCode}`).get()).val() === id) return offer.smsCode;
    const res = await db().ref('counters/offerCode').transaction(n => (Number(n) || 1000) + 1);
    const code = String(res.snapshot.val());
    await db().ref().update({ [`offerCodes/${code}`]: id, [`offered-places/${id}/smsCode`]: code });
    return code;
  }

  async function entities() {
    return (await db().ref('entities').get()).val() || {};
  }

  return {
    codeFor,
    async offers() {
      if (cache && Date.now() - cachedAt < 60000) return cache;
      const all = (await db().ref('offered-places').get()).val() || {};
      const ents = await entities();
      // governance: only offers of approved entities (or platform offers without an entity)
      const statuses = (await db().ref('entityStatus').get()).val() || {};
      const todayKey = capacity.dayKey(new Date());
      const out = [];
      for (const [id, o] of Object.entries(all)) {
        const ent = ents[o.entityId] || {};
        // still bookable, and the entity did not switch SMS off
        if (!o || !(Number(o.price) > 0) || capacity.dayKey(o.availableTo) < todayKey) continue;
        if (ent.services && ent.services.sms === false) continue;
        if (o.entityId && (statuses[o.entityId] || {}).status !== 'approved') continue;
        out.push({
          ...o, id,
          smsCode: await codeFor(id, o),
          city: ent.city || '',
          address: (o.location && o.location.address) || '',
          phone: ent.phone || ent.whatsapp || ''
        });
      }
      cache = out; cachedAt = Date.now();
      return out;
    },
    async offerByCode(code) {
      if (!/^\d{4,6}$/.test(String(code || ''))) return null;
      const id = (await db().ref(`offerCodes/${code}`).get()).val();
      return id ? (await this.offers()).find(o => o.id === id) || null : null;
    },
    async occupancy(placeId) {
      return (await db().ref(`occupancy/${placeId}`).get()).val() || {};
    },
    async overLimit(phone) {
      const uid = phoneUid(phone, deps.salt);
      const year = new Date().getUTCFullYear();
      const used = Number((await db().ref(`clientUsage/${uid}/${year}/bookings`).get()).val()) || 0;
      const extra = Number((await db().ref(`planExtras/${uid}/${year}/bookings`).get()).val()) || 0;
      return used >= deps.freeClientBookings + extra && !(await deps.isPremium(uid));
    },
    async saveBooking(phone, o, s) {
      const uid = phoneUid(phone, deps.salt);
      let ref = newRef();
      for (let i = 0; i < 5 && (await db().ref(`phoneRefs/${ref}`).get()).exists(); i++) ref = newRef();
      const digits = cleanPhone(phone);
      const booking = {
        userId: uid,
        placeId: o.id,
        placeTitle: o.title,
        placeImage: o.imageUrl || '',
        firstName: 'SMS',
        lastName: '...' + digits.slice(-3),
        guestNumber: s.people,
        guestsMen: 0, guestsWomen: 0, guestsChildren: 0,
        rooms: s.rooms,
        bookedFrom: new Date(s.from + 'T12:00:00Z').toISOString(),
        bookedTo: new Date(s.to + 'T12:00:00Z').toISOString(),
        paymentStatus: 'unpaid',
        entityId: o.entityId || '',
        currency: o.currency || 'MZN',
        discountPercent: 0,
        channel: 'sms',
        phoneRef: ref,
        // the host needs it to call the guest (bookings are only read by the guest, the host and admins)
        contactPhone: '+' + digits,
        createdAt: new Date().toISOString()
      };
      const created = await db().ref('bookings').push(booking);
      await db().ref(`phoneRefs/${ref}`).set({ bookingId: created.key, uid, total: s.total });
      return ref;
    },
    async bookingsOf(phone) {
      const uid = phoneUid(phone, deps.salt);
      const all = (await db().ref('bookings').orderByChild('userId').equalTo(uid).get()).val() || {};
      return Object.entries(all).map(([id, b]) => ({ ...b, id, ref: b.phoneRef || id.slice(-5), title: b.placeTitle }))
        .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
    },
    async bookingByRef(phone, ref) {
      const r = (await db().ref(`phoneRefs/${norm(ref)}`).get()).val();
      if (!r || r.uid !== phoneUid(phone, deps.salt)) return null;
      const b = (await db().ref(`bookings/${r.bookingId}`).get()).val();
      return b ? { ...b, id: r.bookingId, ref: norm(ref), total: r.total } : null;
    },
    async queuePayment(phone, b, method, msisdn) {
      await db().ref('phonePayJobs').push({ uid: b.userId, bookingId: b.id, ref: b.ref, method, msisdn, phone: cleanPhone(phone), createdAt: ServerValue.TIMESTAMP });
    },
    async cancel(b) {
      await db().ref(`bookings/${b.id}`).remove();
      await db().ref(`phoneRefs/${b.ref}`).remove();
    }
  };
}

module.exports = {
  handleSms, handleUssd, firebaseStore,
  // for tests
  norm, cleanPhone, phoneUid, parseDay, money, HELP, USSD_HELP
};
