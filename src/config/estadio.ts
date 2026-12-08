/**
 * Estadio Am Rothenbaum (Hamburgo), Centre Court. Unidades SI.
 *
 * DATOS PUBLICADOS (con fuente):
 *  - Abertura interior circular de 63 m y techo fijo exterior de ~17 m de ancho
 *    (Schweger Architects). Luz libre ~100 m (Werner Sobek; AR Ingenieure).
 *  - Techo interior retractil de ~3.000 m2, poliester con PVC de 1,2 mm (Schweger;
 *    TensiNet). Se recoge en 4 a 5 min hacia una nabe colgada sobre la pista
 *    (amrothenbaum.hamburg; Schweger; Hightex). Cabrestantes para mover y cilindros
 *    hidraulicos para tensar (AR Ingenieure).
 *  - 1996 a 1998; arquitecto Peter P. Schweger; ingenieria Sobek und Rieger (Werner
 *    Sobek), jefe de proyecto Alfred Rein; rehabilitado 2019 a 2020 (AR Ingenieure).
 *  - Aforo 13.200 (1997 a 2019) y 10.000 desde 2020.
 *
 * ESTIMADO (no publicado; elegido para que la simulacion sea verosimil):
 *  - 18 ejes (conteo de mastiles en las fotos de AR Ingenieure), alturas, secciones,
 *    diametros de cable, pretensado y masa de la nabe.
 */
export const ESTADIO = {
  n: 18,
  /** Anillo de compresion: radio del eje y altura. */
  Ro: 50,
  yo: 24,
  tuboAnillo: { D: 1.0, t: 0.03 },
  /** Anillo de traccion (cables) y mastiles. */
  Ri: 31.5,
  yTop: 29,
  yBot: 19,
  tuboMastil: { D: 0.4, t: 0.016 },
  /** Nabe colgada. */
  rNabe: 3.5,
  yNabe: 25,
  masaNabe: 20000,
  tuboNabe: { D: 0.6, t: 0.03 },
  /** Columnas en V bajo cada eje. */
  rBaseColumna: 53,
  tuboColumna: { D: 0.6, t: 0.02 },
  /** Cables cerrados: area metalica (m2) y pretensado del cable superior (N). */
  cableSup: { d: 0.07, A: 3.46e-3 },
  cableInf: { d: 0.07, A: 3.46e-3 },
  radio: { d: 0.04, A: 1.02e-3 },
  anilloTraccion: { d: 0.12, A: 9.0e-3 },
  pretensado: 1.2e6,
  /** Membranas. */
  membranaInterior: { area: 3000, masaArea: 1.1 },
  membranaExterior: { area: 5000, masaArea: 1.1 },
  /** Divisiones de cada radio (para repartir el peso de la membrana cerrada). */
  divRadio: 4,
  aforo: 10000,
} as const;

export const FUENTES_ESTADIO = [
  { nombre: 'Schweger Architects, Centre Court DTB Rothenbaum', url: 'https://schweger-architects.com/projects/centre-court-dtb-rothenbaum-hamburg/' },
  { nombre: 'Werner Sobek, Rothenbaum Stadium', url: 'https://wernersobek.com/projects/rothenbaum-stadium' },
  { nombre: 'TensiNet, Convertible Roof for the Centercourt Hamburg-Rothenbaum', url: 'https://tensinet.com/index.php/projects-database/projects/3918' },
  { nombre: 'AR Ingenieure, reparacion de la cubierta (2019)', url: 'https://cdn.prod.website-files.com/6322d31d6497ad720c0ae0f1/6322d31d6497ad79bc0ae3dc_045%20EN%20Hamburg%20Rothenbaum%20B.pdf' },
  { nombre: 'Am Rothenbaum, Das Dach', url: 'https://amrothenbaum.hamburg/das-dach/' },
];
