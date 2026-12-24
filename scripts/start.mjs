import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const { Pool } = pg
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

async function runMigrationsIfConfigured() {
  const connectionString = process.env.DATABASE_URL
  const hasDiscreteVars = process.env.POSTGRES_HOST || process.env.PGHOST

  if (!connectionString && !hasDiscreteVars) {
    console.warn('[Startup] DATABASE_URL no configurada aún; omitiendo migración automática.')
    return
  }

  const sqlPath = path.join(rootDir, 'database', 'schema.sql')
  if (!fs.existsSync(sqlPath)) {
    console.warn('[Startup] No se encontró database/schema.sql; omitiendo migración.')
    return
  }

  const sql = fs.readFileSync(sqlPath, 'utf8')
  const sslEnabled = process.env.DATABASE_SSL === 'true' || process.env.PGSSLMODE === 'require'

  const config = connectionString
    ? {
        connectionString,
        ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
        connectionTimeoutMillis: 5000,
      }
    : {
        host: process.env.POSTGRES_HOST || process.env.PGHOST || 'localhost',
        port: Number(process.env.POSTGRES_PORT || process.env.PGPORT || 5432),
        user: process.env.POSTGRES_USER || process.env.PGUSER || 'postgres',
        password: process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD || '',
        database: process.env.POSTGRES_DB || process.env.PGDATABASE || 'generala',
        ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
        connectionTimeoutMillis: 5000,
      }

  const maxRetries = 5
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const pool = new Pool(config)
    try {
      const client = await pool.connect()
      try {
        await client.query(sql)
        console.log('[Startup] Esquema PostgreSQL verificado/actualizado correctamente.')
      } finally {
        client.release()
      }
      await pool.end()
      return
    } catch (err) {
      await pool.end().catch(() => {})
      console.error(`[Startup] Intento ${attempt}/${maxRetries} de migración falló:`, err.message || err)
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 3000))
      }
    }
  }
}

async function main() {
  await runMigrationsIfConfigured()

  const host = process.env.HOSTNAME || '0.0.0.0'
  const port = String(process.env.PORT || 3000)
  const nextBin = path.join(rootDir, 'node_modules', 'next', 'dist', 'bin', 'next')

  console.log(`[Startup] Iniciando Next.js en http://${host}:${port} ...`)
  const child = spawn(process.execPath, [nextBin, 'start', '-H', host, '-p', port], {
    cwd: rootDir,
    stdio: 'inherit',
    env: process.env,
  })

  const forwardSignal = (sig) => {
    if (!child.killed) child.kill(sig)
  }
  process.on('SIGTERM', () => forwardSignal('SIGTERM'))
  process.on('SIGINT', () => forwardSignal('SIGINT'))

  child.on('exit', (code) => {
    process.exit(code ?? 0)
  })
}

main().catch((err) => {
  console.error('[Startup] Error fatal:', err)
  process.exit(1)
})

