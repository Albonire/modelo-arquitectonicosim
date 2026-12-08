/**
 * Niveles de calidad y recuperacion ante fallos de la GPU.
 *
 * Hay tres niveles. Se elige uno al arrancar segun la GPU y lo que paso antes en esta
 * pestana. Si el contexto WebGL se pierde (la GPU se reinicia por sobrecarga), si los
 * cuadros salen en negro o si el bucle de dibujo falla, se recarga la pagina un nivel
 * mas abajo. Tras varios fallos seguidos se deja de recargar y se explica que hacer.
 */

export type Nivel = 0 | 1 | 2;

export interface Perfil {
  nombre: 'alta' | 'media' | 'baja';
  /** Tope de devicePixelRatio. */
  prMax: number;
  /** Muestras de MSAA del render principal. */
  muestras: number;
  /** Oclusion ambiental (GTAO) en la maqueta. */
  ao: boolean;
  bloom: boolean;
  sombraEstadio: number;
  sombraMaqueta: number;
}

export const PERFILES: Record<Nivel, Perfil> = {
  0: { nombre: 'alta', prMax: 2, muestras: 4, ao: true, bloom: true, sombraEstadio: 4096, sombraMaqueta: 2048 },
  1: { nombre: 'media', prMax: 1.5, muestras: 2, ao: false, bloom: true, sombraEstadio: 2048, sombraMaqueta: 1024 },
  2: { nombre: 'baja', prMax: 1, muestras: 0, ao: false, bloom: false, sombraEstadio: 1024, sombraMaqueta: 1024 },
};

const CLAVE_NIVEL = 'rothenbaum.nivel';
const CLAVE_FALLOS = 'rothenbaum.fallos';
/** Recargas automaticas permitidas por pestana antes de rendirse. */
const MAX_FALLOS = 3;

function leer(clave: string): number {
  try {
    return Number(sessionStorage.getItem(clave)) || 0;
  } catch {
    return 0;
  }
}

function escribir(clave: string, v: number): void {
  try {
    sessionStorage.setItem(clave, String(v));
  } catch {
    /* almacenamiento no disponible */
  }
}

/** Nombre de la GPU tal como lo informa el navegador (puede venir vacio o enmascarado). */
export function nombreGPU(gl: WebGL2RenderingContext): string {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return typeof r === 'string' ? r : '';
  } catch {
    return '';
  }
}

/**
 * Nivel de arranque. Orden de prioridad: ?calidad= en la URL, lo que dejo un fallo
 * anterior en esta pestana, y por ultimo la GPU y el tipo de pantalla.
 */
export function nivelInicial(gl: WebGL2RenderingContext, tactil: boolean): Nivel {
  const q = new URLSearchParams(location.search).get('calidad');
  if (q === 'alta') return 0;
  if (q === 'media') return 1;
  if (q === 'baja') return 2;
  let n = 0;
  const gpu = nombreGPU(gl).toLowerCase();
  // render por software: la CPU hace de GPU y todo va muy lento
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(gpu)) n = 2;
  // GPU integradas antiguas y celulares
  else if (tactil || /intel.*(hd|uhd) graphics|mali-[gt]\d|adreno \(tm\) [1-5]\d\d|powervr/.test(gpu)) n = 1;
  return Math.max(n, Math.min(2, leer(CLAVE_NIVEL))) as Nivel;
}

/**
 * Registra un fallo grave y recarga un nivel mas abajo. Devuelve false si ya se
 * agotaron los reintentos (la pagina no se recarga y hay que avisar al usuario).
 */
export function recargarMasLiviano(nivel: Nivel, bajar = true): boolean {
  const fallos = leer(CLAVE_FALLOS) + 1;
  escribir(CLAVE_FALLOS, fallos);
  escribir(CLAVE_NIVEL, Math.min(2, nivel + (bajar ? 1 : 0)));
  if (fallos > MAX_FALLOS) return false;
  location.reload();
  return true;
}

/** Tras un rato funcionando bien se olvida el contador de fallos (no el nivel). */
export function marcarEstable(): void {
  escribir(CLAVE_FALLOS, 0);
}

/** Si la GPU puede dibujar en texturas de coma flotante (lo usa el postproceso). */
export function admiteFlotante(gl: WebGL2RenderingContext): boolean {
  return !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
}
