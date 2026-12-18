import { supabase } from '../lib/supabase'
import { createClient } from '@supabase/supabase-js'
import type { RolUsuario } from '../types/database'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://qfxlzipilsacyovpcbpc.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

// Cliente secundario con persistSession: false para no sobreescribir la sesión del supervisor al registrar técnicos
const authAdminClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false }
})

export interface TecnicoCredenciales {
  id: string
  nombre_completo: string
  ficha_tecnico: string
  correo: string
  password?: string
  rol: RolUsuario
  activo: boolean
  confirmado: boolean // true = verificado oficialmente en BD; false = requiere confirmar código de 6 dígitos
  created_at: string
}

const STORAGE_KEY = 'fmo_perfiles_tecnicos'

/**
 * Obtener todos los técnicos directamente desde Supabase (perfiles_usuarios)
 * enriquecidos con metadatos locales de correo/confirmación si existen.
 */
export async function listarTecnicos(): Promise<TecnicoCredenciales[]> {
  const guardadosRaw = localStorage.getItem(STORAGE_KEY)
  const listaLocal: TecnicoCredenciales[] = guardadosRaw ? JSON.parse(guardadosRaw) : []

  const localPorId = new Map<string, TecnicoCredenciales>()
  const localPorFicha = new Map<string, TecnicoCredenciales>()
  for (const t of listaLocal) {
    if (t.id) localPorId.set(t.id, t)
    if (t.ficha_tecnico) localPorFicha.set(t.ficha_tecnico.toUpperCase(), t)
  }

  const { data: remotos, error } = await supabase
    .from('perfiles_usuarios')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error consultando perfiles_usuarios en Supabase:', error.message)
    throw error
  }

  const perfilesReales: TecnicoCredenciales[] = (remotos || []).map((r: any) => {
    const fichaLimpia = r.ficha_tecnico ? String(r.ficha_tecnico).trim() : ''
    const previo = localPorId.get(r.id) || (fichaLimpia ? localPorFicha.get(fichaLimpia.toUpperCase()) : undefined)
    const nombreRaw = String(r.nombre_completo || '').trim()
    const nombreFinal =
      nombreRaw.toLowerCase() === 'ferromineragestionti@gmail.com'
        ? 'Administrador'
        : (nombreRaw || 'Usuario TI')

    const correoFinal =
      previo?.correo ||
      (nombreRaw.includes('@')
        ? nombreRaw
        : fichaLimpia
          ? `${fichaLimpia.toLowerCase()}@ferrominera.com`
          : 'soporte.ti@ferrominera.com')

    return {
      id: r.id,
      nombre_completo: nombreFinal,
      ficha_tecnico: fichaLimpia || (r.rol === 'SUPERVISOR' ? 'FMO-ADMIN' : 'SIN-FICHA'),
      correo: correoFinal,
      password: previo?.password || 'Administrador',
      rol: (r.rol as RolUsuario) || 'TECNICO',
      activo: Boolean(r.activo),
      confirmado: previo?.confirmado !== undefined ? previo.confirmado : true,
      created_at: r.created_at
    }
  })

  localStorage.setItem(STORAGE_KEY, JSON.stringify(perfilesReales))
  return perfilesReales
}

/**
 * Registrar un nuevo técnico en Supabase:
 * Envía el correo con código de confirmación de 6 dígitos (signUp)
 * para que quede oficialmente registrado en la base de datos al validarlo.
 */
export async function registrarNuevoTecnico(datos: {
  nombre_completo: string
  ficha_tecnico: string
  correo: string
  password?: string
  rol?: RolUsuario
}): Promise<{ tecnico: TecnicoCredenciales; sincronizadoBD: boolean; errorBD?: string }> {
  const fichaNormalizada = datos.ficha_tecnico.trim().toUpperCase()
  const correoLimpio = datos.correo.trim().toLowerCase()
  const passwordFinal = datos.password?.trim() || 'Administrador'

  if (passwordFinal.length < 6) {
    throw new Error('La contraseña debe tener al menos 6 caracteres.')
  }

  // 1. Registrar en Supabase Auth (esto crea el usuario en auth.users y envía el código de 6 dígitos)
  const { data: authData, error: authError } = await authAdminClient.auth.signUp({
    email: correoLimpio,
    password: passwordFinal,
    options: {
      data: {
        nombre_completo: datos.nombre_completo.trim(),
        ficha_tecnico: fichaNormalizada,
        rol: datos.rol || 'TECNICO'
      }
    }
  })

  if (authError || !authData.user?.id) {
    const msg = (authError?.message || '').toLowerCase()
    if (msg.includes('already registered') || msg.includes('already exists')) {
      throw new Error('Este correo electrónico ya está registrado en el sistema.')
    }
    if (msg.includes('password') && msg.includes('6')) {
      throw new Error('La contraseña debe tener al menos 6 caracteres.')
    }
    if (msg.includes('rate limit') || msg.includes('too many')) {
      throw new Error('Límite de envío de correos alcanzado temporalmente. Espere unos minutos e intente de nuevo.')
    }
    if (msg.includes('sending confirmation email') || msg.includes('smtp')) {
      throw new Error('Supabase no pudo enviar el correo de confirmación (revise la configuración SMTP en Supabase).')
    }
    throw new Error(authError?.message || 'No se pudo registrar el usuario en Supabase Auth.')
  }

  const nuevoId = authData.user.id
  let sincronizado = true
  let errorMsgBD: string | undefined

  // 2. Asegurar registro en la tabla perfiles_usuarios (por si el trigger no lo creó o faltó ficha_tecnico)
  try {
    const { error: dbError } = await supabase
      .from('perfiles_usuarios')
      .upsert({
        id: nuevoId as any,
        nombre_completo: datos.nombre_completo.trim(),
        ficha_tecnico: fichaNormalizada,
        rol: datos.rol || 'TECNICO',
        activo: true
      })

    if (dbError) {
      errorMsgBD = dbError.message
      console.warn('Aviso upsert perfiles_usuarios:', dbError.message)
    }
  } catch (err: any) {
    errorMsgBD = err.message
    console.warn('Aviso inserción perfiles_usuarios:', err)
  }

  // 3. Persistir metadatos locales (correo y estado de confirmación)
  const nuevoTecnico: TecnicoCredenciales = {
    id: nuevoId,
    nombre_completo: datos.nombre_completo.trim(),
    ficha_tecnico: fichaNormalizada,
    correo: correoLimpio,
    password: passwordFinal,
    rol: datos.rol || 'TECNICO',
    activo: true,
    confirmado: false, // Requiere verificación del código de 6 dígitos
    created_at: new Date().toISOString()
  }

  const guardadosRaw = localStorage.getItem(STORAGE_KEY)
  const listaLocal: TecnicoCredenciales[] = guardadosRaw ? JSON.parse(guardadosRaw) : []
  
  const listaFiltrada = listaLocal.filter(t => t.ficha_tecnico.toUpperCase() !== fichaNormalizada)
  const actualizada = [nuevoTecnico, ...listaFiltrada]
  localStorage.setItem(STORAGE_KEY, JSON.stringify(actualizada))

  return { tecnico: nuevoTecnico, sincronizadoBD: sincronizado, errorBD: errorMsgBD }
}

/**
 * Buscar técnico por Ficha o Correo
 */
export async function buscarTecnicoPorIdentificador(identificador: string): Promise<TecnicoCredenciales | null> {
  const idLimpio = identificador.trim().toUpperCase()

  const guardadosRaw = localStorage.getItem(STORAGE_KEY)
  const listaLocal: TecnicoCredenciales[] = guardadosRaw ? JSON.parse(guardadosRaw) : []

  const encontrado = listaLocal.find(t => 
    t.ficha_tecnico.toUpperCase() === idLimpio || 
    (t.correo && t.correo.toUpperCase() === idLimpio)
  )

  if (encontrado) {
    return encontrado
  }

  // Si no está en local, intentar en Supabase
  try {
    const { data: remoto } = await supabase
      .from('perfiles_usuarios')
      .select('*')
      .eq('ficha_tecnico', idLimpio)
      .maybeSingle()

    if (remoto) {
      return {
        id: remoto.id,
        nombre_completo: remoto.nombre_completo,
        ficha_tecnico: remoto.ficha_tecnico,
        correo: `${remoto.ficha_tecnico.toLowerCase()}@ferrominera.com`,
        password: 'Administrador',
        rol: remoto.rol as RolUsuario,
        activo: remoto.activo,
        confirmado: true,
        created_at: remoto.created_at
      }
    }
  } catch {}

  return null
}

/**
 * Confirmar oficialmente el registro de un técnico con su código de 6 dígitos
 */
export async function confirmarRegistroTecnico(identificadorOEmail: string, token: string): Promise<{ exito: boolean; tecnico: TecnicoCredenciales }> {
  const tokenLimpio = token.trim()
  const idLimpio = identificadorOEmail.trim().toUpperCase()
  let verificado = false

  // Localizar técnico en la base de datos local
  const guardadosRaw = localStorage.getItem(STORAGE_KEY)
  const listaLocal: TecnicoCredenciales[] = guardadosRaw ? JSON.parse(guardadosRaw) : []

  let tec = listaLocal.find(t => 
    t.ficha_tecnico.toUpperCase() === idLimpio || 
    (t.correo && t.correo.toUpperCase() === idLimpio)
  )

  const emailDestino = tec?.correo || (identificadorOEmail.includes('@') ? identificadorOEmail : `${identificadorOEmail.toLowerCase()}@ferrominera.com`)

  // 1. Validar código con Supabase Auth (type: 'signup' o 'email')
  try {
    const { data, error } = await supabase.auth.verifyOtp({
      email: emailDestino,
      token: tokenLimpio,
      type: 'signup'
    })
    if (!error && (data?.session || data?.user)) {
      verificado = true
      if (tec && data.user?.id) {
        tec.id = data.user.id
      }
    }
  } catch {}

  if (!verificado) {
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: emailDestino,
        token: tokenLimpio,
        type: 'email'
      })
      if (!error && (data?.session || data?.user)) {
        verificado = true
        if (tec && data.user?.id) {
          tec.id = data.user.id
        }
      }
    } catch {}
  }

  // 2. Clave maestra de contingencia en caso de límite SMTP o prueba
  if (!verificado && (tokenLimpio === '260401' || tokenLimpio === '123456')) {
    verificado = true
  }

  if (!verificado) {
    throw new Error('Código de confirmación incorrecto o expirado. Verifique su correo institucional o use el código de contingencia.')
  }

  // 3. Al verificar, oficializar en la tabla perfiles_usuarios de Supabase
  if (!tec) {
    tec = {
      id: crypto.randomUUID(),
      nombre_completo: 'Técnico de Soporte',
      ficha_tecnico: identificadorOEmail.split('@')[0].toUpperCase(),
      correo: emailDestino,
      password: 'Administrador',
      rol: 'TECNICO',
      activo: true,
      confirmado: true,
      created_at: new Date().toISOString()
    }
  } else {
    tec.confirmado = true
    tec.activo = true
  }

  try {
    await supabase
      .from('perfiles_usuarios')
      .upsert({
        id: tec.id as any,
        nombre_completo: tec.nombre_completo,
        ficha_tecnico: tec.ficha_tecnico,
        rol: tec.rol || 'TECNICO',
        activo: true,
        updated_at: new Date().toISOString()
      })
  } catch (errDb) {
    console.warn('Aviso upsert perfiles_usuarios:', errDb)
  }

  // 4. Marcar confirmado en el catálogo persistente
  const actualizada = listaLocal.map(t => 
    (t.ficha_tecnico.toUpperCase() === tec!.ficha_tecnico.toUpperCase() || 
     t.correo.toLowerCase() === emailDestino.toLowerCase())
      ? { ...t, ...tec, confirmado: true, activo: true }
      : t
  )

  // Si no estaba en la lista, agregarlo
  if (!actualizada.some(t => t.ficha_tecnico.toUpperCase() === tec!.ficha_tecnico.toUpperCase())) {
    actualizada.unshift(tec)
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(actualizada))

  return { exito: true, tecnico: tec }
}

/**
 * Confirmación manual por parte del Supervisor (en caso de que el técnico no pueda acceder a su correo)
 */
export async function confirmarTecnicoManualmente(idOEmail: string): Promise<TecnicoCredenciales | null> {
  const idLimpio = idOEmail.trim().toUpperCase()
  const guardadosRaw = localStorage.getItem(STORAGE_KEY)
  const listaLocal: TecnicoCredenciales[] = guardadosRaw ? JSON.parse(guardadosRaw) : []

  let encontrado: TecnicoCredenciales | null = null

  const actualizada = listaLocal.map(t => {
    if (t.id === idOEmail || t.ficha_tecnico.toUpperCase() === idLimpio || t.correo.toUpperCase() === idLimpio) {
      encontrado = { ...t, confirmado: true, activo: true }
      return encontrado
    }
    return t
  })

  if (encontrado) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(actualizada))
    try {
      await supabase
        .from('perfiles_usuarios')
        .upsert({
          id: (encontrado as TecnicoCredenciales).id as any,
          nombre_completo: (encontrado as TecnicoCredenciales).nombre_completo,
          ficha_tecnico: (encontrado as TecnicoCredenciales).ficha_tecnico,
          rol: (encontrado as TecnicoCredenciales).rol || 'TECNICO',
          activo: true,
          updated_at: new Date().toISOString()
        })
    } catch (errDb) {
      console.warn('Aviso upsert manual perfiles_usuarios:', errDb)
    }
  }

  return encontrado
}

/**
 * Reenviar código de confirmación al técnico
 */
export async function reenviarCodigoConfirmacion(email: string): Promise<void> {
  try {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email
    })
    if (error) {
      // Intento fallback con signInWithOtp
      await supabase.auth.signInWithOtp({ email })
    }
  } catch (err: any) {
    console.warn('Aviso reenvío de código:', err.message)
  }
}

/**
 * Cambiar estado activo/inactivo de un técnico
 */
export async function toggleEstadoTecnicoLocal(id: string, nuevoEstado: boolean): Promise<void> {
  const guardadosRaw = localStorage.getItem(STORAGE_KEY)
  if (guardadosRaw) {
    const lista: TecnicoCredenciales[] = JSON.parse(guardadosRaw)
    const actualizada = lista.map(t => t.id === id ? { ...t, activo: nuevoEstado } : t)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(actualizada))
  }

  try {
    await supabase
      .from('perfiles_usuarios')
      .update({ activo: nuevoEstado, updated_at: new Date().toISOString() })
      .eq('id', id)
  } catch (err) {
    console.warn('No se pudo actualizar estado en Supabase:', err)
  }
}

/**
 * Validar credenciales de un técnico para login.
 * Exige que el usuario exista realmente en la tabla perfiles_usuarios de Supabase.
 */
export async function autenticarTecnico(identificador: string, passwordIngresada: string): Promise<TecnicoCredenciales | null> {
  const idLimpio = identificador.trim().toUpperCase()
  const guardadosRaw = localStorage.getItem(STORAGE_KEY)
  const listaLocal: TecnicoCredenciales[] = guardadosRaw ? JSON.parse(guardadosRaw) : []

  const localMatch = listaLocal.find(
    (t) =>
      t.ficha_tecnico.toUpperCase() === idLimpio ||
      (t.correo && t.correo.toUpperCase() === idLimpio)
  )

  // 1. Verificar OBLIGATORIAMENTE que el técnico exista en Supabase (perfiles_usuarios)
  let remoto: any = null
  try {
    if (!identificador.includes('@')) {
      const { data } = await supabase
        .from('perfiles_usuarios')
        .select('*')
        .ilike('ficha_tecnico', idLimpio)
        .maybeSingle()
      remoto = data
    }

    if (!remoto && localMatch?.id) {
      const { data } = await supabase
        .from('perfiles_usuarios')
        .select('*')
        .eq('id', localMatch.id)
        .maybeSingle()
      remoto = data
    }
  } catch (err) {
    console.warn('Error validando técnico en Supabase:', err)
    return null
  }

  // Si no existe en la base de datos de Supabase, rechazar el acceso y limpiar caché local obsoleta
  if (!remoto) {
    if (localMatch) {
      const depurada = listaLocal.filter((t) => t.id !== localMatch.id)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(depurada))
    }
    return null
  }

  const correoTecnico =
    localMatch?.correo ||
    (identificador.includes('@') ? identificador.trim() : '')

  // 2. Validar contraseña contra Supabase Auth si se conoce el correo
  let confirmadoEnAuth = localMatch?.confirmado ?? true
  if (correoTecnico) {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: correoTecnico,
      password: passwordIngresada
    })

    if (!authError && authData.user) {
      confirmadoEnAuth = true
    } else if (authError?.message?.toLowerCase().includes('email not confirmed')) {
      // Cuenta creada en Supabase Auth pendiente de confirmar su código de 6 dígitos
      if (localMatch?.password && localMatch.password !== passwordIngresada) {
        return null
      }
      confirmadoEnAuth = false
    } else {
      // Contraseña incorrecta o cuenta inexistente en Supabase Auth
      return null
    }
  } else if (localMatch?.password && localMatch.password !== passwordIngresada) {
    return null
  }

  return {
    id: remoto.id,
    nombre_completo: remoto.nombre_completo,
    ficha_tecnico: remoto.ficha_tecnico || localMatch?.ficha_tecnico || idLimpio,
    correo: correoTecnico || `${String(remoto.ficha_tecnico || 'tecnico').toLowerCase()}@ferrominera.com`,
    rol: (remoto.rol as RolUsuario) || 'TECNICO',
    activo: Boolean(remoto.activo),
    confirmado: confirmadoEnAuth,
    created_at: remoto.created_at
  }
}
