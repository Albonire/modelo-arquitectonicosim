/**
 * Geometria derivada de la maqueta. La usan el modelo de elementos finitos, la teoria,
 * la escena 3D y las plantillas de corte, para que los cuatro hablen de lo mismo.
 */
import type { ParamsMaqueta } from '../config/maqueta';

export interface GeomMaqueta {
  n: number;
  forma: 'circular' | 'poligonal';
  /** Angulo de cada eje (rad). */
  ejes: number[];
  /** Radio del eje del aro exterior y altura de su centro. */
  Ro: number;
  yo: number;
  Ri: number;
  yi: number;
  /** Radio del eje de los mastiles (pegados por fuera del aro interior). */
  Rm: number;
  yTop: number;
  yBot: number;
  /** Radio de anclaje de los radios en el disco (ranuras) y altura del disco. */
  rh: number;
  yh: number;
  /** Altura de la cara superior de la mesa. */
  yMesa: number;
  p: ParamsMaqueta;
}

/** Radio del eje a partir del diametro dado (borde exterior o eje). */
export function radioEje(D: number, ancho: number, forma: 'circular' | 'poligonal', ref: 'exterior' | 'eje', n: number): number {
  if (ref === 'eje') return D / 2;
  // En el poligono el diametro exterior se mide entre vertices.
  const k = forma === 'poligonal' ? 1 / Math.cos(Math.PI / n) : 1;
  return D / 2 - (ancho / 2) * k;
}

export function geometria(p: ParamsMaqueta): GeomMaqueta {
  const n = p.n;
  const ejes = Array.from({ length: n }, (_, k) => (2 * Math.PI * k) / n + Math.PI / n);
  const Ro = radioEje(p.aroExt.D, p.aroExt.ancho, p.forma, p.referencia, n);
  const Ri = radioEje(p.aroInt.D, p.aroInt.ancho, p.forma, p.referencia, n);
  const yo = p.patas.L + p.aroExt.espesor / 2;
  const yi = yo;
  const Rm = Ri + p.aroInt.ancho / 2 + p.mastiles.lado / 2;
  const yTop = yi + p.mastiles.L / 2;
  const yBot = yi - p.mastiles.L / 2;
  const rh = p.disco.D / 2 - 0.008;
  const yh = yTop - p.disco.desnivel;
  return { n, forma: p.forma, ejes, Ro, yo, Ri, yi, Rm, yTop, yBot, rh, yh, yMesa: 0, p };
}

/** Punto en el aro de radio R a angulo t. En el poligono, sobre la cuerda entre ejes. */
export function puntoAro(R: number, t: number, forma: 'circular' | 'poligonal', n: number): [number, number] {
  if (forma === 'circular') return [R * Math.cos(t), R * Math.sin(t)];
  const paso = (2 * Math.PI) / n;
  const off = Math.PI / n;
  const k = Math.floor((t - off) / paso);
  const a0 = off + k * paso;
  const a1 = a0 + paso;
  const f = (t - a0) / paso;
  const x0 = R * Math.cos(a0);
  const z0 = R * Math.sin(a0);
  const x1 = R * Math.cos(a1);
  const z1 = R * Math.sin(a1);
  return [x0 + (x1 - x0) * f, z0 + (z1 - z0) * f];
}

/** Longitud del vano del aro entre dos ejes (arco o cuerda). */
export function luzVano(R: number, forma: 'circular' | 'poligonal', n: number): number {
  return forma === 'circular' ? (2 * Math.PI * R) / n : 2 * R * Math.sin(Math.PI / n);
}

/** Masa del aro (kg). */
export function masaAro(R: number, ancho: number, espesor: number, rho: number, forma: 'circular' | 'poligonal', n: number): number {
  const per = forma === 'circular' ? 2 * Math.PI * R : 2 * n * R * Math.sin(Math.PI / n);
  return per * ancho * espesor * rho;
}

export function masaDisco(p: ParamsMaqueta): number {
  return Math.PI * (p.disco.D / 2) ** 2 * p.disco.espesor * p.mdf.rho;
}

export function areaNailon(p: ParamsMaqueta): number {
  return (Math.PI / 4) * p.nailon.d ** 2;
}

/** Rigidez axial efectiva del nailon. El trenzado se estira mas: factor 0,6 provisional. */
export function EANailon(p: ParamsMaqueta): number {
  const f = p.nailon.tipo === 'trenzado' ? 0.6 : 1;
  return p.nailon.E * areaNailon(p) * f;
}

/** Masa por metro del nailon (kg/m). */
export function muNailon(p: ParamsMaqueta): number {
  return p.nailon.rho * areaNailon(p) * (p.nailon.tipo === 'trenzado' ? 0.8 : 1);
}
