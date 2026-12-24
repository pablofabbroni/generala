import { DoorOpen, Plus, Calendar, Users, Coins, Trophy, Trash2, Edit2, CheckCircle2, XCircle } from "lucide-react"
import { revalidatePath } from "next/cache"
import { isDatabaseConfigured, query } from "@/lib/db"

export default async function AdminRoomsPage() {
    const rooms = isDatabaseConfigured()
        ? (await query(`SELECT * FROM public.rooms ORDER BY created_at DESC`)).rows
        : []

    async function createRoom(formData: FormData) {
        'use server'
        const name = formData.get('name') as string
        const level = formData.get('level') as string
        const variant = formData.get('variant') as string
        const maxPlayers = parseInt(formData.get('max_players') as string, 10)
        const tableSize = parseInt(formData.get('table_size') as string, 10)
        const minParticipants = parseInt(formData.get('min_participants') as string, 10)
        const entryFee = parseInt(formData.get('entry_fee') as string, 10)
        const startAt = formData.get('start_at')
            ? new Date(formData.get('start_at') as string).toISOString()
            : null
        const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase()

        await query(
            `INSERT INTO public.rooms (
               name, level, variant, max_players, players_allowed,
               table_size, min_participants, entry_fee, start_at,
               invite_code, status, is_active
             )
             VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8, $9, 'waiting', true)`,
            [name, level, variant, maxPlayers, tableSize, minParticipants, entryFee, startAt, inviteCode]
        )
        revalidatePath('/admin/rooms')
    }

    async function cleanupRooms() {
        'use server'
        await query(`SELECT public.cleanup_inactive_rooms()`)
        revalidatePath('/admin/rooms')
    }

    async function toggleRoomStatus(id: string, currentStatus: boolean) {
        'use server'
        await query(`UPDATE public.rooms SET is_active = $1 WHERE id = $2`, [!currentStatus, id])
        revalidatePath('/admin/rooms')
    }

    async function deleteRoom(id: string) {
        'use server'
        await query(`DELETE FROM public.rooms WHERE id = $1`, [id])
        revalidatePath('/admin/rooms')
    }

    return (
        <div className="space-y-8">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-black text-white uppercase italic">Gestión de <span className="text-amber-500">Salas</span></h1>
                    <p className="text-sm text-white/40 font-medium uppercase tracking-widest mt-1">Crea y administra las mesas de juego</p>
                </div>

                <div className="flex gap-4">
                    <form action={cleanupRooms}>
                        <button type="submit" className="flex items-center gap-2 rounded-2xl bg-white/5 border border-white/10 px-6 py-3 text-xs font-black uppercase tracking-widest text-white/60 hover:text-white hover:bg-white/10 transition-all">
                            <Trash2 className="h-4 w-4" />
                            Limpiar Inactivas
                        </button>
                    </form>
                    <button className="flex items-center gap-2 rounded-2xl bg-amber-500 px-6 py-3 text-xs font-black uppercase tracking-widest text-black hover:bg-amber-400 transition-all">
                        <Plus className="h-4 w-4" />
                        Nueva Sala
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Formulario de Creación */}
                <div className="lg:col-span-1 rounded-3xl border border-white/5 bg-zinc-900/50 p-6 backdrop-blur-xl h-fit">
                    <h2 className="text-lg font-black text-white uppercase italic mb-6">Configurar Sala</h2>
                    <form action={createRoom} className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-white/40 ml-1">Nombre de la Sala</label>
                            <input name="name" required placeholder="Ej: Mesa VIP, Torneo Express" className="w-full rounded-xl border border-white/5 bg-zinc-950/50 p-3 text-sm text-white focus:border-amber-500/50 outline-none" />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40 ml-1">Nivel</label>
                                <select name="level" className="w-full rounded-xl border border-white/5 bg-zinc-950/50 p-3 text-sm text-white focus:border-amber-500/50 outline-none">
                                    <option value="casual">Casual</option>
                                    <option value="intermedia">Intermedia</option>
                                    <option value="alta">Alta</option>
                                    <option value="tournament">Torneo</option>
                                </select>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40 ml-1">Variante</label>
                                <select name="variant" className="w-full rounded-xl border border-white/5 bg-zinc-950/50 p-3 text-sm text-white focus:border-amber-500/50 outline-none">
                                    <option value="standard">Estándar</option>
                                    <option value="speed">Rápida</option>
                                    <option value="multi">Multi-Dados</option>
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40 ml-1">Mín. Jugadores</label>
                                <input name="min_participants" type="number" defaultValue="2" className="w-full rounded-xl border border-white/5 bg-zinc-950/50 p-3 text-sm text-white focus:border-amber-500/50 outline-none" />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40 ml-1">Tamaño Mesa</label>
                                <select name="table_size" className="w-full rounded-xl border border-white/5 bg-zinc-950/50 p-3 text-sm text-white focus:border-amber-500/50 outline-none">
                                    <option value="2">1 VS 1</option>
                                    <option value="3">Mesa de 3</option>
                                    <option value="4">Mesa de 4</option>
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40 ml-1">Jugadores Máx.</label>
                                <input name="max_players" type="number" defaultValue="4" className="w-full rounded-xl border border-white/5 bg-zinc-950/50 p-3 text-sm text-white focus:border-amber-500/50 outline-none" />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40 ml-1">Costo (Créditos)</label>
                                <input name="entry_fee" type="number" defaultValue="50" className="w-full rounded-xl border border-white/5 bg-zinc-950/50 p-3 text-sm text-white focus:border-amber-500/50 outline-none" />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-white/40 ml-1">Fecha de Comienzo (Opcional)</label>
                            <input name="start_at" type="datetime-local" className="w-full rounded-xl border border-white/5 bg-zinc-950/50 p-3 text-sm text-white focus:border-amber-500/50 outline-none" />
                        </div>

                        <button type="submit" className="w-full rounded-xl bg-white py-4 text-xs font-black uppercase tracking-widest text-black hover:bg-amber-500 transition-all">
                            Crear Sala Ahora
                        </button>
                    </form>
                </div>

                {/* Listado de Salas */}
                <div className="lg:col-span-2 space-y-4">
                    {rooms.map((room) => (
                        <div key={room.id} className="rounded-3xl border border-white/5 bg-zinc-900/50 p-6 backdrop-blur-xl flex items-center justify-between group">
                            <div className="flex items-center gap-6">
                                <div className={`p-4 rounded-2xl ${room.is_active ? 'bg-amber-500/10 text-amber-500' : 'bg-red-500/10 text-red-500'}`}>
                                    <DoorOpen className="h-6 w-6" />
                                </div>
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-lg font-black text-white uppercase italic">{room.name}</h3>
                                        <span className="rounded-lg bg-zinc-800 px-2 py-1 text-[10px] font-black uppercase text-white/40">
                                            {room.variant}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-white/20">
                                            <Trophy className="h-3 w-3" />
                                            {room.level}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-white/20">
                                            <Users className="h-3 w-3" />
                                            {room.max_players} Jugadores
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-500/60">
                                            <Coins className="h-3 w-3" />
                                            -{room.entry_fee}
                                        </div>
                                    </div>
                                    {room.start_at && (
                                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-500/60 mt-2">
                                            <Calendar className="h-3 w-3" />
                                            Comienza: {new Date(room.start_at).toLocaleString()}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <form action={async () => {
                                    'use server'
                                    await toggleRoomStatus(room.id, room.is_active)
                                }}>
                                    <button className={`p-3 rounded-xl transition-all ${room.is_active ? 'bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20' : 'bg-red-500/10 text-red-500 hover:bg-red-500/20'}`}>
                                        {room.is_active ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                                    </button>
                                </form>
                                <button className="p-3 rounded-xl bg-white/5 text-white/20 hover:text-white transition-all">
                                    <Edit2 className="h-4 w-4" />
                                </button>
                                <form action={async () => {
                                    'use server'
                                    await deleteRoom(room.id)
                                }}>
                                    <button className="p-3 rounded-xl bg-white/5 text-white/20 hover:text-red-500 transition-all">
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </form>
                            </div>
                        </div>
                    ))}

                    {rooms.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-20 rounded-3xl border border-dashed border-white/10 text-white/10">
                            <DoorOpen className="h-12 w-12 mb-4" />
                            <p className="text-sm font-bold uppercase tracking-widest">No hay salas creadas</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
