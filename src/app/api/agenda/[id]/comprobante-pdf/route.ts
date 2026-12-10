import { requireAuth } from '@/lib/auth-guard'
import { generateComprobanteVisitaPdfResponse } from '@/lib/pdf/comprobante-visita'
import { permisos } from '@/permisos/permisos'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: Request, context: { params: { id: string } }) {
  const guard = await requireAuth({ anyPermissions: [permisos.agenda.ver, permisos.control.ver] })
  if (!guard.ok) return guard.response
  return generateComprobanteVisitaPdfResponse(request, context)
}
