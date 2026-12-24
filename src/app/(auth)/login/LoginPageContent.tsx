'use client'

import { useState, useEffect } from 'react'
import { login, signup, loginWithProvider } from './actions'
import { motion, AnimatePresence } from 'framer-motion'
import { Mail, Lock, User, Chrome, ArrowRight, Loader2, AlertCircle, CheckCircle2, Calculator } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { ModeCard } from '@/components/dashboard/ModeCard'
import { useGameStore } from '@/store/gameStore'

export function LoginPageContent() {
    const [isLogin, setIsLogin] = useState(true)
    const [loading, setLoading] = useState(false)
    const [inviteCode, setInviteCode] = useState<string | null>(null)
    const searchParams = useSearchParams()
    const router = useRouter()
    const error = searchParams.get('error')
    const message = searchParams.get('message')
    const setGameMode = useGameStore((s) => s.setGameMode)

    useEffect(() => {
        const invite = searchParams.get('invite')
        if (invite) {
            setInviteCode(invite)
            setIsLogin(false)
        }
    }, [searchParams])

    const handleSubmit = async () => {
        setLoading(true)
    }

    const handleAnotadorClick = () => {
        setGameMode("analog")
        router.push("/play/setup")
    }

    return (
        <div className="min-h-screen bg-[#09090b] text-white">
            {/* Hero Section */}
            <div className="relative pt-16 pb-10 px-4 overflow-hidden">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-5xl h-full pointer-events-none">
                    <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-amber-500/10 blur-[120px] rounded-full" />
                    <div className="absolute bottom-[10%] right-[-10%] w-[40%] h-[40%] bg-emerald-500/10 blur-[120px] rounded-full" />
                </div>

                <div className="max-w-5xl mx-auto relative z-10 text-center space-y-4">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <h1 className="text-5xl md:text-7xl font-black tracking-tighter uppercase italic leading-none">
                            Generala <span className="text-amber-500 text-glow-amber">Club</span>
                        </h1>
                        <p className="mt-3 text-xs md:text-base font-bold tracking-[0.3em] text-white/40 uppercase">
                            La experiencia definitiva de dados
                        </p>
                    </motion.div>
                </div>
            </div>

            <div className="max-w-5xl mx-auto px-4 pb-20">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                    {/* Tarjeta del Anotador */}
                    <div className="lg:col-span-5 order-2 lg:order-1 flex flex-col">
                        <ModeCard
                            title="Anotador"
                            description="¿Jugás con dados físicos? Usá la app como planilla profesional sin registrarte."
                            icon={Calculator}
                            variant="gold"
                            onClick={handleAnotadorClick}
                        />
                    </div>

                    {/* Formulario de Login / Registro */}
                    <div className="lg:col-span-7 order-1 lg:order-2">
                        <motion.div
                            initial={{ opacity: 0, x: 16 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-zinc-900/50 p-8 md:p-10 shadow-2xl backdrop-blur-xl"
                        >
                            <div className="mb-8 flex rounded-2xl bg-zinc-950/50 p-1.5">
                                <button
                                    type="button"
                                    onClick={() => setIsLogin(true)}
                                    className={`flex-1 rounded-xl py-3 text-xs font-black uppercase tracking-widest transition-all ${
                                        isLogin ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20' : 'text-white/40 hover:text-white'
                                    }`}
                                >
                                    Iniciar Sesión
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsLogin(false)}
                                    className={`flex-1 rounded-xl py-3 text-xs font-black uppercase tracking-widest transition-all ${
                                        !isLogin ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20' : 'text-white/40 hover:text-white'
                                    }`}
                                >
                                    Registro
                                </button>
                            </div>

                            {error && (
                                <div className="mb-6 flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-xs font-medium text-red-400">
                                    <AlertCircle className="h-4 w-4 shrink-0" />
                                    <span>{error}</span>
                                </div>
                            )}

                            {message && (
                                <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-xs font-medium text-emerald-400">
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                    <span>{message}</span>
                                </div>
                            )}

                            <form action={isLogin ? login : signup} onSubmit={handleSubmit} className="space-y-5">
                                <AnimatePresence mode="wait">
                                    {!isLogin && (
                                        <motion.div
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                            className="space-y-2"
                                        >
                                            <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-1">Nombre de Usuario</label>
                                            <div className="relative group">
                                                <User className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/20 group-focus-within:text-amber-500 transition-colors" />
                                                <input
                                                    name="name"
                                                    type="text"
                                                    required={!isLogin}
                                                    placeholder="Tu nombre o alias"
                                                    className="w-full rounded-2xl border border-white/5 bg-zinc-950/50 py-4 pl-12 pr-4 text-sm text-white focus:border-amber-500/50 focus:outline-none focus:ring-1 focus:ring-amber-500/50 transition-all placeholder:text-white/10"
                                                />
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {inviteCode && !isLogin && (
                                    <input type="hidden" name="referred_by" value={inviteCode} />
                                )}

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-white/30 ml-1">Email</label>
                                    <div className="relative group">
                                        <Mail className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/20 group-focus-within:text-amber-500 transition-colors" />
                                        <input
                                            name="email"
                                            type="email"
                                            required
                                            placeholder="tu@email.com"
                                            className="w-full rounded-2xl border border-white/5 bg-zinc-950/50 py-4 pl-12 pr-4 text-sm text-white focus:border-amber-500/50 focus:outline-none focus:ring-1 focus:ring-amber-500/50 transition-all placeholder:text-white/10"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between px-1">
                                        <label className="text-[10px] font-black uppercase tracking-widest text-white/30">Contraseña</label>
                                        {isLogin && (
                                            <Link href="/forgot-password" title="¿La olvidaste?" className="text-[10px] font-bold uppercase tracking-widest text-amber-500/60 hover:text-amber-500 transition-colors">
                                                ¿Olvidaste tu clave?
                                            </Link>
                                        )}
                                    </div>
                                    <div className="relative group">
                                        <Lock className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/20 group-focus-within:text-amber-500 transition-colors" />
                                        <input
                                            name="password"
                                            type="password"
                                            required
                                            placeholder="••••••••"
                                            className="w-full rounded-2xl border border-white/5 bg-zinc-950/50 py-4 pl-12 pr-4 text-sm text-white focus:border-amber-500/50 focus:outline-none focus:ring-1 focus:ring-amber-500/50 transition-all placeholder:text-white/10"
                                        />
                                    </div>
                                </div>

                                <button
                                    disabled={loading}
                                    className="group relative w-full overflow-hidden rounded-2xl bg-white py-4 text-xs font-black uppercase tracking-[0.2em] text-black transition-all hover:bg-amber-500 disabled:opacity-50 mt-4"
                                >
                                    <span className="relative z-10 flex items-center justify-center gap-2">
                                        {loading ? (
                                            <Loader2 className="h-4 w-4 animate-spin text-black" />
                                        ) : (
                                            <>
                                                {isLogin ? 'Entrar al Club' : 'Registrarme'}
                                                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                            </>
                                        )}
                                    </span>
                                </button>
                            </form>

                            <div className="relative my-8">
                                <div className="absolute inset-0 flex items-center">
                                    <div className="w-full border-t border-white/5"></div>
                                </div>
                                <div className="relative flex justify-center text-[10px] font-black uppercase tracking-widest">
                                    <span className="bg-[#121214] px-4 text-white/20">O unirse con</span>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => loginWithProvider('google')}
                                className="w-full flex items-center justify-center gap-3 rounded-2xl border border-white/5 bg-zinc-950/50 py-4 text-[10px] font-black uppercase tracking-widest text-white transition-all hover:bg-white/5"
                            >
                                <Chrome className="h-5 w-5 text-amber-500" />
                                Google account
                            </button>
                        </motion.div>
                    </div>
                </div>
            </div>
        </div>
    )
}
