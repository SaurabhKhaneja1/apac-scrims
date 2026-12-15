import board from '../board.js'

const { applyBoard, boardActions, BoardError, check, clean } = board
const authActions = ['register', 'login', 'logout']
const table = '/rest/v1/scrims_board?id=eq.1'
const cookieOptions = '; Path=/; HttpOnly; Secure; SameSite=Lax'

function configuration() {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY } = process.env
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !SUPABASE_SECRET_KEY) {
    throw new Error('Missing Supabase configuration')
  }
  const url = new URL(SUPABASE_URL)
  if (url.protocol !== 'https:') throw new Error('HTTPS required')
  return { url: url.origin, publishable: SUPABASE_PUBLISHABLE_KEY, secret: SUPABASE_SECRET_KEY }
}

async function supabase(config, path, { method = 'GET', body, token, database = false } = {}) {
  const headers = { apikey: database ? config.secret : config.publishable }
  if (token) headers.Authorization = 'Bearer ' + token
  if (body) headers['Content-Type'] = 'application/json'
  if (method === 'PATCH') headers.Prefer = 'return=representation'
  const response = await fetch(config.url + path, {
    method, headers, body: JSON.stringify(body), redirect: 'error',
    cache: 'no-store', signal: AbortSignal.timeout(8000)
  })
  if (response.status >= 500 || (database && !response.ok)) {
    throw new Error('Supabase request failed with status ' + response.status)
  }
  if (response.status === 429) throw new BoardError('Too many attempts. Please try again later.')
  return response
}

async function loadBoard(config) {
  const response = await supabase(config, table + '&select=revision,data', { database: true })
  const [row] = await response.json()
  if (!row) throw new Error('Missing scrims_board seed row')
  return row
}

// A conditional update locks the matching revision in Postgres. A concurrent
// writer gets an empty array and must reapply all rules to the latest board.
async function saveBoard(config, row) {
  const response = await supabase(config, table + '&revision=eq.' + row.revision + '&select=revision', {
    method: 'PATCH', database: true,
    body: { revision: row.revision + 1, data: row.data }
  })
  return (await response.json()).length === 1
}

function setSession(headers, session) {
  for (const key of ['access_token', 'refresh_token']) {
    const token = session?.[key]
    const maxAge = token ? (key === 'access_token' ? session.expires_in : 604800) : 0
    headers.append('Set-Cookie', '__Host-apac_' + key + '=' + encodeURIComponent(token || '') +
      '; Max-Age=' + maxAge + cookieOptions)
  }
}

function readCookie(request, key) {
  const prefix = '__Host-apac_' + key + '='
  const value = request.headers.get('cookie')?.split(/;\s*/).find(part => part.startsWith(prefix))
  return value ? decodeURIComponent(value.slice(prefix.length)) : ''
}

async function existingSession(config, request, headers) {
  const token = readCookie(request, 'access_token')
  const refresh = readCookie(request, 'refresh_token')
  if (token) {
    const response = await supabase(config, '/auth/v1/user', { token })
    if (response.ok) return { access_token: token, user: await response.json() }
  }
  if (refresh) {
    const response = await supabase(config, '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', body: { refresh_token: refresh }
    })
    if (response.ok) {
      const session = await response.json()
      setSession(headers, session)
      return session
    }
  }
  if (token || refresh) setSession(headers, null)
  return null
}

async function authenticate(config, input) {
  const email = clean(input.email, 254)
  const password = input.password
  check(typeof password === 'string' && password.length >= 8 && password.length <= 128,
    'Use a password between 8 and 128 characters.')
  const signup = input.action === 'register'
  const body = { email, password }
  if (signup) {
    body.data = { captain: clean(input.name, 32) }
    const { data } = await loadBoard(config)
    check(!data.settings?.registrationPaused, 'New registrations are paused')
  }
  const path = signup ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password'
  const response = await supabase(config, path, { method: 'POST', body })
  const result = await response.json()
  if (!response.ok) {
    if (result.code === 'email_not_confirmed' || result.error_code === 'email_not_confirmed') {
      throw new BoardError('Confirm your email before signing in.')
    }
    throw new BoardError(signup ? 'Registration failed. Check your email and password or sign in.' :
      'Check your email and password.')
  }
  return result.access_token ? result : null
}

function createCaptain(data, identity) {
  check(!data.settings?.registrationPaused, 'New registrations are paused')
  const id = data.users.length
  const requested = identity.user_metadata?.captain
  const base = typeof requested === 'string' && requested.trim() ?
    requested.trim().slice(0, 32) : 'Captain ' + (id + 1)
  const names = new Set(data.users.map(user => user.name.toLowerCase()))
  let name = base
  for (let n = 2; names.has(name.toLowerCase()); n++) {
    const suffix = ' ' + n
    name = base.slice(0, 32 - suffix.length) + suffix
  }
  const user = { id, name, authId: identity.id, admin: false }
  data.users.push(user)
  data.version = (data.version || 0) + 1
  return user
}

async function runAction(config, identity, input) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await loadBoard(config)
    const { data } = row
    let user
    let created = false
    if (identity) {
      check(identity.id && identity.email && !identity.is_anonymous, 'Sign in with an email account.')
      user = data.users.find(candidate => candidate.authId === identity.id)
      if (!user && input.action === 'state') {
        user = createCaptain(data, identity)
        created = true
      }
    }
    if (input.action !== 'state') {
      check(user && input.actor === '1-' + user.id, 'Session changed. Reload and sign in again.')
    }
    const result = applyBoard(data, 1, user?.id ?? -1, input)
    if ((!created && input.action === 'state') || await saveBoard(config, row)) return result
  }
  throw new BoardError('The board is busy. Refresh and try again.')
}

export async function POST(request) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store' })
  const reply = (value, status = 200) => Response.json(value, { headers, status })
  try {
    const origin = new URL(request.url).origin
    if (request.headers.get('origin') !== origin || !origin.startsWith('https://')) {
      return reply({ error: 'Invalid site origin' }, 403)
    }
    check(request.headers.get('content-type')?.split(';')[0] === 'application/json', 'Expected JSON')
    const raw = await request.text()
    check(raw.length < 10000, 'Request too large')
    const input = JSON.parse(raw)
    check(input && (boardActions.includes(input.action) || authActions.includes(input.action)), 'Unknown action')
    const config = configuration()
    const signingIn = input.action === 'register' || input.action === 'login'
    let session
    if (signingIn) {
      session = await authenticate(config, input)
      if (!session) return reply({ confirmEmail: true })
    } else {
      session = await existingSession(config, request, headers)
    }
    if (input.action === 'logout') {
      if (session) await supabase(config, '/auth/v1/logout?scope=local', {
        method: 'POST', token: session.access_token
      })
      headers.delete('Set-Cookie')
      setSession(headers, null)
      session = null
    }
    if (session && !session.user?.id) throw new Error('Missing authenticated user')
    const action = authActions.includes(input.action) ? { action: 'state' } : input
    const result = await runAction(config, session?.user, action)
    if (signingIn) setSession(headers, session)
    return reply(result)
  } catch (error) {
    if (error instanceof BoardError) {
      if (error.message === 'Account suspended') {
        headers.delete('Set-Cookie')
        setSession(headers, null)
        return reply({ signedOut: true, error: error.message }, 403)
      }
      return reply({ error: error.message }, 400)
    }
    if (error instanceof SyntaxError) return reply({ error: 'Invalid JSON' }, 400)
    console.error('Scrims service failure', error.name, error.message)
    return reply({ error: 'Service unavailable. Try again shortly.' }, 503)
  }
}
