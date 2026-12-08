/**
 * Matriz simetrica en perfil (skyline) con factorizacion LDLt.
 * La columna j guarda las filas desde top[j] hasta j (inclusive).
 * Indice del termino (i, j) con i <= j: diag[j] + (j - i).
 */
export class Skyline {
  readonly n: number;
  readonly top: Int32Array;
  readonly diag: Int32Array;
  readonly a: Float64Array;

  constructor(top: Int32Array) {
    this.n = top.length;
    this.top = top;
    this.diag = new Int32Array(this.n + 1);
    let k = 0;
    for (let j = 0; j < this.n; j++) {
      this.diag[j] = k;
      k += j - top[j] + 1;
    }
    this.diag[this.n] = k;
    this.a = new Float64Array(k);
  }

  get size(): number {
    return this.a.length;
  }

  clear(): void {
    this.a.fill(0);
  }

  /** Suma val en (i, j). Acepta cualquier orden; solo guarda el triangulo superior. */
  add(i: number, j: number, val: number): void {
    if (i > j) {
      const t = i;
      i = j;
      j = t;
    }
    this.a[this.diag[j] + (j - i)] += val;
  }

  get(i: number, j: number): number {
    if (i > j) {
      const t = i;
      i = j;
      j = t;
    }
    if (i < this.top[j]) return 0;
    return this.a[this.diag[j] + (j - i)];
  }

  /**
   * Factoriza en el sitio: A = L D Lt. Devuelve el numero de pivotes no positivos
   * (0 si la matriz es definida positiva).
   */
  factor(): number {
    const { a, top, diag, n } = this;
    let negativos = 0;
    for (let j = 0; j < n; j++) {
      const tj = top[j];
      const dj = diag[j];
      // g_ij = a_ij - sum_k l_ki g_kj
      for (let i = tj; i < j; i++) {
        const ti = top[i];
        const di = diag[i];
        const k0 = ti > tj ? ti : tj;
        let s = a[dj + (j - i)];
        for (let k = k0; k < i; k++) {
          s -= a[di + (i - k)] * a[dj + (j - k)];
        }
        a[dj + (j - i)] = s;
      }
      let d = a[dj];
      for (let i = tj; i < j; i++) {
        const g = a[dj + (j - i)];
        const l = g / a[diag[i]];
        d -= l * g;
        a[dj + (j - i)] = l;
      }
      if (!(d > 0)) {
        negativos++;
        if (Math.abs(d) < 1e-300) d = 1e-300;
      }
      a[dj] = d;
    }
    return negativos;
  }

  /** Resuelve con la matriz ya factorizada. b se sobrescribe con la solucion. */
  solve(b: Float64Array): Float64Array {
    const { a, top, diag, n } = this;
    for (let j = 0; j < n; j++) {
      const dj = diag[j];
      let s = b[j];
      for (let i = top[j]; i < j; i++) s -= a[dj + (j - i)] * b[i];
      b[j] = s;
    }
    for (let j = 0; j < n; j++) b[j] /= a[diag[j]];
    for (let j = n - 1; j >= 0; j--) {
      const dj = diag[j];
      const xj = b[j];
      for (let i = top[j]; i < j; i++) b[i] -= a[dj + (j - i)] * xj;
    }
    return b;
  }
}

/**
 * Orden de Cuthill-McKee inverso para reducir el perfil.
 * adj: lista de vecinos de cada nodo. Devuelve el nuevo orden (lista de nodos).
 */
export function rcm(adj: number[][]): number[] {
  const n = adj.length;
  const visto = new Uint8Array(n);
  const orden: number[] = [];
  const grado = adj.map((v) => v.length);
  while (orden.length < n) {
    // nodo inicial: el de menor grado sin visitar
    let s = -1;
    for (let i = 0; i < n; i++) {
      if (!visto[i] && (s < 0 || grado[i] < grado[s])) s = i;
    }
    const cola = [s];
    visto[s] = 1;
    while (cola.length) {
      const v = cola.shift()!;
      orden.push(v);
      const vecinos = adj[v].filter((w) => !visto[w]).sort((p, q) => grado[p] - grado[q]);
      for (const w of vecinos) {
        visto[w] = 1;
        cola.push(w);
      }
    }
  }
  return orden.reverse();
}
