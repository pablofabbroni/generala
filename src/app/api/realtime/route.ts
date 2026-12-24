import { subscribeRealtime, type RealtimePayload } from '@/lib/realtime/bus'
import { getSession } from '@/lib/auth/server'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: Request) {
  const session = await getSession()
  const { searchParams } = new URL(request.url)
  const tablesFilter = searchParams.get('tables')?.split(',').filter(Boolean) ?? null

  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    start(controller) {
      let closed = false

      const send = (event: string, data: unknown) => {
        if (closed) return
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          )
        } catch {
          closed = true
        }
      }

      send('connected', { ok: true })

      const unsubscribe = subscribeRealtime((payload: RealtimePayload) => {
        if (tablesFilter && !tablesFilter.includes(payload.table)) return

        // Filtrar notificaciones privadas solo para el receptor autenticado
        if (payload.table === 'notifications') {
          if (!session || payload.record?.receiver_id !== session.userId) {
            return
          }
        }

        send('change', payload)
      })

      const keepAlive = setInterval(() => {
        send('ping', { t: Date.now() })
      }, 25000)

      request.signal.addEventListener('abort', () => {
        closed = true
        clearInterval(keepAlive)
        unsubscribe()
        try {
          controller.close()
        } catch {
          // ignore
        }
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}

