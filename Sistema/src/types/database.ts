export type RolUsuario = 'TECNICO' | 'SUPERVISOR'

export type EstadoOperativo = 
  | 'DISPONIBLE_TALLER'
  | 'ASIGNADO_USUARIO'
  | 'EN_MANTENIMIENTO'
  | 'PROPUESTO_DESINCORPORACION'

export type TipoActivo = 'ESCRITORIO' | 'PORTATIL'

export interface PerfilUsuario {
  id: string
  nombre_completo: string
  ficha_tecnico: string | null
  rol: RolUsuario
  activo: boolean
  created_at: string
  updated_at: string
}

export interface TrabajadorCustodio {
  id: string
  ficha: string
  nombre_completo: string
  gerencia: string
  created_at: string
  updated_at: string
}

export interface EquipoTI {
  id: string
  serial: string
  codigo_bien_nacional: string | null
  tipo: TipoActivo
  marca: string
  modelo: string | null
  estado_actual: EstadoOperativo
  qr_identificador: string
  created_at: string
  updated_at: string
}

export interface Asignacion {
  id: string
  equipo_id: string
  custodio_id: string
  tecnico_id: string
  numero_solicitud: string
  fecha_entrega: string
  fecha_devolucion: string | null
  es_vigente: boolean
  observaciones: string | null
  inc_monitor: boolean
  inc_teclado: boolean
  inc_mouse: boolean
  inc_regulador: boolean
  inc_bolso: boolean
  inc_disp_red: boolean
  created_at: string
  equipo?: EquipoTI
  custodio?: TrabajadorCustodio
  tecnico?: PerfilUsuario
}

export interface DocumentoActa {
  id: string
  asignacion_id: string
  equipo_id: string
  storage_path: string
  nombre_archivo: string
  tamano_bytes: number
  subido_por: string
  created_at: string
}

export interface HistorialEstado {
  id: string
  equipo_id: string
  estado_anterior: EstadoOperativo | null
  estado_nuevo: EstadoOperativo
  motivo: string
  cambiado_por: string
  created_at: string
  tecnico?: PerfilUsuario
}

export interface LogAuditoria {
  id: string
  usuario_id: string | null
  accion: string
  entidad_afectada: string
  registro_id: string
  detalles_json: any
  created_at: string
  usuario?: PerfilUsuario
}
