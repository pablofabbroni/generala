'use server'

import { getSession } from '@/lib/auth/server'
import { isDatabaseConfigured, query, queryOne } from '@/lib/db'

export async function listActiveRoomsAction() {
  if (!isDatabaseConfigured()) return []

  try {
    await query(`SELECT public.cleanup_stale_rooms()`)
  } catch {
    // ignore if function isn't migrated yet
  }

  const res = await query(
    `SELECT r.*,
            (SELECT COUNT(*)::int FROM public.room_participants rp WHERE rp.room_id = r.id) AS participant_count
     FROM public.rooms r
     WHERE r.is_active = true
     ORDER BY r.created_at DESC`
  )
  return res.rows
}

export async function searchRoomByCodeAction(code: string) {
  if (!isDatabaseConfigured()) return []
  const clean = code.trim().toUpperCase()
  if (!clean) return listActiveRoomsAction()

  const res = await query(
    `SELECT r.*,
            (SELECT COUNT(*)::int FROM public.room_participants rp WHERE rp.room_id = r.id) AS participant_count
     FROM public.rooms r
     WHERE UPPER(r.invite_code) = $1 AND r.is_active = true
     ORDER BY r.created_at DESC
     LIMIT 10`,
    [clean]
  )
  return res.rows
}

export async function createPrivateRoomAction(input: {
  name: string
  rules: Record<string, boolean>
  max_players: number
  invite_code?: string
  password?: string | null
}) {
  const session = await getSession()
  if (!session) throw new Error('Debés iniciar sesión para crear una sala.')

  const inviteCode =
    input.invite_code || Math.random().toString(36).substring(2, 8).toUpperCase()

  const room = await queryOne(
    `INSERT INTO public.rooms (
       creator_id, name, level, variant, rules,
       max_players, players_allowed, entry_fee,
       is_private, invite_code, password, is_active, status
     )
     VALUES ($1, $2, 'casual', 'standard', $3, $4, $4, 0, $5, $6, $7, true, 'waiting')
     RETURNING *`,
    [
      session.userId,
      input.name,
      JSON.stringify(input.rules || {}),
      input.max_players,
      Boolean(input.password),
      inviteCode,
      input.password || null,
    ]
  )

  return room
}

export async function getRoomLobbyDataAction(roomId: string) {
  if (!isDatabaseConfigured()) return null
  const session = await getSession()

  const room = await queryOne(`SELECT * FROM public.rooms WHERE id = $1`, [roomId])
  if (!room) return null

  const participantsRes = await query(
    `SELECT rp.user_id, rp.joined_at, rp.is_ready,
            json_build_object(
              'name', p.name,
              'alias', p.alias,
              'image', p.image,
              'invite_code', p.invite_code
            ) AS profiles
     FROM public.room_participants rp
     JOIN public.profiles p ON p.id = rp.user_id
     WHERE rp.room_id = $1
     ORDER BY rp.joined_at ASC`,
    [roomId]
  )

  let friends: any[] = []
  if (session) {
    const friendsRes = await query(
      `SELECT CASE
                WHEN f.requester_id = $1 THEN json_build_object('id', pa.id, 'name', pa.name, 'alias', pa.alias, 'image', pa.image)
                ELSE json_build_object('id', pr.id, 'name', pr.name, 'alias', pr.alias, 'image', pr.image)
              END AS friend
       FROM public.friends f
       JOIN public.profiles pr ON pr.id = f.requester_id
       JOIN public.profiles pa ON pa.id = f.addressee_id
       WHERE (f.requester_id = $1 OR f.addressee_id = $1)
         AND f.status = 'accepted'`,
      [session.userId]
    )
    friends = friendsRes.rows.map((r) => r.friend)
  }

  return {
    room,
    participants: participantsRes.rows,
    currentUser: session ? { id: session.userId, email: session.email } : null,
    friends,
  }
}

export async function joinRoomLobbyAction(roomId: string) {
  const session = await getSession()
  if (!session) return null

  await query(
    `INSERT INTO public.room_participants (room_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (room_id, user_id) DO NOTHING`,
    [roomId, session.userId]
  )

  return getRoomLobbyDataAction(roomId)
}

export async function startRoomGameAction(roomId: string) {
  const session = await getSession()
  if (!session) throw new Error('No autenticado')

  const firstParticipant = await queryOne<{ user_id: string }>(
    `SELECT user_id FROM public.room_participants WHERE room_id = $1 ORDER BY joined_at ASC LIMIT 1`,
    [roomId]
  )

  if (firstParticipant?.user_id === session.userId) {
    await query(
      `UPDATE public.rooms SET is_active = false, status = 'playing' WHERE id = $1`,
      [roomId]
    )
  }
}

export async function sendRoomInviteAction(roomId: string, friendId: string, password?: string | null) {
  const session = await getSession()
  if (!session) throw new Error('No autenticado')

  await query(
    `INSERT INTO public.notifications (receiver_id, sender_id, type, title, message, payload)
     VALUES ($1, $2, 'room_invite', 'Invitación a partida', $3, $4)`,
    [
      friendId,
      session.userId,
      `${session.email} te invita a jugar Generala.`,
      JSON.stringify({ room_id: roomId, password: password || null }),
    ]
  )
}

