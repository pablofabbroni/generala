import { EventEmitter } from 'node:events'
import { Client } from 'pg'
import { getDatabaseConfig, isDatabaseConfigured } from '@/lib/db'

export interface RealtimePayload {
  table: string
  event: 'INSERT' | 'UPDATE' | 'DELETE'
  record: Record<string, any>
}

interface RealtimeBusState {
  emitter: EventEmitter
  client: Client | null
  connecting: boolean
  reconnectTimer: ReturnType<typeof setTimeout> | null
}

declare global {
  // eslint-disable-next-line no-var
  var __generalaRealtimeBus: RealtimeBusState | undefined
}

function getState(): RealtimeBusState {
  if (!globalThis.__generalaRealtimeBus) {
    const emitter = new EventEmitter()
    emitter.setMaxListeners(500)
    globalThis.__generalaRealtimeBus = {
      emitter,
      client: null,
      connecting: false,
      reconnectTimer: null,
    }
  }
  return globalThis.__generalaRealtimeBus
}

async function ensureListening() {
  const state = getState()
  if (state.client || state.connecting || !isDatabaseConfigured()) return

  state.connecting = true
  try {
    const cfg = getDatabaseConfig()
    const client = new Client(
      'connectionString' in cfg
        ? { connectionString: cfg.connectionString, ssl: cfg.ssl }
        : {
            host: cfg.host,
            port: cfg.port,
            user: cfg.user,
            password: cfg.password,
            database: cfg.database,
            ssl: cfg.ssl,
          }
    )

    client.on('notification', (msg) => {
      if (msg.channel === 'generala_events' && msg.payload) {
        try {
          const parsed = JSON.parse(msg.payload) as RealtimePayload
          state.emitter.emit('event', parsed)
        } catch {
          // ignore malformed payload
        }
      }
    })

    const scheduleReconnect = () => {
      state.client = null
      if (state.emitter.listenerCount('event') > 0 && !state.reconnectTimer) {
        state.reconnectTimer = setTimeout(() => {
          state.reconnectTimer = null
          void ensureListening()
        }, 5000)
      }
    }

    client.on('error', (err) => {
      console.error('[Postgres LISTEN Error]:', err.message)
      try {
        void client.end()
      } catch {
        // ignore
      }
      scheduleReconnect()
    })

    client.on('end', scheduleReconnect)

    await client.connect()
    await client.query('LISTEN generala_events')
    state.client = client
  } catch (err: any) {
    console.error('[Postgres LISTEN Connect Failed]:', err?.message || err)
    state.client = null
  } finally {
    state.connecting = false
  }
}

export function subscribeRealtime(
  listener: (payload: RealtimePayload) => void
): () => void {
  const state = getState()
  state.emitter.on('event', listener)
  void ensureListening()

  return () => {
    state.emitter.off('event', listener)
  }
}

