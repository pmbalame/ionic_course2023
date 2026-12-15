// add-language-translations.js
//
// Run from your project root:
//   node add-language-translations.js
//
// What it does:
//   For each of the 20 languages, reads src/assets/i18n/{code}.json,
//   adds the 5 new keys (selectLanguage, searchLanguage, suggested,
//   noLanguagesFound, close) into the existing "auth" object, and
//   writes the file back as proper UTF-8 JSON.
//
// Safety:
//   - Uses JSON.parse/stringify, so structure/escaping is always valid.
//   - Skips a file entirely (with a warning) if it can't be found or
//     doesn't parse as JSON, rather than guessing.
//   - Does NOT overwrite any existing key with the same name, so if you
//     already manually added one of these keys, it's left untouched.

const fs = require('fs');
const path = require('path');

const i18nDir = path.join(process.cwd(), 'src', 'assets', 'i18n');

const translations = {
  en: {
    selectLanguage: 'Select language',
    searchLanguage: 'Search language',
    suggested: 'Suggested',
    noLanguagesFound: 'No languages found',
    close: 'Close'
  },
  pt: {
    selectLanguage: 'Selecionar idioma',
    searchLanguage: 'Procurar idioma',
    suggested: 'Sugeridos',
    noLanguagesFound: 'Nenhum idioma encontrado',
    close: 'Fechar'
  },
  es: {
    selectLanguage: 'Seleccionar idioma',
    searchLanguage: 'Buscar idioma',
    suggested: 'Sugeridos',
    noLanguagesFound: 'No se encontraron idiomas',
    close: 'Cerrar'
  },
  fr: {
    selectLanguage: 'Sélectionner la langue',
    searchLanguage: 'Rechercher une langue',
    suggested: 'Suggérées',
    noLanguagesFound: 'Aucune langue trouvée',
    close: 'Fermer'
  },
  de: {
    selectLanguage: 'Sprache auswählen',
    searchLanguage: 'Sprache suchen',
    suggested: 'Vorgeschlagen',
    noLanguagesFound: 'Keine Sprachen gefunden',
    close: 'Schließen'
  },
  it: {
    selectLanguage: 'Seleziona lingua',
    searchLanguage: 'Cerca lingua',
    suggested: 'Suggerite',
    noLanguagesFound: 'Nessuna lingua trovata',
    close: 'Chiudi'
  },
  nl: {
    selectLanguage: 'Taal selecteren',
    searchLanguage: 'Taal zoeken',
    suggested: 'Voorgesteld',
    noLanguagesFound: 'Geen talen gevonden',
    close: 'Sluiten'
  },
  pl: {
    selectLanguage: 'Wybierz język',
    searchLanguage: 'Szukaj języka',
    suggested: 'Sugerowane',
    noLanguagesFound: 'Nie znaleziono języków',
    close: 'Zamknij'
  },
  el: {
    selectLanguage: 'Επιλογή γλώσσας',
    searchLanguage: 'Αναζήτηση γλώσσας',
    suggested: 'Προτεινόμενες',
    noLanguagesFound: 'Δεν βρέθηκαν γλώσσες',
    close: 'Κλείσιμο'
  },
  ru: {
    selectLanguage: 'Выбрать язык',
    searchLanguage: 'Поиск языка',
    suggested: 'Рекомендуемые',
    noLanguagesFound: 'Языки не найдены',
    close: 'Закрыть'
  },
  ar: {
    selectLanguage: 'اختر اللغة',
    searchLanguage: 'بحث عن لغة',
    suggested: 'مقترحة',
    noLanguagesFound: 'لم يتم العثور على لغات',
    close: 'إغلاق'
  },
  hi: {
    selectLanguage: 'भाषा चुनें',
    searchLanguage: 'भाषा खोजें',
    suggested: 'सुझाई गई',
    noLanguagesFound: 'कोई भाषा नहीं मिली',
    close: 'बंद करें'
  },
  id: {
    selectLanguage: 'Pilih bahasa',
    searchLanguage: 'Cari bahasa',
    suggested: 'Disarankan',
    noLanguagesFound: 'Tidak ada bahasa ditemukan',
    close: 'Tutup'
  },
  fil: {
    selectLanguage: 'Pumili ng wika',
    searchLanguage: 'Maghanap ng wika',
    suggested: 'Inirerekomenda',
    noLanguagesFound: 'Walang nahanap na wika',
    close: 'Isara'
  },
  'zh-CN': {
    selectLanguage: '选择语言',
    searchLanguage: '搜索语言',
    suggested: '推荐',
    noLanguagesFound: '未找到语言',
    close: '关闭'
  },
  ja: {
    selectLanguage: '言語を選択',
    searchLanguage: '言語を検索',
    suggested: 'おすすめ',
    noLanguagesFound: '言語が見つかりません',
    close: '閉じる'
  },
  ko: {
    selectLanguage: '언어 선택',
    searchLanguage: '언어 검색',
    suggested: '추천',
    noLanguagesFound: '언어를 찾을 수 없습니다',
    close: '닫기'
  },
  sw: {
    selectLanguage: 'Chagua lugha',
    searchLanguage: 'Tafuta lugha',
    suggested: 'Zilizopendekezwa',
    noLanguagesFound: 'Hakuna lugha zilizopatikana',
    close: 'Funga'
  },
  am: {
    selectLanguage: 'ቋንቋ ይምረጡ',
    searchLanguage: 'ቋንቋ ይፈልጉ',
    suggested: 'የተጠቆሙ',
    noLanguagesFound: 'ምንም ቋንቋ አልተገኘም',
    close: 'ዝጋ'
  },
  af: {
    selectLanguage: 'Kies taal',
    searchLanguage: 'Soek taal',
    suggested: 'Voorgestel',
    noLanguagesFound: 'Geen tale gevind nie',
    close: 'Sluit'
  }
};

function stripBom(str) {
  if (str.charCodeAt(0) === 0xFEFF) {
    return str.slice(1);
  }
  return str;
}

let successCount = 0;
let skipCount = 0;

for (const [code, newKeys] of Object.entries(translations)) {
  const filePath = path.join(i18nDir, `${code}.json`);

  if (!fs.existsSync(filePath)) {
    console.log(`SKIP: ${code}.json -> file not found at ${filePath}`);
    skipCount++;
    continue;
  }

  let raw;
  try {
    raw = stripBom(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.log(`SKIP: ${code}.json -> could not read file (${err.message})`);
    skipCount++;
    continue;
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    console.log(`SKIP: ${code}.json -> not valid JSON, left untouched (${err.message})`);
    skipCount++;
    continue;
  }

  if (!data.auth || typeof data.auth !== 'object') {
    data.auth = {};
  }

  let addedAny = false;
  for (const [key, value] of Object.entries(newKeys)) {
    if (Object.prototype.hasOwnProperty.call(data.auth, key)) {
      console.log(`  (${code}.json) key "${key}" already exists, leaving as-is`);
      continue;
    }
    data.auth[key] = value;
    addedAny = true;
  }

  const output = JSON.stringify(data, null, 2) + '\n';
  fs.writeFileSync(filePath, output, 'utf8');

  if (addedAny) {
    console.log(`OK: ${code}.json updated`);
  } else {
    console.log(`OK: ${code}.json -> no new keys needed (all already present)`);
  }
  successCount++;
}

console.log('');
console.log(`Done. ${successCount} file(s) processed, ${skipCount} skipped.`);
if (skipCount > 0) {
  console.log('Review the SKIP lines above and handle those files manually.');
}
