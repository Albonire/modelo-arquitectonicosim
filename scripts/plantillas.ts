/**
 * Genera las plantillas de corte 1:1 con las medidas por defecto (o con un JSON de parametros):
 *   npm run plantillas
 *   npm run plantillas -- mis-medidas.json
 * Salida: docs/plantillas/plantillas.html (para imprimir) y una SVG por hoja.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAQUETA_POR_DEFECTO, type ParamsMaqueta } from '../src/config/maqueta';
import { generarPlantillas } from '../src/plantillas/plantillas';

const arg = process.argv[2];
const p: ParamsMaqueta = arg ? { ...MAQUETA_POR_DEFECTO, ...(JSON.parse(readFileSync(arg, 'utf8')) as Partial<ParamsMaqueta>) } : MAQUETA_POR_DEFECTO;
const dir = join(import.meta.dirname, '..', 'docs', 'plantillas');
mkdirSync(dir, { recursive: true });
for (const f of readdirSync(dir)) if (f.endsWith('.svg') || f.endsWith('.html')) rmSync(join(dir, f));
const { paginas, html } = generarPlantillas(p);
writeFileSync(join(dir, 'plantillas.html'), html);
paginas.forEach((pg, i) => {
  const nombre = `${String(i + 1).padStart(2, '0')}-${pg.nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')}.svg`;
  writeFileSync(join(dir, nombre), pg.svg);
});
console.log(`${paginas.length} hojas en ${dir}`);
