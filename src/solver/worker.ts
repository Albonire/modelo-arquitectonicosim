/// <reference lib="webworker" />
import { calcular, type Pedido } from './calculo';

self.onmessage = (e: MessageEvent<Pedido>) => {
  try {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage(calcular(e.data));
  } catch (err) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ tipo: 'error', id: e.data.id, mensaje: String(err) });
  }
};
