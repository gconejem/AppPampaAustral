import { GET as getComprobanteVisitaPdf } from '@/app/api/agenda/[id]/comprobante-pdf/route'
import { GET as getOrdenTrabajoPdf } from '@/app/api/ot/[id]/pdf/route'
import { sendEmail } from '@/lib/email-simple'
import { getServiceCompletionEmailTemplate } from '@/lib/email-templates'
import { prisma } from '@/lib/prisma'
import {
  COMPROBANTE_OT_SNAPSHOT_KEY,
  buildComprobanteOtStatusSnapshot,
  extractComprobanteOtStatusSnapshot
} from '@/lib/comprobante-visita-ot-status'

type EmailNotification = {
  status: 'sending' | 'sent' | 'failed'
  recipient?: string
  startedAt?: string
  sentAt?: string
  failedAt?: string
  messageId?: string
  attachmentsCount?: number
  cc?: string[]
  error?: string
}

const QA_RECIPIENT = 'contactopampaustral@gmail.com'

const getNotification = (value: unknown) => {
  if (!value || typeof value !== 'object') return undefined
  return (value as Record<string, any>).notificacionEmail as EmailNotification | undefined
}

const getFileName = (response: Response, fallback: string) => {
  const disposition = response.headers.get('content-disposition') || ''
  const match = disposition.match(/filename="?([^";]+)"?/)
  return match?.[1] || fallback
}

const updateNotification = async (agendaId: number, notification: EmailNotification) => {
  const agenda = await prisma.agenda.findUnique({
    where: { id: agendaId },
    select: { comprobanteVisitaJSON: true }
  })
  const comprobante = agenda?.comprobanteVisitaJSON && typeof agenda.comprobanteVisitaJSON === 'object'
    ? agenda.comprobanteVisitaJSON as Record<string, any>
    : {}
  await prisma.agenda.update({
    where: { id: agendaId },
    data: {
      comprobanteVisitaJSON: {
        ...comprobante,
        notificacionEmail: notification
      }
    }
  })
}

export const sendVisitCompletionEmail = async (agendaId: number) => {
  const agenda = await prisma.agenda.findUnique({
    where: { id: agendaId },
    include: {
      cliente: true,
      obra: true,
      asignados: {
        include: {
          user: true
        }
      },
      ordenesTrabajo: {
        where: {
          estado: {
            in: ['C', 'COMPLETADA']
          }
        },
        include: {
          tipoOT: true
        }
      }
    }
  })
  if (!agenda?.comprobanteVisitaJSON) return
  const previous = getNotification(agenda.comprobanteVisitaJSON)
  if (previous?.status === 'sent') return
  if (previous?.status === 'sending' && previous.startedAt) {
    const elapsed = Date.now() - new Date(previous.startedAt).getTime()
    if (Number.isFinite(elapsed) && elapsed < 15 * 60 * 1000) return
  }
  const recipient = process.env.VISIT_COMPLETION_EMAIL_RECIPIENT || QA_RECIPIENT
  // Congelar snapshot de estados App Terreno antes de generar el PDF adjunto al cliente
  if (!extractComprobanteOtStatusSnapshot(agenda.comprobanteVisitaJSON)) {
    const allAgendaOts = await prisma.ordenTrabajo.findMany({
      where: { agendaId },
      select: { id: true, clave: true, estado: true, jsonOT: true, estadoOT: { select: { estado: true } } }
    })
    const snapshot = buildComprobanteOtStatusSnapshot(allAgendaOts)
    if (Object.keys(snapshot).length > 0) {
      const currentComprobante =
        agenda.comprobanteVisitaJSON && typeof agenda.comprobanteVisitaJSON === 'object'
          ? (agenda.comprobanteVisitaJSON as Record<string, any>)
          : {}
      await prisma.agenda.update({
        where: { id: agendaId },
        data: {
          comprobanteVisitaJSON: {
            ...currentComprobante,
            [COMPROBANTE_OT_SNAPSHOT_KEY]: snapshot
          }
        }
      })
    }
  }
  await updateNotification(agendaId, { status: 'sending', recipient, startedAt: new Date().toISOString() })
  try {
    const attachments: Array<{
      filename: string
      content: Buffer
      contentType: string
    }> = []
    const comprobanteResponse = await getComprobanteVisitaPdf(
      new Request(`http://internal/api/agenda/${agendaId}/comprobante-pdf`),
      { params: { id: String(agendaId) } }
    )
    if (!comprobanteResponse.ok) {
      throw new Error(`No se pudo generar el comprobante de visita: ${comprobanteResponse.status}`)
    }
    attachments.push({
      filename: getFileName(comprobanteResponse, `Comprobante_Visita_${agendaId}.pdf`),
      content: Buffer.from(await comprobanteResponse.arrayBuffer()),
      contentType: 'application/pdf'
    })
    for (const ot of agenda.ordenesTrabajo) {
      const response = await getOrdenTrabajoPdf(
        new Request(`http://internal/api/ot/${ot.id}/pdf`),
        { params: { id: ot.id } }
      )
      if (!response.ok) {
        throw new Error(`No se pudo generar la OT ${ot.clave}: ${response.status}`)
      }
      attachments.push({
        filename: getFileName(response, `${ot.tipoOT?.codigo || 'OT'}_${ot.numeroCorrelativo || ot.clave}.pdf`),
        content: Buffer.from(await response.arrayBuffer()),
        contentType: 'application/pdf'
      })
    }
    const comprobante = agenda.comprobanteVisitaJSON as Record<string, any>
    const acep = comprobante.ACEPVISITA || {}
    const fecha = agenda.fechaInicio
      ? new Date(agenda.fechaInicio).toLocaleDateString('es-CL')
      : new Date().toLocaleDateString('es-CL')
    const orders = agenda.ordenesTrabajo.map(ot => ({
      correlativo: ot.numeroCorrelativo
        ? String(ot.numeroCorrelativo).padStart(6, '0')
        : ot.clave,
      descripcion: ot.tipoOT?.descripcion || ot.tipoOT?.codigo || 'Orden de trabajo',
      formato: 'Formato Digital'
    }))
    const info = await sendEmail({
      to: recipient,
      cc: ['app.pampaustral@gmail.com', 'contactopampaustral@gmail.com'],
      subject: `Laboratorio Pampa Austral - Visita ${agendaId} completada`,
      html: getServiceCompletionEmailTemplate({
        clientName: agenda.cliente?.nombreCliente || 'Cliente',
        fecha,
        hora: acep.hora_salida || agenda.horaSalida || '',
        projectName: agenda.obra?.nombreObra || String(agenda.obra?.numeroObra || ''),
        projectLocation: agenda.obra?.direccion || agenda.direccion || '',
        tecnicoName: agenda.asignados.find(item => item.esPrincipal)?.user?.name ||
          agenda.asignados[0]?.user?.name ||
          'Laboratorista de terreno',
        recepcionName: acep.nombre_persona_recibe || 'Cliente',
        orders
      }),
      attachments
    })
    await updateNotification(agendaId, {
      status: 'sent',
      recipient,
      sentAt: new Date().toISOString(),
      messageId: String(info.messageId || ''),
      attachmentsCount: attachments.length,
      cc: ['app.pampaustral@gmail.com', 'contactopampaustral@gmail.com']
    })
    console.info('[visit-email] correo enviado. agendaId:', agendaId, 'attachments:', attachments.length)
  } catch (error: any) {
    const message = String(error?.message || error)
    console.error('[visit-email] error enviando correo. agendaId:', agendaId, message)
    await updateNotification(agendaId, {
      status: 'failed',
      recipient,
      failedAt: new Date().toISOString(),
      error: message.slice(0, 1000)
    }).catch(updateError => console.error('[visit-email] no se pudo registrar el error:', updateError))
  }
}

export const queueVisitCompletionEmail = (agendaId: number) => {
  setImmediate(() => {
    void sendVisitCompletionEmail(agendaId)
  })
}
