import { useState, useEffect, useCallback } from 'react'
import {
  FileSpreadsheet,
  FileText,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Monitor,
  Laptop,
  Filter,
  Table2,
  Inbox
} from 'lucide-react'
import {
  cargarDatosReporte,
  cargarLogoBase64,
  generarExcelCorporativo,
  generarPDFCorporativo,
  type FilaReporteActivo,
  type ResumenReporte,
  type FiltroTipoReporte,
  type FiltroEstadoReporte
} from '../../services/reportesService'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'

export interface ReportesSupervisorProps {
  usuario?: {
    id?: string
    nombre_completo: string
    ficha_tecnico: string | null
    rol: string
  }
}

const BADGE_ESTADO: Record<string, string> = {
  DISPONIBLE_TALLER: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ASIGNADO_USUARIO: 'bg-blue-50 text-blue-700 border-blue-200',
  EN_MANTENIMIENTO: 'bg-amber-50 text-amber-800 border-amber-200',
  PROPUESTO_DESINCORPORACION: 'bg-red-50 text-red-700 border-red-200'
}

export function ReportesSupervisor({ usuario }: ReportesSupervisorProps) {
  const [tipoReporte, setTipoReporte] = useState<FiltroTipoReporte>('TODOS')
  const [estadoReporte, setEstadoReporte] = useState<FiltroEstadoReporte>('TODOS')

  const [filas, setFilas] = useState<FilaReporteActivo[]>([])
  const [resumen, setResumen] = useState<ResumenReporte>({
    total: 0,
    enTaller: 0,
    asignados: 0,
    mantenimiento: 0,
    desincorporacion: 0,
    escritorio: 0,
    portatil: 0,
    conActa: 0,
    pendienteActa: 0,
    operatividadPct: 0,
    porGerencia: []
  })
  const [cargandoDatos, setCargandoDatos] = useState(true)
  const [generandoTipo, setGenerandoTipo] = useState<'excel' | 'pdf' | null>(null)
  const [notificacion, setNotificacion] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  const emisorNombre =
    usuario?.nombre_completo && usuario.nombre_completo.toLowerCase() !== 'ferromineragestionti@gmail.com'
      ? usuario.nombre_completo
      : 'Administrador'

  const actualizarVistaPrevia = useCallback(async () => {
    setCargandoDatos(true)
    try {
      const { filas: dataFilas, resumen: dataResumen } = await cargarDatosReporte(tipoReporte, estadoReporte)
      setFilas(dataFilas)
      setResumen(dataResumen)
    } catch (err: unknown) {
      setNotificacion({
        tipo: 'error',
        texto: obtenerMensajeErrorSeguro(err, 'No se pudo consultar el inventario en este momento.')
      })
    } finally {
      setCargandoDatos(false)
    }
  }, [tipoReporte, estadoReporte])

  useEffect(() => {
    actualizarVistaPrevia()
  }, [actualizarVistaPrevia])

  const dispararDescarga = (blob: Blob, nombreArchivo: string) => {
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', nombreArchivo)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => window.URL.revokeObjectURL(url), 1000)
  }

  // Descarga de Excel Corporativo con ExcelJS
  const descargarExcel = async () => {
    try {
      setGenerandoTipo('excel')
      setNotificacion(null)

      const [{ filas: filasFrescas, resumen: resumenFresco }, logoBase64] = await Promise.all([
        cargarDatosReporte(tipoReporte, estadoReporte),
        cargarLogoBase64()
      ])

      setFilas(filasFrescas)
      setResumen(resumenFresco)

      if (filasFrescas.length === 0) {
        setNotificacion({
          tipo: 'error',
          texto: 'No hay equipos que coincidan con los filtros seleccionados para exportar a Excel.'
        })
        return
      }

      const { buffer, nombreArchivo } = await generarExcelCorporativo(filasFrescas, resumenFresco, {
        tipoReporte,
        estadoReporte,
        emitidoPor: emisorNombre,
        logoBase64
      })

      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
      dispararDescarga(blob, nombreArchivo)

      setNotificacion({
        tipo: 'ok',
        texto: `Planilla Excel generada (${filasFrescas.length} equipos + hoja Resumen Ejecutivo): ${nombreArchivo}`
      })
    } catch (err: unknown) {
      setNotificacion({
        tipo: 'error',
        texto: obtenerMensajeErrorSeguro(err, 'No se pudo generar el archivo Excel.')
      })
    } finally {
      setGenerandoTipo(null)
    }
  }

  // Descarga de PDF Formal Corporativo con jsPDF + autoTable
  const descargarPDF = async () => {
    try {
      setGenerandoTipo('pdf')
      setNotificacion(null)

      const [{ filas: filasFrescas, resumen: resumenFresco }, logoBase64] = await Promise.all([
        cargarDatosReporte(tipoReporte, estadoReporte),
        cargarLogoBase64()
      ])

      setFilas(filasFrescas)
      setResumen(resumenFresco)

      if (filasFrescas.length === 0) {
        setNotificacion({
          tipo: 'error',
          texto: 'No hay equipos que coincidan con los filtros seleccionados para exportar a PDF.'
        })
        return
      }

      const { blob, nombreArchivo } = await generarPDFCorporativo(filasFrescas, resumenFresco, {
        tipoReporte,
        estadoReporte,
        emitidoPor: emisorNombre,
        logoBase64
      })

      dispararDescarga(blob, nombreArchivo)

      setNotificacion({
        tipo: 'ok',
        texto: `Reporte PDF oficial generado (${filasFrescas.length} equipos con trazabilidad y firmas): ${nombreArchivo}`
      })
    } catch (err: unknown) {
      setNotificacion({
        tipo: 'error',
        texto: obtenerMensajeErrorSeguro(err, 'No se pudo generar el reporte PDF.')
      })
    } finally {
      setGenerandoTipo(null)
    }
  }

  return (
    <div className="space-y-6">

      {/* Cabecera */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-mono text-slate-500 mb-1">
            <FileSpreadsheet className="w-4 h-4 text-red-600" />
            <span className="font-bold text-slate-800 tracking-wider uppercase">Generación Oficial de Planillas</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Centro de Reportes y Descargas
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Exporte planillas profesionales con datos reales de Supabase, tablas filtrables en Excel y actas consolidadas en PDF.
          </p>
        </div>

        <button
          type="button"
          onClick={actualizarVistaPrevia}
          disabled={cargandoDatos}
          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-60 self-start sm:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${cargandoDatos ? 'animate-spin text-red-600' : ''}`} />
          <span>Actualizar datos</span>
        </button>
      </div>

      {/* Notificación de estado */}
      {notificacion && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center space-x-2 ${
            notificacion.tipo === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {notificacion.tipo === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          )}
          <span className="font-medium">{notificacion.texto}</span>
        </div>
      )}

      {/* Filtros + Tarjetas de Exportación */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Filtros del Reporte */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-2.5 flex items-center space-x-1.5">
              <Filter className="w-4 h-4 text-red-600" />
              <span>1. Configurar Filtros</span>
            </h3>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Tipo de Activo
            </p>
            <div className="space-y-1">
              {[
                { id: 'TODOS' as const, label: 'Todos los Activos (Consolidado)' },
                { id: 'ESCRITORIO' as const, label: 'Equipos de Escritorio' },
                { id: 'PORTATIL' as const, label: 'Equipos Portátiles (Laptops)' }
              ].map(opt => (
                <label
                  key={opt.id}
                  className={`flex items-center space-x-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-xs font-medium transition-colors ${
                    tipoReporte === opt.id
                      ? 'bg-red-50 text-red-900 font-bold border border-red-200'
                      : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <input
                    type="radio"
                    name="filtroTipo"
                    checked={tipoReporte === opt.id}
                    onChange={() => setTipoReporte(opt.id)}
                    className="accent-red-600"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label
              htmlFor="filtroEstadoReporte"
              className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5"
            >
              Estado Operativo
            </label>
            <select
              id="filtroEstadoReporte"
              value={estadoReporte}
              onChange={(e) => setEstadoReporte(e.target.value as FiltroEstadoReporte)}
              className="w-full py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 cursor-pointer"
            >
              <option value="TODOS">Todos los estados</option>
              <option value="DISPONIBLE_TALLER">Disponible en Taller</option>
              <option value="ASIGNADO_USUARIO">Asignado a Usuario</option>
              <option value="EN_MANTENIMIENTO">En Mantenimiento</option>
              <option value="PROPUESTO_DESINCORPORACION">Propuesto a Baja</option>
            </select>
          </div>
        </div>

        {/* Exportar Excel */}
        <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-emerald-600 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                2 HOJAS • TABLA FILTRABLE
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Planilla Excel Profesional (.xlsx)</h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Formato corporativo FMO listo para auditoría y análisis:
            </p>
            <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600">
              <li>• Tabla oficial de Excel con <strong>filtros ▼</strong> y fila de totales dinámica</li>
              <li>• Colores institucionales, semaforización por estado y filas alternas</li>
              <li>• Alturas de fila y anchos autoajustados (sin texto cortado)</li>
              <li>• Hoja adicional de <strong>Resumen Ejecutivo</strong> con fórmulas vivas</li>
            </ul>
          </div>
          <button
            type="button"
            disabled={generandoTipo !== null || cargandoDatos || filas.length === 0}
            onClick={descargarExcel}
            className="mt-5 w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-2 cursor-pointer disabled:cursor-not-allowed"
          >
            {generandoTipo === 'excel' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generando Excel...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Descargar Excel ({resumen.total})</span>
              </>
            )}
          </button>
        </div>

        {/* Exportar PDF */}
        <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-red-600 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                A4 HORIZONTAL • FIRMAS
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Reporte Formal PDF (.pdf)</h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Documento oficial imprimible para jefatura y Bienes Nacionales:
            </p>
            <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600">
              <li>• Membrete FMO con logo, código de documento y paginación</li>
              <li>• Tarjetas KPI de disponibilidad y porcentaje de operatividad</li>
              <li>• Tabla completa de equipos, custodios, periféricos y diagnósticos</li>
              <li>• Distribución por gerencia y recuadro formal de 3 firmas</li>
            </ul>
          </div>
          <button
            type="button"
            disabled={generandoTipo !== null || cargandoDatos || filas.length === 0}
            onClick={descargarPDF}
            className="mt-5 w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-2 cursor-pointer disabled:cursor-not-allowed"
          >
            {generandoTipo === 'pdf' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generando PDF...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Descargar PDF ({resumen.total})</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mini Barra Resumen KPI del Filtro Actual */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Selección', val: resumen.total, cls: 'text-slate-900 border-t-[#350003]' },
          { label: 'En Taller', val: resumen.enTaller, cls: 'text-emerald-700 border-t-emerald-500' },
          { label: 'Asignados', val: resumen.asignados, cls: 'text-blue-700 border-t-blue-500' },
          { label: 'Mantenimiento', val: resumen.mantenimiento, cls: 'text-amber-700 border-t-amber-500' },
          { label: 'Propuesto Baja', val: resumen.desincorporacion, cls: 'text-red-700 border-t-red-500' },
          { label: 'Operatividad', val: `${resumen.operatividadPct}%`, cls: 'text-[#350003] border-t-red-700' }
        ].map(k => (
          <div key={k.label} className={`bg-white rounded-xl border border-slate-200 border-t-2 p-3 shadow-xs ${k.cls}`}>
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">{k.label}</p>
            <p className="text-xl font-black font-mono mt-1">{cargandoDatos ? '—' : k.val}</p>
          </div>
        ))}
      </div>

      {/* Vista Previa de la Planilla Real */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <Table2 className="w-4 h-4 text-[#350003]" />
            <h3 className="text-sm font-bold text-slate-900">
              Vista previa de registros a exportar
            </h3>
          </div>
          <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded">
            {filas.length} {filas.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {cargandoDatos ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-400 space-y-2">
            <Loader2 className="w-6 h-6 animate-spin text-red-600" />
            <p className="text-xs font-medium">Cargando datos reales desde Supabase...</p>
          </div>
        ) : filas.length === 0 ? (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
            <Inbox className="w-8 h-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-600">Sin equipos para este filtro</p>
            <p className="text-xs text-slate-400">
              Cambie el tipo de equipo o el estado operativo para visualizar registros disponibles.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#350003] text-white font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 text-center">N°</th>
                  <th className="py-2.5 px-3">Código FMO / Serial</th>
                  <th className="py-2.5 px-3">Equipo</th>
                  <th className="py-2.5 px-3 text-center">Estado</th>
                  <th className="py-2.5 px-3">Custodio</th>
                  <th className="py-2.5 px-3">Gerencia / Ubicación</th>
                  <th className="py-2.5 px-3">Periféricos</th>
                  <th className="py-2.5 px-3 text-center">Acta PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map((f, idx) => {
                  const Icon = f.tipo === 'PORTATIL' ? Laptop : Monitor
                  return (
                    <tr key={f.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-500">{f.nro}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-mono font-bold text-slate-900">{f.codigoFmo}</p>
                        <p className="font-mono text-[10px] text-slate-500">{f.serial}</p>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center space-x-1.5">
                          <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <div>
                            <p className="font-semibold text-slate-900">{f.marca} {f.modelo}</p>
                            <p className="text-[10px] text-slate-500">{f.tipoLabel}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${BADGE_ESTADO[f.estadoCodigo] || 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                          {f.estadoLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className={`font-medium ${f.nombreCustodio === 'Sin asignar' ? 'text-slate-400 italic' : 'text-slate-800'}`}>
                          {f.nombreCustodio}
                        </p>
                        {f.fichaCustodio !== '—' && (
                          <p className="text-[10px] font-mono text-slate-500">{f.fichaCustodio}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-48 truncate" title={f.gerencia}>
                        {f.gerencia}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-44 truncate" title={f.resumenPerifericos}>
                        {f.resumenPerifericos}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded ${
                            f.actaPdf === 'Digitalizada'
                              ? 'bg-emerald-50 text-emerald-700'
                              : f.actaPdf === 'Pendiente'
                                ? 'bg-amber-50 text-amber-800'
                                : 'text-slate-400'
                          }`}
                        >
                          {f.actaPdf}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  )
}
