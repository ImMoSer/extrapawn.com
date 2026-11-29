// Built-in English fallback quotes (and full list loaded from /quotes/lichess_quotes.json)
let quotes = [
  {
    id: 1,
    author: 'Emanuel Lasker',
    text: 'When you see a good move, look for a better one.',
  },
  {
    id: 2,
    author: 'José Raúl Capablanca',
    text: 'Chess is something more than a game. It is an intellectual diversion which has certain artistic qualities and many scientific elements.',
  },
  {
    id: 3,
    author: 'Savielly Tartakower',
    text: 'Chess is a fairy tale of 1001 blunders.',
  },
  {
    id: 4,
    author: 'Bobby Fischer',
    text: "I don't believe in psychology. I believe in good moves.",
  },
  {
    id: 5,
    author: 'Mikhail Tal',
    text: 'You must take your opponent into a deep dark forest where 2+2=5, and the path leading out is only wide enough for one.',
  },
  {
    id: 6,
    author: 'Aron Nimzowitsch',
    text: 'Even the laziest king flees wildly in the face of a double check!',
  },
  {
    id: 7,
    author: 'Max Euwe',
    text: 'Strategy requires thought, tactics require observation.',
  },
  {
    id: 8,
    author: 'Garry Kasparov',
    text: 'Chess is mental torture.',
  },
]

let currentQuoteId = null

function pickRandomQuote() {
  if (!quotes || quotes.length === 0) return
  const pool =
    quotes.length > 1 && currentQuoteId !== null
      ? quotes.filter((q) => q.id !== currentQuoteId)
      : quotes
  const chosen = pool[Math.floor(Math.random() * pool.length)]
  if (!chosen) return
  currentQuoteId = chosen.id
  document.getElementById('quoteText').textContent = `"${chosen.text}"`
  document.getElementById('quoteAuthor').textContent = `- ${chosen.author} -`
}

// Localization for the Maintenance Card (Quotes always remain in English)
const i18n = {
  ru: {
    pageTitle: 'EXTRAPAWN — Техническое обслуживание',
    badge: 'PIT STOP / ТЕХРАБОТЫ',
    badgeOnline: 'СЕРВЕР В СТРОЮ',
    title: 'Батя залез под капот своей шахматной крошки',
    subtitle:
      'Проводим техническое обслуживание сервера и подкручиваем дебютные гайки. Скоро всё снова поедет — страница обновится автоматически!',
    reloadBtn: 'Машина завелась! Вернуться на сайт',
  },
  en: {
    pageTitle: 'EXTRAPAWN — Scheduled Maintenance',
    badge: 'UNDER THE HOOD / MAINTENANCE',
    badgeOnline: 'BACK ONLINE',
    title: 'Dad is under the hood of his chess machine',
    subtitle:
      'We are tuning up the engine and tightening a few opening bolts. Everything will be back on the board shortly — this page will refresh automatically!',
    reloadBtn: 'Engine is running! Return to site',
  },
  de: {
    pageTitle: 'EXTRAPAWN — Wartungsarbeiten',
    badge: 'BOXENSTOPP / WARTUNG',
    badgeOnline: 'WIEDER ONLINE',
    title: 'Papa schraubt unter der Haube seiner Schachmaschine',
    subtitle:
      'Wir führen gerade Wartungsarbeiten am Server durch und ziehen ein paar Schrauben nach. Gleich geht es weiter — die Seite aktualisiert sich automatisch!',
    reloadBtn: 'Motor läuft! Zurück zur Seite',
  },
}

let currentLang = 'ru'
let isServerBackOnline = false

function setLang(lang) {
  if (!i18n[lang]) return
  currentLang = lang
  try {
    localStorage.setItem('user-locale', lang)
  } catch {
    // Ignore storage errors in restricted browsing modes
  }

  const dict = i18n[lang]
  document.title = dict.pageTitle
  document.getElementById('statusText').textContent = isServerBackOnline
    ? dict.badgeOnline
    : dict.badge
  document.getElementById('maintTitle').textContent = dict.title
  document.getElementById('maintSubtitle').textContent = dict.subtitle
  document.getElementById('reloadBtn').textContent = dict.reloadBtn

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-lang') === lang)
  })
}

document.getElementById('quoteBox').addEventListener('click', pickRandomQuote)
document.getElementById('reloadBtn').addEventListener('click', () => {
  window.location.reload()
})
document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const lang = btn.getAttribute('data-lang')
    if (lang) setLang(lang)
  })
})

// Load full English quotes list from /quotes/lichess_quotes.json
fetch('/quotes/lichess_quotes.json')
  .then((res) => (res.ok ? res.json() : null))
  .then((data) => {
    if (Array.isArray(data) && data.length > 0) {
      quotes = data
      pickRandomQuote()
    }
  })
  .catch(() => {
    pickRandomQuote()
  })

pickRandomQuote()

// Initialize language from localStorage or browser preference
;(function initLang() {
  let saved = null
  try {
    saved = localStorage.getItem('user-locale') || localStorage.getItem('locale')
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
  if (saved && i18n[saved]) {
    setLang(saved)
  } else {
    setLang('ru')
  }
})()

// Auto-check every 10 seconds if the main frontend container is back up
setInterval(async () => {
  try {
    const res = await fetch('/?_check=' + Date.now(), {
      method: 'HEAD',
      cache: 'no-store',
    })
    // Maintenance nginx sets 'X-Maintenance-Mode: 1'.
    // When main chess-frontend starts up, that header disappears!
    if (res.ok && res.headers.get('x-maintenance-mode') !== '1') {
      isServerBackOnline = true
      const badge = document.getElementById('statusBadge')
      badge.classList.add('online')
      document.getElementById('statusText').textContent = i18n[currentLang].badgeOnline
      document.getElementById('reloadBtn').classList.add('visible')
      setTimeout(() => window.location.reload(), 1200)
    }
  } catch {
    // Still offline or switching
  }
}, 10000)
