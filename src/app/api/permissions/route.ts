import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
    const permissions = await prisma.permission.findMany()
    return NextResponse.json(permissions)
}

export async function POST(req: Request) {
    const data = await req.json()
    // data: { name, descripcion, categoria }
    const permission = await prisma.permission.create({
        data
    })
    return NextResponse.json(permission)
}
