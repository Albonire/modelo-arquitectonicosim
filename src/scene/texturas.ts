/**
 * Texturas procedurales (sin archivos externos): madera, MDF, pino, arcilla, cesped,
 * concreto, tejido de la membrana y portadas de libros.
 */
import * as THREE from 'three';

export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruido de valor 2D periodico (para que las texturas se repitan sin costura). */
export class Ruido {
  private g: Float32Array;
  constructor(
    private per: number,
    seed: number,
  ) {
    const r = prng(seed);
    this.g = new Float32Array(per * per).map(() => r());
  }
  private v(x: number, y: number): number {
    const p = this.per;
    return this.g[(((y % p) + p) % p) * p + (((x % p) + p) % p)];
  }
  muestra(x: number, y: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = this.v(xi, yi);
    const b = this.v(xi + 1, yi);
    const c = this.v(xi, yi + 1);
    const d = this.v(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  /** fbm en [0,1). u, v en [0,1) con periodo exacto. */
  fbm(u: number, v: number, octavas = 4, base = 4): number {
    let s = 0;
    let amp = 0.5;
    let f = base;
    let norm = 0;
    for (let o = 0; o < octavas; o++) {
      s += amp * this.muestraPer(u * f, v * f, f);
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return s / norm;
  }
  private muestraPer(x: number, y: number, f: number): number {
    // periodo f dentro de la grilla
    const k = this.per / f;
    return this.muestra(x * k, y * k);
  }
}

function lienzo(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D; img: ImageData } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  return { c, ctx, img };
}

function aTextura(c: HTMLCanvasElement, srgb = true, repetir = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

type RGB = [number, number, number];
const mezcla = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function pintar(w: number, h: number, f: (u: number, v: number) => RGB): HTMLCanvasElement {
  const { c, ctx, img } = lienzo(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = f(x / w, y / h);
      const i = (y * w + x) * 4;
      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, b));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Mapa normal a partir de una funcion de altura (en [0,1]). */
function normalDesdeAltura(w: number, h: number, alt: (u: number, v: number) => number, fuerza: number): THREE.CanvasTexture {
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = alt(x / w, y / h);
  const c = pintar(w, h, (u, v) => {
    const x = Math.round(u * w);
    const y = Math.round(v * h);
    const at = (xx: number, yy: number) => H[(((yy + h) % h) * w + ((xx + w) % w)) | 0];
    const dx = (at(x + 1, y) - at(x - 1, y)) * fuerza;
    const dy = (at(x, y + 1) - at(x, y - 1)) * fuerza;
    const n = new THREE.Vector3(-dx, -dy, 1).normalize();
    return [(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255];
  });
  return aTextura(c, false);
}

const cache = new Map<string, THREE.Texture>();
function memo<T extends THREE.Texture>(k: string, f: () => T): T {
  if (!cache.has(k)) cache.set(k, f());
  return cache.get(k) as T;
}

/** Madera de la mesa (nogal claro). Vetas a lo largo de u. */
export function texMadera(): THREE.CanvasTexture {
  return memo('madera', () => {
    const r = new Ruido(256, 11);
    const r2 = new Ruido(256, 12);
    const claro: RGB = [176, 128, 86];
    const oscuro: RGB = [104, 66, 40];
    return aTextura(
      pintar(1024, 1024, (u, v) => {
        const dist = r.fbm(u, v, 4, 4) * 6;
        const veta = Math.sin((v * 46 + dist) * Math.PI);
        const t = Math.pow(Math.abs(veta), 0.6);
        const poros = r2.fbm(u, v, 3, 64) * 0.25;
        const c = mezcla(oscuro, claro, t * 0.75 + 0.25 - poros);
        return c;
      }),
    );
  });
}

/** MDF: marron claro con moteado fino de fibra. */
export function texMDF(): THREE.CanvasTexture {
  return memo('mdf', () => {
    const r = new Ruido(512, 21);
    const rand = prng(22);
    const base: RGB = [184, 146, 104];
    return aTextura(
      pintar(512, 512, (u, v) => {
        const n = r.fbm(u, v, 3, 16);
        const m = rand();
        const s = (n - 0.5) * 22 + (m - 0.5) * 26;
        return [base[0] + s, base[1] + s * 0.9, base[2] + s * 0.8];
      }),
    );
  });
}

/** Canto del MDF: mas oscuro y aspero. */
export function texCantoMDF(): THREE.CanvasTexture {
  return memo('cantoMdf', () => {
    const rand = prng(23);
    const r = new Ruido(256, 24);
    const base: RGB = [150, 112, 76];
    return aTextura(
      pintar(256, 256, (u, v) => {
        const s = (rand() - 0.5) * 40 + (r.fbm(u, v, 2, 32) - 0.5) * 30;
        return [base[0] + s, base[1] + s * 0.85, base[2] + s * 0.7];
      }),
    );
  });
}

/** Pino: amarillo claro con vetas a lo largo de v (eje del liston). */
export function texPino(seed = 31): THREE.CanvasTexture {
  return memo('pino' + seed, () => {
    const r = new Ruido(256, seed);
    const claro: RGB = [232, 200, 150];
    const oscuro: RGB = [196, 150, 96];
    return aTextura(
      pintar(256, 512, (u, v) => {
        const d = r.fbm(u, v, 3, 4) * 3;
        const veta = Math.abs(Math.sin((u * 9 + d) * Math.PI));
        const t = Math.pow(veta, 3);
        return mezcla(claro, oscuro, t * 0.8);
      }),
    );
  });
}

/** Tierra batida (arcilla) con huellas de cepillo. */
export function texArcilla(): THREE.CanvasTexture {
  return memo('arcilla', () => {
    const r = new Ruido(512, 41);
    const rand = prng(42);
    const base: RGB = [184, 84, 52];
    return aTextura(
      pintar(1024, 1024, (u, v) => {
        const n = r.fbm(u, v, 5, 8);
        const cep = Math.sin(v * Math.PI * 2 * 300 + r.fbm(u, v, 2, 4) * 20) * 0.5 + 0.5;
        const s = (n - 0.5) * 40 + (rand() - 0.5) * 18 + cep * 6;
        return [base[0] + s, base[1] + s * 0.6, base[2] + s * 0.45];
      }),
    );
  });
}

/** Cesped con franjas de corte. */
export function texCesped(): THREE.CanvasTexture {
  return memo('cesped', () => {
    const r = new Ruido(512, 51);
    const rand = prng(52);
    return aTextura(
      pintar(512, 512, (u, v) => {
        const n = r.fbm(u, v, 5, 8);
        const franja = Math.floor(u * 8) % 2 ? 1 : 0;
        const s = (n - 0.5) * 50 + (rand() - 0.5) * 30 + franja * 10;
        return [58 + s * 0.6, 96 + s, 46 + s * 0.4];
      }),
    );
  });
}

export function texConcreto(): THREE.CanvasTexture {
  return memo('concreto', () => {
    const r = new Ruido(256, 61);
    const rand = prng(62);
    return aTextura(
      pintar(512, 512, (u, v) => {
        const n = r.fbm(u, v, 5, 4);
        const s = (n - 0.5) * 40 + (rand() - 0.5) * 16;
        return [172 + s, 170 + s, 164 + s];
      }),
    );
  });
}

/** Mapa normal del tejido de poliester (trama y urdimbre). */
export function normalTejido(): THREE.CanvasTexture {
  return memo('tejido', () =>
    normalDesdeAltura(
      256,
      256,
      (u, v) => {
        const a = Math.sin(u * Math.PI * 64);
        const b = Math.sin(v * Math.PI * 64);
        return 0.5 + 0.25 * a * (b > 0 ? 1 : -1) + 0.25 * b * (a > 0 ? -1 : 1);
      },
      1.2,
    ),
  );
}

/** Mapa normal de cable trenzado (helice). */
export function normalTrenzado(): THREE.CanvasTexture {
  return memo('trenzado', () =>
    normalDesdeAltura(128, 128, (u, v) => 0.5 + 0.5 * Math.sin((u * 4 + v * 4) * Math.PI * 2), 2.5),
  );
}

/** Vidrio de fachada con montantes. */
export function texFachada(): THREE.CanvasTexture {
  return memo('fachada', () => {
    const r = new Ruido(64, 71);
    return aTextura(
      pintar(512, 512, (u, v) => {
        const mu = (u * 8) % 1;
        const mv = (v * 4) % 1;
        const marco = mu < 0.04 || mv < 0.05;
        if (marco) return [205, 208, 212];
        const refl = r.fbm(u, v, 3, 2);
        const g = 70 + refl * 60 + (1 - v) * 30;
        return [g * 0.82, g * 0.92, g];
      }),
    );
  });
}

/** Fachada de villas (revoque claro con ventanas). */
export function texVilla(seed: number): THREE.CanvasTexture {
  return memo('villa' + seed, () => {
    const rand = prng(seed);
    const tono = 228 + rand() * 20;
    return aTextura(
      pintar(256, 256, (u, v) => {
        const cu = (u * 6) % 1;
        const cv = (v * 4) % 1;
        const vent = cu > 0.3 && cu < 0.7 && cv > 0.25 && cv < 0.8;
        if (vent) return [62, 74, 88];
        return [tono, tono - 4, tono - 12];
      }),
    );
  });
}

/** Lomo/portada de libro con titulo. */
export function texLibro(titulo: string, color: string, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 128);
  // textura de tela
  const rand = prng(seed);
  for (let k = 0; k < 2500; k++) {
    ctx.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},${rand() * 0.05})`;
    ctx.fillRect(rand() * 512, rand() * 128, 2, 1);
  }
  ctx.fillStyle = 'rgba(255,240,200,0.92)';
  ctx.font = '600 44px Inter, "Segoe UI", Roboto, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(titulo, 28, 66);
  ctx.fillStyle = 'rgba(255,240,200,0.55)';
  ctx.fillRect(28, 18, 456, 3);
  ctx.fillRect(28, 108, 456, 3);
  return aTextura(c, true, false);
}

/** Canto de hojas (crema con lineas). */
export function texHojas(): THREE.CanvasTexture {
  return memo('hojas', () =>
    aTextura(
      pintar(64, 256, (_u, v) => {
        const l = Math.sin(v * 256 * Math.PI * 0.9) * 6;
        return [236 + l, 228 + l, 206 + l];
      }),
    ),
  );
}
