import { useState } from 'react'
import {
  LayoutDashboard,
  FileSpreadsheet,
  Users,
  ShieldCheck,
  LogOut,
  Bell,
  Menu,
  X,
  ChevronRight,
  Monitor,
  FileText,
  Building,
  PackagePlus
} from 'lucide-react'
import { TableroSupervisor } from './TableroSupervisor'
import { GestionTecnicos } from './GestionTecnicos'
import { AuditoriaSistema } from './AuditoriaSistema'
import { ReportesSupervisor } from './ReportesSupervisor'
import { GestionActivos } from '../activos/GestionActivos'
import { FlujoAsignacion } from '../activos/FlujoAsignacion'
import { DirectorioDepartamentos } from '../activos/DirectorioDepartamentos'
import { ModalRegistrarActivo } from '../activos/ModalRegistrarActivo'

export interface PortalSupervisorProps {
  onCerrarSesion: () => void
  usuario?: {
    id?: string
    nombre_completo: string
    ficha_tecnico: string | null
    rol: string
  }
}

export type SupervisorLayoutProps = PortalSupervisorProps

export function PortalSupervisor({ onCerrarSesion, usuario }: PortalSupervisorProps) {
  const [vistaActiva, setVistaActiva] = useState<'dashboard' | 'activos' | 'asignacion' | 'directorio' | 'reportes' | 'tecnicos' | 'auditoria'>('dashboard')
  const [sidebarMovilAbierto, setSidebarMovilAbierto] = useState(false)
  const [modalRegistroAbierto, setModalRegistroAbierto] = useState(false)

  const itemsMenu = [
    {
      id: 'dashboard',
      label: 'Inicio',
      icon: LayoutDashboard
    },
    {
      id: 'activos',
      label: 'Gestión de Activos',
      icon: Monitor
    },
    {
      id: 'asignacion',
      label: 'Nueva Asignación',
      icon: FileText
    },
    {
      id: 'directorio',
      label: 'Gerencias y Custodios',
      icon: Building
    },
    {
      id: 'reportes',
      label: 'Reportes y Planillas',
      icon: FileSpreadsheet
    },
    {
      id: 'tecnicos',
      label: 'Gestión de Técnicos',
      icon: Users
    },
    {
      id: 'auditoria',
      label: 'Auditoría de Sistema',
      icon: ShieldCheck
    }
  ] as const

  const nombreUsuario = usuario?.nombre_completo || 'Administrador TI'
  const fichaUsuario = usuario?.ficha_tecnico || 'FMO-ADMIN'

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row text-slate-800 font-sans">

      {/* =========================================================
          SIDEBAR EXCLUSIVO SUPERVISOR (DESKTOP)
          ========================================================= */}
      <aside className="hidden lg:flex lg:w-64 bg-[#350003] text-white flex-col justify-between shrink-0 border-r border-[#4a0306] z-30 sticky top-0 h-screen">
        <div className="flex-1 overflow-y-auto">
          {/* Logo Corporativo y Membrete */}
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
                Gestión de Activos TI
              </p>
            </div>
          </div>

          {/* Etiqueta de Sección */}
          <div className="px-5 pt-6 pb-2">
            <span className="text-[10px] font-bold font-mono tracking-widest text-red-300/60 uppercase">
              PORTAL SUPERVISOR
            </span>
          </div>

          {/* Menú de Navegación Vertical */}
          <nav className="px-3 space-y-1">
            {itemsMenu.map((item) => {
              const Icon = item.icon
              const esActivo = vistaActiva === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => setVistaActiva(item.id)}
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
          <div className="bg-black/30 rounded-lg p-3 border border-white/10 space-y-1.5 overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono text-red-200/70 font-semibold tracking-wider uppercase">
                IDENTIFICACIÓN
              </span>
              <span className="text-[9px] font-mono font-bold text-red-200 bg-red-950/80 px-1.5 py-0.5 rounded border border-red-800/50 uppercase shrink-0">
                Supervisor
              </span>
            </div>
            <div
              title={fichaUsuario}
              className="w-full text-[11px] font-mono font-semibold text-white bg-red-950/70 px-2.5 py-1.5 rounded-md border border-red-800/40 truncate"
            >
              {fichaUsuario.includes('@') ? fichaUsuario : `Ficha: ${fichaUsuario}`}
            </div>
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

        {/* Top Header Barra Superior */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-20 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between shadow-xs">
          {/* Breadcrumbs y Nodo */}
          <div className="flex items-center space-x-3">
            {/* Botón Hamburger Móvil */}
            <button
              type="button"
              onClick={() => setSidebarMovilAbierto(!sidebarMovilAbierto)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Título Móvil Header */}
            <div className="lg:hidden flex flex-col">
              <span className="text-[9px] font-extrabold text-red-600 tracking-widest uppercase font-mono">CVG FERROMINERA</span>
              <span className="text-xs font-black text-slate-900 leading-tight">Portal Supervisor TI</span>
            </div>

            {/* Breadcrumb Desktop */}
            <div className="hidden lg:flex items-center space-x-1.5 text-xs text-slate-500 font-medium">
              <span>Panel de Control</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-bold text-slate-800 capitalize">{vistaActiva}</span>
            </div>
          </div>

          {/* Notificaciones y Perfil Supervisor */}
          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={() => setModalRegistroAbierto(true)}
              className="hidden sm:inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer active:scale-95 transition-all"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              <span>Registrar Activo</span>
            </button>

            {/* Campana con indicador */}
            <button
              type="button"
              className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Notificaciones"
            >
              <Bell className="w-4 h-4 text-slate-700" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-600 border border-white" />
            </button>

            {/* Perfil */}
            <div className="flex items-center space-x-2.5 pl-2 border-l border-slate-200">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  {nombreUsuario}
                </p>
                <p className="text-[10px] text-red-600 font-bold font-mono uppercase leading-tight">
                  Supervisor
                </p>
              </div>
              <div className="w-8 h-8 rounded-full bg-red-600 text-white font-bold flex items-center justify-center text-xs shadow-xs border border-white">
                {nombreUsuario.charAt(0)}
              </div>
            </div>
          </div>
        </header>

        {/* =========================================================
            VISTA ACTIVA DINÁMICA
            ========================================================= */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24 lg:pb-8">
          {vistaActiva === 'dashboard' && (
            <TableroSupervisor onNavegar={(v) => setVistaActiva(v)} usuario={usuario} />
          )}

          {vistaActiva === 'activos' && (
            <GestionActivos
              tecnicoNombre={usuario?.nombre_completo}
              tecnicoId={usuario?.id}
            />
          )}

          {vistaActiva === 'asignacion' && (
            <FlujoAsignacion
              tecnicoId={usuario?.id}
              tecnicoNombre={usuario?.nombre_completo}
              onAsignacionExitosa={() => setVistaActiva('activos')}
              onCancelar={() => setVistaActiva('dashboard')}
            />
          )}

          {vistaActiva === 'directorio' && (
            <DirectorioDepartamentos
              onSeleccionarEquipo={() => setVistaActiva('activos')}
            />
          )}

          {vistaActiva === 'tecnicos' && (
            <GestionTecnicos />
          )}

          {vistaActiva === 'auditoria' && (
            <AuditoriaSistema />
          )}

          {vistaActiva === 'reportes' && (
            <ReportesSupervisor usuario={usuario} />
          )}
        </main>

        {/* =========================================================
            BARRA DE NAVEGACIÓN INFERIOR MÓVIL (MOBILE FIRST BOTTOM BAR)
            ========================================================= */}
        <nav 
          aria-label="Navegación Móvil"
          className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-40 px-2 py-1.5 flex justify-around items-center shadow-lg"
        >
          {itemsMenu.map((item) => {
            const Icon = item.icon
            const esActivo = vistaActiva === item.id
            return (
              <button
                key={item.id}
                onClick={() => setVistaActiva(item.id)}
                className={`flex flex-col items-center py-1 px-3 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                  esActivo ? 'text-red-600 font-bold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 mb-0.5 ${esActivo ? 'stroke-[2.5]' : ''}`} />
                <span>{item.label.split(' ')[0]}</span>
              </button>
            )
          })}
          <button
            onClick={onCerrarSesion}
            className="flex flex-col items-center py-1 px-3 rounded-lg text-[10px] font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
          >
            <LogOut className="w-4 h-4 mb-0.5" />
            <span>Salir</span>
          </button>
        </nav>

        {/* Modal Drawer Menú Móvil */}
        {sidebarMovilAbierto && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div 
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setSidebarMovilAbierto(false)}
            />
            <div className="relative w-72 bg-[#350003] text-white p-5 flex flex-col justify-between z-10 shadow-2xl">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
                  <div className="flex items-center space-x-2">
                    <img src="/logo-ferrominera.png" alt="" className="w-8 h-8 rounded p-0.5 bg-white" />
                    <span className="font-bold text-xs uppercase">Portal Supervisor</span>
                  </div>
                  <button onClick={() => setSidebarMovilAbierto(false)} className="p-1 text-red-200">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav className="space-y-1">
                  {itemsMenu.map((item) => {
                    const Icon = item.icon
                    const esActivo = vistaActiva === item.id
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setVistaActiva(item.id)
                          setSidebarMovilAbierto(false)
                        }}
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

              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className="bg-black/30 rounded-lg p-2.5 border border-white/10 space-y-1 overflow-hidden">
                  <span className="text-[9px] font-mono text-red-200/70 font-semibold tracking-wider uppercase block">
                    IDENTIFICACIÓN
                  </span>
                  <div
                    title={fichaUsuario}
                    className="text-[11px] font-mono font-semibold text-white truncate"
                  >
                    {fichaUsuario.includes('@') ? fichaUsuario : `Ficha: ${fichaUsuario}`}
                  </div>
                </div>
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

        {/* Modal de Registro de Activo Retirado (RF01/RF02/RF03) */}
        {modalRegistroAbierto && (
          <ModalRegistrarActivo
            abierto={modalRegistroAbierto}
            onCerrar={() => setModalRegistroAbierto(false)}
            onActivoCreado={() => {
              setVistaActiva('activos')
            }}
            tecnicoId={usuario?.id}
            tecnicoNombre={nombreUsuario}
          />
        )}

      </div>

    </div>
  )
}

export { PortalSupervisor as SupervisorLayout }

