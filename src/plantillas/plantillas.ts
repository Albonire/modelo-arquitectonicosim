/**
 * Plantillas de corte a escala 1:1 en hojas carta, con las mismas medidas que la simulacion.
 * Cada pieza grande se reparte en varias hojas con 10 mm de traslape y cruces de registro.
 * Cada hoja lleva una barra de control de 100 mm: si al imprimir no mide 100 mm, la escala
 * de impresion no esta al 100 %.
 * Todas las cotas en milimetros. Vista desde arriba (igual que la vista cenital de la app).
 */
import type { ParamsMaqueta } from '../config/maqueta';
import { COSTOS } from '../config/maqueta';
import { geometria } from '../structure/geometria';

const HOJA = { w: 215.9, h: 279.4 };
const MARGEN = 10;
const TRASLAPE = 10;
const AREA = { w: HOJA.w - 2 * MARGEN, h: HOJA.h - 2 * MARGEN - 16 }; // 16 mm para el rotulo

export interface Pagina {
  nombre: string;
  svg: string;
}

interface Pieza {
  nombre: string;
  /** Dibujo en mm, origen en el centro de la pieza. */
  dibujo: string;
  /** Caja que envuelve el dibujo (mm). */
  caja: { x0: number; y0: number; x1: number; y1: number };
  notas: string[];
}

const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('es-CO', { maximumFractionDigits: 1 });

function poligono(R: number, n: number, off: number): string {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = off + (i * 2 * Math.PI) / n;
    pts.push(`${(R * Math.cos(a)).toFixed(3)},${(R * Math.sin(a)).toFixed(3)}`);
  }
  return pts.join(' ');
}

function contornoAro(R: number, ancho: number, forma: 'circular' | 'poligonal', n: number): string {
  if (forma === 'circular') {
    return `<circle cx="0" cy="0" r="${(R + ancho / 2).toFixed(3)}" class="corte"/><circle cx="0" cy="0" r="${(R - ancho / 2).toFixed(3)}" class="corte"/>`;
  }
  const k = 1 / Math.cos(Math.PI / n);
  const off = Math.PI / n;
  return `<polygon points="${poligono(R + (ancho / 2) * k, n, off)}" class="corte"/><polygon points="${poligono(R - (ancho / 2) * k, n, off)}" class="corte"/>`;
}

function ejeMarca(t: number, r0: number, r1: number, k: number, rTexto: number): string {
  const c = Math.cos(t);
  const s = Math.sin(t);
  return (
    `<line x1="${(r0 * c).toFixed(2)}" y1="${(r0 * s).toFixed(2)}" x2="${(r1 * c).toFixed(2)}" y2="${(r1 * s).toFixed(2)}" class="eje"/>` +
    `<text x="${(rTexto * c).toFixed(2)}" y="${(rTexto * s).toFixed(2)}" class="num" text-anchor="middle" dominant-baseline="middle">${k}</text>`
  );
}

function cuadrado(cx: number, cy: number, lado: number, t: number, clase: string): string {
  const deg = (t * 180) / Math.PI;
  return `<rect x="${(-lado / 2).toFixed(2)}" y="${(-lado / 2).toFixed(2)}" width="${lado}" height="${lado}" class="${clase}" transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${deg.toFixed(2)})"/>`;
}

function piezas(p: ParamsMaqueta): Pieza[] {
  const g = geometria(p);
  const n = p.n;
  const mm = 1000;
  const out: Pieza[] = [];

  // ---------------- aro exterior
  {
    const R = g.Ro * mm;
    const a = p.aroExt.ancho * mm;
    const k = p.forma === 'poligonal' ? 1 / Math.cos(Math.PI / n) : 1;
    const Rmax = R + (a / 2) * k;
    let d = contornoAro(R, a, p.forma, n);
    g.ejes.forEach((t, i) => {
      const c = Math.cos(t);
      const s = Math.sin(t);
      d += ejeMarca(t, R - a / 2 - 6, R + a / 2 + 6, i + 1, R + a / 2 + 12);
      // pata por debajo (punteada) y agujero del cable
      d += cuadrado(R * c, R * s, p.patas.lado * mm, t, 'oculto');
      d += `<circle cx="${((R - 6) * c).toFixed(2)}" cy="${((R - 6) * s).toFixed(2)}" r="1" class="agujero"/>`;
      d += `<circle cx="${((R + 5) * c).toFixed(2)}" cy="${((R + 5) * s).toFixed(2)}" r="1.5" class="tornillo"/>`;
    });
    d += `<circle cx="0" cy="0" r="1.5" class="centro"/><line x1="-8" y1="0" x2="8" y2="0" class="eje"/><line x1="0" y1="-8" x2="0" y2="8" class="eje"/>`;
    out.push({
      nombre: 'Aro exterior (MDF)',
      dibujo: d,
      caja: { x0: -Rmax - 16, y0: -Rmax - 16, x1: Rmax + 16, y1: Rmax + 16 },
      notas: [
        `Diámetro ${p.referencia === 'exterior' ? 'exterior' : 'al eje'} ${f1(p.aroExt.D * mm)} mm, ancho ${f1(a)} mm, ${p.forma === 'circular' ? 'circular' : `polígono de ${n} lados`}.`,
        'Círculo pequeño: agujero de 2 mm para el nailon. Cuadro punteado: pata por debajo. Círculo de 3 mm: tornillo de la pata.',
      ],
    });
  }

  // ---------------- aro interior
  {
    const R = g.Ri * mm;
    const a = p.aroInt.ancho * mm;
    const k = p.forma === 'poligonal' ? 1 / Math.cos(Math.PI / n) : 1;
    const Rm = g.Rm * mm;
    const lado = p.mastiles.lado * mm;
    const Rmax = Math.max(R + (a / 2) * k, Rm + lado);
    let d = contornoAro(R, a, p.forma, n);
    g.ejes.forEach((t, i) => {
      const c = Math.cos(t);
      const s = Math.sin(t);
      d += ejeMarca(t, R - a / 2 - 6, Rm + lado / 2 + 4, i + 1, Rm + lado / 2 + 10);
      d += cuadrado(Rm * c, Rm * s, lado, t, 'pieza');
      d += `<circle cx="${((R + a / 2 - 4) * c).toFixed(2)}" cy="${((R + a / 2 - 4) * s).toFixed(2)}" r="1.5" class="tornillo"/>`;
    });
    d += `<circle cx="0" cy="0" r="1.5" class="centro"/><line x1="-8" y1="0" x2="8" y2="0" class="eje"/><line x1="0" y1="-8" x2="0" y2="8" class="eje"/>`;
    out.push({
      nombre: 'Aro interior (MDF)',
      dibujo: d,
      caja: { x0: -Rmax - 14, y0: -Rmax - 14, x1: Rmax + 14, y1: Rmax + 14 },
      notas: [
        `Diámetro ${p.referencia === 'exterior' ? 'exterior' : 'al eje'} ${f1(p.aroInt.D * mm)} mm, ancho ${f1(a)} mm.`,
        `Cuadro gris: mástil de ${f1(lado)} x ${f1(lado)} mm pegado por fuera del aro, centrado en la altura del aro. Círculo: tornillo.`,
      ],
    });
  }

  // ---------------- disco
  {
    const R = (p.disco.D / 2) * mm;
    const ancho = 3.2;
    const prof = 8;
    let d = `<circle cx="0" cy="0" r="${R.toFixed(3)}" class="corte"/><circle cx="0" cy="0" r="3" class="corte"/>`;
    g.ejes.forEach((t, i) => {
      const deg = (t * 180) / Math.PI;
      d += `<rect x="${(R - prof).toFixed(2)}" y="${(-ancho / 2).toFixed(2)}" width="${prof}" height="${ancho}" class="ranura" transform="rotate(${deg.toFixed(2)})"/>`;
      d += ejeMarca(t, R - prof - 6, R + 4, i + 1, R + 10);
    });
    out.push({
      nombre: 'Disco central (MDF)',
      dibujo: d,
      caja: { x0: -R - 16, y0: -R - 16, x1: R + 16, y1: R + 16 },
      notas: [`Diámetro ${f1(R * 2)} mm. Ranuras (en gris, se quitan) de ${f1(ancho)} x ${f1(prof)} mm para los radios. Agujero central de 6 mm para el gancho.`],
    });
  }

  // ---------------- listones con sus marcas
  {
    const lado = p.mastiles.lado * mm;
    const Lm = p.mastiles.L * mm;
    const Lp = p.patas.L * mm;
    const yAro = (p.mastiles.L / 2) * mm;
    let d = '';
    // mastil: nudo superior a 5 mm de la punta, inferior a 5 mm del pie, tornillo a media altura
    d += `<rect x="0" y="0" width="${lado}" height="${Lm}" class="corte"/>`;
    for (const [y, cl] of [
      [5, 'agujero'],
      [Lm - 5, 'agujero'],
      [yAro, 'tornillo'],
    ] as const)
      d += `<circle cx="${lado / 2}" cy="${y}" r="${cl === 'agujero' ? 1 : 1.5}" class="${cl}"/>`;
    d += `<text x="${lado + 4}" y="${Lm / 2}" class="nota">mástil ${f1(Lm)} mm (x${n})</text>`;
    const x2 = lado + 60;
    d += `<rect x="${x2}" y="0" width="${lado}" height="${Lp}" class="corte"/>`;
    d += `<circle cx="${x2 + lado / 2}" cy="${Lp - lado / 2}" r="1.5" class="tornillo"/>`;
    d += `<text x="${x2 + lado + 4}" y="${Lp / 2}" class="nota">pata ${f1(Lp)} mm (x${n})</text>`;
    out.push({
      nombre: 'Listones de pino 2x2',
      dibujo: d,
      caja: { x0: -10, y0: -10, x1: x2 + lado + 70, y1: Math.max(Lm, Lp) + 10 },
      notas: ['Mástil: agujeros de 2 mm a 5 mm de cada punta para el nailon y tornillo a media altura (va contra el aro interior).', 'Pata: tornillo desde arriba del aro exterior.'],
    });
  }
  return out;
}

const ESTILO = `
  .corte{fill:none;stroke:#000;stroke-width:0.35}
  .oculto{fill:none;stroke:#555;stroke-width:0.25;stroke-dasharray:1.5 1}
  .pieza{fill:#ddd;stroke:#000;stroke-width:0.25}
  .ranura{fill:#bbb;stroke:#000;stroke-width:0.25}
  .eje{stroke:#888;stroke-width:0.18;stroke-dasharray:4 1 1 1}
  .agujero{fill:#000}
  .tornillo{fill:none;stroke:#000;stroke-width:0.3}
  .centro{fill:none;stroke:#000;stroke-width:0.25}
  .num{font:600 4px sans-serif;fill:#333}
  .nota{font:3.2px sans-serif;fill:#222}
  .rotulo{font:600 4.2px sans-serif;fill:#000}
  .rot2{font:3px sans-serif;fill:#333}
  .reg{stroke:#000;stroke-width:0.25}
  .marco{fill:none;stroke:#bbb;stroke-width:0.2;stroke-dasharray:2 2}
`;

function barraControl(x: number, y: number): string {
  let s = `<g transform="translate(${x} ${y})"><rect x="0" y="0" width="100" height="3" fill="none" stroke="#000" stroke-width="0.3"/>`;
  for (let i = 0; i <= 10; i++) s += `<line x1="${i * 10}" y1="0" x2="${i * 10}" y2="${i % 5 === 0 ? 5 : 4}" stroke="#000" stroke-width="0.25"/>`;
  for (let i = 0; i < 10; i += 2) s += `<rect x="${i * 10}" y="0" width="10" height="3" fill="#000"/>`;
  s += `<text x="102" y="3" class="rot2">100 mm: si no mide 100 mm, imprime al 100 % (sin "ajustar a la página")</text></g>`;
  return s;
}

function paginasDe(pz: Pieza, total: { n: number }): Pagina[] {
  const { x0, y0, x1, y1 } = pz.caja;
  const w = x1 - x0;
  const h = y1 - y0;
  const pasoX = AREA.w - TRASLAPE;
  const pasoY = AREA.h - TRASLAPE;
  const cols = Math.max(1, Math.ceil((w - TRASLAPE) / pasoX));
  const filas = Math.max(1, Math.ceil((h - TRASLAPE) / pasoY));
  // centrar el conjunto de hojas sobre la pieza
  const ox = x0 - (cols * pasoX + TRASLAPE - w) / 2;
  const oy = y0 - (filas * pasoY + TRASLAPE - h) / 2;
  const out: Pagina[] = [];
  for (let fi = 0; fi < filas; fi++) {
    for (let ci = 0; ci < cols; ci++) {
      total.n++;
      const vx = ox + ci * pasoX;
      const vy = oy + fi * pasoY;
      // cruces de registro en las zonas de traslape
      let reg = '';
      for (let i = 0; i <= cols; i++) {
        for (let j = 0; j <= filas; j++) {
          const cx = ox + i * pasoX + TRASLAPE / 2;
          const cy = oy + j * pasoY + TRASLAPE / 2;
          reg += `<g class="reg"><line x1="${cx - 4}" y1="${cy}" x2="${cx + 4}" y2="${cy}"/><line x1="${cx}" y1="${cy - 4}" x2="${cx}" y2="${cy + 4}"/><circle cx="${cx}" cy="${cy}" r="1.6" fill="none"/></g>`;
        }
      }
      const id = `c${total.n}`;
      const hoja = cols * filas > 1 ? `hoja ${fi * cols + ci + 1} de ${cols * filas} (fila ${fi + 1}, columna ${ci + 1})` : 'hoja única';
      const notas = pz.notas.map((t, k) => `<text x="${MARGEN}" y="${HOJA.h - MARGEN - 9 + k * 4}" class="rot2">${t}</text>`).join('');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${HOJA.w}mm" height="${HOJA.h}mm" viewBox="0 0 ${HOJA.w} ${HOJA.h}">
<style>${ESTILO}</style>
<defs><clipPath id="${id}"><rect x="${MARGEN}" y="${MARGEN}" width="${AREA.w}" height="${AREA.h}"/></clipPath></defs>
<rect x="${MARGEN}" y="${MARGEN}" width="${AREA.w}" height="${AREA.h}" class="marco"/>
<g clip-path="url(#${id})"><g transform="translate(${(MARGEN - vx).toFixed(3)} ${(MARGEN - vy).toFixed(3)})">${pz.dibujo}${reg}</g></g>
<text x="${MARGEN}" y="${HOJA.h - MARGEN - 13}" class="rotulo">${pz.nombre}, ${hoja}. Escala 1:1</text>
${notas}
${barraControl(MARGEN, HOJA.h - MARGEN - 2.5)}
</svg>`;
      out.push({ nombre: `${pz.nombre} ${hoja}`, svg });
    }
  }
  return out;
}

function portada(p: ParamsMaqueta): Pagina {
  const g = geometria(p);
  const total = COSTOS.reduce((s, c) => s + c.valor, 0);
  const filas: [string, string][] = [
    ['Aro exterior', `Ø ${f1(p.aroExt.D * 1000)} mm, ancho ${f1(p.aroExt.ancho * 1000)} mm, MDF ${f1(p.aroExt.espesor * 1000)} mm`],
    ['Aro interior', `Ø ${f1(p.aroInt.D * 1000)} mm, ancho ${f1(p.aroInt.ancho * 1000)} mm`],
    ['Disco central', `Ø ${f1(p.disco.D * 1000)} mm, ${p.n} ranuras`],
    ['Patas', `${p.n} listones ${f1(p.patas.lado * 1000)} x ${f1(p.patas.lado * 1000)} x ${f1(p.patas.L * 1000)} mm`],
    ['Mástiles', `${p.n} listones ${f1(p.mastiles.lado * 1000)} x ${f1(p.mastiles.lado * 1000)} x ${f1(p.mastiles.L * 1000)} mm`],
    ['Nailon', `${p.nailon.tipo}, Ø ${(p.nailon.d * 1000).toLocaleString('es-CO', { maximumFractionDigits: 2 })} mm; ${p.n} cables superiores, ${p.n} inferiores y ${p.n} radios`],
    ['Radio de ejes', `aro exterior ${f1(g.Ro * 1000)} mm, aro interior ${f1(g.Ri * 1000)} mm, mástiles ${f1(g.Rm * 1000)} mm`],
    ['Pretensado', `${f1(p.pretensado)} N en cada cable superior`],
  ];
  let y = 40;
  let t = '';
  for (const [a, b] of filas) {
    t += `<text x="${MARGEN}" y="${y}" class="rotulo">${a}</text><text x="${MARGEN + 42}" y="${y}" class="nota">${b}</text>`;
    y += 8;
  }
  y += 6;
  t += `<text x="${MARGEN}" y="${y}" class="rotulo">Costos reportados (COP)</text>`;
  y += 7;
  for (const c of COSTOS) {
    t += `<text x="${MARGEN}" y="${y}" class="nota">${c.item}</text><text x="${MARGEN + 90}" y="${y}" class="nota" text-anchor="end">$${c.valor.toLocaleString('es-CO')}</text>`;
    y += 5.5;
  }
  t += `<text x="${MARGEN}" y="${y + 1}" class="rotulo">Total</text><text x="${MARGEN + 90}" y="${y + 1}" class="rotulo" text-anchor="end">$${total.toLocaleString('es-CO')}</text>`;
  y += 16;
  const pasos = [
    'Imprime todas las hojas al 100 % (sin "ajustar a la página") y comprueba la barra de 100 mm.',
    'Une las hojas de cada pieza haciendo coincidir las cruces de registro y pégalas con cinta.',
    'Pega la plantilla sobre el MDF, corta por la línea continua y perfora en los puntos negros.',
    'Marca los ejes numerados en el MDF: el eje 1 de cada pieza debe quedar alineado.',
    'Si cambias una medida en la app, vuelve a descargar las plantillas: salen con las medidas nuevas.',
  ];
  pasos.forEach((s, i) => (t += `<text x="${MARGEN}" y="${y + i * 6}" class="nota">${i + 1}. ${s}</text>`));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${HOJA.w}mm" height="${HOJA.h}mm" viewBox="0 0 ${HOJA.w} ${HOJA.h}">
<style>${ESTILO}</style>
<text x="${MARGEN}" y="24" style="font:700 8px sans-serif">Maqueta Am Rothenbaum: lista de piezas</text>
${t}
${barraControl(MARGEN, HOJA.h - MARGEN - 2.5)}
</svg>`;
  return { nombre: 'Lista de piezas', svg };
}

export function generarPlantillas(p: ParamsMaqueta): { paginas: Pagina[]; html: string } {
  const total = { n: 0 };
  const paginas = [portada(p), ...piezas(p).flatMap((pz) => paginasDe(pz, total))];
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Plantillas 1:1, maqueta Am Rothenbaum</title>
<style>
  @page { size: letter; margin: 0; }
  html, body { margin: 0; background: #888; }
  .pag { width: ${HOJA.w}mm; height: ${HOJA.h}mm; margin: 10mm auto; background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.3); page-break-after: always; break-after: page; overflow: hidden; }
  .pag svg { display: block; }
  @media print { html, body { background: #fff; } .pag { margin: 0; box-shadow: none; } }
</style></head><body>
${paginas.map((pg) => `<div class="pag">${pg.svg}</div>`).join('\n')}
</body></html>`;
  return { paginas, html };
}
