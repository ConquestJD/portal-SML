const TOO_LARGE = 'El archivo supera el tamaño permitido.';

/**
 * Motivo que da la API al rechazar un archivo. Solo usa su texto en 400 y 413:
 * en los demás errores no habla del archivo, y en un 500 puede traer detalles internos.
 */
export function uploadErrorMessage(err: unknown, fallback: string): string {
  const { status, error } = (err ?? {}) as {
    status?: number;
    error?: { error?: { message?: string | string[] } } | null;
  };
  if (status !== 400 && status !== 413) return fallback;

  const message = error?.error?.message;
  const text = (Array.isArray(message) ? message.join('. ') : (message ?? '')).trim();
  if (status === 413) return !text || text === 'File too large' ? TOO_LARGE : text;
  return text || fallback;
}
