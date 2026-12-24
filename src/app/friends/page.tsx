import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth/server"
import { isDatabaseConfigured, query } from "@/lib/db"
import SocialView from "@/components/social/SocialView"

export default async function FriendsPage() {
    const session = await getSession()
    if (!session) redirect("/login")

    let rows: any[] = []
    if (isDatabaseConfigured()) {
        const res = await query(
            `SELECT f.id, f.status, f.requester_id, f.addressee_id,
                    json_build_object('id', pr.id, 'name', pr.name, 'alias', pr.alias, 'image', pr.image, 'email', pr.email) AS requester,
                    json_build_object('id', pa.id, 'name', pa.name, 'alias', pa.alias, 'image', pa.image, 'email', pa.email) AS addressee
             FROM public.friends f
             JOIN public.profiles pr ON pr.id = f.requester_id
             JOIN public.profiles pa ON pa.id = f.addressee_id
             WHERE f.requester_id = $1 OR f.addressee_id = $1`,
            [session.userId]
        )
        rows = res.rows
    }

    const friends = rows
        .filter((f) => f.status === 'accepted')
        .map((f) => {
            const isRequester = f.requester_id === session.userId
            const friend = isRequester ? f.addressee : f.requester
            return {
                ...friend,
                friendship_id: f.id,
            }
        })

    const pending = rows
        .filter((f) => f.status === 'pending' && f.addressee_id === session.userId)
        .map((f) => ({
            ...f.requester,
            friendship_id: f.id,
        }))

    return (
        <div className="py-20 px-4 max-w-7xl mx-auto">
            <SocialView
                initialFriends={friends}
                initialPending={pending}
                currentUserId={session.userId}
            />
        </div>
    )
}
