import type { Seccion } from '../solver/fem';

/**
 * Seccion rectangular. hy: dimension a lo largo de y local; hz: a lo largo de z local.
 * Iz (flexion con desplazamiento en y) = hz hy^3 / 12.
 */
export function rectangular(hy: number, hz: number): Seccion {
  const a = Math.max(hy, hz);
  const b = Math.min(hy, hz);
  // Torsion de Saint-Venant (Roark, Tabla 10.7): J = a b^3 [1/3 - 0.21 (b/a)(1 - b^4 / (12 a^4))]
  const J = a * b ** 3 * (1 / 3 - 0.21 * (b / a) * (1 - b ** 4 / (12 * a ** 4)));
  return { A: hy * hz, Iz: (hz * hy ** 3) / 12, Iy: (hy * hz ** 3) / 12, J };
}

/** Tubo circular de diametro exterior D y espesor t. */
export function tubo(D: number, t: number): Seccion {
  const Di = D - 2 * t;
  const I = (Math.PI / 64) * (D ** 4 - Di ** 4);
  return { A: (Math.PI / 4) * (D ** 2 - Di ** 2), Iy: I, Iz: I, J: 2 * I };
}

/** Seccion circular maciza. */
export function circular(d: number): Seccion {
  const I = (Math.PI / 64) * d ** 4;
  return { A: (Math.PI / 4) * d * d, Iy: I, Iz: I, J: 2 * I };
}
