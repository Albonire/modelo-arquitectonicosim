/**
 * Elementos finitos 3D para la rueda de radios.
 *
 * - Vigas Euler-Bernoulli de 12 GDL (aros, mastiles, patas, disco). Lineales: las
 *   deformaciones de la maqueta son muy pequenas frente a su tamano.
 * - Cables como barras SOLO A TRACCION con geometria no lineal exacta y pretensado
 *   mediante su longitud sin tensar L0. Si L < L0 el cable esta flojo y no aporta.
 * - Newton-Raphson con incrementos de carga y busqueda lineal.
 *
 * Convenciones: unidades SI (m, N, Pa). Eje y vertical hacia arriba.
 * GDL por nodo: ux, uy, uz, rx, ry, rz.
 */
import { Skyline, rcm } from './skyline';

export type Vec3 = [number, number, number];

export interface Seccion {
  A: number;
  /** Inercia para flexion con desplazamiento en z local. */
  Iy: number;
  /** Inercia para flexion con desplazamiento en y local (y local = vector ref). */
  Iz: number;
  J: number;
}

export interface ElemViga {
  i: number;
  j: number;
  E: number;
  G: number;
  sec: Seccion;
  /** Vector de referencia: fija la direccion y local. */
  ref: Vec3;
  /** kg/m */
  masaLineal: number;
  grupo: string;
  eje: number;
}

export interface ElemCable {
  i: number;
  j: number;
  EA: number;
  /** Longitud sin tensar. */
  L0: number;
  /** kg/m */
  masaLineal: number;
  /** Pretensado nominal con el que se calculo L0 (solo informativo). */
  T0: number;
  grupo: string;
  eje: number;
}

export interface ModeloFE {
  /** Coordenadas iniciales, 3 por nodo. */
  x: Float64Array;
  /** Restricciones, 6 por nodo (1 = fijo). */
  fijo: Uint8Array;
  vigas: ElemViga[];
  cables: ElemCable[];
  etiquetas: string[];
}

export interface Resultado {
  /** Desplazamientos, 6 por nodo. */
  u: Float64Array;
  /** Traccion en cada cable (N). */
  T: Float64Array;
  /** Axil en cada viga (N, + traccion). */
  N: Float64Array;
  /** Momento flector maximo (modulo) en cada viga (N m). */
  M: Float64Array;
  /** Reacciones en GDL fijos, 6 por nodo. */
  R: Float64Array;
  convergio: boolean;
  iteraciones: number;
  residuo: number;
}

export interface OpcionesSolver {
  pasos?: number;
  maxIter?: number;
  tolRel?: number;
  /** Solucion previa para arrancar (acelera la respuesta interactiva). */
  u0?: Float64Array;
}

export function nNodos(m: ModeloFE): number {
  return m.x.length / 3;
}

/** Peso propio concentrado en los nudos (mitad de cada elemento a cada extremo). */
export function cargaPesoPropio(m: ModeloFE, g = 9.81): Float64Array {
  const F = new Float64Array(nNodos(m) * 6);
  const add = (i: number, j: number, masaLineal: number) => {
    const L = dist(m.x, i, j);
    const w = (masaLineal * L * g) / 2;
    F[i * 6 + 1] -= w;
    F[j * 6 + 1] -= w;
  };
  for (const e of m.vigas) add(e.i, e.j, e.masaLineal);
  for (const c of m.cables) add(c.i, c.j, c.masaLineal);
  return F;
}

function dist(x: Float64Array, i: number, j: number): number {
  const dx = x[j * 3] - x[i * 3];
  const dy = x[j * 3 + 1] - x[i * 3 + 1];
  const dz = x[j * 3 + 2] - x[i * 3 + 2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Ejes locales de una viga: filas de R son ex, ey, ez en coordenadas globales. */
export function ejesLocales(x: Float64Array, e: ElemViga): { R: Float64Array; L: number } {
  const dx = x[e.j * 3] - x[e.i * 3];
  const dy = x[e.j * 3 + 1] - x[e.i * 3 + 1];
  const dz = x[e.j * 3 + 2] - x[e.i * 3 + 2];
  const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const ex: Vec3 = [dx / L, dy / L, dz / L];
  let v = e.ref;
  // si ref es casi paralelo al elemento, usar otro
  const par = Math.abs(ex[0] * v[0] + ex[1] * v[1] + ex[2] * v[2]);
  if (par > 0.999) v = Math.abs(ex[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let ez: Vec3 = [ex[1] * v[2] - ex[2] * v[1], ex[2] * v[0] - ex[0] * v[2], ex[0] * v[1] - ex[1] * v[0]];
  const nz = Math.hypot(ez[0], ez[1], ez[2]);
  ez = [ez[0] / nz, ez[1] / nz, ez[2] / nz];
  const ey: Vec3 = [ez[1] * ex[2] - ez[2] * ex[1], ez[2] * ex[0] - ez[0] * ex[2], ez[0] * ex[1] - ez[1] * ex[0]];
  const R = new Float64Array([...ex, ...ey, ...ez]);
  return { R, L };
}

/** Rigidez local 12x12 de la viga (fila mayor). */
export function rigidezLocalViga(E: number, G: number, s: Seccion, L: number): Float64Array {
  const k = new Float64Array(144);
  const set = (r: number, c: number, v: number) => {
    k[r * 12 + c] = v;
    k[c * 12 + r] = v;
  };
  const EA = (E * s.A) / L;
  const GJ = (G * s.J) / L;
  const z12 = (12 * E * s.Iz) / L ** 3;
  const z6 = (6 * E * s.Iz) / L ** 2;
  const z4 = (4 * E * s.Iz) / L;
  const z2 = (2 * E * s.Iz) / L;
  const y12 = (12 * E * s.Iy) / L ** 3;
  const y6 = (6 * E * s.Iy) / L ** 2;
  const y4 = (4 * E * s.Iy) / L;
  const y2 = (2 * E * s.Iy) / L;
  set(0, 0, EA);
  set(0, 6, -EA);
  set(6, 6, EA);
  set(3, 3, GJ);
  set(3, 9, -GJ);
  set(9, 9, GJ);
  // flexion en el plano xy (uy, rz)
  set(1, 1, z12);
  set(1, 5, z6);
  set(1, 7, -z12);
  set(1, 11, z6);
  set(5, 5, z4);
  set(5, 7, -z6);
  set(5, 11, z2);
  set(7, 7, z12);
  set(7, 11, -z6);
  set(11, 11, z4);
  // flexion en el plano xz (uz, ry)
  set(2, 2, y12);
  set(2, 4, -y6);
  set(2, 8, -y12);
  set(2, 10, -y6);
  set(4, 4, y4);
  set(4, 8, y6);
  set(4, 10, y2);
  set(8, 8, y12);
  set(8, 10, y6);
  set(10, 10, y4);
  return k;
}

/** K global = Tt k T con T diagonal por bloques de R (3x3). */
export function rigidezGlobalViga(x: Float64Array, e: ElemViga): { K: Float64Array; R: Float64Array; kl: Float64Array; L: number } {
  const { R, L } = ejesLocales(x, e);
  const kl = rigidezLocalViga(e.E, e.G, e.sec, L);
  // tmp = k * T
  const tmp = new Float64Array(144);
  for (let r = 0; r < 12; r++) {
    for (let b = 0; b < 4; b++) {
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (let q = 0; q < 3; q++) s += kl[r * 12 + b * 3 + q] * R[q * 3 + c];
        tmp[r * 12 + b * 3 + c] = s;
      }
    }
  }
  const K = new Float64Array(144);
  for (let b = 0; b < 4; b++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 12; c++) {
        let s = 0;
        for (let q = 0; q < 3; q++) s += R[q * 3 + r] * tmp[(b * 3 + q) * 12 + c];
        K[(b * 3 + r) * 12 + c] = s;
      }
    }
  }
  return { K, R, kl, L };
}

interface Numeracion {
  eq: Int32Array; // 6 por nodo, -1 si fijo
  neq: number;
  top: Int32Array;
}

function numerar(m: ModeloFE): Numeracion {
  const nn = nNodos(m);
  const fijo = new Uint8Array(m.fijo);
  // nodos sin vigas: sus giros no tienen rigidez, se restringen
  const tieneViga = new Uint8Array(nn);
  for (const e of m.vigas) {
    tieneViga[e.i] = 1;
    tieneViga[e.j] = 1;
  }
  for (let i = 0; i < nn; i++) if (!tieneViga[i]) for (let d = 3; d < 6; d++) fijo[i * 6 + d] = 1;

  const adj: Set<number>[] = Array.from({ length: nn }, () => new Set<number>());
  const link = (i: number, j: number) => {
    adj[i].add(j);
    adj[j].add(i);
  };
  for (const e of m.vigas) link(e.i, e.j);
  for (const c of m.cables) link(c.i, c.j);
  const orden = rcm(adj.map((s) => [...s]));
  const eq = new Int32Array(nn * 6).fill(-1);
  let neq = 0;
  for (const nodo of orden) {
    for (let d = 0; d < 6; d++) if (!fijo[nodo * 6 + d]) eq[nodo * 6 + d] = neq++;
  }
  const top = new Int32Array(neq);
  for (let k = 0; k < neq; k++) top[k] = k;
  const conectar = (i: number, j: number) => {
    let mn = Infinity;
    for (let d = 0; d < 6; d++) {
      const a = eq[i * 6 + d];
      const b = eq[j * 6 + d];
      if (a >= 0) mn = Math.min(mn, a);
      if (b >= 0) mn = Math.min(mn, b);
    }
    for (let d = 0; d < 6; d++) {
      const a = eq[i * 6 + d];
      const b = eq[j * 6 + d];
      if (a >= 0 && top[a] > mn) top[a] = mn;
      if (b >= 0 && top[b] > mn) top[b] = mn;
    }
  };
  for (const e of m.vigas) conectar(e.i, e.j);
  for (const c of m.cables) conectar(c.i, c.j);
  return { eq, neq, top };
}

interface Cache {
  num: Numeracion;
  vigas: { K: Float64Array; R: Float64Array; kl: Float64Array; L: number }[];
  /** Resorte minimo en los giros: evita mecanismos de torsion de barras sueltas. */
  kReg: number;
}

const caches = new WeakMap<ModeloFE, Cache>();

function prepararCache(m: ModeloFE): Cache {
  let c = caches.get(m);
  if (!c) {
    const vigas = m.vigas.map((e) => rigidezGlobalViga(m.x, e));
    let kmax = 0;
    for (const v of vigas) for (const d of [3, 4, 5, 9, 10, 11]) kmax = Math.max(kmax, Math.abs(v.K[d * 12 + d]));
    c = { num: numerar(m), vigas, kReg: kmax * 1e-10 };
    caches.set(m, c);
  }
  return c;
}

/** Fuerzas internas y (opcionalmente) rigidez tangente. */
function ensamblar(m: ModeloFE, c: Cache, u: Float64Array, Fint: Float64Array, K: Skyline | null, T: Float64Array): void {
  const { eq } = c.num;
  Fint.fill(0);
  K?.clear();
  const dofs = new Int32Array(12);
  // vigas lineales
  m.vigas.forEach((e, k) => {
    const { K: Ke } = c.vigas[k];
    for (let d = 0; d < 6; d++) {
      dofs[d] = e.i * 6 + d;
      dofs[6 + d] = e.j * 6 + d;
    }
    for (let r = 0; r < 12; r++) {
      let s = 0;
      for (let q = 0; q < 12; q++) s += Ke[r * 12 + q] * u[dofs[q]];
      Fint[dofs[r]] += s;
    }
    if (K) {
      for (let r = 0; r < 12; r++) {
        const er = eq[dofs[r]];
        if (er < 0) continue;
        for (let q = r; q < 12; q++) {
          const eqq = eq[dofs[q]];
          if (eqq < 0) continue;
          const v = Ke[r * 12 + q];
          if (v !== 0) K.add(er, eqq, v);
        }
      }
    }
  });
  if (K) {
    for (let k = 0; k < eq.length; k++) {
      if (k % 6 >= 3 && eq[k] >= 0) K.add(eq[k], eq[k], c.kReg);
    }
  }
  // cables no lineales
  const x = m.x;
  m.cables.forEach((cb, k) => {
    const i = cb.i;
    const j = cb.j;
    const d0 = x[j * 3] + u[j * 6] - x[i * 3] - u[i * 6];
    const d1 = x[j * 3 + 1] + u[j * 6 + 1] - x[i * 3 + 1] - u[i * 6 + 1];
    const d2 = x[j * 3 + 2] + u[j * 6 + 2] - x[i * 3 + 2] - u[i * 6 + 2];
    const L = Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2);
    const e0 = d0 / L;
    const e1 = d1 / L;
    const e2 = d2 / L;
    const flojo = L <= cb.L0;
    const t = flojo ? 0 : (cb.EA * (L - cb.L0)) / cb.L0;
    T[k] = t;
    const f = [t * e0, t * e1, t * e2];
    for (let d = 0; d < 3; d++) {
      Fint[i * 6 + d] -= f[d];
      Fint[j * 6 + d] += f[d];
    }
    if (K) {
      const ka = flojo ? (cb.EA / cb.L0) * 1e-7 : cb.EA / cb.L0;
      const kg = flojo ? 0 : t / L;
      const ev = [e0, e1, e2];
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          const v = ka * ev[a] * ev[b] + kg * ((a === b ? 1 : 0) - ev[a] * ev[b]);
          if (v === 0) continue;
          const ia = eq[i * 6 + a];
          const ib = eq[i * 6 + b];
          const ja = eq[j * 6 + a];
          const jb = eq[j * 6 + b];
          // bloque [[k, -k], [-k, k]]; add() guarda solo el triangulo superior
          if (ia >= 0 && ib >= 0 && ia <= ib) K.add(ia, ib, v);
          if (ja >= 0 && jb >= 0 && ja <= jb) K.add(ja, jb, v);
          if (ia >= 0 && jb >= 0) {
            // termino cruzado (i,a)-(j,b): se agrega una sola vez por par
            K.add(ia, jb, -v);
          }
        }
      }
    }
  });
}

function residuo(F: Float64Array, Fint: Float64Array, eq: Int32Array, r: Float64Array): number {
  let mx = 0;
  for (let k = 0; k < eq.length; k++) {
    const e = eq[k];
    if (e < 0) continue;
    const v = F[k] - Fint[k];
    r[e] = v;
    const a = Math.abs(v);
    if (a > mx) mx = a;
  }
  return mx;
}

/** Resuelve el equilibrio no lineal bajo la carga F (6 por nodo). */
export function resolver(m: ModeloFE, F: Float64Array, op: OpcionesSolver = {}): Resultado {
  const c = prepararCache(m);
  const { eq, neq, top } = c.num;
  const nn = nNodos(m);
  const pasos = op.pasos ?? 4;
  const maxIter = op.maxIter ?? 40;
  const tolRel = op.tolRel ?? 1e-9;
  const u = op.u0 ? new Float64Array(op.u0) : new Float64Array(nn * 6);
  const Fint = new Float64Array(nn * 6);
  const T = new Float64Array(m.cables.length);
  const K = new Skyline(top);
  const r = new Float64Array(neq);
  const Fp = new Float64Array(nn * 6);
  const uPrueba = new Float64Array(nn * 6);

  // escala de fuerzas para la tolerancia
  let fRef = 0;
  for (let k = 0; k < F.length; k++) fRef = Math.max(fRef, Math.abs(F[k]));
  for (const cb of m.cables) fRef = Math.max(fRef, Math.abs(cb.T0));
  fRef = Math.max(fRef, 1e-9);
  const tol = tolRel * fRef + 1e-12;

  let iterTot = 0;
  let res = Infinity;
  let convergio = true;
  for (let p = 1; p <= pasos; p++) {
    const lam = p / pasos;
    for (let k = 0; k < F.length; k++) Fp[k] = lam * F[k];
    let ok = false;
    for (let it = 0; it < maxIter; it++) {
      ensamblar(m, c, u, Fint, K, T);
      res = residuo(Fp, Fint, eq, r);
      if (res < tol) {
        ok = true;
        break;
      }
      iterTot++;
      K.factor();
      const du = K.solve(r);
      // busqueda lineal sencilla
      let alfa = 1;
      for (let ls = 0; ls < 8; ls++) {
        uPrueba.set(u);
        for (let k = 0; k < eq.length; k++) {
          const e = eq[k];
          if (e >= 0) uPrueba[k] += alfa * du[e];
        }
        ensamblar(m, c, uPrueba, Fint, null, T);
        const rr = new Float64Array(neq);
        const resN = residuo(Fp, Fint, eq, rr);
        if (resN < res || ls === 7) break;
        alfa *= 0.5;
      }
      u.set(uPrueba);
    }
    if (!ok) {
      ensamblar(m, c, u, Fint, null, T);
      res = residuo(Fp, Fint, eq, r);
      if (res >= tol * 1e3) convergio = false;
    }
  }
  ensamblar(m, c, u, Fint, null, T);
  // reacciones en GDL restringidos
  const R = new Float64Array(nn * 6);
  for (let k = 0; k < eq.length; k++) if (eq[k] < 0) R[k] = Fint[k] - F[k];

  // esfuerzos en vigas
  const N = new Float64Array(m.vigas.length);
  const M = new Float64Array(m.vigas.length);
  m.vigas.forEach((e, k) => {
    const { R: Rot, kl } = c.vigas[k];
    const ul = new Float64Array(12);
    for (let b = 0; b < 4; b++) {
      const nodo = b < 2 ? e.i : e.j;
      const base = nodo * 6 + (b % 2) * 3;
      for (let q = 0; q < 3; q++) {
        let s = 0;
        for (let w = 0; w < 3; w++) s += Rot[q * 3 + w] * u[base + w];
        ul[b * 3 + q] = s;
      }
    }
    const fl = new Float64Array(12);
    for (let a = 0; a < 12; a++) {
      let s = 0;
      for (let b = 0; b < 12; b++) s += kl[a * 12 + b] * ul[b];
      fl[a] = s;
    }
    N[k] = fl[6]; // fuerza axial en el extremo j (+ traccion)
    M[k] = Math.max(Math.hypot(fl[4], fl[5]), Math.hypot(fl[10], fl[11]));
  });

  return { u, T: new Float64Array(T), N, M, R, convergio, iteraciones: iterTot, residuo: res };
}
