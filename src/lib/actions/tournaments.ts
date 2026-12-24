'use server'

import { getSession } from '@/lib/auth/server'
import { isDatabaseConfigured, query, queryOne, withTransaction } from '@/lib/db'

export async function getTournamentLobbyDataAction() {
  const session = await getSession()
  if (!session) return { authenticated: false, tournaments: [], userEntries: [], user: null }
  if (!isDatabaseConfigured()) {
    return {
      authenticated: true,
      tournaments: [],
      userEntries: [],
      user: { id: session.userId, email: session.email },
    }
  }

  const [tournamentsRes, entriesRes] = await Promise.all([
    query(
      `SELECT *
       FROM public.tournaments
       WHERE status IN ('scheduled', 'running')
       ORDER BY start_at ASC`
    ),
    query<{ tournament_id: string }>(
      `SELECT tournament_id FROM public.tournament_entries WHERE user_id = $1`,
      [session.userId]
    ),
  ])

  return {
    authenticated: true,
    tournaments: tournamentsRes.rows,
    userEntries: entriesRes.rows.map((e) => e.tournament_id),
    user: { id: session.userId, email: session.email },
  }
}

export async function inscribeTournamentAction(tournamentId: string) {
  const session = await getSession()
  if (!session) throw new Error('Debés iniciar sesión para inscribirte.')

  return withTransaction(async (client) => {
    const tRes = await client.query(
      `SELECT id, name, entry_fee, registration_open, status
       FROM public.tournaments
       WHERE id = $1
       FOR UPDATE`,
      [tournamentId]
    )
    const tournament = tRes.rows[0]
    if (!tournament) throw new Error('Torneo no encontrado.')
    if (!tournament.registration_open) throw new Error('Las inscripciones están cerradas.')

    const pRes = await client.query(
      `SELECT id, credits FROM public.profiles WHERE id = $1 FOR UPDATE`,
      [session.userId]
    )
    const profile = pRes.rows[0]
    if (!profile) throw new Error('Perfil no encontrado.')
    if (profile.credits < tournament.entry_fee) {
      throw new Error('Créditos insuficientes para inscribirte.')
    }

    await client.query(
      `INSERT INTO public.tournament_entries (tournament_id, user_id, paid_entry)
       VALUES ($1, $2, true)`,
      [tournamentId, session.userId]
    )

    if (tournament.entry_fee > 0) {
      await client.query(
        `UPDATE public.profiles SET credits = credits - $1 WHERE id = $2`,
        [tournament.entry_fee, session.userId]
      )
      await client.query(
        `INSERT INTO public.transactions (user_id, type, amount, currency, meta)
         VALUES ($1, 'game_entry', $2, 'CREDITS', $3)`,
        [
          session.userId,
          -tournament.entry_fee,
          JSON.stringify({ reason: 'Tournament entry fee', tournament_id: tournamentId }),
        ]
      )
    }

    return { success: true }
  })
}

async function requireAdmin() {
  const session = await getSession()
  if (!session) throw new Error('No autenticado')
  const profile = await queryOne<{ role: string }>(
    `SELECT role FROM public.profiles WHERE id = $1`,
    [session.userId]
  )
  if (profile?.role !== 'admin') throw new Error('Acceso denegado: requiere rol admin')
  return session
}

export async function adminListTournamentsAction() {
  await requireAdmin()
  const res = await query(
    `SELECT * FROM public.tournaments ORDER BY created_at DESC`
  )
  return res.rows
}

export async function adminCreateTournamentAction(input: {
  name: string
  start_at: string
  min_participants: number
  table_size: number
  entry_fee: number
  prize_pool_amount: number
  prize_pool_type: string
  variants: Record<string, boolean>
}) {
  await requireAdmin()
  const created = await queryOne(
    `INSERT INTO public.tournaments (
       name, start_at, end_at, min_participants, table_size,
       entry_fee, prize_pool_amount, prize_pool_type,
       status, registration_open, variants
     )
     VALUES (
       $1, $2::timestamptz, ($2::timestamptz + INTERVAL '4 hours'),
       $3, $4, $5, $6, $7, 'scheduled', true, $8
     )
     RETURNING *`,
    [
      input.name,
      input.start_at,
      input.min_participants,
      input.table_size,
      input.entry_fee,
      input.prize_pool_amount,
      input.prize_pool_type,
      JSON.stringify(input.variants || {}),
    ]
  )
  return created
}

export async function adminDeleteTournamentAction(id: string) {
  await requireAdmin()
  await query(`DELETE FROM public.tournaments WHERE id = $1`, [id])
}

