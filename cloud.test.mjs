import assert from 'node:assert/strict'
import test from 'node:test'
import { POST } from './api/scrims.mjs'

const site = 'https://scrims.example'
const project = 'https://project.supabase.co'

test('hosted identity, booking concurrency and authorization', async t => {
  process.env.SUPABASE_URL = project
  process.env.SUPABASE_PUBLISHABLE_KEY = 'publishable'
  process.env.SUPABASE_SECRET_KEY = 'private'
  let row = { revision: 0, data: { users: [], teams: [], posts: [], requests: [] } }
  const session = name => ({
    access_token: name, refresh_token: name + '-refresh', expires_in: 3600,
    user: { id: name, email: name + '@example.com', user_metadata: { captain: name, admin: true } }
  })
  let conflicts = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, searchParams, origin } = new URL(url)
    assert.equal(origin, project)
    const body = options.body && JSON.parse(options.body)
    if (pathname === '/rest/v1/scrims_board') {
      assert.equal(options.headers.apikey, 'private')
      assert.equal(options.headers.Authorization, undefined)
      if (options.method === 'GET') return Response.json([row])
      assert.equal(options.method, 'PATCH')
      if (searchParams.get('revision') !== 'eq.' + row.revision) {
        conflicts++
        return Response.json([])
      }
      row = body
      return Response.json([{ revision: row.revision }])
    }
    assert.equal(options.headers.apikey, 'publishable')
    if (pathname === '/auth/v1/signup') return Response.json({ id: 'unverified' })
    if (pathname === '/auth/v1/token') {
      if (body.refresh_token) return Response.json(session(body.refresh_token.split('-')[0]))
      return Response.json(session(body.email.split('@')[0]))
    }
    if (pathname === '/auth/v1/user') {
      const token = options.headers.Authorization.slice(7)
      return token === 'expired' ? new Response(null, { status: 401 }) : Response.json(session(token).user)
    }
    assert.equal(pathname, '/auth/v1/logout')
    return new Response(null, { status: 204 })
  })

  async function request(body, cookie = '', origin = site) {
    const response = await POST(new Request(site + '/api/scrims', {
      method: 'POST', headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }))
    const result = await response.json()
    assert(!JSON.stringify(result).includes('authId'))
    return { ...result, cookies: response.headers.getSetCookie(), status: response.status }
  }
  const credentials = { name: 'Ace', email: 'Ace@example.com', password: 'sample-only' }
  assert.equal((await request({ action: 'state' })).user, undefined)
  assert.equal((await request({ action: 'state' }, '', 'https://other.example')).status, 403)
  assert.equal((await request({ action: 'demo', id: 0 })).status, 400)
  assert((await request({ action: 'register', ...credentials })).confirmEmail)
  assert.equal(row.data.users.length, 0)

  async function login(name) {
    const account = await request({ action: 'login', ...credentials, email: name + '@example.com' })
    assert.equal(account.user.admin, false)
    assert.equal(account.cookies.length, 2)
    assert(account.cookies.every(cookie => cookie.includes('HttpOnly; Secure')))
    const cookie = account.cookies.map(c => c.split(';')[0]).join('; ')
    return (action, data = {}) => request({ actor: account.actor, action, ...data }, cookie)
  }
  const host = await login('Host')
  const away = await login('Away')
  const rival = await login('Rival')
  assert.equal((await away('state')).management, undefined)
  assert((await away('promote', { id: 1, version: 3 })).error)
  assert((await away('team', { actor: '1-0' })).error)
  row.data.users[0].admin = true
  for (const [id, call] of [host, away, rival].entries()) {
    const roster = await call('team', { name: 'Team ' + id, players: 'a,b,c', country: 'India',
      proof: 'test', contact: 'demo' + id, apac: 'on' })
    assert.equal(roster.me.status, 'Pending')
    const { management } = await host('state')
    const review = await host('review', { team: id, approve: true, tier: 'A', version: management.version })
    assert.equal(review.teams[id].status, 'Verified')
  }
  const update = { team: 1, previous: 'a,b,c', current: 'a,b,c', players: 'a,b,New Player' }
  assert((await rival('roster', update)).error)
  assert((await away('roster', {...update,players:'a,A,c'})).error)
  assert.equal((await away('roster', update)).me.proposedPlayers, update.players)
  assert.equal((await rival('state')).teams[1].players, 'a,b,c')
  assert.equal((await rival('state')).teams[1].proposedPlayers, undefined)
  assert.equal((await request({action:'state'})).teams[1].players, undefined)
  const version = (await host('state')).management.version
  await host('review', {team:1,approve:true,tier:'U',version})
  const changed = (await rival('state')).teams[1]
  assert.equal(changed.players, update.players)
  assert.equal(changed.tier, 'A')
  assert((await away('roster', update)).error)
  await host('post', { start: Date.now() + 3600000, duration: 60, level: 'Open', server: 'ASM' })
  const requests = await Promise.all([away('request', { post: 0 }), rival('request', { post: 0 })])
  assert(requests.every(result => result.status === 200))
  assert(conflicts > 0)
  const results = await Promise.all([host('accept', { request: 0 }), host('accept', { request: 1 })])
  assert.deepEqual(results.map(r => r.status).sort(), [200, 400])
  assert.equal(row.data.requests.filter(r => r.status === 'Accepted').length, 1)
  const renewed = await request({ action: 'state' },
    '__Host-apac_access_token=expired; __Host-apac_refresh_token=Away-refresh')
  assert.equal(renewed.user.name, 'Away')
  assert.equal(renewed.cookies.length, 2)
  const logout = await host('logout')
  assert.equal(logout.user, undefined)
  assert(logout.cookies.every(cookie => cookie.includes('Max-Age=0')))
})
