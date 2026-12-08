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
import { EscenaMaqueta, type Libro } from './scene/maqueta';
import { easeInOut } from './scene/util';
import { construirModeloEstadio } from './structure/modeloEstadio';
import { muNailon } from './structure/geometria';
import { tensionPorFrecuencia } from './theory/teoria';
import { Calculadora } from './solver/cliente';
import { Ensayo } from './ui/ensayo';
import { generarPlantillas } from './plantillas/plantillas';
import { descargar } from './ui/descargar';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

// ---------------------------------------------------------------------------- capitulos
interface Capitulo {
  id: string;
  nombre: string;
  titulo: string;
  texto: string;
  mundo: 'estadio' | 'maqueta';
}

const CAPITULOS: Capitulo[] = [
  {
    id: 'estadio',
    nombre: 'Estadio',
    titulo: 'Am Rothenbaum, Hamburgo',
    texto: 'Una rueda de radios de unos 100 m de diámetro, sin columnas interiores. El techo central de 3.000 m² se recoge en unos 4 minutos.',
    mundo: 'estadio',
  },
  {
    id: 'estructura',
    nombre: 'Estructura',
    titulo: 'Cómo se sostiene',
    texto: 'El anillo exterior trabaja a compresión y los cables a tracción. Pasa el cursor sobre una pieza para ver su fuerza.',
    mundo: 'estadio',
  },
  {
    id: 'maqueta',
    nombre: 'Maqueta',
    titulo: 'La maqueta, a escala 1:233',
    texto: 'Haz clic en una cota para escribir la medida real de tu maqueta. Todo se recalcula al instante.',
    mundo: 'maqueta',
  },
  {
    id: 'ensayo',
    nombre: 'Ensayo',
    titulo: 'Ensayo de carga',
    texto: 'Arrastra libros sobre el aro o pesas al gancho del disco. Escribe en la tabla lo que midas.',
    mundo: 'maqueta',
  },
];

const POSES: Record<string, Pose> = {
  estadio: { pos: new THREE.Vector3(104, 46, 128), obj: new THREE.Vector3(0, 14, 0) },
  estructura: { pos: new THREE.Vector3(-62, 92, 84), obj: new THREE.Vector3(0, 20, 0) },
  maqueta: { pos: new THREE.Vector3(0.44, 0.36, 0.56), obj: new THREE.Vector3(0, 0.085, 0) },
  ensayo: { pos: new THREE.Vector3(0.3, 0.6, 1.12), obj: new THREE.Vector3(0.22, 0.03, 0.12) },
};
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

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  let pr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('#lienzo').appendChild(renderer.domElement);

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
  await paso(0.2);
  const me = construirModeloEstadio();
  const estadio = new Estadio(me);
  escenaE.add(estadio.grupo);
  await paso(0.55);
  const E = new Mundo(renderer, escenaE, { fov: 38, near: 0.5, far: 6000, radioAO: 2.5, bloom: 0.05, minDist: 25, maxDist: 700 });
  E.controles.maxPolarAngle = Math.PI * 0.47;
  void cielo;

  // maqueta
  let params = cargarParams();
  const sm = new EscenaMaqueta(renderer);
  sm.construir(params);
  for (const l of sm.libros) l.grupo.userData.mesa0 = l.mesa.clone();
  await paso(0.75);
  const M = new Mundo(renderer, sm.escena, { fov: 35, near: 0.005, far: 30, radioAO: 0.012, bloom: 0.08, minDist: 0.12, maxDist: 2.4 });
  M.controles.maxPolarAngle = Math.PI * 0.48;
  M.fijar(POSES.maqueta);
  M.ao.enabled = true;
  E.ao.enabled = false; // el estadio ya tiene sombras; la AO a esa escala cuesta mucho
  await paso(0.85);

  const disolvencia = new Disolvencia();
  const ensayo = new Ensayo($('#tarjeta'));

  // ------------------------------------------------------------------ estado
  let cap = 0;
  let mezcla = 0; // 0: estadio, 1: maqueta
  let transicion = false;
  let pendiente: number | null = null;
  let exagerar = true;
  let maxEnsayo = { T: 0, N: 0 };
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
    maxEnsayo = { T: Math.max(0, ...r.T), N: Math.max(0, ...sm.mm.idx.vigasAroExt.map((v) => -r.N[v])) };
    ensayo.mostrar(sm.claveCarga(), r.magnitudes, r.avisos, sm.factor, exagerar);
    actualizarLeyenda();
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
    $('#titulo h1').textContent = c.titulo;
    $('#titulo p').textContent = c.texto;
    $('#titulo').classList.remove('entra');
    void $('#titulo').offsetWidth;
    $('#titulo').classList.add('entra');
    estadio.objetivoRayosX = c.id === 'estructura' ? 1 : 0;
    sm.objetivoModoFuerzas = c.id === 'ensayo' ? 1 : 0;
    sm.etiquetas.visible = c.id === 'maqueta';
    E.controles.autoRotate = c.id === 'estadio';
    E.controles.autoRotateSpeed = 0.25;
    actualizarLeyenda();
    if (location.hash !== `#${c.id}`) history.replaceState(null, '', `#${c.id}`);
  }

  function actualizarLeyenda(): void {
    const c = CAPITULOS[cap];
    const ley = $('#leyenda');
    if (c.id === 'estructura') {
      const m = estadio.maximos();
      ley.querySelector('.izq')!.textContent = `compresión ${fmt(m.N / 1000, 0)} kN`;
      ley.querySelector('.der')!.textContent = `tracción ${fmt(m.T / 1000, 0)} kN`;
    } else if (c.id === 'ensayo') {
      ley.querySelector('.izq')!.textContent = `compresión ${fmt(maxEnsayo.N, 1)} N`;
      ley.querySelector('.der')!.textContent = `tracción ${fmt(maxEnsayo.T, 1)} N`;
    }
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
      await w.volar(POSES[a.id], 2.2);
      w.controles.enabled = true;
    } else if (a.mundo === 'maqueta') {
      E.controles.enabled = false;
      E.controles.autoRotate = false;
      await E.volar(CENITAL_E, 1.6);
      M.fijar(CENITAL_M);
      await animar(1.3, (s) => (mezcla = s));
      await M.volar(POSES[a.id], 2.0);
      M.controles.enabled = true;
    } else {
      M.controles.enabled = false;
      await M.volar(CENITAL_M, 1.6);
      E.fijar(CENITAL_E);
      await animar(1.3, (s) => (mezcla = 1 - s));
      await E.volar(POSES[a.id], 2.0);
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
  type Arrastre = { tipo: 'libro'; libro: Libro; x0: number; y0: number; movido: boolean } | { tipo: 'disco'; i: number; x0: number; y0: number; movido: boolean };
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
  lienzo.addEventListener('pointerdown', (e) => {
    if (transicion || CAPITULOS[cap].id !== 'ensayo' || e.button !== 0) return;
    const a = cargaBajo(e);
    if (!a) return;
    arrastre = a;
    M.controles.enabled = false;
    lienzo.setPointerCapture(e.pointerId);
    document.body.classList.add('arrastrando');
  });

  lienzo.addEventListener('pointermove', (e) => {
    if (arrastre) {
      if (!arrastre.movido && Math.hypot(e.clientX - arrastre.x0, e.clientY - arrastre.y0) < 5) return;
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
    if (transicion || e.buttons) return;
    // tooltip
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
          info = { nombre: `Libro de ${fmt(l.masa, 2)} kg`, valor: l.enAro ? 'sobre el aro, apoyado en un taco 2x2' : 'arrástralo al aro o haz clic', formula: 'doble clic para cambiar su masa' };
        } else {
          const d = sm.discos[carga.i];
          info = { nombre: 'Pesa ranurada de 100 g', valor: d.enGancho ? 'colgada del disco (clic para quitar)' : 'clic o arrástrala al gancho', formula: 'gancho de 50 g incluido en la carga' };
        }
      } else {
        lienzo.style.cursor = '';
        rayo(e, M.camara);
        info = sm.elegir(M.camara, e.clientX, e.clientY, innerWidth, innerHeight, ray);
      }
    }
    if (info) mostrarTip(e.clientX, e.clientY, `<b>${info.nombre}</b><span>${info.valor}</span><small>${info.formula}</small>`);
    else ocultarTip();
  });

  lienzo.addEventListener('pointerup', () => {
    if (!arrastre) return;
    const a = arrastre;
    arrastre = null;
    document.body.classList.remove('arrastrando');
    guia.aro.visible = false;
    guia.nabe.visible = false;
    M.controles.enabled = true;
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
    const l = a.libro;
    pedirNumero(e.clientX, e.clientY, 'Masa del libro (kg)', l.masa, (v) => {
      if (v > 0 && v < 20) {
        l.masa = v;
        void recalcular();
      }
    });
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
  }
  window.addEventListener('resize', redimensionar);
  let tiempos: number[] = [];
  let nivel = 0;
  function calidad(dt: number): void {
    tiempos.push(dt);
    if (tiempos.length < 120) return;
    const med = tiempos.sort((a, b) => a - b)[60];
    tiempos = [];
    if (med > 1 / 38 && nivel < 4) {
      nivel++;
      if (nivel === 1 && M.ao.enabled) M.ao.enabled = false;
      else if (pr > 1) {
        pr = Math.max(1, pr - 0.35);
        redimensionar();
      } else {
        E.bloom.enabled = false;
        M.bloom.enabled = false;
      }
    }
  }

  // ------------------------------------------------------------------ inicio
  const inicial = Math.max(0, CAPITULOS.findIndex((c) => `#${c.id}` === location.hash));
  cap = inicial;
  actualizarUI();
  if (CAPITULOS[cap].mundo === 'maqueta') {
    mezcla = 1;
    M.fijar(POSES[CAPITULOS[cap].id]);
    M.controles.enabled = true;
    E.fijar(POSES.estadio);
  } else {
    E.fijar(ENTRADA);
    transicion = true;
    void E.volar(POSES[CAPITULOS[cap].id], 4.5).then(() => {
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

  function cuadro(ts: number): void {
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
    requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(cuadro);
  // el primer cuadro compila los shaders; luego se quita la pantalla de carga
  requestAnimationFrame(() => requestAnimationFrame(() => $('#carga').classList.add('fuera')));
  // ganchos para pruebas automaticas (capturas de la disolvencia)
  const verMezcla = (m: number) => {
    transicion = true;
    mezcla = m;
    E.fijar(CENITAL_E);
    M.fijar(CENITAL_M);
  };
  (window as unknown as { __app: unknown }).__app = { irA, estadio, sm, E, M, verMezcla };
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
  const px = THREE.MathUtils.clamp(r * Math.cos(ang), -0.8 + l.d / 2, 0.8 - l.d / 2);
  const pz = THREE.MathUtils.clamp(r * Math.sin(ang), -0.5 + l.w / 2, 0.5 - l.w / 2);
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

function pedirNumero(x: number, y: number, titulo: string, valor: number, ok: (v: number) => void): void {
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
  inp.addEventListener('blur', () => fin(true));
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

iniciar().catch((e) => {
  console.error(e);
  const c = document.querySelector('#carga p');
  if (c) c.textContent = 'No se pudo iniciar WebGL en este navegador.';
});
