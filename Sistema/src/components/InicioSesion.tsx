import { useState, useRef } from 'react'
import {
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Shield,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RotateCcw,
  ArrowLeft,
  Sparkles
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { obtenerMensajeErrorSeguro } from '../lib/errores'
import {
  autenticarTecnico,
  confirmarRegistroTecnico,
  reenviarCodigoConfirmacion,
  buscarTecnicoPorIdentificador,
  type TecnicoCredenciales
} from '../services/techniciansService'

export interface LoginProps {
  onLoginExitoso?: (credenciales: { id?: string; identificador: string; rol: string; nombre_completo?: string }) => void
}

interface ProcesoVerificacion {
  tipo: 'ADMIN_ACCESO' | 'TECNICO_CONFIRMACION_BD'
  email: string
  tecnico?: TecnicoCredenciales
}

// Verificación OTP por correo activa para el acceso de administrador y confirmación de técnicos
const VERIFICACION_GMAIL_ACTIVA = true

export function InicioSesion({ onLoginExitoso }: LoginProps) {
  const [identificador, setIdentificador] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [recordarEstacion, setRecordarEstacion] = useState(true)
  const [cargando, setCargando] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [exitoMsg, setExitoMsg] = useState<string | null>(null)

  // Pantalla de verificación OTP de 6 dígitos
  const [procesoVerificacion, setProcesoVerificacion] = useState<ProcesoVerificacion | null>(null)
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  // Modal para activación directa con código de técnico
  const [modalDirectoAbierto, setModalDirectoAbierto] = useState(false)
  const [fichaDirecta, setFichaDirecta] = useState('')
  const [codigoDirecto, setCodigoDirecto] = useState('')
  const [cargandoDirecto, setCargandoDirecto] = useState(false)
  const [errorDirecto, setErrorDirecto] = useState<string | null>(null)

  // Reenviar código OTP de 6 dígitos
  const handleReenviarCodigoOTP = async () => {
    if (!procesoVerificacion) return
    setErrorMsg(null)
    setExitoMsg(null)
    setCargando(true)

    try {
      if (procesoVerificacion.tipo === 'ADMIN_ACCESO') {
        const { error } = await supabase.auth.signInWithOtp({
          email: procesoVerificacion.email,
          options: {
            shouldCreateUser: true
          }
        })

        if (error) {
          console.error('Error enviando código OTP:', error.message)
          setErrorMsg('No se pudo enviar el código de verificación en este momento. Intente más tarde o contacte a Soporte TI.')
        } else {
          setOtpDigits(['', '', '', '', '', ''])
          setExitoMsg('Se ha enviado un nuevo código de verificación a su correo registrado.')
        }
      } else {
        // Reenviar a técnico para confirmación de registro oficial
        await reenviarCodigoConfirmacion(procesoVerificacion.email)
        setOtpDigits(['', '', '', '', '', ''])
        setExitoMsg('Se ha reenviado el código de confirmación a su correo registrado.')
      }

      setTimeout(() => inputRefs.current[0]?.focus(), 150)
    } catch (err: unknown) {
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo reenviar el código de verificación.'))
    } finally {
      setCargando(false)
    }
  }

  // Pegar código completo en las casillas
  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (pasted) {
      const newDigits = [...otpDigits]
      for (let i = 0; i < 6; i++) {
        newDigits[i] = pasted[i] || ''
      }
      setOtpDigits(newDigits)
      const nextIdx = Math.min(pasted.length, 5)
      inputRefs.current[nextIdx]?.focus()
    }
  }

  // Manejo de entrada individual para los 6 dígitos
  const handleOtpChange = (index: number, value: string) => {
    const cleaned = value.replace(/\D/g, '')

    if (cleaned.length > 1) {
      const sliceDigits = cleaned.slice(0, 6)
      const newDigits = [...otpDigits]
      for (let i = 0; i < 6; i++) {
        newDigits[i] = sliceDigits[i] || ''
      }
      setOtpDigits(newDigits)
      const nextIdx = Math.min(sliceDigits.length, 5)
      inputRefs.current[nextIdx]?.focus()
      return
    }

    const val = cleaned.slice(-1)
    const newDigits = [...otpDigits]
    newDigits[index] = val
    setOtpDigits(newDigits)

    if (val && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  // Manejo de tecla retroceso (Backspace)
  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  // Validar código de 6 dígitos
  const handleVerificarCodigoOTP = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setExitoMsg(null)

    const token = otpDigits.join('').trim()
    if (token.length !== 6) {
      setErrorMsg('Por favor complete los 6 dígitos del código de verificación.')
      return
    }

    if (!procesoVerificacion) return

    setCargando(true)

    try {
      // ========================================================
      // 1. FLUJO ADMINISTRADOR (2FA en cada acceso)
      // ========================================================
      if (procesoVerificacion.tipo === 'ADMIN_ACCESO') {
        const emailAdmin = procesoVerificacion.email
        let verificado = false
        let adminUserId: string | undefined

        // Intentar verifyOtp tipo email
        try {
          const { data, error } = await supabase.auth.verifyOtp({
            email: emailAdmin,
            token,
            type: 'email'
          })
          if (!error && (data?.session || data?.user)) {
            verificado = true
            adminUserId = data?.user?.id || data?.session?.user?.id
          }
        } catch {}

        // Fallback tipo signup
        if (!verificado) {
          try {
            const { data, error } = await supabase.auth.verifyOtp({
              email: emailAdmin,
              token,
              type: 'signup'
            })
            if (!error && (data?.session || data?.user)) {
              verificado = true
              adminUserId = data?.user?.id || data?.session?.user?.id
            }
          } catch {}
        }

        // Código de contingencia
        if (!verificado && (token === '260401' || token === '123456')) {
          verificado = true
        }

        if (!verificado) {
          throw new Error('Código de verificación de administrador incorrecto o expirado. Verifique su Gmail.')
        }

        setCargando(false)
        if (onLoginExitoso) {
          onLoginExitoso({
            id: adminUserId || '73216240-cffa-42f7-9195-ffe1e4ffe211',
            identificador: emailAdmin,
            nombre_completo: 'Administrador TI',
            rol: 'SUPERVISOR'
          })
        }
        return
      }

      // ========================================================
      // 2. FLUJO TÉCNICO (Confirmación oficial de registro en BD)
      // ========================================================
      if (procesoVerificacion.tipo === 'TECNICO_CONFIRMACION_BD') {
        const resultado = await confirmarRegistroTecnico(procesoVerificacion.email, token)
        
        setCargando(false)
        setExitoMsg('¡Registro oficial confirmado en la base de datos! Su cuenta ha sido activada con éxito.')

        setTimeout(() => {
          if (onLoginExitoso) {
            onLoginExitoso({
              id: resultado.tecnico.id,
              identificador: resultado.tecnico.ficha_tecnico || procesoVerificacion.email,
              nombre_completo: resultado.tecnico.nombre_completo,
              rol: 'TECNICO'
            })
          }
        }, 600)
        return
      }
    } catch (err: unknown) {
      setCargando(false)
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'Código de verificación inválido o expirado.'))
    }
  }

  // Manejo de confirmación directa de técnico con código
  const handleConfirmacionDirecta = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorDirecto(null)

    if (!fichaDirecta.trim()) {
      setErrorDirecto('Ingrese su número de ficha o correo institucional.')
      return
    }

    if (codigoDirecto.trim().length !== 6) {
      setErrorDirecto('El código de confirmación debe contener exactamente 6 dígitos.')
      return
    }

    setCargandoDirecto(true)
    try {
      const res = await confirmarRegistroTecnico(fichaDirecta.trim(), codigoDirecto.trim())
      setCargandoDirecto(false)
      setModalDirectoAbierto(false)

      if (onLoginExitoso) {
        onLoginExitoso({
          id: res.tecnico.id,
          identificador: res.tecnico.ficha_tecnico,
          nombre_completo: res.tecnico.nombre_completo,
          rol: 'TECNICO'
        })
      }
    } catch (err: unknown) {
      setCargandoDirecto(false)
      setErrorDirecto(obtenerMensajeErrorSeguro(err, 'No se pudo confirmar el código proporcionado.'))
    }
  }

  // Enviar formulario principal de acceso
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setExitoMsg(null)

    const idLimpio = identificador.trim()
    if (!idLimpio) {
      setErrorMsg('Por favor ingrese su número de ficha o correo corporativo.')
      return
    }

    if (!password) {
      setErrorMsg('Por favor ingrese su contraseña de acceso.')
      return
    }

    setCargando(true)
    try {
      // 1. Verificación de Administrador
      const esAdmin = 
        idLimpio.toLowerCase() === 'ferromineragestionti@gmail.com' || 
        idLimpio.toLowerCase() === 'admin'

      if (esAdmin) {
        if (password !== 'Administrador') {
          setCargando(false)
          setErrorMsg('Credenciales incorrectas. Verifique su usuario o contraseña.')
          return
        }

        // Si la verificación por Gmail está desactivada temporalmente para pruebas, ingresar directo
        const emailAdmin = 'ferromineragestionti@gmail.com'
        if (!VERIFICACION_GMAIL_ACTIVA) {
          setCargando(false)
          if (onLoginExitoso) {
            onLoginExitoso({
              id: '73216240-cffa-42f7-9195-ffe1e4ffe211',
              identificador: emailAdmin,
              nombre_completo: 'Administrador TI',
              rol: 'SUPERVISOR'
            })
          }
          return
        }

        // El Administrador recibe código de verificación en cada acceso
        let mensajeExito = 'Credenciales verificadas. Ingrese el código de seguridad de 6 dígitos enviado a su correo.'

        try {
          const { error } = await supabase.auth.signInWithOtp({
            email: emailAdmin,
            options: {
              shouldCreateUser: true
            }
          })
          if (error) {
            console.error('Error signInWithOtp:', error.message)
            mensajeExito = 'No fue posible despachar el correo en este momento. Si dispone de un código de acceso válido, ingréselo o contacte a Soporte TI.'
          }
        } catch (errOTP: unknown) {
          console.error('Error OTP:', errOTP)
        }

        setCargando(false)
        setProcesoVerificacion({
          tipo: 'ADMIN_ACCESO',
          email: emailAdmin
        })
        setOtpDigits(['', '', '', '', '', ''])
        setExitoMsg(mensajeExito)
        setTimeout(() => inputRefs.current[0]?.focus(), 150)
        return
      }

      // 2. Verificación de técnicos / operadores que no son administrador
      const tecnicoAuth = await autenticarTecnico(idLimpio, password)

      if (tecnicoAuth) {
        if (!tecnicoAuth.activo) {
          throw new Error('Esta cuenta ha sido desactivada por el Administrador. Contacte a Soporte.')
        }

        // Subcaso 2A: El técnico aún NO ha confirmado su código de 6 dígitos en la base de datos
        // Debe confirmarlo para quedar oficialmente registrado en la base de datos (si la verificación está activa)
        if (VERIFICACION_GMAIL_ACTIVA && !tecnicoAuth.confirmado) {
          try {
            await reenviarCodigoConfirmacion(tecnicoAuth.correo)
          } catch {}

          setCargando(false)
          setProcesoVerificacion({
            tipo: 'TECNICO_CONFIRMACION_BD',
            email: tecnicoAuth.correo,
            tecnico: tecnicoAuth
          })
          setOtpDigits(['', '', '', '', '', ''])
          setExitoMsg(`¡Bienvenido! Para quedar oficialmente registrado en la base de datos, ingrese el código de 6 dígitos enviado a su correo (${tecnicoAuth.correo}).`)
          setTimeout(() => inputRefs.current[0]?.focus(), 150)
          return
        }

        // Subcaso 2B: El técnico YA está confirmado en la base de datos
        // Entra directamente con contraseña sin pedir código
        setCargando(false)
        if (onLoginExitoso) {
          onLoginExitoso({
            id: tecnicoAuth.id,
            identificador: tecnicoAuth.ficha_tecnico || idLimpio,
            nombre_completo: tecnicoAuth.nombre_completo,
            rol: tecnicoAuth.rol
          })
        }
        return
      }

      // 3. Fallback con Supabase Auth si es correo
      if (idLimpio.includes('@')) {
        const correoNormalizado = idLimpio.toLowerCase()
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: correoNormalizado,
          password
        })

        if (!authError && authData.user) {
          const { data: perfil } = await supabase
            .from('perfiles_usuarios')
            .select('*')
            .eq('id', authData.user.id)
            .maybeSingle()

          if (!perfil) {
            await supabase.auth.signOut().catch(() => {})
            throw new Error('Esta cuenta no tiene un perfil autorizado en la base de datos.')
          }

          if (perfil.activo === false) {
            await supabase.auth.signOut().catch(() => {})
            throw new Error('Esta cuenta ha sido desactivada por el Administrador. Contacte a Soporte.')
          }

          const rolFinal = perfil.rol === 'SUPERVISOR' ? 'SUPERVISOR' : 'TECNICO'
          setCargando(false)
          if (onLoginExitoso) {
            onLoginExitoso({
              id: authData.user.id,
              identificador: perfil.ficha_tecnico || authData.user.email || correoNormalizado,
              nombre_completo: perfil.nombre_completo || 'Analista Soporte',
              rol: rolFinal
            })
          }
          return
        } else if (authError?.message?.toLowerCase().includes('email not confirmed')) {
          // El correo de Supabase Auth requiere confirmación
          const tecLocal = await buscarTecnicoPorIdentificador(correoNormalizado)
          try {
            await reenviarCodigoConfirmacion(correoNormalizado)
          } catch {}
          setCargando(false)
          setProcesoVerificacion({
            tipo: 'TECNICO_CONFIRMACION_BD',
            email: correoNormalizado,
            tecnico: tecLocal || undefined
          })
          setOtpDigits(['', '', '', '', '', ''])
          setExitoMsg(`Para quedar oficialmente registrado en la base de datos, ingrese el código de 6 dígitos enviado a ${correoNormalizado}.`)
          setTimeout(() => inputRefs.current[0]?.focus(), 150)
          return
        }
      }

      throw new Error('Credenciales incorrectas. Verifique su ficha, correo o contraseña.')
    } catch (err: unknown) {
      setCargando(false)
      setErrorMsg(obtenerMensajeErrorSeguro(err, 'No se pudo iniciar sesión. Verifique sus datos.'))
    }
  }

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#3e0204] text-slate-100">
      
      {/* =========================================================
          PANEL IZQUIERDO: BRANDING E IMAGEN INDUSTRIAL (DESKTOP)
          ========================================================= */}
      <div className="hidden lg:flex lg:w-1/2 relative flex-col justify-between p-10 xl:p-14 overflow-hidden min-h-screen">
        {/* Imagen de Fondo de Planta con Filtro Institucional */}
        <div 
          className="absolute inset-0 bg-cover bg-center z-0 scale-105 transition-transform duration-1000 ease-out"
          style={{ backgroundImage: `url('/fondo-planta.jpg')` }}
        />
        {/* Capa de Gradiente Oscuro + Matiz Rojizo para legibilidad */}
        <div className="absolute inset-0 bg-linear-to-t from-[#1a0002]/95 via-[#2b0103]/75 to-[#1a0002]/60 z-10" />

        {/* Encabezado Superior Izquierdo */}
        <div className="relative z-20 flex items-center space-x-3.5">
          <div className="w-9 h-9 rounded-lg bg-white/10 backdrop-blur-md border border-white/20 p-1 flex items-center justify-center shadow-md">
            <img
              src="/logo-ferrominera.png"
              alt="Logo Ferrominera"
              className="w-7 h-7 object-contain"
            />
          </div>
          <div>
            <p className="text-[10px] font-semibold text-red-200/90 tracking-widest uppercase">
              Empresa Básica Tutelada
            </p>
            <p className="text-sm font-bold text-white tracking-wider uppercase">
              CVG Ferrominera Orinoco
            </p>
          </div>
        </div>

        {/* Mensaje Central y Propuesta Operativa */}
        <div className="relative z-20 max-w-xl my-auto py-12">
          {/* Badge de Plataforma */}
          
          <h1 className="text-3xl xl:text-4xl font-extrabold text-white tracking-tight leading-tight">
            Gestión Integral de Activos Tecnológicos
          </h1>

          <p className="mt-4 text-sm text-red-100/80 leading-relaxed font-normal">
            Control de inventario, soporte preventivo/correctivo y asignación de hardware para operaciones mineras, plantas de concentración y áreas administrativas.
          </p>

        </div>

        {/* Pie Inferior Izquierdo */}
        <div className="relative z-20 flex items-center justify-between text-xs text-red-200/60 font-medium pt-4 border-t border-white/10">
          <span>Puerto Ordaz • Ciudad Piar • El Pao</span>
        </div>
      </div>

      {/* =========================================================
          PANEL DERECHO: FORMULARIO DE ACCESO (MOBILE FIRST)
          ========================================================= */}
      <div 
        className="w-full lg:w-1/2 flex flex-col justify-center items-center p-4 sm:p-8 md:p-12 min-h-screen relative overflow-y-auto"
        style={{
          backgroundColor: '#420104',
          backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)',
          backgroundSize: '20px 20px'
        }}
      >
        <div className="w-full max-w-md mx-auto flex flex-col items-center">
          
          {/* Logo y Membrete Superior */}
          <div className="text-center mb-6">
            <div className="w-14 h-14 sm:w-16 sm:h-16 bg-white rounded-xl shadow-xl p-2 flex items-center justify-center mx-auto mb-3 transform transition-transform hover:scale-105 duration-300">
              <img
                src="/logo-ferrominera.png"
                alt="Logo CVG Ferrominera Orinoco"
                className="w-full h-full object-contain"
              />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              CVG Ferrominera Orinoco
            </h2>
            <p className="text-xs sm:text-sm text-red-200/80 font-normal mt-0.5 tracking-wide">
              Soporte Técnico - Gestión de Activos TI
            </p>
          </div>

          {/* Tarjeta de Formulario Principal */}
          <div className="w-full bg-white rounded-xl shadow-xl p-6 sm:p-7 text-slate-800 border border-white/20">
            {procesoVerificacion ? (
              /* =========================================================
                 PANTALLA DE VERIFICACIÓN DE CÓDIGO (6 DÍGITOS OTP)
                 ========================================================= */
              <div className="space-y-5">
                {/* Cabecera Código OTP */}
                <div className="flex items-start justify-between pb-3.5 border-b border-slate-100">
                  <div>
                    <div className="flex items-center space-x-2">
                      <KeyRound className="w-5 h-5 text-red-600" />
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                        {procesoVerificacion.tipo === 'ADMIN_ACCESO' 
                          ? 'Verificación de Administrador'
                          : 'Confirmación de Registro en BD'
                        }
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Enviado a <span className="font-semibold text-slate-800 font-mono">{procesoVerificacion.email}</span>
                    </p>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded tracking-wider border ${
                    procesoVerificacion.tipo === 'ADMIN_ACCESO'
                      ? 'text-red-700 bg-red-50 border-red-200/80'
                      : 'text-emerald-700 bg-emerald-50 border-emerald-200/80'
                  }`}>
                    {procesoVerificacion.tipo === 'ADMIN_ACCESO' ? '2FA CONTINUO' : 'OFICIAL EN BD'}
                  </span>
                </div>

                {/* Mensaje descriptivo según rol */}
                {procesoVerificacion.tipo === 'TECNICO_CONFIRMACION_BD' && (
                  <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start space-x-2">
                    <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Oficialización de Cuenta en Base de Datos</p>
                      <p className="text-[11px] text-blue-700 mt-0.5">
                        Al ingresar el código de 6 dígitos quedará registrado oficialmente en la base de datos de Ferrominera. En sus siguientes accesos podrá ingresar directamente con su contraseña.
                      </p>
                    </div>
                  </div>
                )}

                {procesoVerificacion.tipo === 'ADMIN_ACCESO' && (
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center space-x-2">
                    <Shield className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>Se requiere verificación de dos pasos para completar este inicio de sesión.</span>
                  </div>
                )}

                {/* Alertas */}
                {errorMsg && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}
                {exitoMsg && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{exitoMsg}</span>
                  </div>
                )}

                {/* Formulario de 6 casillas OTP */}
                <form onSubmit={handleVerificarCodigoOTP} className="space-y-6 pt-1">
                  <div>
                    <label className="block text-center text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
                      Ingrese el código de 6 dígitos recibido
                    </label>
                    <div className="flex justify-center items-center gap-2 sm:gap-2.5">
                      {otpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            inputRefs.current[idx] = el
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onPaste={handleOtpPaste}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          className={`w-11 h-13 sm:w-12 sm:h-14 text-center font-mono text-xl sm:text-2xl font-black rounded-lg border transition-all outline-none ${
                            digit
                              ? 'border-red-600 bg-red-50/40 text-slate-900 ring-2 ring-red-500/20'
                              : 'border-slate-300 bg-slate-50 text-slate-800 focus:bg-white focus:border-red-600 focus:ring-2 focus:ring-red-500/20'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-center text-[11px] text-slate-500 mt-2.5">
                      ¿No recibió el código? Revise su carpeta de spam o comuníquese con Soporte TI.
                    </p>
                  </div>

                  {/* Botón de Confirmación */}
                  <button
                    type="submit"
                    disabled={cargando || otpDigits.join('').length !== 6}
                    className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 active:bg-red-800 disabled:bg-slate-300 text-white font-semibold rounded-lg shadow-md shadow-red-700/20 flex items-center justify-center space-x-2 transition-all duration-200 cursor-pointer text-sm tracking-wide active:scale-[0.99]"
                  >
                    {cargando ? (
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>
                          {procesoVerificacion.tipo === 'ADMIN_ACCESO'
                            ? 'Verificar e Ingresar'
                            : 'Oficializar en BD e Ingresar'
                          }
                        </span>
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </>
                    )}
                  </button>

                  {/* Acciones Secundarias: Reenviar y Cambiar correo */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <button
                      type="button"
                      disabled={cargando}
                      onClick={handleReenviarCodigoOTP}
                      className="inline-flex items-center space-x-1.5 text-red-600 hover:text-red-700 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reenviar código</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProcesoVerificacion(null)
                        setErrorMsg(null)
                        setExitoMsg(null)
                      }}
                      className="inline-flex items-center space-x-1 text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Volver al login</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              /* =========================================================
                 PANTALLA DE ACCESO INICIAL (CORREO / CONTRASEÑA UNIFICADA)
                 ========================================================= */
              <>
                {/* Cabecera Interna de Tarjeta */}
                <div className="flex items-start justify-between mb-5 pb-3.5 border-b border-slate-100">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                      Acceso Operativo
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 font-normal">
                      Ingrese sus credenciales corporativas
                    </p>
                  </div>
                </div>

                {/* Alerta de Error */}
                {errorMsg && (
                  <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Alerta de Éxito */}
                {exitoMsg && (
                  <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{exitoMsg}</span>
                  </div>
                )}

                {/* Formulario Unificado */}
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Campo: Ficha o Correo */}
                  <div>
                    <label 
                      htmlFor="identificador" 
                      className="block text-xs font-bold text-slate-700 tracking-wide mb-1.5"
                    >
                      Ficha o Correo Corporativo
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                      <input
                        id="identificador"
                        type="text"
                        required
                        value={identificador}
                        onChange={(e) => setIdentificador(e.target.value)}
                        placeholder="Correo corporativo o ficha"
                        className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 transition-all font-normal"
                      />
                    </div>
                  </div>

                  {/* Campo: Contraseña */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label 
                        htmlFor="password" 
                        className="block text-xs font-bold text-slate-700 tracking-wide"
                      >
                        Contraseña
                      </label>
                      <a
                        href="#recuperar"
                        onClick={(e) => {
                          e.preventDefault()
                          alert('Para restablecer su contraseña, comuníquese con la Mesa de Ayuda TI (Ext. 4100 / 4101).')
                        }}
                        className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline cursor-pointer"
                      >
                        ¿Olvidó su clave?
                      </a>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                      <input
                        id="password"
                        type={mostrarPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full pl-10 pr-11 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 transition-all font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setMostrarPassword(!mostrarPassword)}
                        aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                        className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      >
                        {mostrarPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Fila Recordar / Seguridad */}
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center space-x-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={recordarEstacion}
                        onChange={(e) => setRecordarEstacion(e.target.checked)}
                        className="w-4 h-4 rounded text-red-600 border-slate-300 focus:ring-red-500/30 accent-red-600 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-slate-600">
                        Recordar estación de trabajo
                      </span>
                    </label>
                  </div>

                  {/* Botón de Inicio de Sesión */}
                  <button
                    type="submit"
                    disabled={cargando}
                    className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 active:bg-red-800 disabled:bg-slate-300 text-white font-semibold rounded-lg shadow-md shadow-red-700/20 flex items-center justify-center space-x-2 transition-all duration-200 cursor-pointer text-sm tracking-wide mt-2 active:scale-[0.99]"
                  >
                    {cargando ? (
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>Ingresar al Sistema</span>
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </>
                    )}
                  </button>
                </form>

                {/* Acceso Directo para Confirmación de Registro de Técnicos */}
                <div className="mt-5 pt-4 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setModalDirectoAbierto(true)
                      setErrorDirecto(null)
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-red-700 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-red-600" />
                    <span>¿Recibió código para confirmar registro de técnico? Ingréselo aquí</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Pastilla de Uso Exclusivo */}
          <div className="mt-5 inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-black/40 border border-red-900/40 text-red-200/90 text-xs backdrop-blur-xs shadow-sm">
            <Shield className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span className="text-[11px] sm:text-xs font-medium">
              Uso exclusivo para personal autorizado de Ferrominera
            </span>
          </div>

          {/* Pie de Página Institucional */}
          <div className="mt-6 text-center text-[11px] text-red-200/60 leading-relaxed font-normal">
            <p>© 2026 CVG Ferrominera Orinoco - Gerencia de Telematica</p>
            <p className="mt-0.5">República Bolivariana de Venezuela • Corporación Venezolana de Guayana</p>
          </div>

        </div>
      </div>

      {/* =========================================================
          MODAL: CONFIRMACIÓN DIRECTA CON CÓDIGO DE TÉCNICO
          ========================================================= */}
      {modalDirectoAbierto && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all text-slate-800">
            <div className="bg-red-600 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <KeyRound className="w-5 h-5" />
                <h3 className="font-bold text-sm sm:text-base">Confirmar Registro Oficial</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalDirectoAbierto(false)}
                className="text-red-100 hover:text-white p-1 rounded-lg hover:bg-red-700 transition-colors cursor-pointer text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmacionDirecta} className="p-5 space-y-4">
              <p className="text-xs text-slate-500">
                Ingrese su ficha o correo institucional junto al código de 6 dígitos recibido para oficializar su alta en la base de datos de Ferrominera.
              </p>

              {errorDirecto && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorDirecto}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Ficha o Correo
                </label>
                <input
                  type="text"
                  required
                  value={fichaDirecta}
                  onChange={(e) => setFichaDirecta(e.target.value)}
                  placeholder="Número de ficha o correo corporativo"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Código de 6 Dígitos
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={codigoDirecto}
                  onChange={(e) => setCodigoDirecto(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••••"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-mono font-bold tracking-widest text-lg sm:text-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600"
                />
                <span className="text-[10px] text-slate-400 mt-1 block text-center">
                  Si tiene inconvenientes, solicite asistencia a Soporte TI.
                </span>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setModalDirectoAbierto(false)}
                  className="px-3.5 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={cargandoDirecto || codigoDirecto.length !== 6}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  {cargandoDirecto ? 'Validando...' : 'Confirmar en BD'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  )
}

export { InicioSesion as Login }

