import { NextResponse } from 'next/server'
import type { NextApiRequest, NextApiResponse } from 'next'
import type { Session } from 'next-auth'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export interface AuthGuardOptions {
  roles?: string[]
  allPermissions?: string[]
  anyPermissions?: string[]
}

export interface HybridAuthGuardOptions extends AuthGuardOptions {
  fallbackToken?: string | null
  corsHeaders?: Record<string, string>
}

export type AuthUser = {
  id: string
  email: string
  name: string
  active: boolean
  roles: string[]
  permissions: string[]
}

export type AuthGuardResult =
  | { ok: true; user: AuthUser; session?: Session; authSource: 'nextauth' | 'mobile-session' }
  | { ok: false; response: NextResponse }

function evaluateAccess(user: AuthUser | null, options?: AuthGuardOptions): { status: 401 | 403; error: string } | null {
  if (!user?.id || !user.active) {
    return { status: 401, error: 'No autenticado o usuario inactivo' }
  }
  const userRoles = user.roles || []
  const userPerms = user.permissions || []
  if (userRoles.includes('Administrador')) {
    return null
  }
  if (options?.roles?.length && !options.roles.some(r => userRoles.includes(r))) {
    return { status: 403, error: 'No tienes el rol requerido para esta operación' }
  }
  if (options?.allPermissions?.length && !options.allPermissions.every(p => userPerms.includes(p))) {
    return { status: 403, error: 'No tienes permisos suficientes para esta operación' }
  }
  if (options?.anyPermissions?.length && !options.anyPermissions.some(p => userPerms.includes(p))) {
    return { status: 403, error: 'No tienes permisos suficientes para esta operación' }
  }
  return null
}

function sessionToAuthUser(session: Session | null): AuthUser | null {
  if (!session?.user?.id) return null
  return {
    id: session.user.id,
    email: session.user.email || '',
    name: session.user.name || '',
    active: session.user.active !== false,
    roles: session.user.roles || [],
    permissions: session.user.permissions || []
  }
}

export function extractMobileToken(request: Request, fallbackToken?: string | null): string | null {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization')
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i)
    if (match?.[1]?.trim()) return match[1].trim()
  }
  const headerToken = request.headers.get('x-session-token') || request.headers.get('x-session-id')
  if (headerToken?.trim()) return headerToken.trim()
  try {
    const { searchParams } = new URL(request.url)
    const queryToken = searchParams.get('session') || searchParams.get('sessionId') || searchParams.get('sessionToken')
    if (queryToken?.trim()) return queryToken.trim()
  } catch {
    // URL inválida o relativa
  }
  if (fallbackToken?.trim()) return fallbackToken.trim()
  return null
}

async function resolveMobileSessionUser(token: string): Promise<AuthUser | null> {
  const dbSession = await prisma.session.findUnique({
    where: { sessionToken: token },
    select: {
      expires: true,
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          activo: true,
          roles: {
            include: {
              rol: {
                include: {
                  permisos: {
                    include: { permission: true }
                  }
                }
              }
            }
          }
        }
      }
    }
  })
  if (!dbSession || !dbSession.user) return null
  if (dbSession.expires <= new Date()) return null
  if (dbSession.user.activo !== 'ACTIVO') return null
  return {
    id: dbSession.user.id,
    email: dbSession.user.email || '',
    name: dbSession.user.name || '',
    active: true,
    roles: dbSession.user.roles.map(r => r.rol.nombre),
    permissions: dbSession.user.roles.flatMap(r => r.rol.permisos.map(p => p.permission.name))
  }
}

export async function requireAuth(options?: AuthGuardOptions): Promise<AuthGuardResult> {
  const session = await auth()
  const user = sessionToAuthUser(session)
  const denied = evaluateAccess(user, options)
  if (denied) {
    return { ok: false, response: NextResponse.json({ error: denied.error }, { status: denied.status }) }
  }
  return { ok: true, user: user!, session: session!, authSource: 'nextauth' }
}

export async function requirePagesAuth(
  req: NextApiRequest,
  res: NextApiResponse,
  options?: AuthGuardOptions
): Promise<AuthUser | null> {
  const session = await auth(req, res)
  const user = sessionToAuthUser(session)
  const denied = evaluateAccess(user, options)
  if (denied) {
    res.status(denied.status).json({ error: denied.error })
    return null
  }
  return user!
}

export async function requireHybridAuth(
  request: Request,
  options?: HybridAuthGuardOptions
): Promise<AuthGuardResult> {
  const headers = options?.corsHeaders
  const session = await auth()
  const webUser = sessionToAuthUser(session)
  if (webUser) {
    const denied = evaluateAccess(webUser, options)
    if (denied) {
      return {
        ok: false,
        response: NextResponse.json({ error: denied.error }, { status: denied.status, headers })
      }
    }
    return { ok: true, user: webUser, session: session!, authSource: 'nextauth' }
  }
  const token = extractMobileToken(request, options?.fallbackToken)
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'No autenticado' }, { status: 401, headers })
    }
  }
  const mobileUser = await resolveMobileSessionUser(token)
  const denied = evaluateAccess(mobileUser, options)
  if (denied) {
    return {
      ok: false,
      response: NextResponse.json({ error: denied.error }, { status: denied.status, headers })
    }
  }
  return { ok: true, user: mobileUser!, authSource: 'mobile-session' }
}
