import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import {
  Search,
  QrCode,
  X,
  Monitor,
  Laptop,
  Loader2,
  ScanLine,
  Hash,
  User,
  Building,
  Filter,
  AlertCircle,
  PackagePlus,
  RefreshCw
} from 'lucide-react'
import type { EstadoOperativo } from '../../types/database'
import {
  listarTodosEquiposConCustodio,
  buscarEquipoPorQR,
  type ResultadoBusqueda
} from '../../services/assetsService'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'

const PATRON_QR_VALIDO = /^[A-Za-z0-9\-_.:/ ]{2,80}$/

export interface EscanerYBusquedaProps {
  onSeleccionarEquipo: (equipoId: string) => void
  onAbrirRegistroActivo?: () => void
}

export type ScannerAndSearchProps = EscanerYBusquedaProps

type FiltroTipo = 'serial' | 'ficha' | 'gerencia'

function normalizarTexto(texto: string | null | undefined): string {
  if (!texto) return ''
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function EscanerYBusqueda({ onSeleccionarEquipo, onAbrirRegistroActivo }: EscanerYBusquedaProps) {
  const [query, setQuery] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('serial')
  const [filtroEstado, setFiltroEstado] = useState<EstadoOperativo | 'TODOS'>('TODOS')
  const [todosLosEquipos, setTodosLosEquipos] = useState<ResultadoBusqueda[]>([])
  const [buscando, setBuscando] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [scannerActivo, setScannerActivo] = useState(false)
  const [escaneando, setEscaneando] = useState(false)
  const scannerRef = useRef<any>(null)

  /* ====================== CARGA INICIAL DEL INVENTARIO ====================== */
  const cargarInventario = useCallback(async () => {
    setBuscando(true)
    setErrorMsg(null)
    try {
      const lista = await listarTodosEquiposConCustodio()
      setTodosLosEquipos(lista)
    } catch (err: unknown) {
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo cargar el inventario de activos.'))
    } finally {
      setBuscando(false)
    }
  }, [])

  useEffect(() => {
    cargarInventario()
  }, [cargarInventario])

  /* ====================== FILTRADO EN TIEMPO REAL ====================== */
  const resultados = useMemo(() => {
    const q = normalizarTexto(query.trim())

    return todosLosEquipos.filter(item => {
      // 1. Filtro por estado operativo
      if (filtroEstado !== 'TODOS' && item.equipo.estado_actual !== filtroEstado) {
        return false
      }

      // 2. Si no hay texto de búsqueda, mostrar todos los equipos
      if (!q) return true

      // 3. Filtrado según el modo activo
      if (filtroTipo === 'ficha') {
        const ficha = normalizarTexto(item.custodioActual?.ficha)
        const nombre = normalizarTexto(item.custodioActual?.nombre_completo)
        return ficha.includes(q) || nombre.includes(q)
      }

      if (filtroTipo === 'gerencia') {
        const gerencia = normalizarTexto(item.custodioActual?.gerencia)
        return gerencia.includes(q)
      }

      // Modo por defecto: Serial / FMO / QR (también coincide por marca/modelo)
      const serial = normalizarTexto(item.equipo.serial)
      const cbn = normalizarTexto(item.equipo.codigo_bien_nacional)
      const qr = normalizarTexto(item.equipo.qr_identificador)
      const marcaModelo = normalizarTexto(`${item.equipo.marca} ${item.equipo.modelo || ''}`)
      return serial.includes(q) || cbn.includes(q) || qr.includes(q) || marcaModelo.includes(q)
    })
  }, [todosLosEquipos, query, filtroTipo, filtroEstado])

  /* ====================== ESCÁNER QR ====================== */
  const iniciarScanner = async () => {
    setScannerActivo(true)
    setEscaneando(true)

    try {
      const { Html5Qrcode } = await import('html5-qrcode')
      const scanner = new Html5Qrcode('qr-reader-container')
      scannerRef.current = scanner

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 }
        },
        async (decodedText) => {
          // Éxito: Detener scanner, validar formato del código y buscar equipo
          await detenerScanner()
          const codigoLimpio = decodedText.trim()
          if (!PATRON_QR_VALIDO.test(codigoLimpio)) {
            setErrorMsg('El código QR escaneado no tiene un formato válido.')
            return
          }
          try {
            const equipo = await buscarEquipoPorQR(codigoLimpio)
            if (equipo) {
              onSeleccionarEquipo(equipo.id)
            } else {
              const vistaCodigo = codigoLimpio.length > 40 ? `${codigoLimpio.slice(0, 40)}…` : codigoLimpio
              setErrorMsg(`No se encontró ningún equipo con el código: ${vistaCodigo}`)
            }
          } catch (err: unknown) {
            setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo consultar el equipo escaneado.'))
          }
        },
        () => { /* Ignorar errores de lectura parcial */ }
      )
    } catch (err: any) {
      console.error('Error al iniciar cámara:', err)
      setErrorMsg('No se pudo acceder a la cámara. Verifique los permisos del navegador.')
      setScannerActivo(false)
    } finally {
      setEscaneando(false)
    }
  }

  const detenerScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop()
        scannerRef.current.clear()
      } catch { /* ignorar */ }
      scannerRef.current = null
    }
    setScannerActivo(false)
    setEscaneando(false)
  }

  useEffect(() => {
    return () => { detenerScanner() }
  }, [])

  /* ====================== ESTADO BADGE ====================== */
  const estadoConfig: Record<string, { label: string; bg: string; text: string; dot: string }> = {
    DISPONIBLE_TALLER: { label: 'Taller', bg: 'bg-emerald-50', text: 'text-emerald-700', dot: 'bg-emerald-500' },
    ASIGNADO_USUARIO: { label: 'Asignado', bg: 'bg-blue-50', text: 'text-blue-700', dot: 'bg-blue-500' },
    EN_MANTENIMIENTO: { label: 'Mantenim.', bg: 'bg-amber-50', text: 'text-amber-700', dot: 'bg-amber-500' },
    PROPUESTO_DESINCORPORACION: { label: 'Desincorp.', bg: 'bg-red-50', text: 'text-red-700', dot: 'bg-red-500' }
  }

  const filtros: { id: FiltroTipo; label: string; icon: typeof Search; placeholder: string }[] = [
    { id: 'serial', label: 'Serial / FMO / QR', icon: Hash, placeholder: 'Serial, Código FMO o QR...' },
    { id: 'ficha', label: 'Ficha / Nombre', icon: User, placeholder: 'N° de ficha o nombre del trabajador...' },
    { id: 'gerencia', label: 'Gerencia', icon: Building, placeholder: 'Nombre de la gerencia o departamento...' }
  ]

  const filtroActual = filtros.find(f => f.id === filtroTipo) || filtros[0]

  return (
    <div className="space-y-4">

      {/* =========================================================
          CABECERA CON BADGE
          ========================================================= */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
            Buscador Global de Activos
          </h2>
          <p className="text-xs text-slate-500">
            Busque por serial, código FMO, ficha de trabajador, gerencia o escanee el QR físico del equipo.
          </p>
        </div>

        {/* Acciones de Cabecera */}
        <div className="flex items-center space-x-2">
          {onAbrirRegistroActivo && (
            <button
              onClick={onAbrirRegistroActivo}
              className="flex items-center space-x-1.5 px-3.5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-xs font-bold shadow-md shadow-red-700/20 transition-all cursor-pointer active:scale-95"
            >
              <PackagePlus className="w-4 h-4" />
              <span>Registrar Activo</span>
            </button>
          )}

          {/* Botón Escanear QR */}
          <button
            onClick={scannerActivo ? detenerScanner : iniciarScanner}
            className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold shadow-md transition-all cursor-pointer ${
              scannerActivo
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-[#3E0000] hover:bg-[#550000] text-white'
            }`}
          >
            {scannerActivo ? (
              <>
                <X className="w-4 h-4" />
                <span>Detener Cámara</span>
              </>
            ) : (
              <>
                <QrCode className="w-4 h-4" />
                <span>Escanear QR</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* =========================================================
          ESCÁNER QR (CÁMARA)
          ========================================================= */}
      {scannerActivo && (
        <div className="bg-slate-900 rounded-xl overflow-hidden border-2 border-red-500 shadow-lg">
          <div className="bg-red-600 px-4 py-2 flex items-center justify-between">
            <div className="flex items-center space-x-2 text-white">
              <ScanLine className="w-4 h-4 animate-pulse" />
              <span className="text-xs font-bold">Cámara activa — Apunte al código QR del equipo</span>
            </div>
            <button onClick={detenerScanner} className="text-white/80 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div
            id="qr-reader-container"
            className="w-full aspect-video"
          />
          {escaneando && (
            <div className="flex items-center justify-center py-4 space-x-2 text-white">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-xs">Iniciando cámara...</span>
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          BARRA DE BÚSQUEDA + FILTROS
          ========================================================= */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">

        {/* Tabs de tipo de filtro */}
        <div className="flex items-center space-x-1 bg-slate-100 rounded-lg p-1">
          {filtros.map(f => {
            const Icon = f.icon
            const activo = filtroTipo === f.id
            return (
              <button
                key={f.id}
                onClick={() => { setFiltroTipo(f.id); setQuery('') }}
                className={`flex-1 flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                  activo
                    ? 'bg-white text-slate-900 shadow-sm font-bold'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{f.label}</span>
              </button>
            )
          })}
        </div>

        {/* Input de búsqueda */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={filtroActual.placeholder}
            className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 transition-all"
          />
          {buscando && (
            <Loader2 className="w-4 h-4 text-red-500 animate-spin absolute right-3.5 top-3" />
          )}
          {!buscando && query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filtro de Estado */}
        <div className="flex items-center space-x-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <div className="flex items-center space-x-1 flex-wrap">
            {[
              { id: 'TODOS' as const, label: 'Todos' },
              { id: 'DISPONIBLE_TALLER' as const, label: 'Taller' },
              { id: 'ASIGNADO_USUARIO' as const, label: 'Asignados' },
              { id: 'EN_MANTENIMIENTO' as const, label: 'Mantenim.' },
              { id: 'PROPUESTO_DESINCORPORACION' as const, label: 'Desincorp.' }
            ].map(estado => (
              <button
                key={estado.id}
                onClick={() => setFiltroEstado(estado.id)}
                className={`text-[10px] font-semibold px-2 py-0.5 rounded transition-all cursor-pointer ${
                  filtroEstado === estado.id
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {estado.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* =========================================================
          ERROR
          ========================================================= */}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* =========================================================
          RESULTADOS
          ========================================================= */}
      {buscando ? (
        <div className="bg-white rounded-xl border border-slate-200 py-12 flex flex-col items-center justify-center text-slate-400 space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-red-600" />
          <p className="text-xs font-medium">Cargando inventario de equipos desde Supabase...</p>
        </div>
      ) : resultados.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {query.trim() || filtroEstado !== 'TODOS'
                ? `${resultados.length} resultado${resultados.length !== 1 ? 's' : ''} de ${todosLosEquipos.length} equipo${todosLosEquipos.length !== 1 ? 's' : ''}`
                : `${resultados.length} equipo${resultados.length !== 1 ? 's' : ''} Encontrados`}
            </p>
            <button
              type="button"
              onClick={cargarInventario}
              className="inline-flex items-center space-x-1 text-[11px] font-semibold text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Actualizar</span>
            </button>
          </div>

          <div className="space-y-2">
            {resultados.map(res => {
              const eq = res.equipo
              const est = estadoConfig[eq.estado_actual] || estadoConfig.DISPONIBLE_TALLER
              const EqIcon = eq.tipo === 'PORTATIL' ? Laptop : Monitor

              return (
                <button
                  key={eq.id}
                  onClick={() => onSeleccionarEquipo(eq.id)}
                  className="w-full bg-white rounded-lg border border-slate-200 hover:border-red-300 hover:shadow-md p-3.5 flex items-start space-x-3 transition-all cursor-pointer text-left"
                >
                  <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                    <EqIcon className="w-5 h-5 text-slate-500" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {eq.marca} {eq.modelo || ''}
                      </p>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded inline-flex items-center space-x-1 shrink-0 ml-2 ${est.bg} ${est.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${est.dot}`} />
                        <span>{est.label}</span>
                      </span>
                    </div>

                    <div className="flex items-center space-x-3 text-[11px] text-slate-500">
                      <span className="font-mono font-bold">{eq.serial}</span>
                      {eq.codigo_bien_nacional && (
                        <span className="font-mono">FMO: {eq.codigo_bien_nacional}</span>
                      )}
                    </div>

                    {/* Custodio actual */}
                    {res.custodioActual && (
                      <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-1.5 text-[11px] text-blue-700">
                        <span className="inline-flex items-center space-x-1">
                          <User className="w-3 h-3 shrink-0" />
                          <span className="font-semibold">{res.custodioActual.nombre_completo}</span>
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="font-mono">{res.custodioActual.ficha}</span>
                        <span className="text-slate-400">•</span>
                        <span>{res.custodioActual.gerencia}</span>
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      ) : !errorMsg ? (
        <div className="bg-white rounded-xl border border-slate-200 text-center py-10 px-4">
          <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-xs text-slate-500 font-medium">
            {query.trim()
              ? `No se encontraron equipos para "${query}"`
              : filtroEstado !== 'TODOS'
                ? 'No hay equipos registrados con ese estado operativo.'
                : 'Aún no hay equipos registrados en el inventario.'}
          </p>
        </div>
      ) : null}
    </div>
  )
}

export { EscanerYBusqueda as ScannerAndSearch }


