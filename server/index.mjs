// Optional, single-host private backup service. The static PWA has no dependency on it.
import { createServer } from 'node:http'
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { mkdir, stat, unlink, readFile } from 'node:fs/promises'
import { createReadStream, createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { resolve, extname } from 'node:path'
import { spawn } from 'node:child_process'
import pg from 'pg'
const {
  DATABASE_URL,
  VOXA_INVITE,
  PORT = '4174',
  ORIGIN = 'http://127.0.0.1:' + PORT,
} = process.env
if (!DATABASE_URL || !VOXA_INVITE || VOXA_INVITE.length < 16)
  throw Error(
    'Set DATABASE_URL and a private VOXA_INVITE of at least 16 characters',
  )
const store = resolve('data/objects')
await mkdir(store, { recursive: true, mode: 0o700 })
const pool = new pg.Pool({ connectionString: DATABASE_URL })
const query = async (sql, args = []) => (await pool.query(sql, args)).rows
await pool.query(
  await readFile(new URL('./schema.sql', import.meta.url), 'utf8'),
)
const sessionCookie = (id, ttl = 604800) =>
  'voxa_session=' +
  id +
  '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
  ttl +
  (ORIGIN.startsWith('https:') ? '; Secure' : '')
const types = {
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.css': 'text/css',
  '.html': 'text/html',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain',
}
const rates = new Map()
const hash = promisify(scrypt)
const file = (id) => resolve(store, id)
async function body(req) {
  const chunks = []
  let n = 0
  for await (const c of req) {
    n += c.length
    if (n > 2e6) throw Error('Too large')
    chunks.push(c)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
}
const sendFile = async (res, path, type) => {
  const { size } = await stat(path)
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': size })
  await pipeline(createReadStream(path), res)
}
createServer(async (req, res) => {
  const json = (status, data = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(data))
  }
  const method = req.method,
    path = new URL(req.url, ORIGIN).pathname
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  try {
    if (!path.startsWith('/api/')) {
      const name = path === '/' ? '/index.html' : path
      if (
        method !== 'GET' ||
        !/^\/[a-zA-Z0-9._/-]+$/.test(name) ||
        name.includes('..') ||
        !types[extname(name)]
      )
        return json(404)
      return await sendFile(
        res,
        resolve('dist', '.' + name),
        types[extname(name)],
      )
    }
    res.setHeader('Cache-Control', 'no-store')
    if (
      req.headers['x-voxa'] !== '1' ||
      (method !== 'GET' && req.headers.origin !== ORIGIN)
    )
      return json(403)
    const sid =
      req.headers.cookie?.match(/(?:^|; )voxa_session=([a-f0-9]{64})/)?.[1] ||
      ''
    if (method === 'POST' && ['/api/signup', '/api/login'].includes(path)) {
      const key = req.socket.remoteAddress
      const now = Date.now()
      const hits = (rates.get(key) || []).filter((d) => now - d < 60000)
      if (hits.length >= 15)
        return json(429, { error: 'Too many attempts. Try in one minute.' })
      rates.set(key, [...hits, now])
      const { name, password, invite } = await body(req)
      if (
        typeof name !== 'string' ||
        !/^[a-z0-9_-]{3,40}$/i.test(name) ||
        typeof password !== 'string' ||
        password.length < 12 ||
        password.length > 200
      )
        return json(400, {
          error:
            'Use a 3–40 character username and a password of at least 12 characters.',
        })
      const username = name.toLowerCase()
      if (path === '/api/signup') {
        if (invite !== VOXA_INVITE)
          return json(403, { error: 'Invalid invitation.' })
        const salt = randomBytes(16).toString('hex')
        const made = await query(
          'INSERT INTO voxa_users(name,salt,digest) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING name',
          [username, salt, await hash(password, salt, 64)],
        )
        if (!made.length) return json(409, { error: 'Username unavailable.' })
      }
      const [user] = await query('SELECT * FROM voxa_users WHERE name=$1', [
        username,
      ])
      const digest = await hash(password, user?.salt || 'no-user', 64)
      if (!user || !timingSafeEqual(digest, user.digest))
        return json(401, { error: 'Invalid username or password.' })
      const token = randomBytes(32).toString('hex')
      await query('INSERT INTO voxa_sessions(token,owner) VALUES ($1,$2)', [
        token,
        user.id,
      ])
      res.setHeader('Set-Cookie', sessionCookie(token))
      return json(200, { name: username })
    }
    const [user] = await query(
      'SELECT u.id,u.name FROM voxa_sessions s JOIN voxa_users u ON u.id=s.owner WHERE s.token=$1 AND s.expires>now()',
      [sid],
    )
    if (path === '/api/session' && method === 'GET')
      return json(200, { service: 'voxa', name: user?.name })
    if (!user) return json(401, { error: 'Sign in again.' })
    if (path === '/api/logout' && method === 'POST') {
      await query('DELETE FROM voxa_sessions WHERE token=$1', [sid])
      res.setHeader('Set-Cookie', sessionCookie('', 0))
      return json(200)
    }
    if (path === '/api/objects') {
      if (method === 'GET')
        return json(
          200,
          await query(
            'SELECT id,meta,status FROM voxa_objects WHERE owner=$1 ORDER BY created DESC',
            [user.id],
          ),
        )
      if (method === 'POST') {
        const meta = await body(req)
        if (
          typeof meta.title !== 'string' ||
          typeof meta.transcript !== 'string' ||
          typeof meta.type !== 'string' ||
          !/^audio\/[a-z0-9.+-]+(?:;[ a-z0-9_=.,-]+)?$/i.test(meta.type) ||
          !Number.isSafeInteger(meta.size) ||
          meta.size < 1 ||
          meta.size > 512e6
        )
          return json(400)
        const id = randomUUID()
        await query(
          "INSERT INTO voxa_objects(id,owner,meta,status) VALUES ($1,$2,$3,'uploading')",
          [id, user.id, meta],
        )
        return json(201, { id })
      }
    }
    const m = path.match(/^\/api\/objects\/([a-f0-9-]{36})(\/transcribe)?$/)
    if (!m) return json(404)
    const [o] = await query(
      'SELECT * FROM voxa_objects WHERE id=$1 AND owner=$2',
      [m[1], user.id],
    )
    if (!o) return json(404)
    if (
      method === 'PUT' &&
      o.status === 'uploading' &&
      Number(req.headers['content-length']) === o.meta.size
    ) {
      await pipeline(
        req,
        createWriteStream(file(o.id), { flags: 'wx', mode: 0o600 }),
      )
      await query("UPDATE voxa_objects SET status='saved' WHERE id=$1", [o.id])
      return json(200)
    }
    if (method === 'GET' && o.status !== 'uploading')
      return await sendFile(res, file(o.id), o.meta.type)
    if (method === 'DELETE') {
      await unlink(file(o.id)).catch((e) => {
        if (e.code !== 'ENOENT') throw e
      })
      await query('DELETE FROM voxa_objects WHERE id=$1', [o.id])
      return json(200)
    }
    if (method === 'POST' && m[2] && ['saved', 'failed'].includes(o.status)) {
      await query("UPDATE voxa_objects SET status='queued' WHERE id=$1", [o.id])
      return json(202)
    }
    json(409)
  } catch (err) {
    if (!res.headersSent)
      json(err.code === 'ENOENT' ? 404 : 400, {
        error: 'Request failed. Check the server and file format.',
      })
    else res.destroy()
  }
}).listen(Number(PORT), '127.0.0.1', () =>
  console.log('Voxa listening at ' + ORIGIN),
)
// One bounded local worker. Jobs survive application restarts.
await query("UPDATE voxa_objects SET status='queued' WHERE status='running'")
let busy = false
setInterval(async () => {
  if (busy) return
  busy = true
  try {
    const [o] = await query(
      "UPDATE voxa_objects SET status='running' WHERE id=(SELECT id FROM voxa_objects WHERE status='queued' ORDER BY created FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *",
    )
    if (!o) return
    const text = await new Promise((resolve) => {
      const child = spawn(
        process.env.VOXA_PYTHON || 'python3',
        ['server/transcribe.py', file(o.id)],
        { timeout: 14400000 },
      )
      let output = ''
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (s) => {
        output += s
        if (output.length > 2000000) child.kill()
      })
      child.stderr.resume()
      child.on('error', () => resolve(''))
      child.on('close', (code) => resolve(code === 0 ? output.trim() : ''))
    })
    if (text)
      await query(
        "UPDATE voxa_objects SET status='saved',meta=$2 WHERE id=$1",
        [
          o.id,
          {
            ...o.meta,
            transcript: text,
            original: o.meta.original || text,
            partial: false,
          },
        ],
      )
    else
      await query("UPDATE voxa_objects SET status='failed' WHERE id=$1", [o.id])
  } catch {
    console.error('Job processor unavailable. Check PostgreSQL.')
  } finally {
    busy = false
  }
}, 2000)
