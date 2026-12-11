import { useState } from 'react'
import {
  X,
  AlertTriangle,
  Wrench,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ArrowRight,
  Loader2,
  Zap,
  HardDrive,
  Cpu,
  MonitorOff,
  Wifi,
  Bug
} from 'lucide-react'
import type { EquipoTI, EstadoOperativo } from '../../types/database'
import { registrarFalla } from '../../services/assetsService'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'

export interface ModalReportarFallaProps {
  equipo: EquipoTI
  onClose: () => void
  onFallaRegistrada: () => void
  tecnicoNombre?: string
  tecnicoId?: string
}

export type ReportFaultModalProps = ModalReportarFallaProps

const CATEGORIAS_FALLA = [
  { id: 'fuente_poder', label: 'Fuente de Poder', icon: Zap, descripcion: 'PSU dañada, sin encendido, voltaje irregular' },
  { id: 'disco_almacenamiento', label: 'Disco / Almacenamiento', icon: HardDrive, descripcion: 'HDD/SSD defectuoso, sectores dañados, sin detección' },
  { id: 'placa_base', label: 'Placa Base / Motherboard', icon: Cpu, descripcion: 'Capacitores inflados, puertos quemados, sin POST' },
  { id: 'pantalla_video', label: 'Pantalla / Video', icon: MonitorOff, descripcion: 'Monitor dañado, GPU sin señal, artefactos visuales' },
  { id: 'red_conectividad', label: 'Red / Conectividad', icon: Wifi, descripcion: 'NIC quemada, sin conexión LAN/WiFi, cableado' },
  { id: 'software_so', label: 'Software / Sistema Operativo', icon: Bug, descripcion: 'SO corrupto, BSOD, malware, licencia inválida' },
]

export function ModalReportarFalla({
  equipo,
  onClose,
  onFallaRegistrada,
  tecnicoNombre,
  tecnicoId
}: ModalReportarFallaProps) {
  const [paso, setPaso] = useState<1 | 2>(1)
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<string>('')
  const [estadoDestino, setEstadoDestino] = useState<EstadoOperativo>('EN_MANTENIMIENTO')
  const [descripcion, setDescripcion] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [exitoMsg, setExitoMsg] = useState<string | null>(null)

  const estadoEsReparacion = equipo.estado_actual === 'EN_MANTENIMIENTO' || equipo.estado_actual === 'PROPUESTO_DESINCORPORACION'

  const opcionesEstado: { valor: EstadoOperativo; label: string; color: string; icon: typeof Wrench; desc: string }[] = estadoEsReparacion
    ? [
        {
          valor: 'DISPONIBLE_TALLER',
          label: 'Reparado → Disponible en Taller',
          color: 'emerald',
          icon: CheckCircle2,
          desc: 'El equipo fue reparado exitosamente y queda disponible para nueva asignación.'
        },
        {
          valor: 'PROPUESTO_DESINCORPORACION',
          label: 'Daño Irreparable → Desincorporar',
          color: 'red',
          icon: Trash2,
          desc: 'El equipo no puede ser reparado y se propone para baja técnica definitiva.'
        }
      ]
    : [
        {
          valor: 'EN_MANTENIMIENTO',
          label: 'Enviar a Mantenimiento',
          color: 'amber',
          icon: Wrench,
          desc: 'El equipo presenta una falla y será ingresado al taller de reparación.'
        },
        {
          valor: 'PROPUESTO_DESINCORPORACION',
          label: 'Proponer Desincorporación',
          color: 'red',
          icon: Trash2,
          desc: 'El equipo tiene un daño irreparable y se propone para baja técnica.'
        }
      ]

  const handleGuardar = async () => {
    setErrorMsg(null)

    if (!categoriaSeleccionada) {
      setErrorMsg('Seleccione una categoría de falla o diagnóstico.')
      return
    }
    if (!descripcion.trim()) {
      setErrorMsg('Escriba una descripción detallada del diagnóstico técnico.')
      return
    }

    setGuardando(true)
    try {
      await registrarFalla({
        equipoId: equipo.id,
        estadoNuevo: estadoDestino,
        categoriaFalla: CATEGORIAS_FALLA.find(c => c.id === categoriaSeleccionada)?.label || categoriaSeleccionada,
        descripcion: descripcion.trim(),
        cambiadoPor: tecnicoNombre || 'Técnico FMO',
        tecnicoId: tecnicoId
      })

      setExitoMsg('¡Diagnóstico registrado exitosamente en el historial del equipo!')
      setTimeout(() => {
        onFallaRegistrada()
        onClose()
      }, 1500)
    } catch (err: any) {
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo registrar el diagnóstico técnico.'))
    } finally {
      setGuardando(false)
    }
  }

  const estadoTexto: Record<string, string> = {
    DISPONIBLE_TALLER: 'Disponible en Taller',
    ASIGNADO_USUARIO: 'Asignado a Usuario',
    EN_MANTENIMIENTO: 'En Mantenimiento',
    PROPUESTO_DESINCORPORACION: 'Propuesto Desincorporación'
  }

  const estadoColor: Record<string, string> = {
    DISPONIBLE_TALLER: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    ASIGNADO_USUARIO: 'bg-blue-100 text-blue-800 border-blue-200',
    EN_MANTENIMIENTO: 'bg-amber-100 text-amber-800 border-amber-200',
    PROPUESTO_DESINCORPORACION: 'bg-red-100 text-red-800 border-red-200'
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Overlay */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto border border-slate-200">

        {/* Header */}
        <div className="sticky top-0 bg-white z-10 px-5 pt-5 pb-4 border-b border-slate-100">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {estadoEsReparacion ? 'Resolución de Diagnóstico' : 'Reporte de Falla Técnica'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {equipo.serial} • {equipo.marca} {equipo.modelo || ''}
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${estadoColor[equipo.estado_actual] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                {estadoTexto[equipo.estado_actual] || equipo.estado_actual}
              </span>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Mensajes */}
        <div className="px-5 pt-4 space-y-3">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
          {exitoMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start space-x-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{exitoMsg}</span>
            </div>
          )}
        </div>

        {/* Contenido */}
        <div className="px-5 pb-5 pt-2 space-y-5">

          {/* PASO 1: Seleccionar estado destino y categoría */}
          {paso === 1 && (
            <>
              {/* Estado Destino */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Acción Técnica
                </label>
                <div className="space-y-2">
                  {opcionesEstado.map(op => {
                    const Icon = op.icon
                    const sel = estadoDestino === op.valor
                    const colorMap: Record<string, string> = {
                      amber: sel ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-200' : 'border-slate-200 hover:border-amber-300',
                      red: sel ? 'border-red-500 bg-red-50 ring-2 ring-red-200' : 'border-slate-200 hover:border-red-300',
                      emerald: sel ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200' : 'border-slate-200 hover:border-emerald-300'
                    }
                    return (
                      <button
                        key={op.valor}
                        type="button"
                        onClick={() => setEstadoDestino(op.valor)}
                        className={`w-full flex items-start space-x-3 p-3 rounded-lg border transition-all cursor-pointer text-left ${colorMap[op.color] || ''}`}
                      >
                        <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${sel ? `text-${op.color}-600` : 'text-slate-400'}`} />
                        <div>
                          <p className={`text-xs font-bold ${sel ? 'text-slate-900' : 'text-slate-700'}`}>{op.label}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{op.desc}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Categoría de Falla */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Categoría del Diagnóstico
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIAS_FALLA.map(cat => {
                    const Icon = cat.icon
                    const sel = categoriaSeleccionada === cat.id
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoriaSeleccionada(cat.id)}
                        className={`flex flex-col items-start p-2.5 rounded-lg border transition-all cursor-pointer text-left ${
                          sel
                            ? 'border-red-500 bg-red-50 ring-2 ring-red-200'
                            : 'border-slate-200 hover:border-red-300 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className={`w-4 h-4 mb-1 ${sel ? 'text-red-600' : 'text-slate-400'}`} />
                        <p className={`text-[11px] font-bold leading-tight ${sel ? 'text-red-800' : 'text-slate-700'}`}>
                          {cat.label}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!categoriaSeleccionada) {
                    setErrorMsg('Seleccione una categoría de diagnóstico.')
                    return
                  }
                  setErrorMsg(null)
                  setPaso(2)
                }}
                className="w-full py-2.5 px-4 bg-[#3E0000] hover:bg-[#550000] text-white font-semibold rounded-lg shadow-md flex items-center justify-center space-x-2 transition-all cursor-pointer text-xs tracking-wide"
              >
                <span>Continuar al Diagnóstico</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}

          {/* PASO 2: Descripción del diagnóstico y confirmación */}
          {paso === 2 && (
            <>
              {/* Resumen de selección */}
              <div className="flex items-center space-x-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase">Categoría:</span>
                <span className="text-xs font-bold text-red-700">
                  {CATEGORIAS_FALLA.find(c => c.id === categoriaSeleccionada)?.label}
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-[10px] font-bold text-slate-500 uppercase">Acción:</span>
                <span className="text-xs font-bold text-slate-800">
                  {opcionesEstado.find(o => o.valor === estadoDestino)?.label}
                </span>
              </div>

              {/* Descripción Detallada */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Diagnóstico Técnico Detallado *
                </label>
                <textarea
                  value={descripcion}
                  onChange={e => setDescripcion(e.target.value)}
                  rows={4}
                  placeholder={`Describa con detalle técnico la falla encontrada, síntomas observados, pruebas realizadas y/o solución aplicada...\n\nEj: Se detectó disco duro mecánico Seagate 500GB con 47 sectores defectuosos según CrystalDiskInfo. El equipo presentaba pantallazos azules frecuentes (IRQL_NOT_LESS_OR_EQUAL). Se reemplazó por SSD Kingston A400 240GB y se reinstala Windows 10 LTSC.`}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 transition-all resize-none"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Este diagnóstico quedará registrado de forma inmutable en el historial del equipo.
                </p>
              </div>

              {/* Botones */}
              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaso(1)}
                  className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg transition-all cursor-pointer text-xs border border-slate-200"
                >
                  ← Atrás
                </button>
                <button
                  type="button"
                  disabled={guardando || !!exitoMsg}
                  onClick={handleGuardar}
                  className="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-semibold rounded-lg shadow-md flex items-center justify-center space-x-2 transition-all cursor-pointer text-xs"
                >
                  {guardando ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Registrar Diagnóstico</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export { ModalReportarFalla as ReportFaultModal }


