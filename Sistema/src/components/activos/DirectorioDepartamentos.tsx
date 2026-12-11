import { useState, useEffect } from 'react'
import {
  Building,
  User,
  Search,
  Monitor,
  Laptop,
  ExternalLink,
  Loader2,
  CheckCircle2,
  Printer,
  FileCheck2,
  X
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { TrabajadorCustodio, Asignacion, EquipoTI } from '../../types/database'
import { listarGerencias } from '../../services/assetsService'

export interface DirectorioDepartamentosProps {
  onSeleccionarEquipo?: (equipoId: string) => void
}

export type DirectoryAndDepartmentsProps = DirectorioDepartamentosProps

interface CustodioConEquipos extends TrabajadorCustodio {
  asignacionesVigentes: (Asignacion & { equipo: EquipoTI })[]
  asignacionesHistoricas: (Asignacion & { equipo: EquipoTI })[]
}

export function DirectorioDepartamentos({ onSeleccionarEquipo }: DirectorioDepartamentosProps) {
  const [modo, setModo] = useState<'gerencia' | 'trabajador'>('gerencia')
  const [gerencias, setGerencias] = useState<string[]>([])
  const [gerenciaSeleccionada, setGerenciaSeleccionada] = useState<string>('')
  const [queryTrabajador, setQueryTrabajador] = useState('')
  const [custodios, setCustodios] = useState<CustodioConEquipos[]>([])
  const [cargando, setCargando] = useState(false)
  const [custodioPazYSalvo, setCustodioPazYSalvo] = useState<CustodioConEquipos | null>(null)

  // Cargar gerencias disponibles
  useEffect(() => {
    const cargarG = async () => {
      try {
        const lista = await listarGerencias()
        if (lista.length > 0) {
          setGerencias(lista)
          setGerenciaSeleccionada(lista[0])
        } else {
          // Gerencias predeterminadas institucionales de CVG Ferrominera
          const defaults = [
            'Gerencia de Telemática e Informática',
            'Gerencia de Operaciones Mineras',
            'Gerencia de Planta de Concentración',
            'Gerencia de Ferrocarril',
            'Gerencia de Mantenimiento',
            'Gerencia de Calidad y Procesos',
            'Presidencia y Dirección General'
          ]
          setGerencias(defaults)
          setGerenciaSeleccionada(defaults[0])
        }
      } catch (err) {
        console.warn('Error listando gerencias:', err)
      }
    }
    cargarG()
  }, [])

  // Cargar custodios y equipos según el modo y filtro activo
  useEffect(() => {
    const buscar = async () => {
      setCargando(true)
      try {
        let queryBuilder = supabase.from('trabajadores_custodios').select('*')

        if (modo === 'gerencia' && gerenciaSeleccionada) {
          queryBuilder = queryBuilder.ilike('gerencia', `%${gerenciaSeleccionada.trim()}%`)
        } else if (modo === 'trabajador' && queryTrabajador.trim()) {
          queryBuilder = queryBuilder.or(`ficha.ilike.%${queryTrabajador.trim()}%,nombre_completo.ilike.%${queryTrabajador.trim()}%`)
        }

        const { data: listaCustodios, error } = await queryBuilder.limit(30)
        if (error) throw error

        const enriquecidos: CustodioConEquipos[] = []
        for (const c of (listaCustodios || [])) {
          // Obtener todas las asignaciones
          const { data: asignaciones } = await supabase
            .from('asignaciones')
            .select('*, equipo:equipos_ti(*)')
            .eq('custodio_id', c.id)

          const vigentes = (asignaciones || []).filter(a => a.es_vigente && a.equipo)
          const historicas = (asignaciones || []).filter(a => !a.es_vigente && a.equipo)

          enriquecidos.push({
            ...c,
            asignacionesVigentes: vigentes as any,
            asignacionesHistoricas: historicas as any
          })
        }

        setCustodios(enriquecidos)
      } catch (err) {
        console.warn('Error cargando directorio:', err)
      } finally {
        setCargando(false)
      }
    }

    buscar()
  }, [modo, gerenciaSeleccionada, queryTrabajador])

  const totalEquiposActivos = custodios.reduce((acc, c) => acc + c.asignacionesVigentes.length, 0)

  return (
    <div className="space-y-5">

      {/* =========================================================
          ENCABEZADO
          ========================================================= */}
      <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center space-x-2 mb-1">
            
          </div>
          <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
            Trazabilidad por Gerencia y Custodios
          </h2>
          <p className="text-xs text-slate-500">
            Consulte la distribución de activos tecnológicos por departamento o audite el historial de un trabajador.
          </p>
        </div>

        {/* Selector de modo */}
        <div className="flex items-center bg-slate-100 rounded-lg p-1 border border-slate-200">
          <button
            onClick={() => setModo('gerencia')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              modo === 'gerencia'
                ? 'bg-white text-slate-900 shadow-sm font-bold'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>Por Gerencia</span>
          </button>
          <button
            onClick={() => setModo('trabajador')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              modo === 'trabajador'
                ? 'bg-white text-slate-900 shadow-sm font-bold'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Por Ficha Trabajador</span>
          </button>
        </div>
      </div>

      {/* =========================================================
          FILTROS DINÁMICOS
          ========================================================= */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        {modo === 'gerencia' ? (
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Seleccione Gerencia o Área Operativa
            </label>
            <div className="flex flex-wrap gap-1.5">
              {gerencias.map(g => (
                <button
                  key={g}
                  onClick={() => setGerenciaSeleccionada(g)}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${
                    gerenciaSeleccionada === g
                      ? 'bg-red-600 text-white font-bold border-red-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Buscar Trabajador por Ficha o Nombre
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="text"
                value={queryTrabajador}
                onChange={e => setQueryTrabajador(e.target.value)}
                placeholder="Ingrese ficha o nombre del trabajador..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
              />
            </div>
          </div>
        )}
      </div>

      {/* =========================================================
          MÉTRICAS DEL FILTRO ACTUAL
          ========================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center space-x-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <Monitor className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Activos en Custodia</p>
            <p className="text-xl font-black text-slate-900 leading-tight">{totalEquiposActivos}</p>
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center space-x-3">
          <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
            <User className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Custodios Registrados</p>
            <p className="text-xl font-black text-slate-900 leading-tight">{custodios.length}</p>
          </div>
        </div>
      </div>

      {/* =========================================================
          LISTADO DE CUSTODIOS Y SUS EQUIPOS
          ========================================================= */}
      {cargando ? (
        <div className="flex items-center justify-center py-12 space-x-2 text-slate-400 text-xs">
          <Loader2 className="w-5 h-5 animate-spin text-red-600" />
          <span>Consultando base de datos de custodias...</span>
        </div>
      ) : custodios.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200 p-6">
          <Building className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-xs font-semibold text-slate-700">No se encontraron trabajadores en este criterio</p>
          <p className="text-[11px] text-slate-400 mt-1">Los activos entregados a esta gerencia aparecerán aquí con su historial completo.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {custodios.map(custodio => (
            <div key={custodio.id} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Encabezado del custodio */}
              <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-full bg-red-600 text-white font-bold flex items-center justify-center text-xs shadow-xs">
                    {custodio.nombre_completo.charAt(0)}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">{custodio.nombre_completo}</h4>
                    <div className="flex items-center space-x-2 text-[11px] text-slate-500 font-medium">
                      <span className="font-mono font-bold text-slate-700">Ficha: {custodio.ficha}</span>
                      <span>•</span>
                      <span>{custodio.gerencia}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setCustodioPazYSalvo(custodio)}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-red-50 hover:text-red-700 text-slate-700 font-bold border border-slate-200 transition-colors cursor-pointer"
                    title="Emitir Certificado de Custodia / Solvencia TI"
                  >
                    <FileCheck2 className="w-3.5 h-3.5 text-red-600" />
                    <span>Solvencia / Custodia</span>
                  </button>
                  <span className="font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                    {custodio.asignacionesVigentes.length} activo(s)
                  </span>
                  {custodio.asignacionesHistoricas.length > 0 && (
                    <span className="font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                      {custodio.asignacionesHistoricas.length} previo(s)
                    </span>
                  )}
                </div>
              </div>

              {/* Equipos vigentes */}
              <div className="p-4 space-y-3">
                {custodio.asignacionesVigentes.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">Sin equipos asignados actualmente.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {custodio.asignacionesVigentes.map(asig => {
                      const eq = asig.equipo
                      const Icon = eq.tipo === 'PORTATIL' ? Laptop : Monitor
                      return (
                        <div
                          key={asig.id}
                          className="p-3 rounded-lg border border-slate-200 hover:border-red-300 bg-white transition-all flex items-start justify-between"
                        >
                          <div className="flex items-start space-x-2.5">
                            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0 mt-0.5">
                              <Icon className="w-4 h-4 text-blue-600" />
                            </div>
                            <div>
                              <p className="text-xs font-bold text-slate-900">{eq.marca} {eq.modelo || ''}</p>
                              <p className="text-[11px] font-mono text-slate-600">
                                Serial: <strong>{eq.serial}</strong>
                                {eq.codigo_bien_nacional && ` • FMO: ${eq.codigo_bien_nacional}`}
                              </p>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                Solicitud: {asig.numero_solicitud} • Entrega: {asig.fecha_entrega}
                              </p>
                            </div>
                          </div>

                          {onSeleccionarEquipo && (
                            <button
                              onClick={() => onSeleccionarEquipo(eq.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer transition-colors"
                              title="Ver expediente del activo"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Histórico colapsado de equipos anteriores devueltos */}
                {custodio.asignacionesHistoricas.length > 0 && (
                  <details className="mt-3 text-xs text-slate-600 border-t border-slate-100 pt-2">
                    <summary className="cursor-pointer font-bold text-slate-500 hover:text-slate-800 select-none">
                      Ver historial previo ({custodio.asignacionesHistoricas.length} equipo(s) devuelto(s))
                    </summary>
                    <div className="mt-2 space-y-1.5 pl-2">
                      {custodio.asignacionesHistoricas.map(asig => (
                        <div key={asig.id} className="text-[11px] text-slate-500 flex items-center justify-between py-1 border-b border-slate-100">
                          <span>{asig.equipo.marca} {asig.equipo.modelo} • <strong className="font-mono">{asig.equipo.serial}</strong></span>
                          <span>Entregado: {asig.fecha_entrega} — Devuelto: {asig.fecha_devolucion?.slice(0, 10) || '—'}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* =========================================================
          MODAL / PLANILLA DE SOLVENCIA Y CUSTODIA TI (RF15)
          ========================================================= */}
      {custodioPazYSalvo && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 text-slate-800">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all">
            
            {/* Header del Modal */}
            <div className="bg-[#350003] px-6 py-4 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <FileCheck2 className="w-5 h-5 text-red-300" />
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base leading-tight">
                    Constancia Oficial de Custodia TI (RF15)
                  </h3>
                  <p className="text-[10px] text-red-200/80">
                    Departamento de Soporte Técnico • CVG Ferrominera Orinoco
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustodioPazYSalvo(null)}
                className="text-red-200 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Documento Imprimible */}
            <div className="p-6 space-y-5 print:p-0">
              {/* Membrete Oficial */}
              <div className="border-b-2 border-slate-800 pb-3 flex items-start justify-between">
                <div className="flex items-center space-x-3">
                  <img src="/logo-ferrominera.png" alt="" className="w-10 h-10 object-contain" />
                  <div>
                    <h4 className="text-xs font-black uppercase text-slate-900 leading-tight">
                      CVG Ferrominera Orinoco, C.A.
                    </h4>
                    <p className="text-[11px] font-bold text-slate-600">
                      Gerencia de Telemática e Informática • Departamento de Soporte Técnico
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Sistema de Trazabilidad y Gestión de Activos TI
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-slate-100 rounded border border-slate-200">
                    CONST-TI-{new Date().getFullYear()}
                  </span>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Fecha: {new Date().toLocaleDateString('es-VE')}
                  </p>
                </div>
              </div>

              {/* Datos del Trabajador */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Trabajador Custodio:</span>
                  <span className="font-extrabold text-slate-900 text-sm">{custodioPazYSalvo.nombre_completo}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Ficha de Nómina:</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">{custodioPazYSalvo.ficha}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Gerencia de Adscripción:</span>
                  <span className="font-semibold text-slate-800">{custodioPazYSalvo.gerencia}</span>
                </div>
              </div>

              {/* Dictamen de Estado */}
              <div className={`p-3 rounded-lg border text-xs font-bold flex items-center justify-between ${
                custodioPazYSalvo.asignacionesVigentes.length === 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}>
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {custodioPazYSalvo.asignacionesVigentes.length === 0
                      ? 'DICTAMEN: SOLVENTE (PAZ Y SALVO TECNOLÓGICO) — Cero equipos pendientes'
                      : `DICTAMEN: CUSTODIA ACTIVA — Mantiene ${custodioPazYSalvo.asignacionesVigentes.length} activo(s) bajo su responsabilidad`
                    }
                  </span>
                </div>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white border">
                  {custodioPazYSalvo.asignacionesVigentes.length === 0 ? 'PAZ Y SALVO' : 'CUSTODIA VIGENTE'}
                </span>
              </div>

              {/* Detalle de Equipos Asignados */}
              <div>
                <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Relación de Bienes Tecnológicos Asignados
                </h5>
                {custodioPazYSalvo.asignacionesVigentes.length === 0 ? (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-center text-xs text-slate-500 italic">
                    El trabajador no posee estaciones de trabajo ni laptops asignadas a la fecha.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="p-2.5">Tipo / Equipo</th>
                          <th className="p-2.5">Serial / CBN</th>
                          <th className="p-2.5">Periféricos Incluidos</th>
                          <th className="p-2.5">Solicitud</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {custodioPazYSalvo.asignacionesVigentes.map(asig => (
                          <tr key={asig.id}>
                            <td className="p-2.5 font-bold text-slate-900">
                              {asig.equipo.tipo} • {asig.equipo.marca} {asig.equipo.modelo}
                            </td>
                            <td className="p-2.5 font-mono">
                              <span className="font-bold text-red-700">{asig.equipo.serial}</span>
                              {asig.equipo.codigo_bien_nacional && (
                                <span className="block text-[10px] text-slate-500">FMO: {asig.equipo.codigo_bien_nacional}</span>
                              )}
                            </td>
                            <td className="p-2.5 text-[11px] text-slate-600">
                              {[
                                asig.inc_monitor ? 'Monitor' : null,
                                asig.inc_teclado ? 'Teclado' : null,
                                asig.inc_mouse ? 'Mouse' : null,
                                asig.inc_regulador ? 'Regulador' : null,
                                asig.inc_bolso ? 'Bolso' : null,
                                asig.inc_disp_red ? 'Adapt. Red' : null
                              ].filter(Boolean).join(', ') || 'Solo CPU/Equipo'}
                            </td>
                            <td className="p-2.5 font-mono text-[11px] text-slate-500">
                              {asig.numero_solicitud} ({asig.fecha_entrega})
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Firmas de Conformidad */}
              <div className="pt-6 grid grid-cols-2 gap-8 text-center text-xs">
                <div>
                  <div className="border-b border-slate-300 pb-8 mb-1.5" />
                  <p className="font-bold text-slate-800">{custodioPazYSalvo.nombre_completo}</p>
                  <p className="text-[10px] text-slate-400 font-mono">Ficha: {custodioPazYSalvo.ficha}</p>
                  <p className="text-[10px] text-slate-500">Trabajador Custodio</p>
                </div>
                <div>
                  <div className="border-b border-slate-300 pb-8 mb-1.5" />
                  <p className="font-bold text-slate-800">Soporte Técnico TI</p>
                  <p className="text-[10px] text-slate-400">CVG Ferrominera Orinoco</p>
                  <p className="text-[10px] text-slate-500">Firma y Sello Autorizado</p>
                </div>
              </div>
            </div>

            {/* Footer con Botón Imprimir */}
            <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setCustodioPazYSalvo(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-white rounded-lg text-xs font-bold cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold shadow-md shadow-red-700/20 flex items-center space-x-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Constancia</span>
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  )
}

export { DirectorioDepartamentos as DirectoryAndDepartments }

