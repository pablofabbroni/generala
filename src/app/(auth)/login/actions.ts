'use server'

import bcrypt from 'bcryptjs'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { isDatabaseConfigured, queryOne, withTransaction } from '@/lib/db'
import { setSessionCookie } from '@/lib/auth/server'

function generateInviteCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase()
}

export async function login(formData: FormData) {
  if (!isDatabaseConfigured()) {
    return redirect(
      `/login?error=${encodeURIComponent('PostgreSQL no está configurado aún (falta DATABASE_URL).')}`
    )
  }

  const email = String(formData.get('email') || '').toLowerCase().trim()
  const password = String(formData.get('password') || '')

  if (!email || !password) {
    return redirect(`/login?error=${encodeURIComponent('Ingresá email y contraseña.')}`)
  }

  let user: any = null
  try {
    user = await queryOne(
      `SELECT id, email, password_hash, role, status FROM public.profiles WHERE LOWER(email) = $1`,
      [email]
    )
  } catch (err: any) {
    return redirect(`/login?error=${encodeURIComponent('Error de conexión a PostgreSQL: ' + (err?.message || ''))}`)
  }

  if (!user || !user.password_hash) {
    return redirect(`/login?error=${encodeURIComponent('Credenciales inválidas.')}`)
  }

  const valid = await bcrypt.compare(password, user.password_hash)
  if (!valid) {
    return redirect(`/login?error=${encodeURIComponent('Credenciales inválidas.')}`)
  }

  if (user.status === 'suspended') {
    return redirect(`/login?error=${encodeURIComponent('Tu cuenta se encuentra suspendida.')}`)
  }

  await queryOne(
    `UPDATE public.profiles SET last_login_at = NOW(), last_seen_at = NOW() WHERE id = $1 RETURNING id`,
    [user.id]
  )

  await setSessionCookie({
    userId: user.id,
    email: user.email,
    role: user.role,
  })

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function signup(formData: FormData) {
  if (!isDatabaseConfigured()) {
    return redirect(
      `/login?error=${encodeURIComponent('PostgreSQL no está configurado aún (falta DATABASE_URL).')}`
    )
  }

  const email = String(formData.get('email') || '').toLowerCase().trim()
  const password = String(formData.get('password') || '')
  const fullName = String(formData.get('name') || '').trim()
  const referralCode = String(formData.get('referred_by') || '').trim().toUpperCase() || null

  if (!email || !password) {
    return redirect(`/login?error=${encodeURIComponent('Completá email y contraseña.')}`)
  }

  if (password.length < 6) {
    return redirect(`/login?error=${encodeURIComponent('La contraseña debe tener al menos 6 caracteres.')}`)
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const registerBonus = Number(process.env.BONUS_REGISTER || 200)

  let newUser: any = null
  try {
    newUser = await withTransaction(async (client) => {
      const exists = await client.query(
        `SELECT id FROM public.profiles WHERE LOWER(email) = $1 LIMIT 1`,
        [email]
      )
      if (exists.rows[0]) {
        throw new Error('Ya existe un usuario registrado con ese email.')
      }

      if (referralCode) {
        const referrer = await client.query(
          `SELECT id FROM public.profiles WHERE invite_code = $1 LIMIT 1`,
          [referralCode]
        )
        if (referrer.rows[0]) {
          await client.query(
            `UPDATE public.profiles SET usd_balance = usd_balance + 5.00 WHERE id = $1`,
            [referrer.rows[0].id]
          )
          await client.query(
            `INSERT INTO public.transactions (user_id, type, amount, currency, meta)
             VALUES ($1, 'referral_bonus', 5.00, 'USD', $2)`,
            [
              referrer.rows[0].id,
              JSON.stringify({ reason: `Referral bonus for ${email}` }),
            ]
          )
        }
      }

      const baseAlias = (fullName || email.split('@')[0] || 'jugador')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
      const suffix = Math.random().toString(36).substring(2, 6)
      const alias = `${baseAlias || 'jugador'}_${suffix}`
      const inviteCode = generateInviteCode()

      const inserted = await client.query(
        `INSERT INTO public.profiles (
           email, password_hash, name, alias, invite_code, referred_by_code,
           credits, usd_balance, last_login_at, last_seen_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, 0.00, NOW(), NOW())
         RETURNING id, email, role`,
        [
          email,
          passwordHash,
          fullName || baseAlias,
          alias,
          inviteCode,
          referralCode,
          registerBonus,
        ]
      )
      const created = inserted.rows[0]

      await client.query(
        `INSERT INTO public.player_stats (user_id) VALUES ($1) ON CONFLICT DO NOTHING`,
        [created.id]
      )

      await client.query(
        `INSERT INTO public.transactions (user_id, type, amount, currency, meta)
         VALUES ($1, 'register_bonus', $2, 'CREDITS', $3)`,
        [
          created.id,
          registerBonus,
          JSON.stringify({
            reason: 'First time registration bonus',
            referred_by: referralCode,
          }),
        ]
      )

      return created
    })
  } catch (err: any) {
    return redirect(`/login?error=${encodeURIComponent(err?.message || 'Error al registrar usuario.')}`)
  }

  await setSessionCookie({
    userId: newUser.id,
    email: newUser.email,
    role: newUser.role,
  })

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function loginWithProvider(provider: 'google') {
  if (provider !== 'google') return

  const clientId = process.env.GOOGLE_CLIENT_ID
  if (!clientId) {
    return redirect(
      `/login?error=${encodeURIComponent('Configurá GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en las variables de entorno para usar Google.')}`
    )
  }

  const host = headers().get('host')
  const protocol = host?.includes('localhost') ? 'http' : 'https'
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${protocol}://${host}`
  const redirectUri = `${origin}/api/auth/callback`

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  authUrl.searchParams.set('client_id', clientId)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', 'openid email profile')
  authUrl.searchParams.set('access_type', 'online')
  authUrl.searchParams.set('prompt', 'select_account')

  redirect(authUrl.toString())
}
