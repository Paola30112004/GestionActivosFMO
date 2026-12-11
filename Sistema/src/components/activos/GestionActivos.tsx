import { useState } from 'react'
import { EscanerYBusqueda } from './EscanerYBusqueda'
import { DetalleActivo } from './DetalleActivo'
import { ModalRegistrarActivo } from './ModalRegistrarActivo'
import type { EquipoTI } from '../../types/database'

export interface GestionActivosProps {
  tecnicoNombre?: string
  tecnicoId?: string
}

/**
 * Módulo contenedor de Gestión de Activos.
 * Orquesta la navegación entre:
 * - Buscador Global / Scanner QR
 * - Registro de Nuevos Activos Retirados (RF01 / RF02 / RF03)
 * - Expediente Único del Activo (con Línea de Tiempo, Devoluciones y Modal de Fallas)
 */
export function GestionActivos({ tecnicoNombre, tecnicoId }: GestionActivosProps) {
  const [equipoSeleccionadoId, setEquipoSeleccionadoId] = useState<string | null>(null)
  const [modalRegistroAbierto, setModalRegistroAbierto] = useState(false)

  if (equipoSeleccionadoId) {
    return (
      <DetalleActivo
        equipoId={equipoSeleccionadoId}
        onVolver={() => setEquipoSeleccionadoId(null)}
        tecnicoNombre={tecnicoNombre}
        tecnicoId={tecnicoId}
      />
    )
  }

  return (
    <>
      <EscanerYBusqueda
        onSeleccionarEquipo={(id: string) => setEquipoSeleccionadoId(id)}
        onAbrirRegistroActivo={() => setModalRegistroAbierto(true)}
      />

      {modalRegistroAbierto && (
        <ModalRegistrarActivo
          abierto={modalRegistroAbierto}
          onCerrar={() => setModalRegistroAbierto(false)}
          onActivoCreado={(nuevo: EquipoTI) => {
            setEquipoSeleccionadoId(nuevo.id)
          }}
          tecnicoId={tecnicoId}
          tecnicoNombre={tecnicoNombre}
        />
      )}
    </>
  )
}
