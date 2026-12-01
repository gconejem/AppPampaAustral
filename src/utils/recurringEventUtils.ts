import type { RecurringEventData } from '@/views/apps/calendar/modals/RecurringEventModal'
import { formatDateForBackendPreserveTime } from './dateUtils'

export interface RecurringEventInstance {
    fecha: Date
    fechaInicio: string
    fechaFin: string
}

/**
 * Genera todas las instancias de un evento recurrente
 */
export function generateRecurringEventInstances(config: RecurringEventData): RecurringEventInstance[] {
    const {
        fechaInicio,
        fechaFin,
        frecuencia,
        intervalo,
        diasSemana,
        fechaTermino,
        cantidadEventos
    } = config

    const instancias: RecurringEventInstance[] = []
    let count = 0
    const maxEvents = cantidadEventos || 1000
    const startBoundary = new Date(fechaInicio)
    const endBoundary = new Date(fechaTermino)
    endBoundary.setHours(23, 59, 59, 999)
    const rawDurationMs = fechaFin.getTime() - fechaInicio.getTime()
    const hasValidDuration = rawDurationMs >= 0 && rawDurationMs < 24 * 60 * 60 * 1000
    const buildEventEnd = (eventoInicio: Date): Date => {
        if (hasValidDuration) {
            return new Date(eventoInicio.getTime() + rawDurationMs)
        }
        const eventoFin = new Date(eventoInicio)
        eventoFin.setHours(fechaFin.getHours(), fechaFin.getMinutes(), fechaFin.getSeconds(), fechaFin.getMilliseconds())
        if (eventoFin < eventoInicio) {
            eventoFin.setDate(eventoFin.getDate() + 1)
        }
        return eventoFin
    }

    if (frecuencia === 'semanal') {
        const weekStart = new Date(fechaInicio)
        weekStart.setHours(0, 0, 0, 0)
        weekStart.setDate(weekStart.getDate() - weekStart.getDay()) // Ir al domingo de esa semana
        const sortedDias = [...diasSemana].sort((a, b) => a - b)
        let iterations = 0

        while (count < maxEvents && weekStart <= endBoundary && iterations < 2000) {
            for (const dia of sortedDias) {
                if (count >= maxEvents) break
                const eventoInicio = new Date(weekStart)
                eventoInicio.setDate(weekStart.getDate() + dia)
                // Siempre preservar la hora original del evento (incluyendo 00:00 si fue seleccionada)
                eventoInicio.setHours(fechaInicio.getHours(), fechaInicio.getMinutes(), fechaInicio.getSeconds(), fechaInicio.getMilliseconds())

                if (eventoInicio >= startBoundary && eventoInicio <= endBoundary) {
                    const eventoFin = buildEventEnd(eventoInicio)
                    instancias.push({
                        fecha: new Date(eventoInicio),
                        fechaInicio: formatDateForBackendPreserveTime(eventoInicio),
                        fechaFin: formatDateForBackendPreserveTime(eventoFin)
                    })
                    count++
                }
            }

            weekStart.setDate(weekStart.getDate() + (7 * intervalo))
            iterations++
        }
    } else {
        const currentDate = new Date(fechaInicio)
        let iterations = 0

        while (count < maxEvents && currentDate <= endBoundary && iterations < 2000) {
            const eventoInicio = new Date(currentDate)
            // Siempre preservar la hora original del evento (incluyendo 00:00 si fue seleccionada)
            eventoInicio.setHours(fechaInicio.getHours(), fechaInicio.getMinutes(), fechaInicio.getSeconds(), fechaInicio.getMilliseconds())
            if (eventoInicio <= endBoundary) {
                const eventoFin = buildEventEnd(eventoInicio)
                instancias.push({
                    fecha: new Date(eventoInicio),
                    fechaInicio: formatDateForBackendPreserveTime(eventoInicio),
                    fechaFin: formatDateForBackendPreserveTime(eventoFin)
                })
                count++
            }
            if (frecuencia === 'diaria') {
                currentDate.setDate(currentDate.getDate() + intervalo)
            } else if (frecuencia === 'mensual') {
                currentDate.setMonth(currentDate.getMonth() + intervalo)
            }
            iterations++
        }
    }

    return instancias.sort((a, b) => a.fecha.getTime() - b.fecha.getTime())
}

/**
 * Valida la configuración de un evento recurrente
 */
export function validateRecurringConfig(config: RecurringEventData): string[] {
    const errors: string[] = []

    if (!config.fechaInicio) {
        errors.push('La fecha de inicio es requerida')
    }

    if (!config.fechaFin) {
        errors.push('La fecha de fin es requerida')
    }

    if (!config.fechaTermino) {
        errors.push('La fecha de término es requerida')
    }

    if (config.fechaInicio && config.fechaTermino) {
        const startDay = new Date(config.fechaInicio)
        startDay.setHours(0, 0, 0, 0)
        const endDay = new Date(config.fechaTermino)
        endDay.setHours(23, 59, 59, 999)
        if (startDay > endDay) {
            errors.push('La fecha de término debe ser posterior a la fecha de inicio')
        }
    }

    if (config.intervalo < 1) {
        errors.push('El intervalo debe ser mayor a 0')
    }

    if (config.frecuencia === 'semanal' && config.diasSemana.length === 0) {
        errors.push('Debe seleccionar al menos un día de la semana')
    }

    if (config.cantidadEventos && config.cantidadEventos < 1) {
        errors.push('La cantidad de eventos debe ser mayor a 0')
    }

    return errors
}

/**
 * Obtiene una descripción legible de la configuración recurrente
 */
export function getRecurringDescription(config: RecurringEventData): string {
    const { frecuencia, intervalo, diasSemana } = config

    if (frecuencia === 'diaria') {
        return intervalo === 1 ? 'Todos los días' : `Cada ${intervalo} días`
    }

    if (frecuencia === 'semanal') {
        const diasNombres = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
        const diasSeleccionados = diasSemana.map(dia => diasNombres[dia]).join(', ')

        if (intervalo === 1) {
            return `Todas las semanas los ${diasSeleccionados}`
        } else {
            return `Cada ${intervalo} semanas los ${diasSeleccionados}`
        }
    }

    if (frecuencia === 'mensual') {
        return intervalo === 1 ? 'Todos los meses' : `Cada ${intervalo} meses`
    }

    return 'Configuración no válida'
}
