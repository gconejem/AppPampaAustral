import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
    const guard = await requireAuth({ roles: ['Administrador'] })
    if (!guard.ok) return guard.response
    const users = await prisma.user.findMany({
        select: {
            id: true,
            name: true,
            email: true,
            rut: true,
            usuario: true,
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
    })
    return NextResponse.json(users)
}

export async function POST(req: Request) {
    const guard = await requireAuth({ roles: ['Administrador'] })
    if (!guard.ok) return guard.response
    const data = await req.json()
    if (!data?.email || !data?.password) {
        return NextResponse.json({ error: 'Email y contraseña son requeridos' }, { status: 400 })
    }
    const passwordHash = await bcrypt.hash(String(data.password), 12)
    const user = await prisma.user.create({
        data: {
            name: data.name,
            email: data.email,
            password: passwordHash,
            roles: {
                create: Array.isArray(data.roles) ? data.roles.map((rolId: number) => ({ rolId })) : []
            }
        },
        select: {
            id: true,
            name: true,
            email: true,
            rut: true,
            usuario: true,
            activo: true
        }
    })
    return NextResponse.json(user)
}
