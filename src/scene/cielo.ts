/**
 * Cielo fisico (Preetham) con sol, su mapa de entorno filtrado (PMREM) y niebla.
 */
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

export interface Cielo {
  sky: Sky;
  sol: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  dirSol: THREE.Vector3;
  entorno: THREE.Texture;
}

export function crearCielo(renderer: THREE.WebGLRenderer, escena: THREE.Scene, elevacion = 17, azimut = 215): Cielo {
  const sky = new Sky();
  sky.scale.setScalar(4500);
  // el cielo de Preetham esta calibrado para exposicion ~0,5; se atenua para que no se queme
  sky.material.uniforms.uBrilloCielo = { value: 0.5 };
  sky.material.fragmentShader = sky.material.fragmentShader
    .replace('uniform float time;', 'uniform float time;\nuniform float uBrilloCielo;')
    .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * uBrilloCielo, 1.0 );');
  const u = sky.material.uniforms;
  u.cloudCoverage.value = 0.45;
  u.cloudDensity.value = 0.5;
  u.turbidity.value = 5.5;
  u.rayleigh.value = 1.4;
  u.mieCoefficient.value = 0.004;
  u.mieDirectionalG.value = 0.82;
  const phi = THREE.MathUtils.degToRad(90 - elevacion);
  const theta = THREE.MathUtils.degToRad(azimut);
  const dirSol = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
  u.sunPosition.value.copy(dirSol);
  escena.add(sky);

  // entorno a partir del cielo
  const pm = new THREE.PMREMGenerator(renderer);
  const tmp = new THREE.Scene();
  const skyEnv = new Sky();
  skyEnv.scale.setScalar(4500);
  skyEnv.material.uniforms.turbidity.value = u.turbidity.value;
  skyEnv.material.uniforms.rayleigh.value = u.rayleigh.value;
  skyEnv.material.uniforms.mieCoefficient.value = u.mieCoefficient.value;
  skyEnv.material.uniforms.mieDirectionalG.value = u.mieDirectionalG.value;
  skyEnv.material.uniforms.sunPosition.value.copy(dirSol);
  tmp.add(skyEnv);
  // suelo oscuro y neutro: si fuera verde tine de verde las caras verticales (contrahuellas, fachadas)
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(4000, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x57534b }));
  suelo.position.y = -5;
  tmp.add(suelo);
  const rt = pm.fromScene(tmp, 0.02, 1, 5000);
  pm.dispose();
  escena.environment = rt.texture;
  escena.environmentIntensity = 0.38;

  const sol = new THREE.DirectionalLight(0xffe2c0, 2.6);
  sol.position.copy(dirSol).multiplyScalar(260);
  sol.target.position.set(0, 0, 0);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  const s = sol.shadow.camera;
  s.left = -130;
  s.right = 130;
  s.top = 130;
  s.bottom = -130;
  s.near = 10;
  s.far = 600;
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.04;
  sol.shadow.radius = 3;
  escena.add(sol, sol.target);

  const hemi = new THREE.HemisphereLight(0xbfd6ff, 0x5a5040, 0.3);
  escena.add(hemi);

  escena.fog = new THREE.FogExp2(0xcfd3d6, 0.00105);
  return { sky, sol, hemi, dirSol, entorno: rt.texture };
}
