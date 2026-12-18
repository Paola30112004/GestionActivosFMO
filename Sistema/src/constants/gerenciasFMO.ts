export interface GrupoGerenciaFMO {
  grupo: string
  gerencias: string[]
}

export const GRUPOS_GERENCIAS_FMO: GrupoGerenciaFMO[] = [
  {
    grupo: 'Junta Directiva y Presidencia',
    gerencias: [
      'Gerencia General de Auditoría Interna',
      'Gerencia de Control de Calidad',
      'Gerencia de Determinación de Responsabilidades',
      'Gerencia de Seguimiento',
      'Gerencia General de Planificación Estratégica',
      'Gerencia Sistema de Gestión',
      'Gerencia de Planificación y Control Estratégico',
      'Gerencia de Relaciones Institucionales',
      'Gerencia de Seguridad Patrimonial',
      'Gerencia de Calidad',
      'Gerencia Telemática',
      'Gerencia de Seguridad Industrial, Salud Ocupacional y Ambiente'
    ]
  },
  {
    grupo: 'Gerencia General Operaciones Ciudad Piar',
    gerencias: [
      'Gerencia General Operaciones Ciudad Piar',
      'Gerencia de Minería',
      'Gerencia Ferrocarril Ciudad Piar',
      'Gerencia de Planta de Concentración'
    ]
  },
  {
    grupo: 'Gerencia General Operaciones Puerto Ordaz',
    gerencias: [
      'Gerencia General Operaciones Puerto Ordaz',
      'Gerencia Procesamiento de Mineral de Hierro',
      'Gerencia Ferrocarril Puerto Ordaz'
    ]
  },
  {
    grupo: 'Gerencia General Operaciones Siderúrgicas',
    gerencias: [
      'Gerencia General Operaciones Siderúrgicas',
      'Gerencia de Planta de Pellas',
      'Gerencia de Planta de Briquetas'
    ]
  },
  {
    grupo: 'Gerencia General de Personal',
    gerencias: [
      'Gerencia General de Personal',
      'Gerencia de Talento Humano',
      'Gerencia de Relaciones Laborales',
      'Gerencia de Servicios (Personal)',
      'Gerencia de Administración de Beneficios',
      'Gerencia de Administración Educativa'
    ]
  },
  {
    grupo: 'Gerencia General de Comercialización y Ventas',
    gerencias: [
      'Gerencia General de Comercialización y Ventas',
      'Gerencia Comercialización',
      'Gerencia de Ventas',
      'Gerencia Muelle y Transporte Fluvial'
    ]
  },
  {
    grupo: 'Gerencia General de Administración y Finanzas',
    gerencias: [
      'Gerencia General de Administración y Finanzas',
      'Gerencia de Administración',
      'Gerencia de Finanzas',
      'Gerencia Control de Propiedades',
      'Gerencia Administración de Seguros'
    ]
  },
  {
    grupo: 'Gerencia General de Ingeniería y Proyectos',
    gerencias: [
      'Gerencia General de Ingeniería y Proyectos',
      'Gerencia de Ingeniería',
      'Gerencia de Proyectos'
    ]
  },
  {
    grupo: 'Gerencia General de Logística',
    gerencias: [
      'Gerencia General de Logística',
      'Gerencia de Procura',
      'Gerencia de Materiales y Aduana'
    ]
  },
  {
    grupo: 'Gerencia General de Desarrollo Endógeno y Social',
    gerencias: [
      'Gerencia General de Desarrollo Endógeno y Social',
      'Gerencia de Desarrollo Endógeno y Social Piar Caroní',
      'Gerencia de Desarrollo Endógeno y Social Bolivariano Angostura'
    ]
  },
  {
    grupo: 'Gerencia General de Servicios y Transporte',
    gerencias: [
      'Gerencia General de Servicios y Transporte',
      'Gerencia de Servicios',
      'Gerencia de Transporte'
    ]
  }
]

export const LISTA_GERENCIAS_FMO: string[] = Array.from(
  new Set(GRUPOS_GERENCIAS_FMO.flatMap((g) => g.gerencias))
)

