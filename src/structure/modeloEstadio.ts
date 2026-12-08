/**
 * Modelo de elementos finitos del techo real (valores estimados donde no hay dato).
 * Mismo principio que la maqueta: anillo de compresion, cables superior e inferior,
 * mastiles, anillos de traccion (cables) y radios hacia la nabe.
 */
import { ESTADIO } from '../config/estadio';
import { ACERO, CABLE_ACERO } from '../config/materiales';
import { tubo } from '../config/secciones';
import { cargaPesoPropio, resolver, type ElemCable, type ElemViga, type ModeloFE, type Resultado, type Vec3 } from '../solver/fem';
import { axilAroPoligonal, equilibrioEje, type EjePlano } from '../theory/teoria';

const G = 9.81;

export interface IndicesEstadio {
  anillo: number[];
  mastilTop: number[];
  mastilBot: number[];
  nabeCentro: number;
  nabeBorde: number[];
  /** Nudos intermedios de cada radio (divRadio - 1 por eje). */
  radioNodos: number[][];
  cablesSup: number[];
  cablesInf: number[];
  /** Tramos de cada radio, de la punta del mastil hacia la nabe. */
  radios: number[][];
  anilloSup: number[];
  anilloInf: number[];
  vigasAnillo: number[];
  mastiles: number[];
  columnas: number[];
}

export interface ModeloEstadio {
  modelo: ModeloFE;
  idx: IndicesEstadio;
  ejes: number[];
}

export function construirModeloEstadio(): ModeloEstadio {
  const E = ESTADIO;
  const n = E.n;
  const ejes = Array.from({ length: n }, (_, k) => (2 * Math.PI * k) / n);
  const xs: number[] = [];
  const fijo: number[] = [];
  const et: string[] = [];
  const nodo = (x: number, y: number, z: number, e: string, r: number[] = [0, 0, 0, 0, 0, 0]) => {
    xs.push(x, y, z);
    fijo.push(...r);
    et.push(e);
    return et.length - 1;
  };
  const vigas: ElemViga[] = [];
  const cables: ElemCable[] = [];
  const up: Vec3 = [0, 1, 0];
  const secAnillo = tubo(E.tuboAnillo.D, E.tuboAnillo.t);
  const secMastil = tubo(E.tuboMastil.D, E.tuboMastil.t);
  const secCol = tubo(E.tuboColumna.D, E.tuboColumna.t);
  const secNabe = tubo(E.tuboNabe.D, E.tuboNabe.t);
  const viga = (i: number, j: number, sec: ReturnType<typeof tubo>, grupo: string, eje: number, ref: Vec3 = up, masa = sec.A * ACERO.rho) => {
    vigas.push({ i, j, E: ACERO.E, G: ACERO.G, sec, ref, masaLineal: masa, grupo, eje });
    return vigas.length - 1;
  };

  const anillo = ejes.map((t, k) => nodo(E.Ro * Math.cos(t), E.yo, E.Ro * Math.sin(t), `anillo de compresion, eje ${k + 1}`));
  const vigasAnillo = ejes.map((_, k) => viga(anillo[k], anillo[(k + 1) % n], secAnillo, 'anillo', k));

  // columnas en V: dos por eje, articuladas en la base
  const columnas: number[] = [];
  const dt = Math.PI / n / 2;
  ejes.forEach((t, k) => {
    for (const s of [-1, 1]) {
      const a = t + s * dt;
      const b = nodo(E.rBaseColumna * Math.cos(a), 0, E.rBaseColumna * Math.sin(a), `columna ${k + 1}, base`, [1, 1, 1, 0, 0, 0]);
      columnas.push(viga(b, anillo[k], secCol, 'columna', k, [Math.cos(t), 0, Math.sin(t)]));
    }
  });

  const mastilTop: number[] = [];
  const mastilBot: number[] = [];
  const mastiles: number[] = [];
  ejes.forEach((t, k) => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const bot = nodo(E.Ri * c, E.yBot, E.Ri * s, `mastil ${k + 1}, pie`);
    const top = nodo(E.Ri * c, E.yTop, E.Ri * s, `mastil ${k + 1}, punta`);
    mastilBot.push(bot);
    mastilTop.push(top);
    mastiles.push(viga(bot, top, secMastil, 'mastil', k, [c, 0, s]));
  });

  const nabeCentro = nodo(0, E.yNabe, 0, 'nabe');
  const nabeBorde = ejes.map((t, k) => nodo(E.rNabe * Math.cos(t), E.yNabe, E.rNabe * Math.sin(t), `nabe, eje ${k + 1}`));
  // masa de la nabe repartida en sus vigas radiales
  ejes.forEach((_, k) => {
    viga(nabeCentro, nabeBorde[k], secNabe, 'nabe', k, up, E.masaNabe / n / E.rNabe);
    viga(nabeBorde[k], nabeBorde[(k + 1) % n], secNabe, 'nabe', k);
  });

  // pretensado objetivo por equilibrio de un eje
  const EAs = CABLE_ACERO.E * E.cableSup.A;
  const EAi = CABLE_ACERO.E * E.cableInf.A;
  const EAr = CABLE_ACERO.E * E.radio.A;
  const eje: EjePlano = {
    n,
    Ro: E.Ro,
    yo: E.yo,
    Rm: E.Ri,
    yTop: E.yTop,
    yBot: E.yBot,
    rh: E.rNabe,
    yh: E.yNabe,
    EAsup: EAs,
    EAinf: EAi,
    EAradio: EAr,
  };
  const Wnabe = (E.masaNabe + E.membranaInterior.area * E.membranaInterior.masaArea) * G;
  const Wmastil = secMastil.A * ACERO.rho * (E.yTop - E.yBot) * G;
  const eq = equilibrioEje(eje, E.pretensado, Wnabe, Wmastil);
  const x = () => new Float64Array(xs);
  const cable = (i: number, j: number, EA: number, T: number, mu: number, grupo: string, k: number) => {
    const X = x();
    const L = Math.hypot(X[j * 3] - X[i * 3], X[j * 3 + 1] - X[i * 3 + 1], X[j * 3 + 2] - X[i * 3 + 2]);
    const T0 = Math.max(T, 1);
    cables.push({ i, j, EA, L0: L / (1 + T0 / EA), masaLineal: mu, T0, grupo, eje: k });
    return cables.length - 1;
  };
  const mu = (A: number) => A * CABLE_ACERO.rho;

  // radios subdivididos (para repartir el peso de la membrana cerrada)
  const radioNodos: number[][] = [];
  ejes.forEach((t, k) => {
    const lista: number[] = [];
    for (let s = 1; s < E.divRadio; s++) {
      const f = s / E.divRadio;
      const r = E.Ri + (E.rNabe - E.Ri) * f;
      const y = E.yTop + (E.yNabe - E.yTop) * f;
      lista.push(nodo(r * Math.cos(t), y, r * Math.sin(t), `radio ${k + 1}`));
    }
    radioNodos.push(lista);
  });

  const cablesSup: number[] = [];
  const cablesInf: number[] = [];
  const radios: number[][] = [];
  const anilloSup: number[] = [];
  const anilloInf: number[] = [];
  const Nsup = axilAroPoligonal(eq.Tu * Math.cos(eq.bu) - eq.Ts * Math.cos(eq.bs), n);
  const Ninf = axilAroPoligonal(eq.Tl * Math.cos(eq.bl), n);
  const EAanillo = CABLE_ACERO.E * E.anilloTraccion.A;
  ejes.forEach((_, k) => {
    cablesSup.push(cable(anillo[k], mastilTop[k], EAs, eq.Tu, mu(E.cableSup.A), 'cableSup', k));
    cablesInf.push(cable(anillo[k], mastilBot[k], EAi, eq.Tl, mu(E.cableInf.A), 'cableInf', k));
    const cadena = [mastilTop[k], ...radioNodos[k], nabeBorde[k]];
    const tramos: number[] = [];
    for (let s = 0; s < cadena.length - 1; s++) tramos.push(cable(cadena[s], cadena[s + 1], EAr, eq.Ts, mu(E.radio.A), 'radio', k));
    radios.push(tramos);
    anilloSup.push(cable(mastilTop[k], mastilTop[(k + 1) % n], EAanillo, Nsup, mu(E.anilloTraccion.A), 'anilloSup', k));
    anilloInf.push(cable(mastilBot[k], mastilBot[(k + 1) % n], EAanillo, Ninf, mu(E.anilloTraccion.A), 'anilloInf', k));
  });

  const modelo: ModeloFE = { x: x(), fijo: new Uint8Array(fijo), vigas, cables, etiquetas: et };
  return {
    modelo,
    ejes,
    idx: { anillo, mastilTop, mastilBot, nabeCentro, nabeBorde, radioNodos, cablesSup, cablesInf, radios, anilloSup, anilloInf, vigasAnillo, mastiles, columnas },
  };
}

/** Cargas: peso propio, membrana exterior, y la interior cerrada (en los radios) o abierta (en la nabe). */
export function cargasEstadio(me: ModeloEstadio, abierto: number): Float64Array {
  const E = ESTADIO;
  const F = cargaPesoPropio(me.modelo, G);
  const n = E.n;
  const { idx } = me;
  // membrana exterior: mitad al anillo, mitad a las puntas de los mastiles
  const Wext = (E.membranaExterior.area * E.membranaExterior.masaArea * G) / n;
  idx.anillo.forEach((a) => (F[a * 6 + 1] -= Wext / 2));
  idx.mastilTop.forEach((a) => (F[a * 6 + 1] -= Wext / 2));
  // membrana interior: fraccion "abierto" recogida en la nabe, el resto repartido por area
  const Wint = E.membranaInterior.area * E.membranaInterior.masaArea * G;
  F[idx.nabeCentro * 6 + 1] -= Wint * abierto;
  const cerrado = 1 - abierto;
  if (cerrado > 0) {
    const d = E.divRadio;
    // area tributaria de cada nudo del radio, proporcional al radio
    const pesos: number[] = [];
    const nodosRadio: number[][] = idx.radioNodos.map((lista, k) => [idx.mastilTop[k], ...lista, idx.nabeBorde[k]]);
    for (let s = 0; s <= d; s++) {
      const r = E.Ri + (E.rNabe - E.Ri) * (s / d);
      pesos.push(r * (s === 0 || s === d ? 0.5 : 1));
    }
    const suma = pesos.reduce((a, b) => a + b, 0) * n;
    nodosRadio.forEach((lista) => lista.forEach((nd, s) => (F[nd * 6 + 1] -= (Wint * cerrado * pesos[s]) / suma)));
  }
  return F;
}

export function analizarEstadio(me: ModeloEstadio, abierto: number, u0?: Float64Array): Resultado {
  return resolver(me.modelo, cargasEstadio(me, abierto), { pasos: 4, u0 });
}
