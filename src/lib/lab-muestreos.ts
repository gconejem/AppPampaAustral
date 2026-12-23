import { prisma } from '@/lib/prisma'
import { LAB_FORMULARIOS } from '@/lib/lab-formularios'
import {
  buildRetirosByMuestreoMap,
  getRespuestaFromJsonOT,
  resolveOtEstadoRetiroProbeta
} from '@/lib/ot-retiro-probeta'

type LoadMuestreosOptions = {
  obra: { numeroObra: string } | { obraId: number }
  sinRetiro: boolean
  sortDirection: 'asc' | 'desc'
  take: number
}

const opcionesTipoProbeta = JSON.parse(
  LAB_FORMULARIOS.find(formulario => formulario.CLAVE === 'R-12-39010')?.OPCIONES || '{"opciones":[]}'
).opciones.find((opcion: { nombre: string }) => opcion.nombre === 'Tipo de Probeta')?.opciones || []

const normalizeReference = (value: unknown) => String(value ?? '').trim()

export const describeTipoProbeta = (value: unknown) => {
  const codigo = normalizeReference(value)
  if (!codigo) return ''
  const option = opcionesTipoProbeta.find((item: { erp?: string; texto: string }) => item.erp === codigo)
  if (option) return option.texto
  const aliases: Record<string, string> = {
    'CILINDRO-15': 'Cilíndricas (300x150)',
    'PRISMA': 'Prismática (530x150)',
    'CUBO-15': 'Cúbica (150x150)',
    'CUBO-20': 'Cúbica (200x200)',
    'RILEM': 'Rilem (160x40x40)'
  }
  return aliases[codigo.toUpperCase()] || codigo
}

export const getMuestreosRetirados = (retiros: Array<{
  estado: string
  jsonOT: unknown
  numeroTarjeta?: string[] | null
  retiroProbeta: { otMuestreo: string | null } | null
}>) => {
  return new Set(buildRetirosByMuestreoMap(retiros).keys())
}

export const loadMuestreosConRetiro = async ({
  obra,
  sinRetiro,
  sortDirection,
  take
}: LoadMuestreosOptions) => {
  const agenda = { obra }
  const [muestreos, retiros] = await Promise.all([
    prisma.ordenTrabajo.findMany({
      where: {
        agenda,
        fklbdocver: { startsWith: 'R-12-39' }
      },
      include: {
        hormigonFresco: true,
        muestreoMaterial: true,
        testigos: true,
        retiroProbeta: true,
        agenda: {
          include: {
            obra: true
          }
        }
      },
      orderBy: {
        createdAt: sortDirection
      },
      take
    }),
    prisma.ordenTrabajo.findMany({
      where: {
        agenda,
        OR: [
          { fklbdocver: { startsWith: 'R-12-99' } },
          { retiroProbeta: { isNot: null } }
        ]
      },
      select: {
        estado: true,
        jsonOT: true,
        numeroTarjeta: true,
        retiroProbeta: {
          select: {
            otMuestreo: true
          }
        }
      }
    })
  ])
  const retirosByMuestreo = buildRetirosByMuestreoMap(retiros)
  const resultados = muestreos.map(orden => {
    const respuesta = getRespuestaFromJsonOT(orden.jsonOT)
    const estadoRetiro = resolveOtEstadoRetiroProbeta(orden, retirosByMuestreo)
    const retirada = estadoRetiro === 'RETIRADO' ? 1 : 0
    return {
      orden,
      respuesta,
      retirada
    }
  })
  return sinRetiro ? resultados.filter(item => item.retirada === 0) : resultados
}
