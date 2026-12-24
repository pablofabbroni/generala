'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Bell, X, Play, Gamepad2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useSound } from '@/hooks/useSound'
import { useRealtimeEvents } from '@/hooks/useRealtimeEvents'
import {
    getUnreadNotificationsAction,
    markNotificationReadAction,
} from '@/lib/actions/social'

export default function NotificationCenter() {
    const [notifications, setNotifications] = useState<any[]>([])
    const [hasSession, setHasSession] = useState(false)
    const router = useRouter()
    const { playSound } = useSound()

    useEffect(() => {
        const init = async () => {
            try {
                const meRes = await fetch('/api/auth/me', { cache: 'no-store' })
                if (!meRes.ok) return
                const me = await meRes.json()
                if (!me?.user) return
                setHasSession(true)

                const data = await getUnreadNotificationsAction()
                if (data) setNotifications(data)
            } catch {
                // ignore
            }
        }
        void init()
    }, [])

    useRealtimeEvents(
        ['notifications'],
        (payload) => {
            if (payload.event === 'INSERT' && payload.record) {
                setNotifications((prev) => {
                    if (prev.some((n) => n.id === payload.record.id)) return prev
                    return [payload.record, ...prev]
                })
                playSound('chipClink')
            }
        },
        hasSession
    )

    const handleAccept = async (notif: any) => {
        await markNotificationReadAction(notif.id)
        setNotifications((prev) => prev.filter((n) => n.id !== notif.id))

        if (notif.type === 'room_invite' && notif.payload?.room_id) {
            router.push(`/play/game/${notif.payload.room_id}`)
        } else if (notif.type === 'friend_request') {
            router.push('/friends')
        }
    }

    const handleDismiss = async (id: string) => {
        await markNotificationReadAction(id)
        setNotifications((prev) => prev.filter((n) => n.id !== id))
    }

    if (notifications.length === 0) return null

    return (
        <div className="fixed top-24 right-4 z-[100] w-full max-w-sm pointer-events-none">
            <AnimatePresence>
                {notifications.map((notif) => (
                    <motion.div
                        key={notif.id}
                        initial={{ x: 100, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={{ x: 100, opacity: 0 }}
                        className="mb-3 pointer-events-auto"
                    >
                        <div className="rounded-[2rem] border border-amber-500/30 bg-black/90 backdrop-blur-xl p-5 shadow-2xl shadow-amber-500/10">
                            <div className="flex items-start gap-4">
                                <div className="h-10 w-10 rounded-full bg-amber-500 flex items-center justify-center text-black shrink-0">
                                    {notif.type === 'room_invite' ? <Gamepad2 className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
                                </div>
                                <div className="flex-1 space-y-1">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-500">{notif.title}</p>
                                    <p className="text-xs text-white/60 font-medium leading-relaxed">{notif.message}</p>

                                    <div className="flex items-center gap-2 pt-3">
                                        <button
                                            onClick={() => handleAccept(notif)}
                                            className="flex-1 bg-white text-black text-[9px] font-black uppercase tracking-widest py-2 rounded-xl hover:bg-amber-500 transition-all flex items-center justify-center gap-2"
                                        >
                                            <Play className="h-3 w-3" />
                                            Aceptar
                                        </button>
                                        <button
                                            onClick={() => handleDismiss(notif.id)}
                                            className="p-2 bg-white/5 text-white/40 rounded-xl hover:bg-white/10 hover:text-white transition-all"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
    )
}
