import './style.css'
import { supabase } from './supabase.js'
import { LANGS, applyLang, getLang, onLangChange, setLang, t } from './i18n.js'
import { readStorage, writeStorage } from './storage.js'

const SIZE = 32
const COOLDOWN_MS = 5000 // must match the interval in public.place_pixel()
const PAGE_SIZE = 1000 // PostgREST returns at most 1000 rows per request by default
const EMPTY = '#161b26'

// `key` points to the color's name in src/i18n.js
const PALETTE = [
  { hex: '#00a95c', key: 'color.flagGreen' },
  { hex: '#ffd700', key: 'color.flagYellow' },
  { hex: '#d01c1f', key: 'color.flagRed' },
  { hex: '#ffffff', key: 'color.white' },
  { hex: '#9ca3af', key: 'color.gray' },
  { hex: '#000000', key: 'color.black' },
  { hex: '#8b4513', key: 'color.brown' },
  { hex: '#ff8c1a', key: 'color.orange' },
  { hex: '#ff6fb5', key: 'color.pink' },
  { hex: '#8b5cf6', key: 'color.purple' },
  { hex: '#2f7cf6', key: 'color.blue' },
  { hex: '#22d3ee', key: 'color.cyan' },
  { hex: '#a3e635', key: 'color.lime' },
]

// place_pixel() does `raise exception 'cooldown'`: Postgres sends SQLSTATE P0001 (raise_exception)
// with the message 'cooldown'. That message is a server-side identifier, never translated UI text.
const isCooldownError = (error) => error?.code === 'P0001' && error.message === 'cooldown'

// ---------- DOM ----------
const canvas = document.getElementById('board')
const ctx = canvas.getContext('2d')
const boardWrap = document.querySelector('.board-wrap')
const loadingEl = document.getElementById('loading')
const statusEl = document.getElementById('status')
const statusText = document.getElementById('status-text')
const currentEl = document.getElementById('current')
const barFill = document.getElementById('bar-fill')
const paletteEl = document.getElementById('palette')
const langEl = document.getElementById('lang')
const onlineText = document.getElementById('online-text')

// ---------- State ----------
// The board lives in a tiny 32×32 off-screen canvas (1 canvas pixel = 1 cell),
// which is then scaled up with smoothing disabled → crisp "pixelated" look.
const board = document.createElement('canvas')
board.width = board.height = SIZE
const bctx = board.getContext('2d')
bctx.fillStyle = EMPTY
bctx.fillRect(0, 0, SIZE, SIZE)
const cellTime = new Float64Array(SIZE * SIZE) // updated_at per cell, so stale data never overwrites newer data

let user = null
let busy = false
let hover = null
let selected = readStorage('pw-color')
if (!PALETTE.some((c) => c.hex === selected)) selected = PALETTE[0].hex
// survives reloads; clamped so a changed device clock can't lock the user out
let nextAt = Math.min(Number(readStorage('pw-next')) || 0, Date.now() + COOLDOWN_MS)
let flash = null // { key, error, until } → translated at render time, so it follows language switches
let onlineCount = null // null until the first Presence sync
let loadingKey = 'board.loading' // null once the board is loaded

// ---------- Drawing ----------
function setCell(x, y, color, updatedAt) {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return
  const time = Date.parse(updatedAt) || Date.now()
  const i = y * SIZE + x
  if (time < cellTime[i]) return
  cellTime[i] = time
  bctx.fillStyle = color
  bctx.fillRect(x, y, 1, 1)
  scheduleDraw()
}

let drawQueued = false
function scheduleDraw() {
  if (drawQueued) return
  drawQueued = true
  requestAnimationFrame(draw)
}

function draw() {
  drawQueued = false
  const w = canvas.width
  const cell = w / SIZE
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(board, 0, 0, w, w)

  // light grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 1; i < SIZE; i++) {
    const p = Math.round(i * cell) + 0.5
    ctx.moveTo(p, 0); ctx.lineTo(p, w)
    ctx.moveTo(0, p); ctx.lineTo(w, p)
  }
  ctx.stroke()

  // hover preview (mouse only)
  if (hover) {
    const x0 = Math.round(hover.x * cell)
    const y0 = Math.round(hover.y * cell)
    const s = Math.round((hover.x + 1) * cell) - x0
    ctx.fillStyle = selected
    ctx.globalAlpha = 0.6
    ctx.fillRect(x0, y0, s, s)
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = Math.max(1, Math.round(devicePixelRatio))
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, s - 1, s - 1)
  }
}

// Keep the canvas backing store matched to its on-screen size × devicePixelRatio
new ResizeObserver(() => {
  const size = Math.round(canvas.clientWidth * devicePixelRatio)
  if (size > 0 && canvas.width !== size) {
    canvas.width = canvas.height = size
    draw()
  }
}).observe(canvas)

// Canvas coordinates come from the physical bounding box (left → right),
// so they are the same whether the page is RTL or LTR. The canvas is never mirrored.
function cellFromEvent(e) {
  const r = canvas.getBoundingClientRect()
  const x = Math.floor(((e.clientX - r.left) / r.width) * SIZE)
  const y = Math.floor(((e.clientY - r.top) / r.height) * SIZE)
  return x >= 0 && x < SIZE && y >= 0 && y < SIZE ? { x, y } : null
}

// ---------- Palette ----------
const swatches = PALETTE.map((c) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'swatch'
  b.style.background = c.hex
  b.setAttribute('role', 'radio')
  b.addEventListener('click', () => {
    selected = c.hex
    writeStorage('pw-color', selected)
    renderPalette()
    scheduleDraw()
  })
  paletteEl.append(b)
  return b
})

function renderPalette() {
  PALETTE.forEach((c, i) => {
    const name = t(c.key)
    swatches[i].setAttribute('aria-label', name)
    swatches[i].title = name
    swatches[i].setAttribute('aria-checked', String(c.hex === selected))
  })
  const current = PALETTE.find((c) => c.hex === selected)
  currentEl.style.background = selected
  currentEl.title = t('palette.current', { color: t(current.key) })
}

// ---------- Language switcher ----------
const langButtons = LANGS.map((l) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = l.short
  b.lang = l.code // screen readers pronounce each name in its own language
  b.setAttribute('aria-label', l.name)
  b.title = l.name
  b.addEventListener('click', () => setLang(l.code))
  langEl.append(b)
  return b
})

function renderLangSwitcher() {
  LANGS.forEach((l, i) => langButtons[i].setAttribute('aria-pressed', String(l.code === getLang())))
}

// ---------- Status line + countdown ----------
function showFlash(key, error = false) {
  flash = { key, error, until: Date.now() + 1800 }
  if (error) {
    statusEl.classList.remove('shake')
    void statusEl.offsetWidth // restart the animation
    statusEl.classList.add('shake')
  }
  tick()
}

let ticking = false
function tick() {
  const now = Date.now()
  const remaining = Math.max(0, nextAt - now)
  const flashing = flash && flash.until > now

  if (flashing) {
    statusText.textContent = t(flash.key)
  } else if (!user) {
    statusText.textContent = t('status.connecting')
  } else if (remaining > 0) {
    statusText.textContent = t('status.cooldown', { seconds: Math.ceil(remaining / 1000) })
  } else {
    statusText.textContent = t('status.ready')
  }
  statusEl.classList.toggle('error', Boolean(flashing && flash.error))
  boardWrap.classList.toggle('cooling', remaining > 0)
  barFill.style.transform = `scaleX(${remaining > 0 ? remaining / COOLDOWN_MS : 1})`

  if ((remaining > 0 || flashing) && !ticking) {
    ticking = true
    requestAnimationFrame(() => { ticking = false; tick() })
  }
}

function startCooldown() {
  nextAt = Date.now() + COOLDOWN_MS
  writeStorage('pw-next', String(nextAt))
  tick()
}

// ---------- Online counter ----------
function renderOnline() {
  onlineText.textContent = onlineCount == null ? t('online.connecting') : t('online.count', { count: onlineCount })
}

function renderLoading() {
  loadingEl.classList.toggle('hidden', loadingKey == null)
  if (loadingKey) loadingEl.textContent = t(loadingKey)
}

// ---------- All text (initial render + every language switch) ----------
// Only text is touched here: the board, the Realtime channel and the countdown keep running.
function renderTexts() {
  applyLang()
  renderLangSwitcher()
  renderPalette()
  renderOnline()
  renderLoading()
  tick()
}
onLangChange(renderTexts)

// ---------- Placing a pixel ----------
canvas.addEventListener('click', async (e) => {
  const cell = cellFromEvent(e)
  if (!cell) return
  if (!user) return showFlash('status.notReady', true)
  if (busy) return
  if (Date.now() < nextAt) return showFlash('status.wait', true)

  busy = true
  const color = selected
  const { data, error } = await supabase.rpc('place_pixel', { px: cell.x, py: cell.y, pcolor: color })
  busy = false

  if (error) {
    if (isCooldownError(error)) {
      // The server is the source of truth (e.g. another tab just painted).
      showFlash('error.cooldown', true)
    } else {
      console.error(error)
      showFlash('error.placeFailed', true)
    }
    return
  }

  // data = next allowed time (server clock); the pixel's updated_at is 5s earlier.
  setCell(cell.x, cell.y, color, new Date(Date.parse(data) - COOLDOWN_MS).toISOString())
  startCooldown()
  showFlash('status.placed')
})

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return
  const c = cellFromEvent(e)
  if (c?.x !== hover?.x || c?.y !== hover?.y) {
    hover = c
    scheduleDraw()
  }
})
canvas.addEventListener('pointerleave', () => { hover = null; scheduleDraw() })

// ---------- Data ----------
async function loadBoard() {
  // The board has 1024 cells but the API caps responses at 1000 rows → paginate with .range()
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('pixels')
      .select('x, y, color, updated_at')
      .order('x')
      .order('y')
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    for (const p of data) setCell(p.x, p.y, p.color, p.updated_at)
    if (data.length < PAGE_SIZE) break
  }
}

async function ensureUser() {
  const { data: { session } } = await supabase.auth.getSession()
  if (session) {
    // Check the stored session is still valid (e.g. after `supabase db reset` locally)
    const { data, error } = await supabase.auth.getUser()
    if (!error && data.user) return data.user
    await supabase.auth.signOut({ scope: 'local' })
  }
  const { data, error } = await supabase.auth.signInAnonymously()
  if (error) throw error
  return data.user
}

function connectRealtime(userId) {
  let firstSubscribe = true
  // presence key = user id → several tabs of the same visitor count as one person
  const channel = supabase.channel('pixel-wall', { config: { presence: { key: userId } } })

  channel
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pixels' }, (payload) => {
      const p = payload.new
      if (p && p.x != null) setCell(p.x, p.y, p.color, p.updated_at)
    })
    .on('presence', { event: 'sync' }, () => {
      onlineCount = Object.keys(channel.presenceState()).length
      renderOnline()
    })
    .subscribe(async (status) => {
      if (status !== 'SUBSCRIBED') return
      await channel.track({ online_at: new Date().toISOString() })
      // After a reconnect (phone asleep, Wi-Fi drop…) we may have missed changes → reload.
      if (!firstSubscribe) loadBoard().catch(console.error)
      firstSubscribe = false
    })
}

// ---------- Boot ----------
async function main() {
  renderTexts()
  try {
    user = await ensureUser()
    connectRealtime(user.id)
    await loadBoard()
    loadingKey = null
    renderLoading()
    tick()
  } catch (err) {
    console.error(err)
    loadingKey = 'board.loadFailed'
    renderLoading()
    showFlash('error.connectFailed', true)
  }
}

main()
