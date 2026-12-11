import { supabase } from '../lib/supabase'
import type {
  EquipoTI,
  Asignacion,
  HistorialEstado,
  DocumentoActa,
  TrabajadorCustodio,
  EstadoOperativo
} from '../types/database'

/* =========================================================
   TIPOS COMPUESTOS PARA VISTAS UNIFICADAS
   ========================================================= */

/** Expediente completo de un activo: equipo + custodio actual + historial */
export interface ExpedienteActivo {
  equipo: EquipoTI
  custodioActual: (Asignacion & { custodio: TrabajadorCustodio }) | null
  actaActual: DocumentoActa | null
  historialAsignaciones: (Asignacion & {
    custodio: TrabajadorCustodio
    acta: DocumentoActa | null
  })[]
  historialEstados: HistorialEstado[]
  lineaTiempo: EventoTimeline[]
}

/** Evento unificado para la línea de tiempo */
export interface EventoTimeline {
  id: string
  fecha: string
  tipo: 'asignacion' | 'devolucion' | 'cambio_estado'
  titulo: string
  descripcion: string
  icono: 'user' | 'return' | 'wrench' | 'alert' | 'check'
  color: 'blue' | 'green' | 'amber' | 'red' | 'slate'
  metadata?: Record<string, string | boolean | null>
}

/** Resultado de búsqueda global */
export interface ResultadoBusqueda {
  equipo: EquipoTI
  custodioActual?: TrabajadorCustodio | null
  asignacionVigente?: Asignacion | null
}

/* =========================================================
   BÚSQUEDA GLOBAL DE EQUIPOS
   ========================================================= */

/** Listar todos los equipos con su asignación vigente y custodio (en 2 consultas) */
export async function listarTodosEquiposConCustodio(): Promise<ResultadoBusqueda[]> {
  const { data: equipos, error } = await supabase
    .from('equipos_ti')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  if (!equipos || equipos.length === 0) return []

  const { data: asignaciones } = await supabase
    .from('asignaciones')
    .select('*, custodio:trabajadores_custodios(*)')
    .eq('es_vigente', true)

  const mapaAsignaciones = new Map<string, any>()
  for (const asig of asignaciones || []) {
    mapaAsignaciones.set(asig.equipo_id, asig)
  }

  return equipos.map(equipo => {
    const asig = mapaAsignaciones.get(equipo.id) || null
    const cust = asig?.custodio
      ? (Array.isArray(asig.custodio) ? asig.custodio[0] : asig.custodio)
      : null
    return {
      equipo,
      custodioActual: cust,
      asignacionVigente: asig
    }
  })
}

export async function buscarEquipos(query: string): Promise<ResultadoBusqueda[]> {
  const q = query.trim()
  if (!q) return []

  // Buscar por serial, código FMO, o qr_identificador
  const { data: equipos, error } = await supabase
    .from('equipos_ti')
    .select('*')
    .or(`serial.ilike.%${q}%,codigo_bien_nacional.ilike.%${q}%,qr_identificador.ilike.%${q}%`)
    .order('serial', { ascending: true })
    .limit(20)

  if (error) throw error
  if (!equipos || equipos.length === 0) return []

  // Para cada equipo obtener la asignación vigente
  const resultados: ResultadoBusqueda[] = []
  for (const equipo of equipos) {
    const { data: asignacion } = await supabase
      .from('asignaciones')
      .select('*, custodio:trabajadores_custodios(*)')
      .eq('equipo_id', equipo.id)
      .eq('es_vigente', true)
      .maybeSingle()

    resultados.push({
      equipo,
      custodioActual: asignacion?.custodio || null,
      asignacionVigente: asignacion || null
    })
  }

  return resultados
}

/** Buscar equipos por ficha o nombre de trabajador */
export async function buscarPorTrabajador(query: string): Promise<ResultadoBusqueda[]> {
  const q = query.trim()
  if (!q) return []

  const { data: custodios } = await supabase
    .from('trabajadores_custodios')
    .select('*')
    .or(`ficha.ilike.%${q}%,nombre_completo.ilike.%${q}%`)
    .limit(10)

  if (!custodios || custodios.length === 0) return []

  const resultados: ResultadoBusqueda[] = []
  for (const custodio of custodios) {
    const { data: asignaciones } = await supabase
      .from('asignaciones')
      .select('*, equipo:equipos_ti(*)')
      .eq('custodio_id', custodio.id)
      .eq('es_vigente', true)

    if (asignaciones) {
      for (const asig of asignaciones) {
        if (asig.equipo) {
          resultados.push({
            equipo: asig.equipo,
            custodioActual: custodio,
            asignacionVigente: asig
          })
        }
      }
    }
  }

  return resultados
}

/** Buscar equipos por gerencia */
export async function buscarPorGerencia(gerencia: string): Promise<ResultadoBusqueda[]> {
  const { data: custodios } = await supabase
    .from('trabajadores_custodios')
    .select('*')
    .ilike('gerencia', `%${gerencia.trim()}%`)

  if (!custodios || custodios.length === 0) return []

  const resultados: ResultadoBusqueda[] = []
  for (const custodio of custodios) {
    const { data: asignaciones } = await supabase
      .from('asignaciones')
      .select('*, equipo:equipos_ti(*)')
      .eq('custodio_id', custodio.id)
      .eq('es_vigente', true)

    if (asignaciones) {
      for (const asig of asignaciones) {
        if (asig.equipo) {
          resultados.push({
            equipo: asig.equipo,
            custodioActual: custodio,
            asignacionVigente: asig
          })
        }
      }
    }
  }

  return resultados
}

/* =========================================================
   EXPEDIENTE ÚNICO DEL ACTIVO
   ========================================================= */

export async function obtenerExpedienteActivo(equipoId: string): Promise<ExpedienteActivo> {
  // 1. Datos del equipo
  const { data: equipo, error: errorEquipo } = await supabase
    .from('equipos_ti')
    .select('*')
    .eq('id', equipoId)
    .single()

  if (errorEquipo || !equipo) throw new Error('Equipo no encontrado')

  // 2. Asignación vigente con custodio
  const { data: asignacionVigente } = await supabase
    .from('asignaciones')
    .select('*, custodio:trabajadores_custodios(*)')
    .eq('equipo_id', equipoId)
    .eq('es_vigente', true)
    .maybeSingle()

  // 3. Acta de la asignación actual
  let actaActual: DocumentoActa | null = null
  if (asignacionVigente) {
    const { data: acta } = await supabase
      .from('documentos_actas')
      .select('*')
      .eq('asignacion_id', asignacionVigente.id)
      .order('created_at', { ascending: false })
      .maybeSingle()
    actaActual = acta
  }

  // 4. Historial completo de asignaciones (incluye pasadas)
  const { data: asignaciones } = await supabase
    .from('asignaciones')
    .select('*, custodio:trabajadores_custodios(*), tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)')
    .eq('equipo_id', equipoId)
    .order('fecha_entrega', { ascending: false })

  // Enriquecer con actas
  const historialAsignaciones = []
  for (const asig of (asignaciones || [])) {
    const { data: acta } = await supabase
      .from('documentos_actas')
      .select('*')
      .eq('asignacion_id', asig.id)
      .order('created_at', { ascending: false })
      .maybeSingle()

    historialAsignaciones.push({
      ...asig,
      custodio: asig.custodio,
      acta: acta || null
    })
  }

  // 5. Historial de estados (con datos del técnico que registró el cambio)
  const { data: estados } = await supabase
    .from('historial_estados_equipo')
    .select('*, tecnico:perfiles_usuarios(nombre_completo, ficha_tecnico)')
    .eq('equipo_id', equipoId)
    .order('created_at', { ascending: false })

  const historialEstados = estados || []

  // 6. Construir línea de tiempo unificada
  const lineaTiempo = construirLineaTiempo(historialAsignaciones, historialEstados)

  return {
    equipo,
    custodioActual: asignacionVigente
      ? { ...asignacionVigente, custodio: asignacionVigente.custodio }
      : null,
    actaActual,
    historialAsignaciones,
    historialEstados,
    lineaTiempo
  }
}

/** Buscar equipo por QR o serial (para escáner) */
export async function buscarEquipoPorQR(codigo: string): Promise<EquipoTI | null> {
  const q = codigo.trim()

  // Intentar por qr_identificador
  const { data: porQR } = await supabase
    .from('equipos_ti')
    .select('*')
    .eq('qr_identificador', q)
    .maybeSingle()

  if (porQR) return porQR

  // Intentar por serial
  const { data: porSerial } = await supabase
    .from('equipos_ti')
    .select('*')
    .eq('serial', q)
    .maybeSingle()

  if (porSerial) return porSerial

  // Intentar por código bien nacional
  const { data: porCBN } = await supabase
    .from('equipos_ti')
    .select('*')
    .eq('codigo_bien_nacional', q)
    .maybeSingle()

  return porCBN || null
}

/* =========================================================
   REGISTRO Y GESTIÓN DE NUEVOS ACTIVOS (RF01, RF02, RF03)
   ========================================================= */

export async function resolverTecnicoUUID(identificadorOTecnicoId?: string): Promise<string> {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  
  // 1. Si ya es un UUID válido, verificarlo o retornarlo directamente
  if (identificadorOTecnicoId && uuidRegex.test(identificadorOTecnicoId.trim())) {
    const uuidLimpio = identificadorOTecnicoId.trim()
    try {
      const { data } = await supabase
        .from('perfiles_usuarios')
        .select('id')
        .eq('id', uuidLimpio)
        .maybeSingle()
      if (data?.id) return data.id
    } catch {}
    return uuidLimpio
  }

  // 2. Si se envió un texto (nombre como "Paola Quijada" o ficha como "123456"), buscarlo en perfiles_usuarios
  if (identificadorOTecnicoId && typeof identificadorOTecnicoId === 'string' && identificadorOTecnicoId.trim()) {
    const texto = identificadorOTecnicoId.trim()
    try {
      const { data: usuario } = await supabase
        .from('perfiles_usuarios')
        .select('id')
        .or(`nombre_completo.ilike.%${texto}%,ficha_tecnico.ilike.%${texto}%`)
        .limit(1)
        .maybeSingle()
      if (usuario?.id) return usuario.id
    } catch (e) {
      console.warn('Error resolviendo técnico por nombre/ficha:', e)
    }
  }

  // 3. Fallback: buscar cualquier técnico o supervisor activo registrado en perfiles_usuarios
  try {
    const { data } = await supabase.from('perfiles_usuarios').select('id').limit(1).maybeSingle()
    if (data?.id) return data.id
  } catch {}

  // 4. Último recurso (ID institucional predeterminado)
  return '73216240-cffa-42f7-9195-ffe1e4ffe211'
}

export interface DatosNuevoActivo {
  serial: string
  codigo_bien_nacional?: string | null
  tipo: 'ESCRITORIO' | 'PORTATIL'
  marca: string
  modelo?: string | null
  estado_inicial?: EstadoOperativo
  origen_lote?: string | null
  tecnicoId?: string
}

/** Verificar si un serial ya existe en la BD para alerta previa */
export async function verificarSerialExiste(serial: string): Promise<boolean> {
  const s = serial.trim().toUpperCase()
  if (!s) return false
  const { data } = await supabase
    .from('equipos_ti')
    .select('id')
    .eq('serial', s)
    .maybeSingle()
  return !!data
}

/** Verificar si un código de bien nacional ya existe */
export async function verificarCBNExiste(cbn: string): Promise<boolean> {
  const c = cbn.trim().toUpperCase()
  if (!c) return false
  const { data } = await supabase
    .from('equipos_ti')
    .select('id')
    .eq('codigo_bien_nacional', c)
    .maybeSingle()
  return !!data
}

/**
 * Registrar un nuevo activo TI (Estación de escritorio o Portátil)
 * Flujo Módulo 1 (RF01, RF02, RF03):
 * Valida unicidad, crea el registro en equipos_ti con QR único y asienta en historial.
 */
export async function registrarNuevoActivo(datos: DatosNuevoActivo): Promise<EquipoTI> {
  const serialLimpio = datos.serial.trim().toUpperCase()
  const cbnLimpio = datos.codigo_bien_nacional?.trim().toUpperCase() || null

  // 1. Validar unicidad del serial
  const { data: existeSerial } = await supabase
    .from('equipos_ti')
    .select('id, serial')
    .eq('serial', serialLimpio)
    .maybeSingle()

  if (existeSerial) {
    throw new Error(`El serial "${serialLimpio}" ya se encuentra registrado en el sistema. Verifique la etiqueta física del equipo.`)
  }

  // 2. Validar unicidad de Código FMO si fue ingresado
  if (cbnLimpio) {
    const { data: existeCBN } = await supabase
      .from('equipos_ti')
      .select('id, codigo_bien_nacional')
      .eq('codigo_bien_nacional', cbnLimpio)
      .maybeSingle()

    if (existeCBN) {
      throw new Error(`El Código de Bien Nacional "${cbnLimpio}" ya está asignado a otro equipo.`)
    }
  }

  const qrIdentificador = crypto.randomUUID()
  const estadoFinal: EstadoOperativo = datos.estado_inicial || 'DISPONIBLE_TALLER'

  // 3. Insertar equipo en la base de datos
  const { data: nuevoEquipo, error: errorEquipo } = await supabase
    .from('equipos_ti')
    .insert({
      serial: serialLimpio,
      codigo_bien_nacional: cbnLimpio,
      tipo: datos.tipo,
      marca: datos.marca.trim(),
      modelo: datos.modelo?.trim() || null,
      estado_actual: estadoFinal,
      qr_identificador: qrIdentificador
    })
    .select()
    .single()

  if (errorEquipo || !nuevoEquipo) {
    throw new Error(errorEquipo?.message || 'Error al registrar el equipo en la base de datos.')
  }

  // 4. Registrar en historial_estados_equipo el evento de alta inicial si no lo creó un trigger
  const tecnicoUUID = await resolverTecnicoUUID(datos.tecnicoId)
  const motivoIngreso = datos.origen_lote 
    ? `Ingreso inicial a taller [${datos.origen_lote.trim()}]. Alta técnica de hardware.`
    : 'Ingreso inicial a taller por retiro de Almacén de Telemática.'

  try {
    const { data: previo } = await supabase
      .from('historial_estados_equipo')
      .select('id')
      .eq('equipo_id', nuevoEquipo.id)
      .limit(1)

    if (!previo || previo.length === 0) {
      await supabase.from('historial_estados_equipo').insert({
        equipo_id: nuevoEquipo.id,
        estado_anterior: null,
        estado_nuevo: estadoFinal,
        motivo: motivoIngreso,
        cambiado_por: tecnicoUUID
      })
    }
  } catch (errHist) {
    console.warn('Aviso guardando historial de ingreso inicial:', errHist)
  }

  return nuevoEquipo
}

/**
 * Retornar un equipo asignado a Taller (Devolución / RF07, CU07)
 */
export async function retornarEquipoATaller(datos: {
  equipoId: string
  motivo: string
  tecnicoId?: string
  estadoDestino?: EstadoOperativo
}): Promise<void> {
  const estadoFinal = datos.estadoDestino || 'DISPONIBLE_TALLER'
  const tecnicoUUID = await resolverTecnicoUUID(datos.tecnicoId)

  // 1. Obtener estado actual
  const { data: equipo } = await supabase
    .from('equipos_ti')
    .select('estado_actual')
    .eq('id', datos.equipoId)
    .single()

  if (!equipo) throw new Error('Equipo no encontrado')

  // 2. Cerrar asignación vigente
  const { error: errorAsig } = await supabase
    .from('asignaciones')
    .update({
      es_vigente: false,
      fecha_devolucion: new Date().toISOString(),
      observaciones: datos.motivo
    })
    .eq('equipo_id', datos.equipoId)
    .eq('es_vigente', true)

  if (errorAsig) {
    console.warn('Aviso cerrando asignación:', errorAsig)
  }

  // 3. Actualizar equipo a Disponible en Taller
  const { error: errorEquipo } = await supabase
    .from('equipos_ti')
    .update({ estado_actual: estadoFinal, updated_at: new Date().toISOString() })
    .eq('id', datos.equipoId)

  if (errorEquipo) throw errorEquipo

  // 4. Registrar en historial de trazabilidad
  try {
    await supabase.from('historial_estados_equipo').insert({
      equipo_id: datos.equipoId,
      estado_anterior: equipo.estado_actual,
      estado_nuevo: estadoFinal,
      motivo: `[Devolución a Taller] ${datos.motivo}`,
      cambiado_por: tecnicoUUID
    })
  } catch (errHist) {
    console.warn('Aviso historial devolución:', errHist)
  }
}

/* =========================================================
   REPORTE DE FALLAS / CAMBIO DE ESTADO
   ========================================================= */

export interface DatosFalla {
  equipoId: string
  estadoNuevo: EstadoOperativo
  categoriaFalla: string
  descripcion: string
  cambiadoPor?: string
  tecnicoId?: string
}

export async function registrarFalla(datos: DatosFalla): Promise<void> {
  // 1. Obtener estado actual del equipo
  const { data: equipo } = await supabase
    .from('equipos_ti')
    .select('estado_actual')
    .eq('id', datos.equipoId)
    .single()

  if (!equipo) throw new Error('Equipo no encontrado')

  // Resolver UUID válido para PostgreSQL (columna cambiado_por en historial_estados_equipo)
  const tecnicoUUID = await resolverTecnicoUUID(datos.tecnicoId || datos.cambiadoPor)
  const nombreAutor = datos.cambiadoPor && !datos.cambiadoPor.includes('-') ? ` • Autor: ${datos.cambiadoPor}` : ''
  const motivoCompleto = `[${datos.categoriaFalla}] ${datos.descripcion}${nombreAutor}`

  // 2. Registrar en historial_estados_equipo (con resguardo ante excepciones de FK)
  try {
    const { error: errorHistorial } = await supabase
      .from('historial_estados_equipo')
      .insert({
        equipo_id: datos.equipoId,
        estado_anterior: equipo.estado_actual,
        estado_nuevo: datos.estadoNuevo,
        motivo: motivoCompleto,
        cambiado_por: tecnicoUUID
      })

    if (errorHistorial) {
      console.warn('Aviso registrando historial de diagnóstico:', errorHistorial.message)
    }
  } catch (errHist) {
    console.warn('Excepción registrando historial:', errHist)
  }

  // 3. Actualizar estado_actual del equipo
  const { error: errorEquipo } = await supabase
    .from('equipos_ti')
    .update({ 
      estado_actual: datos.estadoNuevo,
      updated_at: new Date().toISOString()
    })
    .eq('id', datos.equipoId)

  if (errorEquipo) throw errorEquipo

  // 4. Si cambia a EN_MANTENIMIENTO o PROPUESTO_DESINCORPORACION y estaba asignado,
  //    cerrar la asignación vigente (retornar equipo a taller)
  if (
    (datos.estadoNuevo === 'EN_MANTENIMIENTO' || datos.estadoNuevo === 'PROPUESTO_DESINCORPORACION') &&
    equipo.estado_actual === 'ASIGNADO_USUARIO'
  ) {
    const { error: errorDevolucion } = await supabase
      .from('asignaciones')
      .update({
        es_vigente: false,
        fecha_devolucion: new Date().toISOString(),
        observaciones: `Retiro por falla técnica: ${motivoCompleto}`
      })
      .eq('equipo_id', datos.equipoId)
      .eq('es_vigente', true)

    if (errorDevolucion) {
      console.warn('Aviso al cerrar asignación por reporte de falla:', errorDevolucion.message)
    }
  }
}

/* =========================================================
   ACTAS PDF (DESCARGA)
   ========================================================= */

export async function obtenerUrlActa(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('actas-pdf')
    .createSignedUrl(storagePath, 3600) // 1 hora

  if (error || !data?.signedUrl) throw new Error('No se pudo generar enlace del acta')
  return data.signedUrl
}

/* =========================================================
   TRABAJADORES / CUSTODIOS
   ========================================================= */

export async function buscarCustodioPorFicha(ficha: string): Promise<TrabajadorCustodio | null> {
  const { data } = await supabase
    .from('trabajadores_custodios')
    .select('*')
    .eq('ficha', ficha.trim())
    .maybeSingle()

  return data
}

/** Listar gerencias únicas */
export async function listarGerencias(): Promise<string[]> {
  const { data } = await supabase
    .from('trabajadores_custodios')
    .select('gerencia')

  if (!data) return []
  const unicas = [...new Set(data.map(d => d.gerencia).filter(Boolean))]
  return unicas.sort()
}

/* =========================================================
   UTILIDAD: CONSTRUIR LÍNEA DE TIEMPO UNIFICADA
   ========================================================= */

function fechaLocalYYYYMMDD(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function normalizarTimestampOrden(fecha: string, createdAt?: string): string {
  // Si es solo fecha (YYYY-MM-DD):
  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    // Si fue creada el mismo día local, usar la marca exacta created_at para mantener el orden cronológico real
    if (createdAt) {
      const creado = new Date(createdAt)
      if (!Number.isNaN(creado.getTime()) && fechaLocalYYYYMMDD(creado) === fecha) {
        return createdAt
      }
    }
    // Para fechas históricas de solo día, anclar al mediodía local para evitar desfase por zona horaria (UTC-4)
    return `${fecha}T12:00:00`
  }
  return fecha
}

function formatearNombreResponsable(tecnico: any, fallbackValor?: string | null): string {
  const perfil = Array.isArray(tecnico) ? tecnico[0] : tecnico
  if (perfil?.nombre_completo) {
    const nombreLimpio = perfil.nombre_completo.trim().toLowerCase() === 'ferromineragestionti@gmail.com'
      ? 'Administrador'
      : perfil.nombre_completo.trim()
    return perfil.ficha_tecnico
      ? `${nombreLimpio} (Ficha: ${perfil.ficha_tecnico})`
      : nombreLimpio
  }
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (fallbackValor && !uuidRegex.test(fallbackValor.trim())) {
    return fallbackValor.trim().toLowerCase() === 'ferromineragestionti@gmail.com'
      ? 'Administrador'
      : fallbackValor
  }
  return 'Soporte Técnico TI'
}

function construirLineaTiempo(
  asignaciones: ExpedienteActivo['historialAsignaciones'],
  estados: HistorialEstado[]
): EventoTimeline[] {
  const eventos: EventoTimeline[] = []

  // Eventos de asignación
  for (const asig of asignaciones) {
    const fechaEntregaOrden = normalizarTimestampOrden(asig.fecha_entrega, asig.created_at)
    const responsableAsig = formatearNombreResponsable((asig as any).tecnico)

    // Evento de entrega
    eventos.push({
      id: `asig-${asig.id}`,
      fecha: fechaEntregaOrden,
      tipo: 'asignacion',
      titulo: `Asignado a ${asig.custodio?.nombre_completo || 'Trabajador'}`,
      descripcion: `Ficha: ${asig.custodio?.ficha || '—'} • Gerencia: ${asig.custodio?.gerencia || '—'} • Solicitud: ${asig.numero_solicitud || '—'}`,
      icono: 'user',
      color: 'blue',
      metadata: {
        custodioNombre: asig.custodio?.nombre_completo || null,
        custodioFicha: asig.custodio?.ficha || null,
        gerencia: asig.custodio?.gerencia || null,
        solicitud: asig.numero_solicitud,
        cambiadoPor: responsableAsig,
        monitor: asig.inc_monitor,
        teclado: asig.inc_teclado,
        mouse: asig.inc_mouse,
        regulador: asig.inc_regulador,
        bolso: asig.inc_bolso,
        dispRed: asig.inc_disp_red,
        tieneActa: asig.acta ? 'true' : 'false'
      }
    })

    // Evento de devolución (si la hay)
    if (asig.fecha_devolucion) {
      eventos.push({
        id: `dev-${asig.id}`,
        fecha: normalizarTimestampOrden(asig.fecha_devolucion),
        tipo: 'devolucion',
        titulo: `Devuelto por ${asig.custodio?.nombre_completo || 'Trabajador'}`,
        descripcion: asig.observaciones || 'Devolución registrada al taller',
        icono: 'return',
        color: 'slate',
        metadata: {
          custodioNombre: asig.custodio?.nombre_completo || null,
          custodioFicha: asig.custodio?.ficha || null
        }
      })
    }
  }

  // Eventos de cambio de estado
  for (const estado of estados) {
    const esMantenimiento = estado.estado_nuevo === 'EN_MANTENIMIENTO'
    const esDesincorporacion = estado.estado_nuevo === 'PROPUESTO_DESINCORPORACION'
    const esReparado = estado.estado_nuevo === 'DISPONIBLE_TALLER' &&
      (estado.estado_anterior === 'EN_MANTENIMIENTO' || estado.estado_anterior === 'PROPUESTO_DESINCORPORACION')

    let icono: EventoTimeline['icono'] = 'wrench'
    let color: EventoTimeline['color'] = 'amber'

    if (esDesincorporacion) { icono = 'alert'; color = 'red' }
    else if (esReparado) { icono = 'check'; color = 'green' }
    else if (esMantenimiento) { icono = 'wrench'; color = 'amber' }

    const estadoTexto: Record<string, string> = {
      DISPONIBLE_TALLER: 'Disponible en Taller',
      ASIGNADO_USUARIO: 'Asignado a Usuario',
      EN_MANTENIMIENTO: 'En Mantenimiento',
      PROPUESTO_DESINCORPORACION: 'Propuesto para Desincorporación'
    }

    const responsableEstado = formatearNombreResponsable((estado as any).tecnico, estado.cambiado_por)

    eventos.push({
      id: `est-${estado.id}`,
      fecha: estado.created_at,
      tipo: 'cambio_estado',
      titulo: `${estadoTexto[estado.estado_nuevo] || estado.estado_nuevo}`,
      descripcion: estado.motivo || 'Sin detalle',
      icono,
      color,
      metadata: {
        estadoAnterior: estado.estado_anterior,
        estadoNuevo: estado.estado_nuevo,
        cambiadoPor: responsableEstado
      }
    })
  }

  // Ordenar cronológicamente (más reciente primero)
  eventos.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())

  return eventos
}

