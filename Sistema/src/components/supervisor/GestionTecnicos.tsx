import { useState, useEffect } from 'react'
import {
  UserPlus,
  ShieldCheck,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  X,
  Lock,
  Mail,
  Hash,
  User,
  Shield,
  Sparkles,
  Eye,
  EyeOff
} from 'lucide-react'
import {
  listarTecnicos,
  registrarNuevoTecnico,
  toggleEstadoTecnicoLocal,
  type TecnicoCredenciales
} from '../../services/techniciansService'
import { obtenerMensajeErrorSeguro } from '../../lib/errores'

export function GestionTecnicos() {
  const [tecnicos, setTecnicos] = useState<TecnicoCredenciales[]>([])
  const [loading, setLoading] = useState(true)
  const [filtroTexto, setFiltroTexto] = useState('')
  const [modalAbierto, setModalAbierto] = useState(false)

  // Formulario nuevo técnico
  const [nombreCompleto, setNombreCompleto] = useState('')
  const [fichaTecnico, setFichaTecnico] = useState('')
  const [correo, setCorreo] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [exitoMsg, setExitoMsg] = useState<string | null>(null)
  const [notificacionAccion, setNotificacionAccion] = useState<string | null>(null)

  // Cargar técnicos desde el servicio unificado
  const cargarTecnicos = async () => {
    try {
      setLoading(true)
      const lista = await listarTecnicos()
      setTecnicos(lista)
    } catch (err: any) {
      console.warn('Error cargando técnicos:', err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargarTecnicos()
  }, [])

  // Toggle Activo/Inactivo (Baja Lógica estricta según RNF05)
  const toggleEstadoTecnico = async (id: string, estadoActual: boolean) => {
    const nuevoEstado = !estadoActual
    setTecnicos(prev => prev.map(t => t.id === id ? { ...t, activo: nuevoEstado } : t))
    await toggleEstadoTecnicoLocal(id, nuevoEstado)
    setNotificacionAccion(`Estado de cuenta actualizado a: ${nuevoEstado ? 'Activo' : 'Inactivo'}`)
    setTimeout(() => setNotificacionAccion(null), 3000)
  }

  // Registrar nuevo técnico
  const handleCrearTecnico = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setExitoMsg(null)

    if (!nombreCompleto.trim() || !fichaTecnico.trim() || !correo.trim()) {
      setErrorMsg('Nombre completo, número de ficha y correo electrónico son obligatorios.')
      return
    }

    if (password.trim().length < 6) {
      setErrorMsg('La contraseña inicial debe tener al menos 6 caracteres.')
      return
    }

    try {
      setGuardando(true)

      const res = await registrarNuevoTecnico({
        nombre_completo: nombreCompleto.trim(),
        ficha_tecnico: fichaTecnico.trim().toUpperCase(),
        correo: correo.trim().toLowerCase(),
        password: password.trim(),
        rol: 'TECNICO'
      })

      await cargarTecnicos()
      
      const mensaje = `Técnico ${res.tecnico.nombre_completo} guardado en la base de datos. Se envió el código de 6 dígitos a ${res.tecnico.correo}.`

      setExitoMsg(mensaje)
      setNombreCompleto('')
      setFichaTecnico('')
      setCorreo('')
      setPassword('')
      setTimeout(() => {
        setModalAbierto(false)
        setExitoMsg(null)
      }, 2500)
    } catch (err: unknown) {
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo crear la cuenta del técnico.'))
    } finally {
      setGuardando(false)
    }
  }

  const tecnicosFiltrados = tecnicos.filter(t => {
    const txt = filtroTexto.toLowerCase().trim()
    return (
      !txt ||
      t.nombre_completo.toLowerCase().includes(txt) ||
      (t.ficha_tecnico && t.ficha_tecnico.toLowerCase().includes(txt)) ||
      t.rol.toLowerCase().includes(txt)
    )
  })

  return (
    <div className="space-y-6">

      {/* Cabecera del Módulo */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-mono text-slate-500 mb-1">
            <ShieldCheck className="w-4 h-4 text-red-600" />
            <span className="font-bold text-slate-800 tracking-wider uppercase">Seguridad y Control de Acceso</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Gestión de Cuentas y Técnicos de Soporte
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Administre operadores TI. Los técnicos nuevos confirman un código de 6 dígitos enviado a su correo para quedar oficialmente registrados en la base de datos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalAbierto(true)}
          className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-red-700/20 transition-all cursor-pointer self-start sm:self-auto active:scale-95"
        >
          <UserPlus className="w-4 h-4" />
          <span>Nuevo Técnico</span>
        </button>
      </div>

      {/* Notificación Flotante de Acciones */}
      {notificacionAccion && (
        <div className="p-3.5 rounded-lg bg-slate-900 text-white text-xs font-medium flex items-center justify-between shadow-lg border border-slate-700 animate-fadeIn">
          <div className="flex items-center space-x-2.5">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{notificacionAccion}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotificacionAccion(null)}
            className="text-slate-400 hover:text-white ml-3 text-xs"
          >
            ✕
          </button>
        </div>
      )}

      {/* Barra de Filtro */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={filtroTexto}
            onChange={(e) => setFiltroTexto(e.target.value)}
            placeholder="Buscar técnico por nombre, ficha o rol..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
          />
        </div>

        <div className="text-xs font-mono text-slate-500">
          <span>Total Técnicos: <strong>{tecnicosFiltrados.length}</strong></span>
        </div>
      </div>

      {/* Tabla de Técnicos */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase text-[11px] tracking-wider">
              <tr>
                <th scope="col" className="py-3 px-4">Técnico / Operador</th>
                <th scope="col" className="py-3 px-4">Ficha Nómina</th>
                <th scope="col" className="py-3 px-4">Rol</th>
                <th scope="col" className="py-3 px-4">Estado Operativo</th>
                <th scope="col" className="py-3 px-4 text-right">Baja A Usuario</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-normal">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500 font-medium">
                    Cargando cuentas de técnicos...
                  </td>
                </tr>
              ) : tecnicosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500 font-medium">
                    No se encontraron técnicos registrados con ese criterio.
                  </td>
                </tr>
              ) : (
                tecnicosFiltrados.map((tec) => (
                <tr key={tec.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-bold flex items-center justify-center text-xs">
                        {tec.nombre_completo.charAt(0)}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900">{tec.nombre_completo}</p>
                        <p className="text-[11px] text-slate-400 font-mono">{tec.correo}</p>
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded text-xs">
                      {tec.ficha_tecnico || 'Sin Ficha'}
                    </span>
                  </td>

                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded text-xs font-semibold font-mono ${
                      tec.rol === 'SUPERVISOR'
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}>
                      <Shield className="w-3 h-3" />
                      <span>{tec.rol}</span>
                    </span>
                  </td>

                  {/* Estado Operativo Habilitado / Deshabilitado */}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {tec.activo ? (
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>Activo (Habilitado)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                        <span>Inactivo (Deshabilitado)</span>
                      </span>
                    )}
                  </td>

                  {/* Acción Baja Lógica */}
                  <td className="py-3.5 px-4 whitespace-nowrap text-right">
                    <button
                      type="button"
                      onClick={() => toggleEstadoTecnico(tec.id, tec.activo)}
                      className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        tec.activo
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {tec.activo ? (
                        <>
                          <XCircle className="w-3.5 h-3.5 text-amber-600" />
                          <span>Desactivar Cuenta</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Activar Cuenta</span>
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </div>

      {/* =========================================================
          MODAL: NUEVO TÉCNICO
          ========================================================= */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all">
            <div className="bg-red-600 px-6 py-4 flex items-center justify-between text-white">
              <div className="flex items-center space-x-2">
                <UserPlus className="w-5 h-5" />
                <h3 className="font-bold text-base">Registrar Nuevo Técnico</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="text-red-100 hover:text-white p-1 rounded-lg hover:bg-red-700 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCrearTecnico} className="p-6 space-y-4">
              {/* Nota Informativa sobre el Código de Confirmación */}
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start space-x-2">
                <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Confirmación Oficial de Registro</p>
                  <p className="text-[11px] text-blue-700 mt-0.5">
                    Al crear el técnico, se despachará un código de 6 dígitos a su correo institucional. El técnico lo ingresará en su primer acceso para oficializar su registro en la base de datos.
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {exitoMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{exitoMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Nombre Completo <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={nombreCompleto}
                    onChange={(e) => setNombreCompleto(e.target.value)}
                    placeholder="Nombre y apellido completo"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Ficha de Nómina <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <Hash className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={fichaTecnico}
                    onChange={(e) => setFichaTecnico(e.target.value.toUpperCase())}
                    placeholder="Número de ficha"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-mono uppercase focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Correo Electrónico <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    placeholder="Correo donde recibirá el código de 6 dígitos"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Contraseña Inicial de Acceso <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type={mostrarPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full pl-9 pr-10 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarPassword((v) => !v)}
                    aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  >
                    {mostrarPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  El rol asignado será automáticamente <strong>TECNICO</strong>.
                </span>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  {guardando ? 'Guardando y despachando código...' : 'Crear Técnico'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  )
}
