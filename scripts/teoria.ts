/**
 * Imprime la comparacion teoria / simulacion para la maqueta por defecto.
 * Uso: npm run teoria
 */
import { MAQUETA_POR_DEFECTO } from '../src/config/maqueta';
import { analizar } from '../src/structure/analisis';
import { masaDisco } from '../src/structure/geometria';

const p = MAQUETA_POR_DEFECTO;
const casos = [
  { titulo: 'Sin carga', cargas: { libros: [], pesasDisco: 0 } },
  { titulo: '500 g colgados del disco', cargas: { libros: [], pesasDisco: 0.5 } },
  { titulo: '1 kg colgado del disco', cargas: { libros: [], pesasDisco: 1 } },
  { titulo: 'Libro de 1,2 kg en medio de un vano', cargas: { libros: [{ id: 'a', masa: 1.2, angulo: Math.PI / 8 + Math.PI / 8 }], pesasDisco: 0 } },
];
const t0 = performance.now();
let previo;
for (const c of casos) {
  const a = analizar(p, c.cargas, previo);
  previo = { mm: a.mm, base: a.base };
  console.log(`\n== ${c.titulo}  (convergio: ${a.cargado.convergio}, iteraciones: ${a.cargado.iteraciones})`);
  for (const m of a.magnitudes) {
    const teo = Array.isArray(m.teoria) ? `${m.teoria[0].toFixed(4)} a ${m.teoria[1].toFixed(4)}` : m.teoria?.toFixed(4);
    const err = typeof m.teoria === 'number' && m.teoria !== 0 ? (((m.simulacion - m.teoria) / m.teoria) * 100).toFixed(1) + ' %' : '';
    console.log(`${m.nombre.padEnd(34)} teoria ${String(teo).padStart(18)}  simulacion ${m.simulacion.toFixed(4).padStart(10)} ${m.unidad}  ${err}`);
  }
  if (a.avisos.length) console.log('avisos:', a.avisos.join(' | '));
}
const pre = previo!.mm.pretensado;
console.log('\nPretensado objetivo por eje: Tu', pre.Tu.toFixed(3), 'Tl', pre.Tl.toFixed(3), 'Ts', pre.Ts.toFixed(3), 'N');
console.log('Angulos (grados): sup', ((pre.bu * 180) / Math.PI).toFixed(1), 'inf', ((pre.bl * 180) / Math.PI).toFixed(1), 'radio', ((pre.bs * 180) / Math.PI).toFixed(1));
console.log('Masa del disco (g):', (masaDisco(p) * 1000).toFixed(1));
console.log('Nodos', previo!.mm.modelo.x.length / 3, 'vigas', previo!.mm.modelo.vigas.length, 'cables', previo!.mm.modelo.cables.length);
console.log('Tiempo total (ms):', (performance.now() - t0).toFixed(0));
