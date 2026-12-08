/**
 * Materiales. Cada valor indica de donde sale. Los marcados con `calibrar` deben
 * medirse con el protocolo de ensayo (docs/protocolo-de-ensayo.md) antes de comparar.
 */
export interface Material {
  nombre: string;
  /** Modulo de elasticidad (Pa). */
  E: number;
  /** Modulo de corte (Pa). */
  G: number;
  /** Densidad (kg/m3). */
  rho: number;
  /** Resistencia de referencia (Pa): flexion para madera y MDF, rotura para cables. */
  resistencia: number;
  fuente: string;
  calibrar: boolean;
}

export const MDF: Material = {
  nombre: 'MDF 12 mm',
  E: 2.5e9,
  // Sin dato publicado fiable para G del MDF: se toma E / (2 (1 + 0,25)).
  G: 2.5e9 / 2.5,
  rho: 750,
  resistencia: 20e6,
  fuente: 'EN 622-5 (ficha tecnica Swiss Krono): E >= 2500 MPa (9 a 12 mm), flexion >= 20 MPa, densidad ~750 kg/m3',
  calibrar: true,
};

export const PINO: Material = {
  nombre: 'Liston de pino 2x2 cm',
  E: 9.3e9,
  G: 9.3e9 / 16,
  rho: 450,
  resistencia: 40e6,
  fuente: 'Pinus patula: densidad 0,43 a 0,48 g/cm3 (CENICAFE); E ~ 94.900 kgf/cm2 ~ 9.300 MPa (clasificacion mecanica mexicana)',
  calibrar: true,
};

/** Nailon: valor provisional. No hay un modulo publicado fiable para hilo comercial. */
export const NAILON: Material = {
  nombre: 'Nailon',
  E: 2.5e9,
  G: 0,
  rho: 1140,
  resistencia: 300e6,
  fuente: 'Provisional (poliamida 6 tipica). Medir EA colgando masas de 1 m de hilo.',
  calibrar: true,
};

export const ACERO: Material = {
  nombre: 'Acero S355',
  E: 210e9,
  G: 81e9,
  rho: 7850,
  resistencia: 355e6,
  fuente: 'EN 1993-1-1',
  calibrar: false,
};

/** Cable cerrado (full locked coil): modulo efectivo tipico. */
export const CABLE_ACERO: Material = {
  nombre: 'Cable cerrado de acero',
  E: 160e9,
  G: 0,
  rho: 7850,
  resistencia: 1570e6,
  fuente: 'EN 1993-1-11: modulo de cables cerrados ~160 GPa (valor tipico, estimado)',
  calibrar: false,
};
