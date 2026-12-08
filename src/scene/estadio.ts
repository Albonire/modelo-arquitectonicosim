/**
 * Estadio Am Rothenbaum a escala 1:1: entorno, gradas, pista, fachada, estructura del
 * techo, membranas (forma de equilibrio por densidad de fuerzas) y techo retractil.
 * Unidades: metros. Eje y vertical.
 */
import * as THREE from 'three';
import { ESTADIO } from '../config/estadio';
import type { Resultado } from '../solver/fem';
import type { ModeloEstadio } from '../structure/modeloEstadio';
import { Cables, colorFuerza, type SegmentoCable } from './cables';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { normalTejido, prng, texArcilla, texCalle, texCesped, texConcreto, texFachada, texVilla } from './texturas';
import { matrizEntre, suavizar, translucido, tuboEntre } from './util';

const E = ESTADIO;
/** Calles del barrio (estimadas, solo para dar contexto urbano). */
const CALLE_Z = 104;
const CALLE_X = 98;
const N = E.n;
const DT = (2 * Math.PI) / N;

/** Radio del borde interior de las gradas (superelipse alrededor de la pista). */
function radioSuperelipse(phi: number, a: number, b: number, p: number): number {
  const c = Math.abs(Math.cos(phi)) / a;
  const s = Math.abs(Math.sin(phi)) / b;
  return Math.pow(Math.pow(c, p) + Math.pow(s, p), -1 / p);
}

const FILAS = 26;
const CONTRAHUELLA = 0.42;
const Y0_GRADA = 1.3;
const R_TOP_GRADA = 44;
const SE = { a: 21, b: 14.5, p: 4 };
function radioFila(k: number, phi: number): number {
  const r0 = radioSuperelipse(phi, SE.a, SE.b, SE.p);
  return r0 + (R_TOP_GRADA - r0) * (k / FILAS);
}
const yFila = (k: number) => Y0_GRADA + k * CONTRAHUELLA;

export interface InfoElemento {
  nombre: string;
  valor: string;
  formula: string;
}

export class Estadio {
  readonly grupo = new THREE.Group();
  readonly cables: Cables;
  private segsInfo: { tipo: 'cable'; idx: number; grupo: string; eje: number }[] = [];
  private vigas: { mesh: THREE.Mesh; idx: number; grupo: string; eje: number; mat: THREE.MeshStandardMaterial }[] = [];
  private memInt!: { geo: THREE.BufferGeometry; nu: number; nv: number; mesh: THREE.Mesh };
  private matMembrana: THREE.MeshPhysicalMaterial;
  private matMembranaInt: THREE.MeshPhysicalMaterial;
  private matPintura: THREE.MeshStandardMaterial;
  private particulas!: { mesh: THREE.InstancedMesh; caminos: { pts: THREE.Vector3[]; vel: number; fase: number }[] };
  abierto = 0;
  objetivoAbierto = 0;
  rayosX = 0;
  objetivoRayosX = 0;
  private resCerrado: Resultado | null = null;
  private resAbierto: Resultado | null = null;
  private tiempo = 0;
  private ultimoAbiertoDibujado = -1;
  /** La geometria cambio y hay que recalcular la sombra del sol. */
  sombraSucia = true;

  constructor(private me: ModeloEstadio) {
    this.matPintura = new THREE.MeshStandardMaterial({ color: 0xeef0f2, metalness: 0.35, roughness: 0.38 });
    this.matMembrana = new THREE.MeshPhysicalMaterial({
      color: 0xdcd8cf,
      roughness: 0.66,
      metalness: 0,
      envMapIntensity: 0.75,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xffffff),
      sheenRoughness: 0.6,
      side: THREE.DoubleSide,
      normalMap: normalTejido(),
      normalScale: new THREE.Vector2(0.25, 0.25),
    });
    this.matMembrana.normalMap!.repeat.set(60, 60);
    translucido(this.matMembrana, 0.6);
    this.matMembranaInt = this.matMembrana.clone();
    translucido(this.matMembranaInt, 0.75);

    this.entorno();
    this.gradas();
    this.pista();
    this.fachada();
    this.cables = this.estructura();
    this.membranaExterior();
    this.membranaInterior();
    this.crearParticulas();
    this.grupo.add(this.cables.mesh);
  }

  // ---------------------------------------------------------------- entorno
  private entorno(): void {
    const g = this.grupo;
    const cesped = texCesped();
    cesped.repeat.set(420, 420);
    const suelo = new THREE.Mesh(
      new THREE.CircleGeometry(2800, 96).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: cesped, roughness: 0.95, color: 0xd8e6c8 }),
    );
    suelo.receiveShadow = true;
    suelo.position.y = -0.02;
    g.add(suelo);

    const conc = texConcreto();
    const plazaTex = conc.clone();
    plazaTex.repeat.set(30, 30);
    plazaTex.needsUpdate = true;
    const plaza = new THREE.Mesh(
      new THREE.RingGeometry(46, 72, 96).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.9, color: 0xaaa59c }),
    );
    plaza.receiveShadow = true;
    plaza.position.y = 0.005;
    g.add(plaza);

    // pistas exteriores de tierra batida
    const arcilla = texArcilla();
    const matArc = new THREE.MeshStandardMaterial({ map: arcilla, roughness: 0.95 });
    const matLinea = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.6 });
    const matValla = new THREE.MeshStandardMaterial({ color: 0x1f4a35, roughness: 0.8, transparent: true, opacity: 0.85 });
    for (let k = 0; k < 6; k++) {
      const c = new THREE.Group();
      const piso = new THREE.Mesh(new THREE.PlaneGeometry(36, 18).rotateX(-Math.PI / 2), matArc);
      piso.receiveShadow = true;
      c.add(piso);
      for (const [w, d, x, z] of [
        [23.77, 0.08, 0, 5.485],
        [23.77, 0.08, 0, -5.485],
        [0.08, 10.97, 11.885, 0],
        [0.08, 10.97, -11.885, 0],
        [0.06, 8.23, 6.4, 0],
        [0.06, 8.23, -6.4, 0],
        [12.8, 0.06, 0, 0],
      ] as const) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), matLinea);
        l.position.set(x, 0.01, z);
        c.add(l);
      }
      const valla = new THREE.Mesh(new THREE.BoxGeometry(36, 3, 18), matValla);
      valla.position.y = 1.5;
      (valla.material as THREE.Material).side = THREE.BackSide;
      c.add(valla);
      const fila = Math.floor(k / 3);
      c.position.set(-150 - fila * 22, 0.01, -45 + (k % 3) * 40);
      g.add(c);
    }

    // calles con aceras (fuera de la plaza del estadio)
    const enCalle = (x: number, z: number, margen: number) => Math.abs(z - CALLE_Z) < 7 + margen || Math.abs(x - CALLE_X) < 7 + margen;
    const asfalto = texCalle();
    asfalto.repeat.set(1, 1400 / 14);
    const matCalle = new THREE.MeshStandardMaterial({ map: asfalto, roughness: 0.93 });
    const acera = texConcreto().clone();
    acera.needsUpdate = true;
    acera.repeat.set(1, 300);
    const matAcera = new THREE.MeshStandardMaterial({ map: acera, roughness: 0.9, color: 0xc9c5bd });
    for (const vert of [false, true]) {
      const calle = new THREE.Mesh(new THREE.PlaneGeometry(10, 1400).rotateX(-Math.PI / 2), matCalle);
      const a1 = new THREE.Mesh(new THREE.PlaneGeometry(3, 1400).rotateX(-Math.PI / 2), matAcera);
      const a2 = a1.clone();
      if (vert) {
        calle.position.set(CALLE_X, 0.02, 0);
        a1.position.set(CALLE_X - 6.5, 0.03, 0);
        a2.position.set(CALLE_X + 6.5, 0.03, 0);
      } else {
        for (const o of [calle, a1, a2]) o.rotation.y = Math.PI / 2;
        calle.position.set(0, 0.025, CALLE_Z);
        a1.position.set(0, 0.035, CALLE_Z - 6.5);
        a2.position.set(0, 0.035, CALLE_Z + 6.5);
      }
      for (const o of [calle, a1, a2]) o.receiveShadow = true;
      g.add(calle, a1, a2);
    }

    // villas de Harvestehude: revoque blanco, tres o cuatro pisos, techo de pizarra.
    // Todas comparten material y se funden en pocas geometrias (pocas llamadas de dibujo).
    const BAHIA = 3.2;
    const PISO = 3.4;
    const rand = prng(7);
    const cuerpos: THREE.BufferGeometry[][] = [[], []];
    const techos: THREE.BufferGeometry[] = [];
    const villas: THREE.Vector3[] = [];
    for (let k = 0; k < 46; k++) {
      const ang = rand() * Math.PI * 2;
      const r = 118 + rand() * 250;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const w = BAHIA * (4 + Math.floor(rand() * 4));
      const d = 12 + rand() * 8;
      if (x < -120 && Math.abs(z) < 90) continue;
      if (enCalle(x, z, Math.max(w, d) / 2 + 3)) continue;
      if (villas.some((v) => Math.hypot(v.x - x, v.z - z) < 30)) continue;
      villas.push(new THREE.Vector3(x, 0, z));
      const h = PISO * (3 + Math.floor(rand() * 2)) + 0.8;
      const rot = -ang + Math.PI / 2;
      const cuerpo = new THREE.BoxGeometry(w, h, d);
      // UV en bahias y pisos: caras +x/-x (fondo d), +y/-y (sin ventanas), +z/-z (frente w)
      const uv = cuerpo.attributes.uv as THREE.BufferAttribute;
      for (let f = 0; f < 6; f++) {
        const sx = f < 2 ? d / BAHIA : f < 4 ? 0 : w / BAHIA;
        const sy = f < 2 || f >= 4 ? (h - 0.8) / PISO : 0;
        for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, uv.getX(i) * sx + (f >= 2 && f < 4 ? 0.02 : 0), uv.getY(i) * sy + 0.0);
      }
      cuerpo.rotateY(rot).translate(x, h / 2, z);
      cuerpos[k % 2].push(cuerpo);
      // techo a cuatro aguas con alero (piramide truncada por la escala)
      const hT = 4.2 + rand() * 1.8;
      const techo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4);
      techo.scale(w * 1.07, hT, d * 1.07);
      techo.rotateY(rot).translate(x, h + hT / 2, z);
      techos.push(techo);
      // chimenea
      const ch = new THREE.BoxGeometry(0.9, 2.2, 0.9).translate(w * 0.22, h + hT * 0.55, 0).rotateY(rot);
      ch.translate(x, 0, z);
      cuerpos[k % 2].push(ch);
    }
    cuerpos.forEach((lista, i) => {
      const mesh = new THREE.Mesh(mergeGeometries(lista), new THREE.MeshStandardMaterial({ map: texVilla(100 + i), roughness: 0.86 }));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    });
    const tejado = new THREE.Mesh(
      mergeGeometries(techos.map((t) => t.toNonIndexed())),
      new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.62, metalness: 0.1 }),
    );
    tejado.castShadow = true;
    tejado.receiveShadow = true;
    g.add(tejado);

    // arboles instanciados
    // copa: tres masas redondeadas con relieve suave (normales suavizadas)
    const rr = prng(3);
    const masas: THREE.BufferGeometry[] = [];
    for (const [cx, cy, cz, cr] of [
      [0, 0.1, 0, 1],
      [0.55, -0.15, 0.2, 0.72],
      [-0.45, -0.2, -0.3, 0.78],
      [0.05, 0.55, -0.1, 0.62],
    ]) {
      let gm: THREE.BufferGeometry = new THREE.IcosahedronGeometry(cr, 2);
      gm.deleteAttribute('normal');
      gm.deleteAttribute('uv');
      gm = mergeVertices(gm);
      const pp = gm.attributes.position as THREE.BufferAttribute;
      const fase = rr() * 10;
      for (let i = 0; i < pp.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(pp, i);
        const n = v.clone().normalize();
        const bulto = 1 + 0.12 * Math.sin(n.x * 5 + fase) * Math.sin(n.y * 4 + fase * 0.7) * Math.sin(n.z * 5 - fase);
        v.multiplyScalar(bulto).add(new THREE.Vector3(cx, cy, cz));
        pp.setXYZ(i, v.x, v.y, v.z);
      }
      masas.push(gm);
    }
    const copaGeo = mergeGeometries(masas);
    copaGeo.computeVertexNormals();
    const troncoGeo = new THREE.CylinderGeometry(0.22, 0.32, 1, 7);
    const nArb = 460;
    const copas = new THREE.InstancedMesh(copaGeo, new THREE.MeshStandardMaterial({ color: 0x8c9488, roughness: 1 }), nArb);
    const troncos = new THREE.InstancedMesh(troncoGeo, new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 }), nArb);
    copas.castShadow = true;
    copas.receiveShadow = true;
    troncos.castShadow = true;
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    let c = 0;
    const randA = prng(19);
    while (c < nArb) {
      const ang = randA() * Math.PI * 2;
      const r = 76 + Math.pow(randA(), 0.8) * 380;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      if (x < -125 && x > -205 && Math.abs(z) < 70) continue;
      if (villas.some((v) => Math.hypot(v.x - x, v.z - z) < 17)) continue;
      if (enCalle(x, z, 4)) continue;
      const s = 4 + randA() * 4.5;
      const h = 5 + randA() * 5;
      m.compose(new THREE.Vector3(x, h + s * 0.7, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, randA() * 6, 0)), new THREE.Vector3(s, s * 1.15, s));
      copas.setMatrixAt(c, m);
      // tilos, robles y hayas: verdes profundos con alguna copa mas clara o rojiza
      const tipo = randA();
      if (tipo < 0.04) col.setHSL(0.06 + randA() * 0.03, 0.5, 0.12 + randA() * 0.03);
      else if (tipo < 0.16) col.setHSL(0.16 + randA() * 0.04, 0.42, 0.13 + randA() * 0.04);
      else col.setHSL(0.24 + randA() * 0.06, 0.38 + randA() * 0.2, 0.075 + randA() * 0.06);
      copas.setColorAt(c, col);
      m.compose(new THREE.Vector3(x, (h + s * 0.3) / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h + s * 0.3, 1));
      troncos.setMatrixAt(c, m);
      c++;
    }
    g.add(copas, troncos);
  }

  // ---------------------------------------------------------------- gradas
  private gradas(): void {
    const M = 288;
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, ua: number, va: number, ub: number, vb: number) => {
      for (const [p, u, v] of [
        [a, ua, va],
        [b, ub, va],
        [c, ub, vb],
        [a, ua, va],
        [c, ub, vb],
        [d, ua, vb],
      ] as [THREE.Vector3, number, number][]) {
        pos.push(p.x, p.y, p.z);
        nor.push(n.x, n.y, n.z);
        uv.push(u, v);
      }
    };
    const P = (k: number, i: number, y: number) => {
      const phi = (i / M) * Math.PI * 2;
      const r = radioFila(k, phi);
      return new THREE.Vector3(r * Math.cos(phi), y, r * Math.sin(phi));
    };
    const up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < FILAS; k++) {
      for (let i = 0; i < M; i++) {
        const y = yFila(k);
        const a = P(k, i, y);
        const b = P(k, i + 1, y);
        const c = P(k + 1, i + 1, y);
        const d = P(k + 1, i, y);
        quad(d, c, b, a, up, i / 8, k, (i + 1) / 8, k + 1);
        // contrahuella de la fila siguiente
        const y2 = yFila(k + 1);
        const e = P(k + 1, i, y);
        const f = P(k + 1, i + 1, y);
        const gq = P(k + 1, i + 1, y2);
        const h = P(k + 1, i, y2);
        const nIn = new THREE.Vector3(-e.x, 0, -e.z).normalize();
        quad(e, f, gq, h, nIn, i / 8, k * 0.3, (i + 1) / 8, k * 0.3 + 0.3);
      }
    }
    // muro de la pista (frente de la primera fila)
    const muroPos: number[] = [];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const conc = texConcreto().clone();
    conc.needsUpdate = true;
    conc.repeat.set(1, 1);
    // doble cara: las contrahuellas miran a la pista y antes se descartaban (se veia el cesped de abajo)
    const grada = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: conc, roughness: 0.92, color: 0xb9b6b0, side: THREE.DoubleSide }));
    grada.receiveShadow = true;
    grada.castShadow = true;
    this.grupo.add(grada);

    const muroGeo = new THREE.BufferGeometry();
    const mn: number[] = [];
    for (let i = 0; i < M; i++) {
      const a = P(0, i, 0);
      const b = P(0, i + 1, 0);
      const c = P(0, i + 1, Y0_GRADA);
      const d = P(0, i, Y0_GRADA);
      for (const p of [a, b, c, a, c, d]) {
        muroPos.push(p.x, p.y, p.z);
        const n = new THREE.Vector3(-p.x, 0, -p.z).normalize();
        mn.push(n.x, n.y, n.z);
      }
    }
    muroGeo.setAttribute('position', new THREE.Float32BufferAttribute(muroPos, 3));
    muroGeo.setAttribute('normal', new THREE.Float32BufferAttribute(mn, 3));
    const muro = new THREE.Mesh(muroGeo, new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.6, side: THREE.DoubleSide }));
    muro.receiveShadow = true;
    this.grupo.add(muro);

    // asientos y publico
    const asiento = new THREE.BoxGeometry(0.46, 0.06, 0.42).translate(0, 0.42, 0.02);
    const respaldo = new THREE.BoxGeometry(0.46, 0.42, 0.05).translate(0, 0.66, 0.22);
    const geoAs = mergeSimple([asiento, respaldo]);
    const lugares: THREE.Matrix4[] = [];
    const colores: THREE.Color[] = [];
    const m = new THREE.Matrix4();
    const pasillo = (phi: number) => {
      for (let k = 0; k < N; k++) {
        let d = Math.abs(phi - (k * DT + DT / 2));
        d = Math.min(d, Math.PI * 2 - d);
        if (d < 0.018) return true;
      }
      return false;
    };
    for (let k = 0; k < FILAS; k++) {
      const rMed = (radioFila(k, 0) + radioFila(k, Math.PI / 2)) / 2;
      const nAs = Math.floor((2 * Math.PI * rMed) / 0.52);
      for (let i = 0; i < nAs; i++) {
        const phi = (i / nAs) * Math.PI * 2;
        if (pasillo(phi)) continue;
        const r0 = radioFila(k, phi);
        const r1 = radioFila(k + 1, phi);
        const r = r0 + (r1 - r0) * 0.55;
        const x = r * Math.cos(phi);
        const z = r * Math.sin(phi);
        // normal de la curva (mirando a la pista)
        const e = 0.002;
        const pa = new THREE.Vector3(radioFila(k, phi - e) * Math.cos(phi - e), 0, radioFila(k, phi - e) * Math.sin(phi - e));
        const pb = new THREE.Vector3(radioFila(k, phi + e) * Math.cos(phi + e), 0, radioFila(k, phi + e) * Math.sin(phi + e));
        const t = pb.sub(pa).normalize();
        const ang = Math.atan2(t.x, t.z);
        m.compose(new THREE.Vector3(x, yFila(k), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ang + Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1));
        lugares.push(m.clone());
        // como en las fotos: butacas antracita con bloques azules en la parte alta de algunos sectores
        const sector = Math.floor(phi / DT);
        const azul = k > 11 && (sector % 4 === 1 || sector % 4 === 2) && Math.abs(Math.sin(phi)) < 0.92;
        const vip = k < 5 && Math.abs(Math.sin(phi)) > 0.88;
        colores.push(new THREE.Color(vip ? 0x24364d : azul ? 0x2f72b5 : 0x3b4047));
      }
    }
    const asientos = new THREE.InstancedMesh(geoAs, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.05 }), lugares.length);
    lugares.forEach((mm, i) => {
      asientos.setMatrixAt(i, mm);
      asientos.setColorAt(i, colores[i]);
    });
    asientos.castShadow = true;
    asientos.receiveShadow = true;
    this.grupo.add(asientos);

    // publico (~40 %)
    const cuerpoGeo = new THREE.CapsuleGeometry(0.19, 0.42, 2, 7).translate(0, 0.86, 0.06);
    const cabezaGeo = new THREE.SphereGeometry(0.115, 8, 6).translate(0, 1.32, 0.04);
    const rand = prng(99);
    const elegidos = lugares.filter(() => rand() < 0.4);
    const cuerpos = new THREE.InstancedMesh(cuerpoGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), elegidos.length);
    const cabezas = new THREE.InstancedMesh(cabezaGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), elegidos.length);
    const camisas = [0xf2f2f2, 0x1f2a44, 0x9c2f2f, 0x2f6d9c, 0xd9b44a, 0x3a3a3a, 0x6b8f71, 0xe07b39, 0xffffff, 0x223322];
    const pieles = [0xe8c4a8, 0xc99a78, 0x8d5f43, 0xf0d2bb, 0x5c3b2a];
    elegidos.forEach((mm, i) => {
      cuerpos.setMatrixAt(i, mm);
      cabezas.setMatrixAt(i, mm);
      cuerpos.setColorAt(i, new THREE.Color(camisas[Math.floor(rand() * camisas.length)]));
      cabezas.setColorAt(i, new THREE.Color(pieles[Math.floor(rand() * pieles.length)]));
    });
    cuerpos.castShadow = true;
    this.grupo.add(cuerpos, cabezas);
  }

  // ---------------------------------------------------------------- pista
  private pista(): void {
    const g = this.grupo;
    const forma = new THREE.Shape();
    const M = 160;
    for (let i = 0; i <= M; i++) {
      const phi = (i / M) * Math.PI * 2;
      const r = radioSuperelipse(phi, SE.a, SE.b, SE.p);
      const x = r * Math.cos(phi);
      const z = r * Math.sin(phi);
      if (i === 0) forma.moveTo(x, z);
      else forma.lineTo(x, z);
    }
    const arc = texArcilla().clone();
    arc.needsUpdate = true;
    arc.repeat.set(4, 4);
    const geo = new THREE.ShapeGeometry(forma, 8).rotateX(Math.PI / 2);
    // las UV de ShapeGeometry son las coordenadas; escalar
    const uvs = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) / 10, uvs.getY(i) / 10);
    const suelo = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: arc, roughness: 0.96, side: THREE.DoubleSide }));
    suelo.receiveShadow = true;
    suelo.position.y = 0.01;
    g.add(suelo);

    const matLinea = new THREE.MeshStandardMaterial({ color: 0xfbfbf6, roughness: 0.55, emissive: 0x222222 });
    const linea = (w: number, d: number, x: number, z: number) => {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), matLinea);
      l.position.set(x, 0.025, z);
      l.receiveShadow = true;
      g.add(l);
    };
    const L = 23.77 / 2;
    const Wd = 10.97 / 2;
    const Ws = 8.23 / 2;
    linea(0.1, 2 * Wd, L, 0);
    linea(0.1, 2 * Wd, -L, 0);
    linea(2 * L, 0.05, 0, Wd);
    linea(2 * L, 0.05, 0, -Wd);
    linea(2 * L, 0.05, 0, Ws);
    linea(2 * L, 0.05, 0, -Ws);
    linea(0.05, 2 * Ws, 6.4, 0);
    linea(0.05, 2 * Ws, -6.4, 0);
    linea(12.8, 0.05, 0, 0);
    linea(0.3, 0.05, L - 0.15, 0);
    linea(0.3, 0.05, -L + 0.15, 0);

    // red
    const matPoste = new THREE.MeshStandardMaterial({ color: 0x1b3d2f, metalness: 0.4, roughness: 0.4 });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.07, 12), matPoste);
      p.position.set(0, 0.535, s * (Wd + 0.914));
      p.castShadow = true;
      g.add(p);
    }
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = 'rgba(20,20,20,0.9)';
    ctx.lineWidth = 3;
    for (let k = 0; k <= 64; k += 16) {
      ctx.beginPath();
      ctx.moveTo(k, 0);
      ctx.lineTo(k, 64);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, k);
      ctx.lineTo(64, k);
      ctx.stroke();
    }
    const tRed = new THREE.CanvasTexture(c);
    tRed.wrapS = tRed.wrapT = THREE.RepeatWrapping;
    tRed.repeat.set(320, 24);
    const ancho = 2 * (Wd + 0.914);
    const red = new THREE.Mesh(new THREE.PlaneGeometry(ancho, 1.0), new THREE.MeshStandardMaterial({ map: tRed, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
    red.rotation.y = Math.PI / 2;
    red.position.y = 0.5;
    red.castShadow = true;
    g.add(red);
    const cinta = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, ancho), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    cinta.position.y = 0.98;
    g.add(cinta);

    // silla del juez y jugadores
    const matSilla = new THREE.MeshStandardMaterial({ color: 0x1f3b2e, roughness: 0.6 });
    const silla = new THREE.Group();
    for (const [x, z] of [
      [-0.35, -0.35],
      [0.35, -0.35],
      [-0.35, 0.35],
      [0.35, 0.35],
    ]) {
      const pata = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2, 0.07), matSilla);
      pata.position.set(x, 1, z);
      silla.add(pata);
    }
    const asiento = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.9), matSilla);
    asiento.position.y = 2;
    silla.add(asiento);
    silla.add(persona(0xf3f3f3, 0x1d2a3a, true).translateY(2.05));
    silla.position.set(0, 0, -(Wd + 1.6));
    silla.traverse((o) => (o.castShadow = true));
    g.add(silla);
    const j1 = persona(0xffffff, 0xffffff, false);
    j1.position.set(L + 1.2, 0, 2.1);
    j1.rotation.y = -Math.PI / 2;
    const j2 = persona(0x1e3550, 0xffffff, false);
    j2.position.set(-L + 2.5, 0, -1.4);
    j2.rotation.y = Math.PI / 2;
    g.add(j1, j2);
  }

  // ---------------------------------------------------------------- fachada
  private fachada(): void {
    const g = this.grupo;
    const R = 47.5;
    const tex = texFachada();
    tex.repeat.set(72, 3);
    const muro = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, 13.2, 72, 1, true).translate(0, 6.6, 0),
      new THREE.MeshStandardMaterial({ map: tex, metalness: 0.4, roughness: 0.22, envMapIntensity: 1.2 }),
    );
    muro.castShadow = true;
    muro.receiveShadow = true;
    g.add(muro);
    const losa = new THREE.Mesh(
      new THREE.RingGeometry(R_TOP_GRADA, R + 0.3, 96).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xd2d0cb, roughness: 0.85, side: THREE.DoubleSide }),
    );
    losa.position.y = yFila(FILAS);
    losa.receiveShadow = true;
    losa.castShadow = true;
    g.add(losa);
    // banda de cercha ligera sobre la fachada
    const matCercha = new THREE.MeshStandardMaterial({ color: 0xe9ebee, metalness: 0.5, roughness: 0.35 });
    const cordon = new THREE.Mesh(new THREE.TorusGeometry(R, 0.18, 8, 120).rotateX(Math.PI / 2), matCercha);
    cordon.position.y = 16.5;
    const cordon2 = cordon.clone();
    cordon2.position.y = 13.4;
    g.add(cordon, cordon2);
    const diag = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), matCercha, 144);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 144; i++) {
      const a0 = (i / 144) * Math.PI * 2;
      const a1 = ((i + 1) / 144) * Math.PI * 2;
      const ya = i % 2 ? 13.4 : 16.5;
      const yb = i % 2 ? 16.5 : 13.4;
      matrizEntre(new THREE.Vector3(R * Math.cos(a0), ya, R * Math.sin(a0)), new THREE.Vector3(R * Math.cos(a1), yb, R * Math.sin(a1)), 0.07, m);
      diag.setMatrixAt(i, m);
    }
    diag.castShadow = true;
    g.add(diag);
    // vidrio de la banda
    const vidrio = new THREE.Mesh(
      new THREE.CylinderGeometry(R - 0.05, R - 0.05, 3.1, 96, 1, true).translate(0, 14.95, 0),
      new THREE.MeshPhysicalMaterial({ color: 0xa9c2d4, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
    );
    g.add(vidrio);
    // edificio de prensa
    const tex2 = texVilla(301).clone();
    tex2.needsUpdate = true;
    tex2.repeat.set(30 / 3.2, 12 / 3.4);
    const mFach = new THREE.MeshStandardMaterial({ map: tex2, roughness: 0.8 });
    const mCub = new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.85 });
    const prensa = new THREE.Mesh(new THREE.BoxGeometry(30, 12, 14), [mFach, mFach, mCub, mCub, mFach, mFach]);
    prensa.position.set(0, 6, 56);
    prensa.castShadow = true;
    prensa.receiveShadow = true;
    g.add(prensa);
  }

  // ---------------------------------------------------------------- estructura
  private estructura(): Cables {
    const g = this.grupo;
    const { modelo, idx } = this.me;
    const X = modelo.x;
    const P = (i: number) => new THREE.Vector3(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]);
    // anillo de compresion: un tubo por vano, con nudos fundidos
    idx.vigasAnillo.forEach((v, k) => {
      const e = modelo.vigas[v];
      const mat = this.matPintura.clone();
      const t = tuboEntre(P(e.i), P(e.j), E.tuboAnillo.D / 2, mat, 24);
      g.add(t);
      this.vigas.push({ mesh: t, idx: v, grupo: 'anillo', eje: k, mat });
    });
    const nudoGeo = new THREE.SphereGeometry(E.tuboAnillo.D * 0.72, 20, 14);
    idx.anillo.forEach((a) => {
      const s = new THREE.Mesh(nudoGeo, this.matPintura);
      s.position.copy(P(a));
      s.castShadow = true;
      g.add(s);
    });
    // canalon bajo el borde de la membrana
    // columnas en V
    idx.columnas.forEach((v) => {
      const e = modelo.vigas[v];
      const mat = this.matPintura.clone();
      const t = tuboEntre(P(e.i), P(e.j), E.tuboColumna.D / 2, mat, 14);
      g.add(t);
      this.vigas.push({ mesh: t, idx: v, grupo: 'columna', eje: e.eje, mat });
    });
    // mastiles con extremos conicos
    idx.mastiles.forEach((v, k) => {
      const e = modelo.vigas[v];
      const a = P(e.i);
      const b = P(e.j);
      const mat = this.matPintura.clone();
      const t = tuboEntre(a, b, E.tuboMastil.D / 2, mat, 16);
      g.add(t);
      this.vigas.push({ mesh: t, idx: v, grupo: 'mastil', eje: k, mat });
      for (const p of [a, b]) {
        const c = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), this.matPintura);
        c.position.copy(p);
        g.add(c);
      }
    });
    // nabe
    const nabe = new THREE.Group();
    const toro = new THREE.Mesh(new THREE.TorusGeometry(E.rNabe, 0.32, 14, 64).rotateX(Math.PI / 2), this.matPintura);
    toro.position.y = E.yNabe;
    const toro2 = new THREE.Mesh(new THREE.TorusGeometry(E.rNabe * 0.82, 0.18, 10, 48).rotateX(Math.PI / 2), this.matPintura);
    toro2.position.y = E.yNabe + 0.9;
    nabe.add(toro, toro2);
    for (let k = 0; k < N; k++) {
      const t = k * DT;
      const a = new THREE.Vector3(E.rNabe * Math.cos(t), E.yNabe, E.rNabe * Math.sin(t));
      const b = new THREE.Vector3(E.rNabe * 0.82 * Math.cos(t), E.yNabe + 0.9, E.rNabe * 0.82 * Math.sin(t));
      nabe.add(tuboEntre(a, b, 0.09, this.matPintura, 8));
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.45), new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.5, roughness: 0.4 }));
      motor.position.set(E.rNabe * 0.92 * Math.cos(t), E.yNabe + 0.45, E.rNabe * 0.92 * Math.sin(t));
      motor.rotation.y = -t;
      nabe.add(motor);
    }
    const tapa = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 0.8, 32), this.matPintura);
    tapa.position.y = E.yNabe + 0.6;
    nabe.add(tapa);
    nabe.traverse((o) => (o.castShadow = true));
    g.add(nabe);

    // cables
    const segs: SegmentoCable[] = [];
    const add = (c: number, radio: number, nombre: string) => {
      const cb = modelo.cables[c];
      segs.push({ a: P(cb.i), b: P(cb.j), radio, nombre, ref: c });
      this.segsInfo.push({ tipo: 'cable', idx: c, grupo: cb.grupo, eje: cb.eje });
    };
    idx.cablesSup.forEach((c, k) => add(c, E.cableSup.d / 2, `Cable radial superior, eje ${k + 1}`));
    idx.cablesInf.forEach((c, k) => add(c, E.cableInf.d / 2, `Cable radial inferior, eje ${k + 1}`));
    idx.radios.forEach((lista, k) => lista.forEach((c) => add(c, E.radio.d / 2, `Radio hacia la nabe, eje ${k + 1}`)));
    idx.anilloSup.forEach((c, k) => add(c, E.anilloTraccion.d / 2, `Anillo de tracción superior, tramo ${k + 1}`));
    idx.anilloInf.forEach((c, k) => add(c, E.anilloTraccion.d / 2, `Anillo de tracción inferior, tramo ${k + 1}`));
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.3 });
    const cables = new Cables(segs, mat, 6);
    cables.colorear(() => new THREE.Color(0x8f969e));
    return cables;
  }

  // ---------------------------------------------------------------- membranas
  private membranaExterior(): void {
    const { modelo, idx } = this.me;
    const X = modelo.x;
    const P = (i: number) => new THREE.Vector3(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]);
    const nu = 26;
    const nv = 18;
    const pos: number[] = [];
    const uv: number[] = [];
    const ind: number[] = [];
    const tapas: THREE.Vector3[] = [];
    for (let k = 0; k < N; k++) {
      const o0 = P(idx.anillo[k]).add(new THREE.Vector3(0, E.tuboAnillo.D / 2, 0));
      const o1 = P(idx.anillo[(k + 1) % N]).add(new THREE.Vector3(0, E.tuboAnillo.D / 2, 0));
      const i0 = P(idx.mastilTop[k]);
      const i1 = P(idx.mastilTop[(k + 1) % N]);
      // altura base (bilineal) y jorobas
      const Y = new Float32Array((nu + 1) * (nv + 1));
      const fijo = new Uint8Array((nu + 1) * (nv + 1));
      const plan = (u: number, v: number) => {
        const a = new THREE.Vector3().lerpVectors(i0, i1, v);
        const b = new THREE.Vector3().lerpVectors(o0, o1, v);
        return new THREE.Vector3().lerpVectors(a, b, u);
      };
      const jorobas = [
        { u: 0.6, v: 0.27 },
        { u: 0.6, v: 0.73 },
      ];
      for (let i = 0; i <= nu; i++) {
        for (let j = 0; j <= nv; j++) {
          const u = i / nu;
          const v = j / nv;
          const p = plan(u, v);
          const id = i * (nv + 1) + j;
          Y[id] = p.y;
          if (i === 0 || i === nu || j === 0 || j === nv) fijo[id] = 1;
          for (const h of jorobas) {
            const d = Math.hypot((u - h.u) * 1.0, (v - h.v) * 0.8);
            if (d < 0.045) {
              Y[id] = p.y + 4.2;
              fijo[id] = 1;
            }
          }
        }
      }
      for (const h of jorobas) {
        const p = plan(h.u, h.v);
        tapas.push(new THREE.Vector3(p.x, p.y + 4.2, p.z));
      }
      // Laplace (densidad de fuerzas uniforme): cada nudo libre en el promedio
      for (let it = 0; it < 500; it++) {
        for (let i = 1; i < nu; i++) {
          for (let j = 1; j < nv; j++) {
            const id = i * (nv + 1) + j;
            if (fijo[id]) continue;
            Y[id] = 0.25 * (Y[id - 1] + Y[id + 1] + Y[id - (nv + 1)] + Y[id + (nv + 1)]);
          }
        }
      }
      const base = pos.length / 3;
      for (let i = 0; i <= nu; i++) {
        for (let j = 0; j <= nv; j++) {
          const p = plan(i / nu, j / nv);
          pos.push(p.x, Y[i * (nv + 1) + j], p.z);
          uv.push(i / nu, (k + j / nv) / 2);
        }
      }
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) {
          const a = base + i * (nv + 1) + j;
          const b = a + 1;
          const c = a + nv + 1;
          const d = c + 1;
          ind.push(a, c, b, b, c, d);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(ind);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.matMembrana);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.grupo.add(mesh);
    // anillos de cumbrera de las jorobas
    const tapaGeo = new THREE.TorusGeometry(0.55, 0.08, 8, 20).rotateX(Math.PI / 2);
    for (const t of tapas) {
      const anillo = new THREE.Mesh(tapaGeo, this.matPintura);
      anillo.position.copy(t);
      this.grupo.add(anillo);
    }
  }

  private membranaInterior(): void {
    const nu = 28;
    const nv = 14;
    const pos = new Float32Array(N * (nu + 1) * (nv + 1) * 3);
    const uv: number[] = [];
    const ind: number[] = [];
    for (let k = 0; k < N; k++) {
      const base = k * (nu + 1) * (nv + 1);
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) uv.push(i / nu, (k + j / nv) / 3);
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) {
          const a = base + i * (nv + 1) + j;
          const b = a + 1;
          const c = a + nv + 1;
          const d = c + 1;
          ind.push(a, c, b, b, c, d);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(ind);
    const mesh = new THREE.Mesh(geo, this.matMembranaInt);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.grupo.add(mesh);
    this.memInt = { geo, nu, nv, mesh };
    this.dibujarMembranaInterior(0);
  }

  /** t = 0 cerrado, 1 abierto (recogido en la nabe). */
  private dibujarMembranaInterior(t: number): void {
    const { geo, nu, nv } = this.memInt;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const rh = E.rNabe + 0.25;
    const Ri = E.Ri;
    const sig = suavizar(t / 0.75);
    const del = suavizar((t - 0.5) / 0.5);
    const ycable = (r: number) => E.yNabe + ((E.yTop - E.yNabe) * (r - E.rNabe)) / (Ri - E.rNabe);
    const cerrado = (u: number, v: number, out: THREE.Vector3, th: number) => {
      const Rs = Ri - 0.6 - 2.4 * Math.sin(Math.PI * v);
      const r = rh + u * (Rs - rh);
      const sag = 1.25 * Math.sin(Math.PI * v) * (0.25 + 0.75 * u);
      out.set(r * Math.cos(th), ycable(r) - 0.4 - sag, r * Math.sin(th));
    };
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    let id = 0;
    for (let k = 0; k < N; k++) {
      for (let i = 0; i <= nu; i++) {
        for (let j = 0; j <= nv; j++) {
          const u = i / nu;
          const v = j / nv;
          const th = k * DT + v * DT;
          // fase 1: se desliza hacia la nabe formando pliegues
          const uc = u * (1 - 0.94 * sig);
          cerrado(uc, v, pA, th);
          pA.y -= 0.9 * sig * (1 - del) * Math.abs(Math.sin(Math.PI * u * 9));
          // fase 2: cuelga como farol plegado bajo la nabe
          const pl = Math.abs(Math.sin(Math.PI * v * 2));
          const rr = E.rNabe - 0.1 + 0.55 * pl * (0.35 + 0.65 * u);
          pB.set(rr * Math.cos(th), E.yNabe - 0.5 - u * 5.6 - 0.25 * pl, rr * Math.sin(th));
          pA.lerp(pB, del);
          pos.setXYZ(id++, pA.x, pA.y, pA.z);
        }
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }

  // ---------------------------------------------------------------- particulas de flujo de fuerzas
  private crearParticulas(): void {
    const { modelo, idx } = this.me;
    const X = modelo.x;
    const P = (i: number) => new THREE.Vector3(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]);
    const caminos: { pts: THREE.Vector3[]; vel: number; fase: number }[] = [];
    for (let k = 0; k < N; k++) {
      const nabe = P(idx.nabeBorde[k]);
      const top = P(idx.mastilTop[k]);
      const bot = P(idx.mastilBot[k]);
      const ring = P(idx.anillo[k]);
      const suelo = new THREE.Vector3(ring.x * 1.06, 0, ring.z * 1.06);
      for (let f = 0; f < 3; f++) {
        caminos.push({ pts: [nabe, top, ring, suelo], vel: 0.09, fase: f / 3 + k * 0.137 });
        caminos.push({ pts: [bot, ring, suelo], vel: 0.12, fase: f / 3 + k * 0.071 });
      }
    }
    const mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.32, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      caminos.length,
    );
    mesh.frustumCulled = false;
    caminos.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(i % 2 ? '#ffb070' : '#8fd0ff')));
    this.grupo.add(mesh);
    this.particulas = { mesh, caminos };
  }

  // ---------------------------------------------------------------- estado
  setResultados(cerrado: Resultado, abierto: Resultado): void {
    this.resCerrado = cerrado;
    this.resAbierto = abierto;
    this.colorearFuerzas();
  }

  private fuerzas(): { T: Float64Array; N: Float64Array } | null {
    if (!this.resCerrado || !this.resAbierto) return null;
    const a = this.abierto;
    const T = this.resCerrado.T.map((v, i) => v * (1 - a) + this.resAbierto!.T[i] * a);
    const Nn = this.resCerrado.N.map((v, i) => v * (1 - a) + this.resAbierto!.N[i] * a);
    return { T, N: Nn };
  }

  private colorearFuerzas(): void {
    const f = this.fuerzas();
    if (!f) return;
    const x = this.rayosX;
    const Tmax = Math.max(...f.T);
    const gris = new THREE.Color(0x8f969e);
    const c = new THREE.Color();
    this.cables.colorear((i) => {
      const ref = this.segsInfo[i].idx;
      colorFuerza(f.T[ref], Tmax, c);
      return gris.clone().lerp(c, x);
    });
    const Nmax = Math.max(...this.vigas.map((v) => Math.abs(f.N[v.idx])));
    const blanco = new THREE.Color(0xeef0f2);
    for (const v of this.vigas) {
      colorFuerza(f.N[v.idx], Nmax, c);
      v.mat.color.copy(blanco).lerp(c, x);
      v.mat.emissive.copy(c).multiplyScalar(0.35 * x);
    }
  }

  update(dt: number, camara: THREE.PerspectiveCamera, altoPx: number): void {
    this.tiempo += dt;
    // techo retractil: ~4,5 min reales, aqui 6 s
    const vel = dt / 6;
    if (Math.abs(this.abierto - this.objetivoAbierto) > 1e-4) {
      this.abierto += Math.sign(this.objetivoAbierto - this.abierto) * Math.min(vel, Math.abs(this.objetivoAbierto - this.abierto));
    }
    if (Math.abs(this.abierto - this.ultimoAbiertoDibujado) > 1e-4) {
      this.dibujarMembranaInterior(suavizar(this.abierto));
      this.ultimoAbiertoDibujado = this.abierto;
      this.sombraSucia = true;
      this.colorearFuerzas();
    }
    const prevX = this.rayosX;
    this.rayosX += (this.objetivoRayosX - this.rayosX) * Math.min(1, dt * 3);
    if (Math.abs(prevX - this.rayosX) > 1e-4) {
      const op = 1 - 0.9 * this.rayosX;
      for (const m of [this.matMembrana, this.matMembranaInt]) {
        m.transparent = op < 0.999;
        m.opacity = op;
        m.depthWrite = op > 0.6;
      }
      this.cables.brillo.value = 0.9 * this.rayosX;
      this.colorearFuerzas();
    }
    this.cables.actualizar(camara, altoPx);
    // particulas
    const pm = this.particulas.mesh;
    (pm.material as THREE.MeshBasicMaterial).opacity = this.rayosX;
    pm.visible = this.rayosX > 0.02;
    if (pm.visible) {
      const m = new THREE.Matrix4();
      const p = new THREE.Vector3();
      this.particulas.caminos.forEach((c, i) => {
        const s = (this.tiempo * c.vel + c.fase) % 1;
        const nseg = c.pts.length - 1;
        const f = s * nseg;
        const k = Math.min(nseg - 1, Math.floor(f));
        p.lerpVectors(c.pts[k], c.pts[k + 1], f - k);
        const esc = 0.6 + 0.4 * Math.sin(s * Math.PI);
        m.compose(p, new THREE.Quaternion(), new THREE.Vector3(esc, esc, esc));
        pm.setMatrixAt(i, m);
      });
      pm.instanceMatrix.needsUpdate = true;
    }
  }

  /** Informacion del elemento bajo el cursor (solo con rayos X). */
  elegir(camara: THREE.PerspectiveCamera, x: number, y: number, w: number, h: number, ray: THREE.Raycaster): InfoElemento | null {
    const f = this.fuerzas();
    if (!f || this.rayosX < 0.5) return null;
    const i = this.cables.elegir(camara, x, y, w, h);
    if (i >= 0) {
      const s = this.cables.segs[i];
      const T = f.T[s.ref];
      const info = this.segsInfo[i];
      const formula =
        info.grupo === 'radio'
          ? 'n T sen(b) = peso de la nabe + membrana recogida'
          : info.grupo.startsWith('anillo')
            ? 'N = H / (2 sen(pi/n))'
            : 'H = T cos(b): empuja el anillo de compresión hacia adentro';
      return { nombre: s.nombre, valor: `T = ${fmt(T / 1000)} kN (tracción)`, formula };
    }
    const hits = ray.intersectObjects(
      this.vigas.map((v) => v.mesh),
      false,
    );
    if (hits.length) {
      const v = this.vigas.find((q) => q.mesh === hits[0].object)!;
      const Nn = f.N[v.idx];
      const nombres: Record<string, string> = {
        anillo: `Anillo de compresión, vano ${v.eje + 1}`,
        columna: `Columna en V, eje ${v.eje + 1}`,
        mastil: `Mástil, eje ${v.eje + 1}`,
      };
      const formulas: Record<string, string> = {
        anillo: 'N = H / (2 sen(pi/n)),  n = 18',
        columna: 'lleva al suelo el peso del techo',
        mastil: 'C = Tsup sen(bsup) + Tradio sen(bradio)',
      };
      return { nombre: nombres[v.grupo], valor: `N = ${fmt(Math.abs(Nn) / 1000)} kN (${Nn < 0 ? 'compresión' : 'tracción'})`, formula: formulas[v.grupo] };
    }
    return null;
  }

  /** Fuerza maxima actual (para la leyenda). */
  maximos(): { T: number; N: number } {
    const f = this.fuerzas();
    if (!f) return { T: 0, N: 0 };
    return { T: Math.max(...f.T), N: Math.max(...this.vigas.map((v) => Math.abs(f.N[v.idx]))) };
  }
}

export function fmt(v: number, dec?: number): string {
  const d = dec ?? (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);
  if (Math.abs(v) < 0.5 * Math.pow(10, -d)) v = 0; // sin "-0,00"
  return v.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
}

function persona(camisa: number, pantalon: number, sentado: boolean): THREE.Group {
  const g = new THREE.Group();
  const piel = new THREE.MeshStandardMaterial({ color: 0xd8b294, roughness: 0.7 });
  const mc = new THREE.MeshStandardMaterial({ color: camisa, roughness: 0.8 });
  const mp = new THREE.MeshStandardMaterial({ color: pantalon, roughness: 0.8 });
  const tronco = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.45, 3, 10), mc);
  tronco.position.y = sentado ? 0.5 : 1.25;
  const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), piel);
  cabeza.position.y = sentado ? 0.95 : 1.7;
  g.add(tronco, cabeza);
  if (!sentado) {
    for (const s of [-0.1, 0.1]) {
      const pierna = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.7, 3, 8), mp);
      pierna.position.set(0, 0.45, s);
      g.add(pierna);
    }
  }
  g.traverse((o) => (o.castShadow = true));
  return g;
}

function mergeSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...(g.attributes.position.array as Float32Array));
    nor.push(...(g.attributes.normal.array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
