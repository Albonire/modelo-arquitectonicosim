/**
 * Calculos que corren en el worker (o en el hilo principal si no hay worker).
 * Todo lo que sale de aqui es clonable (arreglos tipados y objetos planos).
 */
import type { ParamsMaqueta } from '../config/maqueta';
import { analizar } from '../structure/analisis';
import { construirModeloEstadio, analizarEstadio } from '../structure/modeloEstadio';
import type { Cargas, ModeloMaqueta } from '../structure/modeloMaqueta';
import type { Magnitud } from '../structure/analisis';
import type { Resultado } from './fem';

export interface PedidoMaqueta {
  tipo: 'maqueta';
  id: number;
  p: ParamsMaqueta;
  cargas: Cargas;
}

export interface PedidoEstadio {
  tipo: 'estadio';
  id: number;
}

export type Pedido = PedidoMaqueta | PedidoEstadio;

export interface RespuestaMaqueta {
  tipo: 'maqueta';
  id: number;
  du: Float64Array;
  T: Float64Array;
  N: Float64Array;
  magnitudes: Magnitud[];
  avisos: string[];
  convergio: boolean;
  ms: number;
}

export interface RespuestaEstadio {
  tipo: 'estadio';
  id: number;
  cerrado: Resultado;
  abierto: Resultado;
  ms: number;
}

export type Respuesta = RespuestaMaqueta | RespuestaEstadio;

let cache: { clave: string; mm: ModeloMaqueta; base: Resultado } | null = null;

export function calcular(q: Pedido): Respuesta {
  const t0 = performance.now();
  if (q.tipo === 'estadio') {
    const me = construirModeloEstadio();
    const cerrado = analizarEstadio(me, 0);
    const abierto = analizarEstadio(me, 1, cerrado.u);
    return { tipo: 'estadio', id: q.id, cerrado, abierto, ms: performance.now() - t0 };
  }
  const clave = JSON.stringify(q.p);
  const previo = cache && cache.clave === clave ? cache : undefined;
  const a = analizar(q.p, q.cargas, previo);
  cache = { clave, mm: a.mm, base: a.base };
  return {
    tipo: 'maqueta',
    id: q.id,
    du: a.du,
    T: a.cargado.T,
    N: a.cargado.N,
    magnitudes: a.magnitudes,
    avisos: a.avisos,
    convergio: a.cargado.convergio,
    ms: performance.now() - t0,
  };
}
