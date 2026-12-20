import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import http from 'node:http'
import https from 'node:https'

function removeModuleType(): Plugin {
  return {
    name: 'remove-module-type',
    apply: 'build',
    transformIndexHtml(html) {
      return html
        .replace(/<script type="module"/g, '<script defer')
        .replace(/ crossorigin/g, '')
    },
  }
}

function dynamicProxy(): Plugin {
  return {
    name: 'dynamic-proxy',
    configureServer(server) {
      server.middlewares.use('/svws-proxy', (req, res, next) => {
        const targetBase = req.headers['x-proxy-target'] as string | undefined
        if (!targetBase) return next()

        const targetUrl = new URL(req.url ?? '/', targetBase)
        const headers: Record<string, string | string[]> = {}
        for (const [k, v] of Object.entries(req.headers)) {
          if (k === 'x-proxy-target' || k === 'host') continue
          if (v !== undefined) headers[k] = v as string | string[]
        }
        headers['host'] = targetUrl.host

        const options = {
          hostname: targetUrl.hostname,
          port: targetUrl.port || (targetUrl.protocol === 'https:' ? '443' : '80'),
          path: targetUrl.pathname + targetUrl.search,
          method: req.method,
          headers,
          rejectUnauthorized: false,
        }

        const transport = targetUrl.protocol === 'https:' ? https : http
        const proxyReq = transport.request(options, (proxyRes) => {
          res.writeHead(proxyRes.statusCode!, proxyRes.headers as Record<string, string | string[]>)
          proxyRes.pipe(res)
        })
        proxyReq.on('error', () => { res.writeHead(502); res.end('Proxy error') })
        req.pipe(proxyReq)
      })
    },
  }
}

function schemaListProxy(): Plugin {
  const readBody = (req: http.IncomingMessage): Promise<string> => new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
  const sendJson = (res: http.ServerResponse, status: number, payload: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(payload))
  }

  return {
    name: 'schema-list-proxy',
    configureServer(server) {
      // Ruft {baseUrl}/config/db/schemata (ohne Anmeldung) serverseitig ab.
      server.middlewares.use('/api/svws/schemas', async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Nur POST wird unterstützt.' })
          return
        }
        let target: URL
        let trustSelfSigned = false
        try {
          const body = JSON.parse(await readBody(req)) as { baseUrl?: unknown, trustSelfSigned?: unknown }
          if (typeof body.baseUrl !== 'string') throw new Error('baseUrl')
          trustSelfSigned = body.trustSelfSigned === true
          target = new URL(`${body.baseUrl.trim().replace(/\/+$/, '')}/config/db/schemata`)
          if (target.protocol !== 'http:' && target.protocol !== 'https:') throw new Error('protocol')
        } catch {
          sendJson(res, 400, { error: 'Ungültige Parameter.' })
          return
        }

        const isHttps = target.protocol === 'https:'
        const upstreamReq = (isHttps ? https : http).request({
          hostname: target.hostname,
          port: target.port || (isHttps ? '443' : '80'),
          path: target.pathname + target.search,
          method: 'GET',
          headers: { Accept: 'application/json' },
          rejectUnauthorized: isHttps ? !trustSelfSigned : undefined,
          timeout: 5000,
        }, (upstream) => {
          const chunks: Buffer[] = []
          upstream.on('data', chunk => chunks.push(chunk))
          upstream.on('end', () => {
            const status = upstream.statusCode ?? 502
            if (status >= 200 && status < 300) {
              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
              res.end(Buffer.concat(chunks))
            } else {
              sendJson(res, status, { error: `Schema-Liste nicht verfügbar (${status}).` })
            }
          })
        })
        upstreamReq.on('timeout', () => upstreamReq.destroy(new Error('Zeitüberschreitung')))
        upstreamReq.on('error', (error) => {
          if (!res.headersSent) sendJson(res, 502, { error: error.message || 'Server nicht erreichbar.' })
        })
        upstreamReq.end()
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), removeModuleType(), dynamicProxy(), schemaListProxy()],
  base: './',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rollupOptions: {
      output: {
        format: 'iife',
      },
    },
  },
  test: {
    environment: 'node',
  },
})
