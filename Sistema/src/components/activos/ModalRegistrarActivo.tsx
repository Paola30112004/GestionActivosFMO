import { useState, useEffect } from 'react'
import {
  X,
  Monitor,
  Laptop,
  Printer,
  CheckCircle2,
  AlertCircle,
  Hash,
  Shield,
  Layers,
  ArrowRight,
  PackagePlus,
  RotateCcw
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import {
  registrarNuevoActivo,
  verificarSerialExiste,
  verificarCBNExiste
} from '../../services/assetsService'
import type { EquipoTI, EstadoOperativo } from '../../types/database'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'

export interface ModalRegistrarActivoProps {
  abierto: boolean
  onCerrar: () => void
  onActivoCreado?: (nuevoEquipo: EquipoTI) => void
  tecnicoId?: string
  tecnicoNombre?: string
}

export type RegisterAssetModalProps = ModalRegistrarActivoProps

export function ModalRegistrarActivo({
  abierto,
  onCerrar,
  onActivoCreado,
  tecnicoId,
  tecnicoNombre
}: ModalRegistrarActivoProps) {
  const [tipo, setTipo] = useState<'ESCRITORIO' | 'PORTATIL'>('ESCRITORIO')
  const [serial, setSerial] = useState('')
  const [codigoBienNacional, setCodigoBienNacional] = useState('')
  const [marca, setMarca] = useState('HP')
  const [modelo, setModelo] = useState('')
  const [origenLote, setOrigenLote] = useState('Almacén de Telemática - Lote Corporativo')
  const [estadoInicial, setEstadoInicial] = useState<EstadoOperativo>('DISPONIBLE_TALLER')

  // Estados de validación en tiempo real (Diagrama 1, pág. 10)
  const [serialDuplicado, setSerialDuplicado] = useState(false)
  const [cbnDuplicado, setCbnDuplicado] = useState(false)
  const [verificandoSerial, setVerificandoSerial] = useState(false)

  const [guardando, setGuardando] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [equipoCreado, setEquipoCreado] = useState<EquipoTI | null>(null)

  // Verificación de duplicidad de serial (Debounced)
  useEffect(() => {
    if (!serial.trim()) {
      setSerialDuplicado(false)
      return
    }

    const timer = setTimeout(async () => {
      setVerificandoSerial(true)
      try {
        const existe = await verificarSerialExiste(serial.trim())
        setSerialDuplicado(existe)
      } catch {
        setSerialDuplicado(false)
      } finally {
        setVerificandoSerial(false)
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [serial])

  // Verificación de duplicidad de Código FMO
  useEffect(() => {
    if (!codigoBienNacional.trim()) {
      setCbnDuplicado(false)
      return
    }

    const timer = setTimeout(async () => {
      try {
        const existe = await verificarCBNExiste(codigoBienNacional.trim())
        setCbnDuplicado(existe)
      } catch {
        setCbnDuplicado(false)
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [codigoBienNacional])

  if (!abierto) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (!serial.trim()) {
      setErrorMsg('El número de serial de fábrica es obligatorio.')
      return
    }

    if (serialDuplicado) {
      setErrorMsg('El serial ingresado ya existe en la base de datos de CVG Ferrominera.')
      return
    }

    if (cbnDuplicado) {
      setErrorMsg('El Código de Bien Nacional ya está asignado a otro activo.')
      return
    }

    try {
      setGuardando(true)

      const nuevo = await registrarNuevoActivo({
        serial: serial.trim().toUpperCase(),
        codigo_bien_nacional: codigoBienNacional.trim() ? codigoBienNacional.trim().toUpperCase() : null,
        tipo,
        marca: marca.trim(),
        modelo: modelo.trim() || (tipo === 'ESCRITORIO' ? 'Small Form Factor' : 'Laptop Estándar'),
        estado_inicial: estadoInicial,
        origen_lote: origenLote.trim() || 'Almacén de Telemática',
        tecnicoId
      })

      setEquipoCreado(nuevo)
      if (onActivoCreado) {
        onActivoCreado(nuevo)
      }
    } catch (err: any) {
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo guardar el activo. Intente nuevamente.'))
    } finally {
      setGuardando(false)
    }
  }

  const handleReiniciarParaOtro = () => {
    setSerial('')
    setCodigoBienNacional('')
    setModelo('')
    setEquipoCreado(null)
    setErrorMsg(null)
  }

  const handleImprimirEtiqueta = () => {
    window.print()
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 text-slate-800">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all">

        {/* =========================================================
            CASO A: PANTALLA DE ÉXITO Y GENERACIÓN DE ETIQUETA QR (RF03)
            ========================================================= */}
        {equipoCreado ? (
          <div className="p-6 space-y-6">
            <div className="text-center">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-6 h-6 stroke-[2.5]" />
              </div>
              <h3 className="text-lg font-black text-slate-900 tracking-tight">
                ¡Activo Registrado en Base de Datos!
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Identificador QR generado automáticamente (RF03) para rotulado en taller.
              </p>
            </div>

            {/* Visualización de Etiqueta Física Institucional FMO */}
            <div className="border-2 border-dashed border-red-300 rounded-xl p-4 bg-slate-50 relative print:border-black print:bg-white">
              <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center space-x-4">
                <div className="bg-white p-2 rounded border border-slate-300 shrink-0">
                  <QRCodeSVG
                    value={equipoCreado.qr_identificador || equipoCreado.serial}
                    size={105}
                    level="M"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1 text-left">
                  <div className="flex items-center space-x-1.5 border-b border-slate-200 pb-1">
                    <img src="/logo-ferrominera.png" alt="" className="w-4 h-4 object-contain" />
                    <span className="text-[10px] font-black tracking-wider text-slate-800 uppercase">
                      CVG Ferrominera Orinoco
                    </span>
                  </div>
                  <p className="text-[10px] font-mono text-slate-500 font-bold uppercase">
                    Taller de Soporte Técnico TI
                  </p>
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {equipoCreado.marca} {equipoCreado.modelo || ''}
                  </p>
                  <p className="text-xs font-mono font-black text-red-700">
                    S/N: {equipoCreado.serial}
                  </p>
                  {equipoCreado.codigo_bien_nacional && (
                    <p className="text-[11px] font-mono font-bold text-slate-700">
                      CBN: {equipoCreado.codigo_bien_nacional}
                    </p>
                  )}
                  <span className="inline-block text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                    {equipoCreado.tipo} • DISPONIBLE
                  </span>
                </div>
              </div>
            </div>

            {/* Botones de Acción Posterior */}
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleImprimirEtiqueta}
                className="flex-1 py-2.5 px-3 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold shadow-md shadow-red-700/20 flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Etiqueta</span>
              </button>

              <button
                type="button"
                onClick={handleReiniciarParaOtro}
                className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Registrar Otro Activo</span>
              </button>

              <button
                type="button"
                onClick={onCerrar}
                className="py-2.5 px-4 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-bold cursor-pointer"
              >
                Finalizar
              </button>
            </div>
          </div>
        ) : (
          /* =========================================================
              CASO B: FORMULARIO DE REGISTRO DE ACTIVO RETIRADO (RF01/RF02)
              ========================================================= */
          <>
            <div className="bg-red-600 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <PackagePlus className="w-5 h-5 text-red-200" />
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base leading-tight">
                    Registrar Activo Retirado
                  </h3>
                  <p className="text-[10px] text-red-100">
                    Almacén de Telemática → Taller de Soporte TI
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCerrar}
                className="text-red-100 hover:text-white p-1 rounded-lg hover:bg-red-700 transition-colors cursor-pointer"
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

              {/* Selector de Tipo de Equipo (RF01 vs RF02) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Tipo de Activo TI <span className="text-red-600">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTipo('ESCRITORIO')}
                    className={`p-3 rounded-xl border flex items-center space-x-2.5 cursor-pointer transition-all ${
                      tipo === 'ESCRITORIO'
                        ? 'border-red-600 bg-red-50/60 text-red-700 font-bold shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <Monitor className="w-5 h-5 text-red-600 shrink-0" />
                    <div className="text-left">
                      <p className="text-xs font-bold leading-tight">Escritorio (PC)</p>
                      <p className="text-[10px] text-slate-500 font-normal">Torre, Case, SFF, AIO</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTipo('PORTATIL')}
                    className={`p-3 rounded-xl border flex items-center space-x-2.5 cursor-pointer transition-all ${
                      tipo === 'PORTATIL'
                        ? 'border-red-600 bg-red-50/60 text-red-700 font-bold shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <Laptop className="w-5 h-5 text-red-600 shrink-0" />
                    <div className="text-left">
                      <p className="text-xs font-bold leading-tight">Portátil (Laptop)</p>
                      <p className="text-[10px] text-slate-500 font-normal">Computadora móvil</p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Serial de Fábrica (RF01 / RF02) con Validación de Duplicidad */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Serial de Fábrica <span className="text-red-600">*</span>
                  </label>
                  {verificandoSerial && (
                    <span className="text-[10px] text-slate-400 font-mono">Verificando en BD...</span>
                  )}
                  {serial && !verificandoSerial && !serialDuplicado && (
                    <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 font-mono">
                      ✓ Serial disponible
                    </span>
                  )}
                  {serialDuplicado && (
                    <span className="text-[10px] text-red-600 font-bold flex items-center gap-1 font-mono">
                      ⚠ Ya existe en BD
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Shield className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={serial}
                    onChange={(e) => setSerial(e.target.value.toUpperCase())}
                    placeholder="Ej. MXL241908K"
                    className={`w-full pl-9 pr-3 py-2 bg-slate-50 border rounded-lg text-xs sm:text-sm font-mono uppercase focus:bg-white focus:outline-none focus:ring-2 ${
                      serialDuplicado
                        ? 'border-red-400 ring-2 ring-red-400/20 text-red-700'
                        : 'border-slate-200 focus:ring-red-500/20 focus:border-red-600'
                    }`}
                  />
                </div>
                {serialDuplicado && (
                  <p className="text-[11px] text-red-600 mt-1 font-medium">
                    Este serial ya fue ingresado con anterioridad en el parque tecnológico.
                  </p>
                )}
              </div>

              {/* Código de Bien Nacional (FMO) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Código de Bien Nacional (Opcional / Si Aplica)
                  </label>
                  {cbnDuplicado && (
                    <span className="text-[10px] text-red-600 font-bold font-mono">
                      ⚠ Código FMO ya asignado
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Hash className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={codigoBienNacional}
                    onChange={(e) => setCodigoBienNacional(e.target.value.toUpperCase())}
                    placeholder="Ej. FMO-BN-84910"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-mono uppercase focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                  />
                </div>
              </div>

              {/* Fila: Marca y Modelo/Case */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Marca <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 font-medium"
                  >
                    <option value="HP">HP</option>
                    <option value="Lenovo">Lenovo</option>
                    <option value="Dell">Dell</option>
                    <option value="Siragon">Siragon</option>
                    <option value="Asus">Asus</option>
                    <option value="Acer">Acer</option>
                    <option value="Otra">Otra</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {tipo === 'ESCRITORIO' ? 'Tipo de Case' : 'Modelo'}
                  </label>
                  <input
                    type="text"
                    value={modelo}
                    onChange={(e) => setModelo(e.target.value)}
                    placeholder={tipo === 'ESCRITORIO' ? 'Ej. SFF / Torre / All-in-One' : 'Ej. ThinkPad L14 Gen 2'}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                  />
                </div>
              </div>

              {/* Origen / Lote de Retiro */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Procedencia / Convenio de Retiro
                </label>
                <div className="relative">
                  <Layers className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={origenLote}
                    onChange={(e) => setOrigenLote(e.target.value)}
                    placeholder="Ej. Almacén de Telemática - Convenio Visco"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                  />
                </div>
              </div>

              {/* Estado Operativo Inicial (RF01 / RF02) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Estado Operativo Inicial
                </label>
                <select
                  value={estadoInicial}
                  onChange={(e) => setEstadoInicial(e.target.value as EstadoOperativo)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 font-medium"
                >
                  <option value="DISPONIBLE_TALLER">Disponible en Taller (Listo para configuración y entrega)</option>
                  <option value="EN_MANTENIMIENTO">En Mantenimiento (Requiere revisión de taller)</option>
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Técnico registrador: <strong>{tecnicoNombre || 'Analista de Soporte'}</strong>
                </p>
              </div>

              {/* Botones del Formulario */}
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
                  disabled={guardando || serialDuplicado || cbnDuplicado || !serial.trim()}
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold shadow-md shadow-red-700/20 flex items-center space-x-1.5 transition-colors cursor-pointer"
                >
                  {guardando ? (
                    <span>Guardando en BD...</span>
                  ) : (
                    <>
                      <span>Registrar y Generar QR</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}

      </div>
    </div>
  )
}

export { ModalRegistrarActivo as RegisterAssetModal }

