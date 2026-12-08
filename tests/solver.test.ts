import { describe, expect, it } from 'vitest';
import { rectangular } from '../src/config/secciones';
import { Skyline } from '../src/solver/skyline';
import { resolver, type ElemViga, type ModeloFE } from '../src/solver/fem';
import { aroCircular, axilAroPoligonal } from '../src/theory/teoria';

describe('skyline LDLt', () => {
  it('resuelve un sistema simetrico definido positivo', () => {
    // matriz tridiagonal con un termino lejano
    const n = 6;
    const top = new Int32Array([0, 0, 1, 2, 0, 4]);
    const K = new Skyline(top);
    const A = Array.from({ length: n }, () => new Array(n).fill(0));
    const put = (i: number, j: number, v: number) => {
      A[i][j] += v;
      if (i !== j) A[j][i] += v;
      K.add(i, j, v);
    };
    for (let i = 0; i < n; i++) put(i, i, 4 + i);
    for (let i = 0; i < n - 1; i++) if (i + 1 !== 4 && i + 1 !== 5) put(i, i + 1, -1);
    put(0, 4, 0.5);
    put(4, 5, -0.7);
    const x = [1, -2, 3, 0.5, -1, 2];
    const b = A.map((fila) => fila.reduce((s, v, j) => s + v * x[j], 0));
    K.factor();
    const sol = K.solve(new Float64Array(b));
    sol.forEach((v, i) => expect(v).toBeCloseTo(x[i], 10));
  });
});

function modeloVacio(): { xs: number[]; fijo: number[]; vigas: ElemViga[]; et: string[] } {
  return { xs: [], fijo: [], vigas: [], et: [] };
}

describe('cuerda tensa con carga en el centro', () => {
  it('coincide con la solucion no lineal exacta', () => {
    const a = 0.1;
    const EA = 500;
    const T0 = 5;
    const P = 20;
    const L0 = a / (1 + T0 / EA);
    const m: ModeloFE = {
      x: new Float64Array([-a, 0, 0, 0, 0, 0, a, 0, 0]),
      fijo: new Uint8Array([1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]),
      vigas: [],
      cables: [
        { i: 0, j: 1, EA, L0, masaLineal: 0, T0, grupo: 'c', eje: 0 },
        { i: 1, j: 2, EA, L0, masaLineal: 0, T0, grupo: 'c', eje: 0 },
      ],
      etiquetas: ['a', 'b', 'c'],
    };
    const F = new Float64Array(18);
    F[1 * 6 + 1] = -P;
    const r = resolver(m, F, { pasos: 4 });
    expect(r.convergio).toBe(true);
    // exacta: 2 T d / L = P
    let lo = 0;
    let hi = a;
    for (let k = 0; k < 200; k++) {
      const d = (lo + hi) / 2;
      const L = Math.hypot(a, d);
      const T = (EA * (L - L0)) / L0;
      if ((2 * T * d) / L > P) hi = d;
      else lo = d;
    }
    const d = (lo + hi) / 2;
    expect(-r.u[1 * 6 + 1]).toBeCloseTo(d, 9);
    const L = Math.hypot(a, d);
    expect(r.T[0]).toBeCloseTo((EA * (L - L0)) / L0, 6);
  });

  it('un cable que se acorta mas que su pretensado se afloja y no aporta', () => {
    const EA = 1000;
    const L0 = 1 / (1 + 1 / EA); // pretensado de 1 N
    const m: ModeloFE = {
      x: new Float64Array([-1, 0, 0, 0, 0, 0, 1, 0, 0]),
      fijo: new Uint8Array([1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]),
      vigas: [],
      cables: [
        { i: 0, j: 1, EA, L0, masaLineal: 0, T0: 1, grupo: 'c', eje: 0 },
        { i: 1, j: 2, EA, L0, masaLineal: 0, T0: 1, grupo: 'c', eje: 0 },
      ],
      etiquetas: ['a', 'b', 'c'],
    };
    const F = new Float64Array(18);
    F[6] = -5; // empuja el nudo central hacia el cable izquierdo
    const r = resolver(m, F, { pasos: 5 });
    expect(r.convergio).toBe(true);
    expect(r.T[0]).toBe(0);
    expect(r.T[1]).toBeCloseTo(5, 6);
    expect(-r.u[6]).toBeCloseTo(L0 * 1.005 - 1, 9);
  });
});

describe('viga biapoyada', () => {
  it('flecha PL^3/48EI con carga central', () => {
    const L = 0.5;
    const ne = 10;
    const sec = rectangular(0.012, 0.025);
    const E = 2.5e9;
    const v = modeloVacio();
    for (let k = 0; k <= ne; k++) {
      v.xs.push((k * L) / ne, 0, 0);
      const apoyo = k === 0 || k === ne;
      // biapoyada en el plano xy: impide desplazamientos y torsion en los apoyos
      v.fijo.push(apoyo ? 1 : 0, apoyo ? 1 : 0, 1, 1, 1, 0);
      v.et.push(`n${k}`);
    }
    v.fijo[ne * 6] = 0; // apoyo deslizante
    for (let k = 0; k < ne; k++) {
      v.vigas.push({ i: k, j: k + 1, E, G: E / 2.5, sec, ref: [0, 1, 0], masaLineal: 0, grupo: 'v', eje: 0 });
    }
    const m: ModeloFE = { x: new Float64Array(v.xs), fijo: new Uint8Array(v.fijo), vigas: v.vigas, cables: [], etiquetas: v.et };
    const P = 10;
    const F = new Float64Array(m.x.length * 2);
    F[(ne / 2) * 6 + 1] = -P;
    const r = resolver(m, F, { pasos: 1 });
    const exacta = (P * L ** 3) / (48 * E * sec.Iz);
    expect(-r.u[(ne / 2) * 6 + 1] / exacta).toBeCloseTo(1, 6);
  });
});

function anillo(n: number, m: number, R: number, H: number) {
  const sec = rectangular(0.01, 0.01);
  const E = 2.1e11;
  const v = modeloVacio();
  const N = n * m;
  for (let k = 0; k < N; k++) {
    const t = (2 * Math.PI * k) / N;
    v.xs.push(R * Math.cos(t), 0, R * Math.sin(t));
    v.fijo.push(0, 1, 0, 1, 0, 1); // en el plano xz
    v.et.push(`n${k}`);
  }
  // impedir el movimiento de solido rigido: tangencial en dos nudos
  v.fijo[0 * 6 + 2] = 1;
  v.fijo[Math.round(N / 4) * 6 + 0] = 1;
  for (let k = 0; k < N; k++) {
    v.vigas.push({ i: k, j: (k + 1) % N, E, G: E / 2.6, sec, ref: [0, 1, 0], masaLineal: 0, grupo: 'a', eje: 0 });
  }
  const mod: ModeloFE = { x: new Float64Array(v.xs), fijo: new Uint8Array(v.fijo), vigas: v.vigas, cables: [], etiquetas: v.et };
  const F = new Float64Array(N * 6);
  for (let k = 0; k < n; k++) {
    const t = (2 * Math.PI * k) / n;
    F[k * m * 6] = -H * Math.cos(t);
    F[k * m * 6 + 2] = -H * Math.sin(t);
  }
  return { mod, F };
}

describe('aros con cargas radiales', () => {
  it('aro poligonal: N = H / (2 sen(pi/n))', () => {
    const n = 8;
    const H = 10;
    const { mod, F } = anillo(n, 1, 0.2, H);
    const r = resolver(mod, F, { pasos: 1 });
    const esperado = axilAroPoligonal(H, n);
    for (let k = 0; k < n; k++) expect(-r.N[k] / esperado).toBeCloseTo(1, 6);
  });

  it('aro circular: N y M de Roark (error < 1 %)', () => {
    const n = 8;
    const m = 40;
    const H = 10;
    const R = 1;
    const { mod, F } = anillo(n, m, R, H);
    const r = resolver(mod, F, { pasos: 1 });
    const t = aroCircular(H, R, n);
    // momento en la carga (elemento que empieza en el nudo cargado)
    expect(r.M[0] / t.Mcarga).toBeGreaterThan(0.99);
    expect(r.M[0] / t.Mcarga).toBeLessThan(1.01);
    // momento entre cargas (elemento central del vano)
    const mid = Math.abs(r.M[m / 2 - 1]);
    expect(mid / Math.abs(t.Mmedio)).toBeGreaterThan(0.98);
    expect(mid / Math.abs(t.Mmedio)).toBeLessThan(1.02);
    // axil a media luz
    expect(-r.N[m / 2] / t.Nmedio).toBeCloseTo(1, 2);
  });
});
