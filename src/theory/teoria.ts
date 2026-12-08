/**
 * Teoria: calculo a mano (formulas cerradas) de la rueda de radios.
 * Cada resultado trae su formula legible para mostrarla junto al numero.
 *
 * Hipotesis de la teoria (la simulacion no las necesita):
 *  - cargas simetricas: todos los ejes trabajan igual;
 *  - el aro exterior no se desplaza (es muy rigido frente al nailon);
 *  - el mastil y el aro interior se mueven como un cuerpo rigido;
 *  - comportamiento lineal salvo en los radios del disco, que se resuelven exactos.
 */

export interface Valor {
  valor: number;
  unidad: string;
  formula: string;
}

export interface EjePlano {
  n: number;
  /** Nudo del aro exterior (radio, altura). */
  Ro: number;
  yo: number;
  /** Punta y pie del mastil. */
  Rm: number;
  yTop: number;
  yBot: number;
  /** Anclaje de los radios en el disco. */
  rh: number;
  yh: number;
  /** Rigideces axiales (N). */
  EAsup: number;
  EAinf: number;
  EAradio: number;
}

export interface Equilibrio {
  Tu: number;
  Tl: number;
  Ts: number;
  bu: number;
  bl: number;
  bs: number;
  Lu: number;
  Ll: number;
  Ls: number;
  /** Fuerza radial que cada eje aplica al aro exterior (hacia adentro). */
  Hext: number;
  /** Fuerza radial que cada eje aplica al aro interior (hacia afuera). */
  Hint: number;
  /** Compresion en el mastil (tramo superior). */
  Cmastil: number;
}

/**
 * Equilibrio de un eje dado el pretensado del cable superior Tu.
 * Wdisco: peso del disco + carga colgada (N). Wmastil: peso que baja por cada mastil (N).
 */
export function equilibrioEje(g: EjePlano, Tu: number, Wdisco: number, Wmastil: number): Equilibrio {
  const du = g.Ro - g.Rm;
  const hu = g.yTop - g.yo;
  const hl = g.yo - g.yBot;
  const ds = g.Rm - g.rh;
  const hs = g.yTop - g.yh;
  const Lu = Math.hypot(du, hu);
  const Ll = Math.hypot(du, hl);
  const Ls = Math.hypot(ds, hs);
  const bu = Math.atan2(hu, du);
  const bl = Math.atan2(hl, du);
  const bs = Math.atan2(hs, ds);
  // disco: n Ts sen(bs) = W
  const Ts = Wdisco / (g.n * Math.sin(bs));
  // mastil (vertical): Tl sen(bl) = Tu sen(bu) + Ts sen(bs) + Wmastil
  const Tl = (Tu * Math.sin(bu) + Ts * Math.sin(bs) + Wmastil) / Math.sin(bl);
  const Hext = Tu * Math.cos(bu) + Tl * Math.cos(bl);
  const Hint = Tu * Math.cos(bu) + Tl * Math.cos(bl) - Ts * Math.cos(bs);
  const Cmastil = Tu * Math.sin(bu) + Ts * Math.sin(bs);
  return { Tu, Tl, Ts, bu, bl, bs, Lu, Ll, Ls, Hext, Hint, Cmastil };
}

/** Aro poligonal con n fuerzas radiales H en los vertices: axil en cada tramo. */
export function axilAroPoligonal(H: number, n: number): number {
  return H / (2 * Math.sin(Math.PI / n));
}

/**
 * Aro circular con n cargas radiales iguales H (Roark, anillo con cargas radiales
 * equidistantes). alfa = pi/n. Valores con H hacia adentro: N en compresion.
 */
export function aroCircular(H: number, R: number, n: number): { Ncarga: number; Nmedio: number; Mcarga: number; Mmedio: number } {
  const a = Math.PI / n;
  return {
    Ncarga: (H / 2) / Math.tan(a),
    Nmedio: H / (2 * Math.sin(a)),
    Mcarga: ((H * R) / 2) * (1 / a - 1 / Math.tan(a)),
    Mmedio: ((H * R) / 2) * (1 / a - 1 / Math.sin(a)),
  };
}

/** Rigidez vertical de un cable inclinado b, con traccion T. */
export function rigidezVerticalCable(EA: number, T: number, L: number, b: number): number {
  return (EA / L) * Math.sin(b) ** 2 + (T / L) * Math.cos(b) ** 2;
}

/**
 * Descenso exacto del disco colgado de n radios con los extremos fijos.
 * W0: carga con la que se fijo la longitud sin tensar; W: carga actual.
 */
export function descensoDiscoRadios(g: EjePlano, W0: number, W: number): { delta: number; Ts: number } {
  const ds = g.Rm - g.rh;
  const hs0 = g.yTop - g.yh;
  const Ls0 = Math.hypot(ds, hs0);
  const Ts0 = W0 / (g.n * (hs0 / Ls0));
  const L0 = Ls0 / (1 + Ts0 / g.EAradio);
  const f = (d: number) => {
    const h = hs0 + d;
    const L = Math.hypot(ds, h);
    const T = L > L0 ? (g.EAradio * (L - L0)) / L0 : 0;
    return { r: g.n * T * (h / L) - W, T };
  };
  // biseccion: f crece con d
  let lo = -hs0 * 0.99;
  let hi = Math.max(hs0, 0.01);
  while (f(hi).r < 0) hi *= 2;
  for (let k = 0; k < 200; k++) {
    const m = (lo + hi) / 2;
    if (f(m).r > 0) hi = m;
    else lo = m;
  }
  const d = (lo + hi) / 2;
  return { delta: d, Ts: f(d).T };
}

/** Viga biapoyada con carga P a distancia a de un apoyo: flecha bajo la carga. */
export function flechaBiapoyada(P: number, a: number, L: number, EI: number): number {
  const b = L - a;
  return (P * a * a * b * b) / (3 * EI * L);
}

/** Viga biempotrada con carga P a distancia a: flecha bajo la carga. */
export function flechaBiempotrada(P: number, a: number, L: number, EI: number): number {
  const b = L - a;
  return (P * a ** 3 * b ** 3) / (3 * EI * L ** 3);
}

/** Carga critica de Euler. K: factor de longitud efectiva. */
export function euler(EI: number, L: number, K: number): number {
  return (Math.PI ** 2 * EI) / (K * L) ** 2;
}

/** Presion radial critica de un anillo circular en su plano: q = 3 EI / R^3. */
export function pandeoAro(EI: number, R: number): number {
  return (3 * EI) / R ** 3;
}

/** Traccion de una cuerda que vibra a frecuencia f (modo fundamental). */
export function tensionPorFrecuencia(f: number, L: number, mu: number): number {
  return 4 * mu * L * L * f * f;
}

export function frecuenciaPorTension(T: number, L: number, mu: number): number {
  return Math.sqrt(T / mu) / (2 * L);
}
