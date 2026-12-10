import './style.css'
import { supabase } from './supabase.js'

const SIZE = 32
const COOLDOWN_MS = 5000 // must match the interval in public.place_pixel()
const PAGE_SIZE = 1000 // PostgREST returns at most 1000 rows per request by default
const EMPTY = '#161b26'

const PALETTE = [
  { hex: '#00a95c', name: 'أخضر (العلم)' },
  { hex: '#ffd700', name: 'أصفر (العلم)' },
  { hex: '#d01c1f', name: 'أحمر (العلم)' },
  { hex: '#ffffff', name: 'أبيض' },
  { hex: '#9ca3af', name: 'رمادي' },
  { hex: '#000000', name: 'أسود' },
  { hex: '#8b4513', name: 'بني' },
  { hex: '#ff8c1a', name: 'برتقالي' },
  { hex: '#ff6fb5', name: 'وردي' },
  { hex: '#8b5cf6', name: 'بنفسجي' },
  { hex: '#2f7cf6', name: 'أزرق' },
  { hex: '#22d3ee', name: 'سماوي' },
  { hex: '#a3e635', name: 'أخضر فاتح' },
]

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
let selected = localStorage.getItem('pw-color') || PALETTE[0].hex
if (!PALETTE.some((c) => c.hex === selected)) selected = PALETTE[0].hex
// survives reloads; clamped so a changed device clock can't lock the user out
let nextAt = Math.min(Number(localStorage.getItem('pw-next')) || 0, Date.now() + COOLDOWN_MS)
let flash = null // { text, error, until }

// ---------- Drawing ----------
function setCell(x, y, color, updatedAt) {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return
  const t = Date.parse(updatedAt) || Date.now()
  const i = y * SIZE + x
  if (t < cellTime[i]) return
  cellTime[i] = t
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

function cellFromEvent(e) {
  const r = canvas.getBoundingClientRect()
  const x = Math.floor(((e.clientX - r.left) / r.width) * SIZE)
  const y = Math.floor(((e.clientY - r.top) / r.height) * SIZE)
  return x >= 0 && x < SIZE && y >= 0 && y < SIZE ? { x, y } : null
}

// ---------- Palette ----------
function renderPalette() {
  paletteEl.innerHTML = ''
  for (const c of PALETTE) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'swatch'
    b.style.background = c.hex
    b.setAttribute('role', 'radio')
    b.setAttribute('aria-label', c.name)
    b.setAttribute('aria-checked', String(c.hex === selected))
    b.title = c.name
    b.addEventListener('click', () => {
      selected = c.hex
      localStorage.setItem('pw-color', selected)
      renderPalette()
      scheduleDraw()
    })
    paletteEl.append(b)
  }
  currentEl.style.background = selected
}

// ---------- Status line + countdown ----------
function showFlash(text, error = false) {
  flash = { text, error, until: Date.now() + 1800 }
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
    statusText.textContent = flash.text
  } else if (!user) {
    statusText.textContent = 'جارٍ الاتصال…'
  } else if (remaining > 0) {
    statusText.textContent = `انتظر ${Math.ceil(remaining / 1000)} ث قبل البكسل التالي`
  } else {
    statusText.textContent = 'جاهز! اختر لونًا ثم اضغط على أي خانة'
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
  localStorage.setItem('pw-next', String(nextAt))
  tick()
}

// ---------- Online counter (Arabic plural rules) ----------
function setOnline(n) {
  let text
  if (n <= 1) text = 'أنت وحدك هنا الآن'
  else if (n === 2) text = 'شخصان يرسمان الآن'
  else if (n <= 10) text = `${n} أشخاص يرسمون الآن`
  else text = `${n} شخصًا يرسمون الآن`
  onlineText.textContent = text
}

// ---------- Placing a pixel ----------
canvas.addEventListener('click', async (e) => {
  const cell = cellFromEvent(e)
  if (!cell) return
  if (!user) return showFlash('لحظة… جارٍ الاتصال', true)
  if (busy) return
  if (Date.now() < nextAt) return showFlash('مهلًا! انتظر انتهاء العدّ التنازلي', true)

  busy = true
  const color = selected
  const { data, error } = await supabase.rpc('place_pixel', { px: cell.x, py: cell.y, pcolor: color })
  busy = false

  if (error) {
    if (error.message === 'cooldown') {
      // The server is the source of truth (e.g. another tab just painted).
      showFlash('مهلًا! يجب الانتظار 5 ثوانٍ بين كل بكسل', true)
    } else {
      console.error(error)
      showFlash('تعذّر الرسم، حاول مجددًا', true)
    }
    return
  }

  // data = next allowed time (server clock); the pixel's updated_at is 5s earlier.
  setCell(cell.x, cell.y, color, new Date(Date.parse(data) - COOLDOWN_MS).toISOString())
  startCooldown()
  showFlash('تمّ ✓')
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
      setOnline(Object.keys(channel.presenceState()).length)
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
  renderPalette()
  tick()
  try {
    user = await ensureUser()
    connectRealtime(user.id)
    await loadBoard()
    loadingEl.classList.add('hidden')
    tick()
  } catch (err) {
    console.error(err)
    loadingEl.textContent = 'تعذّر الاتصال بالخادم 😕'
    showFlash('تعذّر الاتصال، أعد تحميل الصفحة', true)
  }
}

main()
