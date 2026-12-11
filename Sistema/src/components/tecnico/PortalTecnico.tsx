import { useState } from 'react'
import {
  LayoutDashboard,
  Home,
  QrCode,
  FileText,
  Building,
  LogOut,
  Menu,
  X,
  ChevronRight,
  CheckCircle2,
  PackagePlus,
  Archive,
  UserPlus,
  Users,
  PlusSquare,
  UserCheck,
  Plus
} from 'lucide-react'
import { GestionActivos } from '../activos/GestionActivos'
import { FlujoAsignacion } from '../activos/FlujoAsignacion'
import { DirectorioDepartamentos } from '../activos/DirectorioDepartamentos'
import { ModalRegistrarActivo } from '../activos/ModalRegistrarActivo'

export interface PortalTecnicoProps {
  onCerrarSesion: () => void
  usuario?: {
    id?: string
    nombre_completo: string
    ficha_tecnico: string | null
    rol: string
  }
}

export type TecnicoLayoutProps = PortalTecnicoProps

type VistaTecnico = 'inicio' | 'activos' | 'asignacion' | 'directorio'

export function PortalTecnico({ onCerrarSesion, usuario }: PortalTecnicoProps) {
  const [vistaActiva, setVistaActiva] = useState<VistaTecnico>('inicio')
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false)
  const [modalRegistroAbierto, setModalRegistroAbierto] = useState(false)

  const nombreTecnico = usuario?.nombre_completo || 'Técnico de Campo'
  const fichaTecnico = usuario?.ficha_tecnico || 'TEC-24109'

  const itemsMenu: {
    id: VistaTecnico | 'registro'
    label: string
    mobileLabel: string
    icon: typeof LayoutDashboard
    mobileIcon: typeof Home
  }[] = [
    { id: 'inicio', label: 'Inicio', mobileLabel: 'Inicio', icon: LayoutDashboard, mobileIcon: Home },
    { id: 'activos', label: 'Escanear / Activos', mobileLabel: 'Escanear', icon: QrCode, mobileIcon: QrCode },
    { id: 'registro', label: 'Registrar Activo', mobileLabel: 'Registrar', icon: PackagePlus, mobileIcon: PlusSquare },
    { id: 'asignacion', label: 'Nueva Asignación', mobileLabel: 'Asignación', icon: FileText, mobileIcon: UserCheck },
    { id: 'directorio', label: 'Gerencias y Custodios', mobileLabel: 'Custodios', icon: Building, mobileIcon: Users }
  ]

  const handleSeleccionarItem = (id: VistaTecnico | 'registro') => {
    if (id === 'registro') {
      setModalRegistroAbierto(true)
    } else {
      setVistaActiva(id)
    }
    setMenuMovilAbierto(false)
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row text-slate-800 font-sans">

      {/* =========================================================
          SIDEBAR DESKTOP
          ========================================================= */}
      <aside className="hidden lg:flex lg:w-64 bg-[#350003] text-white flex-col justify-between shrink-0 border-r border-[#4a0306] z-30 sticky top-0 h-screen">
        <div className="flex-1 overflow-y-auto">
          {/* Logo y Membrete */}
          <div className="p-5 flex items-center space-x-3 border-b border-white/10 sticky top-0 bg-[#350003] z-10">
            <div className="w-9 h-9 rounded-lg bg-white p-1 flex items-center justify-center shrink-0 shadow-md">
              <img
                src="/logo-ferrominera.png"
                alt="Logo CVG Ferrominera"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <p className="text-xs font-black tracking-wide text-white uppercase leading-tight">
                CVG Ferrominera
              </p>
              <p className="text-[10px] text-red-200/80 font-medium tracking-wide">
                Portal de Analista Técnico TI
              </p>
            </div>
          </div>

          {/* Badge de Área */}
          <div className="px-5 pt-6 pb-2">
            <span className="text-[10px] font-bold font-mono tracking-widest text-red-300/60 uppercase">
              OPERACIONES DE CAMPO
            </span>
          </div>

          {/* Menú de Navegación */}
          <nav className="px-3 space-y-1">
            {itemsMenu.map(item => {
              const Icon = item.icon
              const esActivo = item.id === 'registro' ? modalRegistroAbierto : vistaActiva === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => handleSeleccionarItem(item.id)}
                  className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    esActivo
                      ? 'bg-red-600 text-white font-bold shadow-md shadow-red-900/30'
                      : 'text-red-100/70 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </div>

        {/* Footer Sidebar: Ficha y Logout */}
        <div className="p-4 border-t border-white/10 space-y-3 shrink-0 bg-[#350003]">
          <div className="bg-black/30 rounded-lg p-2.5 border border-white/10 flex items-center justify-between">
            <span className="text-[10px] font-mono text-red-200/70 font-semibold tracking-wider">
              ANALISTA TÉCNICO
            </span>
            <span className="text-[10px] font-mono font-bold text-white bg-red-950/70 px-2 py-0.5 rounded border border-red-800/40">
              {fichaTecnico}
            </span>
          </div>

          <button
            type="button"
            onClick={onCerrarSesion}
            className="w-full flex items-center space-x-2 px-3 py-2 text-xs font-semibold text-red-200/80 hover:text-white hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-red-400" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* =========================================================
          CONTENIDO PRINCIPAL Y HEADER SUPERIOR
          ========================================================= */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">

        {/* Top Header */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-20 px-3 sm:px-6 lg:px-8 min-h-16 py-2 flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            {/* Botón Hamburger Móvil */}
            <button
              type="button"
              onClick={() => setMenuMovilAbierto(!menuMovilAbierto)}
              className="lg:hidden p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Logo y Título Móvil */}
            <div className="lg:hidden flex items-center space-x-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-white border border-red-100 p-0.5 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                <img
                  src="/logo-ferrominera.png"
                  alt="Logo CVG Ferrominera"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-black text-slate-900 tracking-tight uppercase leading-tight truncate">
                  CVG FERROMINERA
                </span>
                <span className="text-[10px] text-slate-500 font-medium leading-tight line-clamp-2">
                  Portal de Analista Técnico TI
                </span>
              </div>
            </div>

            {/* Breadcrumb Desktop */}
            <div className="hidden lg:flex items-center space-x-1.5 text-xs text-slate-500 font-medium">
              <span>Operaciones de Soporte</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-bold text-slate-800 capitalize">
                {itemsMenu.find(i => i.id === vistaActiva)?.label || vistaActiva}
              </span>
            </div>

            <div className="hidden lg:flex items-center space-x-2 pl-4 border-l border-slate-200">
              <span className="inline-flex items-center space-x-1.5 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded text-xs font-mono text-emerald-800 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>En Línea • Taller TI FMO</span>
              </span>
            </div>
          </div>

          {/* Acciones Header y Perfil */}
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            {/* Indicador En Línea Móvil */}
            <span className="inline-flex lg:hidden items-center space-x-1.5 bg-slate-100 border border-slate-200/80 px-2.5 py-1 rounded-xl text-[10px] font-semibold text-slate-700 leading-tight">
              <span className="w-1.5 h-1.5 rounded-full bg-[#CC0000] animate-pulse shrink-0" />
              <span className="leading-none">En Línea</span>
            </span>

            <button
              type="button"
              onClick={() => setModalRegistroAbierto(true)}
              className="hidden lg:inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer active:scale-95 transition-all"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              <span>+ Registrar Activo</span>
            </button>

            <div className="text-right hidden lg:block">
              <p className="text-xs font-bold text-slate-900 leading-tight">
                {nombreTecnico}
              </p>
              <p className="text-[10px] text-red-600 font-bold font-mono uppercase leading-tight">
                Ficha: {fichaTecnico}
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl lg:rounded-full bg-[#CC0000] text-white font-bold flex items-center justify-center text-xs shadow-xs border border-white shrink-0">
              {nombreTecnico.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* =========================================================
            CONTENIDO DINÁMICO
            ========================================================= */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24 lg:pb-8">
          {vistaActiva === 'inicio' && (
            <DashboardTecnico
              nombreTecnico={nombreTecnico}
              fichaTecnico={fichaTecnico}
              onNavegar={setVistaActiva}
              onAbrirRegistro={() => setModalRegistroAbierto(true)}
            />
          )}

          {vistaActiva === 'activos' && (
            <GestionActivos
              tecnicoNombre={nombreTecnico}
              tecnicoId={usuario?.id}
            />
          )}

          {vistaActiva === 'asignacion' && (
            <FlujoAsignacion
              tecnicoId={usuario?.id}
              tecnicoNombre={nombreTecnico}
              onAsignacionExitosa={() => setVistaActiva('activos')}
              onCancelar={() => setVistaActiva('inicio')}
            />
          )}

          {vistaActiva === 'directorio' && (
            <DirectorioDepartamentos
              onSeleccionarEquipo={() => setVistaActiva('activos')}
            />
          )}
        </main>

        {/* =========================================================
            BARRA DE NAVEGACIÓN INFERIOR MÓVIL
            ========================================================= */}
        <nav
          aria-label="Navegación Móvil Técnico"
          className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-40 px-1 py-2 grid grid-cols-5 items-center shadow-[0_-4px_12px_rgba(0,0,0,0.05)]"
        >
          {itemsMenu.map(item => {
            const Icon = item.mobileIcon
            const esActivo = item.id === 'registro' ? modalRegistroAbierto : vistaActiva === item.id
            return (
              <button
                key={item.id}
                onClick={() => handleSeleccionarItem(item.id)}
                className={`flex flex-col items-center justify-center py-0.5 px-1 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
                  esActivo ? 'text-[#CC0000] font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-5 h-5 mb-1 ${esActivo ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className="truncate max-w-full leading-none">{item.mobileLabel}</span>
              </button>
            )
          })}
        </nav>

        {/* Modal Drawer Menú Móvil */}
        {menuMovilAbierto && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setMenuMovilAbierto(false)}
            />
            <div className="relative w-72 bg-[#350003] text-white p-5 flex flex-col justify-between z-10 shadow-2xl">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
                  <div className="flex items-center space-x-2">
                    <img src="/logo-ferrominera.png" alt="" className="w-8 h-8 rounded p-0.5 bg-white" />
                    <div>
                      <p className="font-bold text-xs uppercase leading-tight">Portal Técnico</p>
                      <p className="text-[10px] text-red-200/80 font-mono">{fichaTecnico}</p>
                    </div>
                  </div>
                  <button onClick={() => setMenuMovilAbierto(false)} className="p-1 text-red-200">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav className="space-y-1">
                  {itemsMenu.map(item => {
                    const Icon = item.icon
                    const esActivo = item.id === 'registro' ? modalRegistroAbierto : vistaActiva === item.id
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleSeleccionarItem(item.id)}
                        className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          esActivo ? 'bg-red-600 text-white font-bold' : 'text-red-100/70 hover:bg-white/5'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </button>
                    )
                  })}
                </nav>
              </div>

              <div className="pt-4 border-t border-white/10">
                <button
                  onClick={onCerrarSesion}
                  className="w-full flex items-center space-x-2 text-xs text-red-200 py-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Cerrar Sesión</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Registro de Nuevo Activo (RF01/RF02/RF03) */}
        {modalRegistroAbierto && (
          <ModalRegistrarActivo
            abierto={modalRegistroAbierto}
            onCerrar={() => setModalRegistroAbierto(false)}
            onActivoCreado={() => {
              setVistaActiva('activos')
            }}
            tecnicoId={usuario?.id}
            tecnicoNombre={nombreTecnico}
          />
        )}

      </div>
    </div>
  )
}

/* =========================================================
   DASHBOARD DE OPERACIONES DE CAMPO (INICIO DEL TÉCNICO)
   ========================================================= */

function DashboardTecnico({
  nombreTecnico,
  fichaTecnico,
  onNavegar,
  onAbrirRegistro
}: {
  nombreTecnico: string
  fichaTecnico: string
  onNavegar: (vista: VistaTecnico) => void
  onAbrirRegistro: () => void
}) {
  return (
    <div className="space-y-5 sm:space-y-6">

      {/* Saludo y Ficha */}
      <div className="bg-linear-to-br from-[#3E0000] via-[#4a0306] to-[#2b0404] rounded-2xl p-5 sm:p-6 text-white shadow-md relative overflow-hidden border border-red-900/40">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2.5">
            
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                Bienvenido, {nombreTecnico}
              </h1>
              <p className="text-xs text-red-100/85 mt-1 leading-relaxed">
                Ficha: <span className="font-mono font-bold text-white">{fichaTecnico}</span> • Control de activos retirados, trazabilidad QR y actas digitales.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 shrink-0">
            <button
              onClick={onAbrirRegistro}
              className="w-full sm:w-auto px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center space-x-1.5 cursor-pointer backdrop-blur-xs"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Registrar Activo</span>
            </button>
            <button
              onClick={() => onNavegar('activos')}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#CC0000] hover:bg-red-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>Escanear QR</span>
            </button>
          </div>
        </div>
      </div>

      {/* Acciones Rápidas (Mobile First: Cuadrícula 2x2 táctil) */}
      <div>
        <h3 className="text-[11px] sm:text-xs font-bold text-slate-600 uppercase tracking-wider mb-3">
          Acciones Rápidas de Campo
        </h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <BotonAccion
            icono={Archive}
            color="red"
            titulo="Registrar Activo TI"
            onClick={onAbrirRegistro}
          />
          <BotonAccion
            icono={QrCode}
            color="blue"
            titulo="Escanear Código QR"
            onClick={() => onNavegar('activos')}
          />
          <BotonAccion
            icono={UserPlus}
            color="slate"
            titulo="Nueva Asignación a trabajador"
            onClick={() => onNavegar('asignacion')}
          />
          <BotonAccion
            icono={Building}
            color="amber"
            titulo="Consultar custodias e historial"
            onClick={() => onNavegar('directorio')}
          />
        </div>
      </div>

      {/* Protocolo de Actas FMO */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide mb-4 flex items-start sm:items-center space-x-2.5 leading-snug">
          <CheckCircle2 className="w-5 h-5 text-[#8B0000] shrink-0 mt-0.5 sm:mt-0" />
          <span>Cadena Logística y Flujo Operativo (CVG Ferrominera Orinoco)</span>
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs text-slate-600">
          <div className="p-4 bg-[#f4f5fa] rounded-xl border border-slate-200/60">
            <span className="font-bold text-slate-900 text-[13px] md:text-xs block mb-1.5">1. Registrar Activo TI</span>
            <p className="leading-relaxed">
              Recepción del lote en taller y registro inmediato de serial de fábrica y código de bien nacional.
            </p>
          </div>
          <div className="p-4 bg-[#f4f5fa] rounded-xl border border-slate-200/60">
            <span className="font-bold text-slate-900 text-[13px] md:text-xs block mb-1.5">2. Rotulado QR Físico</span>
            <p className="leading-relaxed">
              Impresión y adhesión de la etiqueta QR al chasis para lectura óptica en taller y en sitio.
            </p>
          </div>
          <div className="p-4 bg-[#f4f5fa] rounded-xl border border-slate-200/60">
            <span className="font-bold text-slate-900 text-[13px] md:text-xs block mb-1.5">3. Kit de Periféricos</span>
            <p className="leading-relaxed">
              Verificación obligatoria de teclado, mouse, monitor o regulador previo a la firma del acta.
            </p>
          </div>
          <div className="p-4 bg-[#f4f5fa] rounded-xl border border-slate-200/60">
            <span className="font-bold text-slate-900 text-[13px] md:text-xs block mb-1.5">4. Digitalización Inmediata</span>
            <p className="leading-relaxed">
              Captura fotográfica y encapsulado en PDF del acta firmada para respaldo inmutable.
            </p>
          </div>
        </div>
      </div>

      {/* Pie de Página Institucional */}
      <footer className="pt-2 pb-1 text-center space-y-1.5">
        <p className="text-[11px] text-slate-500 leading-relaxed">
          © 2026 CVG Ferrominera Orinoco - Gerencia de Tecnología de la Información
        </p>
        <div className="flex items-center justify-center space-x-4 text-[11px] font-bold text-slate-700">
          <span>Soporte Técnico</span>
          <span>Políticas de Seguridad</span>
        </div>
      </footer>

    </div>
  )
}

function BotonAccion({
  icono: Icon,
  color,
  titulo,
  subtitulo,
  onClick
}: {
  icono: typeof QrCode
  color: 'red' | 'emerald' | 'amber' | 'blue' | 'slate'
  titulo: string
  subtitulo?: string
  onClick: () => void
}) {
  const colorMap: Record<string, { bg: string; border: string; text: string; iconBg: string }> = {
    red: { bg: 'hover:bg-red-50/50', border: 'hover:border-red-300', text: 'text-red-700', iconBg: 'bg-red-50 text-red-700' },
    emerald: { bg: 'hover:bg-emerald-50/50', border: 'hover:border-emerald-300', text: 'text-emerald-700', iconBg: 'bg-emerald-50 text-emerald-700' },
    amber: { bg: 'hover:bg-amber-50/50', border: 'hover:border-amber-300', text: 'text-amber-700', iconBg: 'bg-amber-100/80 text-amber-800' },
    blue: { bg: 'hover:bg-indigo-50/50', border: 'hover:border-indigo-300', text: 'text-indigo-700', iconBg: 'bg-indigo-50 text-indigo-800' },
    slate: { bg: 'hover:bg-slate-50', border: 'hover:border-slate-300', text: 'text-slate-800', iconBg: 'bg-slate-100 text-slate-800' }
  }

  const c = colorMap[color] || colorMap.red

  return (
    <button
      onClick={onClick}
      className={`p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all text-left flex flex-col lg:flex-row items-start gap-3 cursor-pointer active:scale-[0.98] ${c.bg} ${c.border}`}
    >
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${c.iconBg}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <p className="text-[13px] lg:text-xs font-bold text-slate-900 leading-snug">{titulo}</p>
        {subtitulo && <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{subtitulo}</p>}
      </div>
    </button>
  )
}

export { PortalTecnico as TecnicoLayout }

