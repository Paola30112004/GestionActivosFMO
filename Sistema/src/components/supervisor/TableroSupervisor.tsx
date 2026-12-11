import { useState, useEffect, useCallback } from 'react'
import {
  Monitor,
  FolderCheck,
  Wrench,
  ArrowLeftRight,
  Search,
  QrCode,
  FileSpreadsheet,
  PlusCircle,
  FileText,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Building,
  User,
  RefreshCw,
  Loader2,
  X,
  Inbox
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'

interface EventoAuditoria {
  id: string
  timestamp: number
  fecha: string
  tiempoRelativo: string
  tecnico: string
  fichaTecnico: string
  iniciales: string
  accion: 'ASIGNACION' | 'SUBIDA_PDF' | 'MANTENIMIENTO' | 'BAJA_TECNICA' | 'REGISTRO'
  accionTexto: string
  equipoCodigo: string
  equipoModelo: string
  ubicacion: string
}

interface ResultadoLocalizador {
  id: string
  serial: string
  codigo_bien_nacional: string | null
  marca: string
  modelo: string | null
  tipo: string
  estado_actual: string
  custodioNombre?: string
  custodioFicha?: string
  gerencia?: string
}

export interface TableroSupervisorProps {
  onNavegar?: (vista: 'dashboard' | 'activos' | 'asignacion' | 'directorio' | 'reportes' | 'tecnicos' | 'auditoria') => void
  usuario?: {
    id?: string
    nombre_completo: string
    ficha_tecnico: string | null
    rol: string
  }
}

export type SupervisorDashboardProps = TableroSupervisorProps

const ITEMS_POR_PAGINA = 6

function obtenerIniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return 'TI'
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase()
  return `${partes[0][0]}${partes[1][0]}`.toUpperCase()
}

function formatearFechaHora(isoDate: string): string {
  const fecha = new Date(isoDate)
  if (Number.isNaN(fecha.getTime())) return 'Fecha no disponible'

  const ahora = new Date()
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
  const ayer = new Date(hoy.getTime() - 24 * 60 * 60 * 1000)
  const soloFecha = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())

  const hora = fecha.toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })

  if (soloFecha.getTime() === hoy.getTime()) return `Hoy, ${hora}`
  if (soloFecha.getTime() === ayer.getTime()) return `Ayer, ${hora}`

  const fechaTexto = fecha.toLocaleDateString('es-VE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
  return `${fechaTexto}, ${hora}`
}

function formatearTiempoRelativo(isoDate: string): string {
  const fecha = new Date(isoDate)
  if (Number.isNaN(fecha.getTime())) return '—'

  const diffMs = Date.now() - fecha.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return 'Hace un momento'
  if (diffMin < 60) return `Hace ${diffMin} min`

  const diffHoras = Math.floor(diffMin / 60)
  if (diffHoras < 24) return `Hace ${diffHoras} ${diffHoras === 1 ? 'hora' : 'horas'}`

  const diffDias = Math.floor(diffHoras / 24)
  if (diffDias < 30) return `Hace ${diffDias} ${diffDias === 1 ? 'día' : 'días'}`

  return fecha.toLocaleDateString('es-VE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

export function TableroSupervisor({ onNavegar, usuario }: TableroSupervisorProps) {
  // Métricas reales desde Supabase (sin valores ficticios)
  const [metricas, setMetricas] = useState({
    enTaller: 0,
    asignados: 0,
    mantenimiento: 0,
    propuestosDesincorporacion: 0,
    totalEquipos: 0,
    ingresadosHoy: 0,
    movimientosTotal: 0,
    movimientosMes: 0
  })

  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)

  // Eventos reales desde Supabase
  const [eventosRecientes, setEventosRecientes] = useState<EventoAuditoria[]>([])
  const [filtroAccion, setFiltroAccion] = useState('TODAS')
  const [paginaActual, setPaginaActual] = useState(1)

  // Localizador rápido real contra Supabase
  const [queryBusqueda, setQueryBusqueda] = useState('')
  const [buscandoActivo, setBuscandoActivo] = useState(false)
  const [resultadosBusqueda, setResultadosBusqueda] = useState<ResultadoLocalizador[] | null>(null)

  const cargarDatosReales = useCallback(async () => {
    setCargando(true)
    setErrorCarga(null)
    try {
      const inicioHoy = new Date()
      inicioHoy.setHours(0, 0, 0, 0)

      const inicioMes = new Date(inicioHoy.getFullYear(), inicioHoy.getMonth(), 1)

      const [
        resEquipos,
        resAsignaciones,
        resHistorial,
        resActas
      ] = await Promise.all([
        supabase
          .from('equipos_ti')
          .select('id, estado_actual, created_at'),
        supabase
          .from('asignaciones')
          .select(`
            id,
            numero_solicitud,
            fecha_entrega,
            es_vigente,
            created_at,
            equipo:equipos_ti(serial, codigo_bien_nacional, marca, modelo),
            custodio:trabajadores_custodios(nombre_completo, ficha, gerencia),
            tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)
          `)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('historial_estados_equipo')
          .select(`
            id,
            estado_anterior,
            estado_nuevo,
            motivo,
            created_at,
            equipo:equipos_ti(serial, codigo_bien_nacional, marca, modelo),
            tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)
          `)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('documentos_actas')
          .select(`
            id,
            nombre_archivo,
            created_at,
            equipo:equipos_ti(serial, codigo_bien_nacional, marca, modelo),
            tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)
          `)
          .order('created_at', { ascending: false })
          .limit(30)
      ])

      const equiposData = resEquipos.data || []
      const asignacionesData = resAsignaciones.data || []
      const historialData = resHistorial.data || []
      const actasData = resActas.data || []

      // 1. Calcular KPIs 100% reales
      const enTaller = equiposData.filter(e => e.estado_actual === 'DISPONIBLE_TALLER').length
      const asignados = equiposData.filter(e => e.estado_actual === 'ASIGNADO_USUARIO').length
      const mantenimiento = equiposData.filter(e => e.estado_actual === 'EN_MANTENIMIENTO').length
      const propuestosDesincorporacion = equiposData.filter(e => e.estado_actual === 'PROPUESTO_DESINCORPORACION').length
      const ingresadosHoy = equiposData.filter(e => new Date(e.created_at) >= inicioHoy).length

      const { count: totalAsignaciones } = await supabase
        .from('asignaciones')
        .select('*', { count: 'exact', head: true })

      const { count: totalHistorial } = await supabase
        .from('historial_estados_equipo')
        .select('*', { count: 'exact', head: true })

      const { count: asigMes } = await supabase
        .from('asignaciones')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', inicioMes.toISOString())

      const { count: histMes } = await supabase
        .from('historial_estados_equipo')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', inicioMes.toISOString())

      setMetricas({
        enTaller,
        asignados,
        mantenimiento,
        propuestosDesincorporacion,
        totalEquipos: equiposData.length,
        ingresadosHoy,
        movimientosTotal: (totalAsignaciones || 0) + (totalHistorial || 0),
        movimientosMes: (asigMes || 0) + (histMes || 0)
      })

      // 2. Construir línea unificada de eventos reales desde Supabase
      const eventosCombinados: EventoAuditoria[] = []

      for (const asig of asignacionesData as any[]) {
        const equipo = Array.isArray(asig.equipo) ? asig.equipo[0] : asig.equipo
        const custodio = Array.isArray(asig.custodio) ? asig.custodio[0] : asig.custodio
        const tecnico = Array.isArray(asig.tecnico) ? asig.tecnico[0] : asig.tecnico
        const nombreTecnico = tecnico?.nombre_completo || 'Analista TI'
        const fichaTec = tecnico?.ficha_tecnico ? `Ficha ${tecnico.ficha_tecnico}` : 'Soporte TI'

        eventosCombinados.push({
          id: `asig-${asig.id}`,
          timestamp: new Date(asig.created_at).getTime(),
          fecha: formatearFechaHora(asig.created_at),
          tiempoRelativo: formatearTiempoRelativo(asig.created_at),
          tecnico: nombreTecnico,
          fichaTecnico: fichaTec,
          iniciales: obtenerIniciales(nombreTecnico),
          accion: 'ASIGNACION',
          accionTexto: 'Asignación',
          equipoCodigo: equipo?.codigo_bien_nacional || equipo?.serial || 'Sin código',
          equipoModelo: equipo ? `${equipo.marca} ${equipo.modelo || ''}`.trim() : 'Equipo TI',
          ubicacion: custodio?.gerencia || (custodio?.nombre_completo ? `Custodio: ${custodio.nombre_completo}` : 'Asignado en planta')
        })
      }

      for (const acta of actasData as any[]) {
        const equipo = Array.isArray(acta.equipo) ? acta.equipo[0] : acta.equipo
        const tecnico = Array.isArray(acta.tecnico) ? acta.tecnico[0] : acta.tecnico
        const nombreTecnico = tecnico?.nombre_completo || 'Analista TI'
        const fichaTec = tecnico?.ficha_tecnico ? `Ficha ${tecnico.ficha_tecnico}` : 'Soporte TI'

        eventosCombinados.push({
          id: `acta-${acta.id}`,
          timestamp: new Date(acta.created_at).getTime(),
          fecha: formatearFechaHora(acta.created_at),
          tiempoRelativo: formatearTiempoRelativo(acta.created_at),
          tecnico: nombreTecnico,
          fichaTecnico: fichaTec,
          iniciales: obtenerIniciales(nombreTecnico),
          accion: 'SUBIDA_PDF',
          accionTexto: 'Subida de PDF (Acta)',
          equipoCodigo: equipo?.codigo_bien_nacional || equipo?.serial || 'Sin código',
          equipoModelo: equipo ? `${equipo.marca} ${equipo.modelo || ''}`.trim() : 'Equipo TI',
          ubicacion: acta.nombre_archivo || 'Repositorio Digital FMO'
        })
      }

      for (const hist of historialData as any[]) {
        const equipo = Array.isArray(hist.equipo) ? hist.equipo[0] : hist.equipo
        const tecnico = Array.isArray(hist.tecnico) ? hist.tecnico[0] : hist.tecnico
        const nombreTecnico = tecnico?.nombre_completo || 'Analista TI'
        const fichaTec = tecnico?.ficha_tecnico ? `Ficha ${tecnico.ficha_tecnico}` : 'Soporte TI'

        let accion: EventoAuditoria['accion'] = 'REGISTRO'
        let accionTexto = 'Cambio de Estado'

        if (!hist.estado_anterior) {
          accion = 'REGISTRO'
          accionTexto = 'Registro de Activo'
        } else if (hist.estado_nuevo === 'EN_MANTENIMIENTO') {
          accion = 'MANTENIMIENTO'
          accionTexto = 'A Mantenimiento'
        } else if (hist.estado_nuevo === 'PROPUESTO_DESINCORPORACION') {
          accion = 'BAJA_TECNICA'
          accionTexto = 'Baja Técnica'
        } else if (hist.estado_nuevo === 'ASIGNADO_USUARIO') {
          accion = 'ASIGNACION'
          accionTexto = 'Asignación'
        } else if (hist.estado_nuevo === 'DISPONIBLE_TALLER') {
          accion = 'REGISTRO'
          accionTexto = 'Disponible en Taller'
        }

        eventosCombinados.push({
          id: `hist-${hist.id}`,
          timestamp: new Date(hist.created_at).getTime(),
          fecha: formatearFechaHora(hist.created_at),
          tiempoRelativo: formatearTiempoRelativo(hist.created_at),
          tecnico: nombreTecnico,
          fichaTecnico: fichaTec,
          iniciales: obtenerIniciales(nombreTecnico),
          accion,
          accionTexto,
          equipoCodigo: equipo?.codigo_bien_nacional || equipo?.serial || 'Sin código',
          equipoModelo: equipo ? `${equipo.marca} ${equipo.modelo || ''}`.trim() : 'Equipo TI',
          ubicacion: hist.motivo || 'Taller Central TI'
        })
      }

      eventosCombinados.sort((a, b) => b.timestamp - a.timestamp)
      setEventosRecientes(eventosCombinados)
      setPaginaActual(1)
    } catch (err: unknown) {
      setErrorCarga(obtenerMensajeErrorSeguro(err, 'No se pudieron consultar los datos del tablero.'))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    cargarDatosReales()
  }, [cargarDatosReales])

  // Búsqueda real de custodia / activo en Supabase
  const ejecutarBusquedaRapida = async (termino?: string) => {
    const q = (termino ?? queryBusqueda).trim()
    if (!q) {
      setResultadosBusqueda(null)
      return
    }

    setBuscandoActivo(true)
    try {
      const { data: equipos } = await supabase
        .from('equipos_ti')
        .select('id, serial, codigo_bien_nacional, marca, modelo, tipo, estado_actual')
        .or(`serial.ilike.%${q}%,codigo_bien_nacional.ilike.%${q}%,marca.ilike.%${q}%,modelo.ilike.%${q}%`)
        .limit(8)

      const { data: custodios } = await supabase
        .from('trabajadores_custodios')
        .select('id, ficha, nombre_completo, gerencia')
        .or(`ficha.ilike.%${q}%,nombre_completo.ilike.%${q}%,gerencia.ilike.%${q}%`)
        .limit(8)

      const mapa = new Map<string, ResultadoLocalizador>()

      if (equipos && equipos.length > 0) {
        const ids = equipos.map(e => e.id)
        const { data: asigsVigentes } = await supabase
          .from('asignaciones')
          .select('equipo_id, custodio:trabajadores_custodios(nombre_completo, ficha, gerencia)')
          .in('equipo_id', ids)
          .eq('es_vigente', true)

        for (const eq of equipos) {
          const asig = (asigsVigentes as any[])?.find(a => a.equipo_id === eq.id)
          const cust = asig ? (Array.isArray(asig.custodio) ? asig.custodio[0] : asig.custodio) : null
          mapa.set(eq.id, {
            ...eq,
            custodioNombre: cust?.nombre_completo,
            custodioFicha: cust?.ficha,
            gerencia: cust?.gerencia
          })
        }
      }

      if (custodios && custodios.length > 0) {
        const custIds = custodios.map(c => c.id)
        const { data: asigsPorCustodio } = await supabase
          .from('asignaciones')
          .select('equipo:equipos_ti(id, serial, codigo_bien_nacional, marca, modelo, tipo, estado_actual), custodio:trabajadores_custodios(nombre_completo, ficha, gerencia)')
          .in('custodio_id', custIds)
          .eq('es_vigente', true)

        for (const row of (asigsPorCustodio as any[]) || []) {
          const eq = Array.isArray(row.equipo) ? row.equipo[0] : row.equipo
          const cust = Array.isArray(row.custodio) ? row.custodio[0] : row.custodio
          if (eq && !mapa.has(eq.id)) {
            mapa.set(eq.id, {
              ...eq,
              custodioNombre: cust?.nombre_completo,
              custodioFicha: cust?.ficha,
              gerencia: cust?.gerencia
            })
          }
        }
      }

      setResultadosBusqueda(Array.from(mapa.values()))
    } catch (err) {
      console.error('Error en localizador rápido:', err)
      setResultadosBusqueda([])
    } finally {
      setBuscandoActivo(false)
    }
  }

  const eventosFiltrados = eventosRecientes.filter(ev => {
    if (filtroAccion === 'TODAS') return true
    return ev.accion === filtroAccion
  })

  const totalPaginas = Math.max(1, Math.ceil(eventosFiltrados.length / ITEMS_POR_PAGINA))
  const paginaSegura = Math.min(paginaActual, totalPaginas)
  const indiceInicio = (paginaSegura - 1) * ITEMS_POR_PAGINA
  const eventosPaginados = eventosFiltrados.slice(indiceInicio, indiceInicio + ITEMS_POR_PAGINA)

  const porcentajeOperatividad = metricas.totalEquipos > 0
    ? Math.round(((metricas.enTaller + metricas.asignados) / metricas.totalEquipos) * 1000) / 10
    : 0

  const fechaActualEtiqueta = new Date().toLocaleDateString('es-VE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).toUpperCase()

  const getBadgeAccion = (accion: EventoAuditoria['accion'], texto: string) => {
    switch (accion) {
      case 'ASIGNACION':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded text-xs font-mono font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
            <span>{texto}</span>
          </span>
        )
      case 'SUBIDA_PDF':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded text-xs font-mono font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            <FileText className="w-3.5 h-3.5" />
            <span>{texto}</span>
          </span>
        )
      case 'MANTENIMIENTO':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded text-xs font-mono font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <Wrench className="w-3.5 h-3.5" />
            <span>{texto}</span>
          </span>
        )
      case 'BAJA_TECNICA':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded text-xs font-mono font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-2.5 h-2.5 rounded-full border border-rose-500 flex items-center justify-center text-[9px]">/</span>
            <span>{texto}</span>
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            {texto}
          </span>
        )
    }
  }

  return (
    <div className="space-y-5 sm:space-y-6">

      {/* =========================================================
          HERO MOBILE (< 1024px)
          ========================================================= */}
      <div className="lg:hidden bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-1.5 text-[11px] font-mono font-bold text-slate-800">
            <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
            <span>NODO PTO. ORDAZ • ACTIVO</span>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-bold border border-slate-200">
            {fechaActualEtiqueta}
          </span>
        </div>

        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {usuario?.nombre_completo || 'Administrador TI'}
          </h2>
          <p className="text-xs font-mono text-slate-500 mt-0.5 truncate">
            {usuario?.ficha_tecnico || 'FMO-ADMIN'} • Gcia. Telecom &amp; TI
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onNavegar?.('asignacion')}
            className="py-2.5 px-3 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-sm active:scale-95 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Asignación</span>
          </button>

          <button
            type="button"
            onClick={() => onNavegar?.('reportes')}
            className="py-2.5 px-3 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-slate-500" />
            <span>Reporte Rápido</span>
          </button>
        </div>
      </div>

      {/* Input de Búsqueda Rápida en Móvil */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          ejecutarBusquedaRapida()
        }}
        className="lg:hidden relative flex items-center"
      >
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
        <input
          type="text"
          value={queryBusqueda}
          onChange={(e) => setQueryBusqueda(e.target.value)}
          placeholder="Serial FMO, ficha o código..."
          className="w-full pl-10 pr-12 py-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 shadow-xs"
        />
        <button
          type="button"
          onClick={() => onNavegar?.('activos')}
          aria-label="Ir al escáner QR"
          className="absolute right-2.5 p-1 text-slate-400 hover:text-red-600 cursor-pointer"
        >
          <QrCode className="w-4 h-4" />
        </button>
      </form>

      {/* =========================================================
          ENCABEZADO DE PANTALLA PRINCIPAL (DESKTOP)
          ========================================================= */}
      <div className="hidden lg:flex bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 text-[11px] font-mono font-bold text-red-700 uppercase tracking-wider mb-1">
            <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
            <span>Supervisión TI Activa • {fechaActualEtiqueta}</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Panel de Supervisión Operativa
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Control en tiempo real de inventario tecnológico, movimientos y técnicos asignados a plantas y áreas administrativas en CVG Ferrominera Orinoco.
          </p>
        </div>

        <div className="flex items-center space-x-2.5 shrink-0">
          <button
            type="button"
            onClick={cargarDatosReales}
            disabled={cargando}
            title="Actualizar datos desde Supabase"
            className="inline-flex items-center space-x-1.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${cargando ? 'animate-spin text-red-600' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => onNavegar?.('reportes')}
            className="inline-flex items-center space-x-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-all cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-slate-500" />
            <span>Generar Reporte Rápido</span>
          </button>

          <button
            type="button"
            onClick={() => onNavegar?.('asignacion')}
            className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-all cursor-pointer shadow-md shadow-red-700/20 active:scale-95"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Nueva Asignación</span>
          </button>
        </div>
      </div>

      {/* Mensaje de error si falla conexión */}
      {errorCarga && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
          <span>Error al consultar Supabase: {errorCarga}</span>
          <button
            type="button"
            onClick={cargarDatosReales}
            className="px-2.5 py-1 rounded bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* =========================================================
          TARJETAS KPI PRINCIPALES (DATOS REALES DE SUPABASE)
          ========================================================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: En Taller */}
        <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-red-600 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Equipos en Taller Central
              </p>
              <p className="text-3xl font-black text-slate-900 mt-2 font-mono">
                {cargando ? '—' : metricas.enTaller.toLocaleString()}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Monitor className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center text-xs font-mono text-slate-600">
            <span className="text-emerald-700 font-bold mr-1.5">
              +{metricas.ingresadosHoy}
            </span>
            <span className="truncate">
              {metricas.ingresadosHoy === 1 ? 'ingresado hoy' : 'ingresados hoy'}
            </span>
          </div>
        </div>

        {/* KPI 2: Asignados */}
        <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-red-700 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Equipos Asignados y Activos
              </p>
              <p className="text-3xl font-black text-slate-900 mt-2 font-mono">
                {cargando ? '—' : metricas.asignados.toLocaleString()}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <FolderCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center text-xs font-mono text-slate-600">
            <span className="w-2 h-2 rounded-full bg-red-600 mr-2 shrink-0" />
            <span className="truncate">
              <strong>{porcentajeOperatividad}%</strong> operatividad ({metricas.totalEquipos} total)
            </span>
          </div>
        </div>

        {/* KPI 3: Mantenimiento */}
        <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-amber-500 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Mantenimiento Prev. / Correctivo
              </p>
              <p className="text-3xl font-black text-slate-900 mt-2 font-mono">
                {cargando ? '—' : metricas.mantenimiento.toLocaleString()}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center text-xs font-mono text-slate-600">
            <span className="text-amber-700 font-bold mr-1.5">
              {metricas.propuestosDesincorporacion}
            </span>
            <span className="truncate">propuestos a baja</span>
          </div>
        </div>

        {/* KPI 4: Movimientos */}
        <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-rose-600 p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Movimientos y Traslados
              </p>
              <p className="text-3xl font-black text-slate-900 mt-2 font-mono">
                {cargando ? '—' : metricas.movimientosTotal.toLocaleString()}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center text-xs font-mono text-slate-600">
            <span className="text-emerald-700 font-bold mr-1.5">
              {metricas.movimientosMes}
            </span>
            <span className="truncate">registrados este mes</span>
          </div>
        </div>
      </div>

      {/* =========================================================
          BÚSQUEDA RÁPIDA DE CUSTODIA (LOCALIZADOR DE ACTIVO REAL)
          ========================================================= */}
      <div className="hidden lg:block bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div>
            <span className="text-[10px] font-mono font-bold tracking-wider text-red-700 uppercase block mb-1">
              BÚSQUEDA RÁPIDA DE CUSTODIA
            </span>
            <h3 className="text-base font-bold text-slate-900">
              Localizador de Activo
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Consulte por serial interno, marca, código FMO o ficha del custodio directamente en Supabase.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              ejecutarBusquedaRapida()
            }}
            className="flex items-center gap-2.5 w-full xl:max-w-xl"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="text"
                value={queryBusqueda}
                onChange={(e) => {
                  setQueryBusqueda(e.target.value)
                  if (!e.target.value.trim()) setResultadosBusqueda(null)
                }}
                placeholder="Ingrese serial, código FMO o ficha..."
                className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-mono placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
              />
              {queryBusqueda && (
                <button
                  type="button"
                  onClick={() => {
                    setQueryBusqueda('')
                    setResultadosBusqueda(null)
                  }}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={buscandoActivo}
              className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg transition-colors flex items-center justify-center space-x-1.5 cursor-pointer shrink-0 disabled:opacity-60"
            >
              {buscandoActivo ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600" />
              ) : (
                <Search className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span>Rastrear Historial</span>
            </button>

            <button
              type="button"
              onClick={() => onNavegar?.('activos')}
              aria-label="Escanear código QR"
              title="Ir al Escáner QR y Gestión de Activos"
              className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <QrCode className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Resultados inline del Localizador */}
        {resultadosBusqueda !== null && (
          <div className="pt-3 border-t border-slate-100">
            {resultadosBusqueda.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No se encontraron activos ni custodios para <strong className="font-mono text-slate-700">"{queryBusqueda}"</strong>.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {resultadosBusqueda.map(eq => (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => onNavegar?.('activos')}
                    className="flex items-center justify-between p-3 rounded-lg bg-slate-50 hover:bg-red-50/40 border border-slate-200 hover:border-red-200 text-left transition-all cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-bold text-slate-900 truncate">
                        {eq.codigo_bien_nacional || eq.serial}
                        <span className="font-normal text-slate-500 ml-2">Serial: {eq.serial}</span>
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {eq.marca} {eq.modelo || ''} • {eq.custodioNombre ? `Custodio: ${eq.custodioNombre}` : 'Sin custodio asignado'}
                      </p>
                    </div>
                    <span className="ml-3 shrink-0 text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                      {eq.estado_actual.replace(/_/g, ' ')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Resultados inline en Móvil si buscó */}
      {resultadosBusqueda !== null && (
        <div className="lg:hidden bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-700 uppercase">Resultados ({resultadosBusqueda.length})</span>
            <button
              type="button"
              onClick={() => {
                setQueryBusqueda('')
                setResultadosBusqueda(null)
              }}
              className="text-xs text-red-600 font-semibold"
            >
              Limpiar
            </button>
          </div>
          {resultadosBusqueda.length === 0 ? (
            <p className="text-xs text-slate-500">Sin coincidencias para "{queryBusqueda}".</p>
          ) : (
            resultadosBusqueda.map(eq => (
              <button
                key={eq.id}
                type="button"
                onClick={() => onNavegar?.('activos')}
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
              >
                <p className="text-xs font-mono font-bold text-slate-900">{eq.codigo_bien_nacional || eq.serial}</p>
                <p className="text-[11px] text-slate-600">{eq.marca} {eq.modelo || ''} • {eq.estado_actual.replace(/_/g, ' ')}</p>
              </button>
            ))
          )}
        </div>
      )}

      {/* =========================================================
          TABLA INFERIOR: ÚLTIMAS ACCIONES REGISTRADAS (REAL SUPABASE)
          ========================================================= */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Cabecera de la sección de Auditoría */}
        <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-red-600" />
              <span>Últimas acciones registradas</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Trazabilidad y auditoría de eventos de equipos sincronizados en tiempo real desde Supabase
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <select
              value={filtroAccion}
              onChange={(e) => {
                setFiltroAccion(e.target.value)
                setPaginaActual(1)
              }}
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/20 cursor-pointer"
            >
              <option value="TODAS">Todas las acciones</option>
              <option value="ASIGNACION">Asignaciones</option>
              <option value="SUBIDA_PDF">Subida de Actas</option>
              <option value="MANTENIMIENTO">Mantenimiento</option>
              <option value="BAJA_TECNICA">Bajas Técnicas</option>
              <option value="REGISTRO">Registros / Taller</option>
            </select>

            <button
              type="button"
              onClick={() => onNavegar?.('auditoria')}
              className="py-1.5 px-3 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 transition-colors inline-flex items-center space-x-1 cursor-pointer"
            >
              <span>Ver todas las auditorías</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Estado de carga o vacío */}
        {cargando ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-400 space-y-2">
            <Loader2 className="w-6 h-6 animate-spin text-red-600" />
            <p className="text-xs font-medium">Consultando eventos en Supabase...</p>
          </div>
        ) : eventosFiltrados.length === 0 ? (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
            <Inbox className="w-8 h-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-600">No hay eventos registrados</p>
            <p className="text-xs text-slate-400 max-w-sm">
              Los registros de nuevos equipos, asignaciones, cambios de estado y digitalizaciones de actas aparecerán aquí automáticamente.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile View: Lista de tarjetas de eventos reales */}
            <div className="lg:hidden divide-y divide-slate-100">
              {eventosPaginados.map((ev) => (
                <div key={ev.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <div className="flex items-center space-x-2 min-w-0">
                      {getBadgeAccion(ev.accion, ev.accionTexto)}
                      <span className="font-mono font-bold text-red-700 text-xs truncate">
                        {ev.equipoCodigo}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      {ev.tiempoRelativo}
                    </span>
                  </div>

                  <div>
                    <p className="font-bold text-sm text-slate-900">{ev.equipoModelo}</p>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600 pt-0.5">
                    <div className="flex items-center space-x-1.5 min-w-0">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{ev.tecnico} ({ev.fichaTecnico.replace('Ficha ', '')})</span>
                    </div>
                    <div className="flex items-center space-x-1 text-slate-500 font-medium shrink-0">
                      <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate max-w-36">{ev.ubicacion}</span>
                    </div>
                  </div>
                </div>
              ))}
              <div className="p-3.5 bg-slate-50 text-center">
                <button
                  onClick={() => onNavegar?.('auditoria')}
                  className="text-xs font-bold text-red-600 hover:text-red-700 inline-flex items-center space-x-1 cursor-pointer"
                >
                  <span>Ver todo el historial de auditoría</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Tabla responsive en Desktop */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase text-[11px] tracking-wider">
                  <tr>
                    <th scope="col" className="py-3 px-4">Fecha / Hora</th>
                    <th scope="col" className="py-3 px-4">Técnico Responsable</th>
                    <th scope="col" className="py-3 px-4">Acción Realizada</th>
                    <th scope="col" className="py-3 px-4">Equipo (Serial / Modelo)</th>
                    <th scope="col" className="py-3 px-4">Ubicación / Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-normal">
                  {eventosPaginados.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{ev.fecha}</p>
                        <p className="text-[11px] font-mono text-slate-400">{ev.tiempoRelativo}</p>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center space-x-2.5">
                          <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                            {ev.iniciales}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{ev.tecnico}</p>
                            <p className="text-[11px] font-mono text-slate-400">{ev.fichaTecnico}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {getBadgeAccion(ev.accion, ev.accionTexto)}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-mono font-bold text-slate-900">{ev.equipoCodigo}</p>
                        <p className="text-xs text-slate-500">{ev.equipoModelo}</p>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 font-medium max-w-xs">
                        <div className="flex items-center space-x-1.5">
                          <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate" title={ev.ubicacion}>{ev.ubicacion}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Paginador real */}
            <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-500 font-mono">
              <p>
                Mostrando {indiceInicio + 1}–{Math.min(indiceInicio + ITEMS_POR_PAGINA, eventosFiltrados.length)} de {eventosFiltrados.length}{' '}
                {eventosFiltrados.length === 1 ? 'evento registrado' : 'eventos registrados'}
              </p>
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  disabled={paginaSegura <= 1}
                  onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 flex items-center space-x-1 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
                {Array.from({ length: totalPaginas }, (_, idx) => idx + 1).slice(0, 5).map(num => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setPaginaActual(num)}
                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                      num === paginaSegura
                        ? 'bg-red-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={paginaSegura >= totalPaginas}
                  onClick={() => setPaginaActual(p => Math.min(totalPaginas, p + 1))}
                  className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 flex items-center space-x-1 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

    </div>
  )
}

export { TableroSupervisor as SupervisorDashboard }
