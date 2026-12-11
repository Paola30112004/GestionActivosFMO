import { useState, useEffect } from 'react'
import {
  ArrowLeft,
  Monitor,
  Laptop,
  QrCode,
  Download,
  FileText,
  User,
  Building,
  Hash,
  Calendar,
  AlertTriangle,
  Wrench,
  CheckCircle2,
  Package,
  ArrowLeftRight,
  Printer,
  ExternalLink,
  Loader2,
  Shield,
  Keyboard,
  Mouse,
  Gauge,
  Briefcase,
  Wifi,
  Clock
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import type { EquipoTI } from '../../types/database'
import {
  obtenerExpedienteActivo,
  obtenerUrlActa,
  type ExpedienteActivo,
  type EventoTimeline
} from '../../services/assetsService'
import { ModalReportarFalla } from './ModalReportarFalla'
import { ModalRetornoActivo } from './ModalRetornoActivo'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'

export interface DetalleActivoProps {
  equipoId: string
  onVolver: () => void
  tecnicoNombre?: string
  tecnicoId?: string
}

export type AssetDetailProps = DetalleActivoProps

export function DetalleActivo({ equipoId, onVolver, tecnicoNombre, tecnicoId }: DetalleActivoProps) {
  const [expediente, setExpediente] = useState<ExpedienteActivo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mostrarQR, setMostrarQR] = useState(false)
  const [mostrarModalFalla, setMostrarModalFalla] = useState(false)
  const [mostrarModalRetorno, setMostrarModalRetorno] = useState(false)
  const [descargandoActa, setDescargandoActa] = useState<string | null>(null)

  const cargarExpediente = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await obtenerExpedienteActivo(equipoId)
      setExpediente(data)
    } catch (err: any) {
      setError(obtenerMensajeErrorSeguro(err, 'Error al cargar el expediente del activo.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargarExpediente()
  }, [equipoId])

  const handleDescargarActa = async (storagePath: string, nombreArchivo: string) => {
    setDescargandoActa(storagePath)
    try {
      const url = await obtenerUrlActa(storagePath)
      const a = document.createElement('a')
      a.href = url
      a.download = nombreArchivo
      a.target = '_blank'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch {
      alert('No se pudo descargar el acta. Verifique que el archivo exista en el almacenamiento.')
    } finally {
      setDescargandoActa(null)
    }
  }

  /* ====================== MAPAS DE ESTADO ====================== */
  const estadoConfig: Record<string, { label: string; bg: string; text: string; border: string; dot: string }> = {
    DISPONIBLE_TALLER: {
      label: 'Disponible en Taller',
      bg: 'bg-emerald-50', text: 'text-emerald-800',
      border: 'border-emerald-200', dot: 'bg-emerald-500'
    },
    ASIGNADO_USUARIO: {
      label: 'Asignado a Usuario',
      bg: 'bg-blue-50', text: 'text-blue-800',
      border: 'border-blue-200', dot: 'bg-blue-500'
    },
    EN_MANTENIMIENTO: {
      label: 'En Mantenimiento',
      bg: 'bg-amber-50', text: 'text-amber-800',
      border: 'border-amber-200', dot: 'bg-amber-500'
    },
    PROPUESTO_DESINCORPORACION: {
      label: 'Propuesto Desincorporación',
      bg: 'bg-red-50', text: 'text-red-800',
      border: 'border-red-200', dot: 'bg-red-500'
    }
  }

  const getEstado = (estado: string) => estadoConfig[estado] || estadoConfig.DISPONIBLE_TALLER

  /* ====================== LOADING / ERROR ====================== */
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-4">
        <Loader2 className="w-8 h-8 text-red-600 animate-spin" />
        <p className="text-sm text-slate-500 font-medium">Cargando expediente del activo...</p>
      </div>
    )
  }

  if (error || !expediente) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-4">
        <AlertTriangle className="w-10 h-10 text-red-400" />
        <p className="text-sm text-red-600 font-semibold">{error || 'Equipo no encontrado'}</p>
        <button onClick={onVolver} className="text-xs text-red-600 hover:underline font-semibold cursor-pointer">
          ← Volver al listado
        </button>
      </div>
    )
  }

  const { equipo, custodioActual, actaActual, lineaTiempo } = expediente
  const est = getEstado(equipo.estado_actual)
  const esAsignado = equipo.estado_actual === 'ASIGNADO_USUARIO'
  const esMantenimiento = equipo.estado_actual === 'EN_MANTENIMIENTO'
  const esDesincorporacion = equipo.estado_actual === 'PROPUESTO_DESINCORPORACION'

  // Última falla activa (si está en mantenimiento o desincorporación)
  const fallaActiva = (esMantenimiento || esDesincorporacion)
    ? lineaTiempo.find(e => e.tipo === 'cambio_estado' && (e.metadata?.estadoNuevo === 'EN_MANTENIMIENTO' || e.metadata?.estadoNuevo === 'PROPUESTO_DESINCORPORACION'))
    : null

  return (
    <div className="space-y-5">

      {/* =========================================================
          CABECERA: VOLVER + BADGE DEL EQUIPO
          ========================================================= */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="flex items-center space-x-3">
          <button
            onClick={onVolver}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center space-x-2 mb-0.5">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border inline-flex items-center space-x-1 ${est.bg} ${est.text} ${est.border}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${est.dot}`} />
                <span>{est.label}</span>
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              {equipo.marca} {equipo.modelo || ''}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Serial: <span className="font-mono font-bold text-slate-800">{equipo.serial}</span>
              {equipo.codigo_bien_nacional && (
                <> • Código FMO: <span className="font-mono font-bold text-slate-800">{equipo.codigo_bien_nacional}</span></>
              )}
            </p>
          </div>
        </div>

        {/* Acciones */}
        <div className="flex items-center space-x-2">
          {esAsignado && (
            <button
              onClick={() => setMostrarModalRetorno(true)}
              className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>Retornar a Taller</span>
            </button>
          )}
          <button
            onClick={() => setMostrarQR(true)}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span className="hidden sm:inline">Ver QR</span>
          </button>
          <button
            onClick={() => setMostrarModalFalla(true)}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md transition-colors cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>{esMantenimiento || esDesincorporacion ? 'Resolver Falla' : 'Reportar Falla'}</span>
          </button>
        </div>
      </div>

      {/* =========================================================
          FICHA TÉCNICA DEL EQUIPO (CABECERA)
          ========================================================= */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <DatoFicha
            icono={equipo.tipo === 'PORTATIL' ? Laptop : Monitor}
            label="Tipo"
            valor={equipo.tipo === 'PORTATIL' ? 'Portátil' : 'Escritorio'}
          />
          <DatoFicha icono={Shield} label="Serial" valor={equipo.serial} mono />
          <DatoFicha icono={Hash} label="Código FMO" valor={equipo.codigo_bien_nacional || '—'} mono />
          <DatoFicha icono={Package} label="Marca / Modelo" valor={`${equipo.marca} ${equipo.modelo || ''}`} />
        </div>
      </div>

      {/* =========================================================
          ALERTA DE FALLA ACTIVA (SI APLICA)
          ========================================================= */}
      {fallaActiva && (
        <div className={`rounded-xl border-2 p-4 sm:p-5 ${esDesincorporacion ? 'border-red-300 bg-red-50' : 'border-amber-300 bg-amber-50'}`}>
          <div className="flex items-start space-x-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${esDesincorporacion ? 'bg-red-100' : 'bg-amber-100'}`}>
              <AlertTriangle className={`w-5 h-5 ${esDesincorporacion ? 'text-red-600' : 'text-amber-600'}`} />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className={`text-sm font-bold ${esDesincorporacion ? 'text-red-800' : 'text-amber-800'}`}>
                {esDesincorporacion ? '⚠ Propuesto para Desincorporación' : '🔧 Falla Activa — En Taller de Reparación'}
              </h4>
              <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                {fallaActiva.descripcion}
              </p>
              <div className="flex items-center space-x-3 mt-2 text-[11px] text-slate-500">
                <span className="flex items-center space-x-1">
                  <Calendar className="w-3 h-3" />
                  <span>{formatearFecha(fallaActiva.fecha)}</span>
                </span>
                {fallaActiva.metadata?.cambiadoPor && (
                  <span className="flex items-center space-x-1">
                    <User className="w-3 h-3" />
                    <span>{fallaActiva.metadata.cambiadoPor}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          TARJETA DE CUSTODIO ACTUAL (SI ESTÁ ASIGNADO)
          ========================================================= */}
      {esAsignado && custodioActual && (
        <div className="bg-white rounded-xl border border-blue-200 shadow-sm overflow-hidden">
          <div className="bg-blue-50 px-4 py-2.5 border-b border-blue-100 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <User className="w-4 h-4 text-blue-600" />
              <span className="text-xs font-bold text-blue-800 uppercase tracking-wider">Custodio Actual</span>
            </div>
            <span className="text-[10px] font-bold text-blue-600 bg-blue-100 border border-blue-200 px-2 py-0.5 rounded tracking-wider">
              CUSTODIA VIGENTE
            </span>
          </div>
          <div className="p-4 sm:p-5">
            <div className="flex items-start justify-between flex-wrap gap-3">
              <div className="space-y-2.5">
                <div>
                  <p className="text-base font-bold text-slate-900">{custodioActual.custodio?.nombre_completo || '—'}</p>
                  <div className="flex items-center space-x-3 mt-1 text-xs text-slate-600">
                    <span className="flex items-center space-x-1">
                      <Hash className="w-3 h-3 text-slate-400" />
                      <span className="font-mono font-bold">{custodioActual.custodio?.ficha || '—'}</span>
                    </span>
                    <span className="flex items-center space-x-1">
                      <Building className="w-3 h-3 text-slate-400" />
                      <span>{custodioActual.custodio?.gerencia || '—'}</span>
                    </span>
                  </div>
                </div>

                {/* Datos de asignación */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center space-x-1 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded font-mono">
                    <FileText className="w-3 h-3 text-slate-400" />
                    <span>Solicitud: <strong>{custodioActual.numero_solicitud || '—'}</strong></span>
                  </span>
                  <span className="inline-flex items-center space-x-1 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    <span>Entrega: <strong>{formatearFecha(custodioActual.fecha_entrega)}</strong></span>
                  </span>
                </div>

                {/* Accesorios */}
                <div className="flex flex-wrap gap-1.5">
                  {custodioActual.inc_monitor && <AccesorioBadge icono={Monitor} label="Monitor" />}
                  {custodioActual.inc_teclado && <AccesorioBadge icono={Keyboard} label="Teclado" />}
                  {custodioActual.inc_mouse && <AccesorioBadge icono={Mouse} label="Mouse" />}
                  {custodioActual.inc_regulador && <AccesorioBadge icono={Gauge} label="Regulador" />}
                  {custodioActual.inc_bolso && <AccesorioBadge icono={Briefcase} label="Bolso" />}
                  {custodioActual.inc_disp_red && <AccesorioBadge icono={Wifi} label="Disp. Red" />}
                </div>
              </div>

              {/* Botón de Acta PDF */}
              {actaActual && (
                <button
                  onClick={() => handleDescargarActa(actaActual.storage_path, actaActual.nombre_archivo)}
                  disabled={descargandoActa === actaActual.storage_path}
                  className="flex items-center space-x-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-red-700 hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {descargandoActa === actaActual.storage_path ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Acta Firmada PDF</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          LÍNEA DE TIEMPO UNIFICADA (TRAZABILIDAD INMUTABLE)
          ========================================================= */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Clock className="w-4 h-4 text-red-600" />
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Línea de Tiempo — Trazabilidad Completa
            </h3>
          </div>
          <span className="text-[10px] font-bold text-slate-500 font-mono">
            {lineaTiempo.length} evento{lineaTiempo.length !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="p-4 sm:p-5">
          {lineaTiempo.length === 0 ? (
            <div className="text-center py-8">
              <ArrowLeftRight className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs text-slate-400 font-medium">Sin eventos registrados para este activo</p>
            </div>
          ) : (
            <div className="relative">
              {/* Línea vertical */}
              <div className="absolute left-4 top-0 bottom-0 w-px bg-slate-200" />

              <div className="space-y-0">
                {lineaTiempo.map((evento, idx) => (
                  <TimelineItem
                    key={evento.id}
                    evento={evento}
                    esUltimo={idx === lineaTiempo.length - 1}
                    esPrimero={idx === 0}
                    onDescargarActa={handleDescargarActa}
                    descargandoActa={descargandoActa}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =========================================================
          MODAL QR
          ========================================================= */}
      {mostrarQR && (
        <ModalQR equipo={equipo} onClose={() => setMostrarQR(false)} />
      )}

      {/* =========================================================
          MODAL REPORTE DE FALLA
          ========================================================= */}
      {mostrarModalFalla && (
        <ModalReportarFalla
          equipo={equipo}
          onClose={() => setMostrarModalFalla(false)}
          onFallaRegistrada={cargarExpediente}
          tecnicoNombre={tecnicoNombre}
          tecnicoId={tecnicoId}
        />
      )}

      {/* =========================================================
          MODAL RETORNO A TALLER (RF07)
          ========================================================= */}
      {mostrarModalRetorno && (
        <ModalRetornoActivo
          abierto={mostrarModalRetorno}
          onCerrar={() => setMostrarModalRetorno(false)}
          onRetornoExitoso={cargarExpediente}
          equipo={equipo}
          custodio={custodioActual?.custodio || null}
          asignacion={custodioActual || null}
          tecnicoId={tecnicoId}
          tecnicoNombre={tecnicoNombre}
        />
      )}
    </div>
  )
}

/* =========================================================
   SUB-COMPONENTES
   ========================================================= */

function DatoFicha({ icono: Icon, label, valor, mono }: {
  icono: typeof Monitor
  label: string
  valor: string
  mono?: boolean
}) {
  return (
    <div className="flex items-start space-x-2.5">
      <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4 text-slate-500" />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{label}</p>
        <p className={`text-xs font-bold text-slate-900 truncate ${mono ? 'font-mono' : ''}`}>{valor}</p>
      </div>
    </div>
  )
}

function AccesorioBadge({ icono: Icon, label }: { icono: typeof Monitor; label: string }) {
  return (
    <span className="inline-flex items-center space-x-1 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded">
      <Icon className="w-3 h-3" />
      <span>{label}</span>
    </span>
  )
}

function TimelineItem({ evento, esPrimero, esUltimo }: {
  evento: EventoTimeline
  esPrimero: boolean
  esUltimo: boolean
  onDescargarActa?: (path: string, name: string) => void
  descargandoActa?: string | null
}) {
  const colorMap: Record<string, { dot: string; bg: string; text: string; border: string }> = {
    blue: { dot: 'bg-blue-500 border-blue-300', bg: 'bg-blue-50', text: 'text-blue-800', border: 'border-blue-200' },
    green: { dot: 'bg-emerald-500 border-emerald-300', bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200' },
    amber: { dot: 'bg-amber-500 border-amber-300', bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200' },
    red: { dot: 'bg-red-500 border-red-300', bg: 'bg-red-50', text: 'text-red-800', border: 'border-red-200' },
    slate: { dot: 'bg-slate-400 border-slate-300', bg: 'bg-slate-50', text: 'text-slate-700', border: 'border-slate-200' }
  }

  const iconMap: Record<string, typeof User> = {
    user: User,
    return: ArrowLeftRight,
    wrench: Wrench,
    alert: AlertTriangle,
    check: CheckCircle2
  }

  const colors = colorMap[evento.color] || colorMap.slate
  const Icon = iconMap[evento.icono] || ArrowLeftRight

  return (
    <div className={`relative pl-10 ${esUltimo ? 'pb-0' : 'pb-6'}`}>
      {/* Dot del timeline */}
      <div className={`absolute left-2 top-1 w-5 h-5 rounded-full border-2 flex items-center justify-center ${colors.dot} ${esPrimero ? 'ring-4 ring-offset-1 ring-red-100' : ''}`}>
        <Icon className="w-2.5 h-2.5 text-white" />
      </div>

      {/* Contenido */}
      <div className={`rounded-lg border p-3 ${colors.bg} ${colors.border}`}>
        {/* Fecha */}
        <div className="flex items-center justify-between mb-1.5">
          <span className={`text-[10px] font-bold uppercase tracking-wider ${colors.text}`}>
            {evento.tipo === 'asignacion' ? '📋 Asignación' :
             evento.tipo === 'devolucion' ? '↩ Devolución' :
             '🔄 Cambio de Estado'}
          </span>
          <span className="text-[10px] font-mono text-slate-500 font-semibold">
            {formatearFecha(evento.fecha)}
          </span>
        </div>

        <p className="text-xs font-bold text-slate-900">{evento.titulo}</p>
        <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">{evento.descripcion}</p>

        {/* Metadata extra para asignaciones */}
        {evento.tipo === 'asignacion' && evento.metadata && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {evento.metadata.monitor === true && <AccesorioBadge icono={Monitor} label="Monitor" />}
            {evento.metadata.teclado === true && <AccesorioBadge icono={Keyboard} label="Teclado" />}
            {evento.metadata.mouse === true && <AccesorioBadge icono={Mouse} label="Mouse" />}
            {evento.metadata.regulador === true && <AccesorioBadge icono={Gauge} label="Regulador" />}
            {evento.metadata.bolso === true && <AccesorioBadge icono={Briefcase} label="Bolso" />}
            {evento.metadata.dispRed === true && <AccesorioBadge icono={Wifi} label="Disp. Red" />}
          </div>
        )}

        {/* Técnico responsable */}
        {evento.metadata?.cambiadoPor && (
          <div className="mt-2 flex items-center space-x-1 text-[10px] text-slate-500">
            <User className="w-3 h-3" />
            <span>Registrado por: <strong className="text-slate-700">{evento.metadata.cambiadoPor as string}</strong></span>
          </div>
        )}
      </div>
    </div>
  )
}

function ModalQR({ equipo, onClose }: { equipo: EquipoTI; onClose: () => void }) {
  const qrValue = equipo.qr_identificador || equipo.serial

  const handleImprimir = () => {
    const printWindow = window.open('', '_blank')
    if (!printWindow) return

    const svgEl = document.getElementById('qr-print-target')
    if (!svgEl) return

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Etiqueta QR - ${equipo.serial}</title>
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 20px; }
            .label { border: 2px solid #000; padding: 15px; display: inline-block; }
            .serial { font-family: monospace; font-size: 14px; font-weight: bold; margin-top: 8px; }
            .org { font-size: 10px; color: #666; margin-top: 4px; }
          </style>
        </head>
        <body>
          <div class="label">
            ${svgEl.outerHTML}
            <div class="serial">${equipo.serial}</div>
            ${equipo.codigo_bien_nacional ? `<div class="serial">FMO: ${equipo.codigo_bien_nacional}</div>` : ''}
            <div class="org">CVG Ferrominera Orinoco — Soporte TI</div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-2xl p-6 max-w-xs w-full text-center border border-slate-200">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          <ExternalLink className="w-4 h-4" />
        </button>

        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4">Etiqueta QR del Activo</h3>

        <div className="bg-white p-4 rounded-lg border border-slate-200 inline-block">
          <QRCodeSVG
            id="qr-print-target"
            value={qrValue}
            size={180}
            level="H"
            includeMargin
          />
        </div>

        <p className="text-xs font-mono font-bold text-slate-800 mt-3">{equipo.serial}</p>
        {equipo.codigo_bien_nacional && (
          <p className="text-[11px] font-mono text-slate-500 mt-0.5">FMO: {equipo.codigo_bien_nacional}</p>
        )}
        <p className="text-[10px] text-slate-400 mt-1">CVG Ferrominera Orinoco • Soporte Técnico TI</p>

        <button
          onClick={handleImprimir}
          className="mt-4 w-full flex items-center justify-center space-x-2 py-2.5 rounded-lg bg-[#3E0000] hover:bg-[#550000] text-white text-xs font-bold cursor-pointer transition-colors"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir Etiqueta QR</span>
        </button>
      </div>
    </div>
  )
}

/* ====================== UTILIDADES ====================== */

function formatearFecha(fecha: string): string {
  if (!fecha) return '—'
  try {
    // Evitar desfase de -1 día en zona horaria UTC-4 cuando llega solo YYYY-MM-DD
    const d = /^\d{4}-\d{2}-\d{2}$/.test(fecha)
      ? new Date(`${fecha}T12:00:00`)
      : new Date(fecha)
    return d.toLocaleDateString('es-VE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  } catch {
    return fecha
  }
}

export { DetalleActivo as AssetDetail }


