/**
 * La maqueta sobre una mesa de estudio: MDF, listones de pino, nailon, tornillos,
 * libros, pesas ranuradas y un reloj comparador. Se deforma con los resultados del
 * solver (deformacion amplificada) y tiene cotas editables.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ParamsMaqueta } from '../config/maqueta';
import { construirModeloMaqueta, normalizarAngulo, type Cargas, type ModeloMaqueta } from '../structure/modeloMaqueta';
import { muNailon } from '../structure/geometria';
import { frecuenciaPorTension } from '../theory/teoria';
import { Cables, colorFuerza, type SegmentoCable } from './cables';
import { fmt } from './estadio';
import { normalTrenzado, texCantoMDF, texHojas, texLibro, texMDF, texMadera, texPino, texTapete } from './texturas';
import { eliminar } from './util';

interface Peso {
  a: number;
  b: number;
  f: number;
}

interface Deformable {
  geo: THREE.BufferGeometry;
  base: Float32Array;
  pesos: Peso[];
}

interface Ancla {
  base: THREE.Vector3;
  nodo: number;
}

export interface Libro {
  grupo: THREE.Group;
  w: number;
  d: number;
  h: number;
  masa: number;
  id: string;
  enAro: boolean;
  angulo: number;
  mesa: THREE.Vector3;
}

export interface Disco {
  mesh: THREE.Mesh;
  masa: number;
  enGancho: boolean;
  mesa: THREE.Vector3;
}

export interface InfoMaqueta {
  nombre: string;
  valor: string;
  formula: string;
}

/** Fondo de la mesa (m); el ancho es 1,6 m. */
export const MESA_FONDO = 1.3;

const LIBROS = [
  { t: 'Estática', c: '#7a2e2a', w: 0.235, d: 0.165, h: 0.034, m: 1.05 },
  { t: 'Resistencia de materiales', c: '#20364f', w: 0.245, d: 0.172, h: 0.042, m: 1.38 },
  { t: 'Análisis estructural', c: '#2f4b3a', w: 0.228, d: 0.158, h: 0.03, m: 0.92 },
  { t: 'Mecánica vectorial', c: '#5b4a2e', w: 0.24, d: 0.17, h: 0.038, m: 1.21 },
  { t: 'Cálculo diferencial', c: '#3d2f4f', w: 0.215, d: 0.15, h: 0.026, m: 0.74 },
  { t: 'Física I', c: '#8a5a1c', w: 0.22, d: 0.155, h: 0.028, m: 0.81 },
];

export class EscenaMaqueta {
  readonly escena = new THREE.Scene();
  readonly modelo = new THREE.Group();
  readonly etiquetas = new THREE.Group();
  p!: ParamsMaqueta;
  mm!: ModeloMaqueta;
  cables!: Cables;
  libros: Libro[] = [];
  discos: Disco[] = [];
  factor = 1;
  /** 0: colores naturales, 1: colores por esfuerzo. */
  modoFuerzas = 0;
  objetivoModoFuerzas = 0;
  alEditar: (clave: string, valor: number | string) => void = () => {};
  /** Giro de los libros que estan en la mesa (el lomo mira a la camara). */
  private giroMesa = Math.PI;

  private deformables: Deformable[] = [];
  private anclasCables: { a: Ancla; b: Ancla }[] = [];
  private rigidos: { obj: THREE.Object3D; base: THREE.Vector3; nodo: number }[] = [];
  private duObj: Float64Array<ArrayBufferLike> = new Float64Array(0);
  private duVis = new Float64Array(0);
  private T: Float64Array<ArrayBufferLike> = new Float64Array(0);
  private Nv: Float64Array<ArrayBufferLike> = new Float64Array(0);
  private matNailon!: THREE.MeshStandardMaterial;
  private aroExtMats: THREE.MeshStandardMaterial[] = [];
  private aroIntMats: THREE.MeshStandardMaterial[] = [];
  private gancho = new THREE.Group();
  private reloj!: { aguja: THREE.Mesh; agujaChica: THREE.Mesh; vastago: THREE.Object3D; grupo: THREE.Group; lectura: HTMLDivElement };
  private deltaReal = 0;
  private deltaMostrado = 0;

  constructor(renderer: THREE.WebGLRenderer, sombra = 2048) {
    const e = this.escena;
    e.background = fondoEstudio();
    const pm = new THREE.PMREMGenerator(renderer);
    e.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    e.environmentIntensity = 0.42;
    pm.dispose();

    const key = new THREE.DirectionalLight(0xfff0dc, 2.7);
    key.position.set(-0.9, 1.6, 1.1);
    key.castShadow = true;
    key.shadow.mapSize.set(sombra, sombra);
    const sc = key.shadow.camera;
    sc.left = -0.75;
    sc.right = 0.75;
    sc.top = 0.75;
    sc.bottom = -0.75;
    sc.near = 0.5;
    sc.far = 4;
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.002;
    key.shadow.radius = 5;
    const rim = new THREE.DirectionalLight(0xbfd4ff, 1.1);
    rim.position.set(0.8, 0.7, -1.2);
    const fill = new THREE.HemisphereLight(0xfff6ea, 0x3a2f26, 0.35);
    e.add(key, rim, fill);

    // mesa
    const madera = texMadera();
    const mesa = new THREE.Mesh(
      new RoundedBoxGeometry(1.6, 0.045, MESA_FONDO, 4, 0.008),
      new THREE.MeshPhysicalMaterial({ map: madera, roughness: 0.5, clearcoat: 0.22, clearcoatRoughness: 0.45 }),
    );
    mesa.position.y = -0.0225;
    mesa.receiveShadow = true;
    e.add(mesa);
    // tapete de corte A1 bajo la maqueta (cuadricula de 1 cm: sirve de escala en las fotos)
    const tapete = new THREE.Mesh(
      new RoundedBoxGeometry(0.9, 0.0012, 0.6, 1, 0.0005),
      new THREE.MeshStandardMaterial({ map: texTapete(), roughness: 0.88 }),
    );
    // la textura va en la cara superior: UV de 0 a 1 en x y z
    tapete.position.set(0.02, -0.0002, -0.02);
    tapete.receiveShadow = true;
    e.add(tapete);
    const matPata = new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.6 });
    for (const [x, z] of [
      [-0.72, -MESA_FONDO / 2 + 0.08],
      [0.72, -MESA_FONDO / 2 + 0.08],
      [-0.72, MESA_FONDO / 2 - 0.08],
      [0.72, MESA_FONDO / 2 - 0.08],
    ]) {
      const pata = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), matPata);
      pata.position.set(x, -0.405, z);
      e.add(pata);
    }
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.9 }));
    piso.position.y = -0.77;
    piso.receiveShadow = true;
    e.add(piso);

    e.add(this.modelo, this.etiquetas);
    this.crearLibros();
    this.crearDiscos();
    this.crearReloj();
  }

  // ------------------------------------------------------------------ construccion
  construir(p: ParamsMaqueta): void {
    this.p = p;
    this.mm = construirModeloMaqueta(p);
    for (const c of [...this.modelo.children]) eliminar(c);
    for (const c of [...this.etiquetas.children]) c.removeFromParent();
    this.deformables = [];
    this.anclasCables = [];
    this.rigidos = [];
    this.aroExtMats = [];
    this.aroIntMats = [];
    const nn = this.mm.modelo.x.length / 3;
    this.duObj = new Float64Array(nn * 6);
    this.duVis = new Float64Array(nn * 6);

    const { geom, idx } = this.mm;
    const { n } = geom;
    const mdf = texMDF();
    mdf.repeat.set(4, 4);
    const canto = texCantoMDF();
    canto.repeat.set(60, 60); // UV en metros (ExtrudeGeometry): repeticion igual en ambos sentidos
    const matCara = new THREE.MeshStandardMaterial({ map: mdf, roughness: 0.82 });
    const matCanto = new THREE.MeshStandardMaterial({ map: canto, roughness: 0.95, color: 0xe6d6c4 });

    // aros
    const aro = (R: number, ancho: number, t: number, y: number, nodos: number[], mats: THREE.MeshStandardMaterial[]) => {
      const cara = matCara.clone();
      const cto = matCanto.clone();
      mats.push(cara, cto);
      const geo = geometriaAro(R, ancho, t, p.forma, n);
      geo.translate(0, y + t / 2, 0);
      const mesh = new THREE.Mesh(geo, [cara, cto]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.tipo = nodos === idx.aroExt ? 'aroExt' : 'aroInt';
      this.modelo.add(mesh);
      const t0 = idx.angAroExt[0];
      const paso = (2 * Math.PI) / nodos.length;
      this.registrarDeformable(geo, (v) => {
        const phi = normalizarAngulo(Math.atan2(v.z, v.x), t0);
        const s = (phi - t0) / paso;
        const k = Math.floor(s) % nodos.length;
        return { a: nodos[k], b: nodos[(k + 1) % nodos.length], f: s - Math.floor(s) };
      });
    };
    aro(geom.Ro, p.aroExt.ancho, p.aroExt.espesor, geom.yo, idx.aroExt, this.aroExtMats);
    aro(geom.Ri, p.aroInt.ancho, p.aroInt.espesor, geom.yi, idx.aroInt, this.aroIntMats);

    // disco con ranuras
    const discoGeo = geometriaDisco(p.disco.D / 2, p.disco.espesor, geom.ejes);
    discoGeo.translate(0, geom.yh + p.disco.espesor / 2, 0);
    const disco = new THREE.Mesh(discoGeo, [matCara, matCanto]);
    disco.castShadow = true;
    disco.receiveShadow = true;
    disco.userData.tipo = 'disco';
    this.modelo.add(disco);
    this.registrarDeformable(discoGeo, () => ({ a: idx.discoCentro, b: idx.discoCentro, f: 0 }));

    // listones
    const matPino = [31, 32, 33].map((s) => new THREE.MeshStandardMaterial({ map: texPino(s), roughness: 0.68 }));
    geom.ejes.forEach((t, k) => {
      const c = Math.cos(t);
      const s = Math.sin(t);
      // pata
      const g1 = new RoundedBoxGeometry(p.patas.lado, p.patas.L, p.patas.lado, 2, 0.0015);
      g1.rotateY(-t).translate(geom.Ro * c, p.patas.L / 2, geom.Ro * s);
      const pata = new THREE.Mesh(g1, matPino[k % 3]);
      pata.castShadow = true;
      pata.receiveShadow = true;
      this.modelo.add(pata);
      this.registrarDeformable(g1, (v) => ({ a: idx.pataBase[k], b: idx.aroExt[k * idx.m], f: Math.max(0, Math.min(1, v.y / p.patas.L)) }));
      // mastil
      const g2 = new RoundedBoxGeometry(p.mastiles.lado, p.mastiles.L, p.mastiles.lado, 2, 0.0015);
      g2.rotateY(-t).translate(geom.Rm * c, geom.yi, geom.Rm * s);
      const mastil = new THREE.Mesh(g2, matPino[(k + 1) % 3]);
      mastil.castShadow = true;
      mastil.receiveShadow = true;
      mastil.userData = { tipo: 'mastil', eje: k };
      this.modelo.add(mastil);
      this.registrarDeformable(g2, (v) => ({ a: idx.mastilBot[k], b: idx.mastilTop[k], f: (v.y - geom.yBot) / (geom.yTop - geom.yBot) }));
    });

    // tornillos y nudos
    const matTornillo = new THREE.MeshStandardMaterial({ color: 0xc9c4b8, metalness: 1, roughness: 0.32 });
    const cabeza = new THREE.CylinderGeometry(0.0034, 0.0034, 0.0012, 18);
    const ranura = new THREE.BoxGeometry(0.0058, 0.0005, 0.0007);
    const matRanura = new THREE.MeshStandardMaterial({ color: 0x3a3833, metalness: 0.8, roughness: 0.5 });
    const tornillo = (pos: THREE.Vector3, eje: THREE.Vector3, nodo: number) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(cabeza, matTornillo));
      const r = new THREE.Mesh(ranura, matRanura);
      r.position.y = 0.00062;
      g.add(r);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), eje);
      g.position.copy(pos);
      this.modelo.add(g);
      this.rigidos.push({ obj: g, base: pos.clone(), nodo });
    };
    const matNudo = new THREE.MeshStandardMaterial({ color: p.nailon.tipo === 'trenzado' ? 0x161616 : 0xdfe6ea, roughness: 0.5 });
    const nudoGeo = new THREE.SphereGeometry(0.0016, 8, 6);
    const agujero = new THREE.Mesh(new THREE.CircleGeometry(0.0013, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a120c }));
    const segs: SegmentoCable[] = [];
    const nombres: string[] = [];
    const cable = (a: Ancla, b: Ancla, nombre: string, ref: number) => {
      segs.push({ a: a.base.clone(), b: b.base.clone(), radio: p.nailon.d / 2, nombre, ref });
      this.anclasCables.push({ a, b });
      nombres.push(nombre);
      for (const an of [a, b]) {
        const nudo = new THREE.Mesh(nudoGeo, matNudo);
        nudo.position.copy(an.base);
        this.modelo.add(nudo);
        this.rigidos.push({ obj: nudo, base: an.base.clone(), nodo: an.nodo });
      }
    };
    const tE = p.aroExt.espesor;
    geom.ejes.forEach((t, k) => {
      const c = Math.cos(t);
      const s = Math.sin(t);
      const rad = new THREE.Vector3(c, 0, s);
      const nAro = idx.aroExt[k * idx.m];
      tornillo(new THREE.Vector3((geom.Ro + 0.005) * c, geom.yo + tE / 2 + 0.0006, (geom.Ro + 0.005) * s), new THREE.Vector3(0, 1, 0), nAro);
      tornillo(
        new THREE.Vector3((geom.Rm + p.mastiles.lado / 2 + 0.0006) * c, geom.yi, (geom.Rm + p.mastiles.lado / 2 + 0.0006) * s),
        rad,
        idx.mastilMid[k],
      );
      const hueco = agujero.clone();
      hueco.position.set((geom.Ro - 0.006) * c, geom.yo + tE / 2 + 0.0004, (geom.Ro - 0.006) * s);
      this.modelo.add(hueco);
      this.rigidos.push({ obj: hueco, base: hueco.position.clone(), nodo: nAro });
      const anclaSup: Ancla = { base: new THREE.Vector3((geom.Ro - 0.006) * c, geom.yo + tE / 2 + 0.0015, (geom.Ro - 0.006) * s), nodo: nAro };
      const anclaInf: Ancla = { base: new THREE.Vector3((geom.Ro - 0.006) * c, geom.yo - tE / 2 - 0.0015, (geom.Ro - 0.006) * s), nodo: nAro };
      const rExt = geom.Rm + p.mastiles.lado / 2 + 0.001;
      const rIntM = geom.Rm - p.mastiles.lado / 2 - 0.001;
      const topExt: Ancla = { base: new THREE.Vector3(rExt * c, geom.yTop - 0.005, rExt * s), nodo: idx.mastilTop[k] };
      const botExt: Ancla = { base: new THREE.Vector3(rExt * c, geom.yBot + 0.005, rExt * s), nodo: idx.mastilBot[k] };
      const topInt: Ancla = { base: new THREE.Vector3(rIntM * c, geom.yTop - 0.005, rIntM * s), nodo: idx.mastilTop[k] };
      const discoA: Ancla = { base: new THREE.Vector3(geom.rh * c, geom.yh + p.disco.espesor / 2, geom.rh * s), nodo: idx.discoBorde[k] };
      cable(anclaSup, topExt, `Cable superior, eje ${k + 1}`, idx.cablesSup[k]);
      cable(anclaInf, botExt, `Cable inferior, eje ${k + 1}`, idx.cablesInf[k]);
      cable(topInt, discoA, `Radio del disco, eje ${k + 1}`, idx.radios[k]);
    });
    const trenzado = p.nailon.tipo === 'trenzado';
    this.matNailon = new THREE.MeshStandardMaterial({
      color: trenzado ? 0x1c1c1c : 0xe9eef1,
      roughness: trenzado ? 0.75 : 0.18,
      metalness: 0,
      normalMap: trenzado ? normalTrenzado() : null,
    });
    this.cables = new Cables(segs, this.matNailon, 6);
    this.cables.minPx = 1.25;
    this.modelo.add(this.cables.mesh);
    this.colorearNatural();

    // gancho de pesas bajo el disco
    this.gancho.removeFromParent();
    this.gancho = new THREE.Group();
    const acero = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 1, roughness: 0.3 });
    const yb = geom.yh - 0.002;
    const largo = Math.max(0.03, yb - 0.012);
    const varilla = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, largo, 8), acero);
    varilla.position.y = yb - largo / 2;
    const plato = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.003, 28), acero);
    plato.position.y = yb - largo + 0.0015;
    this.gancho.add(varilla, plato);
    this.gancho.userData.yPlato = yb - largo + 0.003;
    this.gancho.visible = false;
    this.modelo.add(this.gancho);
    this.rigidos.push({ obj: this.gancho, base: new THREE.Vector3(), nodo: idx.discoCentro });

    this.colocarReloj();
    this.crearCotas();
    this.reubicarCargas();
  }

  private registrarDeformable(geo: THREE.BufferGeometry, f: (v: THREE.Vector3) => Peso): void {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const base = new Float32Array(pos.array as Float32Array);
    const v = new THREE.Vector3();
    const pesos: Peso[] = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      pesos.push(f(v));
    }
    this.deformables.push({ geo, base, pesos });
  }

  // ------------------------------------------------------------------ cargas
  private crearLibros(): void {
    const hojas = texHojas();
    LIBROS.forEach((L, i) => {
      const g = new THREE.Group();
      const tapa = new THREE.MeshStandardMaterial({ color: L.c, roughness: 0.75 });
      const lomo = new THREE.MeshStandardMaterial({ map: texLibro(L.t, L.c, i + 5), roughness: 0.7 });
      const paginas = new THREE.MeshStandardMaterial({ map: hojas, roughness: 0.9 });
      const t = 0.0028;
      const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(L.w - 0.006, L.h - 2 * t, L.d - 0.006), paginas);
      cuerpo.position.z = 0.003;
      const sup = new THREE.Mesh(new RoundedBoxGeometry(L.w, t, L.d, 2, 0.0012), tapa);
      sup.position.y = L.h / 2 - t / 2;
      const inf = sup.clone();
      inf.position.y = -L.h / 2 + t / 2;
      const esp = new THREE.Mesh(new RoundedBoxGeometry(L.w, L.h, t * 1.6, 2, 0.0012), [tapa, tapa, tapa, tapa, lomo, tapa]);
      esp.position.z = -L.d / 2 + t * 0.8;
      // el lomo mira hacia -z; la textura va en la cara +z del box del lomo: girar
      esp.rotation.y = Math.PI;
      g.add(cuerpo, sup, inf, esp);
      g.traverse((o) => {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.libro = i;
      });
      const mesa = new THREE.Vector3(i < 3 ? 0.52 : 0.44, 0, i < 3 ? 0.1 : 0.37);
      this.libros.push({ grupo: g, w: L.w, d: L.d, h: L.h, masa: L.m, id: `libro${i}`, enAro: false, angulo: 0, mesa });
      this.escena.add(g);
    });
  }

  private crearDiscos(): void {
    const acero = new THREE.MeshStandardMaterial({ color: 0x8e949a, metalness: 1, roughness: 0.28 });
    const forma = new THREE.Shape();
    forma.absarc(0, 0, 0.0175, 0.12, Math.PI * 2 - 0.12, false);
    forma.lineTo(0.004, -0.0021);
    forma.lineTo(0.004, 0.0021);
    const geo = new THREE.ExtrudeGeometry(forma, { depth: 0.0128, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 32 });
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(geo, acero);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.disco = i;
      const mesa = new THREE.Vector3(0.2, 0, 0.4);
      this.discos.push({ mesh: m, masa: 0.1, enGancho: false, mesa });
      this.escena.add(m);
    }
  }

  private crearReloj(): void {
    const g = new THREE.Group();
    const negro = new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.6, roughness: 0.35 });
    const cromo = new THREE.MeshStandardMaterial({ color: 0xd6d9dc, metalness: 1, roughness: 0.18 });
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.05, 0.05, 3, 0.004), negro);
    base.position.y = 0.025;
    const palanca = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.02, 10), new THREE.MeshStandardMaterial({ color: 0xc23b22, roughness: 0.4 }));
    palanca.position.set(0.035, 0.03, 0);
    palanca.rotation.z = Math.PI / 2;
    const columna = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.32, 16), cromo);
    columna.position.y = 0.05 + 0.16;
    g.add(base, palanca, columna);
    const brazo = new THREE.Group();
    g.add(brazo);
    const caja = new THREE.Group();
    const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.016, 40).rotateX(Math.PI / 2), cromo);
    const cara = new THREE.Mesh(new THREE.CircleGeometry(0.027, 48), new THREE.MeshStandardMaterial({ map: caraReloj(), roughness: 0.4 }));
    cara.position.z = 0.0081;
    const vidrio = new THREE.Mesh(new THREE.CircleGeometry(0.028, 48), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transmission: 0, transparent: true, opacity: 0.12, clearcoat: 1 }));
    vidrio.position.z = 0.0095;
    const aguja = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.024, 0.0006).translate(0, 0.009, 0), new THREE.MeshStandardMaterial({ color: 0xc8231b }));
    aguja.position.z = 0.0088;
    const agujaChica = new THREE.Mesh(new THREE.BoxGeometry(0.0008, 0.006, 0.0005).translate(0, 0.0025, 0), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    agujaChica.position.set(0, 0.0105, 0.0087);
    const vastago = new THREE.Group();
    const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 12), cromo);
    tubo.position.y = -0.03 - 0.015;
    const punta = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.03, 10), cromo);
    punta.position.y = -0.045 - 0.015;
    const bola = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 12, 8), cromo);
    bola.position.y = -0.075;
    vastago.add(punta, bola);
    caja.add(cuerpo, cara, vidrio, aguja, agujaChica, tubo, vastago);
    g.add(caja);
    g.traverse((o) => (o.castShadow = true));
    const lectura = document.createElement('div');
    lectura.className = 'lectura-reloj';
    const obj = new CSS2DObject(lectura);
    obj.position.set(0.045, 0, 0);
    caja.add(obj);
    g.userData = { brazo, caja };
    this.escena.add(g);
    this.reloj = { aguja, agujaChica, vastago, grupo: g, lectura };
  }

  /** Coloca el reloj comparador con la punta sobre el centro del disco. */
  private colocarReloj(): void {
    const { geom } = this.mm;
    const g = this.reloj.grupo;
    const { brazo, caja } = g.userData as { brazo: THREE.Group; caja: THREE.Group };
    const yTope = geom.yh + this.p.disco.espesor;
    const x0 = -0.05;
    const z0 = -(geom.Ro + 0.13);
    g.position.set(x0, 0, z0);
    // brazo horizontal desde la columna hasta encima del disco
    for (const c of [...brazo.children]) c.removeFromParent();
    const cromo = new THREE.MeshStandardMaterial({ color: 0xd6d9dc, metalness: 1, roughness: 0.18 });
    const yBrazo = yTope + 0.075 + 0.045;
    const largo = Math.hypot(x0, z0);
    const varilla = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, largo, 12), cromo);
    varilla.rotation.x = Math.PI / 2;
    varilla.position.set(0, yBrazo, largo / 2);
    varilla.castShadow = true;
    const nuez = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.014), new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.6, roughness: 0.35 }));
    nuez.position.set(0, yBrazo, 0);
    brazo.add(varilla, nuez);
    brazo.rotation.y = Math.atan2(-x0, -z0);
    caja.position.set(-x0, yTope + 0.075, -z0);
    caja.rotation.y = 0; // la cara mira hacia +z (hacia la camara)
  }

  /**
   * Ordena libros y pesas sobre la mesa. En pantalla horizontal quedan a la derecha de la
   * maqueta; en vertical (celular) quedan delante, para que todo entre en el encuadre.
   */
  disponerMesa(vertical: boolean): void {
    this.giroMesa = Math.PI;
    this.libros.forEach((l, i) => {
      // en vertical van detras de la maqueta: delante los tapa la tabla del ensayo
      const p = vertical ? new THREE.Vector3(i < 3 ? -0.2 : 0.2, 0, -0.47) : new THREE.Vector3(i < 3 ? 0.63 : 0.6, 0, i < 3 ? 0.2 : 0.42); // por debajo de la tabla de resultados
      l.grupo.userData.mesa0 = p.clone();
      if (!l.enAro) l.mesa.copy(p);
    });
    const pd = vertical ? new THREE.Vector3(0.05, 0, -0.33) : new THREE.Vector3(0.34, 0, 0.46);
    for (const d of this.discos) d.mesa.copy(pd);
    if (this.mm) this.reubicarCargas();
  }

  /** Vuelve a poner cargas en su lugar tras reconstruir la maqueta. */
  private reubicarCargas(): void {
    for (const l of this.libros) this.ubicarLibro(l);
    this.ubicarDiscos();
  }

  ubicarLibro(l: Libro): void {
    if (!l.enAro) {
      if (l.grupo.userData.taco) (l.grupo.userData.taco as THREE.Mesh).visible = false;
      const pila = this.libros.filter((o) => !o.enAro && o.mesa.distanceTo(l.mesa) < 0.05);
      const nivel = pila.indexOf(l);
      const y = pila.slice(0, nivel).reduce((s, o) => s + o.h, 0) + l.h / 2;
      l.grupo.position.set(l.mesa.x, y, l.mesa.z);
      l.grupo.rotation.set(0, (nivel % 2 ? 0.06 : -0.04) + this.giroMesa, 0);
      return;
    }
    const { geom } = this.mm;
    const p = this.p;
    const pila = this.libros.filter((o) => o.enAro && Math.abs(angDif(o.angulo, l.angulo)) < 0.3);
    const nivel = pila.indexOf(l);
    // El libro va con el lomo hacia afuera y su centro de masa sobre el aro. Como los mastiles
    // y los cables superiores ocupan el espacio sobre el borde interior del aro, la pila se
    // apoya en un taco de liston 2x2 puesto de canto sobre el aro (asi la carga baja solo al aro).
    const base = pila[0] ?? l;
    const rc = geom.Ro + 0.006;
    const rIn = rc - base.d / 2;
    const yAro = geom.yo + p.aroExt.espesor / 2;
    let libre = yAro;
    if (rIn < geom.Rm + p.mastiles.lado / 2 + 0.003) libre = Math.max(libre, geom.yTop + 0.004);
    const tan = (geom.yTop - geom.yo) / (geom.Ro - geom.Rm);
    libre = Math.max(libre, yAro + Math.max(0, geom.Ro - 0.006 - rIn) * tan + 0.004);
    const hTaco = Math.max(1, Math.ceil((libre - yAro) / p.patas.lado - 1e-6)) * p.patas.lado;
    const y = yAro + hTaco + pila.slice(0, nivel).reduce((s, o) => s + o.h, 0) + l.h / 2;
    l.grupo.position.set(rc * Math.cos(l.angulo), y, rc * Math.sin(l.angulo));
    l.grupo.rotation.set(0, -l.angulo - Math.PI / 2, 0);
    l.grupo.userData.base = l.grupo.position.clone();
    const taco = this.tacoDe(l);
    taco.visible = nivel === 0;
    taco.scale.set(0.1, hTaco, p.patas.lado);
    // en coordenadas del libro: z local apunta hacia el centro del estadio
    taco.position.set(0, -l.h / 2 - hTaco / 2, rc - geom.Ro);
  }

  private tacoDe(l: Libro): THREE.Mesh {
    let t = l.grupo.userData.taco as THREE.Mesh | undefined;
    if (!t) {
      const tex = texPino(77);
      t = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
      t.castShadow = true;
      t.receiveShadow = true;
      t.userData.libro = l.grupo.userData.libro;
      l.grupo.add(t);
      l.grupo.userData.taco = t;
    }
    return t;
  }

  /** Cuantas pesas caben en el gancho antes de tocar el disco. */
  capacidadGancho(): number {
    const yb = this.mm.geom.yh - 0.002;
    return Math.max(1, Math.floor((yb - (this.gancho.userData.yPlato as number) - 0.006) / 0.0135));
  }

  ubicarDiscos(): void {
    let enMesa = 0;
    let enGancho = 0;
    for (const d of this.discos) {
      if (d.enGancho) {
        d.mesh.position.set(0, (this.gancho.userData.yPlato as number) + enGancho * 0.0135, 0);
        d.mesh.userData.base = d.mesh.position.clone();
        enGancho++;
      } else {
        d.mesh.position.set(d.mesa.x, enMesa * 0.0135, d.mesa.z);
        d.mesh.rotation.y = enMesa * 0.4;
        enMesa++;
      }
    }
    this.gancho.visible = enGancho > 0;
  }

  cargas(): Cargas {
    const n = this.discos.filter((d) => d.enGancho).length;
    return {
      libros: this.libros.filter((l) => l.enAro).map((l) => ({ id: l.id, masa: l.masa, angulo: l.angulo })),
      pesasDisco: n > 0 ? n * 0.1 + 0.05 : 0,
    };
  }

  /** Clave de la configuracion de carga (para guardar mediciones). */
  claveCarga(): string {
    const c = this.cargas();
    const libros = c.libros.map((l) => `${l.id}@${Math.round((l.angulo * 180) / Math.PI)}`).sort();
    return `disco=${c.pesasDisco.toFixed(2)};libros=${libros.join(',')}`;
  }

  // ------------------------------------------------------------------ resultados
  setResultado(du: Float64Array, T: Float64Array, N: Float64Array, deltaReal: number): void {
    this.duObj = du;
    if (this.duVis.length !== du.length) this.duVis = new Float64Array(du.length);
    this.T = T;
    this.Nv = N;
    this.deltaReal = deltaReal;
  }

  private colorearNatural(): void {
    this.cables.colorear(() => new THREE.Color(1, 1, 1));
  }

  private colorearEsfuerzos(): void {
    const x = this.modoFuerzas;
    const Tmax = Math.max(1e-9, ...this.cables.segs.map((s) => this.T[s.ref] ?? 0));
    const c = new THREE.Color();
    const natural = new THREE.Color(1, 1, 1);
    this.cables.colorear((i) => {
      colorFuerza(this.T[this.cables.segs[i].ref] ?? 0, Tmax, c);
      return natural.clone().lerp(c.multiplyScalar(this.p.nailon.tipo === 'trenzado' ? 6 : 1), x);
    });
    this.cables.brillo.value = 0.6 * x;
    for (const m of this.aroExtMats) m.emissive.set(0xe8590c).multiplyScalar(0.16 * x);
    for (const m of this.aroIntMats) m.emissive.set(0x1f6fe0).multiplyScalar(0.16 * x);
  }

  // ------------------------------------------------------------------ cuadro
  update(dt: number, camara: THREE.PerspectiveCamera, altoPx: number): void {
    // desplazamientos mostrados: se acercan al objetivo con suavidad
    const k = 1 - Math.exp(-dt * 6);
    let cambio = 0;
    for (let i = 0; i < this.duVis.length; i++) {
      const obj = (this.duObj[i] ?? 0) * this.factor;
      const d = obj - this.duVis[i];
      this.duVis[i] += d * k;
      cambio = Math.max(cambio, Math.abs(d));
    }
    if (cambio > 1e-7) this.aplicarDeformacion();
    const prev = this.modoFuerzas;
    this.modoFuerzas += (this.objetivoModoFuerzas - this.modoFuerzas) * Math.min(1, dt * 4);
    if (Math.abs(prev - this.modoFuerzas) > 1e-4 || cambio > 1e-7) this.colorearEsfuerzos();
    this.cables.actualizar(camara, altoPx);
    // reloj: lectura real (sin amplificar)
    this.deltaMostrado += (this.deltaReal - this.deltaMostrado) * k;
    const mm = this.deltaMostrado * 1000;
    this.reloj.aguja.rotation.z = -(mm % 1) * Math.PI * 2;
    this.reloj.agujaChica.rotation.z = -(mm / 10) * Math.PI * 2;
    const dv = this.duVis[this.mm.idx.discoCentro * 6 + 1];
    this.reloj.vastago.position.y = dv;
    this.reloj.lectura.textContent = `${fmt(mm, 2)} mm`;
  }

  private desp(nodo: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.duVis[nodo * 6], this.duVis[nodo * 6 + 1], this.duVis[nodo * 6 + 2]);
  }

  private aplicarDeformacion(): void {
    const du = this.duVis;
    for (const d of this.deformables) {
      const pos = d.geo.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < d.pesos.length; i++) {
        const w = d.pesos[i];
        for (let c = 0; c < 3; c++) arr[i * 3 + c] = d.base[i * 3 + c] + du[w.a * 6 + c] * (1 - w.f) + du[w.b * 6 + c] * w.f;
      }
      pos.needsUpdate = true;
    }
    const v = new THREE.Vector3();
    this.anclasCables.forEach((an, i) => {
      this.cables.segs[i].a.copy(an.a.base).add(this.desp(an.a.nodo, v));
      this.cables.segs[i].b.copy(an.b.base).add(this.desp(an.b.nodo, v));
    });
    for (const r of this.rigidos) r.obj.position.copy(r.base).add(this.desp(r.nodo, v));
    // libros sobre el aro y pesas del gancho
    const { idx } = this.mm;
    const t0 = idx.angAroExt[0];
    const paso = (2 * Math.PI) / idx.aroExt.length;
    for (const l of this.libros) {
      if (!l.enAro || !l.grupo.userData.base) continue;
      const s = (normalizarAngulo(l.angulo, t0) - t0) / paso;
      const k = Math.floor(s) % idx.aroExt.length;
      const f = s - Math.floor(s);
      const a = this.desp(idx.aroExt[k], new THREE.Vector3());
      const b = this.desp(idx.aroExt[(k + 1) % idx.aroExt.length], new THREE.Vector3());
      l.grupo.position.copy(l.grupo.userData.base).add(a.lerp(b, f));
    }
    const dc = this.desp(idx.discoCentro, v);
    for (const d of this.discos) if (d.enGancho && d.mesh.userData.base) d.mesh.position.copy(d.mesh.userData.base).add(dc);
  }

  // ------------------------------------------------------------------ eleccion
  elegir(camara: THREE.PerspectiveCamera, x: number, y: number, w: number, h: number, ray: THREE.Raycaster): InfoMaqueta | null {
    if (!this.T.length) return null;
    const i = this.cables.elegir(camara, x, y, w, h, 10);
    if (i >= 0) {
      const s = this.cables.segs[i];
      const T = this.T[s.ref];
      const L = s.a.distanceTo(s.b);
      const f = frecuenciaPorTension(Math.max(T, 0), L, muNailon(this.p));
      return {
        nombre: s.nombre,
        valor: T > 0 ? `T = ${fmt(T)} N  ·  vibra a ~${fmt(f, 0)} Hz` : 'Floja (T = 0)',
        formula: 'T = 4 mu L^2 f^2  (mide f con una app afinadora)',
      };
    }
    const hits = ray.intersectObjects(this.modelo.children, false);
    for (const hgt of hits) {
      const tipo = hgt.object.userData.tipo as string | undefined;
      if (tipo === 'aroExt') {
        const Nmax = Math.max(...this.mm.idx.vigasAroExt.map((v) => -this.Nv[v]));
        return { nombre: 'Aro exterior (MDF)', valor: `N = ${fmt(Nmax)} N de compresión`, formula: 'N = H / (2 sen(pi/n)),  H = suma de T cos(b)' };
      }
      if (tipo === 'aroInt') {
        const Nmax = Math.max(...this.mm.idx.vigasAroInt.map((v) => this.Nv[v]));
        return { nombre: 'Aro interior (MDF)', valor: `N = ${fmt(Nmax)} N de tracción`, formula: 'N = H_int / (2 sen(pi/n))' };
      }
      if (tipo === 'disco') {
        return { nombre: 'Disco central', valor: `desciende ${fmt(this.deltaReal * 1000, 2)} mm`, formula: 'n T sen(b) = W_disco + P' };
      }
      if (tipo === 'mastil') {
        return { nombre: `Mástil, eje ${(hgt.object.userData.eje as number) + 1}`, valor: 'trabaja a compresión', formula: 'C = Tsup sen(bsup) + Tradio sen(bradio)' };
      }
    }
    return null;
  }

  // ------------------------------------------------------------------ cotas editables
  private crearCotas(): void {
    const p = this.p;
    const { geom } = this.mm;
    const g = this.etiquetas;
    const linea = new THREE.LineBasicMaterial({ color: 0xf3e9da, transparent: true, opacity: 0.85 });
    const seg = (a: THREE.Vector3, b: THREE.Vector3) => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), linea);
      g.add(l);
    };
    const flecha = (a: THREE.Vector3, b: THREE.Vector3) => {
      seg(a, b);
      const d = new THREE.Vector3().subVectors(b, a).normalize();
      const perp = new THREE.Vector3(-d.z, d.y, d.x).multiplyScalar(0.004);
      if (Math.abs(d.y) > 0.9) perp.set(0.004, 0, 0);
      for (const [p0, s] of [
        [a, 1],
        [b, -1],
      ] as [THREE.Vector3, number][]) {
        const q = p0.clone().addScaledVector(d, 0.009 * s);
        seg(p0, q.clone().add(perp));
        seg(p0, q.clone().sub(perp));
      }
    };
    const R = Math.max(geom.Ro + p.aroExt.ancho / 2, p.aroExt.D / 2);
    const diam = (D: number, z: number, clave: string, titulo: string) => {
      const y = 0.0015;
      const a = new THREE.Vector3(-D / 2, y, z);
      const b = new THREE.Vector3(D / 2, y, z);
      seg(new THREE.Vector3(-D / 2, y, 0), new THREE.Vector3(-D / 2, y, z + 0.008));
      seg(new THREE.Vector3(D / 2, y, 0), new THREE.Vector3(D / 2, y, z + 0.008));
      flecha(a, b);
      this.cota(new THREE.Vector3(0, y, z), clave, `${titulo} Ø`, D * 100, 'cm', 1);
    };
    diam(p.aroExt.D, R + 0.05, 'aroExt.D', 'aro');
    diam(p.aroInt.D, R + 0.09, 'aroInt.D', 'aro interior');
    diam(p.disco.D, R + 0.13, 'disco.D', 'disco');

    // altura de las patas (en el eje de adelante a la derecha)
    const t = geom.ejes[0];
    const c = Math.cos(t);
    const s = Math.sin(t);
    const rp = geom.Ro + 0.045;
    flecha(new THREE.Vector3(rp * c, 0, rp * s), new THREE.Vector3(rp * c, p.patas.L, rp * s));
    seg(new THREE.Vector3((geom.Ro + 0.012) * c, p.patas.L, (geom.Ro + 0.012) * s), new THREE.Vector3((rp + 0.006) * c, p.patas.L, (rp + 0.006) * s));
    this.cota(new THREE.Vector3((rp + 0.012) * c, p.patas.L / 2, (rp + 0.012) * s), 'patas.L', 'patas', p.patas.L * 100, 'cm', 1);

    // mastil (eje de la derecha)
    const t2 = geom.ejes[7 % geom.n];
    const rm = geom.Rm + p.mastiles.lado / 2 + 0.018;
    const c2 = Math.cos(t2);
    const s2 = Math.sin(t2);
    flecha(new THREE.Vector3(rm * c2, geom.yBot, rm * s2), new THREE.Vector3(rm * c2, geom.yTop, rm * s2));
    this.cota(new THREE.Vector3((rm + 0.01) * c2, geom.yTop + 0.012, (rm + 0.01) * s2), 'mastiles.L', 'mástiles', p.mastiles.L * 100, 'cm', 1);

    // ancho y espesor del aro
    const t3 = geom.ejes[3];
    const pa = new THREE.Vector3((geom.Ro + p.aroExt.ancho / 2) * Math.cos(t3), geom.yo, (geom.Ro + p.aroExt.ancho / 2) * Math.sin(t3));
    const pb = pa.clone().add(new THREE.Vector3(Math.cos(t3) * 0.05, 0.03, Math.sin(t3) * 0.05));
    seg(pa, pb);
    // las etiquetas de una misma pieza van apiladas en un solo bloque: asi no se pisan en pantallas chicas
    this.grupo(pb, [
      this.elAlternador('forma', p.forma === 'circular' ? 'aro circular' : 'aro octogonal', 'clic: circular / octogonal'),
      this.elCota('aroExt.ancho', 'ancho del aro', p.aroExt.ancho * 100, 'cm', 1),
      this.elCota('espesor', 'MDF', p.aroExt.espesor * 1000, 'mm', 0),
    ]);

    // nailon y pretensado (cable superior del eje de atras a la derecha), etiquetas por fuera del aro
    const t6 = geom.ejes[6 % geom.n];
    const pm = new THREE.Vector3(((geom.Ro + geom.Rm) / 2) * Math.cos(t6), (geom.yo + geom.yTop) / 2, ((geom.Ro + geom.Rm) / 2) * Math.sin(t6));
    const rl = geom.Ro + 0.11;
    const pl = new THREE.Vector3(rl * Math.cos(t6), geom.yTop + 0.03, rl * Math.sin(t6));
    seg(pm, pl);
    this.grupo(pl, [
      this.elAlternador('nailon.tipo', p.nailon.tipo, 'clic: monofilamento / trenzado'),
      this.elCota('nailon.d', 'nailon', p.nailon.d * 1000, 'mm', 2),
      this.elCota('pretensado', 'pretensado', p.pretensado, 'N', 1),
      this.elCota('nailon.E', 'E nailon (a calibrar)', p.nailon.E / 1e9, 'GPa', 2),
    ]);

    // desnivel del disco
    // en el medio vano mas cercano al frente (+z, hacia la camara): asi no choca con las etiquetas de los lados
    const medios = geom.ejes.map((e) => e + Math.PI / geom.n);
    const t1 = medios.reduce((m, e) => (Math.sin(e) > Math.sin(m) ? e : m), medios[0]);
    const pd = new THREE.Vector3(geom.rh * 0.8 * Math.cos(t1), geom.yh + p.disco.espesor / 2, geom.rh * 0.8 * Math.sin(t1));
    const pdl = new THREE.Vector3(geom.Ri * 0.9 * Math.cos(t1), geom.yh + 0.055, geom.Ri * 0.9 * Math.sin(t1));
    seg(pd, pdl);
    this.cota(pdl, 'disco.desnivel', 'disco bajo los mástiles', p.disco.desnivel * 100, 'cm', 1);
    this.alternador(new THREE.Vector3(0, 0.0015, R + 0.17), 'referencia', p.referencia === 'exterior' ? 'Ø medidos por fuera' : 'Ø medidos al eje', 'clic: borde exterior / eje del aro');
  }

  private cota(pos: THREE.Vector3, clave: string, titulo: string, valor: number, unidad: string, dec: number): void {
    const obj = new CSS2DObject(this.elCota(clave, titulo, valor, unidad, dec));
    obj.position.copy(pos);
    this.etiquetas.add(obj);
  }

  private alternador(pos: THREE.Vector3, clave: string, texto: string, ayuda: string): void {
    const obj = new CSS2DObject(this.elAlternador(clave, texto, ayuda));
    obj.position.copy(pos);
    this.etiquetas.add(obj);
  }

  private grupo(pos: THREE.Vector3, els: HTMLElement[]): void {
    const g = document.createElement('div');
    g.className = 'cotas-grupo';
    for (const e of els) g.appendChild(e);
    const obj = new CSS2DObject(g);
    obj.position.copy(pos);
    this.etiquetas.add(obj);
  }

  private elCota(clave: string, titulo: string, valor: number, unidad: string, dec: number): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'cota';
    el.innerHTML = `<span class="t">${titulo}</span> <span class="v">${fmt(valor, dec)}</span> <span class="u">${unidad}</span>`;
    el.title = 'Clic para cambiar la medida';
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const v = el.querySelector('.v') as HTMLSpanElement;
      if (v.querySelector('input')) return;
      const inp = document.createElement('input');
      inp.value = fmt(valor, dec).replace(/\./g, '');
      inp.inputMode = 'decimal';
      v.textContent = '';
      v.appendChild(inp);
      inp.focus();
      inp.select();
      let hecho = false;
      const fin = (ok: boolean) => {
        if (hecho) return;
        hecho = true;
        const num = parseFloat(inp.value.replace(',', '.'));
        if (ok && isFinite(num) && num > 0) this.alEditar(clave, num);
        else v.textContent = fmt(valor, dec);
      };
      inp.addEventListener('keydown', (k) => {
        if (k.key === 'Enter') fin(true);
        if (k.key === 'Escape') fin(false);
        k.stopPropagation();
      });
      inp.addEventListener('blur', () => fin(true));
    });
    return el;
  }

  private elAlternador(clave: string, texto: string, ayuda: string): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'cota alterna';
    el.textContent = texto;
    el.title = ayuda;
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.alEditar(clave, 'alternar');
    });
    return el;
  }
}

// ---------------------------------------------------------------------- geometria
function angDif(a: number, b: number): number {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Aro horizontal (circular u octogonal) de radio de eje R. y en [-t, 0] antes de trasladar. */
function geometriaAro(R: number, ancho: number, t: number, forma: 'circular' | 'poligonal', n: number): THREE.ExtrudeGeometry {
  const ext = new THREE.Shape();
  const hueco = new THREE.Path();
  if (forma === 'circular') {
    ext.absarc(0, 0, R + ancho / 2, 0, Math.PI * 2, false);
    hueco.absarc(0, 0, R - ancho / 2, 0, Math.PI * 2, true);
  } else {
    const k = 1 / Math.cos(Math.PI / n);
    const off = Math.PI / n;
    for (let i = 0; i <= n; i++) {
      const a = off + (i * 2 * Math.PI) / n;
      const re = R + (ancho / 2) * k;
      if (i === 0) ext.moveTo(re * Math.cos(a), re * Math.sin(a));
      else ext.lineTo(re * Math.cos(a), re * Math.sin(a));
    }
    for (let i = n; i >= 0; i--) {
      const a = off + (i * 2 * Math.PI) / n;
      const ri = R - (ancho / 2) * k;
      if (i === n) hueco.moveTo(ri * Math.cos(a), ri * Math.sin(a));
      else hueco.lineTo(ri * Math.cos(a), ri * Math.sin(a));
    }
  }
  ext.holes.push(hueco);
  const geo = new THREE.ExtrudeGeometry(ext, {
    depth: t - 0.0012,
    bevelEnabled: true,
    bevelThickness: 0.0006,
    bevelSize: 0.0005,
    bevelSegments: 2,
    curveSegments: forma === 'circular' ? 160 : 2,
  });
  // de XY a XZ: (x, y, z) -> (x, -z, y); y queda en [-t, 0]
  geo.rotateX(Math.PI / 2);
  geo.translate(0, -0.0006, 0);
  return geo;
}

/** Disco con una ranura por eje y agujero central para el gancho. */
function geometriaDisco(R: number, t: number, ejes: number[]): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const da = 0.0016 / R;
  const prof = 0.008;
  const pasos = 24;
  const pt = (ang: number, r: number): [number, number] => [r * Math.cos(ang), r * Math.sin(ang)];
  const n = ejes.length;
  s.moveTo(...pt(ejes[0] + da, R));
  for (let k = 0; k < n; k++) {
    const a = ejes[k];
    const b = k === n - 1 ? ejes[0] + Math.PI * 2 : ejes[k + 1];
    // arco hasta la ranura siguiente
    for (let i = 1; i <= pasos; i++) s.lineTo(...pt(a + da + ((b - da - (a + da)) * i) / pasos, R));
    // ranura
    s.lineTo(...pt(b - da, R - prof));
    s.lineTo(...pt(b + da, R - prof));
    s.lineTo(...pt(b + da, R));
  }
  const h = new THREE.Path();
  h.absarc(0, 0, 0.003, 0, Math.PI * 2, true);
  s.holes.push(h);
  const geo = new THREE.ExtrudeGeometry(s, { depth: t - 0.001, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0004, bevelSegments: 2, curveSegments: 8 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, -0.0005, 0);
  return geo;
}

function fondoEstudio(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#2b2723');
  g.addColorStop(0.55, '#1d1a17');
  g.addColorStop(1, '#131110');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function caraReloj(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f7f5ef';
  x.beginPath();
  x.arc(256, 256, 256, 0, Math.PI * 2);
  x.fill();
  x.translate(256, 256);
  x.strokeStyle = '#111';
  x.fillStyle = '#111';
  for (let i = 0; i < 100; i++) {
    const a = (i / 100) * Math.PI * 2;
    const largo = i % 10 === 0 ? 34 : i % 5 === 0 ? 24 : 14;
    x.lineWidth = i % 10 === 0 ? 4 : 2;
    x.beginPath();
    x.moveTo(Math.sin(a) * 236, -Math.cos(a) * 236);
    x.lineTo(Math.sin(a) * (236 - largo), -Math.cos(a) * (236 - largo));
    x.stroke();
    if (i % 10 === 0) {
      x.font = '600 34px Inter, Arial, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(String(i), Math.sin(a) * 172, -Math.cos(a) * 172);
    }
  }
  x.font = '600 26px Inter, Arial, sans-serif';
  x.fillText('0,01 mm', 0, 70);
  x.strokeStyle = '#555';
  x.lineWidth = 2;
  x.beginPath();
  x.arc(0, -92, 40, 0, Math.PI * 2);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
