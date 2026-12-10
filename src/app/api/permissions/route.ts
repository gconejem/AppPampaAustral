import { NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'
import { requireAuth } from '@/lib/auth-guard'
const prisma = new PrismaClient()

export async function GET() {
    const guard = await requireAuth({ roles: ['Administrador'] })
    if (!guard.ok) return guard.response
    const permissions = await prisma.permission.findMany()
    return NextResponse.json(permissions)
}

export async function POST(req: Request) {
    const guard = await requireAuth({ roles: ['Administrador'] })
    if (!guard.ok) return guard.response
    const data = await req.json()
    // data: { name, descripcion, categoria }
    const permission = await prisma.permission.create({
        data
    })
    return NextResponse.json(permission)
}
