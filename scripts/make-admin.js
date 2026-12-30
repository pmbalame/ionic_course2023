#!/usr/bin/env node
/**
 * Makes an existing Stay+ account an administrator (roles/<uid> = "admin").
 *
 *   node scripts/make-admin.js you@example.com            -> only shows what it would do
 *   node scripts/make-admin.js you@example.com --apply    -> does it
 *   node scripts/make-admin.js +258841234567 --apply      -> account created by phone
 *   node scripts/make-admin.js <UID> --apply              -> by the UID (Firebase → Authentication)
 *   node scripts/make-admin.js you@example.com --remove --apply   -> takes the admin role away
 *
 * Options: --project <id>  (default: the "prod" alias in .firebaserc)
 *
 * The account must exist first: sign up in the app (e-mail, Google or phone).
 * It only writes roles/<uid>; nothing else in the database is touched.
 * Needs the Firebase CLI, logged in:  npm install -g firebase-tools && firebase login
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const APPLY = args.includes('--apply');
const REMOVE = args.includes('--remove');
const who = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--project');
const PROJECT = opt('--project', (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, '.firebaserc'), 'utf8')).projects.prod; } catch { return ''; }
})());

if (!who) { console.error('Indique o e-mail, o telefone (+258...) ou o UID da conta.'); process.exit(1); }
if (!PROJECT) { console.error('Indique o projecto: --project <id>'); process.exit(1); }

// On Windows the CLI is firebase.cmd; shell:true finds it on every system.
const firebase = (...a) => execFileSync('firebase', [...a, '--project', PROJECT], { encoding: 'utf8', shell: true, stdio: ['ignore', 'pipe', 'pipe'] });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stayplus-admin-'));
try {
  console.log(`Projecto: ${PROJECT}`);
  const exportFile = path.join(tmp, 'users.json');
  firebase('auth:export', `"${exportFile}"`, '--format=json');
  const users = (JSON.parse(fs.readFileSync(exportFile, 'utf8')).users) || [];
  const key = who.toLowerCase();
  const user = users.find(u => u.localId === who || (u.email || '').toLowerCase() === key || u.phoneNumber === who);
  if (!user) {
    console.error(`\n✗ Não existe nenhuma conta "${who}" em ${PROJECT}. Crie-a primeiro na app (${users.length} contas encontradas).\n`);
    process.exit(1);
  }
  const label = user.email || user.phoneNumber || user.localId;
  const providers = (user.providerUserInfo || []).map(p => p.providerId).join(', ') || (user.phoneNumber ? 'phone' : 'password');
  console.log(`Conta: ${label}  (UID ${user.localId}, entra com: ${providers})`);

  const target = `/roles/${user.localId}`;
  if (!APPLY) {
    console.log(`\nSó a mostrar. Com --apply: ${REMOVE ? 'apagaria' : 'escreveria "admin" em'} ${target}\n`);
    process.exit(0);
  }
  if (REMOVE) {
    firebase('database:remove', target, '--force');
    console.log(`\n✓ ${label} já não é administrador.\n`);
  } else {
    const dataFile = path.join(tmp, 'role.json');
    fs.writeFileSync(dataFile, '"admin"');
    firebase('database:set', target, `"${dataFile}"`, '--force');
    console.log(`\n✓ ${label} é agora administrador. Saia e entre de novo na app; o painel está em https://stayinplus.com/admin\n`);
  }
} catch (err) {
  console.error('\n✗ ' + ((err.stderr || '').toString().trim() || err.message) + '\n');
  process.exit(1);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
