import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
    const guard = await requireAuth({ roles: ['Administrador'] })
    if (!guard.ok) return guard.response
    const roles = await prisma.rol.findMany({
        include: {
            permisos: {
                include: { permission: true }
            }
        }
    })
    return NextResponse.json(roles)
}
