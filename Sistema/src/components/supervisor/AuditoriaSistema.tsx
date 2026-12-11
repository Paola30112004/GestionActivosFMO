import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  ShieldCheck,
  Search,
  X,
  Code2,
  RefreshCw,
  Loader2,
  Inbox,
  Filter
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'

interface LogItem {
  id: string
  created_at: string
  accion: string
  entidad_afectada: string
  registro_id: string
  detalles_json: any
  usuario_nombre: string
  usuario_ficha: string
  origen: 'logs_auditoria' | 'historial_estados_equipo' | 'asignaciones' | 'documentos_actas'
}

interface ConfigAccion {
  codigo: string
  label: string
  badgeCls: string
}

const CATALOGO_ACCIONES: ConfigAccion[] = [
  { codigo: 'REGISTRO_ACTIVO', label: 'Registro de Activo', badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { codigo: 'NUEVA_ASIGNACION', label: 'Asignación de Equipo', badgeCls: 'bg-blue-50 text-blue-700 border-blue-200' },
  { codigo: 'DEVOLUCION_TALLER', label: 'Devolución / Retorno a Taller', badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { codigo: 'REPORTE_FALLA', label: 'Reporte de Falla / Mantenimiento', badgeCls: 'bg-amber-50 text-amber-800 border-amber-200' },
  { codigo: 'REPARACION_COMPLETADA', label: 'Reparación / Disponible en Taller', badgeCls: 'bg-teal-50 text-teal-700 border-teal-200' },
  { codigo: 'PROPUESTA_DESINCORPORACION', label: 'Propuesta de Desincorporación', badgeCls: 'bg-red-50 text-red-700 border-red-200' },
  { codigo: 'SUBIDA_ACTA_PDF', label: 'Digitalización de Acta PDF', badgeCls: 'bg-purple-50 text-purple-700 border-purple-200' },
  { codigo: 'CAMBIO_ESTADO', label: 'Cambio de Estado Operativo', badgeCls: 'bg-slate-100 text-slate-700 border-slate-200' },
  { codigo: 'GESTION_USUARIO', label: 'Gestión de Técnicos / Usuarios', badgeCls: 'bg-cyan-50 text-cyan-700 border-cyan-200' }
]

const MAPA_ACCIONES = new Map(CATALOGO_ACCIONES.map(a => [a.codigo, a]))

function normalizarNombre(perfilRaw: any): { nombre: string; ficha: string } {
  const perfil = Array.isArray(perfilRaw) ? perfilRaw[0] : perfilRaw
  if (!perfil) return { nombre: 'Sistema / Soporte TI', ficha: 'FMO-TI' }
  const nombreRaw = String(perfil.nombre_completo || '').trim()
  const nombre = nombreRaw.toLowerCase() === 'ferromineragestionti@gmail.com'
    ? 'Administrador'
    : (nombreRaw || 'Soporte Técnico TI')
  const ficha = perfil.ficha_tecnico || (nombre === 'Administrador' ? 'SUPERVISOR' : 'FMO-TI')
  return { nombre, ficha }
}

function obtenerEtiquetaAccion(codigo: string): string {
  return MAPA_ACCIONES.get(codigo)?.label || codigo.replace(/_/g, ' ')
}

function obtenerEstiloAccion(codigo: string): string {
  return MAPA_ACCIONES.get(codigo)?.badgeCls || 'bg-slate-100 text-slate-800 border-slate-200'
}

export function AuditoriaSistema() {
  const [logs, setLogs] = useState<LogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [filtroTexto, setFiltroTexto] = useState('')
  const [filtroAccion, setFiltroAccion] = useState('TODAS')
  const [filtroEntidad, setFiltroEntidad] = useState('TODAS')
  const [logSeleccionado, setLogSeleccionado] = useState<LogItem | null>(null)

  const cargarLogs = useCallback(async () => {
    try {
      setLoading(true)
      setErrorMsg(null)

      const [resLogs, resHistorial, resAsignaciones, resActas] = await Promise.all([
        supabase
          .from('logs_auditoria')
          .select('*, usuario:perfiles_usuarios(nombre_completo, ficha_tecnico)')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('historial_estados_equipo')
          .select('*, equipo:equipos_ti(serial, codigo_bien_nacional, marca, modelo), tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('asignaciones')
          .select('*, equipo:equipos_ti(serial, codigo_bien_nacional, marca, modelo), custodio:trabajadores_custodios(ficha, nombre_completo, gerencia), tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('documentos_actas')
          .select('*, equipo:equipos_ti(serial, codigo_bien_nacional, marca, modelo), tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)')
          .order('created_at', { ascending: false })
          .limit(50)
      ])

      const consolidado: LogItem[] = []

      // 1. Registros explícitos de logs_auditoria
      for (const item of (resLogs.data || []) as any[]) {
        const { nombre, ficha } = normalizarNombre(item.usuario)
        consolidado.push({
          id: `log-${item.id}`,
          created_at: item.created_at,
          accion: item.accion || 'CAMBIO_ESTADO',
          entidad_afectada: item.entidad_afectada || 'sistema',
          registro_id: item.registro_id || item.id,
          detalles_json: item.detalles_json || {},
          usuario_nombre: nombre,
          usuario_ficha: ficha,
          origen: 'logs_auditoria'
        })
      }

      // 2. Historial de estados de equipos
      for (const h of (resHistorial.data || []) as any[]) {
        const eq = Array.isArray(h.equipo) ? h.equipo[0] : h.equipo
        const { nombre, ficha } = normalizarNombre(h.tecnico)

        let accion = 'CAMBIO_ESTADO'
        if (!h.estado_anterior) {
          accion = 'REGISTRO_ACTIVO'
        } else if (h.estado_nuevo === 'EN_MANTENIMIENTO') {
          accion = 'REPORTE_FALLA'
        } else if (h.estado_nuevo === 'PROPUESTO_DESINCORPORACION') {
          accion = 'PROPUESTA_DESINCORPORACION'
        } else if (h.estado_nuevo === 'DISPONIBLE_TALLER' && (h.estado_anterior === 'EN_MANTENIMIENTO' || h.estado_anterior === 'PROPUESTO_DESINCORPORACION')) {
          accion = 'REPARACION_COMPLETADA'
        } else if (h.estado_nuevo === 'DISPONIBLE_TALLER' && h.estado_anterior === 'ASIGNADO_USUARIO') {
          accion = 'DEVOLUCION_TALLER'
        } else if (h.estado_nuevo === 'ASIGNADO_USUARIO') {
          accion = 'NUEVA_ASIGNACION'
        }

        consolidado.push({
          id: `hist-${h.id}`,
          created_at: h.created_at,
          accion,
          entidad_afectada: 'equipos_ti',
          registro_id: h.equipo_id,
          detalles_json: {
            serial: eq?.serial || 'N/A',
            codigo_fmo: eq?.codigo_bien_nacional || null,
            equipo: eq ? `${eq.marca} ${eq.modelo || ''}`.trim() : 'Equipo TI',
            estado_anterior: h.estado_anterior,
            estado_nuevo: h.estado_nuevo,
            motivo: h.motivo
          },
          usuario_nombre: nombre,
          usuario_ficha: ficha,
          origen: 'historial_estados_equipo'
        })
      }

      // 3. Asignaciones (y devoluciones registradas)
      for (const a of (resAsignaciones.data || []) as any[]) {
        const eq = Array.isArray(a.equipo) ? a.equipo[0] : a.equipo
        const cust = Array.isArray(a.custodio) ? a.custodio[0] : a.custodio
        const { nombre, ficha } = normalizarNombre(a.tecnico)

        consolidado.push({
          id: `asig-${a.id}`,
          created_at: a.created_at,
          accion: 'NUEVA_ASIGNACION',
          entidad_afectada: 'asignaciones',
          registro_id: a.id,
          detalles_json: {
            numero_solicitud: a.numero_solicitud,
            serial: eq?.serial || 'N/A',
            codigo_fmo: eq?.codigo_bien_nacional || null,
            custodio: cust?.nombre_completo || 'N/A',
            custodio_ficha: cust?.ficha || 'N/A',
            gerencia: cust?.gerencia || 'N/A',
            fecha_entrega: a.fecha_entrega,
            es_vigente: a.es_vigente,
            observaciones: a.observaciones
          },
          usuario_nombre: nombre,
          usuario_ficha: ficha,
          origen: 'asignaciones'
        })

        if (a.fecha_devolucion) {
          consolidado.push({
            id: `dev-${a.id}`,
            created_at: a.fecha_devolucion,
            accion: 'DEVOLUCION_TALLER',
            entidad_afectada: 'asignaciones',
            registro_id: a.id,
            detalles_json: {
              numero_solicitud: a.numero_solicitud,
              serial: eq?.serial || 'N/A',
              custodio: cust?.nombre_completo || 'N/A',
              gerencia: cust?.gerencia || 'N/A',
              observaciones: a.observaciones || 'Retorno de equipo al taller'
            },
            usuario_nombre: nombre,
            usuario_ficha: ficha,
            origen: 'asignaciones'
          })
        }
      }

      // 4. Actas PDF digitalizadas
      for (const acta of (resActas.data || []) as any[]) {
        const eq = Array.isArray(acta.equipo) ? acta.equipo[0] : acta.equipo
        const { nombre, ficha } = normalizarNombre(acta.tecnico)

        consolidado.push({
          id: `acta-${acta.id}`,
          created_at: acta.created_at,
          accion: 'SUBIDA_ACTA_PDF',
          entidad_afectada: 'documentos_actas',
          registro_id: acta.id,
          detalles_json: {
            nombre_archivo: acta.nombre_archivo,
            tamano_kb: Math.round((acta.tamano_bytes || 0) / 1024),
            storage_path: acta.storage_path,
            serial: eq?.serial || 'N/A',
            codigo_fmo: eq?.codigo_bien_nacional || null
          },
          usuario_nombre: nombre,
          usuario_ficha: ficha,
          origen: 'documentos_actas'
        })
      }

      consolidado.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      setLogs(consolidado)
    } catch (err: unknown) {
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo cargar la bitácora de auditoría.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargarLogs()
  }, [cargarLogs])

  // Opciones dinámicas de acciones: catálogo completo + cualquier acción extra que exista en BD
  const opcionesAcciones = useMemo(() => {
    const conteos = new Map<string, number>()
    for (const l of logs) {
      conteos.set(l.accion, (conteos.get(l.accion) || 0) + 1)
    }

    const codigosBase = new Set(CATALOGO_ACCIONES.map(a => a.codigo))
    const extras: ConfigAccion[] = []
    for (const codigo of conteos.keys()) {
      if (!codigosBase.has(codigo)) {
        extras.push({
          codigo,
          label: obtenerEtiquetaAccion(codigo),
          badgeCls: 'bg-slate-100 text-slate-800 border-slate-200'
        })
      }
    }

    return [...CATALOGO_ACCIONES, ...extras].map(a => ({
      ...a,
      count: conteos.get(a.codigo) || 0
    }))
  }, [logs])

  const opcionesEntidades = useMemo(() => {
    const setEnt = new Set<string>(['equipos_ti', 'asignaciones', 'documentos_actas', 'perfiles_usuarios'])
    for (const l of logs) {
      if (l.entidad_afectada) setEnt.add(l.entidad_afectada)
    }
    return Array.from(setEnt).sort()
  }, [logs])

  const formatearFecha = (iso: string) => {
    try {
      const d = new Date(iso)
      return d.toLocaleString('es-VE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      })
    } catch {
      return iso
    }
  }

  const logsFiltrados = useMemo(() => {
    const txt = filtroTexto.toLowerCase().trim()
    return logs.filter(item => {
      const jsonStr = JSON.stringify(item.detalles_json || {}).toLowerCase()
      const labelAccion = obtenerEtiquetaAccion(item.accion).toLowerCase()
      const coincideTexto =
        !txt ||
        item.accion.toLowerCase().includes(txt) ||
        labelAccion.includes(txt) ||
        item.entidad_afectada.toLowerCase().includes(txt) ||
        item.usuario_nombre.toLowerCase().includes(txt) ||
        item.usuario_ficha.toLowerCase().includes(txt) ||
        jsonStr.includes(txt)

      const coincideAccion = filtroAccion === 'TODAS' || item.accion === filtroAccion
      const coincideEntidad = filtroEntidad === 'TODAS' || item.entidad_afectada === filtroEntidad

      return coincideTexto && coincideAccion && coincideEntidad
    })
  }, [logs, filtroTexto, filtroAccion, filtroEntidad])

  return (
    <div className="space-y-6">

      {/* Cabecera */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-mono text-slate-500 mb-1">
            <ShieldCheck className="w-4 h-4 text-red-600" />
            <span className="font-bold text-slate-800 tracking-wider uppercase">Trazabilidad Inmutable</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Bitácora de Auditoría del Sistema
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Registro forense consolidado desde Supabase: altas, asignaciones, devoluciones, fallas, reparaciones, bajas y actas PDF.
          </p>
        </div>

        <button
          type="button"
          onClick={cargarLogs}
          disabled={loading}
          className="inline-flex items-center space-x-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-red-600' : ''}`} />
          <span>Actualizar Bitácora</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          Error consultando auditoría: {errorMsg}
        </div>
      )}

      {/* Filtros */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={filtroTexto}
            onChange={(e) => setFiltroTexto(e.target.value)}
            placeholder="Buscar por ficha, serial, código FMO, técnico, gerencia o detalle..."
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
          />
          {filtroTexto && (
            <button
              type="button"
              onClick={() => setFiltroTexto('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Limpiar búsqueda"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="flex items-center space-x-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            <select
              value={filtroAccion}
              onChange={(e) => setFiltroAccion(e.target.value)}
              className="w-full sm:w-auto py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 cursor-pointer"
            >
              <option value="TODAS">Todas las acciones ({logs.length})</option>
              {opcionesAcciones.map(acc => (
                <option key={acc.codigo} value={acc.codigo}>
                  {acc.label} ({acc.count})
                </option>
              ))}
            </select>
          </div>

          <select
            value={filtroEntidad}
            onChange={(e) => setFiltroEntidad(e.target.value)}
            className="w-full sm:w-auto py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 cursor-pointer"
          >
            <option value="TODAS">Todas las entidades</option>
            {opcionesEntidades.map(ent => (
              <option key={ent} value={ent}>
                {ent}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabla de Eventos */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between text-[11px] font-mono text-slate-500">
          <span>Mostrando {logsFiltrados.length} de {logs.length} eventos registrados</span>
          {(filtroAccion !== 'TODAS' || filtroEntidad !== 'TODAS' || filtroTexto) && (
            <button
              type="button"
              onClick={() => {
                setFiltroTexto('')
                setFiltroAccion('TODAS')
                setFiltroEntidad('TODAS')
              }}
              className="text-red-600 hover:text-red-700 font-bold cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-400 space-y-2">
            <Loader2 className="w-6 h-6 animate-spin text-red-600" />
            <p className="text-xs font-medium">Cargando bitácora desde Supabase...</p>
          </div>
        ) : logsFiltrados.length === 0 ? (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
            <Inbox className="w-8 h-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-600">Sin eventos para los filtros seleccionados</p>
            <p className="text-xs text-slate-400">
              Pruebe seleccionando otra acción o limpiando el buscador.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase text-[11px] tracking-wider">
                <tr>
                  <th scope="col" className="py-3 px-4">Marca de Tiempo</th>
                  <th scope="col" className="py-3 px-4">Técnico Operador</th>
                  <th scope="col" className="py-3 px-4">Acción Ejecutada</th>
                  <th scope="col" className="py-3 px-4">Entidad Afectada</th>
                  <th scope="col" className="py-3 px-4 text-right">Detalle Técnico</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-normal">
                {logsFiltrados.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-800 font-semibold">
                      {formatearFecha(log.created_at)}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-bold text-slate-900">{log.usuario_nombre}</p>
                      <p className="text-[11px] font-mono text-slate-400">{log.usuario_ficha}</p>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        title={log.accion}
                        className={`inline-flex items-center font-mono text-[11px] font-bold px-2.5 py-0.5 rounded border ${obtenerEstiloAccion(log.accion)}`}
                      >
                        {obtenerEtiquetaAccion(log.accion)}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-500">
                      {log.entidad_afectada} ({String(log.registro_id).substring(0, 10)})
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={() => setLogSeleccionado(log)}
                        className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-red-50 hover:text-red-700 text-slate-700 transition-colors cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        <span>Ver JSON</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Visor JSON */}
      {logSeleccionado && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 text-white rounded-xl max-w-lg w-full shadow-2xl border border-slate-800 overflow-hidden">
            <div className="bg-slate-800 px-5 py-3.5 flex items-center justify-between border-b border-slate-700">
              <div className="flex items-center space-x-2">
                <Code2 className="w-4 h-4 text-red-400" />
                <span className="font-mono text-xs font-bold">
                  Detalle del Registro ({obtenerEtiquetaAccion(logSeleccionado.accion)})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLogSeleccionado(null)}
                className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 font-mono text-xs">
              <p className="text-slate-400 mb-1.5">Código Acción: <span className="text-amber-300">{logSeleccionado.accion}</span></p>
              <p className="text-slate-400 mb-1.5">Origen: <span className="text-white">{logSeleccionado.origen}</span></p>
              <p className="text-slate-400 mb-1.5">ID Evento: <span className="text-white">{logSeleccionado.id}</span></p>
              <p className="text-slate-400 mb-4">Fecha: <span className="text-white">{formatearFecha(logSeleccionado.created_at)}</span></p>

              <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 overflow-x-auto max-h-72">
                <pre className="text-emerald-400">
                  {JSON.stringify(logSeleccionado.detalles_json, null, 2)}
                </pre>
              </div>
            </div>

            <div className="p-4 bg-slate-800/50 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setLogSeleccionado(null)}
                className="px-3.5 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Cerrar Visor
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
