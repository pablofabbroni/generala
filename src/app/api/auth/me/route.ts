import { NextResponse } from 'next/server'
import { getCurrentProfile, getSession } from '@/lib/auth/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ user: null, profile: null })
  }
  const profile = await getCurrentProfile()
  return NextResponse.json({
    user: { id: session.userId, email: session.email, role: session.role },
    profile,
  })
}

