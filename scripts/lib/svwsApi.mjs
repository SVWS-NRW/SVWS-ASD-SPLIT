// Gemeinsame Hilfen der Testdaten-Skripte: Verbindungsdaten aus .env, REST-Aufrufe gegen /db/{schema}.

import https from 'node:https'
import http from 'node:http'
import { readFileSync } from 'node:fs'

export function fail(message) {
  console.error(`\n✖ ${message}`)
  process.exit(1)
}

function readEnv() {
  const env = {}
  let text
  try {
    text = readFileSync(new URL('../../.env', import.meta.url), 'utf8')
  } catch {
    fail('Keine .env gefunden. Bitte .env.example nach .env kopieren und ausfüllen.')
  }
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2]
  }
  return env
}

const env = readEnv()
const baseUrl = (env.VITE_SVWS_URL ?? '').replace(/\/+$/, '')
export const schema = env.VITE_SVWS_SCHEMA
if (!baseUrl || !schema || !env.VITE_SVWS_USERNAME) {
  fail('VITE_SVWS_URL, VITE_SVWS_SCHEMA und VITE_SVWS_USERNAME müssen in .env gesetzt sein.')
}
const auth = 'Basic ' + Buffer.from(`${env.VITE_SVWS_USERNAME}:${env.VITE_SVWS_PASSWORD ?? ''}`).toString('base64')

export function api(method, path, body) {
  const url = new URL(`${baseUrl}/db/${schema}${path}`)
  const transport = url.protocol === 'https:' ? https : http
  const payload = body === undefined ? undefined : JSON.stringify(body)
  return new Promise((resolve, reject) => {
    const req = transport.request(url, {
      method,
      rejectUnauthorized: false, // selbstsigniertes Zertifikat des SVWS-Servers
      headers: {
        Authorization: auth,
        Accept: 'application/json',
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    }, res => {
      let data = ''
      res.on('data', c => (data += c))
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`${method} ${url.pathname} → HTTP ${res.statusCode} ${data.slice(0, 300)}`))
          return
        }
        try {
          resolve(data ? JSON.parse(data) : null)
        } catch {
          resolve(data)
        }
      })
    })
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}
