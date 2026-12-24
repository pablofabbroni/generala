import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const { Pool } = pg
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

// Load .env.local or .env automatically if variables are not already in process.env
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.join(rootDir, envFile)
  if (fs.existsSync(fullPath)) {
    const content = fs.readFileSync(fullPath, 'utf8')
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx === -1) continue
      const key = trimmed.slice(0, eqIdx).trim()
      let val = trimmed.slice(eqIdx + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (!(key in process.env)) {
        process.env[key] = val
      }
    }
  }
}

const connectionString = process.env.DATABASE_URL
const hasDiscreteVars = process.env.POSTGRES_HOST || process.env.PGHOST

if (!connectionString && !hasDiscreteVars) {
  console.error('Error: Definí DATABASE_URL (o POSTGRES_HOST / POSTGRES_USER / POSTGRES_PASSWORD / POSTGRES_DB) en tus variables de entorno o .env.local')
  process.exit(1)
}

const sslEnabled = process.env.DATABASE_SSL === 'true' || process.env.PGSSLMODE === 'require'

const pool = new Pool(
  connectionString
    ? {
        connectionString,
        ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
      }
    : {
        host: process.env.POSTGRES_HOST || process.env.PGHOST || 'localhost',
        port: Number(process.env.POSTGRES_PORT || process.env.PGPORT || 5432),
        user: process.env.POSTGRES_USER || process.env.PGUSER || 'postgres',
        password: process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD || '',
        database: process.env.POSTGRES_DB || process.env.PGDATABASE || 'generala',
        ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
      }
)

async function main() {
  const sqlPath = path.join(rootDir, 'database', 'schema.sql')
  const sql = fs.readFileSync(sqlPath, 'utf8')
  console.log('Aplicando esquema PostgreSQL desde database/schema.sql...')
  const client = await pool.connect()
  try {
    await client.query(sql)
    console.log('Migración completada exitosamente.')
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch((err) => {
  console.error('Error ejecutando migración:', err)
  process.exit(1)
})

