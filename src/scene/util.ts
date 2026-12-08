import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0);

/** Cilindro (tubo macizo) entre dos puntos. */
export function tuboEntre(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, radial = 16): THREE.Mesh {
  const d = new THREE.Vector3().subVectors(b, a);
  const L = d.length();
  const g = new THREE.CylinderGeometry(r, r, L, radial, 1, false);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Matriz para instanciar un cilindro unitario entre dos puntos. */
export function matrizEntre(a: THREE.Vector3, b: THREE.Vector3, r: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  const d = new THREE.Vector3().subVectors(b, a);
  const L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize());
  return out.compose(new THREE.Vector3().copy(a).add(b).multiplyScalar(0.5), q, new THREE.Vector3(r, L, r));
}

export function suavizar(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function easeInOut(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Inyecta translucidez a contraluz en un material estandar o fisico. */
export function translucido(mat: THREE.MeshStandardMaterial, fuerza = 0.55): { value: number } {
  const u = { value: fuerza };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uTransl = u;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTransl;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  vec3 Ld = directionalLights[ 0 ].direction;
  float atras = max( dot( -normal, Ld ), 0.0 );
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * atras * uTransl * 0.35;
}
#endif`,
      );
  };
  return u;
}

export function eliminar(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
  });
  obj.removeFromParent();
}
