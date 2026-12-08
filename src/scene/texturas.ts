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

/**
 * Tablero de la mesa: roble aceitado en 4 tablas a lo largo de u. Veta "de catedral"
 * deformada con ruido, rayas finas estiradas en la direccion de la fibra y juntas entre tablas.
 */
export function texMadera(): THREE.CanvasTexture {
  return memo('madera', () => {
    const r = new Ruido(256, 11);
    const r2 = new Ruido(512, 12);
    const tablas = 4;
    const tonos: RGB[] = [
      [190, 146, 101],
      [176, 132, 90],
      [196, 154, 108],
      [182, 138, 94],
    ];
    return aTextura(
      pintar(1024, 1024, (u, v) => {
        const fv = v * tablas;
        const k = Math.floor(fv);
        const w = fv - k; // posicion dentro de la tabla
        const base = tonos[k % tablas];
        // anillos de crecimiento: lineas casi paralelas que se curvan
        const d = r.fbm(u * 0.5 + k * 0.17, w * 0.25 + k * 0.31, 4, 2) * 3.2;
        const anillo = Math.abs(Math.sin((w * 7 + d + Math.pow(Math.abs(u - 0.3 - k * 0.1) * 1.4, 2)) * Math.PI));
        const tardio = Math.pow(1 - anillo, 7);
        // fibra fina: ruido muy estirado a lo largo de la tabla
        const fibra = r2.fbm(u * 0.25, v, 3, 64) - 0.5;
        // junta oscura entre tablas
        const junta = Math.min(w, 1 - w) < 0.004 ? 0.55 : Math.min(w, 1 - w) < 0.009 ? 0.85 : 1;
        const t = 1 - tardio * 0.33 + fibra * 0.16;
        return [base[0] * t * junta, base[1] * t * junta, base[2] * t * junta];
      }),
    );
  });
}

/**
 * Tapete de corte verde (90 x 60 cm) con cuadricula de 1 cm, lineas de 5 cm, reglas en el borde
 * y guias a 45 y 60 grados: el que se usa para cortar maquetas, y sirve de escala.
 */
export function texTapete(): THREE.CanvasTexture {
  return memo('tapete', () => {
    const pxcm = 20;
    const W = 90 * pxcm;
    const H = 60 * pxcm;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d')!;
    x.fillStyle = '#2d5a4c';
    x.fillRect(0, 0, W, H);
    // moteado leve del caucho
    const rand = prng(81);
    for (let i = 0; i < 26000; i++) {
      x.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},${0.03 + rand() * 0.04})`;
      x.fillRect(rand() * W, rand() * H, 1 + rand() * 2, 1 + rand() * 2);
    }
    const linea = (x0: number, y0: number, x1: number, y1: number, ancho: number, a: number) => {
      x.strokeStyle = `rgba(214, 236, 222, ${a})`;
      x.lineWidth = ancho;
      x.beginPath();
      x.moveTo(x0, y0);
      x.lineTo(x1, y1);
      x.stroke();
    };
    const m = 2 * pxcm; // margen de las reglas
    for (let i = 0; i <= 86; i++) {
      const px = m + i * pxcm;
      if (px > W - m + 0.5) break;
      linea(px, m, px, H - m, i % 5 === 0 ? 1.6 : 0.8, i % 5 === 0 ? 0.55 : 0.28);
    }
    for (let j = 0; j <= 56; j++) {
      const py = m + j * pxcm;
      if (py > H - m + 0.5) break;
      linea(m, py, W - m, py, j % 5 === 0 ? 1.6 : 0.8, j % 5 === 0 ? 0.55 : 0.28);
    }
    // guias diagonales
    for (const ang of [45, -45, 60, -60]) {
      const t = Math.tan((ang * Math.PI) / 180);
      linea(W / 2 - H / 2 / t, 0, W / 2 + H / 2 / t, H, 1, 0.16);
    }
    // reglas: marcas de mm y numeros cada cm
    x.fillStyle = 'rgba(226, 242, 232, 0.85)';
    x.font = `600 ${Math.round(pxcm * 0.55)}px Inter, Arial, sans-serif`;
    x.textAlign = 'center';
    for (let mm = 0; mm <= 860; mm++) {
      const px = m + (mm * pxcm) / 10;
      const largo = mm % 10 === 0 ? pxcm * 0.7 : mm % 5 === 0 ? pxcm * 0.45 : pxcm * 0.28;
      linea(px, H - m * 0.15, px, H - m * 0.15 - largo, 1, 0.7);
      linea(px, m * 0.15, px, m * 0.15 + largo, 1, 0.7);
      if (mm % 10 === 0 && mm > 0 && mm < 860) x.fillText(String(mm / 10), px, H - m * 0.15 - pxcm * 0.95);
    }
    for (let mm = 0; mm <= 560; mm++) {
      const py = m + (mm * pxcm) / 10;
      const largo = mm % 10 === 0 ? pxcm * 0.7 : mm % 5 === 0 ? pxcm * 0.45 : pxcm * 0.28;
      linea(m * 0.15, py, m * 0.15 + largo, py, 1, 0.7);
      linea(W - m * 0.15, py, W - m * 0.15 - largo, py, 1, 0.7);
    }
    x.font = `700 ${Math.round(pxcm * 0.6)}px Inter, Arial, sans-serif`;
    x.textAlign = 'left';
    x.fillStyle = 'rgba(226, 242, 232, 0.6)';
    x.fillText('TAPETE DE CORTE A1  ·  cm', m + pxcm * 0.4, m - pxcm * 0.55);
    return aTextura(c, true, false);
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
        const s = (n - 0.5) * 56 + (rand() - 0.5) * 26 + franja * 4;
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

/**
 * Fachada de villa de Harvestehude: una bahia (3,2 m) por un piso (3,4 m) por tesela.
 * Revoque claro, ventana alta con marco blanco, cruz, alfeizar y cornisa entre pisos.
 */
export function texVilla(seed: number): THREE.CanvasTexture {
  return memo('villa' + seed, () => {
    const rand = prng(seed);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const x = c.getContext('2d')!;
    const tono = 232 + rand() * 14;
    x.fillStyle = `rgb(${tono}, ${tono - 5}, ${tono - 14})`;
    x.fillRect(0, 0, 256, 256);
    // textura del revoque
    for (let i = 0; i < 3000; i++) {
      x.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '90,80,70'},${rand() * 0.05})`;
      x.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    // cornisa (abajo de la tesela = linea de piso)
    x.fillStyle = 'rgba(255,255,255,0.9)';
    x.fillRect(0, 238, 256, 10);
    x.fillStyle = 'rgba(0,0,0,0.12)';
    x.fillRect(0, 248, 256, 4);
    // ventana: 1,2 m x 2,0 m centrada
    const vx = 80;
    const vy = 52;
    const vw = 96;
    const vh = 150;
    x.fillStyle = 'rgba(0,0,0,0.18)'; // jamba en sombra
    x.fillRect(vx - 6, vy - 6, vw + 12, vh + 12);
    const vid = x.createLinearGradient(vx, vy, vx + vw, vy + vh);
    vid.addColorStop(0, '#4d5d6e');
    vid.addColorStop(0.45, '#2b3846');
    vid.addColorStop(1, '#3c4a59');
    x.fillStyle = vid;
    x.fillRect(vx, vy, vw, vh);
    // reflejo
    x.fillStyle = 'rgba(200,220,240,0.16)';
    x.beginPath();
    x.moveTo(vx, vy + vh * 0.55);
    x.lineTo(vx + vw * 0.6, vy);
    x.lineTo(vx + vw, vy);
    x.lineTo(vx, vy + vh);
    x.fill();
    x.strokeStyle = '#f7f6f2';
    x.lineWidth = 7;
    x.strokeRect(vx, vy, vw, vh);
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(vx + vw / 2, vy);
    x.lineTo(vx + vw / 2, vy + vh);
    x.moveTo(vx, vy + vh * 0.32);
    x.lineTo(vx + vw, vy + vh * 0.32);
    x.stroke();
    // alfeizar y dintel
    x.fillStyle = '#fbfaf6';
    x.fillRect(vx - 10, vy + vh + 4, vw + 20, 8);
    x.fillRect(vx - 8, vy - 16, vw + 16, 9);
    return aTextura(c);
  });
}

/** Asfalto con linea central discontinua (la calle va a lo largo de v). */
export function texCalle(): THREE.CanvasTexture {
  return memo('calle', () => {
    const r = new Ruido(128, 91);
    const rand = prng(92);
    return aTextura(
      pintar(128, 512, (u, v) => {
        const n = (r.fbm(u, v, 4, 4) - 0.5) * 18 + (rand() - 0.5) * 16;
        const centro = Math.abs(u - 0.5) < 0.008 && v % 0.5 < 0.25;
        const borde = Math.abs(u - 0.07) < 0.006 || Math.abs(u - 0.93) < 0.006;
        if (centro || borde) return [214 + n * 0.3, 212 + n * 0.3, 204 + n * 0.3];
        return [72 + n, 74 + n, 77 + n];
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
