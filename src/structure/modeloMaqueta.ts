/**
 * Modelo de elementos finitos de la maqueta a partir de sus parametros.
 */
import type { ParamsMaqueta } from '../config/maqueta';
import { rectangular } from '../config/secciones';
import { cargaPesoPropio, type ElemCable, type ElemViga, type ModeloFE, type Vec3 } from '../solver/fem';
import { equilibrioEje, type EjePlano, type Equilibrio } from '../theory/teoria';
import { EANailon, geometria, masaAro, masaDisco, muNailon, puntoAro, type GeomMaqueta } from './geometria';

export const G = 9.81;

export interface IndicesMaqueta {
  /** Subdivisiones de cada vano del aro. */
  m: number;
  aroExt: number[];
  angAroExt: number[];
  aroInt: number[];
  pataBase: number[];
  mastilTop: number[];
  mastilMid: number[];
  mastilBot: number[];
  discoCentro: number;
  discoBorde: number[];
  cablesSup: number[];
  cablesInf: number[];
  radios: number[];
  vigasAroExt: number[];
  vigasAroInt: number[];
  vigasPatas: number[];
}

export interface ModeloMaqueta {
  modelo: ModeloFE;
  idx: IndicesMaqueta;
  geom: GeomMaqueta;
  eje: EjePlano;
  pretensado: Equilibrio;
}

export interface CargaLibro {
  id: string;
  masa: number;
  /** Angulo sobre el aro exterior (rad). */
  angulo: number;
}

export interface Cargas {
  libros: CargaLibro[];
  /** Masa colgada del centro del disco (kg). */
  pesasDisco: number;
}

export function ejePlano(geom: GeomMaqueta): EjePlano {
  const EA = EANailon(geom.p);
  return {
    n: geom.n,
    Ro: geom.Ro,
    yo: geom.yo,
    Rm: geom.Rm,
    yTop: geom.yTop,
    yBot: geom.yBot,
    rh: geom.rh,
    yh: geom.yh,
    EAsup: EA,
    EAinf: EA,
    EAradio: EA,
  };
}

/** Peso que baja por cada mastil: mastil, su parte del aro interior y la union. */
export function pesoPorMastil(p: ParamsMaqueta, geom: GeomMaqueta): number {
  const mMastil = p.mastiles.L * p.mastiles.lado ** 2 * p.pino.rho;
  const mAro = masaAro(geom.Ri, p.aroInt.ancho, p.aroInt.espesor, p.mdf.rho, p.forma, p.n) / p.n;
  return (mMastil + mAro) * G;
}

export function construirModeloMaqueta(p: ParamsMaqueta, subdiv = 6): ModeloMaqueta {
  const geom = geometria(p);
  const { n, Ro, Ri, yo, yi, Rm, yTop, yBot, rh, yh } = geom;
  const m = subdiv;
  const xs: number[] = [];
  const fijo: number[] = [];
  const etiquetas: string[] = [];
  const nodo = (x: number, y: number, z: number, etiqueta: string, restr: number[] = [0, 0, 0, 0, 0, 0]) => {
    xs.push(x, y, z);
    fijo.push(...restr);
    etiquetas.push(etiqueta);
    return etiquetas.length - 1;
  };
  const vigas: ElemViga[] = [];
  const cables: ElemCable[] = [];

  const secAroExt = rectangular(p.aroExt.espesor, p.aroExt.ancho);
  const secAroInt = rectangular(p.aroInt.espesor, p.aroInt.ancho);
  const secPata = rectangular(p.patas.lado, p.patas.lado);
  const secMastil = rectangular(p.mastiles.lado, p.mastiles.lado);
  const up: Vec3 = [0, 1, 0];
  const mdf = p.mdf;
  const pino = p.pino;

  // aro exterior
  const aroExt: number[] = [];
  const angAroExt: number[] = [];
  const dA = (2 * Math.PI) / (n * m);
  for (let k = 0; k < n * m; k++) {
    const t = geom.ejes[0] + k * dA;
    const [x, z] = puntoAro(Ro, t, p.forma, n);
    aroExt.push(nodo(x, yo, z, k % m === 0 ? `aro exterior, eje ${k / m + 1}` : 'aro exterior'));
    angAroExt.push(t);
  }
  const vigasAroExt: number[] = [];
  for (let k = 0; k < n * m; k++) {
    vigasAroExt.push(vigas.length);
    vigas.push({
      i: aroExt[k],
      j: aroExt[(k + 1) % (n * m)],
      E: mdf.E,
      G: mdf.G,
      sec: secAroExt,
      ref: up,
      masaLineal: secAroExt.A * mdf.rho,
      grupo: 'aroExt',
      eje: Math.floor(k / m),
    });
  }

  // patas (articuladas en la mesa; giro vertical impedido por rozamiento)
  const pataBase: number[] = [];
  const vigasPatas: number[] = [];
  geom.ejes.forEach((t, k) => {
    const b = nodo(Ro * Math.cos(t), 0, Ro * Math.sin(t), `pata ${k + 1}, apoyo`, [1, 1, 1, 0, 1, 0]);
    pataBase.push(b);
    vigasPatas.push(vigas.length);
    vigas.push({
      i: b,
      j: aroExt[k * m],
      E: pino.E,
      G: pino.G,
      sec: secPata,
      ref: [Math.cos(t), 0, Math.sin(t)],
      masaLineal: secPata.A * pino.rho,
      grupo: 'pata',
      eje: k,
    });
  });

  // aro interior
  const aroInt: number[] = [];
  for (let k = 0; k < n * m; k++) {
    const t = geom.ejes[0] + k * dA;
    const [x, z] = puntoAro(Ri, t, p.forma, n);
    aroInt.push(nodo(x, yi, z, k % m === 0 ? `aro interior, eje ${k / m + 1}` : 'aro interior'));
  }
  const vigasAroInt: number[] = [];
  for (let k = 0; k < n * m; k++) {
    vigasAroInt.push(vigas.length);
    vigas.push({
      i: aroInt[k],
      j: aroInt[(k + 1) % (n * m)],
      E: mdf.E,
      G: mdf.G,
      sec: secAroInt,
      ref: up,
      masaLineal: secAroInt.A * mdf.rho,
      grupo: 'aroInt',
      eje: Math.floor(k / m),
    });
  }

  // mastiles atornillados por fuera del aro interior
  const mastilTop: number[] = [];
  const mastilMid: number[] = [];
  const mastilBot: number[] = [];
  geom.ejes.forEach((t, k) => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const radial: Vec3 = [c, 0, s];
    const bot = nodo(Rm * c, yBot, Rm * s, `mastil ${k + 1}, pie`);
    const mid = nodo(Rm * c, yi, Rm * s, `mastil ${k + 1}, union`);
    const top = nodo(Rm * c, yTop, Rm * s, `mastil ${k + 1}, punta`);
    mastilBot.push(bot);
    mastilMid.push(mid);
    mastilTop.push(top);
    const viga = (i: number, j: number, grupo: string) =>
      vigas.push({ i, j, E: pino.E, G: pino.G, sec: secMastil, ref: radial, masaLineal: secMastil.A * pino.rho, grupo, eje: k });
    viga(bot, mid, 'mastil');
    viga(mid, top, 'mastil');
    // union atornillada mastil-aro: tramo corto y rigido sin masa propia
    vigas.push({ i: aroInt[k * m], j: mid, E: pino.E, G: pino.G, sec: secMastil, ref: up, masaLineal: 0, grupo: 'union', eje: k });
  });

  // disco central
  const discoCentro = nodo(0, yh, 0, 'disco central');
  const discoBorde: number[] = [];
  const anchoSector = (Math.PI * p.disco.D) / n;
  const secDisco = rectangular(p.disco.espesor, anchoSector);
  const secBorde = rectangular(p.disco.espesor, 0.01);
  geom.ejes.forEach((t, k) => {
    discoBorde.push(nodo(rh * Math.cos(t), yh, rh * Math.sin(t), `disco, ranura ${k + 1}`));
  });
  // la masa del disco se reparte en sus vigas radiales
  const mDisco = masaDisco(p);
  geom.ejes.forEach((_, k) => {
    vigas.push({
      i: discoCentro,
      j: discoBorde[k],
      E: mdf.E,
      G: mdf.G,
      sec: secDisco,
      ref: up,
      masaLineal: mDisco / n / rh,
      grupo: 'disco',
      eje: k,
    });
    vigas.push({
      i: discoBorde[k],
      j: discoBorde[(k + 1) % n],
      E: mdf.E,
      G: mdf.G,
      sec: secBorde,
      ref: up,
      masaLineal: 0,
      grupo: 'disco',
      eje: k,
    });
  });

  // pretensado objetivo (equilibrio de cada eje)
  const eje = ejePlano(geom);
  const pre = equilibrioEje(eje, p.pretensado, mDisco * G, pesoPorMastil(p, geom));
  const EA = EANailon(p);
  const mu = muNailon(p);
  const x = new Float64Array(xs);
  const L = (i: number, j: number) => Math.hypot(x[j * 3] - x[i * 3], x[j * 3 + 1] - x[i * 3 + 1], x[j * 3 + 2] - x[i * 3 + 2]);
  const cable = (i: number, j: number, T: number, grupo: string, k: number) => {
    const T0 = Math.max(T, 1e-3);
    const l = L(i, j);
    cables.push({ i, j, EA, L0: l / (1 + T0 / EA), masaLineal: mu, T0, grupo, eje: k });
    return cables.length - 1;
  };
  const cablesSup: number[] = [];
  const cablesInf: number[] = [];
  const radios: number[] = [];
  geom.ejes.forEach((_, k) => {
    cablesSup.push(cable(aroExt[k * m], mastilTop[k], pre.Tu, 'cableSup', k));
    cablesInf.push(cable(aroExt[k * m], mastilBot[k], pre.Tl, 'cableInf', k));
    radios.push(cable(mastilTop[k], discoBorde[k], pre.Ts, 'radio', k));
  });

  const modelo: ModeloFE = { x, fijo: new Uint8Array(fijo), vigas, cables, etiquetas };
  return {
    modelo,
    idx: {
      m,
      aroExt,
      angAroExt,
      aroInt,
      pataBase,
      mastilTop,
      mastilMid,
      mastilBot,
      discoCentro,
      discoBorde,
      cablesSup,
      cablesInf,
      radios,
      vigasAroExt,
      vigasAroInt,
      vigasPatas,
    },
    geom,
    eje,
    pretensado: pre,
  };
}

/** Normaliza un angulo al rango [t0, t0 + 2 pi). */
export function normalizarAngulo(a: number, t0: number): number {
  const dos = 2 * Math.PI;
  let r = (a - t0) % dos;
  if (r < 0) r += dos;
  return t0 + r;
}

/** Vector de cargas externas: peso propio + libros + pesas colgadas. */
export function vectorCargas(mm: ModeloMaqueta, c: Cargas): Float64Array {
  const F = cargaPesoPropio(mm.modelo, G);
  const { idx } = mm;
  const N = idx.aroExt.length;
  const t0 = idx.angAroExt[0];
  const paso = (2 * Math.PI) / N;
  for (const lb of c.libros) {
    const a = normalizarAngulo(lb.angulo, t0);
    const s = (a - t0) / paso;
    const k = Math.floor(s) % N;
    const f = s - Math.floor(s);
    const W = lb.masa * G;
    F[idx.aroExt[k] * 6 + 1] -= W * (1 - f);
    F[idx.aroExt[(k + 1) % N] * 6 + 1] -= W * f;
  }
  F[idx.discoCentro * 6 + 1] -= c.pesasDisco * G;
  return F;
}
