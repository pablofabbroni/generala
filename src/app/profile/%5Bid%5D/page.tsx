import { notFound, redirect } from "next/navigation"
import { getSession } from "@/lib/auth/server"
import { isDatabaseConfigured, query, queryOne } from "@/lib/db"
import { PublicProfileClient } from "./PublicProfileClient"

export default async function PublicProfilePage({ params }: { params: { id: string } }) {
    const session = await getSession()
    if (!session) redirect("/login")
    if (session.userId === params.id) redirect("/profile")
    if (!isDatabaseConfigured()) notFound()

    const targetProfile = await queryOne<any>(
        `SELECT id, email, name, image, alias, invite_code, is_public
         FROM public.profiles
         WHERE id = $1`,
        [params.id]
    )

    if (!targetProfile) notFound()

    if (targetProfile.is_public === false) {
        return (
            <div className="py-20 text-center">
                <h1 className="text-2xl font-black text-white uppercase italic">Perfil Privado</h1>
                <p className="text-white/40 mt-2 uppercase tracking-widest text-xs">Este usuario ha decidido mantener su perfil en modo privado.</p>
            </div>
        )
    }

    const statsRes = await query(
        `SELECT * FROM public.player_stats WHERE user_id = $1`,
        [params.id]
    )

    return (
        <PublicProfileClient
            profile={{ ...targetProfile, player_stats: statsRes.rows }}
            currentUserId={session.userId}
        />
    )
}
