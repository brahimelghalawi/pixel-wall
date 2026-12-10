// Backend smoke test against the LOCAL Supabase stack.
// Run: npm run test:db   (needs `npx supabase start` and .env.local)
import { createClient } from '@supabase/supabase-js'
import assert from 'node:assert/strict'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw new Error('Missing env vars: run with `node --env-file=.env.local ...`')

const newClient = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const ok = (msg) => console.log(`  ✓ ${msg}`)

// 1) anonymous sign-in
const client = newClient()
const { data: auth, error: authErr } = await client.auth.signInAnonymously()
assert.ifError(authErr)
assert.ok(auth.user.is_anonymous)
ok(`signed in anonymously as ${auth.user.id}`)

// 2) first place_pixel succeeds (uppercase color gets lowercased)
const x = Math.floor(Math.random() * 32)
const y = Math.floor(Math.random() * 32)
const first = await client.rpc('place_pixel', { px: x, py: y, pcolor: '#00A95C' })
assert.ifError(first.error)
assert.ok(!Number.isNaN(Date.parse(first.data)), 'returns the next allowed time')
ok(`first place_pixel(${x}, ${y}) succeeded, next allowed at ${first.data}`)

const { data: row } = await client.from('pixels').select('color, updated_by').eq('x', x).eq('y', y).single()
assert.equal(row.color, '#00a95c')
assert.equal(row.updated_by, auth.user.id)
ok('pixel is readable, color lowercased, updated_by set')

// 3) immediate second call is rejected by the cooldown
const second = await client.rpc('place_pixel', { px: x, py: y, pcolor: '#d01c1f' })
// The frontend (isCooldownError in src/main.js) relies on exactly this code + identifier.
assert.equal(second.error?.code, 'P0001')
assert.equal(second.error?.message, 'cooldown')
ok("second place_pixel rejected with P0001 'cooldown'")

// 4) direct writes are blocked by RLS (no insert/update policies)
const insert = await client.from('pixels').insert({ x: 0, y: 0, color: '#ffffff' })
assert.ok(insert.error, 'direct insert must fail')
assert.equal(insert.error.code, '42501') // insufficient_privilege / RLS violation
ok(`direct insert rejected by RLS (${insert.error.message})`)

const cd = await client.from('cooldowns').select('*')
assert.equal(cd.data?.length ?? 0, 0)
ok('cooldowns table is not readable from the API')

// 5) not signed in → cannot call the RPC at all
const anonCall = await newClient().rpc('place_pixel', { px: 1, py: 1, pcolor: '#ffffff' })
assert.ok(anonCall.error, 'anon role must not execute place_pixel')
ok(`anon (not signed in) rejected (${anonCall.error.code})`)

// 6) race safety: 5 parallel calls from a fresh user → exactly 1 succeeds
const racer = newClient()
assert.ifError((await racer.auth.signInAnonymously()).error)
const results = await Promise.all(
  Array.from({ length: 5 }, (_, i) => racer.rpc('place_pixel', { px: i, py: 31, pcolor: '#ffd700' })),
)
const wins = results.filter((r) => !r.error).length
assert.equal(wins, 1, `expected exactly 1 success, got ${wins}`)
assert.ok(results.filter((r) => r.error).every((r) => r.error.message === 'cooldown'))
ok('5 concurrent calls → exactly 1 success, 4 cooldown errors')

console.log('\nAll checks passed.')
