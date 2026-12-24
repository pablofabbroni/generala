import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg'

declare global {
  // eslint-disable-next-line no-var
  var __generalaPgPool: Pool | undefined
}

export function isDatabaseConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL ||
      process.env.POSTGRES_HOST ||
      process.env.PGHOST
  )
}

export function getDatabaseConfig() {
  const sslEnabled =
    process.env.DATABASE_SSL === 'true' || process.env.PGSSLMODE === 'require'
  const ssl = sslEnabled ? { rejectUnauthorized: false } : undefined
  const max = Number(process.env.DATABASE_POOL_MAX || 10)

  if (process.env.DATABASE_URL) {
    return {
      connectionString: process.env.DATABASE_URL,
      ssl,
      max,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    }
  }

  return {
    host: process.env.POSTGRES_HOST || process.env.PGHOST || 'localhost',
    port: Number(process.env.POSTGRES_PORT || process.env.PGPORT || 5432),
    user: process.env.POSTGRES_USER || process.env.PGUSER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD || '',
    database: process.env.POSTGRES_DB || process.env.PGDATABASE || 'generala',
    ssl,
    max,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  }
}

export function getPool(): Pool {
  if (!isDatabaseConfigured()) {
    throw new Error(
      'Base de datos PostgreSQL no configurada. Definí DATABASE_URL (o POSTGRES_HOST, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB) en tus variables de entorno.'
    )
  }

  if (!globalThis.__generalaPgPool) {
    globalThis.__generalaPgPool = new Pool(getDatabaseConfig())
    globalThis.__generalaPgPool.on('error', (err) => {
      console.error('[Postgres Pool Error]:', err.message)
    })
  }

  return globalThis.__generalaPgPool
}

export async function query<T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<T>> {
  const pool = getPool()
  return pool.query<T>(text, params)
}

export async function queryOne<T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<T | null> {
  const res = await query<T>(text, params)
  return res.rows[0] ?? null
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getPool()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

