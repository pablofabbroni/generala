'use server'

import { getSession } from '@/lib/auth/server'
import { isDatabaseConfigured, query, queryOne } from '@/lib/db'

export async function getGlobalMessagesAction() {
  if (!isDatabaseConfigured()) return []
  const res = await query(
    `SELECT m.*,
            json_build_object(
              'alias', p.alias,
              'name', p.name,
              'image', p.image
            ) AS profiles
     FROM public.messages m
     LEFT JOIN public.profiles p ON p.id = m.user_id
     WHERE m.type = 'global'
     ORDER BY m.created_at DESC
     LIMIT 50`
  )
  return res.rows.reverse()
}

export async function getMessageWithProfileAction(messageId: string) {
  if (!isDatabaseConfigured()) return null
  return queryOne(
    `SELECT m.*,
            json_build_object(
              'alias', p.alias,
              'name', p.name,
              'image', p.image
            ) AS profiles
     FROM public.messages m
     LEFT JOIN public.profiles p ON p.id = m.user_id
     WHERE m.id = $1`,
    [messageId]
  )
}

export async function sendGlobalMessageAction(content: string) {
  const session = await getSession()
  if (!session) throw new Error('Debés iniciar sesión para enviar mensajes.')

  const trimmed = content.trim()
  if (!trimmed) throw new Error('El mensaje no puede estar vacío.')

  const inserted = await queryOne<{ id: string }>(
    `INSERT INTO public.messages (user_id, content, type)
     VALUES ($1, $2, 'global')
     RETURNING id`,
    [session.userId, trimmed]
  )

  return inserted ? getMessageWithProfileAction(inserted.id) : null
}

export async function searchPlayersAction(searchQuery: string) {
  const session = await getSession()
  if (!session || !isDatabaseConfigured()) return []

  const q = `%${searchQuery.trim()}%`
  const res = await query(
    `SELECT id, name, email, image, alias, invite_code
     FROM public.profiles
     WHERE id <> $1
       AND (
         name ILIKE $2
         OR alias ILIKE $2
         OR invite_code ILIKE $2
         OR email ILIKE $2
       )
     LIMIT 10`,
    [session.userId, q]
  )
  return res.rows
}

export async function sendFriendRequestAction(targetUserId: string) {
  const session = await getSession()
  if (!session) throw new Error('No autenticado')
  if (session.userId === targetUserId) throw new Error('No podés agregarte a vos mismo.')

  await query(
    `INSERT INTO public.friends (requester_id, addressee_id, status)
     VALUES ($1, $2, 'pending')
     ON CONFLICT (requester_id, addressee_id) DO NOTHING`,
    [session.userId, targetUserId]
  )

  await query(
    `INSERT INTO public.notifications (receiver_id, sender_id, type, title, message, payload)
     VALUES ($1, $2, 'friend_request', 'Nueva solicitud de amistad', $3, $4)`,
    [
      targetUserId,
      session.userId,
      `${session.email} quiere agregarte a su círculo de amigos.`,
      JSON.stringify({ requester_id: session.userId }),
    ]
  )
}

export async function respondToFriendRequestAction(
  friendshipId: string,
  status: 'accepted' | 'rejected'
) {
  const session = await getSession()
  if (!session) throw new Error('No autenticado')

  await query(
    `UPDATE public.friends
     SET status = $1
     WHERE id = $2 AND addressee_id = $3`,
    [status, friendshipId, session.userId]
  )
}

export async function getUnreadNotificationsAction() {
  const session = await getSession()
  if (!session || !isDatabaseConfigured()) return []

  const res = await query(
    `SELECT *
     FROM public.notifications
     WHERE receiver_id = $1 AND is_read = false
     ORDER BY created_at DESC`,
    [session.userId]
  )
  return res.rows
}

export async function markNotificationReadAction(notifId: string) {
  const session = await getSession()
  if (!session || !isDatabaseConfigured()) return

  await query(
    `UPDATE public.notifications
     SET is_read = true
     WHERE id = $1 AND receiver_id = $2`,
    [notifId, session.userId]
  )
}

export async function updateProfileAliasAction(rawAlias: string) {
  const session = await getSession()
  if (!session) throw new Error('No autenticado')

  const alias = rawAlias.trim().toLowerCase().replace(/\s+/g, '_')
  if (!alias) throw new Error('Alias inválido')

  const updated = await queryOne(
    `UPDATE public.profiles
     SET alias = $1
     WHERE id = $2
     RETURNING id, email, name, image, role, credits, usd_balance, status,
               alias, invite_code, referred_by_code, is_public`,
    [alias, session.userId]
  )
  if (!updated) throw new Error('No se pudo actualizar el alias')

  const statsRes = await query(
    `SELECT * FROM public.player_stats WHERE user_id = $1`,
    [session.userId]
  )
  return { ...updated, player_stats: statsRes.rows }
}

export async function submitFeedbackAction(
  category: 'bug' | 'idea' | 'ux' | 'otro',
  message: string,
  page = 'dashboard'
) {
  const session = await getSession()
  await query(
    `INSERT INTO public.feedback (user_id, category, message, page, status)
     VALUES ($1, $2, $3, $4, 'new')`,
    [session?.userId || null, category, message.trim(), page]
  )
}

