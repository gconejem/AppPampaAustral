// React Imports
import { useState, forwardRef, useEffect, useRef } from 'react'

// MUI Imports
import Grid from '@mui/material/Grid'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import type { TextFieldProps } from '@mui/material/TextField'

// Third-party Imports
import { format, addDays } from 'date-fns'

// Component Imports
import AppReactDatepicker from '@/libs/styles/AppReactDatepicker'

type CustomInputProps = TextFieldProps & {
    label: string
    end: Date | number | null | undefined
    start: Date | number | null | undefined
}

interface PickersRangeProps {
    selectedRange?: { start: Date | null; end: Date | null } | null
    onRangeChange?: (startDate: Date | null, endDate: Date | null) => void
}

const PickersRange = ({ selectedRange, onRangeChange }: PickersRangeProps) => {
    // States - Inicializar con fecha actual (hoy) para start y end
    const today = new Date()
    const [startDate, setStartDate] = useState<Date | null | undefined>(selectedRange?.start ?? today)
    const [endDate, setEndDate] = useState<Date | null | undefined>(selectedRange?.end ?? today)
    const [startDateRange, setStartDateRange] = useState<Date | null | undefined>(selectedRange?.start ?? today)
    const [endDateRange, setEndDateRange] = useState<Date | null | undefined>(selectedRange?.end ?? today)
    const lastEmittedRangeRef = useRef<{ startTime: number | null; endTime: number | null } | null>(null)

    // Notificar al componente padre sobre el rango inicial
    useEffect(() => {
        if (onRangeChange && !selectedRange && startDate && endDate) {
            lastEmittedRangeRef.current = { startTime: startDate.getTime(), endTime: endDate.getTime() }
            onRangeChange(startDate, endDate)
        }
    }, []) // Solo ejecutar al montar el componente

    // Sincronizar cuando el rango cambia externamente (por ejemplo, botón Hoy)
    useEffect(() => {
        if (!selectedRange) return
        const incomingStartTime = selectedRange.start ? selectedRange.start.getTime() : null
        const incomingEndTime = selectedRange.end ? selectedRange.end.getTime() : null
        if (
            lastEmittedRangeRef.current &&
            lastEmittedRangeRef.current.startTime === incomingStartTime &&
            lastEmittedRangeRef.current.endTime === incomingEndTime
        ) {
            return
        }
        lastEmittedRangeRef.current = { startTime: incomingStartTime, endTime: incomingEndTime }
        setStartDate(selectedRange.start)
        setEndDate(selectedRange.end)
    }, [selectedRange])

    const handleOnChange = (dates: any) => {
        const [start, end] = dates

        setStartDate(start)
        setEndDate(end)

        // Solo comunicar al padre cuando se haya completado la selección
        if (onRangeChange) {
            if (start && end) {
                // Si las fechas son iguales, es un día único
                const startStr = start.toDateString()
                const endStr = end.toDateString()

                if (startStr === endStr) {
                    // Día único - usar la misma fecha para inicio y fin
                    lastEmittedRangeRef.current = { startTime: start.getTime(), endTime: start.getTime() }
                    onRangeChange(start, start)
                } else {
                    // Rango de fechas - usar las fechas tal como están
                    lastEmittedRangeRef.current = { startTime: start.getTime(), endTime: end.getTime() }
                    onRangeChange(start, end)
                }
            } else if (start && !end) {
                // Solo se ha seleccionado el inicio, tratar como día único
                lastEmittedRangeRef.current = { startTime: start.getTime(), endTime: start.getTime() }
                onRangeChange(start, start)
            }
        }
    }

    const handleOnChangeRange = (dates: any) => {
        const [start, end] = dates

        setStartDateRange(start)
        setEndDateRange(end)
    }

    const CustomInput = forwardRef((props: CustomInputProps, ref) => {
        const { label, start, end, ...rest } = props

        const startDate = start ? format(start, 'dd/MM/yyyy') : ''
        const endDate = end ? ` - ${format(end, 'dd/MM/yyyy')}` : null

        const value = `${startDate}${endDate !== null ? endDate : ''}`

        return <TextField fullWidth inputRef={ref} {...rest} label={label} value={value} />
    })

    return (
        <Box>
            <Grid container spacing={3}>
                <Grid xs={12}>
                    <AppReactDatepicker
                        selectsRange
                        endDate={endDate as Date}
                        selected={startDate}
                        startDate={startDate as Date}
                        id='date-range-picker'
                        dateFormat='dd/MM/yyyy'
                        onChange={handleOnChange}
                        shouldCloseOnSelect={false}
                        customInput={
                            <CustomInput label='Rango de Fechas' start={startDate as Date | number} end={endDate as Date | number} />
                        }
                        boxProps={{
                            className: 'flex justify-center is-full',
                            sx: { '& .react-datepicker': { boxShadow: 'none !important', border: 'none !important' } }
                        }}
                    />
                </Grid>
            </Grid>
        </Box>
    )
}

export default PickersRange
