'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { clearSessionCookie } from '@/lib/auth/server'
import { queryOne } from '@/lib/db'

export async function signOut() {
  clearSessionCookie()
  revalidatePath('/', 'layout')
  redirect('/login')
}

export async function ensureInviteCode(userId: string) {
  const profile = await queryOne<{ invite_code: string | null }>(
    `SELECT invite_code FROM public.profiles WHERE id = $1`,
    [userId]
  )

  if (!profile?.invite_code) {
    const newCode = Math.random().toString(36).substring(2, 8).toUpperCase()
    await queryOne(
      `UPDATE public.profiles SET invite_code = $1 WHERE id = $2 RETURNING invite_code`,
      [newCode, userId]
    )
    revalidatePath('/play/selection')
    return newCode
  }

  return profile.invite_code
}
