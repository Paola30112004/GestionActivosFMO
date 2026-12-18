import { useState, useEffect, useRef, useMemo } from 'react'
import {
  User,
  Monitor,
  Laptop,
  CheckCircle2,
  AlertCircle,
  Camera,
  Search,
  ArrowRight,
  Loader2,
  SlidersHorizontal,
  FileCheck,
  X
} from 'lucide-react'
import { jsPDF } from 'jspdf'
import { supabase } from '../../lib/supabase'
import type { EquipoTI, TrabajadorCustodio } from '../../types/database'
import { buscarCustodioPorFicha, resolverTecnicoUUID } from '../../services/assetsService'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'
import { GRUPOS_GERENCIAS_FMO, LISTA_GERENCIAS_FMO } from '../../constants/gerenciasFMO'

export interface FlujoAsignacionProps {
  equipoPreseleccionado?: EquipoTI
  tecnicoId?: string
  tecnicoNombre?: string
  onAsignacionExitosa?: (asignacionId: string) => void
  onCancelar?: () => void
}

export type AssignmentFlowProps = FlujoAsignacionProps

export function FlujoAsignacion({
  equipoPreseleccionado,
  tecnicoId,
  tecnicoNombre: _tecnicoNombre,
  onAsignacionExitosa,
  onCancelar
}: FlujoAsignacionProps) {
  // Paso del flujo
  const [paso, setPaso] = useState<1 | 2 | 3>(equipoPreseleccionado ? 2 : 1)

  // Equipo
  const [equipo, setEquipo] = useState<EquipoTI | null>(equipoPreseleccionado || null)
  const [queryEquipo, setQueryEquipo] = useState('')
  const [todosLosEquipos, setTodosLosEquipos] = useState<EquipoTI[]>([])
  const [buscandoEquipo, setBuscandoEquipo] = useState(false)

  // Trabajador custodio
  const [fichaTrabajador, setFichaTrabajador] = useState('')
  const [nombreTrabajador, setNombreTrabajador] = useState('')
  const [gerenciaTrabajador, setGerenciaTrabajador] = useState('')
  const [buscandoCustodio, setBuscandoCustodio] = useState(false)
  const [custodioExistente, setCustodioExistente] = useState<TrabajadorCustodio | null>(null)

  // Solicitud y periféricos
  const [numeroSolicitud, setNumeroSolicitud] = useState(`SOL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`)
  const [observaciones, setObservaciones] = useState('')
  const [perifericos, setPerifericos] = useState({
    monitor: false,
    teclado: false,
    mouse: false,
    regulador: false,
    bolso: false,
    disp_red: false
  })

  // CamScanner Web
  const [camaraActiva, setCamaraActiva] = useState(false)
  const [fotoCapturada, setFotoCapturada] = useState<string | null>(null)
  const [fotoProcesada, setFotoProcesada] = useState<string | null>(null)
  const [umbralContraste, setUmbralContraste] = useState(140)
  const [pdfGenerado, setPdfGenerado] = useState<Blob | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [exitoMsg, setExitoMsg] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  // Inicializar periféricos según tipo de equipo
  useEffect(() => {
    if (equipo) {
      if (equipo.tipo === 'ESCRITORIO') {
        setPerifericos({
          monitor: true,
          teclado: true,
          mouse: true,
          regulador: true,
          bolso: false,
          disp_red: false
        })
      } else {
        setPerifericos({
          monitor: false,
          teclado: false,
          mouse: true,
          regulador: false,
          bolso: true,
          disp_red: true
        })
      }
    }
  }, [equipo])

  // Cargar todos los equipos automáticamente al entrar al paso 1
  useEffect(() => {
    if (paso !== 1) return

    let activo = true
    const cargarEquipos = async () => {
      setBuscandoEquipo(true)
      try {
        const { data, error } = await supabase
          .from('equipos_ti')
          .select('*')
          .order('created_at', { ascending: false })

        if (error) throw error
        if (!activo) return

        // Priorizar equipos DISPONIBLE_TALLER al principio del listado
        const ordenEstado: Record<string, number> = {
          DISPONIBLE_TALLER: 0,
          EN_MANTENIMIENTO: 1,
          ASIGNADO_USUARIO: 2,
          PROPUESTO_DESINCORPORACION: 3
        }
        const ordenados = [...(data || [])].sort(
          (a, b) => (ordenEstado[a.estado_actual] ?? 9) - (ordenEstado[b.estado_actual] ?? 9)
        )
        setTodosLosEquipos(ordenados)
      } catch (err) {
        console.warn('Error cargando equipos:', err)
      } finally {
        if (activo) setBuscandoEquipo(false)
      }
    }

    cargarEquipos()
    return () => { activo = false }
  }, [paso])

  // Filtrar equipos en tiempo real según el texto ingresado
  const equiposResultados = useMemo(() => {
    const q = queryEquipo
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')

    if (!q) return todosLosEquipos

    return todosLosEquipos.filter(eq => {
      const texto = `${eq.serial} ${eq.codigo_bien_nacional || ''} ${eq.qr_identificador || ''} ${eq.marca} ${eq.modelo || ''} ${eq.estado_actual}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
      return texto.includes(q)
    })
  }, [todosLosEquipos, queryEquipo])

  // Autocompletar custodio por ficha
  useEffect(() => {
    const f = fichaTrabajador.trim()
    if (f.length < 3) {
      setCustodioExistente(null)
      return
    }

    const timer = setTimeout(async () => {
      setBuscandoCustodio(true)
      try {
        const custodio = await buscarCustodioPorFicha(f)
        if (custodio) {
          setCustodioExistente(custodio)
          setNombreTrabajador(custodio.nombre_completo)
          setGerenciaTrabajador(custodio.gerencia)
        } else {
          setCustodioExistente(null)
        }
      } catch (err) {
        console.warn('Error buscando custodio:', err)
      } finally {
        setBuscandoCustodio(false)
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [fichaTrabajador])

  // Iniciar cámara web para digitalizar acta
  const iniciarCamara = async () => {
    setErrorMsg(null)
    setCamaraActiva(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play()
      }
    } catch (err: any) {
      console.error('Error al acceder a la cámara:', err)
      setErrorMsg('No se pudo acceder a la cámara para digitalizar. Verifique los permisos del navegador.')
      setCamaraActiva(false)
    }
  }

  const detenerCamara = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
    setCamaraActiva(false)
  }

  // Capturar foto del acta física
  const capturarFoto = () => {
    if (!videoRef.current) return
    const video = videoRef.current
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 720
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.92)
    setFotoCapturada(rawDataUrl)
    detenerCamara()

    // Procesar con filtro CamScanner
    aplicarFiltroDocumento(rawDataUrl, umbralContraste)
  }

  // Filtro CamScanner: Escala de grises + Alto contraste adaptativo para firmas y sellos
  const aplicarFiltroDocumento = (dataUrl: string, threshold: number) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.drawImage(img, 0, 0)
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const data = imgData.data

      for (let i = 0; i < data.length; i += 4) {
        // Luminancia estándar NTSC
        const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
        // Alto contraste con umbral para resaltar firmas y sellos
        const val = gray > threshold ? 255 : Math.max(0, gray * 0.7)
        data[i] = val
        data[i + 1] = val
        data[i + 2] = val
      }

      ctx.putImageData(imgData, 0, 0)
      const processedUrl = canvas.toDataURL('image/jpeg', 0.85)
      setFotoProcesada(processedUrl)

      // Empaquetar automáticamente en PDF liviano (<1MB)
      generarPdfActa(processedUrl)
    }
    img.src = dataUrl
  }

  // Generar PDF con jsPDF
  const generarPdfActa = (imgDataUrl: string) => {
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' })
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()

      // Membrete en el PDF
      pdf.setFontSize(8)
      pdf.setTextColor(100)
      pdf.text('CVG FERROMINERA ORINOCO — ACTA DE CUSTODIA TI DIGITALIZADA', 14, 10)
      pdf.text(`SOLICITUD: ${numeroSolicitud} • FECHA: ${new Date().toLocaleDateString('es-VE')}`, 14, 14)

      // Insertar imagen digitalizada
      pdf.addImage(imgDataUrl, 'JPEG', 14, 18, pageWidth - 28, pageHeight - 32)

      const blob = pdf.output('blob')
      setPdfGenerado(blob)
    } catch (err) {
      console.warn('Error empaquetando PDF:', err)
    }
  }

  // Subir acta PDF a Supabase Storage
  const subirActaPDF = async (asignacionId: string, equipoId: string): Promise<string | null> => {
    if (!pdfGenerado) return null

    const fileName = `acta_${equipo?.serial || 'fmo'}_${Date.now()}.pdf`
    const storagePath = `actas/${fileName}`

    try {
      const { error: uploadError } = await supabase.storage
        .from('actas-pdf')
        .upload(storagePath, pdfGenerado, {
          contentType: 'application/pdf',
          upsert: true
        })

      if (uploadError) {
        console.warn('Storage upload warning:', uploadError.message)
      }

      // Registrar en documentos_actas
      const subidoPorUUID = await resolverTecnicoUUID(tecnicoId || _tecnicoNombre)
      await supabase.from('documentos_actas').insert({
        asignacion_id: asignacionId,
        equipo_id: equipoId,
        storage_path: storagePath,
        nombre_archivo: fileName,
        tamano_bytes: pdfGenerado.size,
        subido_por: subidoPorUUID
      })

      return storagePath
    } catch (err) {
      console.warn('Error registrando acta en BD:', err)
      return null
    }
  }

  // Ejecutar asignación completa
  const handleFinalizarAsignacion = async () => {
    setErrorMsg(null)
    setExitoMsg(null)

    if (!equipo) {
      setErrorMsg('Debe seleccionar un equipo para asignar.')
      return
    }
    if (!fichaTrabajador.trim() || !nombreTrabajador.trim() || !gerenciaTrabajador.trim()) {
      setErrorMsg('Todos los datos del custodio (Ficha, Nombre y Gerencia) son obligatorios.')
      return
    }

    setGuardando(true)

    try {
      // 0. Resolver UUID real existente en perfiles_usuarios
      const tecnicoUuidValido = await resolverTecnicoUUID(tecnicoId || _tecnicoNombre)

      // 1. Upsert del trabajador custodio
      let custodioId = custodioExistente?.id
      if (!custodioId) {
        const { data: nuevoCustodio, error: errCustodio } = await supabase
          .from('trabajadores_custodios')
          .upsert({
            ficha: fichaTrabajador.trim().toUpperCase(),
            nombre_completo: nombreTrabajador.trim(),
            gerencia: gerenciaTrabajador.trim()
          }, { onConflict: 'ficha' })
          .select()
          .single()

        if (errCustodio || !nuevoCustodio) {
          throw new Error(errCustodio?.message || 'No se pudo registrar al trabajador custodio en Supabase.')
        }
        custodioId = nuevoCustodio.id
      }

      // 2. Cerrar asignación previa si el equipo estaba asignado
      await supabase
        .from('asignaciones')
        .update({
          es_vigente: false,
          fecha_devolucion: new Date().toISOString()
        })
        .eq('equipo_id', equipo.id)
        .eq('es_vigente', true)

      // 3. Crear nueva asignación vigente (usando fecha local YYYY-MM-DD para evitar desfase UTC-4)
      const ahoraLocal = new Date()
      const fechaLocalHoy = `${ahoraLocal.getFullYear()}-${String(ahoraLocal.getMonth() + 1).padStart(2, '0')}-${String(ahoraLocal.getDate()).padStart(2, '0')}`
      const nuevaAsignacionId = crypto.randomUUID()
      const { error: errAsignacion } = await supabase
        .from('asignaciones')
        .insert({
          id: nuevaAsignacionId,
          equipo_id: equipo.id,
          custodio_id: custodioId,
          tecnico_id: tecnicoUuidValido,
          numero_solicitud: numeroSolicitud.trim(),
          fecha_entrega: fechaLocalHoy,
          es_vigente: true,
          observaciones: observaciones.trim() || null,
          inc_monitor: perifericos.monitor,
          inc_teclado: perifericos.teclado,
          inc_mouse: perifericos.mouse,
          inc_regulador: perifericos.regulador,
          inc_bolso: perifericos.bolso,
          inc_disp_red: perifericos.disp_red
        })

      if (errAsignacion) {
        throw new Error(`No se pudo registrar la asignación: ${errAsignacion.message}`)
      }

      // 4. Actualizar estado del equipo a ASIGNADO_USUARIO
      const { error: errEquipo } = await supabase
        .from('equipos_ti')
        .update({
          estado_actual: 'ASIGNADO_USUARIO',
          updated_at: new Date().toISOString()
        })
        .eq('id', equipo.id)

      if (errEquipo) {
        throw new Error(`Error actualizando estado del equipo: ${errEquipo.message}`)
      }

      // 5. Registrar en historial de estados
      const { error: errHistorial } = await supabase
        .from('historial_estados_equipo')
        .insert({
          equipo_id: equipo.id,
          estado_anterior: equipo.estado_actual,
          estado_nuevo: 'ASIGNADO_USUARIO',
          motivo: `Asignación formal a ${nombreTrabajador.trim()} (Ficha: ${fichaTrabajador.trim().toUpperCase()}) bajo solicitud ${numeroSolicitud.trim()}`,
          cambiado_por: tecnicoUuidValido
        })

      if (errHistorial) {
        console.warn('Aviso registrando historial de asignación:', errHistorial.message)
      }

      // 6. Subir acta PDF si fue digitalizada
      if (pdfGenerado) {
        await subirActaPDF(nuevaAsignacionId, equipo.id)
      }

      setExitoMsg(`¡Activo ${equipo.serial} asignado con éxito a ${nombreTrabajador}!`)
      setTimeout(() => {
        if (onAsignacionExitosa) onAsignacionExitosa(nuevaAsignacionId)
      }, 1800)
    } catch (err: unknown) {
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo procesar la asignación del activo.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">

      {/* =========================================================
          ENCABEZADO DEL FLUJO
          ========================================================= */}
      <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center space-x-2 mb-1">
            <span className="text-xs font-semibold text-slate-500">
              Paso {paso} de 3
            </span>
          </div>
          <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
            Asignación de Activo y Digitalización de Acta
          </h2>
        </div>

        {onCancelar && (
          <button
            onClick={onCancelar}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            Cancelar
          </button>
        )}
      </div>

      {/* Indicador de Pasos */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1, label: 'Seleccionar Activo' },
          { num: 2, label: 'Custodio y Periféricos' },
          { num: 3, label: 'Digitalizar Acta' }
        ].map(p => (
          <div
            key={p.num}
            className={`p-2.5 rounded-lg border text-xs font-bold transition-all text-center ${
              paso === p.num
                ? 'bg-red-600 text-white border-red-600 shadow-sm'
                : paso > p.num
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-white text-slate-400 border-slate-200'
            }`}
          >
            <span className="inline-block mr-1">{paso > p.num ? '✓' : p.num}.</span>
            <span>{p.label}</span>
          </div>
        ))}
      </div>

      {/* Alertas */}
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

      {/* =========================================================
          PASO 1: SELECCIONAR ACTIVO
          ========================================================= */}
      {paso === 1 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Seleccionar Activo para Entrega</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Busque o haga clic directamente sobre cualquier equipo del inventario.
              </p>
            </div>
            {!buscandoEquipo && (
              <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md shrink-0">
                {equiposResultados.length} {equiposResultados.length === 1 ? 'equipo' : 'equipos'}
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
            <input
              type="text"
              value={queryEquipo}
              onChange={e => setQueryEquipo(e.target.value)}
              placeholder="Filtrar por Serial, Código FMO, Marca, Modelo o QR..."
              className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
            />
            {queryEquipo && (
              <button
                type="button"
                onClick={() => setQueryEquipo('')}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {buscandoEquipo ? (
            <div className="flex items-center justify-center py-8 space-x-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin text-red-600" />
              <span>Cargando equipos registrados...</span>
            </div>
          ) : equiposResultados.length > 0 ? (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {equiposResultados.map(eq => {
                const Icon = eq.tipo === 'PORTATIL' ? Laptop : Monitor
                const badgeEstado: Record<string, { label: string; cls: string }> = {
                  DISPONIBLE_TALLER: { label: 'Disponible Taller', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
                  ASIGNADO_USUARIO: { label: 'Asignado', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
                  EN_MANTENIMIENTO: { label: 'En Mantenimiento', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
                  PROPUESTO_DESINCORPORACION: { label: 'Propuesto Baja', cls: 'bg-red-50 text-red-700 border-red-200' }
                }
                const est = badgeEstado[eq.estado_actual] || { label: eq.estado_actual, cls: 'bg-slate-100 text-slate-600 border-slate-200' }

                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => {
                      setEquipo(eq)
                      setPaso(2)
                    }}
                    className="w-full p-3 rounded-lg border border-slate-200 hover:border-red-400 hover:bg-red-50/30 flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-slate-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{eq.marca} {eq.modelo || ''}</p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">
                          {eq.serial} {eq.codigo_bien_nacional ? `• FMO: ${eq.codigo_bien_nacional}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${est.cls}`}>
                      {est.label}
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-xs text-slate-400">
              {queryEquipo.trim()
                ? `No se encontraron equipos que coincidan con "${queryEquipo}".`
                : 'No hay equipos registrados en la base de datos.'}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          PASO 2: FORMULARIO DE CUSTODIO Y PERIFÉRICOS
          ========================================================= */}
      {paso === 2 && equipo && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-5">
          {/* Resumen del equipo */}
          <div className="p-3 bg-red-50/50 rounded-lg border border-red-200 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-lg bg-white border border-red-200 flex items-center justify-center">
                {equipo.tipo === 'PORTATIL' ? <Laptop className="w-4 h-4 text-red-600" /> : <Monitor className="w-4 h-4 text-red-600" />}
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900">{equipo.marca} {equipo.modelo || ''}</p>
                <p className="text-[11px] font-mono text-slate-600">
                  Serial: <strong>{equipo.serial}</strong> {equipo.codigo_bien_nacional ? `• FMO: ${equipo.codigo_bien_nacional}` : ''}
                </p>
              </div>
            </div>
            {!equipoPreseleccionado && (
              <button onClick={() => setPaso(1)} className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer">
                Cambiar
              </button>
            )}
          </div>

          {/* Formulario Custodio */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
              <User className="w-3.5 h-3.5 text-red-600" />
              <span>Datos del Trabajador Custodio (Receptor)</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  N° Ficha *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={fichaTrabajador}
                    onChange={e => setFichaTrabajador(e.target.value)}
                    placeholder="Ingrese número de ficha"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 uppercase"
                  />
                  {buscandoCustodio && (
                    <Loader2 className="w-3.5 h-3.5 text-red-500 animate-spin absolute right-2.5 top-2.5" />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Nombre Completo *
                </label>
                <input
                  type="text"
                  value={nombreTrabajador}
                  onChange={e => setNombreTrabajador(e.target.value)}
                  placeholder="Nombres y Apellidos"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Gerencia / Departamento *
                </label>
                <select
                  value={gerenciaTrabajador}
                  onChange={e => setGerenciaTrabajador(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                >
                  <option value="">Seleccione una gerencia...</option>
                  {gerenciaTrabajador && !LISTA_GERENCIAS_FMO.includes(gerenciaTrabajador) && (
                    <option value={gerenciaTrabajador}>{gerenciaTrabajador}</option>
                  )}
                  {GRUPOS_GERENCIAS_FMO.map(grupo => (
                    <optgroup key={grupo.grupo} label={grupo.grupo}>
                      {grupo.gerencias.map(g => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>

            {custodioExistente && (
              <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 p-2 rounded flex items-center space-x-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Trabajador encontrado en base de datos. Datos cargados automáticamente.</span>
              </p>
            )}
          </div>

          {/* Periféricos dinámicos */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Kit de Periféricos Incluidos ({equipo.tipo === 'ESCRITORIO' ? 'Escritorio' : 'Portátil'})
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {equipo.tipo === 'ESCRITORIO' ? (
                <>
                  <CheckboxItem label="Monitor" checked={perifericos.monitor} onChange={v => setPerifericos(p => ({ ...p, monitor: v }))} />
                  <CheckboxItem label="Teclado" checked={perifericos.teclado} onChange={v => setPerifericos(p => ({ ...p, teclado: v }))} />
                  <CheckboxItem label="Mouse" checked={perifericos.mouse} onChange={v => setPerifericos(p => ({ ...p, mouse: v }))} />
                  <CheckboxItem label="Regulador / Regleta" checked={perifericos.regulador} onChange={v => setPerifericos(p => ({ ...p, regulador: v }))} />
                </>
              ) : (
                <>
                  <CheckboxItem label="Mouse Óptico" checked={perifericos.mouse} onChange={v => setPerifericos(p => ({ ...p, mouse: v }))} />
                  <CheckboxItem label="Bolso Transporte" checked={perifericos.bolso} onChange={v => setPerifericos(p => ({ ...p, bolso: v }))} />
                  <CheckboxItem label="Dispositivo de Red" checked={perifericos.disp_red} onChange={v => setPerifericos(p => ({ ...p, disp_red: v }))} />
                </>
              )}
            </div>
          </div>

          {/* Solicitud y Observaciones */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Número de Solicitud *
              </label>
              <input
                type="text"
                value={numeroSolicitud}
                onChange={e => setNumeroSolicitud(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Observaciones de Entrega
              </label>
              <input
                type="text"
                value={observaciones}
                onChange={e => setObservaciones(e.target.value)}
                placeholder="Ej: Equipo asignado para guardia técnica"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
              />
            </div>
          </div>

          {/* Botones de acción paso 2 */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              onClick={() => handleFinalizarAsignacion()}
              disabled={guardando}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Asignar sin Digitalizar Acta
            </button>

            <button
              onClick={() => {
                if (!fichaTrabajador || !nombreTrabajador || !gerenciaTrabajador) {
                  setErrorMsg('Complete los datos del trabajador antes de continuar.')
                  return
                }
                setErrorMsg(null)
                setPaso(3)
              }}
              className="flex items-center space-x-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg text-xs shadow-md transition-all cursor-pointer"
            >
              <span>Continuar a Digitalizar Acta</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =========================================================
          PASO 3: DIGITALIZACIÓN CAMSCANNER WEB
          ========================================================= */}
      {paso === 3 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">CamScanner Web — Digitalización de Acta Firmada</h3>
              <p className="text-xs text-slate-500">
                Fotografíe el acta firmada por el custodio. El sistema aplicará filtro de contraste para resaltar las firmas físicas y sellos.
              </p>
            </div>
            <button
              onClick={() => setPaso(2)}
              className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
            >
              ← Volver
            </button>
          </div>

          {/* Visor de Cámara / Foto */}
          {!fotoCapturada && (
            <div className="bg-slate-900 rounded-xl overflow-hidden relative aspect-video flex items-center justify-center">
              {camaraActiva ? (
                <>
                  <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
                  <div className="absolute bottom-4 left-0 right-0 flex justify-center space-x-3">
                    <button
                      onClick={capturarFoto}
                      className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-full shadow-lg flex items-center space-x-2 text-xs cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Capturar Documento</span>
                    </button>
                    <button
                      onClick={detenerCamara}
                      className="px-4 py-2.5 bg-black/60 text-white font-semibold rounded-full text-xs cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-center p-6 space-y-3">
                  <Camera className="w-12 h-12 text-slate-500 mx-auto" />
                  <p className="text-xs text-slate-300 font-medium">Cámara inactiva</p>
                  <button
                    onClick={iniciarCamara}
                    className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg text-xs shadow-md flex items-center justify-center space-x-2 mx-auto cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Iniciar Cámara Web / Móvil</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Vista previa y ajuste de contraste */}
          {fotoCapturada && fotoProcesada && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-lg overflow-hidden p-2 bg-slate-50">
                  <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Captura Original</p>
                  <img src={fotoCapturada} alt="Original" className="w-full h-48 object-contain rounded" />
                </div>
                <div className="border-2 border-emerald-500 rounded-lg overflow-hidden p-2 bg-slate-50">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase mb-1">Filtro Documento (Firmas Resaltadas)</p>
                  <img src={fotoProcesada} alt="Procesada" className="w-full h-48 object-contain rounded bg-white" />
                </div>
              </div>

              {/* Control de umbral */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center space-x-4">
                <SlidersHorizontal className="w-4 h-4 text-slate-600 shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span>Ajuste de Nitidez de Firmas</span>
                    <span className="font-mono">{umbralContraste}</span>
                  </div>
                  <input
                    type="range"
                    min="80"
                    max="200"
                    value={umbralContraste}
                    onChange={e => {
                      const v = Number(e.target.value)
                      setUmbralContraste(v)
                      if (fotoCapturada) aplicarFiltroDocumento(fotoCapturada, v)
                    }}
                    className="w-full accent-red-600 cursor-pointer"
                  />
                </div>
                <button
                  onClick={() => {
                    setFotoCapturada(null)
                    setFotoProcesada(null)
                    setPdfGenerado(null)
                    iniciarCamara()
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-red-600 border border-slate-200 rounded bg-white cursor-pointer"
                >
                  Repetir Foto
                </button>
              </div>

              {pdfGenerado && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-xs text-emerald-800">
                  <div className="flex items-center space-x-2">
                    <FileCheck className="w-4 h-4 text-emerald-600" />
                    <span>Acta PDF lista para subir: <strong>{(pdfGenerado.size / 1024).toFixed(1)} KB</strong></span>
                  </div>
                  <span className="text-[10px] font-bold font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                    CONTRATO LISTO
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Botón Finalizar Asignación */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <button
              onClick={() => setPaso(2)}
              className="text-xs font-semibold text-slate-600 hover:underline cursor-pointer"
            >
              ← Modificar Custodio
            </button>
            <button
              onClick={handleFinalizarAsignacion}
              disabled={guardando}
              className="flex items-center space-x-2 px-6 py-3 bg-[#350003] hover:bg-[#4a0306] text-white font-bold rounded-lg text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              {guardando ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Procesando Asignación en Supabase...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Confirmar y Guardar Asignación</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

    </div>
  )
}

function CheckboxItem({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-center space-x-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-all select-none ${
      checked
        ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold'
        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
    }`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
        className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500/30 accent-emerald-600"
      />
      <span>{label}</span>
    </label>
  )
}

export { FlujoAsignacion as AssignmentFlow }

