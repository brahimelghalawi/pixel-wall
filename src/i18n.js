// Minimal i18n: one dictionary per language + t(key, params).
//
// - Strings may contain {placeholders}: t('status.cooldown', { seconds: 3 })
// - Plural strings are objects keyed by Intl.PluralRules categories
//   (zero, one, two, few, many, other) and need a `count` param.
//   Missing categories fall back to `other`.
// - Static markup is translated with data attributes:
//     <h1 data-i18n="app.title"></h1>
//     <canvas data-i18n-attr="aria-label:board.label; title:board.label">
import { readStorage, writeStorage } from './storage.js'

const STORAGE_KEY = 'pw-lang'

export const LANGS = [
  { code: 'ar', short: 'AR', name: 'العربية', dir: 'rtl' },
  { code: 'en', short: 'EN', name: 'English', dir: 'ltr' },
  { code: 'fr', short: 'FR', name: 'Français', dir: 'ltr' },
]

export const messages = {
  ar: {
    'meta.title': 'جدار البكسل',
    'meta.description': 'لوحة بكسل مشتركة يرسم عليها الجميع في الوقت الحقيقي',
    'app.title': 'جدار البكسل',
    'app.subtitle': 'لوحة مشتركة 32×32 · بكسل واحد كل 5 ثوانٍ',
    'lang.label': 'اللغة',
    'board.label': 'لوحة الرسم المشتركة، اضغط على خانة لتلوينها',
    'board.loading': 'جارٍ التحميل…',
    'board.loadFailed': 'تعذّر الاتصال بالخادم 😕',
    'palette.label': 'الألوان',
    'palette.current': 'اللون المختار: {color}',
    'online.connecting': 'جارٍ الاتصال…',
    'online.count': {
      zero: 'لا أحد يرسم الآن',
      one: 'شخص واحد يرسم الآن',
      two: 'شخصان يرسمان الآن',
      few: '{count} أشخاص يرسمون الآن',
      many: '{count} شخصًا يرسمون الآن',
      other: '{count} شخص يرسمون الآن',
    },
    'status.connecting': 'جارٍ الاتصال…',
    'status.ready': 'جاهز! اختر لونًا ثم اضغط على أي خانة',
    'status.cooldown': 'انتظر {seconds} ث قبل البكسل التالي',
    'status.placed': 'تمّ ✓',
    'status.notReady': 'لحظة… جارٍ الاتصال',
    'status.wait': 'مهلًا! انتظر انتهاء العدّ التنازلي',
    'error.cooldown': 'مهلًا! يجب الانتظار 5 ثوانٍ بين كل بكسل',
    'error.placeFailed': 'تعذّر الرسم، حاول مجددًا',
    'error.connectFailed': 'تعذّر الاتصال، أعد تحميل الصفحة',
    'color.flagGreen': 'أخضر (العلم)',
    'color.flagYellow': 'أصفر (العلم)',
    'color.flagRed': 'أحمر (العلم)',
    'color.white': 'أبيض',
    'color.gray': 'رمادي',
    'color.black': 'أسود',
    'color.brown': 'بني',
    'color.orange': 'برتقالي',
    'color.pink': 'وردي',
    'color.purple': 'بنفسجي',
    'color.blue': 'أزرق',
    'color.cyan': 'سماوي',
    'color.lime': 'أخضر فاتح',
  },

  en: {
    'meta.title': 'Pixel Wall',
    'meta.description': 'A shared pixel canvas everyone paints together in real time',
    'app.title': 'Pixel Wall',
    'app.subtitle': 'Shared 32×32 board · one pixel every 5 seconds',
    'lang.label': 'Language',
    'board.label': 'Shared drawing board, tap a cell to paint it',
    'board.loading': 'Loading…',
    'board.loadFailed': 'Could not reach the server 😕',
    'palette.label': 'Colors',
    'palette.current': 'Selected color: {color}',
    'online.connecting': 'Connecting…',
    'online.count': {
      one: '1 person drawing now',
      other: '{count} people drawing now',
    },
    'status.connecting': 'Connecting…',
    'status.ready': 'Ready! Pick a color, then tap any cell',
    'status.cooldown': 'Wait {seconds}s before your next pixel',
    'status.placed': 'Done ✓',
    'status.notReady': 'One moment… connecting',
    'status.wait': 'Hold on! Wait for the countdown to finish',
    'error.cooldown': 'Hold on! You can paint one pixel every 5 seconds',
    'error.placeFailed': 'Could not paint, please try again',
    'error.connectFailed': 'Connection failed, please reload the page',
    'color.flagGreen': 'Green (flag)',
    'color.flagYellow': 'Yellow (flag)',
    'color.flagRed': 'Red (flag)',
    'color.white': 'White',
    'color.gray': 'Gray',
    'color.black': 'Black',
    'color.brown': 'Brown',
    'color.orange': 'Orange',
    'color.pink': 'Pink',
    'color.purple': 'Purple',
    'color.blue': 'Blue',
    'color.cyan': 'Cyan',
    'color.lime': 'Lime',
  },

  // French typography: non-breaking space ( ) before ! ? : and between number and unit
  fr: {
    'meta.title': 'Mur de pixels',
    'meta.description': 'Une toile de pixels partagée que tout le monde peint ensemble en temps réel',
    'app.title': 'Mur de pixels',
    'app.subtitle': 'Toile partagée 32×32 · un pixel toutes les 5 secondes',
    'lang.label': 'Langue',
    'board.label': 'Toile de dessin partagée, touchez une case pour la colorier',
    'board.loading': 'Chargement…',
    'board.loadFailed': 'Impossible de joindre le serveur 😕',
    'palette.label': 'Couleurs',
    'palette.current': 'Couleur choisie : {color}',
    'online.connecting': 'Connexion…',
    'online.count': {
      one: '{count} personne dessine en ce moment',
      many: '{count} de personnes dessinent en ce moment',
      other: '{count} personnes dessinent en ce moment',
    },
    'status.connecting': 'Connexion…',
    'status.ready': 'Prêt ! Choisissez une couleur, puis touchez une case',
    'status.cooldown': 'Attendez {seconds} s avant le prochain pixel',
    'status.placed': 'C’est fait ✓',
    'status.notReady': 'Un instant… connexion en cours',
    'status.wait': 'Patience ! Attendez la fin du compte à rebours',
    'error.cooldown': 'Patience ! Un pixel toutes les 5 secondes',
    'error.placeFailed': 'Impossible de peindre, réessayez',
    'error.connectFailed': 'Échec de la connexion, rechargez la page',
    'color.flagGreen': 'Vert (drapeau)',
    'color.flagYellow': 'Jaune (drapeau)',
    'color.flagRed': 'Rouge (drapeau)',
    'color.white': 'Blanc',
    'color.gray': 'Gris',
    'color.black': 'Noir',
    'color.brown': 'Marron',
    'color.orange': 'Orange',
    'color.pink': 'Rose',
    'color.purple': 'Violet',
    'color.blue': 'Bleu',
    'color.cyan': 'Cyan',
    'color.lime': 'Vert clair',
  },
}

function detectLang() {
  const saved = readStorage(STORAGE_KEY)
  if (saved && messages[saved]) return saved
  const nav = (globalThis.navigator?.language || '').toLowerCase()
  if (nav.startsWith('ar')) return 'ar'
  if (nav.startsWith('fr')) return 'fr'
  return 'en'
}

let current = detectLang()
const listeners = new Set()
const pluralRules = {}

export const getLang = () => current

export function t(key, params = {}) {
  let msg = messages[current][key] ?? messages.en[key]
  if (msg == null) {
    console.warn(`[i18n] missing key "${key}"`)
    return key
  }
  if (typeof msg === 'object') {
    pluralRules[current] ??= new Intl.PluralRules(current)
    msg = msg[pluralRules[current].select(params.count)] ?? msg.other
  }
  return msg.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
}

/** Sets <html lang/dir>, the document title and translates every [data-i18n] / [data-i18n-attr] element. */
export function applyLang(root = document) {
  const { dir } = LANGS.find((l) => l.code === current)
  document.documentElement.lang = current
  document.documentElement.dir = dir
  document.title = t('meta.title')
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'))

  for (const el of root.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n)
  }
  for (const el of root.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':').map((s) => s.trim())
      if (attr && key) el.setAttribute(attr, t(key))
    }
  }
}

/** Switches language without reloading; listeners re-render the dynamic text. */
export function setLang(code) {
  if (!messages[code] || code === current) return
  current = code
  writeStorage(STORAGE_KEY, code)
  applyLang()
  for (const fn of listeners) fn(code)
}

export function onLangChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
