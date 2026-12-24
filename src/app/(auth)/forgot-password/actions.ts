'use server'

import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { redirect } from 'next/navigation'
import { isDatabaseConfigured, queryOne } from '@/lib/db'
import { getSession } from '@/lib/auth/server'

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex')
}

export async function forgotPassword(formData: FormData) {
  if (!isDatabaseConfigured()) {
    return redirect(`/forgot-password?error=${encodeURIComponent('Base de datos no configurada.')}`)
  }

  const email = String(formData.get('email') || '').toLowerCase().trim()
  if (!email) {
    return redirect(`/forgot-password?error=${encodeURIComponent('Ingresá tu email.')}`)
  }

  try {
    const rawToken = crypto.randomBytes(32).toString('hex')
    const tokenHash = hashToken(rawToken)

    const updated = await queryOne(
      `UPDATE public.profiles
       SET reset_token_hash = $1,
           reset_token_expires_at = NOW() + INTERVAL '1 hour'
       WHERE LOWER(email) = $2
       RETURNING id`,
      [tokenHash, email]
    )

    if (updated) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
      const resetLink = `${siteUrl}/reset-password?token=${rawToken}`
      console.info(`[Password Reset] Link generado para ${email}: ${resetLink}`)
    }
  } catch (err: any) {
    return redirect(`/forgot-password?error=${encodeURIComponent(err?.message || 'Error al procesar solicitud.')}`)
  }

  return redirect('/forgot-password?success=true')
}

export async function resetPassword(formData: FormData) {
  if (!isDatabaseConfigured()) {
    return redirect(`/reset-password?error=${encodeURIComponent('Base de datos no configurada.')}`)
  }

  const password = String(formData.get('password') || '')
  const token = String(formData.get('token') || '').trim()

  if (!password || password.length < 6) {
    return redirect(`/reset-password?error=${encodeURIComponent('La contraseña debe tener al menos 6 caracteres.')}`)
  }

  const passwordHash = await bcrypt.hash(password, 10)

  try {
    if (token) {
      const tokenHash = hashToken(token)
      const updated = await queryOne(
        `UPDATE public.profiles
         SET password_hash = $1,
             reset_token_hash = NULL,
             reset_token_expires_at = NULL
         WHERE reset_token_hash = $2
           AND reset_token_expires_at > NOW()
         RETURNING id`,
        [passwordHash, tokenHash]
      )
      if (!updated) {
        return redirect(`/reset-password?error=${encodeURIComponent('El enlace de recuperación es inválido o expiró.')}`)
      }
    } else {
      const session = await getSession()
      if (!session) {
        return redirect(`/reset-password?error=${encodeURIComponent('Token inválido o sesión expirada.')}`)
      }
      await queryOne(
        `UPDATE public.profiles SET password_hash = $1 WHERE id = $2 RETURNING id`,
        [passwordHash, session.userId]
      )
    }
  } catch (err: any) {
    return redirect(`/reset-password?error=${encodeURIComponent(err?.message || 'No se pudo actualizar la contraseña.')}`)
  }

  return redirect(`/login?message=${encodeURIComponent('Contraseña actualizada correctamente')}`)
}
