#!/usr/bin/env node
/**
 * Connects the app to the PRODUCTION Firebase project (the "prod" alias in .firebaserc).
 *
 *   node scripts/setup-prod.js            -> only shows what it would do (nothing changes)
 *   node scripts/setup-prod.js --apply    -> does it
 *
 * Options:
 *   --project <id>   production project ID (default: the "prod" alias in .firebaserc)
 *   --db <url>       database address, if it is not https://<id>-default-rtdb.firebaseio.com
 *                    (e.g. Europe: https://<id>-default-rtdb.europe-west1.firebasedatabase.app)
 *
 * What --apply does:
 *   1. Finds the web app and the Android app (com.stayplus.app) in the project,
 *      and creates them if they do not exist yet.
 *   2. Writes their settings to src/environments/environment.prod.ts and
 *      android/app/google-services.json. The old files are kept as *.bak.
 *
 * It deletes nothing in Firebase and never touches the database data.
 * Needs the Firebase CLI, logged in:  npm install -g firebase-tools && firebase login
 * See docs/PRODUCAO-FIREBASE.md for the whole setup.
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const APPLY = args.includes('--apply');
const PROD_ALIAS = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, '.firebaserc'), 'utf8')).projects.prod; } catch { return ''; }
})();
const PROJECT = opt('--project', PROD_ALIAS);
if (!PROJECT) { console.error('Indique o projecto: --project <id> (ou o alias "prod" em .firebaserc).'); process.exit(1); }
const PACKAGE = 'com.stayplus.app';
const ENV_FILE = path.join(ROOT, 'src/environments/environment.prod.ts');
const GS_FILE = path.join(ROOT, 'android/app/google-services.json');

function firebase(cmd) {
  const out = execSync(`firebase ${cmd} --project ${PROJECT} --json`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const res = JSON.parse(out);
  if (res.status !== 'success') throw new Error(res.error || out);
  return res.result;
}

function step(msg) { console.log('\n• ' + msg); }
function fail(msg) { console.error('\n✗ ' + msg + '\n'); process.exit(1); }

function findOrCreate(platform, displayName, extra = '') {
  const apps = firebase(`apps:list ${platform}`) || [];
  const found = apps.find(a => platform !== 'ANDROID' || a.packageName === PACKAGE) || null;
  if (found) {
    console.log(`  já existe: ${found.displayName || found.appId} (${found.appId})`);
    return found.appId;
  }
  if (!APPLY) {
    console.log(`  não existe: seria criada a app ${platform} "${displayName}"`);
    return null;
  }
  const created = firebase(`apps:create ${platform} "${displayName}" ${extra}`);
  console.log(`  criada: ${created.appId}`);
  return created.appId;
}

/** The web config comes as sdkConfig, or as a JS/JSON text in fileContents. */
function webConfig(appId) {
  const r = firebase(`apps:sdkconfig WEB ${appId}`);
  if (r.sdkConfig) return r.sdkConfig;
  const text = r.fileContents || '';
  try {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
  } catch { /* not JSON: the JS object form, read below */ }
  // JS object form ({ apiKey: "...", appId: "1:2:web:3" }): read each key: "value" pair.
  const cfg = {};
  for (const [, key, value] of text.matchAll(/["']?(\w+)["']?\s*:\s*["']([^"']*)["']/g)) cfg[key] = value;
  if (!cfg.apiKey || !cfg.appId) throw new Error('Não consegui ler a configuração web:\n' + text);
  return cfg;
}

function writeEnv(cfg) {
  const old = fs.readFileSync(ENV_FILE, 'utf8');
  const maps = (old.match(/googleMapsAPIKey:\s*'([^']*)'/) || [])[1] || '';
  const region = (old.match(/functionsRegion:\s*'([^']*)'/) || [])[1] || 'us-central1';
  const db = opt('--db', cfg.databaseURL || `https://${PROJECT}-default-rtdb.firebaseio.com`);
  const text = `// PRODUCTION settings (Firebase project "${PROJECT}").
// Written by scripts/setup-prod.js; see docs/PRODUCAO-FIREBASE.md.
// Used by "ng build --configuration production" (web site and the store apps).
export const environment = {
  production: true,
  googleMapsAPIKey: '${maps}',
  // Empty = the shared Stay+ app. Put an entity slug here to build a dedicated app.
  tenantSlug: '',
  firebase: {
    apiKey: '${cfg.apiKey}',
    authDomain: '${cfg.authDomain || PROJECT + '.firebaseapp.com'}',
    databaseURL: '${db}',
    projectId: '${cfg.projectId || PROJECT}',
    storageBucket: '${cfg.storageBucket || ''}',
    messagingSenderId: '${cfg.messagingSenderId || ''}',
    appId: '${cfg.appId}'
  },
  functionsRegion: '${region}',
  // Key for the sign-in REST calls: the same web API key of this project.
  firebaseAPIKey: '${cfg.apiKey}'
};
`;
  if (!fs.existsSync(ENV_FILE + '.bak')) fs.copyFileSync(ENV_FILE, ENV_FILE + '.bak');  // keeps the first (test) copy
  fs.writeFileSync(ENV_FILE, text);
  console.log(`  escrito ${path.relative(ROOT, ENV_FILE)} (base de dados: ${db})`);
}

function writeGoogleServices(appId) {
  const r = firebase(`apps:sdkconfig ANDROID ${appId}`);
  const text = r.fileContents || JSON.stringify(r, null, 2);
  const json = JSON.parse(text);
  if (json.project_info?.project_id !== PROJECT) throw new Error('google-services.json de outro projecto.');
  if (fs.existsSync(GS_FILE) && !fs.existsSync(GS_FILE + '.bak')) fs.copyFileSync(GS_FILE, GS_FILE + '.bak');
  fs.writeFileSync(GS_FILE, JSON.stringify(json, null, 2) + '\n');
  console.log(`  escrito ${path.relative(ROOT, GS_FILE)}`);
}

(function main() {
  console.log(`Stay+ produção: projecto "${PROJECT}"${APPLY ? '' : '  (simulação: nada é alterado; use --apply)'}`);

  step('Firebase CLI e sessão');
  try { execSync('firebase --version', { stdio: 'ignore' }); }
  catch { fail('Firebase CLI não encontrado. Instale: npm install -g firebase-tools  e depois: firebase login'); }
  let projects;
  try { projects = JSON.parse(execSync('firebase projects:list --json', { encoding: 'utf8' })).result || []; }
  catch { fail('Sem sessão. Corra: firebase login'); }
  if (!projects.some(p => p.projectId === PROJECT)) {
    fail(`O projecto "${PROJECT}" não existe nesta conta. Crie-o na consola Firebase (passo 1 de docs/PRODUCAO-FIREBASE.md) ` +
      `ou indique outro ID com --project <id> e actualize .firebaserc.`);
  }
  console.log('  ok');

  step('App web');
  const webId = findOrCreate('WEB', 'Stay+ Web');
  step(`App Android (${PACKAGE})`);
  const androidId = findOrCreate('ANDROID', 'Stay+ Android', `--package-name ${PACKAGE}`);

  if (!APPLY) {
    console.log(`\nNada foi alterado. Para fazer: node scripts/setup-prod.js --apply${PROJECT !== PROD_ALIAS ? ' --project ' + PROJECT : ''}`);
    return;
  }

  step('Configuração da app');
  writeEnv(webConfig(webId));
  writeGoogleServices(androidId);

  if (process.env.STAYPLUS_FINISH) return;  // finish-prod.ps1 does the next steps itself
  console.log(`
Feito. Próximos passos (docs/PRODUCAO-FIREBASE.md, passos 4 a 7):
  1. Segredos das funções:   firebase functions:secrets:set E2PAYMENTS_CLIENT_ID --project ${PROJECT}   (e os outros)
  2. Publicar:               python3 scripts/build-rules.py
                             npx ng build --configuration production
                             firebase deploy --project ${PROJECT} --only database,functions,hosting
  3. Ficar administrador:    na base de dados, roles/<o seu uid> = "admin"
  4. Entrar com Google no Android: junte a impressão SHA-1 na app Android da consola e corra de novo este script.`);
})();
