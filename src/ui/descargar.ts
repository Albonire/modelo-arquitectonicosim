/**
 * Entrega un archivo generado al usuario. Dentro del visor de artefactos de Claude las
 * descargas directas estan bloqueadas y se usa su capacidad "downloads"; abierto como
 * archivo local o en un servidor propio, se usa un enlace de descarga normal.
 */
type Guardar = { save(r: { filename: string; data: string }): Promise<unknown> };
type ClaudeGlobal = { use?: (nombre: string) => Promise<unknown> };

let capacidad: Promise<Guardar | null> | null = null;

function obtenerCapacidad(): Promise<Guardar | null> {
  const c = (window as unknown as { claude?: ClaudeGlobal }).claude;
  if (!c?.use) return Promise.resolve(null);
  capacidad ??= c
    .use('downloads')
    .then((ns) => (ns as Guardar | null) ?? null)
    .catch(() => null);
  return capacidad;
}

export type ResultadoDescarga = 'guardado' | 'cancelado' | 'no-disponible';

export async function descargar(nombre: string, texto: string, mime: string): Promise<ResultadoDescarga> {
  const ns = await obtenerCapacidad();
  if (ns) {
    try {
      await ns.save({ filename: nombre, data: texto });
      return 'guardado';
    } catch (e) {
      const code = (e as { code?: string }).code;
      return code === 'declined' || code === 'rate_limited' ? 'cancelado' : 'no-disponible';
    }
  }
  const enMarco = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: mime }));
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  return enMarco ? 'no-disponible' : 'guardado';
}
