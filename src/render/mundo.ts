/**
 * Un "mundo" es una escena con su camara, sus controles y su cadena de postproceso.
 * Hay dos: el estadio (escala 1:1, metros) y la maqueta (escala de mesa).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { easeInOut } from '../scene/util';

export interface Pose {
  pos: THREE.Vector3;
  obj: THREE.Vector3;
}

export interface OpcionesMundo {
  fov: number;
  /** Campo de vision vertical en pantallas verticales (celular). */
  fovVertical: number;
  near: number;
  far: number;
  /** Radio de la oclusion ambiental en unidades de la escena. */
  radioAO: number;
  bloom: number;
  minDist: number;
  maxDist: number;
  /** Muestras de MSAA (0 = sin MSAA). */
  muestras: number;
  /** La GPU puede dibujar en coma flotante; si no, todo va en 8 bits y sin AO ni bloom. */
  flotante: boolean;
  /** Crear la pasada de oclusion ambiental. */
  conAO: boolean;
  /** Crear la pasada de bloom. */
  conBloom: boolean;
}

interface Vuelo {
  de: Pose;
  a: Pose;
  t: number;
  dur: number;
  fin: () => void;
}

export class Mundo {
  readonly camara: THREE.PerspectiveCamera;
  readonly controles: OrbitControls;
  readonly composer: EffectComposer;
  readonly ao: GTAOPass | null = null;
  readonly bloom: UnrealBloomPass | null = null;
  private vuelo: Vuelo | null = null;
  /** Desplazamiento vertical de la imagen en px (para dejar libre la parte de abajo). */
  private despY = 0;
  private despYObj = 0;

  constructor(
    readonly renderer: THREE.WebGLRenderer,
    readonly escena: THREE.Scene,
    private op: OpcionesMundo,
  ) {
    const w = innerWidth;
    const h = innerHeight;
    this.camara = new THREE.PerspectiveCamera(op.fov, w / h, op.near, op.far);
    this.controles = new OrbitControls(this.camara, renderer.domElement);
    this.controles.enableDamping = true;
    this.controles.dampingFactor = 0.07;
    this.controles.minDistance = op.minDist;
    this.controles.maxDistance = op.maxDist;
    this.controles.maxPolarAngle = Math.PI * 0.495;
    this.controles.enabled = false;

    // las pasadas de AO y bloom usan coma flotante por dentro: sin ella no se crean
    const tipo = op.flotante ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: tipo, samples: op.muestras });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(escena, this.camara));
    if (op.conAO && op.flotante) {
      this.ao = new GTAOPass(escena, this.camara, w, h);
      this.ao.updateGtaoMaterial({ radius: op.radioAO, distanceExponent: 1.4, thickness: 1, scale: 1.1, samples: 16 });
      this.ao.blendIntensity = 0.9;
      this.composer.addPass(this.ao);
    }
    if (op.conBloom && op.flotante) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), op.bloom, 0.55, 0.88);
      this.composer.addPass(this.bloom);
    }
    this.composer.addPass(new OutputPass());
  }

  setTamano(w: number, h: number, pr: number): void {
    this.camara.aspect = w / h;
    this.camara.fov = w / h < 1 ? this.op.fovVertical : this.op.fov;
    this.aplicarDesplazamiento();
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
  }

  pose(): Pose {
    return { pos: this.camara.position.clone(), obj: this.controles.target.clone() };
  }

  /** Coloca la camara sin animar. Si habia un vuelo en curso, lo da por terminado. */
  fijar(p: Pose): void {
    const v = this.vuelo;
    this.vuelo = null;
    this.camara.position.copy(p.pos);
    this.controles.target.copy(p.obj);
    this.camara.lookAt(p.obj);
    this.controles.update();
    v?.fin();
  }

  /** Vuelo de camara interpolando en coordenadas esfericas alrededor del objetivo. */
  volar(a: Pose, dur: number): Promise<void> {
    return new Promise((fin) => {
      this.vuelo?.fin();
      this.vuelo = { de: this.pose(), a: { pos: a.pos.clone(), obj: a.obj.clone() }, t: 0, dur, fin };
    });
  }

  get volando(): boolean {
    return this.vuelo !== null;
  }

  /** Sube la imagen dy px (suave), p. ej. cuando una tarjeta tapa la parte inferior. */
  desplazarVista(dy: number): void {
    this.despYObj = dy;
  }

  private aplicarDesplazamiento(): void {
    const w = innerWidth;
    const h = innerHeight;
    if (Math.abs(this.despY) < 0.5) this.camara.clearViewOffset();
    else this.camara.setViewOffset(w, h, 0, this.despY, w, h);
    this.camara.updateProjectionMatrix();
  }

  update(dt: number): void {
    if (Math.abs(this.despYObj - this.despY) > 0.25) {
      this.despY += (this.despYObj - this.despY) * Math.min(1, dt * 5);
      this.aplicarDesplazamiento();
    }
    const v = this.vuelo;
    if (!v) {
      this.controles.update(dt);
      return;
    }
    v.t += dt;
    const s = easeInOut(v.t / v.dur);
    const obj = v.de.obj.clone().lerp(v.a.obj, s);
    const e0 = new THREE.Spherical().setFromVector3(v.de.pos.clone().sub(v.de.obj));
    const e1 = new THREE.Spherical().setFromVector3(v.a.pos.clone().sub(v.a.obj));
    let dth = e1.theta - e0.theta;
    if (dth > Math.PI) dth -= 2 * Math.PI;
    if (dth < -Math.PI) dth += 2 * Math.PI;
    const r = Math.exp(Math.log(e0.radius) + (Math.log(e1.radius) - Math.log(e0.radius)) * s);
    const e = new THREE.Spherical(r, e0.phi + (e1.phi - e0.phi) * s, e0.theta + dth * s);
    this.camara.position.setFromSpherical(e).add(obj);
    this.controles.target.copy(obj);
    this.camara.lookAt(obj);
    if (v.t >= v.dur) {
      this.vuelo = null;
      this.controles.update();
      v.fin();
    }
  }

  /** Dibuja. Si aPantalla es falso deja el resultado en composer.readBuffer. */
  render(aPantalla: boolean): void {
    this.composer.renderToScreen = aPantalla;
    this.composer.render();
  }

  get textura(): THREE.Texture {
    return this.composer.readBuffer.texture;
  }
}
