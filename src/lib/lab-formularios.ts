export type LabFormulario = {
  CLAVE: string
  FORMULARIO: string
  DOCVERSION?: string
  APROBADO?: string
  APROFECHA?: string
  OPCIONES: string
  ESTADO: string
  TIPO: string
  IDREPORT?: string
}

// Fuente única para los formularios mock (LBDOCVER) usados por AppLab.
// Se mantiene como data estática porque aún no existe tabla/seed equivalente.
export const LAB_FORMULARIOS: LabFormulario[] = [
  {
    CLAVE: 'R-12-03001',
    FORMULARIO: 'R-12-03',
    DOCVERSION: '1',
    APROBADO: 'Juan Salas',
    APROFECHA: '19-02-2021',
    OPCIONES: JSON.stringify({
      formulario: 'Densidades',
      codigo: 'DENSD',
      version: '1.0',
      opciones: [
        {
          nombre: 'Tipo Medición',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: '15 seg' },
            { posicion: 2, texto: '30 seg' },
            { posicion: 3, texto: '45 seg' },
            { posicion: 4, texto: '60 seg' },
            { posicion: 5, texto: '75 seg' },
            { posicion: 6, texto: '90 seg' },
            { posicion: 7, texto: '105 seg' },
            { posicion: 8, texto: '120 seg' }
          ]
        },
        {
          nombre: 'entre',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Calle' },
            { posicion: 2, texto: 'Pasaje' },
            { posicion: 3, texto: 'Cámaras' },
            { posicion: 4, texto: 'Nudos' },
            { posicion: 5, texto: 'Ejes' },
            { posicion: 6, texto: 'Georeferencia' },
            { posicion: 7, texto: 'Km.' }
          ]
        },
        {
          nombre: 'faja',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Derecho' },
            { posicion: 2, texto: 'Izquierdo' },
            { posicion: 3, texto: 'Norte' },
            { posicion: 4, texto: 'Sur' },
            { posicion: 5, texto: 'Oriente' },
            { posicion: 6, texto: 'Poniente' },
            { posicion: 7, texto: 'Nor-Oriente' },
            { posicion: 8, texto: 'Sur-Oriente' },
            { posicion: 9, texto: 'Nor-Poniente' },
            { posicion: 10, texto: 'Sur-Poniente' },
            { posicion: 11, texto: 'Faja Única' },
            { posicion: 12, texto: 'Centro' },
            { posicion: 13, texto: 'No Aplica' }
          ]
        },
        {
          nombre: 'profundidad',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: '5 cm' },
            { posicion: 2, texto: '10 cm' },
            { posicion: 3, texto: '15 cm' },
            { posicion: 4, texto: '20 cm' },
            { posicion: 5, texto: '25 cm' },
            { posicion: 6, texto: '30 cm' }
          ]
        },
        {
          nombre: 'Item',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Bases Granular', erp: 'S401' },
            { posicion: 2, texto: 'Cama de Apoyo', erp: 'S402' },
            { posicion: 3, texto: 'Cama de Arena', erp: 'S403' },
            { posicion: 4, texto: 'Mejoramiento', erp: 'S404' },
            { posicion: 5, texto: 'Relleno', erp: 'S405' },
            { posicion: 6, texto: 'Sello', erp: 'S466' },
            { posicion: 7, texto: 'Sub base', erp: 'S410' },
            { posicion: 8, texto: 'Sub rasante', erp: 'S411' },
            { posicion: 9, texto: 'Terraplen', erp: 'S412' },
            { posicion: 10, texto: 'Carpeta granular', erp: 'S413' },
            { posicion: 11, texto: 'Carpeta de rodado', erp: 'S414' },
            { posicion: 12, texto: 'Plataforma', erp: 'S415' }
          ]
        },
        {
          nombre: 'DescripVisual',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Seco' },
            { posicion: 2, texto: 'Húmedo' },
            { posicion: 3, texto: 'Suelto' },
            { posicion: 4, texto: 'Con nidos de piedra' },
            { posicion: 5, texto: 'Saturado' },
            { posicion: 6, texto: 'Terminación superficial gruesa' },
            { posicion: 7, texto: 'Terminación superficial fina' },
            { posicion: 8, texto: 'Sin Observaciones' }
          ]
        }
      ]
    }),
    ESTADO: 'A',
    TIPO: 'D',
    IDREPORT: 'Densidades'
  },
  {
    CLAVE: 'R-12-27001',
    FORMULARIO: 'R-12-27',
    DOCVERSION: '1',
    APROBADO: 'Juan Salas',
    APROFECHA: '19-02-2021',
    OPCIONES: JSON.stringify({
      formulario: 'OT Muestreo Suelo',
      codigo: 'R-12-27',
      version: '1.0',
      opciones: [
        {
          nombre: 'servicios',
          tipo: 'select',
          opciones: [
            { codigo_erp: '1004', descripcion: 'Granulometría', norma: '(8.102.1. junio 2022. MC-V8)', area: 'Suelo' },
            { codigo_erp: '1005', descripcion: 'Proctor Modificado', norma: '(NCh 1534/2 Of.1979)', area: 'Suelo' },
            { codigo_erp: '1008', descripcion: 'Límite Atterberg', norma: '(NCh 1517/1 Of.79 y NCh 1517/2 Of.79)', area: 'Suelo' },
            { codigo_erp: '1009', descripcion: 'CBR', norma: '(NCh 1852 Of.1981)', area: 'Suelo' },
            { codigo_erp: '1010', descripcion: 'Desgaste de los Ángeles', norma: '(NCh 1369-2010)', area: 'Suelo' },
            { codigo_erp: '1057', descripcion: 'Cubicidad de Partículas', norma: '(Método 8.202.6. Junio 2022. Manual de Carreteras Vol.8)', area: 'Suelo' },
            { codigo_erp: '1011', descripcion: 'Clasificación', norma: '(AASHTO - USCS)', area: 'Suelo' },
            { codigo_erp: '1060', descripcion: 'Sales solubles', norma: '(Método 8.202.14. Junio 2025.Manual de Carreteras Vol.8)', area: 'Suelo' },
            { codigo_erp: '1012', descripcion: 'Peso Específico (densidad de partículas sólidas)', norma: '(NCh 1532 Of.1980)', area: 'Suelo' },
            { codigo_erp: '1013', descripcion: 'Humedad Natural', norma: '(NCh 1515 Of. 1979)', area: 'Suelo' },
            { codigo_erp: '1014', descripcion: 'Densidad Natural', norma: '(ASTM D7263-21)', area: 'Suelo' },
            { codigo_erp: '1041', descripcion: 'Corte Directo', norma: '(ASTM D3080/D3080M-23)', area: 'Suelo' },
            { codigo_erp: '1042', descripcion: 'Compresión No Confinada', norma: '(ASTM D2166/D2166-M-24)', area: 'Suelo' },
            { codigo_erp: '1006', descripcion: 'Densidad Relativa', norma: '(ASTM D4253-16e1 y ASTM D4254-16)', area: 'Suelo' },
            { codigo_erp: '1043', descripcion: 'Consolidación Edométrico', norma: '(ASTM D2435/D2435M-25)', area: 'Suelo' },
            { codigo_erp: '1007', descripcion: 'Proctor Estándar', norma: '(NCh 1534/1.Of79)', area: 'Suelo' },
            { codigo_erp: '1049', descripcion: 'Calcinación', norma: '(5.201. Diciembre 2003. MC-V5)', area: 'Suelo' },
            { codigo_erp: '1044', descripcion: 'Triaxial CIU', norma: '(ASTM D4767-11 (2020))', area: 'Suelo' },
            { codigo_erp: '1045', descripcion: 'Triaxial CID', norma: '(ASTM D7181-20)', area: 'Suelo' },
            { codigo_erp: '1054', descripcion: 'Hidrometría', norma: '(ASTM D7928-2021)', area: 'Suelo' },
            { codigo_erp: '1051', descripcion: 'Presión por Hinchamiento', norma: '(ASTM D4546-3)', area: 'Suelo' },
            { codigo_erp: '1046', descripcion: 'Coeficiente de Permeabilidad', norma: '(ASTM D2434-2000)', area: 'Suelo' },
            { codigo_erp: '1050', descripcion: 'Hinchamiento Libre', norma: '(ASTM D4546)', area: 'Suelo' },
            { codigo_erp: '5011', descripcion: 'Impurezas orgánicas', norma: '(NCh166.Of2009)', area: 'Aridos' },
            { codigo_erp: '5012', descripcion: 'Equivalente de Arena', norma: '(NCh1325:2010)', area: 'Aridos' },
            { codigo_erp: '5005', descripcion: 'Sales solubles', norma: '(Método 8.202.14. Junio 2025.  Manual de Carreteras Vol.8)', area: 'Aridos' },
            { codigo_erp: '5014', descripcion: 'Partículas Desmenuzables', norma: '(NCh1327.Of77)', area: 'Aridos' },
            { codigo_erp: '5004', descripcion: 'Desintegración Método de los sulfatos', norma: '(NCh1328.Of77)', area: 'Aridos' },
            { codigo_erp: '5010', descripcion: 'Material fino menor a 0.080 mm', norma: '(NCh1223.Of77)', area: 'Aridos' },
            { codigo_erp: '5006', descripcion: 'Densidad Aparente', norma: '(NCh1116:2008)', area: 'Aridos' },
            { codigo_erp: '5008', descripcion: 'Densidad Real. Neta y Absorción de las Gravas', norma: '(NCh1117.Of2010)', area: 'Aridos' },
            { codigo_erp: '5009', descripcion: 'Densidad Real. Neta y Absorción de las Arenas', norma: '(NCh1239:2009)', area: 'Aridos' },
            { codigo_erp: '5013', descripcion: 'Determinación de Huecos', norma: '(NCh1326:2012)', area: 'Aridos' },
            { codigo_erp: '5015', descripcion: 'Coeficiente volumétrico medio de las gravas', norma: '(NCh1511.Of80)', area: 'Aridos' },
            { codigo_erp: '5017', descripcion: 'Indice de Trituración', norma: '(8.202.8. Diciembre 2003. MC-V8)', area: 'Aridos' },
            { codigo_erp: '4007', descripcion: 'Ensayo Soleras (03 unidades)', norma: 'Código MINVU Nº332, 2008, 6.5.4.1 y 6.5.4.2.', area: 'Elem. y Componentes' },
            { codigo_erp: '4010', descripcion: 'Ensayo Adocretos (10 unidades)', norma: '(Código MINVU Nº332, 2008 Puntos 6.2.5)', area: 'Elem. y Componentes' },
            { codigo_erp: '4009', descripcion: 'Ensayo de Baldosas (10 unidades)', norma: '(NCh 187.Of2010)', area: 'Elem. y Componentes' },
            { codigo_erp: '4008', descripcion: 'Ensayo Solerillas (03 unidades)', norma: '(Código MINVU Nº332, 2008 Puntos 6.6.4)', area: 'Elem. y Componentes' },
            { codigo_erp: '4013', descripcion: 'Ensayo de Ladrillos Arcillosos (30 unidades)', norma: '', area: 'Elem. y Componentes' },
            { codigo_erp: '4014', descripcion: 'Ensayo de Ladrillos Cerámicos (30 unidades)', norma: '(NCh167.Of2001)', area: 'Elem. y Componentes' },
            { codigo_erp: '4012', descripcion: 'Ensayo de Bloques Huecos de Hormigón de Cemento', norma: '(NCh 182-2008)', area: 'Elem. y Componentes' },
            { codigo_erp: '1015', descripcion: 'CBR Natural', norma: '(Adaptación a NCh 1852 Of.81)', area: 'Suelo' },
            { codigo_erp: '', descripcion: 'Otros', norma: '', area: 'otros' }
          ]
        },
        {
          nombre: 'procedimiento',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Acopio' },
            { posicion: 2, texto: 'Cancha Extendida' },
            { posicion: 3, texto: 'Cordón' },
            { posicion: 4, texto: 'Calicata' },
            { posicion: 5, texto: 'En Vehiculo' },
            { posicion: 6, texto: 'En Silos' },
            { posicion: 7, texto: 'Tolvas' },
            { posicion: 8, texto: 'Depósitos' },
            { posicion: 9, texto: 'Otro (especificar)' }
          ]
        }
      ]
    }),
    ESTADO: 'A',
    TIPO: 'D',
    IDREPORT: 'MuestreoSuelo'
  },
  {
    CLAVE: 'R-12-31004',
    FORMULARIO: 'R-12-31',
    DOCVERSION: '4',
    APROBADO: 'Juan Salas',
    APROFECHA: '19-02-2021',
    OPCIONES: JSON.stringify({
      formulario: 'Extracion Asfalto',
      opciones: [
        {
          nombre: 'metodo',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Centrifugado' },
            { posicion: 2, texto: 'Ignición (MOP)' }
          ]
        }
      ]
    }),
    ESTADO: 'A',
    TIPO: 'D',
    IDREPORT: 'Asfalto'
  },
  {
    CLAVE: 'R-12-34001',
    FORMULARIO: 'R-12-34',
    DOCVERSION: '1',
    APROBADO: 'Juan Salas',
    APROFECHA: '19-02-2021',
    OPCIONES: JSON.stringify({
      formulario: 'Orden de Trabajo General',
      codigo: 'R-12-34',
      version: '1.0',
      opciones: [
        {
          nombre: 'ensayos',
          tipo: 'select',
          opciones: [
            { descripcion: 'Control Hi-Lo', norma: '(8.502.4, Dic.2003, MC-V8)', area: 'Hormigon' },
            { descripcion: 'D.Aparente del Hormigón Fresco', norma: '(NCh1564.Of2009)', area: 'Hormigon' },
            { descripcion: 'Determinacion de la Uniformidad', norma: '(NCh 1789.Of1986)', area: 'Hormigon' },
            { descripcion: 'Control Docilidad Cono de Abrams', norma: '(NCh 1019.Of 2009)', area: 'Hormigon' },
            { descripcion: 'Índice esclerométrico', norma: '(NCh1565.Of2009)', area: 'Hormigon' },
            { descripcion: 'Ensayo Traccion de Pernos', norma: '(ASTM D4435-84)', area: 'Hormigon' },
            { descripcion: 'Retrorreflectancia', norma: 'No Aplica', area: 'Hormigon' },
            { descripcion: 'Otro', norma: 'No Aplica', area: 'Hormigon' },
            { descripcion: 'Densidad Nuclear', norma: '(8.502.9, Diciembre 2003, MC - V8)', area: 'Asfalto' },
            { descripcion: 'Densidad cono de Arena', norma: '(NCh 1516.Of79)', area: 'Suelo' },
            { descripcion: 'Circulo de Arena', norma: '(8.502.14, Diciembre 2003, MC-V8)', area: 'Asfalto' },
            { descripcion: 'Control Riego Asfaltico', norma: '(5.401 - 5.402, Dic. 2003, MC-V5)', area: 'Asfalto' },
            { descripcion: 'Control Temperatura', norma: '(5.408, Dic. 2003, MC-V5)', area: 'Asfalto' },
            { descripcion: 'Control de aridos DTS', norma: '', area: 'Asfalto' },
            { descripcion: 'Control Hi-LO', norma: '(8.502.4, Dic.2003, MC-V8)', area: 'Asfalto' },
            { descripcion: 'Otro', norma: 'No Aplica', area: 'Asfalto' },
            { descripcion: 'Estudio Mecanica de Suelo', norma: '(NCh 1508.Of2014)', area: 'Suelo' },
            { descripcion: 'Estratigrafia', norma: '(2.503.202, MC-V2-2015; NCh 3364-2014)', area: 'Suelo' },
            { descripcion: 'Sondaje', norma: '(NCh 433:1996 Mod.2009 No Nch 3364:2014)', area: 'Suelo' },
            { descripcion: 'Ensayo Placa de Carga', norma: '(8.102.14, Dic. 2003, MC - V8)', area: 'Suelo' },
            { descripcion: 'Macrogranulometria', norma: '(2.503.304, Dic. 2003, MC-V2)', area: 'Suelo' },
            { descripcion: 'Macrodensidad Proc. basado en', norma: '(NCh 1519 of 79)', area: 'Suelo' },
            { descripcion: 'Penetometro Dinamico', norma: '(8.102.12, Dic. 2003, MC-V8)', area: 'Suelo' },
            { descripcion: 'Ensayo Porchet', norma: '(Tec. Anternativas MINVU)', area: 'Suelo' },
            { descripcion: 'Absorción', norma: '(Mét. Ing.Sanitaria)', area: 'Suelo' },
            { descripcion: 'Ensayo Remi', norma: '(Manual de aplicaciones téc. geofisicas)', area: 'Suelo' },
            { descripcion: 'Otro', norma: 'No Aplica', area: 'Suelo' },
            { descripcion: 'Riedel Weber', norma: '(8.302.30, Diciembre 2003, MC - V8)', area: 'Asfalto' },
            { descripcion: 'Adherencia Metodo Estatico', norma: '(8.302.29, Diciembre 2003, MC -V8)', area: 'Asfalto' },
            { descripcion: 'Adherencia Metodo Dinámico', norma: '(8.302.31, Diciembre 2003 MC-V8)', area: 'Asfalto' },
            { descripcion: 'Densidad de las mezclas sin compactar', norma: '(8.302.37, Diciembre 2003, MC-V8)', area: 'Asfalto' },
            { descripcion: 'Compactacion probetas Marshall', norma: '(8.302.40, Diciembre 2003, MC-V8)', area: 'Asfalto' },
            { descripcion: 'Estabilidad probetas Marshall', norma: '(8.302.40, Diciembre 2003, MC-V8)', area: 'Asfalto' },
            { descripcion: 'Fluencia probetas Marshall', norma: '(8.302.40, Diciembre 2003, MC-V8)', area: 'Asfalto' }
          ]
        }
      ]
    }),
    ESTADO: 'A',
    TIPO: 'D',
    IDREPORT: 'OTGeneral'
  },
  {
    CLAVE: 'R-12-39010',
    FORMULARIO: 'R-12-39',
    DOCVERSION: '10',
    APROBADO: 'Juan Salas',
    APROFECHA: '19-02-2021',
    OPCIONES: JSON.stringify({
      formulario: 'Hormigon Fresco Muestreo',
      codigo: 'HFRE-M',
      version: '1.0',
      opciones: [
        {
          nombre: 'Muestreado por',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Laboratorio' },
            { posicion: 2, texto: 'Cliente' }
          ]
        },
        {
          nombre: 'Regla',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'L-0-01' },
            { posicion: 2, texto: 'L-0-07' },
            { posicion: 3, texto: 'L-0-08' },
            { posicion: 4, texto: 'L-0-09' },
            { posicion: 5, texto: 'L-0-10' },
            { posicion: 6, texto: 'L-0-11' },
            { posicion: 7, texto: 'L-0-12' },
            { posicion: 8, texto: 'L-0-13' },
            { posicion: 9, texto: 'L-0-14' },
            { posicion: 10, texto: 'L-0-15' },
            { posicion: 11, texto: 'L-0-17' },
            { posicion: 12, texto: 'L-0-22' },
            { posicion: 13, texto: 'L-0-23' },
            { posicion: 14, texto: 'L-0-27' },
            { posicion: 15, texto: 'L-0-30' },
            { posicion: 16, texto: 'L-0-31' }
          ]
        },
        {
          nombre: 'Termometro',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'T-0-05' },
            { posicion: 2, texto: 'T-0-06' },
            { posicion: 3, texto: 'T-0-32' },
            { posicion: 4, texto: 'T-0-33' },
            { posicion: 5, texto: 'T-0-34' },
            { posicion: 6, texto: 'T-0-35' },
            { posicion: 7, texto: 'T-0-36' },
            { posicion: 8, texto: 'T-0-38' },
            { posicion: 9, texto: 'T-0-39' },
            { posicion: 10, texto: 'T-0-40' },
            { posicion: 11, texto: 'T-0-41' },
            { posicion: 12, texto: 'T-0-42' },
            { posicion: 13, texto: 'T-0-43' },
            { posicion: 14, texto: 'T-0-46' },
            { posicion: 15, texto: 'T-0-47' }
          ]
        },
        {
          nombre: 'Cono de Abrams',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'L-0-45' },
            { posicion: 2, texto: 'L-0-49' },
            { posicion: 3, texto: 'L-0-50' },
            { posicion: 4, texto: 'L-0-51' },
            { posicion: 5, texto: 'L-0-52' },
            { posicion: 6, texto: 'L-0-53' },
            { posicion: 7, texto: 'L-0-54' },
            { posicion: 8, texto: 'L-0-55' },
            { posicion: 9, texto: 'L-0-56' },
            { posicion: 10, texto: 'L-0-57' },
            { posicion: 11, texto: 'L-0-58' },
            { posicion: 12, texto: 'L-0-59' },
            { posicion: 13, texto: 'L-0-60' },
            { posicion: 14, texto: 'L-0-61' }
          ]
        },
        {
          nombre: 'Vibradores',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'X-0-256' },
            { posicion: 2, texto: 'X-0-264' },
            { posicion: 3, texto: 'X-0-265' },
            { posicion: 4, texto: 'X-0-266' },
            { posicion: 5, texto: 'X-0-267' },
            { posicion: 6, texto: 'X-0-268' },
            { posicion: 7, texto: 'X-0-269' },
            { posicion: 8, texto: 'X-0-270' },
            { posicion: 9, texto: 'X-0-271' },
            { posicion: 10, texto: 'X-0-272' },
            { posicion: 11, texto: 'X-0-273' },
            { posicion: 12, texto: 'X-0-274' },
            { posicion: 13, texto: 'X-0-275' },
            { posicion: 14, texto: 'X-0-276' },
            { posicion: 15, texto: 'X-0-277' }
          ]
        },
        {
          nombre: 'Tipo de Probeta',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Prismática (530x150)', erp: '3MATHORVIG' },
            { posicion: 2, texto: 'Cúbica (200x200)', erp: '3MATHORC20' },
            { posicion: 3, texto: 'Cúbica (150x150)', erp: '3MATHORC15' },
            { posicion: 4, texto: 'Cilíndricas (300x150)', erp: '3MATHORPCI' },
            { posicion: 5, texto: 'Rilem (160x40x40)', erp: '3MATHORRIL' }
          ]
        },
        {
          nombre: 'Clima',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Soleado' },
            { posicion: 2, texto: 'Parcial' },
            { posicion: 3, texto: 'Nuboso' },
            { posicion: 4, texto: 'Neblina' },
            { posicion: 5, texto: 'Llovizna' },
            { posicion: 6, texto: 'LLuvia' },
            { posicion: 7, texto: 'Frío' }
          ]
        },
        {
          nombre: 'Ensayo Solicitado',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Compresión', erp: 'PH001' },
            { posicion: 2, texto: 'Flexión', erp: 'PH002' },
            { posicion: 3, texto: 'Hendimiento', erp: 'PH003' },
            { posicion: 4, texto: 'Compresión y Flexión (Rilem)', erp: 'PH004' }
          ]
        },
        {
          nombre: 'Tipo de transporte',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Camión Mixer' },
            { posicion: 2, texto: 'Betonera' },
            { posicion: 3, texto: 'H. Estacionaria' },
            { posicion: 4, texto: 'Acopio' },
            { posicion: 5, texto: 'Otro' }
          ]
        },
        {
          nombre: 'Tipo de Muestra',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Simple' },
            { posicion: 2, texto: 'Compuesta' }
          ]
        },
        {
          nombre: 'Procedencia Muestreo',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'H. Estacionaria' },
            { posicion: 2, texto: 'Camión Mezclador' },
            { posicion: 3, texto: 'Acopio' },
            { posicion: 4, texto: 'Otro' }
          ]
        },
        {
          nombre: 'Compactación Probeta',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Apisonado' },
            { posicion: 2, texto: 'Vibrado' }
          ]
        },
        {
          nombre: 'Tipo de Colocación',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Bombeado' },
            { posicion: 2, texto: 'Directo' },
            { posicion: 3, texto: 'Indirecto' }
          ]
        },
        {
          nombre: 'Características de la mezcla',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Seca' },
            { posicion: 2, texto: 'Plástica' },
            { posicion: 3, texto: 'Fluida' },
            { posicion: 4, texto: 'Otro' }
          ]
        },
        {
          nombre: 'Curado Inicial',
          tipo: 'checkbox',
          opciones: [
            { posicion: 1, texto: 'Polietileno' },
            { posicion: 2, texto: 'Caja térmica' },
            { posicion: 3, texto: 'Arpillera' },
            { posicion: 4, texto: 'Piscina' }
          ]
        }
      ]
    }),
    ESTADO: 'A',
    TIPO: 'D',
    IDREPORT: 'Hormigon'
  },
  {
    CLAVE: 'R-12-58004',
    FORMULARIO: 'R-12-58',
    DOCVERSION: '4',
    APROBADO: 'Juan Salas',
    APROFECHA: '19-02-2021',
    OPCIONES: JSON.stringify({
      formulario: 'Testigos',
      codigo: 'TESTIGO',
      version: '1.0',
      opciones: [
        {
          nombre: 'Testigo Normal',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Calzada' },
            { posicion: 2, texto: 'Acera' },
            { posicion: 3, texto: 'Acceso Vehicular' },
            { posicion: 4, texto: 'Ciclovia' },
            { posicion: 5, texto: 'Otro' }
          ]
        },
        {
          nombre: 'Testigo Empotrado',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Pilares' },
            { posicion: 2, texto: 'Losa' },
            { posicion: 3, texto: 'Cimiento' },
            { posicion: 4, texto: 'Sobrecimiento' },
            { posicion: 5, texto: 'Muro' },
            { posicion: 6, texto: 'Otro' }
          ]
        },
        {
          nombre: 'entre',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Calle' },
            { posicion: 2, texto: 'Pasaje' },
            { posicion: 3, texto: 'Cámaras' },
            { posicion: 4, texto: 'Nudos' },
            { posicion: 5, texto: 'Ejes' },
            { posicion: 6, texto: 'Georeferencia' },
            { posicion: 7, texto: 'Km.' }
          ]
        },
        {
          nombre: 'faja',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Derecho' },
            { posicion: 2, texto: 'Izquierdo' },
            { posicion: 3, texto: 'Norte' },
            { posicion: 4, texto: 'Sur' },
            { posicion: 5, texto: 'Oriente' },
            { posicion: 6, texto: 'Poniente' },
            { posicion: 7, texto: 'Nor-Oriente' },
            { posicion: 8, texto: 'Sur-Oriente' },
            { posicion: 9, texto: 'Nor-Poniente' },
            { posicion: 10, texto: 'Sur-Poniente' },
            { posicion: 11, texto: 'Faja Única' },
            { posicion: 12, texto: 'Centro' },
            { posicion: 13, texto: 'No Aplica' }
          ]
        },
        {
          nombre: 'grado',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'H-15' },
            { posicion: 2, texto: 'H-20' },
            { posicion: 3, texto: 'H-25' },
            { posicion: 4, texto: 'H-30' },
            { posicion: 5, texto: 'H-35' },
            { posicion: 6, texto: 'H-40' },
            { posicion: 7, texto: 'HF-4' },
            { posicion: 8, texto: 'HF-4.2' },
            { posicion: 9, texto: 'HF-4.5' },
            { posicion: 10, texto: 'HF-4.8' },
            { posicion: 11, texto: 'HF-5' },
            { posicion: 12, texto: 'HF-5.5' },
            { posicion: 13, texto: 'G-10' },
            { posicion: 14, texto: 'G-15' },
            { posicion: 15, texto: 'G-17' },
            { posicion: 16, texto: 'G-20' },
            { posicion: 17, texto: 'G-25' },
            { posicion: 18, texto: 'G-30' },
            { posicion: 19, texto: 'G-35' },
            { posicion: 20, texto: 'M 1:3' },
            { posicion: 21, texto: 'M 1:4' },
            { posicion: 22, texto: 'Otro' }
          ]
        },
        {
          nombre: 'Testigeras',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Z-0-11' },
            { posicion: 2, texto: 'Z-0-12' },
            { posicion: 3, texto: 'Z-0-13' },
            { posicion: 4, texto: 'Z-0-14' },
            { posicion: 5, texto: 'Z-0-28' },
            { posicion: 6, texto: 'Z-0-30' }
          ]
        }
      ]
    }),
    ESTADO: 'A',
    TIPO: 'D',
    IDREPORT: 'Testigos'
  },
  {
    CLAVE: 'R-12-69001',
    FORMULARIO: 'R-12-69',
    DOCVERSION: '1',
    APROBADO: 'Juan Salas',
    APROFECHA: '19-02-2021',
    OPCIONES: JSON.stringify({
      formulario: 'Dosificaciones',
      codigo: 'DOSIF',
      version: '1.0',
      opciones: [
        {
          nombre: 'grado',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'H-15' },
            { posicion: 2, texto: 'H-20' },
            { posicion: 3, texto: 'H-25' },
            { posicion: 4, texto: 'H-30' },
            { posicion: 5, texto: 'H-35' },
            { posicion: 6, texto: 'H-40' },
            { posicion: 7, texto: 'HF-4' },
            { posicion: 8, texto: 'HF-4.2' },
            { posicion: 9, texto: 'HF-4.5' },
            { posicion: 10, texto: 'HF-4.8' },
            { posicion: 11, texto: 'HF-5' },
            { posicion: 12, texto: 'HF-5.5' },
            { posicion: 13, texto: 'G-10' },
            { posicion: 14, texto: 'G-15' },
            { posicion: 15, texto: 'G-17' },
            { posicion: 16, texto: 'G-20' },
            { posicion: 17, texto: 'G-25' },
            { posicion: 18, texto: 'G-30' },
            { posicion: 19, texto: 'G-35' },
            { posicion: 20, texto: 'M 1:3' },
            { posicion: 21, texto: 'M 1:4' },
            { posicion: 22, texto: 'Otro' }
          ]
        },
        {
          nombre: 'Tipo Material',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Grava 11 / 2' },
            { posicion: 2, texto: 'Gravilla 1/2' },
            { posicion: 3, texto: 'Gravilla 3/4' },
            { posicion: 4, texto: 'Gravilla 3/8' },
            { posicion: 5, texto: 'Arena fina' },
            { posicion: 6, texto: 'Arena gruesa' },
            { posicion: 7, texto: 'Polvo roca' },
            { posicion: 8, texto: 'Otro' }
          ]
        }
      ]
    }),
    ESTADO: 'A',
    TIPO: 'D',
    IDREPORT: 'Dosificacion'
  },
  {
    CLAVE: 'R-12-99004',
    FORMULARIO: 'R-12-99',
    DOCVERSION: '10',
    APROBADO: 'Juan Salas',
    APROFECHA: '19-02-2021',
    OPCIONES: JSON.stringify({
      formulario: 'Retiro Probetas',
      codigo: 'R-12-99',
      version: '1.0',
      opciones: [
        {
          nombre: 'Condicion de transporte',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Cama de arena' },
            { posicion: 2, texto: 'Caja de traslado' }
          ]
        },
        {
          nombre: 'Condicion al finalizar',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Sin observaciones' },
            { posicion: 2, texto: 'Fisurada' },
            { posicion: 3, texto: 'Desnivelada' },
            { posicion: 4, texto: 'Desarmada' },
            { posicion: 5, texto: 'Pisada' },
            { posicion: 6, texto: 'Reseca o descubiertas' },
            { posicion: 7, texto: 'Movidas a otro sector' },
            { posicion: 8, texto: 'Extraviadas' },
            { posicion: 9, texto: 'Sin Marca' }
          ]
        }
      ]
    }),
    ESTADO: 'A',
    TIPO: 'D',
    IDREPORT: 'RetiroProbetas'
  },
  {
    CLAVE: 'X-1001',
    FORMULARIO: 'X-1',
    DOCVERSION: '1',
    APROBADO: 'Juan Salas',
    APROFECHA: '19-02-2021',
    OPCIONES: JSON.stringify({
      formulario: 'Cancelacion',
      codigo: 'X-1',
      version: '1.0',
      opciones: [
        {
          nombre: 'motivoCancelacion',
          tipo: 'select',
          opciones: [
            { posicion: 1, texto: 'Clima' },
            { posicion: 2, texto: 'Problema Interno (Pampa Austral)' },
            { posicion: 3, texto: 'Problema Planta (Hormigón)' },
            { posicion: 4, texto: 'Terreno no preparado (Cliente)' },
            { posicion: 5, texto: 'Otro' }
          ]
        }
      ]
    }),
    ESTADO: 'A',
    TIPO: 'D',
    IDREPORT: 'Suspendido'
  }
]

export type LabFormularioOptionItem = {
  posicion?: number
  texto?: string
  erp?: string
}

type LabFormularioOptionGroup = {
  nombre?: string
  tipo?: string
  opciones?: LabFormularioOptionItem[]
}

const parsedOptionsCache = new Map<string, LabFormularioOptionGroup[]>()

export const getLabFormularioOptions = (claveOrFormulario: string, groupName: string): LabFormularioOptionItem[] => {
  const key = claveOrFormulario.trim().toUpperCase()
  let groups = parsedOptionsCache.get(key)
  if (!groups) {
    const form = LAB_FORMULARIOS.find(f => f.CLAVE.toUpperCase() === key || f.FORMULARIO.toUpperCase() === key)
    if (form?.OPCIONES) {
      try {
        const parsed = JSON.parse(form.OPCIONES) as { opciones?: LabFormularioOptionGroup[] }
        groups = Array.isArray(parsed.opciones) ? parsed.opciones : []
      } catch {
        groups = []
      }
    } else {
      groups = []
    }
    parsedOptionsCache.set(key, groups)
  }
  const normalizedGroup = groupName.trim().toLowerCase()
  const group = groups.find(g => String(g.nombre || '').trim().toLowerCase() === normalizedGroup)
  return Array.isArray(group?.opciones) ? group.opciones : []
}

export const resolveLabFormularioOptionText = (
  claveOrFormulario: string,
  groupName: string,
  rawValue: unknown
): string => {
  const value = String(rawValue ?? '').trim()
  if (!value) return ''
  const normalized = value.toUpperCase()
  const options = getLabFormularioOptions(claveOrFormulario, groupName)
  const match = options.find(opt => String(opt.erp || '').trim().toUpperCase() === normalized)
  return match?.texto?.trim() || value
}

export const formatLabFormularioOptionWithCode = (
  claveOrFormulario: string,
  groupName: string,
  rawValue: unknown
): string => {
  const value = String(rawValue ?? '').trim()
  if (!value) return ''
  const normalized = value.toUpperCase()
  const options = getLabFormularioOptions(claveOrFormulario, groupName)
  const match = options.find(opt => String(opt.erp || '').trim().toUpperCase() === normalized)
  if (!match?.texto?.trim()) return value
  const code = String(match.erp || value).trim()
  return `${code} · ${match.texto.trim()}`
}
