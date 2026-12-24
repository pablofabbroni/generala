import { cookies } from 'next/headers'
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from './jwt'
import { isDatabaseConfigured, queryOne } from '@/lib/db'

export async function setSessionCookie(payload: SessionPayload) {
  const token = await signSessionToken(payload)
  const cookieStore = cookies()
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  })
}

export function clearSessionCookie() {
  const cookieStore = cookies()
  cookieStore.delete(SESSION_COOKIE_NAME)
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = cookies()
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value
  return verifySessionToken(token)
}

export async function getCurrentProfile<T = any>(): Promise<T | null> {
  const session = await getSession()
  if (!session || !isDatabaseConfigured()) return null

  try {
    const profile = await queryOne<any>(
      `SELECT id, email, name, image, role, credits, usd_balance, status,
              alias, invite_code, referred_by_code, is_public,
              last_login_at, last_daily_bonus_at, last_ad_reward_at,
              ad_reward_count_today, ad_reward_count_date::text AS ad_reward_count_date,
              last_seen_at, created_at, updated_at
       FROM public.profiles
       WHERE id = $1`,
      [session.userId]
    )
    if (!profile || profile.status === 'suspended') return null
    return profile as T
  } catch (err) {
    console.error('[getCurrentProfile] DB error:', err)
    return null
  }
}

