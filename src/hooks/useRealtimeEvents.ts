'use client'

import { useEffect, useRef } from 'react'

export interface ClientRealtimeEvent {
  table: string
  event: 'INSERT' | 'UPDATE' | 'DELETE'
  record: Record<string, any>
}

export function useRealtimeEvents(
  tables: string[],
  onEvent: (payload: ClientRealtimeEvent) => void,
  enabled = true
) {
  const handlerRef = useRef(onEvent)
  handlerRef.current = onEvent
  const tablesParam = tables.join(',')

  useEffect(() => {
    if (!enabled || !tablesParam) return

    const es = new EventSource(`/api/realtime?tables=${encodeURIComponent(tablesParam)}`)

    const listener = (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as ClientRealtimeEvent
        handlerRef.current(parsed)
      } catch {
        // ignore parse errors
      }
    }

    es.addEventListener('change', listener as EventListener)

    return () => {
      es.removeEventListener('change', listener as EventListener)
      es.close()
    }
  }, [tablesParam, enabled])
}

