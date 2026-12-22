/**
 * Stay+ — apaga os registos de teste para começar com dados coerentes.
 *
 * Por omissão NÃO apaga nada: mostra só o que seria apagado (simulação).
 *
 *   node scripts/reset-data.js                   simulação: mostra quantos registos há
 *   node scripts/reset-data.js --confirm         apaga ofertas, reservas e pagamentos
 *   node scripts/reset-data.js --users --confirm também apaga os utilizadores que não
 *                                                são administradores (perfil + conta de login)
 *   node scripts/reset-data.js --all --confirm   aplicação "fresh": apaga TODOS os nós da base
 *                                                de dados (conteúdos, entidades, chats, sorteios,
 *                                                anúncios, ...) e todas as contas que não são de
 *                                                administrador. Mantém só os administradores.
 *
 * Antes de apagar, guarda uma cópia completa em backups/rtdb-<data>.json
 * (a pasta backups/ não vai para o Git).
 *
 * Precisa da chave da conta de serviço do Firebase, que NUNCA vai para o Git:
 *   service-account-key.json na raiz do projecto (ou indique outro ficheiro com --key caminho).
 *   Base de dados fora dos EUA? Indique o endereço com --db https://<projecto>-default-rtdb.<região>.firebasedatabase.app
 *
 * Sem --all mantém também as entidades (entities), os planos (subscriptions,
 * featuredEntities) e a publicidade (ads).
 * Sem --all mantém: conteúdos (events, jobListings, healthcare, education, faith,
 * historic, authorities) e os papéis de administrador (roles).
 */
const fs = require('fs');
const path = require('path');
const { initializeApp, cert } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const { getAuth } = require('firebase-admin/auth');


/** Registos de negócio: ofertas, reservas e tudo o que depende delas. */
const TRANSACTIONAL_NODES = [
  'offered-places',
  'bookings',
  'bookingGuests',
  'payments',
  'paymentProofs',
  'createbooking',
  // Stay+ SaaS: everything that hangs from offers and bookings
  'mealOrders',
  'chats',
  'chatMessages',
  'ratings',
  'raffles',
  'promotions',
  'clientUsage',
  'entityUsage',
  'signedReports',
  'premiumRequests'
];

const args = process.argv.slice(2);
const confirm = args.includes('--confirm');
const wipeAll = args.includes('--all');
const includeUsers = wipeAll || args.includes('--users');
const keyArg = args.indexOf('--key');

/** Path of the service-account key file. */
function findKey() {
  const candidates = keyArg >= 0
    ? [args[keyArg + 1]]
    : ['service-account-key.json', 'service-account-key.json.json'];
  for (const c of candidates) {
    const p = path.resolve(process.cwd(), c || '');
    if (c && fs.existsSync(p)) return p;
  }
  console.error('Não encontrei a chave da conta de serviço. Use --key <caminho-do-ficheiro.json>.');
  process.exit(1);
}

/** Number of children of a node. */
function count(value) {
  return value && typeof value === 'object' ? Object.keys(value).length : 0;
}

/** Backup, then delete (only with --confirm). */
async function main() {
  const keyPath = findKey();
  // The database is the one of the project the key belongs to (test or production).
  const key = require(keyPath);
  const dbArg = args.indexOf('--db');
  const databaseURL = dbArg >= 0 ? args[dbArg + 1] : `https://${key.project_id}-default-rtdb.firebaseio.com`;
  console.log(`Projecto: ${key.project_id}`);
  initializeApp({ credential: cert(key), databaseURL });
  const db = getDatabase();
  const auth = getAuth();

  const snapshot = (await db.ref('/').get()).val() || {};
  const roles = snapshot.roles || {};
  const adminUids = new Set(Object.keys(roles).filter(uid => roles[uid] === 'admin'));

  console.log(confirm ? '\n*** MODO REAL: os registos serão apagados ***\n' : '\n(Simulação: nada é apagado. Use --confirm para apagar.)\n');

  // With --all every top-level node goes, except users/roles (handled below, admins are kept).
  const nodes = wipeAll
    ? Object.keys(snapshot).filter(n => n !== 'users' && n !== 'roles')
    : TRANSACTIONAL_NODES;
  for (const node of nodes) {
    console.log(`  ${node.padEnd(16)} ${count(snapshot[node])} registo(s) a apagar`);
  }

  let usersToDelete = [];
  if (includeUsers) {
    // Profiles in the database plus login accounts that never created a profile.
    const uids = new Set(Object.keys(snapshot.users || {}));
    let pageToken;
    do {
      const page = await auth.listUsers(1000, pageToken);
      page.users.forEach(u => uids.add(u.uid));
      pageToken = page.pageToken;
    } while (pageToken);
    usersToDelete = [...uids].filter(uid => !adminUids.has(uid));
    const withoutType = usersToDelete.filter(uid => !((snapshot.users || {})[uid] || {}).profileType).length;
    console.log(`  users            ${usersToDelete.length} utilizador(es) a apagar (${withoutType} sem tipo de perfil); ${adminUids.size} administrador(es) mantido(s)`);
  } else {
    const all = Object.keys(snapshot.users || {});
    const withoutType = all.filter(uid => !(snapshot.users[uid] || {}).profileType).length;
    console.log(`  users            mantidos (${all.length}; ${withoutType} sem tipo de perfil). Use --users para os apagar também.`);
  }

  if (!confirm) {
    console.log('\nNada foi apagado.');
    process.exit(0);
  }

  // Backup first
  const dir = path.resolve(process.cwd(), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `rtdb-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify(snapshot, null, 2));
  console.log(`\nCópia de segurança: ${file}`);

  const updates = {};
  for (const node of nodes) updates[node] = null;
  for (const uid of usersToDelete) {
    updates[`users/${uid}`] = null;
    updates[`roles/${uid}`] = null;
  }
  await db.ref('/').update(updates);
  console.log('Registos da base de dados apagados.');

  if (usersToDelete.length) {
    // Also the login accounts, so that each person registers again and chooses Guest or Host.
    for (let i = 0; i < usersToDelete.length; i += 1000) {
      const res = await auth.deleteUsers(usersToDelete.slice(i, i + 1000));
      console.log(`Contas de login apagadas: ${res.successCount} (falhas: ${res.failureCount})`);
    }
  }
  console.log('\nConcluído.');
  process.exit(0);
}

main().catch(err => {
  console.error('Erro:', err.message || err);
  process.exit(1);
});
