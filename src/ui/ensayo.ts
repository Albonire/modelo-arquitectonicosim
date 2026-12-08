/**
 * Tarjeta del ensayo: Teoria | Simulacion | Medicion | Diferencia.
 * Las mediciones se guardan en el navegador por configuracion de carga y se exportan a CSV.
 */
import type { Magnitud } from '../structure/analisis';
import { fmt } from '../scene/estadio';
import { descargar } from './descargar';

interface Registro {
  nombre: string;
  unidad: string;
  teoria: string;
  simulacion: number;
  medicion: number;
}

type Almacen = Record<string, Record<string, Registro>>;

const CLAVE = 'rothenbaum.mediciones.v1';

export class Ensayo {
  alAlternarEscala: () => void = () => {};
  /** Se llama cuando la tarjeta cambia de alto (para reencuadrar la maqueta en el celular). */
  alCambiarTamano: () => void = () => {};
  /** Convierte una frecuencia (Hz) en tension (N) para la magnitud dada. */
  convertir: (clave: string, f: number) => number | null = () => null;
  private carga = '';
  private mags: Magnitud[] = [];
  private almacen: Almacen = leer();

  constructor(private el: HTMLElement) {
    el.innerHTML = `
      <button class="asa" aria-label="Mostrar u ocultar la tabla"></button>
      <div class="cab"><span></span><span>Teoría</span><span>Simulación</span><span>Medición</span><span>Dif.</span></div>
      <div class="filas"></div>
      <div class="avisos"></div>
      <div class="pie">
        <button class="escala" title="Alterna entre deformación amplificada y escala real"></button>
        <button class="csv" title="Descarga todas las mediciones guardadas">Exportar CSV</button>
      </div>`;
    el.querySelector('.escala')!.addEventListener('click', () => this.alAlternarEscala());
    el.querySelector('.csv')!.addEventListener('click', () => this.exportar());
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    // en el celular la tabla se pliega tocando su cabecera, para ver la maqueta entera
    const plegar = () => {
      if (innerWidth > 760) return;
      el.classList.toggle('plegada');
      setTimeout(() => this.alCambiarTamano(), 30);
      setTimeout(() => this.alCambiarTamano(), 360);
    };
    el.querySelector('.asa')!.addEventListener('click', plegar);
    el.querySelector('.cab')!.addEventListener('click', plegar);
  }

  mostrar(carga: string, mags: Magnitud[], avisos: string[], factor: number, exagerar: boolean): void {
    this.carga = carga;
    this.mags = mags;
    const filas = this.el.querySelector('.filas')!;
    const enfocado = document.activeElement as HTMLInputElement | null;
    const claveEnfocada = enfocado?.dataset?.clave;
    filas.innerHTML = '';
    for (const m of mags) {
      const f = document.createElement('div');
      f.className = 'fila';
      f.title = m.formula;
      const teo = textoTeoria(m);
      const reg = this.almacen[carga]?.[m.clave];
      const dec = m.unidad === 'mm' ? 2 : 2;
      f.innerHTML = `
        <span class="nom">${m.nombre} <em>${m.unidad}</em></span>
        <span class="teo">${teo}</span>
        <span class="sim">${fmt(m.simulacion, dec)}</span>
        <span class="med">${m.medible ? `<input data-clave="${m.clave}" inputmode="decimal" placeholder="${m.clave.startsWith('t') ? 'N o Hz' : 'medir'}" value="${reg ? fmt(reg.medicion, 2) : ''}">` : '<i>no se mide</i>'}</span>
        <span class="dif"></span>`;
      filas.appendChild(f);
      this.pintarDif(f, m, reg?.medicion);
      const inp = f.querySelector('input');
      if (inp) {
        inp.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') inp.blur();
        });
        inp.addEventListener('change', () => this.guardar(m, inp, f));
      }
    }
    if (claveEnfocada) (filas.querySelector(`input[data-clave="${claveEnfocada}"]`) as HTMLInputElement | null)?.focus();
    this.el.querySelector('.avisos')!.innerHTML = avisos.map((a) => `<p>${a}</p>`).join('');
    const esc = this.el.querySelector('.escala') as HTMLButtonElement;
    esc.textContent = exagerar && factor > 1 ? `Deformación ×${fmt(factor, 0)}` : 'Escala real ×1';
    esc.classList.toggle('real', !(exagerar && factor > 1));
    this.alCambiarTamano();
  }

  private guardar(m: Magnitud, inp: HTMLInputElement, fila: HTMLElement): void {
    const txt = inp.value.trim().toLowerCase();
    if (!txt) {
      if (this.almacen[this.carga]) delete this.almacen[this.carga][m.clave];
      escribir(this.almacen);
      this.pintarDif(fila, m, undefined);
      return;
    }
    let v = parseFloat(txt.replace(/\s/g, '').replace(',', '.'));
    if (!isFinite(v)) {
      inp.value = '';
      return;
    }
    if (txt.endsWith('hz')) {
      const T = this.convertir(m.clave, v);
      if (T === null) return;
      v = T;
      inp.value = fmt(v, 2);
    }
    (this.almacen[this.carga] ??= {})[m.clave] = { nombre: m.nombre, unidad: m.unidad, teoria: textoTeoria(m), simulacion: m.simulacion, medicion: v };
    escribir(this.almacen);
    this.pintarDif(fila, m, v);
  }

  private pintarDif(fila: Element, m: Magnitud, med: number | undefined): void {
    const d = fila.querySelector('.dif') as HTMLElement;
    d.className = 'dif';
    d.title = '';
    // un porcentaje sobre un valor que se muestra como 0,00 no significa nada: se deja en blanco
    const minimo = 0.005;
    if (med !== undefined) {
      if (Math.abs(m.simulacion) < minimo) {
        d.textContent = '';
        return;
      }
      const e = ((med - m.simulacion) / m.simulacion) * 100;
      d.textContent = `${e >= 0 ? '+' : ''}${fmt(e, 0)} %`;
      d.className = `dif medida ${Math.abs(e) <= 15 ? 'bien' : Math.abs(e) <= 35 ? 'regular' : 'mal'}`;
      d.title = 'Medición frente a simulación';
      return;
    }
    const t = m.teoria;
    if (t === null) {
      d.textContent = '';
      return;
    }
    if (Array.isArray(t)) {
      if (t[1] < 0.005 && Math.abs(m.simulacion) < 0.005) {
        d.textContent = '';
        return;
      }
      const dentro = m.simulacion >= t[0] * 0.98 && m.simulacion <= t[1] * 1.02;
      d.textContent = dentro ? 'en rango' : 'fuera';
      d.className = `dif teorica ${dentro ? 'bien' : 'regular'}`;
    } else if (Math.abs(t) < minimo) {
      d.textContent = '';
      return;
    } else {
      const e = ((m.simulacion - t) / t) * 100;
      d.textContent = `${e >= 0 ? '+' : ''}${fmt(e, 0)} %`;
      d.className = `dif teorica ${Math.abs(e) <= 5 ? 'bien' : Math.abs(e) <= 25 ? 'regular' : 'mal'}`;
    }
    d.title = 'Simulación frente a teoría';
  }

  private exportar(): void {
    const filas = [['configuracion de carga', 'magnitud', 'unidad', 'teoria', 'simulacion', 'medicion', 'diferencia medicion-simulacion %']];
    for (const [carga, regs] of Object.entries(this.almacen)) {
      for (const r of Object.values(regs)) {
        const dif = Math.abs(r.simulacion) >= 0.005 ? ((r.medicion - r.simulacion) / r.simulacion) * 100 : NaN;
        filas.push([carga, r.nombre, r.unidad, r.teoria, num(r.simulacion), num(r.medicion), num(dif)]);
      }
    }
    // tambien la configuracion actual, aunque no tenga mediciones
    for (const m of this.mags) {
      if (!this.almacen[this.carga]?.[m.clave]) filas.push([this.carga, m.nombre, m.unidad, textoTeoria(m), num(m.simulacion), '', '']);
    }
    const csv = '﻿' + filas.map((f) => f.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const boton = this.el.querySelector('.csv') as HTMLButtonElement;
    const mostrar = (t: string) => {
      boton.textContent = t;
      setTimeout(() => (boton.textContent = 'Exportar CSV'), 2400);
    };
    void descargar('ensayo-maqueta-rothenbaum.csv', csv, 'text/csv;charset=utf-8').then((r) => {
      if (r !== 'no-disponible') return;
      // si no se puede guardar el archivo, queda en el portapapeles para pegarlo en una hoja de calculo
      navigator.clipboard
        ?.writeText(csv.slice(1))
        .then(() => mostrar('CSV copiado'))
        .catch(() => mostrar('No se pudo exportar'));
    });
  }
}

function textoTeoria(m: Magnitud): string {
  const t = m.teoria;
  if (t === null) return '';
  if (Array.isArray(t)) return `${fmt(t[0], 2)} a ${fmt(t[1], 2)}`;
  return fmt(t, 2);
}

function num(v: number): string {
  return isFinite(v) ? v.toFixed(4).replace('.', ',') : '';
}

function leer(): Almacen {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Almacen;
  } catch {
    return {};
  }
}

function escribir(a: Almacen): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(a));
  } catch {
    /* sin almacenamiento */
  }
}
