/**
 * Parametros de la maqueta (unidades SI: m, N, Pa, kg).
 *
 * Datos del grupo (mensaje de WhatsApp): aro de 43 cm x 2,5 cm, aro de 24 cm x 2,5 cm,
 * disco de 10 cm, MDF de 12 mm, 8 listones 2x2x10 cm y 8 listones 2x2x7 cm, nailon.
 * Lo que aun no se sabe queda como valor por defecto editable desde la propia escena:
 *  - patas 10 cm y mastiles 7 cm (mas parecido a las proporciones del estadio),
 *  - aros circulares, diametros medidos por el borde exterior,
 *  - nailon monofilamento de 0,5 mm con E provisional (hay que medirlo).
 */
import { MDF, NAILON, PINO } from './materiales';

export type FormaAro = 'circular' | 'poligonal';
export type TipoNailon = 'monofilamento' | 'trenzado';

export interface ParamsMaqueta {
  n: number;
  forma: FormaAro;
  /** 'exterior': D medido por el borde de afuera; 'eje': por la mitad del ancho. */
  referencia: 'exterior' | 'eje';
  aroExt: { D: number; ancho: number; espesor: number };
  aroInt: { D: number; ancho: number; espesor: number };
  disco: { D: number; espesor: number; /** cuanto queda el disco por debajo de las puntas de los mastiles */ desnivel: number };
  patas: { L: number; lado: number };
  mastiles: { L: number; lado: number };
  nailon: { tipo: TipoNailon; d: number; E: number; rho: number; rotura: number };
  /** Pretensado del cable superior (N). Se mide con la frecuencia de vibracion. */
  pretensado: number;
  mdf: { E: number; G: number; rho: number };
  pino: { E: number; G: number; rho: number };
}

export const MAQUETA_POR_DEFECTO: ParamsMaqueta = {
  n: 8,
  forma: 'circular',
  referencia: 'exterior',
  aroExt: { D: 0.43, ancho: 0.025, espesor: 0.012 },
  aroInt: { D: 0.24, ancho: 0.025, espesor: 0.012 },
  disco: { D: 0.1, espesor: 0.012, desnivel: 0.035 },
  patas: { L: 0.1, lado: 0.02 },
  mastiles: { L: 0.07, lado: 0.02 },
  nailon: { tipo: 'monofilamento', d: 0.0005, E: NAILON.E, rho: NAILON.rho, rotura: 60 },
  pretensado: 5,
  mdf: { E: MDF.E, G: MDF.G, rho: MDF.rho },
  pino: { E: PINO.E, G: PINO.G, rho: PINO.rho },
};

/** Costos reportados por el grupo (pesos colombianos). */
export const COSTOS = [
  { item: 'Tabla MDF 12 mm', valor: 10000 },
  { item: 'Liston 2x2', valor: 12000 },
  { item: 'Nailon', valor: 6000 },
  { item: 'Tornillos', valor: 2400 },
];

export function clonarParams(p: ParamsMaqueta): ParamsMaqueta {
  return JSON.parse(JSON.stringify(p)) as ParamsMaqueta;
}
