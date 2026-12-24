'use client'

import { useEffect, useState } from 'react'

export function usePresence(userId?: string) {
  const [onlinePlayers, setOnlinePlayers] = useState<any[]>([])

  useEffect(() => {
    let active = true

    const syncPresence = async () => {
      try {
        const res = await fetch('/api/presence', {
          method: userId ? 'POST' : 'GET',
          cache: 'no-store',
        })
        if (!res.ok) return
        const data = await res.json()
        if (active && Array.isArray(data.players)) {
          setOnlinePlayers(data.players)
        }
      } catch {
        // ignore network errors
      }
    }

    void syncPresence()
    const timer = setInterval(syncPresence, 20000)

    return () => {
      active = false
      clearInterval(timer)
    }
  }, [userId])

  const onlineUsers: Record<string, any> = {}
  for (const p of onlinePlayers) {
    onlineUsers[p.id] = p
  }

  return {
    onlineUsers,
    onlinePlayers,
    onlineCount: onlinePlayers.length,
  }
}
