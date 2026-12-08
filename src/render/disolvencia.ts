/**
 * Mezcla de los dos mundos con un borde de ruido luminoso (para pasar del estadio a
 * la maqueta como si el estadio "se volviera" maqueta).
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export class Disolvencia {
  private quad: FullScreenQuad;
  private mat: THREE.ShaderMaterial;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tA: { value: null },
        tB: { value: null },
        t: { value: 0 },
        aspecto: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tA;
        uniform sampler2D tB;
        uniform float t;
        uniform float aspecto;
        varying vec2 vUv;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float ruido(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float s = 0.0; float a = 0.5;
          for (int k = 0; k < 5; k++) { s += a * ruido(p); p *= 2.03; a *= 0.5; }
          return s;
        }
        void main() {
          vec2 p = (vUv - 0.5) * vec2(aspecto, 1.0);
          // avanza desde el centro hacia afuera, con borde irregular
          float d = length(p) * 0.9 + 0.35 * fbm(p * 4.0 + 3.1);
          float frente = t * 1.6 - 0.15;
          float m = smoothstep(frente - 0.04, frente + 0.04, d);
          vec4 a = texture2D(tA, vUv);
          vec4 b = texture2D(tB, vUv);
          float borde = 1.0 - smoothstep(0.0, 0.05, abs(d - frente));
          vec3 c = mix(b.rgb, a.rgb, m) + vec3(1.0, 0.72, 0.42) * borde * 0.55 * (1.0 - abs(2.0 * t - 1.0) * 0.6);
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  render(r: THREE.WebGLRenderer, a: THREE.Texture, b: THREE.Texture, t: number): void {
    const u = this.mat.uniforms;
    u.tA.value = a;
    u.tB.value = b;
    u.t.value = t;
    u.aspecto.value = innerWidth / innerHeight;
    r.setRenderTarget(null);
    this.quad.render(r);
  }
}
