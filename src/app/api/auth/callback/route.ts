import { NextResponse } from 'next/server'
import { withTransaction } from '@/lib/db'
import { setSessionCookie } from '@/lib/auth/server'

function generateInviteCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase()
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/dashboard'

  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET

  if (!code || !clientId || !clientSecret) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent('Google OAuth no está configurado en las variables de entorno.')}`
    )
  }

  try {
    const redirectUri = `${origin}/api/auth/callback`
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    })

    if (!tokenRes.ok) {
      throw new Error('No se pudo validar el código de Google.')
    }

    const tokenData = await tokenRes.json()
    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    })

    if (!userRes.ok) {
      throw new Error('No se pudo obtener el perfil de Google.')
    }

    const googleUser = await userRes.json()
    const email = String(googleUser.email || '').toLowerCase().trim()
    if (!email) throw new Error('La cuenta de Google no devolvió un email válido.')

    const registerBonus = Number(process.env.BONUS_REGISTER || 200)

    const user = await withTransaction(async (client) => {
      const existing = await client.query(
        `SELECT id, email, role, status FROM public.profiles WHERE google_id = $1 OR email = $2 LIMIT 1`,
        [googleUser.sub, email]
      )

      if (existing.rows[0]) {
        const u = existing.rows[0]
        await client.query(
          `UPDATE public.profiles
           SET google_id = COALESCE(google_id, $1),
               image = COALESCE(image, $2),
               name = COALESCE(name, $3),
               last_login_at = NOW(),
               last_seen_at = NOW()
           WHERE id = $4`,
          [googleUser.sub, googleUser.picture || null, googleUser.name || null, u.id]
        )
        return u
      }

      const baseAlias = (googleUser.name || email.split('@')[0] || 'jugador')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
      const suffix = Math.random().toString(36).substring(2, 6)
      const alias = `${baseAlias || 'jugador'}_${suffix}`
      const inviteCode = generateInviteCode()

      const created = await client.query(
        `INSERT INTO public.profiles (email, google_id, name, image, alias, invite_code, credits, usd_balance, last_login_at, last_seen_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 0.00, NOW(), NOW())
         RETURNING id, email, role, status`,
        [email, googleUser.sub, googleUser.name || baseAlias, googleUser.picture || null, alias, inviteCode, registerBonus]
      )
      const newUser = created.rows[0]

      await client.query(`INSERT INTO public.player_stats (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [newUser.id])
      await client.query(
        `INSERT INTO public.transactions (user_id, type, amount, meta)
         VALUES ($1, 'register_bonus', $2, $3)`,
        [newUser.id, registerBonus, JSON.stringify({ reason: 'Google OAuth registration bonus' })]
      )

      return newUser
    })

    if (user.status === 'suspended') {
      return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent('Tu cuenta está suspendida.')}`)
    }

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      role: user.role,
    })

    return NextResponse.redirect(`${origin}${next}`)
  } catch (err: any) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(err?.message || 'Error en autenticación con Google')}`
    )
  }
}
