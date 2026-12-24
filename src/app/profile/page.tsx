import { redirect } from "next/navigation"
import { getCurrentProfile, getSession } from "@/lib/auth/server"
import { isDatabaseConfigured, query } from "@/lib/db"
import { ProfileClient } from "./ProfileClient"

export default async function ProfilePage() {
    const session = await getSession()
    if (!session) redirect("/login")

    const profile = await getCurrentProfile()
    if (!profile) redirect("/login")

    const stats = isDatabaseConfigured()
        ? (await query(`SELECT * FROM public.player_stats WHERE user_id = $1`, [session.userId])).rows
        : []

    return <ProfileClient profile={{ ...profile, player_stats: stats }} />
}
