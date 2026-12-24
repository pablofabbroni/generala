import { SignJWT, jwtVerify } from 'jose'

export const SESSION_COOKIE_NAME = 'generala_session'
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7 // 7 días

export interface SessionPayload {
  userId: string
  email: string
  role: 'user' | 'admin'
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET || process.env.JWT_SECRET
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_SECRET es obligatorio en producción.')
    }
    return new TextEncoder().encode('generala-dev-only-secret-change-in-env')
  }
  return new TextEncoder().encode(secret)
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    role: payload.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey())
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionPayload | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, getSecretKey())
    if (!payload.sub || typeof payload.email !== 'string') return null
    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role === 'admin' ? 'admin' : 'user',
    }
  } catch {
    return null
  }
}

