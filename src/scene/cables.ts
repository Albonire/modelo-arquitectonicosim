/**
 * Cables como cilindros instanciados. Cada cable es un segmento recto entre dos puntos.
 * Para que los cables finos no desaparezcan a lo lejos, su radio visible nunca baja
 * de un ancho minimo en pixeles (como se ven en las fotos).
 */
import * as THREE from 'three';

export interface SegmentoCable {
  a: THREE.Vector3;
  b: THREE.Vector3;
  radio: number;
  /** Datos para el tooltip. */
  nombre: string;
  /** Indice en el resultado del solver (o -1). */
  ref: number;
}

const Y = new THREE.Vector3(0, 1, 0);

export class Cables {
  readonly mesh: THREE.InstancedMesh;
  readonly segs: SegmentoCable[];
  readonly material: THREE.MeshStandardMaterial;
  minPx = 1.1;
  /** Intensidad del brillo propio (modo rayos X). */
  readonly brillo = { value: 0 };
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private d = new THREE.Vector3();
  private mid = new THREE.Vector3();

  constructor(segs: SegmentoCable[], material: THREE.MeshStandardMaterial, radial = 8) {
    this.segs = segs;
    const geo = new THREE.CylinderGeometry(1, 1, 1, radial, 1, true);
    this.material = material;
    const brillo = this.brillo;
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uBrillo = brillo;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uBrillo;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
#if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )
totalEmissiveRadiance += vColor.rgb * uBrillo;
#endif`,
        );
    };
    this.mesh = new THREE.InstancedMesh(geo, material, Math.max(1, segs.length));
    this.mesh.count = segs.length;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    for (let k = 0; k < segs.length; k++) this.mesh.setColorAt(k, new THREE.Color(1, 1, 1));
  }

  /** Recalcula matrices. Llamar cada cuadro si la camara se mueve. */
  actualizar(camara: THREE.PerspectiveCamera, altoPx: number): void {
    const k = (2 * Math.tan(THREE.MathUtils.degToRad(camara.fov) / 2)) / altoPx;
    const pc = camara.position;
    // las posiciones de los segmentos estan en el espacio del padre del mesh
    const inv = this.mesh.parent ? new THREE.Matrix4().copy(this.mesh.parent.matrixWorld) : null;
    const pw = new THREE.Vector3();
    for (let i = 0; i < this.segs.length; i++) {
      const sg = this.segs[i];
      this.d.subVectors(sg.b, sg.a);
      const L = this.d.length();
      this.mid.addVectors(sg.a, sg.b).multiplyScalar(0.5);
      pw.copy(this.mid);
      if (inv) pw.applyMatrix4(inv);
      const escala = inv ? inv.getMaxScaleOnAxis() : 1;
      const dist = pw.distanceTo(pc);
      const r = Math.max(sg.radio, (this.minPx * 0.5 * k * dist) / escala);
      this.q.setFromUnitVectors(Y, this.d.normalize());
      this.s.set(r, L, r);
      this.m.compose(this.mid, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  colorear(f: (i: number) => THREE.Color): void {
    for (let i = 0; i < this.segs.length; i++) this.mesh.setColorAt(i, f(i));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** Busca el cable mas cercano al cursor (en pixeles). */
  elegir(camara: THREE.Camera, x: number, y: number, ancho: number, alto: number, radioPx = 9): number {
    let mejor = -1;
    let dmin = radioPx;
    const pa = new THREE.Vector3();
    const pb = new THREE.Vector3();
    const mw = this.mesh.parent?.matrixWorld;
    for (let i = 0; i < this.segs.length; i++) {
      pa.copy(this.segs[i].a);
      pb.copy(this.segs[i].b);
      if (mw) {
        pa.applyMatrix4(mw);
        pb.applyMatrix4(mw);
      }
      pa.project(camara);
      pb.project(camara);
      if (pa.z > 1 || pb.z > 1) continue;
      const ax = ((pa.x + 1) / 2) * ancho;
      const ay = ((1 - pa.y) / 2) * alto;
      const bx = ((pb.x + 1) / 2) * ancho;
      const by = ((1 - pb.y) / 2) * alto;
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy;
      let t = l2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
      if (d < dmin) {
        dmin = d;
        mejor = i;
      }
    }
    return mejor;
  }
}

/** Escala de color divergente: traccion en azules, compresion en naranjas. */
export function colorFuerza(v: number, vmax: number, out = new THREE.Color()): THREE.Color {
  const t = Math.max(-1, Math.min(1, v / Math.max(vmax, 1e-12)));
  const neutro = new THREE.Color('#c9ced6');
  if (t >= 0) {
    const a = new THREE.Color('#7cc4ff');
    const b = new THREE.Color('#1f6fe0');
    out.copy(neutro).lerp(a, Math.min(1, t * 2)).lerp(b, Math.max(0, t * 2 - 1));
  } else {
    const a = new THREE.Color('#ffb478');
    const b = new THREE.Color('#e8590c');
    const s = -t;
    out.copy(neutro).lerp(a, Math.min(1, s * 2)).lerp(b, Math.max(0, s * 2 - 1));
  }
  return out;
}
