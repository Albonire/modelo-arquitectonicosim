/**
 * Analisis de la maqueta: estado base (peso propio + pretensado) y estado cargado,
 * con el resumen que se compara contra la teoria y contra las mediciones.
 */
import type { ParamsMaqueta } from '../config/maqueta';
import { resolver, type Resultado } from '../solver/fem';
import {
  aroCircular,
  axilAroPoligonal,
  descensoDiscoRadios,
  equilibrioEje,
  euler,
  flechaBiapoyada,
  flechaBiempotrada,
  pandeoAro,
  rigidezVerticalCable,
} from '../theory/teoria';
import { luzVano, masaDisco } from './geometria';
import { construirModeloMaqueta, G, normalizarAngulo, pesoPorMastil, vectorCargas, type Cargas, type ModeloMaqueta } from './modeloMaqueta';

export interface Magnitud {
  clave: string;
  nombre: string;
  unidad: string;
  teoria: number | [number, number] | null;
  simulacion: number;
  formula: string;
  medible: boolean;
}

export interface Analisis {
  mm: ModeloMaqueta;
  base: Resultado;
  cargado: Resultado;
  magnitudes: Magnitud[];
  /** Desplazamiento relativo al estado base (lo que mide el comparador). */
  du: Float64Array;
  avisos: string[];
}

export function analizar(p: ParamsMaqueta, cargas: Cargas, previo?: { mm: ModeloMaqueta; base: Resultado }): Analisis {
  const mm = previo?.mm ?? construirModeloMaqueta(p);
  const base = previo?.base ?? resolver(mm.modelo, vectorCargas(mm, { libros: [], pesasDisco: 0 }), { pasos: 4 });
  const hayCarga = cargas.libros.length > 0 || cargas.pesasDisco > 0;
  const cargado = hayCarga ? resolver(mm.modelo, vectorCargas(mm, cargas), { pasos: 6, u0: base.u }) : base;
  const du = new Float64Array(cargado.u.length);
  for (let k = 0; k < du.length; k++) du[k] = cargado.u[k] - base.u[k];
  return { mm, base, cargado, du, magnitudes: magnitudes(p, mm, cargas, base, cargado, du), avisos: avisos(p, mm, cargado) };
}

function magnitudes(p: ParamsMaqueta, mm: ModeloMaqueta, cargas: Cargas, base: Resultado, car: Resultado, du: Float64Array): Magnitud[] {
  const { idx, eje, geom } = mm;
  const n = p.n;
  const Wd0 = masaDisco(p) * G;
  const P = cargas.pesasDisco * G;
  const Wm = pesoPorMastil(p, geom);

  // --- teoria del disco y los cables ---
  const eqBase = equilibrioEje(eje, p.pretensado, Wd0, Wm);
  const radios = descensoDiscoRadios(eje, Wd0, Wd0 + P);
  const ku = rigidezVerticalCable(eje.EAsup, eqBase.Tu, eqBase.Lu, eqBase.bu);
  const kl = rigidezVerticalCable(eje.EAinf, eqBase.Tl, eqBase.Ll, eqBase.bl);
  const dV = P / n / (ku + kl);
  const deltaTeo = radios.delta + dV;
  const TuTeo = eqBase.Tu - (eje.EAsup / eqBase.Lu) * Math.sin(eqBase.bu) * dV;

  // --- simulacion ---
  const deltaSim = -du[idx.discoCentro * 6 + 1];
  const Tsup = idx.cablesSup.map((c) => car.T[c]);
  const Trad = idx.radios.map((c) => car.T[c]);
  const NaroExt = Math.max(...idx.vigasAroExt.map((v) => -car.N[v]));
  const NaroInt = Math.max(...idx.vigasAroInt.map((v) => car.N[v]));

  // aro exterior: teoria con las fuerzas del pretensado y la carga del disco
  const eqCar = equilibrioEje(eje, TuTeo, Wd0 + P, Wm);
  let NextTeo: number;
  let formulaAro: string;
  if (p.forma === 'poligonal') {
    NextTeo = axilAroPoligonal(eqCar.Hext, n);
    formulaAro = 'N = H / (2 sen(pi/n)),  H = Tsup cos(bsup) + Tinf cos(binf)';
  } else {
    const a = aroCircular(eqCar.Hext, geom.Ro, n);
    NextTeo = Math.max(a.Ncarga, a.Nmedio);
    formulaAro = 'N = H / (2 sen(pi/n)) entre ejes (Roark, aro con n cargas radiales)';
  }

  const out: Magnitud[] = [
    {
      clave: 'flechaDisco',
      nombre: 'Descenso del disco central',
      unidad: 'mm',
      teoria: deltaTeo * 1000,
      simulacion: deltaSim * 1000,
      formula: 'd = d_radios + P / (n (k_sup + k_inf)),  k = (EA/L) sen^2 b + (T/L) cos^2 b.  La teoría supone mástiles y aro interior rígidos: por eso da menos que la simulación.',
      medible: true,
    },
    {
      clave: 'tSup',
      nombre: 'Tracción del cable superior',
      unidad: 'N',
      teoria: TuTeo,
      simulacion: Tsup.reduce((s, v) => s + v, 0) / n,
      formula: 'T = T0 - (EA/L) sen(b) dV;  medir con T = 4 mu L^2 f^2',
      medible: true,
    },
    {
      clave: 'tRadio',
      nombre: 'Tracción de un radio del disco',
      unidad: 'N',
      teoria: radios.Ts,
      simulacion: Trad.reduce((s, v) => s + v, 0) / n,
      formula: 'n T sen(b) = W_disco + P  (equilibrio exacto del disco)',
      medible: true,
    },
    {
      clave: 'nAro',
      nombre: 'Compresión del aro exterior',
      unidad: 'N',
      teoria: NextTeo,
      simulacion: NaroExt,
      formula: formulaAro,
      medible: false,
    },
    {
      clave: 'nAroInt',
      nombre: 'Tracción del aro interior',
      unidad: 'N',
      teoria: axilAroPoligonal(eqCar.Hint, n),
      simulacion: NaroInt,
      formula: 'N = H_int / (2 sen(pi/n)),  H_int = Tsup cos + Tinf cos - Tradio cos',
      medible: false,
    },
  ];

  // flecha del aro bajo libros (solo si hay libros): el libro mas pesado
  if (cargas.libros.length) {
    const libro = [...cargas.libros].sort((a, b) => b.masa - a.masa)[0];
    const L = luzVano(geom.Ro, p.forma, n);
    const paso = (2 * Math.PI) / n;
    const t = normalizarAngulo(libro.angulo, geom.ejes[0]);
    const a = ((t - geom.ejes[0]) % paso) / paso * L;
    const EI = p.mdf.E * (p.aroExt.ancho * p.aroExt.espesor ** 3) / 12;
    // carga total del vano (libros del mismo vano)
    const vano = Math.floor((t - geom.ejes[0]) / paso);
    const Pv = cargas.libros
      .filter((l) => Math.floor((normalizarAngulo(l.angulo, geom.ejes[0]) - geom.ejes[0]) / paso) === vano)
      .reduce((s, l) => s + l.masa * G, 0);
    const lo = flechaBiempotrada(Pv, Math.max(a, 1e-4), L, EI);
    const hi = flechaBiapoyada(Pv, Math.max(a, 1e-4), L, EI);
    // simulacion: mayor descenso del aro en ese vano respecto de sus apoyos
    const N = idx.aroExt.length;
    let sim = 0;
    for (let k = vano * idx.m; k <= (vano + 1) * idx.m; k++) {
      const nodo = idx.aroExt[k % N];
      sim = Math.max(sim, -du[nodo * 6 + 1]);
    }
    const apoyo = Math.max(-du[idx.aroExt[(vano * idx.m) % N] * 6 + 1], -du[idx.aroExt[((vano + 1) * idx.m) % N] * 6 + 1]);
    out.push({
      clave: 'flechaAro',
      nombre: 'Flecha del aro bajo los libros',
      unidad: 'mm',
      teoria: [lo * 1000, hi * 1000],
      simulacion: (sim - apoyo) * 1000,
      formula: 'entre biempotrada P a^3 b^3 / (3 EI L^3) y biapoyada P a^2 b^2 / (3 EI L)',
      medible: true,
    });
  }
  void base;
  return out;
}

function avisos(p: ParamsMaqueta, mm: ModeloMaqueta, r: Resultado): string[] {
  const out: string[] = [];
  const flojos = r.T.filter((t) => t <= 0).length;
  if (flojos) out.push(`${flojos} cable(s) flojo(s): la carga supera el pretensado.`);
  const tmax = Math.max(...r.T);
  if (tmax > p.nailon.rotura) out.push(`El nailon supera su carga de rotura estimada (${tmax.toFixed(1)} N > ${p.nailon.rotura} N).`);
  // pandeo de patas y aro
  const Ipata = p.patas.lado ** 4 / 12;
  const Pcr = euler(p.pino.E * Ipata, p.patas.L, 2);
  const Npata = Math.max(...mm.idx.vigasPatas.map((v) => -r.N[v]));
  if (Npata > Pcr / 3) out.push('Las patas se acercan a su carga de pandeo.');
  const Iplano = (p.aroExt.espesor * p.aroExt.ancho ** 3) / 12;
  const qcr = pandeoAro(p.mdf.E * Iplano, mm.geom.Ro);
  const Hcr = (qcr * 2 * Math.PI * mm.geom.Ro) / p.n;
  const eq = mm.pretensado;
  if (eq.Hext > Hcr / 3) out.push('El aro exterior se acerca a su pandeo en el plano.');
  if (!r.convergio) out.push('La simulación no convergió del todo: revisa las medidas.');
  return out;
}
