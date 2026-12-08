import { describe, expect, it } from 'vitest';
import { MAQUETA_POR_DEFECTO, clonarParams } from '../src/config/maqueta';
import { ESTADIO } from '../src/config/estadio';
import { analizar } from '../src/structure/analisis';
import { analizarEstadio, cargasEstadio, construirModeloEstadio } from '../src/structure/modeloEstadio';
import { vectorCargas } from '../src/structure/modeloMaqueta';
import { axilAroPoligonal, equilibrioEje, tensionPorFrecuencia, frecuenciaPorTension } from '../src/theory/teoria';

function sumaVertical(F: Float64Array): number {
  let s = 0;
  for (let k = 1; k < F.length; k += 6) s += F[k];
  return s;
}

describe('maqueta completa', () => {
  it('converge y las reacciones equilibran el peso y la carga', () => {
    const a = analizar(MAQUETA_POR_DEFECTO, { libros: [{ id: 'x', masa: 1.2, angulo: 0.7 }], pesasDisco: 0.5 });
    expect(a.cargado.convergio).toBe(true);
    const F = vectorCargas(a.mm, { libros: [{ id: 'x', masa: 1.2, angulo: 0.7 }], pesasDisco: 0.5 });
    expect(sumaVertical(a.cargado.R) / -sumaVertical(F)).toBeCloseTo(1, 6);
  });

  it('teoria y simulacion coinciden en las fuerzas (error < 3 %)', () => {
    const a = analizar(MAQUETA_POR_DEFECTO, { libros: [], pesasDisco: 1 });
    for (const clave of ['tSup', 'tRadio', 'nAro', 'nAroInt']) {
      const m = a.magnitudes.find((x) => x.clave === clave)!;
      expect(Math.abs(m.simulacion / (m.teoria as number) - 1)).toBeLessThan(0.03);
    }
  });

  it('funciona con aros octogonales y otras medidas', () => {
    const p = clonarParams(MAQUETA_POR_DEFECTO);
    p.forma = 'poligonal';
    p.patas.L = 0.07;
    p.mastiles.L = 0.1;
    p.nailon.tipo = 'trenzado';
    const a = analizar(p, { libros: [], pesasDisco: 0.8 });
    expect(a.cargado.convergio).toBe(true);
    const m = a.magnitudes.find((x) => x.clave === 'nAro')!;
    expect(Math.abs(m.simulacion / (m.teoria as number) - 1)).toBeLessThan(0.03);
  });
});

describe('estadio', () => {
  it('converge abierto y cerrado y el anillo coincide con la teoria', () => {
    const me = construirModeloEstadio();
    for (const abierto of [0, 1]) {
      const r = analizarEstadio(me, abierto);
      expect(r.convergio).toBe(true);
      const F = cargasEstadio(me, abierto);
      expect(sumaVertical(r.R) / -sumaVertical(F)).toBeCloseTo(1, 5);
      const N = Math.max(...me.idx.vigasAnillo.map((v) => -r.N[v]));
      const Tu = me.idx.cablesSup.map((c) => r.T[c]).reduce((s, v) => s + v, 0) / ESTADIO.n;
      const Tl = me.idx.cablesInf.map((c) => r.T[c]).reduce((s, v) => s + v, 0) / ESTADIO.n;
      const eq = equilibrioEje(
        { n: ESTADIO.n, Ro: ESTADIO.Ro, yo: ESTADIO.yo, Rm: ESTADIO.Ri, yTop: ESTADIO.yTop, yBot: ESTADIO.yBot, rh: ESTADIO.rNabe, yh: ESTADIO.yNabe, EAsup: 1, EAinf: 1, EAradio: 1 },
        Tu,
        0,
        0,
      );
      const H = Tu * Math.cos(eq.bu) + Tl * Math.cos(eq.bl);
      expect(Math.abs(N / axilAroPoligonal(H, ESTADIO.n) - 1)).toBeLessThan(0.05);
    }
  });
});

describe('frecuencia y traccion', () => {
  it('son inversas', () => {
    const f = frecuenciaPorTension(5, 0.08, 2.24e-4);
    expect(tensionPorFrecuencia(f, 0.08, 2.24e-4)).toBeCloseTo(5, 10);
  });
});
