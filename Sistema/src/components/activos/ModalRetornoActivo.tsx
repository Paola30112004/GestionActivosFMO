import { useState } from 'react'
import {
  X,
  RotateCcw,
  User,
  Building,
  CheckSquare,
  AlertCircle,
  ArrowRight
} from 'lucide-react'
import { retornarEquipoATaller } from '../../services/assetsService'
import type { EquipoTI, TrabajadorCustodio, Asignacion, EstadoOperativo } from '../../types/database'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'

export interface ModalRetornoActivoProps {
  abierto: boolean
  onCerrar: () => void
  onRetornoExitoso: () => void
  equipo: EquipoTI
  custodio: TrabajadorCustodio | null
  asignacion: Asignacion | null
  tecnicoId?: string
  tecnicoNombre?: string
}

export type ReturnAssetModalProps = ModalRetornoActivoProps

export function ModalRetornoActivo({
  abierto,
  onCerrar,
  onRetornoExitoso,
  equipo,
  custodio,
  asignacion,
  tecnicoId,
  tecnicoNombre
}: ModalRetornoActivoProps) {
  const [motivoTipo, setMotivoTipo] = useState('Desincorporación de personal / Fin de contrato')
  const [observaciones, setObservaciones] = useState('')
  const [estadoDestino, setEstadoDestino] = useState<EstadoOperativo>('DISPONIBLE_TALLER')

  // Verificación de periféricos devueltos
  const [devMonitor, setDevMonitor] = useState(asignacion?.inc_monitor || false)
  const [devTeclado, setDevTeclado] = useState(asignacion?.inc_teclado || false)
  const [devMouse, setDevMouse] = useState(asignacion?.inc_mouse || false)
  const [devRegulador, setDevRegulador] = useState(asignacion?.inc_regulador || false)
  const [devBolso, setDevBolso] = useState(asignacion?.inc_bolso || false)
  const [devRed, setDevRed] = useState(asignacion?.inc_disp_red || false)

  const [guardando, setGuardando] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!abierto) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    try {
      setGuardando(true)

      const detallesPerifericos = [
        asignacion?.inc_monitor ? `Monitor: ${devMonitor ? 'Devuelto' : 'PENDIENTE'}` : null,
        asignacion?.inc_teclado ? `Teclado: ${devTeclado ? 'Devuelto' : 'PENDIENTE'}` : null,
        asignacion?.inc_mouse ? `Mouse: ${devMouse ? 'Devuelto' : 'PENDIENTE'}` : null,
        asignacion?.inc_regulador ? `Regulador: ${devRegulador ? 'Devuelto' : 'PENDIENTE'}` : null,
        asignacion?.inc_bolso ? `Bolso: ${devBolso ? 'Devuelto' : 'PENDIENTE'}` : null,
        asignacion?.inc_disp_red ? `Adaptador Red: ${devRed ? 'Devuelto' : 'PENDIENTE'}` : null
      ].filter(Boolean).join(' | ')

      const motivoCompleto = `[${motivoTipo}] ${observaciones.trim() ? observaciones.trim() + ' — ' : ''}Recepción de periféricos: ${detallesPerifericos}. Receptor: ${tecnicoNombre || 'Analista'}`

      await retornarEquipoATaller({
        equipoId: equipo.id,
        motivo: motivoCompleto,
        tecnicoId,
        estadoDestino
      })

      onRetornoExitoso()
      onCerrar()
    } catch (err: any) {
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo procesar el retorno del activo a taller.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 text-slate-800">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all">

        {/* Encabezado */}
        <div className="bg-[#350003] px-5 py-4 text-white flex items-center justify-between border-b border-[#4a0306]">
          <div className="flex items-center space-x-2.5">
            <RotateCcw className="w-5 h-5 text-red-400" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base leading-tight">
                Retornar Activo a Taller (RF07)
              </h3>
              <p className="text-[10px] text-red-200/80">
                Desvincular custodia actual y devolver hardware a inventario de taller
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="text-red-200 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Ficha del custodio actual que entrega */}
          {custodio && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Custodio que entrega el equipo:
              </span>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <User className="w-4 h-4 text-slate-500" />
                  <span className="text-xs font-bold text-slate-900">{custodio.nombre_completo}</span>
                </div>
                <span className="font-mono text-xs font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {custodio.ficha}
                </span>
              </div>
              <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 pt-0.5">
                <Building className="w-3.5 h-3.5" />
                <span>{custodio.gerencia}</span>
              </div>
            </div>
          )}

          {/* Auditoría de Periféricos Devueltos */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <CheckSquare className="w-4 h-4 text-red-600" />
              <span>Verificación de Periféricos Devueltos</span>
            </label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {asignacion?.inc_monitor && (
                <label className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={devMonitor}
                    onChange={(e) => setDevMonitor(e.target.checked)}
                    className="w-4 h-4 text-red-600 rounded"
                  />
                  <span>Monitor LCD/LED</span>
                </label>
              )}
              {asignacion?.inc_teclado && (
                <label className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={devTeclado}
                    onChange={(e) => setDevTeclado(e.target.checked)}
                    className="w-4 h-4 text-red-600 rounded"
                  />
                  <span>Teclado USB</span>
                </label>
              )}
              {asignacion?.inc_mouse && (
                <label className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={devMouse}
                    onChange={(e) => setDevMouse(e.target.checked)}
                    className="w-4 h-4 text-red-600 rounded"
                  />
                  <span>Mouse Óptico</span>
                </label>
              )}
              {asignacion?.inc_regulador && (
                <label className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={devRegulador}
                    onChange={(e) => setDevRegulador(e.target.checked)}
                    className="w-4 h-4 text-red-600 rounded"
                  />
                  <span>Regulador de Voltaje</span>
                </label>
              )}
              {asignacion?.inc_bolso && (
                <label className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={devBolso}
                    onChange={(e) => setDevBolso(e.target.checked)}
                    className="w-4 h-4 text-red-600 rounded"
                  />
                  <span>Bolso de Transporte</span>
                </label>
              )}
              {asignacion?.inc_disp_red && (
                <label className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={devRed}
                    onChange={(e) => setDevRed(e.target.checked)}
                    className="w-4 h-4 text-red-600 rounded"
                  />
                  <span>Adaptador / Disp. Red</span>
                </label>
              )}
            </div>
          </div>

          {/* Motivo de la Devolución */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Motivo de la Devolución <span className="text-red-600">*</span>
            </label>
            <select
              value={motivoTipo}
              onChange={(e) => setMotivoTipo(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 font-medium"
            >
              <option value="Desincorporación de personal / Fin de contrato">Desincorporación de personal / Fin de contrato</option>
              <option value="Sustitución por equipo nuevo">Sustitución por equipo nuevo</option>
              <option value="Falla técnica / Envío a reparación">Falla técnica / Envío a reparación</option>
              <option value="Reubicación / Traslado de departamento">Reubicación / Traslado de departamento</option>
              <option value="Devolución voluntaria por desuso">Devolución voluntaria por desuso</option>
            </select>
          </div>

          {/* Observaciones técnicas */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Observaciones de Recepción
            </label>
            <textarea
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Detalles sobre el estado físico, accesorios o motivo..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
            />
          </div>

          {/* Estado Destino del Equipo */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Estado Operativo Posterior
            </label>
            <select
              value={estadoDestino}
              onChange={(e) => setEstadoDestino(e.target.value as EstadoOperativo)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 font-medium"
            >
              <option value="DISPONIBLE_TALLER">Disponible en Taller (Apto para nueva asignación)</option>
              <option value="EN_MANTENIMIENTO">En Mantenimiento (Requiere reparación o formateo en taller)</option>
            </select>
          </div>

          {/* Botones */}
          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={onCerrar}
              className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold shadow-md shadow-red-700/20 flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              {guardando ? (
                <span>Procesando retorno...</span>
              ) : (
                <>
                  <span>Confirmar Retorno a Taller</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </form>

      </div>
    </div>
  )
}

export { ModalRetornoActivo as ReturnAssetModal }

