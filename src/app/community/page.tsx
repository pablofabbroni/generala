import { redirect } from "next/navigation"
import { getCurrentProfile, getSession } from "@/lib/auth/server"
import { CommunityClient } from "../friends/CommunityClient"

export default async function CommunityPage() {
    const session = await getSession()
    if (!session) redirect("/login")

    const profile = await getCurrentProfile()
    if (!profile) redirect("/login")

    return <CommunityClient profile={profile} />
}
