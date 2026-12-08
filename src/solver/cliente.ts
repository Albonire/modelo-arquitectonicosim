/**
 * Cliente del worker de calculo. Si el navegador no permite workers (por ejemplo
 * algunos visores embebidos), calcula en el hilo principal.
 * Solo importa la ultima respuesta de cada tipo: los pedidos viejos se descartan.
 */
import Trabajador from './worker?worker&inline';
import type { ParamsMaqueta } from '../config/maqueta';
import type { Cargas } from '../structure/modeloMaqueta';
import { calcular, type Pedido, type Respuesta, type RespuestaEstadio, type RespuestaMaqueta } from './calculo';

type Pend = { resolve: (r: Respuesta) => void; reject: (e: Error) => void };

export class Calculadora {
  private w: Worker | null = null;
  private id = 0;
  private pendientes = new Map<number, Pend>();
  private ultimo: Record<string, number> = {};

  constructor() {
    try {
      this.w = new Trabajador();
      this.w.onmessage = (e: MessageEvent<Respuesta | { tipo: 'error'; id: number; mensaje: string }>) => {
        const r = e.data;
        const p = this.pendientes.get(r.id);
        this.pendientes.delete(r.id);
        if (!p) return;
        if (r.tipo === 'error') p.reject(new Error(r.mensaje));
        else p.resolve(r);
      };
      this.w.onerror = () => this.caerAlHiloPrincipal();
    } catch {
      this.w = null;
    }
  }

  private caerAlHiloPrincipal(): void {
    this.w?.terminate();
    this.w = null;
    for (const [id, p] of this.pendientes) p.reject(new Error(`worker caido (${id})`));
    this.pendientes.clear();
  }

  private pedir(q: Pedido): Promise<Respuesta | null> {
    this.ultimo[q.tipo] = q.id;
    const vigente = (r: Respuesta) => (this.ultimo[q.tipo] === r.id ? r : null);
    if (!this.w) {
      return new Promise((res) => setTimeout(() => res(vigente(calcular(q))), 0));
    }
    return new Promise<Respuesta>((resolve, reject) => {
      this.pendientes.set(q.id, { resolve, reject });
      this.w!.postMessage(q);
    })
      .then(vigente)
      .catch(() => vigente(calcular(q)));
  }

  maqueta(p: ParamsMaqueta, cargas: Cargas): Promise<RespuestaMaqueta | null> {
    return this.pedir({ tipo: 'maqueta', id: ++this.id, p, cargas }) as Promise<RespuestaMaqueta | null>;
  }

  estadio(): Promise<RespuestaEstadio | null> {
    return this.pedir({ tipo: 'estadio', id: ++this.id }) as Promise<RespuestaEstadio | null>;
  }
}
