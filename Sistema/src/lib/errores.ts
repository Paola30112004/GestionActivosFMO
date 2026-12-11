const PATRON_DETALLE_TECNICO =
  /postgres|supabase|pgrst|relation\s|column\s|constraint|violates|foreign key|duplicate key|invalid input syntax|uuid|schema|record\s+"|function\s+public\.|row-level security|\brls\b|\bjwt\b|\bsmtp\b|rate limit|\b429\b|\b500\b|permission denied|syntax error/i

/**
 * Devuelve un mensaje genérico seguro para mostrar al usuario,
 * evitando exponer nombres de tablas, columnas o errores internos de PostgreSQL.
 */
export function obtenerMensajeErrorSeguro(err: unknown, mensajePorDefecto: string): string {
  if (!err) return mensajePorDefecto

  const codigo = typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : ''
  const raw =
    typeof err === 'string'
      ? err
      : typeof err === 'object' && 'message' in err
        ? String((err as { message?: unknown }).message || '')
        : ''

  if (raw) {
    console.error('[Error técnico]', codigo || 'SIN_CODIGO', raw)
  }

  if (codigo === '23505') {
    return 'Ya existe un registro con ese dato. Verifique e intente nuevamente.'
  }
  if (codigo === '23503') {
    return 'No se pudo completar la operación porque un registro relacionado no es válido.'
  }
  if (codigo === '42501') {
    return 'No tiene permisos suficientes para realizar esta operación.'
  }
  if (/failed to fetch|networkerror|network request failed/i.test(raw)) {
    return 'No se pudo conectar con el servidor. Verifique su conexión e intente nuevamente.'
  }

  const limpio = raw.trim()
  if (limpio && limpio.length <= 160 && !PATRON_DETALLE_TECNICO.test(limpio)) {
    return limpio
  }

  return mensajePorDefecto
}

