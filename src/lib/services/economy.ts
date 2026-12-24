'use server'

import { getCurrentProfile, getSession } from '@/lib/auth/server'
import { withTransaction } from '@/lib/db'

export async function getProfile() {
  return getCurrentProfile()
}

export async function claimDailyBonus() {
  const session = await getSession()
  if (!session) throw new Error('Usuario no logueado')

  const bonusAmount = Number(process.env.BONUS_DAILY || 100)

  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT id, credits, last_daily_bonus_at
       FROM public.profiles
       WHERE id = $1
       FOR UPDATE`,
      [session.userId]
    )
    const profile = res.rows[0]
    if (!profile) throw new Error('Perfil no encontrado')

    const now = new Date()
    const lastBonus = profile.last_daily_bonus_at ? new Date(profile.last_daily_bonus_at) : null

    if (lastBonus && now.getTime() - lastBonus.getTime() < 24 * 60 * 60 * 1000) {
      const nextAvailable = new Date(lastBonus.getTime() + 24 * 60 * 60 * 1000)
      throw new Error(`Siguiente bonus disponible en ${nextAvailable.toLocaleString()}`)
    }

    await client.query(
      `UPDATE public.profiles
       SET credits = COALESCE(credits, 0) + $1,
           last_daily_bonus_at = $2
       WHERE id = $3`,
      [bonusAmount, now.toISOString(), profile.id]
    )

    await client.query(
      `INSERT INTO public.transactions (user_id, type, amount, currency, meta)
       VALUES ($1, 'daily_bonus', $2, 'CREDITS', $3)`,
      [profile.id, bonusAmount, JSON.stringify({ date: now.toISOString() })]
    )

    return { success: true, amount: bonusAmount }
  })
}

export async function claimAdReward() {
  const session = await getSession()
  if (!session) throw new Error('Usuario no logueado')

  const rewardAmount = Number(process.env.AD_REWARD || 50)
  const dailyLimit = Number(process.env.AD_DAILY_LIMIT || 5)

  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT id, credits, last_ad_reward_at, ad_reward_count_today, ad_reward_count_date::text AS ad_reward_count_date
       FROM public.profiles
       WHERE id = $1
       FOR UPDATE`,
      [session.userId]
    )
    const profile = res.rows[0]
    if (!profile) throw new Error('Perfil no encontrado')

    const now = new Date()
    const today = now.toISOString().split('T')[0]
    const lastAd = profile.last_ad_reward_at ? new Date(profile.last_ad_reward_at) : null

    if (lastAd && now.getTime() - lastAd.getTime() < 30 * 60 * 1000) {
      throw new Error('Debés esperar 30 minutos entre cada rescate.')
    }

    const currentCount = profile.ad_reward_count_date === today ? profile.ad_reward_count_today : 0
    if (currentCount >= dailyLimit) {
      throw new Error(`Límite diario de rescates alcanzado (${dailyLimit} por día).`)
    }

    await client.query(
      `UPDATE public.profiles
       SET credits = COALESCE(credits, 0) + $1,
           last_ad_reward_at = $2,
           ad_reward_count_today = $3,
           ad_reward_count_date = $4
       WHERE id = $5`,
      [rewardAmount, now.toISOString(), currentCount + 1, today, profile.id]
    )

    await client.query(
      `INSERT INTO public.transactions (user_id, type, amount, currency, meta)
       VALUES ($1, 'ad_reward', $2, 'CREDITS', $3)`,
      [profile.id, rewardAmount, JSON.stringify({ date: now.toISOString() })]
    )

    return { success: true, amount: rewardAmount }
  })
}

export async function enterRoom(roomId: string) {
  const session = await getSession()
  if (!session) throw new Error('No logueado')

  return withTransaction(async (client) => {
    const profileRes = await client.query(
      `SELECT id, credits FROM public.profiles WHERE id = $1 FOR UPDATE`,
      [session.userId]
    )
    const profile = profileRes.rows[0]
    if (!profile) throw new Error('Perfil no encontrado')

    const roomRes = await client.query(
      `SELECT id, name, entry_fee FROM public.rooms WHERE id = $1`,
      [roomId]
    )
    const room = roomRes.rows[0]
    if (!room) throw new Error('Sala no encontrada')

    if (profile.credits < room.entry_fee) {
      throw new Error('Fichas insuficientes para entrar')
    }

    await client.query(
      `UPDATE public.profiles SET credits = credits - $1 WHERE id = $2`,
      [room.entry_fee, profile.id]
    )

    await client.query(
      `INSERT INTO public.transactions (user_id, type, amount, currency, meta)
       VALUES ($1, 'game_entry', $2, 'CREDITS', $3)`,
      [
        profile.id,
        -room.entry_fee,
        JSON.stringify({ room_id: roomId, room_name: room.name }),
      ]
    )

    return { success: true }
  })
}
