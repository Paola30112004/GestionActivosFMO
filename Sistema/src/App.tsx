import { useState, useEffect } from 'react'
import { InicioSesion } from './components/InicioSesion'
import { PortalSupervisor } from './components/supervisor/PortalSupervisor'
import { PortalTecnico } from './components/tecnico/PortalTecnico'
import { supabase } from './lib/supabase'

export interface UsuarioSesion {
  id?: string
  nombre_completo: string
  ficha_tecnico: string
  rol: 'SUPERVISOR' | 'TECNICO'
}

const STORAGE_USER_KEY = 'fmo_usuario_activo'

export default function App() {
  const [usuarioAutenticado, setUsuarioAutenticado] = useState<UsuarioSesion | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_USER_KEY)
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })

  // Sincronizar con Supabase Auth si existe sesión activa
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        // Consultar rol en perfiles_usuarios
        supabase
          .from('perfiles_usuarios')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle()
          .then(({ data: perfil }) => {
            if (perfil && perfil.activo === false) {
              supabase.auth.signOut().catch(() => {})
              localStorage.removeItem(STORAGE_USER_KEY)
              setUsuarioAutenticado(null)
              return
            }
            const rolFinal = perfil?.rol === 'TECNICO' ? 'TECNICO' : 'SUPERVISOR'
            const usr: UsuarioSesion = {
              id: session.user.id,
              nombre_completo: perfil?.nombre_completo || session.user.user_metadata?.nombre_completo || (rolFinal === 'SUPERVISOR' ? 'Administrador' : 'Analista Técnico'),
              ficha_tecnico: perfil?.ficha_tecnico || session.user.user_metadata?.ficha_tecnico || (rolFinal === 'SUPERVISOR' ? 'FMO-ADMIN' : 'TEC-CAMPO'),
              rol: rolFinal
            }
            setUsuarioAutenticado(usr)
            localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(usr))
          })
      }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        // Solo limpiar si no hay usuario en sesión
        if (!localStorage.getItem(STORAGE_USER_KEY)) {
          setUsuarioAutenticado(null)
        }
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  const handleCerrarSesion = async () => {
    try {
      await supabase.auth.signOut()
    } catch {}
    localStorage.removeItem(STORAGE_USER_KEY)
    setUsuarioAutenticado(null)
  }

  // 1. Pantalla de Acceso si no está autenticado
  if (!usuarioAutenticado) {
    return (
      <InicioSesion
        onLoginExitoso={(credenciales: { id?: string; identificador: string; rol: string; nombre_completo?: string }) => {
          const esTecnico = credenciales.rol === 'TECNICO'
          const nuevoUsuario: UsuarioSesion = {
            id: credenciales.id,
            nombre_completo: credenciales.nombre_completo || (esTecnico ? 'Analista Técnico TI' : 'Administrador'),
            ficha_tecnico: credenciales.identificador,
            rol: esTecnico ? 'TECNICO' : 'SUPERVISOR'
          }
          setUsuarioAutenticado(nuevoUsuario)
          localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(nuevoUsuario))
        }}
      />
    )
  }

  // 2. Si el rol es TÉCNICO -> Portal de Operaciones de Campo
  if (usuarioAutenticado.rol === 'TECNICO') {
    return (
      <PortalTecnico
        usuario={usuarioAutenticado}
        onCerrarSesion={handleCerrarSesion}
      />
    )
  }

  // 3. Si el rol es SUPERVISOR -> Portal de Supervisión Integral
  return (
    <PortalSupervisor
      usuario={usuarioAutenticado}
      onCerrarSesion={handleCerrarSesion}
    />
  )
}
