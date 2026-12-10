import { NextResponse } from 'next/server'
import { describeTipoProbeta, loadMuestreosConRetiro } from '@/lib/lab-muestreos'
import { ordenTrabajoTarjetasToLegacyString } from '@/lib/orden-trabajo-tarjetas'
import { requireHybridAuth } from '@/lib/auth-guard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': 'https://localhost',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Credentials': 'true'
  }
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders() })
}

export async function GET(request: Request) {
  const guard = await requireHybridAuth(request, { anyPermissions: ['agenda.read', 'control.read'], corsHeaders: corsHeaders(request.headers.get('origin')) })
  if (!guard.ok) return guard.response
  try {
    const { searchParams } = new URL(request.url)
    const obraId = searchParams.get('obraId')

    process.stdout.write('\n====================================================\n')
    process.stdout.write('=== GET MUESTREOS SIN RETIRAR - ENDPOINT CALLED ===\n')
    process.stdout.write(`obraId: ${obraId}\n`)
    process.stdout.write('====================================================\n')

    if (!obraId) {
      process.stdout.write('⚠️ No obraId parameter, returning empty array\n')
      return NextResponse.json({ data: [] }, { headers: corsHeaders() })
    }

    // Buscar órdenes de trabajo con hormigón fresco o testigos que NO tengan retiro de probeta
    process.stdout.write(`🔍 Buscando muestreos sin retirar para obra: ${obraId}\n`)
    
    const muestreosSinRetirar = await loadMuestreosConRetiro({
      obra: { obraId: parseInt(obraId, 10) },
      sinRetiro: true,
      sortDirection: 'desc',
      take: 50
    })

    process.stdout.write(`✅ Found ${muestreosSinRetirar.length} muestreos sin retirar\n`)

    if (muestreosSinRetirar.length > 0) {
      process.stdout.write('\n📦 MUESTREOS SIN RETIRAR:\n')
      muestreosSinRetirar.forEach((item, idx) => {
        const tipo = item.orden.hormigonFresco ? 'Hormigón Fresco' : 'Testigos'
        const tarjeta = ordenTrabajoTarjetasToLegacyString(item.orden.numeroTarjeta) || 'Sin tarjeta'
        process.stdout.write(`  [${idx + 1}] OT: ${item.orden.clave} | Tipo: ${tipo} | Tarjeta: ${tarjeta} | Fecha: ${item.orden.createdAt.toISOString().split('T')[0]}\n`)
      })
    }

    // Transformar datos
    const resultados = muestreosSinRetirar.map(({ orden, respuesta, retirada }) => {
      const hormigon = orden.hormigonFresco
      const testigo = orden.testigos
      const tipo = hormigon || orden.fklbdocver.startsWith('R-12-39') ? 'Hormigón Fresco' : testigo ? 'Testigos' : 'Muestreo'
      const descripcion = hormigon 
        ? `${hormigon.tipoHormigon || ''} - ${hormigon.elementoHormigonado || ''}`.trim()
        : testigo 
        ? `${testigo.grado || ''} - ${testigo.elemento || ''}`.trim()
        : `${respuesta.tipo_hormigon || ''} - ${respuesta.elemento_hormigonado || ''}`.trim()

      const tarjetasRespuesta = Array.isArray(respuesta.nTarjetaArray)
        ? respuesta.nTarjetaArray.map((tarjeta: unknown) => String(tarjeta))
        : []
      const numeroTarjeta = ordenTrabajoTarjetasToLegacyString(orden.numeroTarjeta) ||
        tarjetasRespuesta.join(',') ||
        String(respuesta.num_tarjeta || '')

      return {
        OTNUMERO: orden.clave,
        FECHA: orden.createdAt,
        num_tarjeta: numeroTarjeta,
        descrip_tipo_probeta: describeTipoProbeta(respuesta.tipo_probeta),
        descripcion: descripcion,
        tipo_hormigon: hormigon?.tipoHormigon || testigo?.grado || respuesta.tipo_hormigon || '',
        cantidad_probetas: hormigon?.cantidadProbetas || respuesta.cantidad_probetas || 0,
        elemento: hormigon?.elementoHormigonado || testigo?.elemento || respuesta.elemento_hormigonado || '',
        retirada,
        RETIRADA: retirada
      }
    })

    process.stdout.write(`\n📊 Returning ${resultados.length} muestreos sin retirar\n`)
    if (resultados.length > 0) {
      process.stdout.write('📄 First result sample:\n')
      process.stdout.write(JSON.stringify(resultados[0], null, 2) + '\n')
    }

    return NextResponse.json({ data: resultados }, { headers: corsHeaders() })
  } catch (error) {
    process.stdout.write('❌ Error en muestreos-sin-retirar:\n')
    process.stdout.write(String(error) + '\n')
    console.error('❌ Error en muestreos-sin-retirar:', error)
    return NextResponse.json(
      { error: 'Error al obtener muestreos sin retirar' },
      { status: 500, headers: corsHeaders() }
    )
  }
}
