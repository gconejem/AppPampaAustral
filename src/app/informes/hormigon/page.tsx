import React from 'react'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { permisos } from '@/permisos/permisos'
import ReportTemplate from '../../../views/informes/ReportTemplate'
import templateJson from '../../../data/informe-hormigon-template.json'

const mockData = {
    CODIGO: 'HMO001',
    FORMULARIO: 'R-XX-YY',
    DESCRIP: 'Informe Hormigón - mockup'
}

export default async function Page() {
    const session = await auth()
    if (!session?.user?.id || session.user.active === false) {
        redirect('/login?callbackUrl=/informes/hormigon')
    }
    const allowed =
        session.user.roles?.includes('Administrador') ||
        session.user.permissions?.includes(permisos.control.ver)
    if (!allowed) {
        return <div style={{ padding: 20 }}>No tienes permisos para ver este informe</div>
    }
    return (
        <div style={{ padding: 20 }}>
            <ReportTemplate template={templateJson as any} data={mockData} />
        </div>
    )
}
