/**
 * Punto de entrada: dos mundos (estadio y maqueta), cuatro capitulos y el ensayo.
 */
import * as THREE from 'three';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import './estilo.css';
import { clonarParams, MAQUETA_POR_DEFECTO, type ParamsMaqueta } from './config/maqueta';
import { Mundo, type Pose } from './render/mundo';
import { Disolvencia } from './render/disolvencia';
import { crearCielo } from './scene/cielo';
import { Estadio, fmt } from './scene/estadio';
import { EscenaMaqueta, MESA_FONDO, type Libro } from './scene/maqueta';
import { easeInOut } from './scene/util';
import { construirModeloEstadio } from './structure/modeloEstadio';
import { muNailon } from './structure/geometria';
import { tensionPorFrecuencia } from './theory/teoria';
import { Calculadora } from './solver/cliente';
import { Ensayo } from './ui/ensayo';
import { generarPlantillas } from './plantillas/plantillas';
import { descargar } from './ui/descargar';
import { admiteFlotante, marcarEstable, nivelInicial, PERFILES, recargarMasLiviano, type Nivel } from './render/calidad';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

// ---------------------------------------------------------------------------- capitulos
interface Capitulo {
  id: string;
  nombre: string;
  titulo: string;
  mundo: 'estadio' | 'maqueta';
}

const CAPITULOS: Capitulo[] = [
  {
    id: 'estadio',
    nombre: 'Estadio',
    titulo: 'Am Rothenbaum, Hamburgo',
    mundo: 'estadio',
  },
  {
    id: 'estructura',
    nombre: 'Estructura',
    titulo: 'Cómo se sostiene',
    mundo: 'estadio',
  },
  {
    id: 'maqueta',
    nombre: 'Maqueta',
    titulo: 'La maqueta, a escala 1:233',
    mundo: 'maqueta',
  },
  {
    id: 'ensayo',
    nombre: 'Ensayo',
    titulo: 'Ensayo de carga',
    mundo: 'maqueta',
  },
];

const POSES: Record<string, Pose> = {
  estadio: { pos: new THREE.Vector3(104, 46, 128), obj: new THREE.Vector3(0, 14, 0) },
  estructura: { pos: new THREE.Vector3(-62, 92, 84), obj: new THREE.Vector3(0, 20, 0) },
  maqueta: { pos: new THREE.Vector3(0.5, 0.42, 0.66), obj: new THREE.Vector3(0, 0.07, 0.03) },
  ensayo: { pos: new THREE.Vector3(0.36, 0.66, 1.2), obj: new THREE.Vector3(0.27, 0.03, 0.14) },
};
// En pantallas verticales (celular) la camara mira desde mas arriba y se aleja lo justo para que
// quepa el ancho indicado (semiancho visible R alrededor del objetivo).
const POSES_V: Record<string, { dir: THREE.Vector3; obj: THREE.Vector3; R: number; fov: number }> = {
  estadio: { dir: new THREE.Vector3(0.58, 0.42, 0.72), obj: new THREE.Vector3(0, 8, 0), R: 50, fov: 50 },
  estructura: { dir: new THREE.Vector3(-0.42, 0.7, 0.62), obj: new THREE.Vector3(0, 14, 0), R: 56, fov: 50 },
  maqueta: { dir: new THREE.Vector3(0.26, 0.92, 0.66), obj: new THREE.Vector3(0, 0.05, 0.08), R: 0.39, fov: 46 },
  ensayo: { dir: new THREE.Vector3(0.12, 0.95, 0.95), obj: new THREE.Vector3(0.02, 0.03, -0.09), R: 0.34, fov: 46 },
};

/** Pose de un capitulo ajustada a la forma de la pantalla. */
function encuadre(id: string): Pose {
  const a = innerWidth / innerHeight;
  if (a < 1) {
    const v = POSES_V[id];
    const d = v.R / (a * Math.tan(THREE.MathUtils.degToRad(v.fov / 2)));
    return { pos: v.obj.clone().addScaledVector(v.dir.clone().normalize(), d), obj: v.obj.clone() };
  }
  // las poses horizontales estan pensadas para 16:10; si la pantalla es mas angosta se aleja
  const base = POSES[id];
  // en un telefono horizontal (poco alto) los controles ocupan mas proporcion: algo mas lejos
  const k = Math.pow(Math.max(1, 1.6 / a), 0.75) * (innerHeight < 560 ? 1.18 : 1);
  return { pos: base.obj.clone().add(base.pos.clone().sub(base.obj).multiplyScalar(k)), obj: base.obj.clone() };
}

/** Vista cenital (para la disolvencia entre mundos): ambos mundos se alejan lo mismo. */
function cenital(p: Pose): Pose {
  const a = innerWidth / innerHeight;
  const k = a < 1 ? Math.max(1, 0.82 / a) : 1;
  return { pos: p.obj.clone().add(p.pos.clone().sub(p.obj).multiplyScalar(k)), obj: p.obj.clone() };
}

const ENTRADA: Pose = { pos: new THREE.Vector3(330, 150, 420), obj: new THREE.Vector3(0, 10, 0) };
const CENITAL_E: Pose = { pos: new THREE.Vector3(0, 176, 0.02), obj: new THREE.Vector3(0, 24, 0) };
const CENITAL_M: Pose = { pos: new THREE.Vector3(0, 0.82, 0.0001), obj: new THREE.Vector3(0, 0.106, 0) };

// ---------------------------------------------------------------------------- arranque
async function iniciar(): Promise<void> {
  const barra = $<HTMLDivElement>('#carga .progreso i');
  const paso = async (f: number) => {
    barra.style.width = `${Math.round(f * 100)}%`;
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  };

  if (!soportaWebGL2()) throw new FalloGrafico('sin-webgl');
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const gl = renderer.getContext() as WebGL2RenderingContext;
  // Algunas extensiones de privacidad falsean los limites de la GPU y three.js termina
  // pidiendo una unidad de textura que no existe (aviso INVALID_ENUM en activeTexture).
  // Fijar la unidad 0 desde el principio evita depender de ese valor.
  renderer.state.activeTexture(gl.TEXTURE0);
  const tactil = matchMedia('(pointer: coarse)').matches;
  const nivel0 = nivelInicial(gl, tactil);
  const perfil = PERFILES[nivel0];
  const flotante = admiteFlotante(gl);
  let pr = Math.min(devicePixelRatio, perfil.prMax);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('#lienzo').appendChild(renderer.domElement);
  vigilarContexto(renderer, nivel0);
  // un shader que no compila en esta GPU: se intenta de nuevo con menos calidad
  renderer.debug.onShaderError = (g, programa) => {
    console.error('Un shader no compiló en esta GPU:', g.getProgramInfoLog(programa));
    fallar(nivel0, 'shader');
  };

  const etiquetas = new CSS2DRenderer();
  etiquetas.setSize(innerWidth, innerHeight);
  etiquetas.domElement.className = 'etiquetas';
  $('#lienzo').appendChild(etiquetas.domElement);

  const calc = new Calculadora();
  const pEstadio = calc.estadio();
  await paso(0.1);

  // estadio
  const escenaE = new THREE.Scene();
  const cielo = crearCielo(renderer, escenaE, 21, 325);
  cielo.sol.shadow.mapSize.set(perfil.sombraEstadio, perfil.sombraEstadio);
  // el estadio es casi estatico: su sombra se recalcula solo cuando algo se mueve
  cielo.sol.shadow.autoUpdate = false;
  cielo.sol.shadow.needsUpdate = true;
  await paso(0.2);
  const me = construirModeloEstadio();
  const estadio = new Estadio(me);
  escenaE.add(estadio.grupo);
  await paso(0.55);
  const post = { muestras: perfil.muestras, flotante, conBloom: perfil.bloom };
  // el estadio ya tiene sombras; la AO a esa escala cuesta mucho y no se crea
  const E = new Mundo(renderer, escenaE, { fov: 38, fovVertical: 50, near: 0.5, far: 6000, radioAO: 2.5, bloom: 0.05, minDist: 25, maxDist: 700, ...post, conAO: false });
  E.controles.maxPolarAngle = Math.PI * 0.47;

  // maqueta
  let params = cargarParams();
  const sm = new EscenaMaqueta(renderer, perfil.sombraMaqueta);
  sm.construir(params);
  let vertical = innerWidth < innerHeight;
  sm.disponerMesa(vertical);
  await paso(0.75);
  // en el celular la AO es lo primero que se sacrifica
  const M = new Mundo(renderer, sm.escena, { fov: 35, fovVertical: 46, near: 0.005, far: 30, radioAO: 0.012, bloom: 0.08, minDist: 0.12, maxDist: 2.4, ...post, conAO: perfil.ao && !tactil });
  M.controles.maxPolarAngle = Math.PI * 0.48;
  M.fijar(encuadre('maqueta'));
  await paso(0.85);

  const disolvencia = new Disolvencia();
  const ensayo = new Ensayo($('#tarjeta'));

  // ------------------------------------------------------------------ estado
  let cap = 0;
  let mezcla = 0; // 0: estadio, 1: maqueta
  let transicion = false;
  let pendiente: number | null = null;
  let exagerar = true;
  const reloj = new THREE.Timer();
  const ray = new THREE.Raycaster();
  const puntero = new THREE.Vector2();

  // resultados del estadio
  pEstadio.then((r) => {
    if (r) estadio.setResultados(r.cerrado, r.abierto);
  });

  // ------------------------------------------------------------------ maqueta: calculo
  let calculando = 0;
  const recalcular = async () => {
    const yo = ++calculando;
    $('#tarjeta').classList.add('calculando');
    const r = await calc.maqueta(params, sm.cargas());
    if (!r || yo !== calculando) return;
    $('#tarjeta').classList.remove('calculando');
    const nodo = sm.mm.idx.discoCentro;
    const delta = -r.du[nodo * 6 + 1];
    let max = 0;
    for (let i = 0; i < r.du.length; i += 6) max = Math.max(max, Math.hypot(r.du[i], r.du[i + 1], r.du[i + 2]));
    sm.factor = exagerar && max > 1e-9 ? factorBonito(0.012 / max) : 1;
    sm.setResultado(r.du, r.T, r.N, delta);
    ensayo.mostrar(sm.claveCarga(), r.magnitudes, r.avisos, sm.factor, exagerar);
  };
  ensayo.alAlternarEscala = () => {
    exagerar = !exagerar;
    void recalcular();
  };
  ensayo.convertir = (clave, f) => {
    // de Hz a N con T = 4 mu L^2 f^2
    const eq = sm.mm.pretensado;
    const L = clave === 'tSup' ? eq.Lu : clave === 'tRadio' ? eq.Ls : 0;
    return L > 0 ? tensionPorFrecuencia(f, L, muNailon(params)) : null;
  };

  sm.alEditar = (clave, valor) => {
    const p = clonarParams(params);
    const error = aplicarEdicion(p, clave, valor);
    if (error) {
      aviso(error);
      sm.construir(params); // restaura las cotas
      return;
    }
    params = p;
    guardarParams(params);
    sm.construir(params);
    void recalcular();
  };
  await recalcular();
  await paso(1);

  // ------------------------------------------------------------------ interfaz fija
  const nav = $('#capitulos');
  CAPITULOS.forEach((c, i) => {
    const b = document.createElement('button');
    b.innerHTML = `<i></i><span>${c.nombre}</span>`;
    b.title = c.titulo;
    b.addEventListener('click', () => irA(i));
    nav.appendChild(b);
  });
  const btnTecho = $<HTMLButtonElement>('#techo');
  btnTecho.addEventListener('click', () => {
    estadio.objetivoAbierto = estadio.objetivoAbierto > 0.5 ? 0 : 1;
    btnTecho.classList.toggle('abierto', estadio.objetivoAbierto > 0.5);
    btnTecho.querySelector('span')!.textContent = estadio.objetivoAbierto > 0.5 ? 'Cerrar techo' : 'Abrir techo';
  });
  $('#plantillas').addEventListener('click', () => {
    const { html } = generarPlantillas(params);
    void descargar('plantillas-maqueta-rothenbaum.html', html, 'text/html;charset=utf-8').then((r) => {
      if (r === 'guardado') aviso('Abre el archivo descargado e imprímelo al 100 %.');
      else if (r === 'no-disponible') aviso('Aquí no se pueden descargar archivos: usa docs/plantillas del repositorio.');
    });
  });
  $('#reiniciar').addEventListener('click', () => {
    params = clonarParams(MAQUETA_POR_DEFECTO);
    guardarParams(params);
    sm.construir(params);
    void recalcular();
  });

  function actualizarUI(): void {
    const c = CAPITULOS[cap];
    document.body.dataset.capitulo = c.id;
    nav.querySelectorAll('button').forEach((b, i) => b.classList.toggle('activo', i === cap));
    estadio.objetivoRayosX = c.id === 'estructura' ? 1 : 0;
    sm.objetivoModoFuerzas = c.id === 'ensayo' ? 1 : 0;
    sm.etiquetas.visible = c.id === 'maqueta';
    requestAnimationFrame(() => despejarTarjeta());
    E.controles.autoRotate = c.id === 'estadio';
    E.controles.autoRotateSpeed = 0.25;
    if (location.hash !== `#${c.id}`) history.replaceState(null, '', `#${c.id}`);
  }

  // ------------------------------------------------------------------ navegacion
  async function irA(i: number): Promise<void> {
    i = Math.max(0, Math.min(CAPITULOS.length - 1, i));
    if (transicion) {
      pendiente = i;
      return;
    }
    if (i === cap) return;
    transicion = true;
    const de = CAPITULOS[cap];
    const a = CAPITULOS[i];
    cap = i;
    actualizarUI();
    ocultarTip();
    if (de.mundo === a.mundo) {
      const w = a.mundo === 'estadio' ? E : M;
      w.controles.enabled = false;
      await w.volar(encuadre(a.id), 2.2);
      w.controles.enabled = true;
    } else if (a.mundo === 'maqueta') {
      E.controles.enabled = false;
      E.controles.autoRotate = false;
      await E.volar(cenital(CENITAL_E), 1.6);
      M.fijar(cenital(CENITAL_M));
      await animar(1.3, (s) => (mezcla = s));
      await M.volar(encuadre(a.id), 2.0);
      M.controles.enabled = true;
    } else {
      M.controles.enabled = false;
      await M.volar(cenital(CENITAL_M), 1.6);
      E.fijar(cenital(CENITAL_E));
      await animar(1.3, (s) => (mezcla = 1 - s));
      await E.volar(encuadre(a.id), 2.0);
      E.controles.enabled = true;
      E.controles.autoRotate = a.id === 'estadio';
    }
    transicion = false;
    if (pendiente !== null) {
      const p = pendiente;
      pendiente = null;
      void irA(p);
    }
  }

  const animaciones: { t: number; dur: number; f: (s: number) => void; fin: () => void }[] = [];
  function animar(dur: number, f: (s: number) => void): Promise<void> {
    return new Promise((fin) => animaciones.push({ t: 0, dur, f, fin }));
  }

  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') void irA(cap + 1);
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') void irA(cap - 1);
  });

  // ------------------------------------------------------------------ tooltip
  const tip = $<HTMLDivElement>('#tip');
  function mostrarTip(x: number, y: number, html: string): void {
    tip.innerHTML = html;
    tip.style.transform = `translate(${Math.min(x + 16, innerWidth - tip.offsetWidth - 12)}px, ${Math.min(y + 16, innerHeight - tip.offsetHeight - 12)}px)`;
    tip.classList.add('visible');
  }
  function ocultarTip(): void {
    tip.classList.remove('visible');
  }

  // ------------------------------------------------------------------ arrastre de cargas
  type Arrastre =
    | { tipo: 'libro'; libro: Libro; x0: number; y0: number; movido: boolean; cancelado?: boolean }
    | { tipo: 'disco'; i: number; x0: number; y0: number; movido: boolean; cancelado?: boolean };
  let arrastre: Arrastre | null = null;
  const plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const punto = new THREE.Vector3();
  const guia = crearGuia();
  sm.escena.add(guia.aro, guia.nabe);

  function rayo(e: PointerEvent, cam: THREE.PerspectiveCamera): void {
    puntero.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(puntero, cam);
  }

  function cargaBajo(e: PointerEvent): Arrastre | null {
    rayo(e, M.camara);
    const objs = [...sm.libros.map((l) => l.grupo), ...sm.discos.map((d) => d.mesh)];
    const hit = ray.intersectObjects(objs, true)[0];
    if (!hit) return null;
    const ud = hit.object.userData as { libro?: number; disco?: number };
    if (ud.libro !== undefined) return { tipo: 'libro', libro: sm.libros[ud.libro], x0: e.clientX, y0: e.clientY, movido: false };
    if (ud.disco !== undefined) return { tipo: 'disco', i: ud.disco, x0: e.clientX, y0: e.clientY, movido: false };
    return null;
  }

  const lienzo = renderer.domElement;
  lienzo.addEventListener('contextmenu', (e) => e.preventDefault()); // pulsacion larga en Android
  lienzo.addEventListener('pointerdown', (e) => {
    if (transicion || CAPITULOS[cap].id !== 'ensayo' || e.button !== 0) return;
    const a = cargaBajo(e);
    if (!a) return;
    arrastre = a;
    M.controles.enabled = false;
    lienzo.setPointerCapture(e.pointerId);
    document.body.classList.add('arrastrando');
    // mantener pulsado un libro (sin moverlo) abre su masa: es el "doble clic" del celular
    if (a.tipo === 'libro' && e.pointerType !== 'mouse') {
      clearTimeout(pulsacion);
      pulsacion = window.setTimeout(() => {
        if (arrastre !== a || a.movido) return;
        a.cancelado = true;
        editarMasa(a.libro, a.x0, a.y0, true);
      }, 550);
    }
  });
  let pulsacion = 0;
  function editarMasa(l: Libro, x: number, y: number, esperarSoltar = false): void {
    ocultarTip();
    pedirNumero(
      x,
      y,
      'Masa del libro (kg)',
      l.masa,
      (v) => {
        if (v > 0 && v < 20) {
          l.masa = v;
          void recalcular();
        } else aviso('La masa debe estar entre 0 y 20 kg.');
      },
      esperarSoltar,
    );
  }

  lienzo.addEventListener('pointermove', (e) => {
    if (arrastre) {
      if (arrastre.cancelado) return;
      if (!arrastre.movido && Math.hypot(e.clientX - arrastre.x0, e.clientY - arrastre.y0) < (e.pointerType === 'touch' ? 9 : 5)) return;
      arrastre.movido = true;
      const g = sm.mm.geom;
      const alto = arrastre.tipo === 'libro' ? g.yTop + 0.06 : g.yh - 0.02;
      plano.constant = -alto;
      rayo(e, M.camara);
      if (!ray.ray.intersectPlane(plano, punto)) return;
      const r = Math.hypot(punto.x, punto.z);
      if (arrastre.tipo === 'libro') {
        const l = arrastre.libro;
        l.enAro = false;
        l.grupo.position.set(punto.x, alto, punto.z);
        l.grupo.rotation.y = -Math.atan2(punto.z, punto.x) - Math.PI / 2;
        guia.aro.visible = true;
        (guia.aro.material as THREE.MeshBasicMaterial).opacity = Math.abs(r - g.Ro) < 0.07 ? 0.85 : 0.25;
      } else {
        const d = sm.discos[arrastre.i];
        d.enGancho = false;
        d.mesh.position.set(punto.x, alto, punto.z);
        guia.nabe.visible = true;
        (guia.nabe.material as THREE.MeshBasicMaterial).opacity = r < 0.07 ? 0.85 : 0.25;
      }
      ocultarTip();
      return;
    }
    if (transicion || e.buttons || e.pointerType === 'touch') return;
    const info = infoEn(e);
    if (info) mostrarTip(e.clientX, e.clientY, `<b>${info.nombre}</b><span>${info.valor}</span><small>${info.formula}</small>`);
    else ocultarTip();
  });

  /** Lo que hay bajo el puntero: pieza de la estructura, cable o carga. */
  function infoEn(e: PointerEvent): { nombre: string; valor: string; formula: string } | null {
    const c = CAPITULOS[cap];
    let info: { nombre: string; valor: string; formula: string } | null = null;
    if (c.id === 'estructura') {
      rayo(e, E.camara);
      info = estadio.elegir(E.camara, e.clientX, e.clientY, innerWidth, innerHeight, ray);
    } else if (c.id === 'ensayo' || c.id === 'maqueta') {
      const carga = c.id === 'ensayo' ? cargaBajo(e) : null;
      if (carga) {
        lienzo.style.cursor = 'grab';
        if (carga.tipo === 'libro') {
          const l = carga.libro;
          info = {
            nombre: `Libro de ${fmt(l.masa, 2)} kg`,
            valor: l.enAro ? 'sobre el aro, apoyado en un taco 2x2' : tactil ? 'arrástralo al aro o tócalo' : 'arrástralo al aro o haz clic',
            formula: tactil ? 'mantén pulsado para cambiar su masa' : 'doble clic para cambiar su masa',
          };
        } else {
          const d = sm.discos[carga.i];
          info = {
            nombre: 'Pesa ranurada de 100 g',
            valor: d.enGancho ? `colgada del disco (${tactil ? 'toca' : 'clic'} para quitar)` : `${tactil ? 'tócala' : 'clic'} o arrástrala al gancho`,
            formula: 'gancho de 50 g incluido en la carga',
          };
        }
      } else {
        lienzo.style.cursor = '';
        rayo(e, M.camara);
        info = sm.elegir(M.camara, e.clientX, e.clientY, innerWidth, innerHeight, ray);
      }
    }
    return info;
  }

  // en pantallas tactiles no hay "pasar el cursor": un toque corto muestra la ficha unos segundos
  let toque: { x: number; y: number; t: number } | null = null;
  let tipTactil = 0;
  lienzo.addEventListener('pointerdown', (e) => {
    toque = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  });
  lienzo.addEventListener('pointerup', (e) => {
    const t = toque;
    toque = null;
    if (!t || transicion || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8 || performance.now() - t.t > 450) return;
    const info = infoEn(e);
    clearTimeout(tipTactil);
    if (!info) return ocultarTip();
    mostrarTip(e.clientX, e.clientY, `<b>${info.nombre}</b><span>${info.valor}</span><small>${info.formula}</small>`);
    tipTactil = window.setTimeout(ocultarTip, 3200);
  });

  lienzo.addEventListener('pointerup', () => {
    if (!arrastre) return;
    const a = arrastre;
    arrastre = null;
    document.body.classList.remove('arrastrando');
    guia.aro.visible = false;
    guia.nabe.visible = false;
    M.controles.enabled = true;
    clearTimeout(pulsacion);
    if (a.cancelado) return;
    const g = sm.mm.geom;
    if (a.tipo === 'libro') {
      const l = a.libro;
      if (!a.movido) {
        // clic simple: alterna entre la mesa y el aro
        if (l.enAro) {
          l.enAro = false;
          l.mesa.copy(l.grupo.userData.mesa0 as THREE.Vector3);
        } else {
          l.enAro = true;
          l.angulo = anguloLibre(sm.libros, g.ejes);
        }
      } else {
        const p = l.grupo.position;
        const r = Math.hypot(p.x, p.z);
        if (Math.abs(r - g.Ro) < 0.07) {
          l.enAro = true;
          l.angulo = Math.atan2(p.z, p.x);
        } else {
          l.enAro = false;
          l.mesa.copy(posicionMesa(p.x, p.z, g.Ro, l));
        }
      }
      for (const o of sm.libros) sm.ubicarLibro(o);
    } else {
      const d = sm.discos[a.i];
      const p = d.mesh.position;
      const colgadas = sm.discos.filter((q) => q.enGancho).length;
      const quiere = a.movido ? Math.hypot(p.x, p.z) < 0.07 : !d.enGancho;
      if (quiere && colgadas >= sm.capacidadGancho()) aviso('El gancho ya está lleno.');
      d.enGancho = quiere && colgadas < sm.capacidadGancho();
      sm.ubicarDiscos();
    }
    void recalcular();
  });

  lienzo.addEventListener('dblclick', (e) => {
    if (CAPITULOS[cap].id !== 'ensayo') return;
    const a = cargaBajo(e as PointerEvent);
    if (!a || a.tipo !== 'libro') return;
    editarMasa(a.libro, e.clientX, e.clientY);
  });

  // ------------------------------------------------------------------ tamano y calidad
  function redimensionar(): void {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    etiquetas.setSize(w, h);
    E.setTamano(w, h, pr);
    M.setTamano(w, h, pr);
    despejarTarjeta();
  }
  let reencuadre = 0;
  window.addEventListener('resize', () => {
    redimensionar();
    // al girar el celular: otra disposicion de la mesa y otro encuadre
    clearTimeout(reencuadre);
    reencuadre = window.setTimeout(() => {
      const v = innerWidth < innerHeight;
      if (v !== vertical) {
        vertical = v;
        sm.disponerMesa(vertical);
      }
      if (transicion) return;
      const c = CAPITULOS[cap];
      const w = c.mundo === 'estadio' ? E : M;
      void w.volar(encuadre(c.id), 0.9);
    }, 250);
  });

  /** En el celular la tabla del ensayo ocupa la parte de abajo: la maqueta sube al espacio libre. */
  function despejarTarjeta(): void {
    const t = $('#tarjeta');
    const r = t.getBoundingClientRect();
    // solo cuando la tabla es una hoja inferior (celular vertical)
    const abajo = CAPITULOS[cap].id === 'ensayo' && innerWidth <= 760 && r.top > innerHeight * 0.3;
    const tapa = abajo ? Math.max(0, innerHeight - r.top) : 0;
    M.desplazarVista(tapa * 0.5);
  }
  ensayo.alCambiarTamano = despejarTarjeta;
  let tiempos: number[] = [];
  let nivel = 0;
  function calidad(dt: number): void {
    tiempos.push(dt);
    if (tiempos.length < 120) return;
    const med = tiempos.sort((a, b) => a - b)[60];
    tiempos = [];
    if (med > 1 / 38 && nivel < 4) {
      nivel++;
      if (M.ao?.enabled) M.ao.enabled = false;
      else if (pr > 1) {
        pr = Math.max(1, pr - 0.35);
        redimensionar();
      } else {
        if (E.bloom) E.bloom.enabled = false;
        if (M.bloom) M.bloom.enabled = false;
      }
    }
  }

  // ------------------------------------------------------------------ inicio
  const inicial = Math.max(0, CAPITULOS.findIndex((c) => `#${c.id}` === location.hash));
  cap = inicial;
  actualizarUI();
  if (CAPITULOS[cap].mundo === 'maqueta') {
    mezcla = 1;
    M.fijar(encuadre(CAPITULOS[cap].id));
    M.controles.enabled = true;
    E.fijar(encuadre('estadio'));
  } else {
    E.fijar(ENTRADA);
    transicion = true;
    void E.volar(encuadre(CAPITULOS[cap].id), 4.5).then(() => {
      transicion = false;
      E.controles.enabled = true;
      if (pendiente !== null) {
        const p = pendiente;
        pendiente = null;
        void irA(p);
      }
    });
  }
  redimensionar();

  // ------------------------------------------------------------------ vigilancia
  // Un cuadro que lanza una excepcion no debe matar el bucle; si fallan varios seguidos,
  // o si la imagen sale entera en negro, se recarga con menos calidad.
  let erroresSeguidos = 0;
  let revisiones = 0;
  let negrosSeguidos = 0;
  let tInicio = -1;
  const muestra = new Uint8Array(4);
  /** Lee unos pocos pixeles del cuadro recien dibujado: true si todos son negros. */
  function cuadroNegro(): boolean {
    renderer.setRenderTarget(null);
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    let suma = 0;
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.7], [0.75, 0.7], [0.3, 0.3], [0.7, 0.3], [0.5, 0.9]]) {
      gl.readPixels(Math.floor(w * fx), Math.floor(h * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, muestra);
      suma += muestra[0] + muestra[1] + muestra[2];
    }
    return suma < 6;
  }

  function cuadro(ts: number): void {
    requestAnimationFrame(cuadro);
    if (gl.isContextLost()) return;
    try {
      dibujarCuadro(ts);
      erroresSeguidos = 0;
    } catch (e) {
      console.error(e);
      if (++erroresSeguidos >= 3) fallar(nivel0, 'bucle');
      return;
    }
    // revisa la imagen a los 2,5 s, a los 6 s y luego cada 20 s (leer pixeles frena la GPU)
    if (tInicio < 0) tInicio = ts;
    const t = (ts - tInicio) / 1000;
    const toca = revisiones === 0 ? t > 2.5 : revisiones === 1 ? t > 6 : t > 6 + 20 * (revisiones - 1);
    if (toca && !transicion) {
      revisiones++;
      negrosSeguidos = cuadroNegro() ? negrosSeguidos + 1 : 0;
      if (negrosSeguidos >= 2) fallar(nivel0, 'negro');
      // 30 s sin problemas: los fallos anteriores ya no cuentan para rendirse
      if (revisiones === 3 && negrosSeguidos === 0) marcarEstable();
    }
  }

  function dibujarCuadro(ts: number): void {
    reloj.update(ts);
    const dt = Math.min(reloj.getDelta(), 0.1);
    for (let k = animaciones.length - 1; k >= 0; k--) {
      const a = animaciones[k];
      a.t += dt;
      a.f(easeInOut(a.t / a.dur));
      if (a.t >= a.dur) {
        animaciones.splice(k, 1);
        a.fin();
      }
    }
    const verE = mezcla < 1;
    const verM = mezcla > 0;
    const alto = innerHeight * pr;
    if (verE) {
      E.update(dt);
      estadio.update(dt, E.camara, alto);
      if (estadio.sombraSucia) {
        cielo.sol.shadow.needsUpdate = true;
        estadio.sombraSucia = false;
      }
    }
    if (verM) {
      M.update(dt);
      sm.update(dt, M.camara, alto);
    }
    // el estadio se ve mejor con ACES (mas contraste en el cielo); la maqueta con AgX
    const tonoE = () => {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.82;
    };
    const tonoM = () => {
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = 1.05;
    };
    if (verE && verM) {
      tonoE();
      E.render(false);
      tonoM();
      M.render(false);
      disolvencia.render(renderer, E.textura, M.textura, mezcla);
    } else if (verE) {
      tonoE();
      E.render(true);
    } else {
      tonoM();
      M.render(true);
    }
    etiquetas.domElement.style.opacity = String(Math.max(0, mezcla * 2 - 1));
    if (verM) etiquetas.render(sm.escena, M.camara);
    if (!transicion && !navigator.webdriver) calidad(dt);
  }
  requestAnimationFrame(cuadro);
  // el primer cuadro compila los shaders; luego se quita la pantalla de carga
  requestAnimationFrame(() => requestAnimationFrame(() => $('#carga').classList.add('fuera')));
  // ganchos para pruebas automaticas (capturas de la disolvencia)
  const verMezcla = (m: number) => {
    transicion = true;
    mezcla = m;
    E.fijar(cenital(CENITAL_E));
    M.fijar(cenital(CENITAL_M));
  };
  (window as unknown as { __app: unknown }).__app = { irA, estadio, sm, E, M, verMezcla, nivel: PERFILES[nivel0].nombre };
}

// ---------------------------------------------------------------------------- ayudas
function factorBonito(x: number): number {
  if (x <= 1) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const m = x / e;
  const b = m >= 5 ? 5 : m >= 2 ? 2 : 1;
  return Math.min(5000, b * e);
}

function anguloLibre(libros: Libro[], ejes: number[]): number {
  // centro de vano con menos libros encima
  const paso = (2 * Math.PI) / ejes.length;
  let mejor = ejes[0] + paso / 2;
  let menos = Infinity;
  for (let k = 0; k < ejes.length; k++) {
    const a = ejes[k] + paso / 2;
    const cuantos = libros.filter((l) => l.enAro && Math.abs(Math.atan2(Math.sin(l.angulo - a), Math.cos(l.angulo - a))) < paso / 2).length;
    // preferir vanos de frente a la camara del ensayo (x positivo)
    const pref = cuantos * 10 - Math.cos(a) * 0.5 - Math.sin(a) * 0.2;
    if (pref < menos) {
      menos = pref;
      mejor = a;
    }
  }
  return mejor;
}

function posicionMesa(x: number, z: number, Ro: number, l: Libro): THREE.Vector3 {
  let r = Math.hypot(x, z);
  const minR = Ro + 0.05 + Math.max(l.w, l.d) / 2;
  const ang = Math.atan2(z, x);
  if (r < minR) r = minR;
  const m = Math.max(l.w, l.d) / 2 + 0.01;
  const px = THREE.MathUtils.clamp(r * Math.cos(ang), -0.8 + m, 0.8 - m);
  const pz = THREE.MathUtils.clamp(r * Math.sin(ang), -MESA_FONDO / 2 + m, MESA_FONDO / 2 - m);
  return new THREE.Vector3(px, 0, pz);
}

function crearGuia(): { aro: THREE.Mesh; nabe: THREE.Mesh } {
  const mat = () => new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false });
  const aro = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 128).rotateX(Math.PI / 2), mat());
  const nabe = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.003, 8, 64).rotateX(Math.PI / 2), mat());
  aro.visible = nabe.visible = false;
  aro.onBeforeRender = () => {
    const app = (window as unknown as { __app?: { sm: EscenaMaqueta } }).__app;
    if (!app) return;
    const g = app.sm.mm.geom;
    aro.scale.set(g.Ro, 1, g.Ro);
    aro.position.y = g.yo + 0.008;
    nabe.position.y = g.yh - 0.02;
  };
  return { aro, nabe };
}

let temporizadorAviso = 0;
function aviso(texto: string): void {
  const el = $('#aviso');
  el.textContent = texto;
  el.classList.add('visible');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = window.setTimeout(() => el.classList.remove('visible'), 3600);
}

function pedirNumero(x: number, y: number, titulo: string, valor: number, ok: (v: number) => void, esperarSoltar = false): void {
  const caja = document.createElement('div');
  caja.className = 'pedir';
  caja.innerHTML = `<label>${titulo}</label><input inputmode="decimal" value="${fmt(valor, 2)}">`;
  caja.style.left = `${Math.min(x, innerWidth - 200)}px`;
  caja.style.top = `${Math.min(y, innerHeight - 80)}px`;
  document.body.appendChild(caja);
  const inp = caja.querySelector('input')!;
  inp.focus();
  inp.select();
  let hecho = false;
  const fin = (aceptar: boolean) => {
    if (hecho) return;
    hecho = true;
    const v = parseFloat(inp.value.replace(',', '.'));
    caja.remove();
    if (aceptar && isFinite(v)) ok(v);
  };
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') fin(true);
    if (e.key === 'Escape') fin(false);
  });
  // tras una pulsacion larga, al soltar el dedo el navegador mueve el foco: hasta ese momento
  // se ignoran el blur y los toques
  let armado = !esperarSoltar;
  if (esperarSoltar) document.addEventListener('pointerup', () => setTimeout(() => (armado = true), 120), { once: true, capture: true });
  inp.addEventListener('blur', () => {
    if (!armado) {
      setTimeout(() => !hecho && inp.focus(), 0);
      return;
    }
    fin(true);
  });
  // tocar fuera cierra (en iOS el teclado puede no abrirse solo y entonces no hay blur)
  const fuera = (e: PointerEvent) => {
    if (caja.contains(e.target as Node) || !armado) return;
    document.removeEventListener('pointerdown', fuera, true);
    fin(true);
  };
  document.addEventListener('pointerdown', fuera, true);
}

// ---------------------------------------------------------------------------- parametros
const CLAVE_PARAMS = 'rothenbaum.maqueta.v1';

function cargarParams(): ParamsMaqueta {
  try {
    const s = localStorage.getItem(CLAVE_PARAMS);
    if (s) {
      const p = JSON.parse(s) as ParamsMaqueta;
      if (p && p.n === MAQUETA_POR_DEFECTO.n && p.aroExt && p.nailon) return p;
    }
  } catch {
    /* almacenamiento no disponible */
  }
  return clonarParams(MAQUETA_POR_DEFECTO);
}

function guardarParams(p: ParamsMaqueta): void {
  try {
    localStorage.setItem(CLAVE_PARAMS, JSON.stringify(p));
  } catch {
    /* almacenamiento no disponible */
  }
}

/** Aplica una edicion hecha en una cota. Devuelve un mensaje si no es posible. */
function aplicarEdicion(p: ParamsMaqueta, clave: string, v: number | string): string | null {
  if (v === 'alternar') {
    if (clave === 'forma') p.forma = p.forma === 'circular' ? 'poligonal' : 'circular';
    else if (clave === 'nailon.tipo') p.nailon.tipo = p.nailon.tipo === 'monofilamento' ? 'trenzado' : 'monofilamento';
    else if (clave === 'referencia') p.referencia = p.referencia === 'exterior' ? 'eje' : 'exterior';
    return null;
  }
  const x = v as number;
  const rango = (min: number, max: number, u: string) => (x < min || x > max ? `Ese valor está fuera de rango (${fmt(min, 1)} a ${fmt(max, 1)} ${u}).` : null);
  let err: string | null = null;
  switch (clave) {
    case 'aroExt.D':
      err = rango(20, 120, 'cm');
      p.aroExt.D = x / 100;
      break;
    case 'aroInt.D':
      err = rango(8, 100, 'cm');
      p.aroInt.D = x / 100;
      break;
    case 'disco.D':
      err = rango(3, 40, 'cm');
      p.disco.D = x / 100;
      break;
    case 'patas.L':
      err = rango(2, 40, 'cm');
      p.patas.L = x / 100;
      break;
    case 'mastiles.L':
      err = rango(3, 40, 'cm');
      p.mastiles.L = x / 100;
      break;
    case 'aroExt.ancho':
      err = rango(1, 8, 'cm');
      p.aroExt.ancho = x / 100;
      p.aroInt.ancho = x / 100;
      break;
    case 'espesor':
      err = rango(3, 30, 'mm');
      p.aroExt.espesor = p.aroInt.espesor = p.disco.espesor = x / 1000;
      break;
    case 'nailon.d':
      err = rango(0.1, 3, 'mm');
      p.nailon.d = x / 1000;
      break;
    case 'pretensado':
      err = rango(0.5, 50, 'N');
      p.pretensado = x;
      break;
    case 'nailon.E':
      err = rango(0.3, 10, 'GPa');
      p.nailon.E = x * 1e9;
      break;
    case 'disco.desnivel':
      err = rango(0, 20, 'cm');
      p.disco.desnivel = x / 100;
      break;
    default:
      return 'Medida desconocida.';
  }
  if (err) return err;
  // coherencia geometrica
  const holgura = p.aroExt.ancho + p.mastiles.lado + 0.01;
  if (p.aroInt.D > p.aroExt.D - 2 * holgura) return 'El aro interior debe ser bastante más chico que el exterior.';
  if (p.disco.D > p.aroInt.D - 2 * (p.aroInt.ancho + p.mastiles.lado + 0.01)) return 'El disco no cabe dentro del aro interior.';
  if (p.disco.desnivel > p.mastiles.L * 0.9) return 'El disco quedaría por debajo del pie de los mástiles.';
  return null;
}

// ---------------------------------------------------------------------------- fallos graficos
type Motivo = 'sin-webgl' | 'contexto' | 'shader' | 'bucle' | 'negro' | 'arranque';

class FalloGrafico extends Error {
  constructor(readonly motivo: Motivo) {
    super(motivo);
  }
}

function soportaWebGL2(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

let fallando = false;
/** Intenta recargar con menos calidad; si ya no quedan intentos, explica que hacer. */
function fallar(nivel: Nivel, motivo: Motivo): void {
  if (fallando) return;
  fallando = true;
  console.warn(`Problema grafico (${motivo}); nivel de calidad actual: ${PERFILES[nivel].nombre}.`);
  if (motivo === 'sin-webgl') {
    mostrarAyuda(motivo);
    return;
  }
  mostrarCarga(
    motivo === 'contexto'
      ? 'La tarjeta gráfica se reinició. Volviendo a cargar con menos detalle…'
      : 'La escena no se dibujó bien. Volviendo a cargar con menos detalle…',
  );
  // con la pestana oculta el navegador puede soltar la GPU sin que sea culpa de la escena:
  // entonces se recarga con la misma calidad
  const bajar = !(motivo === 'contexto' && document.hidden);
  // pequena pausa para que se lea el mensaje y la GPU termine de reiniciarse
  setTimeout(() => {
    if (!recargarMasLiviano(nivel, bajar)) mostrarAyuda(motivo);
  }, 900);
}

/** Si la GPU se reinicia (sobrecarga, suspension, cambio de GPU) se recarga en un nivel menor. */
function vigilarContexto(renderer: THREE.WebGLRenderer, nivel: Nivel): void {
  const c = renderer.domElement;
  c.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // permite que el navegador devuelva el contexto
    fallar(nivel, 'contexto');
  });
}

function mostrarCarga(texto: string): void {
  const carga = document.querySelector('#carga');
  carga?.classList.remove('fuera');
  const p = document.querySelector('#carga p');
  if (p) p.textContent = texto;
}

function mostrarAyuda(motivo: Motivo): void {
  const carga = document.querySelector('#carga');
  if (!carga) return;
  carga.classList.remove('fuera');
  carga.classList.add('ayuda');
  const titulo = motivo === 'sin-webgl' ? 'Este navegador no tiene WebGL 2 activo' : 'La tarjeta gráfica no pudo dibujar la escena';
  carga.innerHTML = `<div>
    <h2>${titulo}</h2>
    <ol>
      <li>En Chrome o Edge: Configuración, Sistema, activa <b>Usar aceleración de gráficos cuando esté disponible</b> y reinicia el navegador.</li>
      <li>Prueba en una ventana de incógnito: algunas extensiones de privacidad bloquean o alteran WebGL.</li>
      <li>Actualiza el navegador y el controlador de la tarjeta gráfica.</li>
      <li>Abre la página con <b>?calidad=baja</b> al final de la dirección.</li>
    </ol>
    <button type="button">Reintentar</button>
  </div>`;
  carga.querySelector('button')?.addEventListener('click', () => {
    try {
      sessionStorage.removeItem('rothenbaum.fallos');
    } catch {
      /* almacenamiento no disponible */
    }
    location.reload();
  });
}

iniciar().catch((e) => {
  console.error(e);
  if (e instanceof FalloGrafico) mostrarAyuda(e.motivo);
  else fallar(2, 'arranque');
});
