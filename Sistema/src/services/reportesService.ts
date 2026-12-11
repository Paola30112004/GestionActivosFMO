import { jsPDF } from 'jspdf'
import { supabase } from '../lib/supabase'
import type { EstadoOperativo, TipoActivo } from '../types/database'

export type FiltroTipoReporte = 'TODOS' | TipoActivo
export type FiltroEstadoReporte = 'TODOS' | EstadoOperativo

export interface FilaReporteActivo {
  nro: number
  id: string
  codigoFmo: string
  serial: string
  tipo: TipoActivo
  tipoLabel: string
  marca: string
  modelo: string
  estadoCodigo: EstadoOperativo
  estadoLabel: string
  fichaCustodio: string
  nombreCustodio: string
  gerencia: string
  numeroSolicitud: string
  fechaEntrega: string
  incMonitor: boolean
  incTeclado: boolean
  incMouse: boolean
  incRegulador: boolean
  incBolso: boolean
  incDispRed: boolean
  resumenPerifericos: string
  actaPdf: 'Digitalizada' | 'Pendiente' | 'N/A'
  responsableTi: string
  observaciones: string
  fechaRegistro: string
}

export interface ResumenGerencia {
  gerencia: string
  total: number
  escritorio: number
  portatil: number
  porcentaje: number
}

export interface ResumenReporte {
  total: number
  enTaller: number
  asignados: number
  mantenimiento: number
  desincorporacion: number
  escritorio: number
  portatil: number
  conActa: number
  pendienteActa: number
  operatividadPct: number
  porGerencia: ResumenGerencia[]
}

export interface OpcionesExportacion {
  tipoReporte: FiltroTipoReporte
  estadoReporte: FiltroEstadoReporte
  emitidoPor?: string
  logoBase64?: string | null
}

const ETIQUETAS_ESTADO: Record<EstadoOperativo, string> = {
  DISPONIBLE_TALLER: 'Disponible en Taller',
  ASIGNADO_USUARIO: 'Asignado a Usuario',
  EN_MANTENIMIENTO: 'En Mantenimiento',
  PROPUESTO_DESINCORPORACION: 'Propuesto a Baja'
}

const ORDEN_ESTADO: Record<EstadoOperativo, number> = {
  ASIGNADO_USUARIO: 0,
  DISPONIBLE_TALLER: 1,
  EN_MANTENIMIENTO: 2,
  PROPUESTO_DESINCORPORACION: 3
}

function normalizarNombreUsuario(perfilRaw: any): string {
  const perfil = Array.isArray(perfilRaw) ? perfilRaw[0] : perfilRaw
  if (!perfil?.nombre_completo) return 'Soporte Técnico TI'
  const nombre = String(perfil.nombre_completo).trim()
  if (nombre.toLowerCase() === 'ferromineragestionti@gmail.com') {
    return 'Administrador'
  }
  return perfil.ficha_tecnico ? `${nombre} (${perfil.ficha_tecnico})` : nombre
}

function formatearFechaLocalDDMMYYYY(valor?: string | null): string {
  if (!valor) return '—'
  const d = /^\d{4}-\d{2}-\d{2}$/.test(valor)
    ? new Date(`${valor}T12:00:00`)
    : new Date(valor)
  if (Number.isNaN(d.getTime())) return '—'
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

function obtenerFechaArchivoLocal(): string {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function obtenerFechaHoraEmisionLocal(): string {
  const d = new Date()
  return d.toLocaleString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })
}

function descripcionFiltroTipo(tipo: FiltroTipoReporte): string {
  if (tipo === 'ESCRITORIO') return 'Equipos de Escritorio'
  if (tipo === 'PORTATIL') return 'Equipos Portátiles (Laptops)'
  return 'Consolidado General (Todos los Tipos)'
}

function descripcionFiltroEstado(estado: FiltroEstadoReporte): string {
  if (estado === 'TODOS') return 'Todos los Estados'
  return ETIQUETAS_ESTADO[estado] || estado
}

function colLetra(index1Based: number): string {
  let n = index1Based
  let letra = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    letra = String.fromCharCode(65 + rem) + letra
    n = Math.floor((n - 1) / 26)
  }
  return letra
}

function calcularAlturaFila(valores: (string | number)[], anchos: number[], minAltura = 24, maxAltura = 82): number {
  let maxLineas = 1
  for (let i = 0; i < valores.length; i++) {
    const texto = String(valores[i] ?? '')
    if (!texto) continue
    const ancho = anchos[i] || 14
    const charsPorLinea = Math.max(7, Math.floor(ancho * 1.08))
    const parrafos = texto.split(/\r?\n/)
    let lineasCelda = 0
    for (const p of parrafos) {
      lineasCelda += Math.max(1, Math.ceil(p.length / charsPorLinea))
    }
    if (lineasCelda > maxLineas) maxLineas = lineasCelda
  }
  return Math.max(minAltura, Math.min(maxAltura, maxLineas * 14.5 + 9))
}

/** Cargar el logo institucional de /public/logo-ferrominera.png como Data URL base64 */
export async function cargarLogoBase64(): Promise<string | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null
  try {
    const resp = await fetch('/logo-ferrominera.png')
    if (!resp.ok) return null
    const blob = await resp.blob()
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

/**
 * Consulta real en Supabase de equipos + asignación vigente + custodio + acta PDF + último diagnóstico.
 * Cero datos ficticios.
 */
export async function cargarDatosReporte(
  tipoReporte: FiltroTipoReporte,
  estadoReporte: FiltroEstadoReporte = 'TODOS'
): Promise<{ filas: FilaReporteActivo[]; resumen: ResumenReporte }> {
  let queryEquipos = supabase
    .from('equipos_ti')
    .select('*')
    .order('serial', { ascending: true })

  if (tipoReporte !== 'TODOS') {
    queryEquipos = queryEquipos.eq('tipo', tipoReporte)
  }
  if (estadoReporte !== 'TODOS') {
    queryEquipos = queryEquipos.eq('estado_actual', estadoReporte)
  }

  const [resEquipos, resAsignaciones, resActas, resHistorial] = await Promise.all([
    queryEquipos,
    supabase
      .from('asignaciones')
      .select(`
        *,
        custodio:trabajadores_custodios(ficha, nombre_completo, gerencia),
        tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)
      `)
      .eq('es_vigente', true),
    supabase
      .from('documentos_actas')
      .select('asignacion_id, equipo_id, nombre_archivo'),
    supabase
      .from('historial_estados_equipo')
      .select('equipo_id, estado_nuevo, motivo, created_at, tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)')
      .order('created_at', { ascending: false })
  ])

  if (resEquipos.error) throw resEquipos.error

  const equipos = [...(resEquipos.data || [])].sort((a, b) => {
    const oa = ORDEN_ESTADO[a.estado_actual as EstadoOperativo] ?? 9
    const ob = ORDEN_ESTADO[b.estado_actual as EstadoOperativo] ?? 9
    if (oa !== ob) return oa - ob
    return String(a.serial || '').localeCompare(String(b.serial || ''))
  })

  const mapaAsig = new Map<string, any>()
  for (const asig of resAsignaciones.data || []) {
    if (!mapaAsig.has(asig.equipo_id)) {
      mapaAsig.set(asig.equipo_id, asig)
    }
  }

  const actasPorAsignacion = new Set<string>()
  for (const acta of resActas.data || []) {
    if (acta.asignacion_id) actasPorAsignacion.add(acta.asignacion_id)
  }

  const ultimoHistPorEquipo = new Map<string, any>()
  for (const h of resHistorial.data || []) {
    if (!ultimoHistPorEquipo.has(h.equipo_id)) {
      ultimoHistPorEquipo.set(h.equipo_id, h)
    }
  }

  const filas: FilaReporteActivo[] = equipos.map((eq, idx) => {
    const asig = mapaAsig.get(eq.id) || null
    const cust = asig?.custodio
      ? (Array.isArray(asig.custodio) ? asig.custodio[0] : asig.custodio)
      : null
    const hist = ultimoHistPorEquipo.get(eq.id) || null
    const estadoCodigo = eq.estado_actual as EstadoOperativo
    const tipo = eq.tipo as TipoActivo

    const listaPerif: string[] = []
    if (asig) {
      if (asig.inc_monitor) listaPerif.push('Monitor')
      if (asig.inc_teclado) listaPerif.push('Teclado')
      if (asig.inc_mouse) listaPerif.push('Mouse')
      if (asig.inc_regulador) listaPerif.push('Regulador')
      if (asig.inc_bolso) listaPerif.push('Bolso')
      if (asig.inc_disp_red) listaPerif.push('Disp. Red')
    }

    let actaPdf: FilaReporteActivo['actaPdf'] = 'N/A'
    if (asig) {
      actaPdf = actasPorAsignacion.has(asig.id) ? 'Digitalizada' : 'Pendiente'
    }

    let observaciones = 'Sin observaciones'
    if (estadoCodigo === 'EN_MANTENIMIENTO' || estadoCodigo === 'PROPUESTO_DESINCORPORACION') {
      observaciones = hist?.motivo || asig?.observaciones || 'En evaluación técnica'
    } else if (asig?.observaciones) {
      observaciones = asig.observaciones
    } else if (hist?.motivo) {
      observaciones = hist.motivo
    }

    const responsableTi = asig?.tecnico
      ? normalizarNombreUsuario(asig.tecnico)
      : hist?.tecnico
        ? normalizarNombreUsuario(hist.tecnico)
        : 'Soporte Técnico TI'

    return {
      nro: idx + 1,
      id: eq.id,
      codigoFmo: eq.codigo_bien_nacional || 'Sin código',
      serial: eq.serial,
      tipo,
      tipoLabel: tipo === 'PORTATIL' ? 'Portátil' : 'Escritorio',
      marca: eq.marca,
      modelo: eq.modelo || '—',
      estadoCodigo,
      estadoLabel: ETIQUETAS_ESTADO[estadoCodigo] || estadoCodigo,
      fichaCustodio: cust?.ficha || '—',
      nombreCustodio: cust?.nombre_completo || 'Sin asignar',
      gerencia: cust?.gerencia || (estadoCodigo === 'PROPUESTO_DESINCORPORACION' ? 'Almacén de Bajas TI' : 'Taller Central TI'),
      numeroSolicitud: asig?.numero_solicitud || '—',
      fechaEntrega: formatearFechaLocalDDMMYYYY(asig?.fecha_entrega),
      incMonitor: Boolean(asig?.inc_monitor),
      incTeclado: Boolean(asig?.inc_teclado),
      incMouse: Boolean(asig?.inc_mouse),
      incRegulador: Boolean(asig?.inc_regulador),
      incBolso: Boolean(asig?.inc_bolso),
      incDispRed: Boolean(asig?.inc_disp_red),
      resumenPerifericos: listaPerif.length > 0 ? listaPerif.join(', ') : '—',
      actaPdf,
      responsableTi,
      observaciones: String(observaciones).replace(/\s+/g, ' ').trim(),
      fechaRegistro: formatearFechaLocalDDMMYYYY(eq.created_at)
    }
  })

  const total = filas.length
  const enTaller = filas.filter(f => f.estadoCodigo === 'DISPONIBLE_TALLER').length
  const asignados = filas.filter(f => f.estadoCodigo === 'ASIGNADO_USUARIO').length
  const mantenimiento = filas.filter(f => f.estadoCodigo === 'EN_MANTENIMIENTO').length
  const desincorporacion = filas.filter(f => f.estadoCodigo === 'PROPUESTO_DESINCORPORACION').length
  const escritorio = filas.filter(f => f.tipo === 'ESCRITORIO').length
  const portatil = filas.filter(f => f.tipo === 'PORTATIL').length
  const conActa = filas.filter(f => f.actaPdf === 'Digitalizada').length
  const pendienteActa = filas.filter(f => f.actaPdf === 'Pendiente').length
  const operatividadPct = total > 0 ? Math.round(((enTaller + asignados) / total) * 1000) / 10 : 0

  // Agrupación por Gerencia / Ubicación
  const mapaGerencias = new Map<string, { total: number; escritorio: number; portatil: number }>()
  for (const f of filas) {
    const actual = mapaGerencias.get(f.gerencia) || { total: 0, escritorio: 0, portatil: 0 }
    actual.total += 1
    if (f.tipo === 'ESCRITORIO') actual.escritorio += 1
    else actual.portatil += 1
    mapaGerencias.set(f.gerencia, actual)
  }

  const porGerencia: ResumenGerencia[] = Array.from(mapaGerencias.entries())
    .map(([gerencia, c]) => ({
      gerencia,
      total: c.total,
      escritorio: c.escritorio,
      portatil: c.portatil,
      porcentaje: total > 0 ? Math.round((c.total / total) * 1000) / 10 : 0
    }))
    .sort((a, b) => b.total - a.total || a.gerencia.localeCompare(b.gerencia))

  return {
    filas,
    resumen: {
      total,
      enTaller,
      asignados,
      mantenimiento,
      desincorporacion,
      escritorio,
      portatil,
      conActa,
      pendienteActa,
      operatividadPct,
      porGerencia
    }
  }
}

/* ============================================================================
   GENERADOR EXCEL CORPORATIVO (.xlsx con ExcelJS)
   - Tabla nativa de Excel con filtros (filterButton: true) y fila de totales
   - Colores corporativos FMO + semaforización por estado operativo
   - Alturas de fila dinámicas (sin texto cortado) y anchos calibrados
   - Hoja 2: Resumen Ejecutivo con fórmulas dinámicas (=COUNTIF / =COUNTA)
   ============================================================================ */

export async function generarExcelCorporativo(
  filas: FilaReporteActivo[],
  resumen: ResumenReporte,
  opciones: OpcionesExportacion
): Promise<{ buffer: ArrayBuffer; nombreArchivo: string }> {
  if (filas.length === 0) {
    throw new Error('No hay equipos que coincidan con los filtros seleccionados para generar el Excel.')
  }

  const excelMod: any = await import('exceljs')
  const WorkbookCtor =
    excelMod?.Workbook ||
    excelMod?.default?.Workbook ||
    (globalThis as any)?.ExcelJS?.Workbook
  if (!WorkbookCtor) {
    throw new Error('No se pudo inicializar el motor ExcelJS en el navegador.')
  }
  const workbook = new WorkbookCtor()

  const emisor = opciones.emitidoPor?.trim() || 'Administrador'
  const fechaHoraEmision = obtenerFechaHoraEmisionLocal()
  const fechaArchivo = obtenerFechaArchivoLocal()

  workbook.creator = `CVG Ferrominera Orinoco - ${emisor}`
  workbook.lastModifiedBy = emisor
  workbook.created = new Date()
  workbook.modified = new Date()

  // Paleta Corporativa FMO (ARGB)
  const C_VINOTINTO = 'FF350003'
  const C_VINOTINTO_MED = 'FF5C0A0E'
  const C_ROJO = 'FFCC0000'
  const C_BLANCO = 'FFFFFFFF'
  const C_ZEBRA = 'FFF8FAFC'
  const C_BORDE = 'FFCBD5E1'
  const C_TEXTO = 'FF0F172A'
  const C_SUBTEXTO = 'FF475569'
  const C_ROJO_CLARO = 'FFFCA5A5'

  const ESTILO_ESTADO: Record<string, { bg: string; text: string }> = {
    'Disponible en Taller': { bg: 'FFD1FAE5', text: 'FF065F46' },
    'Asignado a Usuario': { bg: 'FFDBEAFE', text: 'FF1E40AF' },
    'En Mantenimiento': { bg: 'FFFEF3C7', text: 'FF92400E' },
    'Propuesto a Baja': { bg: 'FFFEE2E2', text: 'FF991B1B' }
  }

  const nombreHoja =
    opciones.tipoReporte === 'ESCRITORIO'
      ? 'Equipos_Escritorio'
      : opciones.tipoReporte === 'PORTATIL'
        ? 'Equipos_Portatiles'
        : 'Inventario_Activos_TI'

  const ws = workbook.addWorksheet(nombreHoja, {
    views: [{ state: 'frozen', ySplit: 9, showGridLines: false }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 },
      printTitlesRow: '1:9'
    }
  })

  // Definir columnas según tipo de reporte
  interface DefColumna {
    header: string
    width: number
    align: 'left' | 'center' | 'right'
    mono?: boolean
    wrap?: boolean
    isBool?: boolean
    isEstado?: boolean
    isTipo?: boolean
    isActa?: boolean
    valor: (f: FilaReporteActivo) => string | number
  }

  const columnasBase: DefColumna[] = [
    { header: 'N°', width: 6, align: 'center', valor: f => f.nro },
    { header: 'Código FMO', width: 19, align: 'center', mono: true, valor: f => f.codigoFmo },
    { header: 'Serial', width: 16, align: 'center', mono: true, valor: f => f.serial },
    { header: 'Tipo', width: 12, align: 'center', isTipo: true, valor: f => f.tipoLabel },
    { header: 'Marca', width: 12, align: 'left', valor: f => f.marca },
    { header: 'Modelo', width: 20, align: 'left', wrap: true, valor: f => f.modelo },
    { header: 'Estado Operativo', width: 21, align: 'center', isEstado: true, valor: f => f.estadoLabel },
    { header: 'Ficha Custodio', width: 14, align: 'center', mono: true, valor: f => f.fichaCustodio },
    { header: 'Custodio Actual', width: 25, align: 'left', wrap: true, valor: f => f.nombreCustodio },
    { header: 'Gerencia / Ubicación', width: 30, align: 'left', wrap: true, valor: f => f.gerencia },
    { header: 'N° Solicitud', width: 17, align: 'center', mono: true, valor: f => f.numeroSolicitud },
    { header: 'Fecha Entrega', width: 14, align: 'center', mono: true, valor: f => f.fechaEntrega }
  ]

  const columnasPerifericos: DefColumna[] =
    opciones.tipoReporte === 'ESCRITORIO'
      ? [
          { header: 'Monitor', width: 10, align: 'center', isBool: true, valor: f => (f.incMonitor ? '✓ Sí' : '—') },
          { header: 'Teclado', width: 10, align: 'center', isBool: true, valor: f => (f.incTeclado ? '✓ Sí' : '—') },
          { header: 'Mouse', width: 10, align: 'center', isBool: true, valor: f => (f.incMouse ? '✓ Sí' : '—') },
          { header: 'Regulador', width: 11, align: 'center', isBool: true, valor: f => (f.incRegulador ? '✓ Sí' : '—') }
        ]
      : opciones.tipoReporte === 'PORTATIL'
        ? [
            { header: 'Mouse', width: 10, align: 'center', isBool: true, valor: f => (f.incMouse ? '✓ Sí' : '—') },
            { header: 'Bolso', width: 10, align: 'center', isBool: true, valor: f => (f.incBolso ? '✓ Sí' : '—') },
            { header: 'Disp. Red', width: 11, align: 'center', isBool: true, valor: f => (f.incDispRed ? '✓ Sí' : '—') }
          ]
        : [
            { header: 'Kit Periféricos', width: 24, align: 'left', wrap: true, valor: f => f.resumenPerifericos }
          ]

  const columnasFinales: DefColumna[] = [
    { header: 'Acta PDF', width: 13, align: 'center', isActa: true, valor: f => f.actaPdf },
    { header: 'Responsable TI', width: 22, align: 'left', wrap: true, valor: f => f.responsableTi },
    { header: 'Observaciones / Diagnóstico', width: 38, align: 'left', wrap: true, valor: f => f.observaciones }
  ]

  const columnas: DefColumna[] = [...columnasBase, ...columnasPerifericos, ...columnasFinales]
  const totalCols = columnas.length
  const ultimaCol = colLetra(totalCols)
  const anchos = columnas.map(c => c.width)

  ws.columns = columnas.map(c => ({ width: c.width }))

  // ====================================================================
  // BANNER CORPORATIVO SUPERIOR (Filas 1 a 4)
  // ====================================================================
  ws.getRow(1).height = 24
  ws.getRow(2).height = 18
  ws.getRow(3).height = 20
  ws.getRow(4).height = 5 // Franja roja institucional
  ws.getRow(5).height = 10 // Espaciador limpio

  for (let r = 1; r <= 3; r++) {
    for (let c = 1; c <= totalCols; c++) {
      ws.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_VINOTINTO } }
    }
  }
  for (let c = 1; c <= totalCols; c++) {
    ws.getCell(4, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_ROJO } }
  }

  // Logo institucional (si se cargó)
  let logoImgId: number | null = null
  if (opciones.logoBase64) {
    try {
      logoImgId = workbook.addImage({
        base64: opciones.logoBase64,
        extension: 'png'
      })
      ws.mergeCells('A1:B3')
      ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_VINOTINTO } }
      ws.addImage(logoImgId, {
        tl: { col: 0.45, row: 0.25 },
        ext: { width: 52, height: 52 }
      })
    } catch {
      logoImgId = null
    }
  }

  const colInicioTitulo = logoImgId !== null ? 3 : 1
  const colFinTitulo = totalCols - 3
  const letraIniTit = colLetra(colInicioTitulo)
  const letraFinTit = colLetra(colFinTitulo)
  const letraIniMeta = colLetra(colFinTitulo + 1)

  ws.mergeCells(`${letraIniTit}1:${letraFinTit}1`)
  const cellOrg = ws.getCell(`${letraIniTit}1`)
  cellOrg.value = 'CVG FERROMINERA ORINOCO, C.A.'
  cellOrg.font = { name: 'Calibri', size: 15, bold: true, color: { argb: C_BLANCO } }
  cellOrg.alignment = { vertical: 'bottom', horizontal: 'left', indent: 1 }

  ws.mergeCells(`${letraIniTit}2:${letraFinTit}2`)
  const cellSub = ws.getCell(`${letraIniTit}2`)
  cellSub.value = 'Gerencia de Tecnología de la Información  •  Departamento de Soporte Técnico TI'
  cellSub.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: C_ROJO_CLARO } }
  cellSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

  ws.mergeCells(`${letraIniTit}3:${letraFinTit}3`)
  const cellRep = ws.getCell(`${letraIniTit}3`)
  cellRep.value = `PLANILLA DE CONTROL DE ACTIVOS TI — ${descripcionFiltroTipo(opciones.tipoReporte).toUpperCase()}`
  cellRep.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFE2E8F0' } }
  cellRep.alignment = { vertical: 'top', horizontal: 'left', indent: 1 }

  // Caja de metadatos derecha
  ws.mergeCells(`${letraIniMeta}1:${ultimaCol}1`)
  const m1 = ws.getCell(`${letraIniMeta}1`)
  m1.value = `Emisión: ${fechaHoraEmision}`
  m1.font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_BLANCO } }
  m1.alignment = { vertical: 'bottom', horizontal: 'right', indent: 1 }

  ws.mergeCells(`${letraIniMeta}2:${ultimaCol}2`)
  const m2 = ws.getCell(`${letraIniMeta}2`)
  m2.value = `Emitido por: ${emisor}`
  m2.font = { name: 'Calibri', size: 9, color: { argb: 'FFE2E8F0' } }
  m2.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 }

  ws.mergeCells(`${letraIniMeta}3:${ultimaCol}3`)
  const m3 = ws.getCell(`${letraIniMeta}3`)
  m3.value = `Filtro estado: ${descripcionFiltroEstado(opciones.estadoReporte)}  |  Registros: ${resumen.total}`
  m3.font = { name: 'Calibri', size: 8.5, color: { argb: C_ROJO_CLARO } }
  m3.alignment = { vertical: 'top', horizontal: 'right', indent: 1 }

  // ====================================================================
  // TARJETAS KPI CON FÓRMULAS REALES DE EXCEL (Filas 6 a 7)
  // ====================================================================
  const filaHeaderTabla = 9
  const filaInicioDatos = 10
  const filaFinDatos = filaInicioDatos + filas.length - 1
  const rangoSerial = `C${filaInicioDatos}:C${filaFinDatos}`
  const rangoEstado = `G${filaInicioDatos}:G${filaFinDatos}`

  ws.getRow(6).height = 17
  ws.getRow(7).height = 27
  ws.getRow(8).height = 11 // Espaciador antes de la tabla

  const kpiCards = [
    {
      titulo: 'TOTAL ACTIVOS',
      formula: `COUNTA(${rangoSerial})`,
      resultado: resumen.total,
      acento: C_VINOTINTO,
      bg: 'FFF1F5F9',
      txt: C_VINOTINTO,
      span: [1, 3]
    },
    {
      titulo: 'DISPONIBLE TALLER',
      formula: `COUNTIF(${rangoEstado},"Disponible en Taller")`,
      resultado: resumen.enTaller,
      acento: 'FF059669',
      bg: 'FFECFDF5',
      txt: 'FF065F46',
      span: [4, 6]
    },
    {
      titulo: 'ASIGNADOS ACTIVOS',
      formula: `COUNTIF(${rangoEstado},"Asignado a Usuario")`,
      resultado: resumen.asignados,
      acento: 'FF2563EB',
      bg: 'FFEFF6FF',
      txt: 'FF1E40AF',
      span: [7, 9]
    },
    {
      titulo: 'EN MANTENIMIENTO',
      formula: `COUNTIF(${rangoEstado},"En Mantenimiento")`,
      resultado: resumen.mantenimiento,
      acento: 'FFD97706',
      bg: 'FFFFFBEB',
      txt: 'FF92400E',
      span: [10, 11]
    },
    {
      titulo: 'PROPUESTOS BAJA',
      formula: `COUNTIF(${rangoEstado},"Propuesto a Baja")`,
      resultado: resumen.desincorporacion,
      acento: 'FFDC2626',
      bg: 'FFFEF2F2',
      txt: 'FF991B1B',
      span: [12, 13]
    },
    {
      titulo: 'OPERATIVIDAD',
      formula: `IF(COUNTA(${rangoSerial})>0,(COUNTIF(${rangoEstado},"Disponible en Taller")+COUNTIF(${rangoEstado},"Asignado a Usuario"))/COUNTA(${rangoSerial}),0)`,
      resultado: resumen.operatividadPct / 100,
      formato: '0.0%',
      acento: C_ROJO,
      bg: 'FFF8FAFC',
      txt: C_TEXTO,
      span: [14, totalCols]
    }
  ]

  for (const kpi of kpiCards) {
    const [cIni, cFin] = kpi.span
    const lIni = colLetra(cIni)
    const lFin = colLetra(Math.min(cFin, totalCols))
    ws.mergeCells(`${lIni}6:${lFin}6`)
    ws.mergeCells(`${lIni}7:${lFin}7`)

    const topCell = ws.getCell(`${lIni}6`)
    topCell.value = kpi.titulo
    topCell.font = { name: 'Calibri', size: 8, bold: true, color: { argb: C_SUBTEXTO } }
    topCell.alignment = { vertical: 'middle', horizontal: 'center' }

    const valCell = ws.getCell(`${lIni}7`)
    valCell.value = { formula: kpi.formula, result: kpi.resultado }
    if (kpi.formato) valCell.numFmt = kpi.formato
    else valCell.numFmt = '#,##0'
    valCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: kpi.txt } }
    valCell.alignment = { vertical: 'middle', horizontal: 'center' }

    for (let c = cIni; c <= Math.min(cFin, totalCols); c++) {
      const ct = ws.getCell(6, c)
      const cb = ws.getCell(7, c)
      ct.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: kpi.bg } }
      cb.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: kpi.bg } }
      ct.border = {
        top: { style: 'medium', color: { argb: kpi.acento } },
        left: c === cIni ? { style: 'thin', color: { argb: C_BORDE } } : undefined,
        right: c === Math.min(cFin, totalCols) ? { style: 'thin', color: { argb: C_BORDE } } : undefined
      }
      cb.border = {
        bottom: { style: 'thin', color: { argb: C_BORDE } },
        left: c === cIni ? { style: 'thin', color: { argb: C_BORDE } } : undefined,
        right: c === Math.min(cFin, totalCols) ? { style: 'thin', color: { argb: C_BORDE } } : undefined
      }
    }
  }

  // ====================================================================
  // TABLA NATIVA DE EXCEL CON FILTROS Y FILA DE TOTALES (Fila 9 en adelante)
  // ====================================================================
  const rowsData = filas.map(f => columnas.map(col => col.valor(f)))

  ws.addTable({
    name: `Tabla_${nombreHoja}`,
    ref: `A${filaHeaderTabla}`,
    headerRow: true,
    totalsRow: true,
    style: {
      theme: 'TableStyleMedium9',
      showRowStripes: true,
      showFirstColumn: false,
      showLastColumn: false
    },
    columns: columnas.map((col, idx) => ({
      name: col.header,
      filterButton: true,
      totalsRowLabel: idx === 0 ? 'Total' : undefined,
      totalsRowFunction: idx === 2 ? 'count' : undefined
    })),
    rows: rowsData
  })

  // Estilizar fila de encabezados de la tabla (altura generosa 31pt)
  const headerRow = ws.getRow(filaHeaderTabla)
  headerRow.height = 31
  columnas.forEach((_, idx) => {
    const cell = headerRow.getCell(idx + 1)
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_VINOTINTO } }
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: C_BLANCO } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border = {
      top: { style: 'medium', color: { argb: C_VINOTINTO } },
      bottom: { style: 'medium', color: { argb: C_ROJO } },
      left: { style: 'thin', color: { argb: 'FF7F1D1D' } },
      right: { style: 'thin', color: { argb: 'FF7F1D1D' } }
    }
  })

  // Estilizar cada fila de datos con altura dinámica real y colores semánticos
  filas.forEach((f, rowIdx) => {
    const numFila = filaInicioDatos + rowIdx
    const row = ws.getRow(numFila)
    const valoresFila = rowsData[rowIdx]
    const esPar = rowIdx % 2 === 1
    const bgBase = esPar ? C_ZEBRA : C_BLANCO

    row.height = calcularAlturaFila(valoresFila, anchos, 25, 84)

    columnas.forEach((col, colIdx) => {
      const cell = row.getCell(colIdx + 1)
      let bg = bgBase
      let colorTexto = C_TEXTO
      let negrita = colIdx === 0 || colIdx === 1

      if (col.isEstado) {
        const st = ESTILO_ESTADO[f.estadoLabel]
        if (st) {
          bg = st.bg
          colorTexto = st.text
          negrita = true
        }
      } else if (col.isTipo) {
        bg = f.tipo === 'PORTATIL' ? 'FFEEF2FF' : 'FFF1F5F9'
        colorTexto = f.tipo === 'PORTATIL' ? 'FF3730A3' : 'FF334155'
        negrita = true
      } else if (col.isBool) {
        const esSi = valoresFila[colIdx] === '✓ Sí'
        bg = esSi ? 'FFECFDF5' : bgBase
        colorTexto = esSi ? 'FF047857' : 'FF94A3B8'
        negrita = esSi
      } else if (col.isActa) {
        if (f.actaPdf === 'Digitalizada') {
          bg = 'FFD1FAE5'
          colorTexto = 'FF065F46'
          negrita = true
        } else if (f.actaPdf === 'Pendiente') {
          bg = 'FFFEF3C7'
          colorTexto = 'FF92400E'
          negrita = true
        } else {
          colorTexto = 'FF94A3B8'
        }
      } else if (colIdx === 8 && f.nombreCustodio === 'Sin asignar') {
        colorTexto = 'FF94A3B8'
      }

      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } }
      cell.font = {
        name: col.mono ? 'Consolas' : 'Calibri',
        size: col.mono ? 9 : 9.5,
        bold: negrita,
        color: { argb: colorTexto }
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal: col.align,
        wrapText: Boolean(col.wrap)
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: C_BORDE } },
        left: { style: colIdx === 0 ? 'medium' : 'thin', color: { argb: colIdx === 0 ? C_VINOTINTO : 'FFE2E8F0' } },
        right: { style: colIdx === totalCols - 1 ? 'medium' : 'thin', color: { argb: colIdx === totalCols - 1 ? C_VINOTINTO : 'FFE2E8F0' } }
      }
    })
  })

  // Estilizar fila de totales (con SUBTOTAL dinámico al filtrar en Excel)
  const filaTotales = filaFinDatos + 1
  const totRow = ws.getRow(filaTotales)
  totRow.height = 26
  for (let c = 1; c <= totalCols; c++) {
    const cell = totRow.getCell(c)
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_VINOTINTO_MED } }
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: C_BLANCO } }
    cell.alignment = { vertical: 'middle', horizontal: c === 1 || c === 3 ? 'center' : 'left' }
    cell.border = {
      top: { style: 'medium', color: { argb: C_ROJO } },
      bottom: { style: 'medium', color: { argb: C_VINOTINTO } },
      left: { style: c === 1 ? 'medium' : 'thin', color: { argb: C_VINOTINTO } },
      right: { style: c === totalCols ? 'medium' : 'thin', color: { argb: C_VINOTINTO } }
    }
  }
  // Nota: NO sobreescribir .value en la fila de totales fuera de addTable para mantener 100% compatibilidad OOXML
  ws.getCell(filaTotales, 2).alignment = { vertical: 'middle', horizontal: 'right' }
  ws.getCell(filaTotales, 3).numFmt = '#,##0 "equipos"'
  ws.getCell(filaTotales, totalCols).font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: C_ROJO_CLARO } }
  ws.getCell(filaTotales, totalCols).alignment = { vertical: 'middle', horizontal: 'right' }

  // Pie de firmas institucional
  const filaFirma = filaTotales + 3
  ws.getRow(filaTotales + 1).height = 12
  ws.getRow(filaTotales + 2).height = 22
  ws.getRow(filaFirma).height = 16
  ws.getRow(filaFirma + 1).height = 14

  const bloquesFirma = [
    { ini: 2, fin: 4, titulo: 'ELABORADO POR', sub: emisor },
    { ini: 7, fin: 9, titulo: 'REVISADO / SUPERVISIÓN TI', sub: 'Departamento de Soporte Técnico' },
    { ini: totalCols - 2, fin: totalCols, titulo: 'CONFORMIDAD AUDITORÍA', sub: 'Control de Bienes Nacionales FMO' }
  ]
  for (const bf of bloquesFirma) {
    const l1 = colLetra(bf.ini)
    const l2 = colLetra(bf.fin)
    ws.mergeCells(`${l1}${filaFirma}:${l2}${filaFirma}`)
    ws.mergeCells(`${l1}${filaFirma + 1}:${l2}${filaFirma + 1}`)
    for (let c = bf.ini; c <= bf.fin; c++) {
      ws.getCell(filaFirma, c).border = { top: { style: 'thin', color: { argb: 'FF64748B' } } }
    }
    const ct = ws.getCell(`${l1}${filaFirma}`)
    ct.value = bf.titulo
    ct.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_TEXTO } }
    ct.alignment = { vertical: 'middle', horizontal: 'center' }

    const cs = ws.getCell(`${l1}${filaFirma + 1}`)
    cs.value = bf.sub
    cs.font = { name: 'Calibri', size: 8, color: { argb: C_SUBTEXTO } }
    cs.alignment = { vertical: 'top', horizontal: 'center' }
  }

  // ====================================================================
  // HOJA 2: RESUMEN EJECUTIVO (Con fórmulas vinculadas a Hoja 1)
  // ====================================================================
  const wsRes = workbook.addWorksheet('Resumen_Ejecutivo', {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 }
    }
  })

  wsRes.columns = [
    { width: 38 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 15 }
  ]

  wsRes.getRow(1).height = 24
  wsRes.getRow(2).height = 18
  wsRes.getRow(3).height = 5
  wsRes.getRow(4).height = 12
  for (let r = 1; r <= 2; r++) {
    for (let c = 1; c <= 5; c++) {
      wsRes.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_VINOTINTO } }
    }
  }
  for (let c = 1; c <= 5; c++) {
    wsRes.getCell(3, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_ROJO } }
  }

  wsRes.mergeCells('A1:E1')
  const rTit = wsRes.getCell('A1')
  rTit.value = 'CVG FERROMINERA ORINOCO — RESUMEN EJECUTIVO DE ACTIVOS TI'
  rTit.font = { name: 'Calibri', size: 13, bold: true, color: { argb: C_BLANCO } }
  rTit.alignment = { vertical: 'middle', horizontal: 'center' }

  wsRes.mergeCells('A2:E2')
  const rSub = wsRes.getCell('A2')
  rSub.value = `${descripcionFiltroTipo(opciones.tipoReporte)}  •  Generado: ${fechaHoraEmision}  •  Por: ${emisor}`
  rSub.font = { name: 'Calibri', size: 9, color: { argb: C_ROJO_CLARO } }
  rSub.alignment = { vertical: 'middle', horizontal: 'center' }

  // Sección 1: Por Estado Operativo
  wsRes.mergeCells('A5:E5')
  const s1 = wsRes.getCell('A5')
  s1.value = '1. DISTRIBUCIÓN POR ESTADO OPERATIVO'
  s1.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: C_VINOTINTO } }
  wsRes.getRow(5).height = 22

  const headersEstado = ['Estado Operativo', 'Cantidad', '% del Total', 'Escritorio', 'Portátil']
  const rowH1 = wsRes.getRow(6)
  rowH1.height = 24
  headersEstado.forEach((h, i) => {
    const cell = rowH1.getCell(i + 1)
    cell.value = h
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_VINOTINTO } }
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: C_BLANCO } }
    cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'center' }
    cell.border = { bottom: { style: 'medium', color: { argb: C_ROJO } } }
  })

  const refEstado = `'${nombreHoja}'!$G$${filaInicioDatos}:$G$${filaFinDatos}`
  const refTipo = `'${nombreHoja}'!$D$${filaInicioDatos}:$D$${filaFinDatos}`
  const estadosLista: { label: string; codigo: EstadoOperativo; bg: string; txt: string }[] = [
    { label: 'Disponible en Taller', codigo: 'DISPONIBLE_TALLER', bg: 'FFD1FAE5', txt: 'FF065F46' },
    { label: 'Asignado a Usuario', codigo: 'ASIGNADO_USUARIO', bg: 'FFDBEAFE', txt: 'FF1E40AF' },
    { label: 'En Mantenimiento', codigo: 'EN_MANTENIMIENTO', bg: 'FFFEF3C7', txt: 'FF92400E' },
    { label: 'Propuesto a Baja', codigo: 'PROPUESTO_DESINCORPORACION', bg: 'FFFEE2E2', txt: 'FF991B1B' }
  ]

  estadosLista.forEach((est, i) => {
    const r = 7 + i
    const row = wsRes.getRow(r)
    row.height = 23
    const cant = filas.filter(f => f.estadoCodigo === est.codigo).length
    const cantEsc = filas.filter(f => f.estadoCodigo === est.codigo && f.tipo === 'ESCRITORIO').length
    const cantPor = filas.filter(f => f.estadoCodigo === est.codigo && f.tipo === 'PORTATIL').length

    const c1 = row.getCell(1)
    c1.value = est.label
    c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: est.bg } }
    c1.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: est.txt } }
    c1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

    const c2 = row.getCell(2)
    c2.value = { formula: `COUNTIF(${refEstado},A${r})`, result: cant }
    c2.numFmt = '#,##0'
    c2.font = { name: 'Calibri', size: 10, bold: true, color: { argb: C_TEXTO } }
    c2.alignment = { vertical: 'middle', horizontal: 'center' }

    const c3 = row.getCell(3)
    c3.value = { formula: `IF($B$11>0,B${r}/$B$11,0)`, result: resumen.total > 0 ? cant / resumen.total : 0 }
    c3.numFmt = '0.0%'
    c3.font = { name: 'Calibri', size: 9.5, color: { argb: C_SUBTEXTO } }
    c3.alignment = { vertical: 'middle', horizontal: 'center' }

    const c4 = row.getCell(4)
    c4.value = { formula: `COUNTIFS(${refEstado},A${r},${refTipo},"Escritorio")`, result: cantEsc }
    c4.numFmt = '#,##0'
    c4.alignment = { vertical: 'middle', horizontal: 'center' }

    const c5 = row.getCell(5)
    c5.value = { formula: `COUNTIFS(${refEstado},A${r},${refTipo},"Portátil")`, result: cantPor }
    c5.numFmt = '#,##0'
    c5.alignment = { vertical: 'middle', horizontal: 'center' }

    for (let c = 1; c <= 5; c++) {
      if (c > 1) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 === 1 ? C_ZEBRA : C_BLANCO } }
      }
      row.getCell(c).border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: C_BORDE } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      }
    }
  })

  // Total Estado
  const rowTotEst = wsRes.getRow(11)
  rowTotEst.height = 25
  rowTotEst.getCell(1).value = 'TOTAL GENERAL'
  rowTotEst.getCell(2).value = { formula: 'SUM(B7:B10)', result: resumen.total }
  rowTotEst.getCell(3).value = { formula: 'SUM(C7:C10)', result: resumen.total > 0 ? 1 : 0 }
  rowTotEst.getCell(4).value = { formula: 'SUM(D7:D10)', result: resumen.escritorio }
  rowTotEst.getCell(5).value = { formula: 'SUM(E7:E10)', result: resumen.portatil }
  rowTotEst.getCell(2).numFmt = '#,##0'
  rowTotEst.getCell(3).numFmt = '0.0%'
  rowTotEst.getCell(4).numFmt = '#,##0'
  rowTotEst.getCell(5).numFmt = '#,##0'
  for (let c = 1; c <= 5; c++) {
    const cell = rowTotEst.getCell(c)
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_VINOTINTO_MED } }
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: C_BLANCO } }
    cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center', indent: c === 1 ? 1 : 0 }
  }

  // Sección 2: Distribución por Gerencia / Ubicación (con Tabla filtrable)
  wsRes.getRow(12).height = 14
  wsRes.mergeCells('A13:E13')
  const s2 = wsRes.getCell('A13')
  s2.value = '2. DISTRIBUCIÓN POR GERENCIA / UBICACIÓN'
  s2.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: C_VINOTINTO } }
  wsRes.getRow(13).height = 22

  if (resumen.porGerencia.length > 0) {
    wsRes.addTable({
      name: 'Tabla_Resumen_Gerencias',
      ref: 'A14',
      headerRow: true,
      totalsRow: true,
      style: { theme: 'TableStyleMedium9', showRowStripes: true },
      columns: [
        { name: 'Gerencia / Ubicación', filterButton: true, totalsRowLabel: 'Total' },
        { name: 'Total Equipos', filterButton: true, totalsRowFunction: 'sum' },
        { name: '% Participación', filterButton: true, totalsRowFunction: 'sum' },
        { name: 'Escritorio', filterButton: true, totalsRowFunction: 'sum' },
        { name: 'Portátil', filterButton: true, totalsRowFunction: 'sum' }
      ],
      rows: resumen.porGerencia.map(g => [g.gerencia, g.total, g.porcentaje / 100, g.escritorio, g.portatil])
    })

    const rHG = wsRes.getRow(14)
    rHG.height = 24
    for (let c = 1; c <= 5; c++) {
      const cell = rHG.getCell(c)
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_VINOTINTO } }
      cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: C_BLANCO } }
      cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center', wrapText: true }
      cell.border = { bottom: { style: 'medium', color: { argb: C_ROJO } } }
    }

    resumen.porGerencia.forEach((g, idx) => {
      const r = 15 + idx
      const row = wsRes.getRow(r)
      row.height = calcularAlturaFila([g.gerencia], [38], 22, 48)
      const bg = idx % 2 === 1 ? C_ZEBRA : C_BLANCO
      row.getCell(2).numFmt = '#,##0'
      row.getCell(3).numFmt = '0.0%'
      row.getCell(4).numFmt = '#,##0'
      row.getCell(5).numFmt = '#,##0'
      for (let c = 1; c <= 5; c++) {
        const cell = row.getCell(c)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } }
        cell.font = { name: 'Calibri', size: 9.5, bold: c === 2, color: { argb: C_TEXTO } }
        cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center', wrapText: c === 1 }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: C_BORDE } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        }
      }
    })

    const rTotG = wsRes.getRow(15 + resumen.porGerencia.length)
    rTotG.height = 24
    rTotG.getCell(2).numFmt = '#,##0'
    rTotG.getCell(3).numFmt = '0.0%'
    rTotG.getCell(4).numFmt = '#,##0'
    rTotG.getCell(5).numFmt = '#,##0'
    for (let c = 1; c <= 5; c++) {
      const cell = rTotG.getCell(c)
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_VINOTINTO_MED } }
      cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: C_BLANCO } }
      cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center' }
    }
  }

  // Sección 3: Estado de Digitalización de Actas PDF
  const filaActasTitulo = 15 + resumen.porGerencia.length + 2
  wsRes.mergeCells(`A${filaActasTitulo}:E${filaActasTitulo}`)
  const s3 = wsRes.getCell(`A${filaActasTitulo}`)
  s3.value = '3. CONTROL DE DIGITALIZACIÓN DE ACTAS PDF (EQUIPOS ASIGNADOS)'
  s3.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: C_VINOTINTO } }
  wsRes.getRow(filaActasTitulo).height = 22

  const filasActas = [
    { label: 'Actas Digitalizadas (PDF en Nube)', val: resumen.conActa, bg: 'FFD1FAE5', txt: 'FF065F46' },
    { label: 'Actas Pendientes por Digitalizar', val: resumen.pendienteActa, bg: 'FFFEF3C7', txt: 'FF92400E' }
  ]
  filasActas.forEach((fa, i) => {
    const r = filaActasTitulo + 1 + i
    const row = wsRes.getRow(r)
    row.height = 22
    wsRes.mergeCells(`A${r}:D${r}`)
    const cLbl = row.getCell(1)
    cLbl.value = fa.label
    cLbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fa.bg } }
    cLbl.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: fa.txt } }
    cLbl.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

    const cVal = row.getCell(5)
    cVal.value = fa.val
    cVal.numFmt = '#,##0'
    cVal.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C_BLANCO } }
    cVal.font = { name: 'Calibri', size: 10, bold: true, color: { argb: fa.txt } }
    cVal.alignment = { vertical: 'middle', horizontal: 'center' }

    for (let c = 1; c <= 5; c++) {
      row.getCell(c).border = {
        top: { style: 'thin', color: { argb: C_BORDE } },
        bottom: { style: 'thin', color: { argb: C_BORDE } },
        left: { style: 'thin', color: { argb: C_BORDE } },
        right: { style: 'thin', color: { argb: C_BORDE } }
      }
    }
  })

  const rawBuffer = await workbook.xlsx.writeBuffer()
  const arrayBuffer =
    rawBuffer instanceof ArrayBuffer
      ? rawBuffer
      : rawBuffer.buffer.slice(rawBuffer.byteOffset, rawBuffer.byteOffset + rawBuffer.byteLength)

  const nombreArchivo = `Planilla_Activos_TI_${opciones.tipoReporte}_${fechaArchivo}.xlsx`
  return { buffer: arrayBuffer, nombreArchivo }
}

/* ============================================================================
   GENERADOR PDF FORMAL CORPORATIVO (jsPDF + jspdf-autotable)
   - Orientación horizontal A4, cabecera FMO con logo en todas las páginas
   - Tarjetas KPI ejecutivas + tabla completa de equipos reales con semaforización
   - Distribución por gerencia + bloque oficial de firmas + paginación X de Y
   ============================================================================ */

export async function generarPDFCorporativo(
  filas: FilaReporteActivo[],
  resumen: ResumenReporte,
  opciones: OpcionesExportacion
): Promise<{ blob: Blob; arrayBuffer: ArrayBuffer; nombreArchivo: string }> {
  if (filas.length === 0) {
    throw new Error('No hay equipos que coincidan con los filtros seleccionados para generar el PDF.')
  }

  const autoTableMod: any = await import('jspdf-autotable')
  const autoTable = autoTableMod.default || autoTableMod.autoTable || autoTableMod

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  })

  const pageW = doc.internal.pageSize.getWidth() // 297mm
  const pageH = doc.internal.pageSize.getHeight() // 210mm
  const marginX = 12

  const emisor = opciones.emitidoPor?.trim() || 'Administrador'
  const fechaHoraEmision = obtenerFechaHoraEmisionLocal()
  const fechaArchivo = obtenerFechaArchivoLocal()
  const codigoDoc = `FMO-TI-REP-${fechaArchivo.replace(/-/g, '')}`

  const dibujarEncabezado = () => {
    // Fondo vinotinto oscuro FMO
    doc.setFillColor(53, 0, 3)
    doc.rect(0, 0, pageW, 25, 'F')
    // Franja inferior rojo institucional
    doc.setFillColor(204, 0, 0)
    doc.rect(0, 25, pageW, 1.6, 'F')

    let textoX = marginX
    if (opciones.logoBase64) {
      try {
        doc.setFillColor(255, 255, 255)
        doc.roundedRect(marginX, 4, 17, 17, 2.5, 2.5, 'F')
        doc.addImage(opciones.logoBase64, 'PNG', marginX + 1.2, 5.2, 14.6, 14.6, 'fmo-logo', 'FAST')
        textoX = marginX + 21
      } catch {
        textoX = marginX
      }
    }

    // Título corporativo izquierdo
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.setTextColor(255, 255, 255)
    doc.text('CVG FERROMINERA ORINOCO, C.A.', textoX, 10.5)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.2)
    doc.setTextColor(252, 165, 165)
    doc.text('Gerencia de Tecnología de la Información  •  Departamento de Soporte Técnico TI', textoX, 15.5)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.2)
    doc.setTextColor(241, 245, 249)
    doc.text(`REPORTE CONSOLIDADO DE ACTIVOS TI — ${descripcionFiltroTipo(opciones.tipoReporte).toUpperCase()}`, textoX, 21)

    // Metadatos derechos
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(255, 255, 255)
    doc.text(`DOC: ${codigoDoc}`, pageW - marginX, 9.5, { align: 'right' })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(226, 232, 240)
    doc.text(`Emisión: ${fechaHoraEmision}`, pageW - marginX, 14.2, { align: 'right' })
    doc.text(`Emitido por: ${emisor}`, pageW - marginX, 18.2, { align: 'right' })

    doc.setTextColor(252, 165, 165)
    doc.text(`Estado: ${descripcionFiltroEstado(opciones.estadoReporte)}`, pageW - marginX, 22.2, { align: 'right' })
  }

  // Dibujar cabecera en página 1
  dibujarEncabezado()

  // ====================================================================
  // TARJETAS KPI EN PÁGINA 1
  // ====================================================================
  const kpiY = 31
  const kpiH = 16
  const kpiGap = 3.5
  const kpiItems: { label: string; valor: string; color: [number, number, number]; bg: [number, number, number] }[] = [
    { label: 'TOTAL ACTIVOS', valor: String(resumen.total), color: [53, 0, 3], bg: [248, 250, 252] },
    { label: 'DISPONIBLE TALLER', valor: String(resumen.enTaller), color: [5, 150, 105], bg: [236, 253, 245] },
    { label: 'ASIGNADOS ACTIVOS', valor: String(resumen.asignados), color: [37, 99, 235], bg: [239, 246, 255] },
    { label: 'EN MANTENIMIENTO', valor: String(resumen.mantenimiento), color: [217, 119, 6], bg: [255, 251, 235] },
    { label: 'PROPUESTOS BAJA', valor: String(resumen.desincorporacion), color: [220, 38, 38], bg: [254, 242, 242] },
    { label: 'OPERATIVIDAD', valor: `${resumen.operatividadPct}%`, color: [185, 28, 28], bg: [248, 250, 252] }
  ]

  const kpiW = (pageW - marginX * 2 - kpiGap * (kpiItems.length - 1)) / kpiItems.length
  kpiItems.forEach((k, i) => {
    const x = marginX + i * (kpiW + kpiGap)
    doc.setFillColor(...k.bg)
    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.25)
    doc.roundedRect(x, kpiY, kpiW, kpiH, 1.8, 1.8, 'FD')

    // Franja de color superior
    doc.setFillColor(...k.color)
    doc.rect(x, kpiY, kpiW, 1.5, 'F')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.4)
    doc.setTextColor(71, 85, 105)
    doc.text(k.label, x + kpiW / 2, kpiY + 5.6, { align: 'center' })

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...k.color)
    doc.text(k.valor, x + kpiW / 2, kpiY + 12.8, { align: 'center' })
  })

  // Subtítulo de sección de tabla
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(53, 0, 3)
  doc.text('DETALLE OFICIAL DE INVENTARIO Y TRAZABILIDAD DE CUSTODIA', marginX, 53)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.2)
  doc.setTextColor(100, 116, 139)
  doc.text(
    `Escritorio: ${resumen.escritorio}  •  Portátiles: ${resumen.portatil}  •  Actas PDF digitalizadas: ${resumen.conActa}  •  Pendientes: ${resumen.pendienteActa}`,
    pageW - marginX,
    53,
    { align: 'right' }
  )

  // ====================================================================
  // TABLA PRINCIPAL DE EQUIPOS (autoTable)
  // ====================================================================
  const headCols = [
    'N°',
    'Código FMO',
    'Serial',
    'Tipo',
    'Marca / Modelo',
    'Estado Operativo',
    'Custodio / Ficha',
    'Gerencia / Ubicación',
    'Solicitud / Entrega',
    'Kit Periféricos',
    'Acta',
    'Observaciones / Diagnóstico'
  ]

  const bodyRows = filas.map(f => [
    String(f.nro),
    f.codigoFmo,
    f.serial,
    f.tipoLabel,
    `${f.marca}\n${f.modelo}`,
    f.estadoLabel,
    f.nombreCustodio === 'Sin asignar' ? 'Sin asignar' : `${f.nombreCustodio}\nFicha: ${f.fichaCustodio}`,
    f.gerencia,
    f.numeroSolicitud === '—' ? '—' : `${f.numeroSolicitud}\n${f.fechaEntrega}`,
    f.resumenPerifericos,
    f.actaPdf,
    f.observaciones
  ])

  const COLORES_ESTADO_PDF: Record<string, { bg: [number, number, number]; txt: [number, number, number] }> = {
    'Disponible en Taller': { bg: [209, 250, 229], txt: [6, 95, 70] },
    'Asignado a Usuario': { bg: [219, 234, 254], txt: [30, 64, 175] },
    'En Mantenimiento': { bg: [254, 243, 199], txt: [146, 64, 14] },
    'Propuesto a Baja': { bg: [254, 226, 226], txt: [153, 27, 27] }
  }

  autoTable(doc, {
    startY: 55.5,
    margin: { top: 31, left: marginX, right: marginX, bottom: 16 },
    head: [headCols],
    body: bodyRows,
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.7,
      cellPadding: { top: 1.9, right: 1.8, bottom: 1.9, left: 1.8 },
      valign: 'middle',
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak'
    },
    headStyles: {
      fillColor: [53, 0, 3],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.8,
      halign: 'center',
      valign: 'middle',
      minCellHeight: 8.5,
      lineColor: [127, 29, 29],
      lineWidth: 0.2
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 15.5, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 24, halign: 'left' },
      5: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
      6: { cellWidth: 29, halign: 'left' },
      7: { cellWidth: 29, halign: 'left' },
      8: { cellWidth: 22, halign: 'center' },
      9: { cellWidth: 24, halign: 'left' },
      10: { cellWidth: 17.5, halign: 'center', fontStyle: 'bold' },
      11: { cellWidth: 35, halign: 'left' }
    },
    didParseCell: (data: any) => {
      if (data.section !== 'body') return
      if (data.column.index === 5) {
        const st = COLORES_ESTADO_PDF[String(data.cell.raw)]
        if (st) {
          data.cell.styles.fillColor = st.bg
          data.cell.styles.textColor = st.txt
        }
      }
      if (data.column.index === 3) {
        if (data.cell.raw === 'Portátil') {
          data.cell.styles.fillColor = [238, 242, 255]
          data.cell.styles.textColor = [55, 48, 163]
        } else {
          data.cell.styles.fillColor = [241, 245, 249]
          data.cell.styles.textColor = [51, 65, 85]
        }
      }
      if (data.column.index === 10) {
        if (data.cell.raw === 'Digitalizada') {
          data.cell.styles.fillColor = [209, 250, 229]
          data.cell.styles.textColor = [6, 95, 70]
        } else if (data.cell.raw === 'Pendiente') {
          data.cell.styles.fillColor = [254, 243, 199]
          data.cell.styles.textColor = [146, 64, 14]
        } else {
          data.cell.styles.textColor = [148, 163, 184]
          data.cell.styles.fontStyle = 'normal'
        }
      }
    },
    didDrawPage: (data: any) => {
      if (data.pageNumber > 1) {
        dibujarEncabezado()
      }
    }
  })

  // ====================================================================
  // RESÚMENES EJECUTIVOS LADO A LADO (GERENCIA + ESTADO OPERATIVO)
  // ====================================================================
  let currentY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 65

  if (resumen.porGerencia.length > 0) {
    if (currentY > pageH - 64) {
      doc.addPage()
      dibujarEncabezado()
      currentY = 34
    }

    const startResumenY = currentY
    const paginaInicioResumen = doc.getCurrentPageInfo().pageNumber
    const anchoIzq = 148
    const gapCentro = 9
    const leftDer = marginX + anchoIzq + gapCentro // 169mm
    const anchoDer = pageW - marginX - leftDer // 116mm

    // Título izquierdo
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(53, 0, 3)
    doc.text('RESUMEN POR GERENCIA / UBICACIÓN', marginX, startResumenY)

    autoTable(doc, {
      startY: startResumenY + 2.5,
      margin: { left: marginX, right: pageW - marginX - anchoIzq, bottom: 16 },
      head: [['Gerencia / Ubicación', 'Total', 'Escritorio', 'Portátil', '% Inv.']],
      body: resumen.porGerencia.map(g => [
        g.gerencia,
        String(g.total),
        String(g.escritorio),
        String(g.portatil),
        `${g.porcentaje.toFixed(1)}%`
      ]),
      foot: [[
        'TOTAL GENERAL',
        String(resumen.total),
        String(resumen.escritorio),
        String(resumen.portatil),
        '100.0%'
      ]],
      theme: 'grid',
      styles: {
        fontSize: 7,
        cellPadding: 2.2,
        valign: 'middle',
        lineColor: [226, 232, 240],
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: [53, 0, 3],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      footStyles: {
        fillColor: [92, 10, 14],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { cellWidth: 76, halign: 'left' },
        1: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 18, halign: 'center' },
        3: { cellWidth: 18, halign: 'center' },
        4: { cellWidth: 18, halign: 'center' }
      },
      didDrawPage: (data: any) => {
        if (data.pageNumber > 1) dibujarEncabezado()
      }
    })
    const finalYIzq = (doc as any).lastAutoTable.finalY
    const paginaFinIzq = doc.getCurrentPageInfo().pageNumber
    const ladoALado = paginaFinIzq === paginaInicioResumen
    const startDerY = ladoALado ? startResumenY : finalYIzq + 8
    const derX = ladoALado ? leftDer : marginX
    const derAncho = ladoALado ? anchoDer : 148
    const derRightMargin = ladoALado ? marginX : pageW - marginX - derAncho

    // Tabla derecha: Resumen por Estado Operativo + Control de Actas PDF
    if (!ladoALado && startDerY > pageH - 64) {
      doc.addPage()
      dibujarEncabezado()
    }
    const yEstado = !ladoALado && startDerY > pageH - 64 ? 34 : startDerY
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(53, 0, 3)
    doc.text('RESUMEN POR ESTADO OPERATIVO', derX, yEstado)

    const pct = (n: number) => (resumen.total > 0 ? `${((n / resumen.total) * 100).toFixed(1)}%` : '0.0%')
    const filasEstadosPdf = [
      ['Disponible en Taller', String(resumen.enTaller), pct(resumen.enTaller)],
      ['Asignado a Usuario', String(resumen.asignados), pct(resumen.asignados)],
      ['En Mantenimiento', String(resumen.mantenimiento), pct(resumen.mantenimiento)],
      ['Propuesto a Baja', String(resumen.desincorporacion), pct(resumen.desincorporacion)]
    ]

    autoTable(doc, {
      startY: yEstado + 2.5,
      margin: { left: derX, right: derRightMargin, bottom: 16 },
      head: [['Estado Operativo', 'Equipos', '% Total']],
      body: filasEstadosPdf,
      foot: [['TOTAL INVENTARIO', String(resumen.total), '100.0%']],
      theme: 'grid',
      styles: {
        fontSize: 7,
        cellPadding: 2.2,
        valign: 'middle',
        lineColor: [226, 232, 240],
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: [53, 0, 3],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      footStyles: {
        fillColor: [92, 10, 14],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { cellWidth: derAncho - 40, halign: 'left', fontStyle: 'bold' },
        1: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 20, halign: 'center' }
      },
      didParseCell: (data: any) => {
        if (data.section === 'body' && data.column.index === 0) {
          const st = COLORES_ESTADO_PDF[String(data.cell.raw)]
          if (st) {
            data.cell.styles.fillColor = st.bg
            data.cell.styles.textColor = st.txt
          }
        }
      }
    })
    let finalYDer = (doc as any).lastAutoTable.finalY + 6

    // Tarjeta compacta de Control de Digitalización de Actas PDF debajo de Estados
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.2)
    doc.setTextColor(53, 0, 3)
    doc.text('DIGITALIZACIÓN DE ACTAS PDF (ASIGNADOS)', derX, finalYDer)

    autoTable(doc, {
      startY: finalYDer + 2,
      margin: { left: derX, right: derRightMargin, bottom: 16 },
      body: [
        ['Actas Digitalizadas (en Nube)', String(resumen.conActa)],
        ['Actas Pendientes por Subir', String(resumen.pendienteActa)]
      ],
      theme: 'grid',
      styles: {
        fontSize: 7,
        cellPadding: 2.1,
        valign: 'middle',
        lineColor: [203, 213, 225],
        lineWidth: 0.2
      },
      columnStyles: {
        0: { cellWidth: derAncho - 22, halign: 'left', fontStyle: 'bold' },
        1: { cellWidth: 22, halign: 'center', fontStyle: 'bold' }
      },
      didParseCell: (data: any) => {
        if (data.row.index === 0) {
          data.cell.styles.fillColor = [236, 253, 245]
          data.cell.styles.textColor = [6, 95, 70]
        } else {
          data.cell.styles.fillColor = [255, 251, 235]
          data.cell.styles.textColor = [146, 64, 14]
        }
      }
    })
    finalYDer = (doc as any).lastAutoTable.finalY

    currentY = ladoALado ? Math.max(finalYIzq, finalYDer) + 12 : finalYDer + 12
  }

  // ====================================================================
  // BLOQUE OFICIAL DE FIRMAS
  // ====================================================================
  if (currentY > pageH - 36) {
    doc.addPage()
    dibujarEncabezado()
    currentY = 48
  }

  const firmaY = Math.max(currentY + 10, pageH - 31)
  const firmaAncho = 72
  const posicionesX = [marginX + 10, pageW / 2 - firmaAncho / 2, pageW - marginX - 10 - firmaAncho]
  const firmas = [
    { titulo: 'ELABORADO POR', sub: emisor, cargo: 'Control de Activos TI' },
    { titulo: 'REVISADO Y APROBADO POR', sub: 'Supervisión de Soporte Técnico', cargo: 'Gerencia de Tecnología de la Información' },
    { titulo: 'RECIBIDO / AUDITORÍA', sub: 'Control de Bienes Nacionales', cargo: 'CVG Ferrominera Orinoco, C.A.' }
  ]

  firmas.forEach((f, i) => {
    const x = posicionesX[i]
    doc.setDrawColor(100, 116, 139)
    doc.setLineWidth(0.35)
    doc.line(x, firmaY, x + firmaAncho, firmaY)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    doc.setTextColor(15, 23, 42)
    doc.text(f.titulo, x + firmaAncho / 2, firmaY + 4, { align: 'center' })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    doc.setTextColor(71, 85, 105)
    doc.text(f.sub, x + firmaAncho / 2, firmaY + 7.5, { align: 'center' })
    doc.text(f.cargo, x + firmaAncho / 2, firmaY + 10.6, { align: 'center' })
  })

  // ====================================================================
  // PIE DE PÁGINA EN TODAS LAS HOJAS (Página X de Y)
  // ====================================================================
  const totalPaginas = doc.getNumberOfPages()
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p)
    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.25)
    doc.line(marginX, pageH - 11, pageW - marginX, pageH - 11)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    doc.setTextColor(100, 116, 139)
    doc.text(
      `CVG Ferrominera Orinoco, C.A. • Sistema de Gestión de Activos TI y Trazabilidad QR • Documento oficial de uso interno (${codigoDoc})`,
      marginX,
      pageH - 7
    )
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(53, 0, 3)
    doc.text(`Página ${p} de ${totalPaginas}`, pageW - marginX, pageH - 7, { align: 'right' })
  }

  const arrayBuffer = doc.output('arraybuffer')
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' })
  const nombreArchivo = `Reporte_Oficial_Activos_TI_${opciones.tipoReporte}_${fechaArchivo}.pdf`
  return { blob, arrayBuffer, nombreArchivo }
}
