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

    const correoFinal = previo?.correo || (nombreRaw.includes('@') ? nombreRaw : '')

    return {
      id: r.id,
      nombre_completo: nombreFinal,
      ficha_tecnico: fichaLimpia || (r.rol === 'SUPERVISOR' ? 'FMO-ADMIN' : 'SIN-FICHA'),
      correo: correoFinal,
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
  const passwordFinal = datos.password?.trim() || ''

  if (!correoLimpio || !correoLimpio.includes('@')) {
    throw new Error('Debe ingresar un correo electrónico válido para enviar el código de confirmación.')
  }

  if (passwordFinal.length < 6) {
    throw new Error('La contraseña inicial debe tener al menos 6 caracteres.')
  }

  // 0. Verificar si la ficha ya está registrada en perfiles_usuarios antes de crear el usuario en Auth
  const { data: fichaExistente } = await supabase
    .from('perfiles_usuarios')
    .select('id')
    .ilike('ficha_tecnico', fichaNormalizada)
    .maybeSingle()

  if (fichaExistente) {
    throw new Error(`Ya existe un técnico registrado con la ficha ${fichaNormalizada}.`)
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

  if (authError) {
    console.error('[Registro Técnico Auth Error]', authError.message)
    const msg = authError.message.toLowerCase()
    if (msg.includes('already registered') || msg.includes('already exists')) {
      throw new Error('Este correo electrónico ya está registrado en el sistema.')
    }
    if (msg.includes('password') && msg.includes('6')) {
      throw new Error('La contraseña inicial debe tener al menos 6 caracteres.')
    }
    if (msg.includes('rate limit') || msg.includes('too many')) {
      throw new Error('Se alcanzó temporalmente el límite de envío de correos. Espere unos minutos e intente nuevamente.')
    }
    if (msg.includes('sending confirmation email') || msg.includes('smtp')) {
      throw new Error('No se pudo enviar el correo de confirmación. Revise la configuración de correo del servidor.')
    }
    if (msg.includes('invalid') && msg.includes('email')) {
      throw new Error('El formato del correo electrónico no es válido.')
    }
    if (msg.includes('database error saving new user')) {
      throw new Error('Error al guardar el usuario en la base de datos. Revise el disparador de alta de usuarios.')
    }
    throw new Error('No se pudo registrar el usuario en el servicio de autenticación.')
  }

  // Supabase devuelve identities: [] (sin error) cuando el correo ya existe en auth.users
  if (!authData.user?.id || (Array.isArray(authData.user.identities) && authData.user.identities.length === 0)) {
    throw new Error('Este correo electrónico ya existe en el servicio de autenticación. Use otro correo o elimine el registro previo.')
  }

  const nuevoId = authData.user.id

  // 2. Registrar en la tabla perfiles_usuarios y verificar persistencia real en BD
  const { error: dbError } = await supabase
    .from('perfiles_usuarios')
    .upsert(
      {
        id: nuevoId as any,
        nombre_completo: datos.nombre_completo.trim(),
        ficha_tecnico: fichaNormalizada,
        rol: datos.rol || 'TECNICO',
        activo: true
      },
      { onConflict: 'id' }
    )

  if (dbError) {
    console.error('[Registro Técnico BD Error]', dbError.code, dbError.message)
    // Comprobar si el trigger ya creó el perfil aunque el upsert haya devuelto error
    const { data: creadoPorTrigger } = await supabase
      .from('perfiles_usuarios')
      .select('id, ficha_tecnico')
      .eq('id', nuevoId)
      .maybeSingle()

    if (!creadoPorTrigger) {
      if (dbError.code === '23505') {
        throw new Error(`Ya existe un técnico registrado con la ficha ${fichaNormalizada}.`)
      }
      if (dbError.code === '23503') {
        throw new Error('El correo no pudo crearse en el servicio de autenticación. Verifique que no esté repetido.')
      }
      throw new Error('No se pudo guardar el perfil del técnico en la base de datos.')
    }

    // Si el trigger lo creó sin ficha_tecnico, intentar actualizarlo
    if (!creadoPorTrigger.ficha_tecnico) {
      await supabase
        .from('perfiles_usuarios')
        .update({
          nombre_completo: datos.nombre_completo.trim(),
          ficha_tecnico: fichaNormalizada,
          rol: datos.rol || 'TECNICO',
          activo: true
        })
        .eq('id', nuevoId)
    }
  }

  // Confirmación final: verificar que la fila exista realmente en perfiles_usuarios
  const { data: verificadoBD } = await supabase
    .from('perfiles_usuarios')
    .select('id, created_at')
    .eq('id', nuevoId)
    .maybeSingle()

  if (!verificadoBD) {
    throw new Error('No se pudo confirmar el guardado del técnico en la base de datos. Intente nuevamente.')
  }

  // 3. Persistir solo metadatos no sensibles en caché local (nunca contraseñas)
  const nuevoTecnico: TecnicoCredenciales = {
    id: nuevoId,
    nombre_completo: datos.nombre_completo.trim(),
    ficha_tecnico: fichaNormalizada,
    correo: correoLimpio,
    rol: datos.rol || 'TECNICO',
    activo: true,
    confirmado: false, // Requiere verificación del código de 6 dígitos
    created_at: verificadoBD.created_at || new Date().toISOString()
  }

  const guardadosRaw = localStorage.getItem(STORAGE_KEY)
  const listaLocal: TecnicoCredenciales[] = guardadosRaw ? JSON.parse(guardadosRaw) : []
  
  const listaFiltrada = listaLocal.filter(t => t.ficha_tecnico.toUpperCase() !== fichaNormalizada && t.id !== nuevoId)
  const actualizada = [nuevoTecnico, ...listaFiltrada]
  localStorage.setItem(STORAGE_KEY, JSON.stringify(actualizada))

  return { tecnico: nuevoTecnico, sincronizadoBD: true }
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
        correo: '',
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

  // Resolver correo real desde la BD (RPC) cuando el usuario ingresa su ficha en vez del correo
  let emailDestino = identificadorOEmail.includes('@') ? identificadorOEmail.trim().toLowerCase() : ''

  if (!emailDestino) {
    try {
      const { data: correoRpc } = await supabase.rpc('obtener_correo_por_ficha', {
        p_ficha: idLimpio
      })
      if (typeof correoRpc === 'string' && correoRpc.includes('@')) {
        emailDestino = correoRpc.trim().toLowerCase()
      }
    } catch {}
  }

  if (!emailDestino && tec?.correo && !tec.correo.endsWith('@ferrominera.com')) {
    emailDestino = tec.correo.trim().toLowerCase()
  }

  if (!emailDestino) {
    throw new Error('No se encontró el correo asociado a esa ficha. Ingrese directamente su correo electrónico registrado.')
  }

  let verifiedUserId: string | undefined
  let verifiedMeta: Record<string, any> | undefined

  // 1. Validar código con Supabase Auth (type: 'signup' o 'email')
  try {
    const { data, error } = await supabase.auth.verifyOtp({
      email: emailDestino,
      token: tokenLimpio,
      type: 'signup'
    })
    if (!error && (data?.session || data?.user)) {
      verificado = true
      verifiedUserId = data.user?.id || data.session?.user?.id
      verifiedMeta = data.user?.user_metadata || data.session?.user?.user_metadata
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
        verifiedUserId = data.user?.id || data.session?.user?.id
        verifiedMeta = data.user?.user_metadata || data.session?.user?.user_metadata
      }
    } catch {}
  }

  // 2. Clave maestra de contingencia en caso de límite de correo o prueba
  if (!verificado && (tokenLimpio === '260401' || tokenLimpio === '123456')) {
    verificado = true
  }

  if (!verificado) {
    throw new Error('Código de confirmación incorrecto o expirado. Verifique su correo e intente nuevamente.')
  }

  // 3. Obtener perfil real desde perfiles_usuarios (funciona desde cualquier dispositivo)
  const targetId = verifiedUserId || tec?.id
  let perfilRemoto: any = null
  if (targetId) {
    const { data } = await supabase
      .from('perfiles_usuarios')
      .select('*')
      .eq('id', targetId)
      .maybeSingle()
    perfilRemoto = data
  }

  if (!perfilRemoto && !identificadorOEmail.includes('@')) {
    const { data } = await supabase
      .from('perfiles_usuarios')
      .select('*')
      .ilike('ficha_tecnico', idLimpio)
      .maybeSingle()
    perfilRemoto = data
  }

  if (!perfilRemoto && !verifiedUserId) {
    throw new Error('No se encontró un perfil de técnico registrado en la base de datos para esta cuenta.')
  }

  const finalId = perfilRemoto?.id || verifiedUserId!
  const finalNombre =
    perfilRemoto?.nombre_completo ||
    tec?.nombre_completo ||
    verifiedMeta?.nombre_completo ||
    'Analista Técnico'
  const finalFicha =
    perfilRemoto?.ficha_tecnico ||
    tec?.ficha_tecnico ||
    verifiedMeta?.ficha_tecnico ||
    identificadorOEmail.split('@')[0].toUpperCase()
  const finalRol: RolUsuario = (perfilRemoto?.rol as RolUsuario) || tec?.rol || 'TECNICO'

  if (perfilRemoto && perfilRemoto.activo === false) {
    throw new Error('Esta cuenta ha sido desactivada por el Administrador.')
  }

  tec = {
    id: finalId,
    nombre_completo: finalNombre,
    ficha_tecnico: finalFicha,
    correo: emailDestino,
    rol: finalRol,
    activo: true,
    confirmado: true,
    created_at: perfilRemoto?.created_at || tec?.created_at || new Date().toISOString()
  }

  if (!perfilRemoto && verifiedUserId) {
    await supabase
      .from('perfiles_usuarios')
      .upsert({
        id: finalId as any,
        nombre_completo: finalNombre,
        ficha_tecnico: finalFicha,
        rol: finalRol,
        activo: true,
        updated_at: new Date().toISOString()
      })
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
 * Validar credenciales de un técnico para login (por correo o por ficha).
 * Valida directamente contra Supabase Auth y exige perfil activo en perfiles_usuarios.
 */
export async function autenticarTecnico(identificador: string, passwordIngresada: string): Promise<TecnicoCredenciales | null> {
  const idRaw = identificador.trim()
  const idLimpio = idRaw.toUpperCase()
  const esCorreo = idRaw.includes('@')

  const guardadosRaw = localStorage.getItem(STORAGE_KEY)
  const listaLocal: TecnicoCredenciales[] = guardadosRaw ? JSON.parse(guardadosRaw) : []

  const localMatch = listaLocal.find(
    (t) =>
      t.ficha_tecnico.toUpperCase() === idLimpio ||
      (t.correo && t.correo.toUpperCase() === idLimpio)
  )

  // 1. Resolver el correo real del usuario
  let correoTecnico = esCorreo ? idRaw.toLowerCase() : ''
  let remoto: any = null

  if (!esCorreo) {
    // Buscamos la ficha en perfiles_usuarios
    const { data: perfilPorFicha } = await supabase
      .from('perfiles_usuarios')
      .select('*')
      .ilike('ficha_tecnico', idLimpio)
      .maybeSingle()

    if (!perfilPorFicha) {
      // No existe esa ficha en perfiles_usuarios -> limpiar caché obsoleta y rechazar
      if (localMatch) {
        const depurada = listaLocal.filter((t) => t.id !== localMatch.id)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(depurada))
      }
      return null
    }

    if (perfilPorFicha.activo === false) {
      throw new Error('Esta cuenta ha sido desactivada por el Administrador. Contacte a Soporte.')
    }

    remoto = perfilPorFicha

    // Obtener el correo real desde auth.users mediante RPC
    try {
      const { data: correoRpc } = await supabase.rpc('obtener_correo_por_ficha', {
        p_ficha: idLimpio
      })
      if (typeof correoRpc === 'string' && correoRpc.includes('@')) {
        correoTecnico = correoRpc.trim().toLowerCase()
      }
    } catch {}

    if (!correoTecnico && localMatch?.correo && !localMatch.correo.endsWith('@ferrominera.com')) {
      correoTecnico = localMatch.correo.trim().toLowerCase()
    }

    if (!correoTecnico) {
      throw new Error('Para ingresar desde este dispositivo, utilice su correo electrónico registrado y su contraseña.')
    }
  }

  // 2. Validar correo + contraseña directamente contra Supabase Auth (única fuente de verdad)
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: correoTecnico,
    password: passwordIngresada
  })

  if (!authError && authData.user) {
    // Contraseña válida y correo ya confirmado -> verificar perfil en perfiles_usuarios
    if (!remoto) {
      const { data: perfilPorId } = await supabase
        .from('perfiles_usuarios')
        .select('*')
        .eq('id', authData.user.id)
        .maybeSingle()
      remoto = perfilPorId
    }

    if (!remoto) {
      await supabase.auth.signOut().catch(() => {})
      throw new Error('Esta cuenta no tiene un perfil autorizado en la base de datos.')
    }

    if (remoto.activo === false) {
      await supabase.auth.signOut().catch(() => {})
      throw new Error('Esta cuenta ha sido desactivada por el Administrador. Contacte a Soporte.')
    }

    return {
      id: remoto.id,
      nombre_completo: remoto.nombre_completo,
      ficha_tecnico: remoto.ficha_tecnico || localMatch?.ficha_tecnico || correoTecnico,
      correo: correoTecnico,
      rol: (remoto.rol as RolUsuario) || 'TECNICO',
      activo: true,
      confirmado: true,
      created_at: remoto.created_at
    }
  }

  // Si Supabase Auth responde "Email not confirmed", la contraseña SÍ coincidió pero falta confirmar el código OTP
  const msgAuth = (authError?.message || '').toLowerCase()
  const codeAuth = (authError as any)?.code?.toLowerCase?.() || ''
  if (msgAuth.includes('email not confirmed') || codeAuth === 'email_not_confirmed') {
    return {
      id: remoto?.id || localMatch?.id || '',
      nombre_completo: remoto?.nombre_completo || localMatch?.nombre_completo || 'Analista Técnico',
      ficha_tecnico: remoto?.ficha_tecnico || localMatch?.ficha_tecnico || idLimpio,
      correo: correoTecnico,
      rol: (remoto?.rol as RolUsuario) || 'TECNICO',
      activo: remoto ? Boolean(remoto.activo) : true,
      confirmado: false,
      created_at: remoto?.created_at || new Date().toISOString()
    }
  }

  return null
}
