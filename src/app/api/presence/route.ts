import { NextResponse } from 'next/server'
import { isDatabaseConfigured, query, queryOne } from '@/lib/db'
import { getSession } from '@/lib/auth/server'

export const dynamic = 'force-dynamic'

async function getOnlinePlayers() {
  if (!isDatabaseConfigured()) return []
  const res = await query(
    `SELECT id, name, alias, image, last_seen_at
     FROM public.profiles
     WHERE last_seen_at > NOW() - INTERVAL '45 seconds'
     ORDER BY last_seen_at DESC
     LIMIT 100`
  )
  return res.rows
}

export async function GET() {
  try {
    const players = await getOnlinePlayers()
    return NextResponse.json({ players })
  } catch {
    return NextResponse.json({ players: [] })
  }
}

export async function POST() {
  try {
    const session = await getSession()
    if (session && isDatabaseConfigured()) {
      await queryOne(
        `UPDATE public.profiles SET last_seen_at = NOW() WHERE id = $1 RETURNING id`,
        [session.userId]
      )
    }
    const players = await getOnlinePlayers()
    return NextResponse.json({ players })
  } catch {
    return NextResponse.json({ players: [] })
  }
}

