// =====================================================================
//  render.js — desenha o mundo em 3D (Three.js), igual ao Render.java:
//  * resolução baixinha (480 x 270 na qualidade Média) e pixels grandes
//  * cada face tem uma sombra fixa: cima 1.0, baixo 0.55, lados 0.78 e 0.9
//  * a luz do dia escurece tudo; blocos que brilham ficam sempre acesos
//  * neblina da cor do horizonte, céu com sol, lua e estrelas
// =====================================================================
import * as THREE from '../three.module.min.js';
import { B, D, AR, MY, CH, NUM_BLOCOS, IMG_TEX, TEX_COL, TEX_LIN, ICONES, SKINS_PRONTAS, MOD, SUPERFICIE, NETHERMAIN, ORIGIN,
  brilha, forma, ehPorta, ehCama, direcao, ehFolha, liquido, ehBloco, ehFerramenta, tipoFerramenta, modeloDaCriatura, T, D as DADOS } from './dados.js';
import { J, mundo, idx, DIST_OPCOES, QUAL_RES, alturaSol, luzDoDia, OLHOS, SEGUNDA, JL, JA } from './estado.js';

// ---------------------------------------------------------------------
//  As duas telas 3D: o mundo (resolução baixa) e as mãos (resolução cheia)
// ---------------------------------------------------------------------
export const tela3D = document.getElementById('tela3d');
export const telaMaos = document.getElementById('telamaos');
const rd = new THREE.WebGLRenderer({ canvas: tela3D, antialias: false, powerPreference: 'high-performance' });
rd.outputColorSpace = THREE.LinearSRGBColorSpace;     // sem conversão de cores: igual ao Java
rd.setPixelRatio(1);
const rdMaos = new THREE.WebGLRenderer({ canvas: telaMaos, antialias: false, alpha: true });
rdMaos.outputColorSpace = THREE.LinearSRGBColorSpace;
rdMaos.setClearColor(0x000000, 0);

export const cena = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400);
camera.rotation.order = 'YXZ';

// tamanho das telas
export function ajustarTamanho() {
  const w = innerWidth, h = innerHeight;
  let [rw, rh] = QUAL_RES[J.opQual];
  if (!rw) { rw = Math.round(w * Math.min(devicePixelRatio, 1.5)); rh = Math.round(h * Math.min(devicePixelRatio, 1.5)); }
  else { rw = Math.round(rh * w / h); }           // mantém a altura da qualidade escolhida
  rd.setSize(rw, rh, false);
  tela3D.style.width = w + 'px'; tela3D.style.height = h + 'px';
  camera.aspect = w / h; camera.fov = J.opFov; camera.updateProjectionMatrix();
  const dpr = Math.min(devicePixelRatio, 2);
  rdMaos.setPixelRatio(dpr); rdMaos.setSize(w, h, false);
  telaMaos.style.width = w + 'px'; telaMaos.style.height = h + 'px';
  camMaos.aspect = w / h;
  // o Java desenha as mãos com foco 760 numa tela de 720 de altura; aqui a tela virtual escala para caber
  const escala = Math.min(w / JL, h / JA);
  camMaos.fov = 2 * Math.atan((h / 2) / (760 * escala)) * 180 / Math.PI;
  camMaos.updateProjectionMatrix();
}

// ---------------------------------------------------------------------
//  As texturas dos blocos (vieram do Java)
// ---------------------------------------------------------------------
const texBlocos = new THREE.Texture(IMG_TEX);
texBlocos.magFilter = THREE.NearestFilter; texBlocos.minFilter = THREE.NearestFilter;
texBlocos.generateMipmaps = false; texBlocos.flipY = false; texBlocos.needsUpdate = true;
const UW = 1 / TEX_COL, VH = 1 / TEX_LIN, EPS = 0.0008;
function uvDe(b, face) {   // face: 0 lado, 1 cima, 2 baixo
  const k = b * 3 + face;
  return [(k % TEX_COL) * UW, Math.floor(k / TEX_COL) * VH];
}

// O "pintor" dos blocos: textura * sombra da face * luz do dia, e neblina
const U_MUNDO = {
  mapa: { value: texBlocos }, luz: { value: 1 }, corNeblina: { value: new THREE.Color(0xCDE8FF) }, distMax: { value: 64 },
};
const vsBloco = `
attribute float sombra;
varying vec2 vUv; varying float vSombra; varying float vDist;
void main() {
  vUv = uv; vSombra = sombra;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const fsBloco = `
uniform sampler2D mapa; uniform float luz; uniform vec3 corNeblina; uniform float distMax;
varying vec2 vUv; varying float vSombra; varying float vDist;
void main() {
  vec4 t = texture2D(mapa, vUv);
  if (t.a < 0.5) discard;
  float l = vSombra < 0.0 ? 1.0 : vSombra * luz;
  vec3 c = t.rgb * l;
  float n = clamp((vDist - distMax * 0.6) / (distMax * 0.4), 0.0, 1.0);
  gl_FragColor = vec4(mix(c, corNeblina, n), 1.0);
}`;
const matBlocos = new THREE.ShaderMaterial({ uniforms: U_MUNDO, vertexShader: vsBloco, fragmentShader: fsBloco });
const U_AGUA = { luz: U_MUNDO.luz, corNeblina: U_MUNDO.corNeblina, distMax: U_MUNDO.distMax, cor: { value: new THREE.Color(0x2F6FE0) }, magma: { value: 0 } };
const matAgua = new THREE.ShaderMaterial({
  uniforms: U_AGUA, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: vsBloco,
  fragmentShader: `
uniform float luz; uniform vec3 corNeblina; uniform float distMax; uniform vec3 cor;
varying vec2 vUv; varying float vSombra; varying float vDist;
void main() {
  bool quente = vSombra < 0.0;
  vec3 c = quente ? vec3(1.0, 0.45, 0.1) : cor * luz;
  float n = clamp((vDist - distMax * 0.6) / (distMax * 0.4), 0.0, 1.0);
  gl_FragColor = vec4(mix(c, corNeblina, n), quente ? 0.92 : 0.62);
}`,
});

// ---------------------------------------------------------------------
//  Malha de um pedaço: só as faces que dá para ver
// ---------------------------------------------------------------------
// faces: dx, dy, dz, sombra, cantos (sentido anti-horário visto de fora), tipo de textura
const FACES = [
  { n: [1, 0, 0], s: 0.78, c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], s: 0.78, c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], s: 1.0, c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], s: 0.55, c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], s: 0.9, c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], s: 0.9, c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];
const SEE = new Uint8Array(256);   // deixa ver através?
for (let b = 0; b < 256; b++) SEE[b] = (b === AR || ehFolha(b) || b === B.VIDRO || b === B.AGUA || b === B.MAGMA || b === B.CACTO
  || ehPorta(b) || ehCama(b)) ? 1 : 0;
const FORMA = []; for (let b = 0; b < NUM_BLOCOS; b++) FORMA[b] = forma(b);
const BRILHA = new Uint8Array(256); for (let b = 0; b < NUM_BLOCOS; b++) BRILHA[b] = brilha(b) ? 1 : 0;

function construirMalha(dim, cx, cz) {
  const d = dim.pedacos.get(cx + ',' + cz);
  if (!d) return null;
  const viz = {
    xm: dim.pedacos.get((cx - 1) + ',' + cz), xp: dim.pedacos.get((cx + 1) + ',' + cz),
    zm: dim.pedacos.get(cx + ',' + (cz - 1)), zp: dim.pedacos.get(cx + ',' + (cz + 1)),
  };
  const fixa = dim.fixa;
  const vizinho = (x, y, z) => {
    if (y < 0) return B.ROCHA_BASE;
    if (y >= MY) return AR;
    if (x < 0) return viz.xm ? viz.xm[idx(x + CH, y, z)] : (fixa ? AR : B.PEDRA);
    if (x >= CH) return viz.xp ? viz.xp[idx(x - CH, y, z)] : (fixa ? AR : B.PEDRA);
    if (z < 0) return viz.zm ? viz.zm[idx(x, y, z + CH)] : (fixa ? AR : B.PEDRA);
    if (z >= CH) return viz.zp ? viz.zp[idx(x, y, z - CH)] : (fixa ? AR : B.PEDRA);
    return d[idx(x, y, z)];
  };
  const P = [], UV = [], S = [], I = [];
  const PA = [], UA = [], SA = [], IA = [];
  const bx = cx * CH, bz = cz * CH;
  const face4 = (pts, uvs, sombra, liq) => {
    const p = liq ? PA : P, u = liq ? UA : UV, s = liq ? SA : S, ii = liq ? IA : I;
    const base = p.length / 3;
    for (let k = 0; k < 4; k++) { p.push(pts[k][0], pts[k][1], pts[k][2]); u.push(uvs[k][0], uvs[k][1]); s.push(sombra); }
    ii.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let y = 0; y < MY; y++) for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
    const b = d[(y * CH + z) * CH + x];
    if (b === AR) continue;
    const X = bx + x, Z = bz + z;
    if (b === B.AGUA || b === B.MAGMA) {
      // água e magma: só a superfície e os lados que encostam no ar
      const quente = b === B.MAGMA;
      for (let f = 0; f < 6; f++) {
        const F = FACES[f];
        const n = vizinho(x + F.n[0], y + F.n[1], z + F.n[2]);
        if (n === b || (n !== AR && !SEE[n])) continue;
        if (n !== AR && n !== B.VIDRO && !ehFolha(n)) continue;
        const desce = F.n[1] === 1 ? 0.12 : 0;
        face4(F.c.map(c => [X + c[0], y + c[1] - (c[1] === 1 && vizinho(x, y + 1, z) !== b ? desce : 0), Z + c[2]]), [[0, 0], [1, 0], [1, 1], [0, 1]], quente ? -1 : F.s, true);
      }
      continue;
    }
    const fm = FORMA[b];
    const glow = BRILHA[b];
    if (fm) { caixaEspecial(face4, b, X, y, Z, fm, glow); continue; }
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      const n = vizinho(x + F.n[0], y + F.n[1], z + F.n[2]);
      if (n !== AR && !SEE[n]) continue;                         // escondida atrás de um bloco
      if (n === b && !ehFolha(b)) continue;                      // vidro com vidro, etc.
      const tf = F.n[1] > 0 ? 1 : F.n[1] < 0 ? 2 : 0;
      const [u0, v0] = uvDe(b, tf);
      // igual ao Java: nos lados u segue z (faces x) ou x (faces z) e a linha de cima da textura fica em cima;
      // em cima e embaixo u segue x e v segue z
      const uvs = F.c.map(c => {
        const fu = tf === 0 ? (F.n[0] !== 0 ? c[2] : c[0]) : c[0];
        const fv = tf === 0 ? 1 - c[1] : c[2];
        return [u0 + (fu ? UW - EPS : EPS), v0 + (fv ? VH - EPS : EPS)];
      });
      face4(F.c.map(c => [X + c[0], y + c[1], Z + c[2]]), uvs, glow ? -1 : F.s, false);
    }
  }
  const malhas = [];
  if (I.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('sombra', new THREE.Float32BufferAttribute(S, 1));
    g.setIndex(I);
    malhas.push(new THREE.Mesh(g, matBlocos));
  }
  if (IA.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(PA, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UA, 2));
    g.setAttribute('sombra', new THREE.Float32BufferAttribute(SA, 1));
    g.setIndex(IA);
    const m = new THREE.Mesh(g, matAgua); m.renderOrder = 5;
    malhas.push(m);
  }
  return malhas;
}

// Portas e camas: uma caixa menor que o bloco, com a textura cortada no lugar certo
function caixaEspecial(face4, b, X, y, Z, fm, glow) {
  const [x0, y0, z0, x1, y1, z1] = fm;
  const porta = ehPorta(b), cama = ehCama(b);
  const emCima = porta && ehPorta(mundo.atual.pegarSeExiste(X, y - 1, Z));
  for (let f = 0; f < 6; f++) {
    const F = FACES[f];
    let tf = F.n[1] > 0 ? 1 : F.n[1] < 0 ? 2 : 0;
    if (porta) tf = F.n[1] !== 0 ? 2 : emCima ? 1 : 0;
    const [u0, v0] = uvDe(b, tf);
    const pts = F.c.map(c => [X + (c[0] ? x1 : x0), y + (c[1] ? y1 : y0), Z + (c[2] ? z1 : z0)]);
    const uvs = pts.map(p => {
      const lx = p[0] - X, ly = p[1] - y, lz = p[2] - Z;
      let fu, fv;
      if (F.n[1] !== 0) {
        fu = lx; fv = lz;
        if (cama && F.n[1] > 0) {
          let aoLongo, cruzado;
          switch (direcao(b)) {
            case 0: aoLongo = lz; cruzado = lx; break;
            case 1: aoLongo = lx; cruzado = 1 - lz; break;
            case 2: aoLongo = 1 - lz; cruzado = 1 - lx; break;
            default: aoLongo = 1 - lx; cruzado = lz;
          }
          fu = cruzado; fv = 1 - aoLongo;
        }
      } else {
        fu = F.n[0] !== 0 ? lz : lx;
        fv = 1 - ly;
        if (cama) fv = Math.max(fv, 1 - D.Blocos.ALT_CAMA + 0.001);
      }
      return [u0 + Math.min(0.999, Math.max(0.001, fu)) * UW, v0 + Math.min(0.999, Math.max(0.001, fv)) * VH];
    });
    face4(pts, uvs, glow ? -1 : F.s, false);
  }
}

// ---------------------------------------------------------------------
//  Os pedaços na tela
// ---------------------------------------------------------------------
const malhasPedacos = new Map();      // "dim:cx,cz" -> [malhas]
const grupoMundo = new THREE.Group();
cena.add(grupoMundo);

function tirarMalha(k) {
  const ms = malhasPedacos.get(k);
  if (!ms) return;
  for (const m of ms) { grupoMundo.remove(m); m.geometry.dispose(); }
  malhasPedacos.delete(k);
}
export function limparMalhas() { for (const k of [...malhasPedacos.keys()]) tirarMalha(k); }

// Cria os pedaços perto do jogador (os mais perto primeiro) e desenha os que mudaram
export function atualizarPedacos(maxPorQuadro) {
  const dim = mundo.atual;
  if (!dim) return 0;
  const distMax = J.dimAtual === NETHERMAIN ? Math.min(48, DIST_OPCOES[J.opDist]) : DIST_OPCOES[J.opDist];
  const raio = Math.ceil(distMax / CH) + 1;
  const pcx = Math.floor(J.px / CH), pcz = Math.floor(J.pz / CH);
  const pre = J.dimAtual + ':';
  // os que mudaram (blocos colocados/quebrados): na hora
  for (const k of dim.sujos) { if (malhasPedacos.has(pre + k)) { tirarMalha(pre + k); } }
  dim.sujos.clear();
  const fila = [];
  for (let dx = -raio; dx <= raio; dx++) for (let dz = -raio; dz <= raio; dz++) {
    if (dx * dx + dz * dz > (raio + 0.5) * (raio + 0.5)) continue;
    const cx = pcx + dx, cz = pcz + dz;
    if (malhasPedacos.has(pre + cx + ',' + cz)) continue;
    fila.push([dx * dx + dz * dz, cx, cz]);
  }
  fila.sort((a, b) => a[0] - b[0]);
  let feitos = 0;
  for (const [, cx, cz] of fila) {
    if (feitos >= maxPorQuadro) break;
    if (!dim.fixa) {
      // cria os dados do pedaço e dos vizinhos (para saber quais faces aparecem)
      for (const [a, c] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!dim.pedacos.has((cx + a) + ',' + (cz + c))) {
          dim.pedaco(cx + a, cz + c);
          feitos += 0.5;
          // o vizinho já desenhado precisa refazer a borda
          for (const [e, f] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const kk = pre + (cx + a + e) + ',' + (cz + c + f);
            if (malhasPedacos.has(kk) && !(cx + a + e === cx && cz + c + f === cz)) tirarMalha(kk);
          }
        }
      }
    }
    const ms = construirMalha(dim, cx, cz) || [];
    for (const m of ms) grupoMundo.add(m);
    malhasPedacos.set(pre + cx + ',' + cz, ms);
    feitos++;
  }
  // tira os longe e os de outra dimensão
  for (const k of [...malhasPedacos.keys()]) {
    const [d, resto] = k.split(':');
    const [cx, cz] = resto.split(',').map(Number);
    if (Number(d) !== J.dimAtual || Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) > raio + 2) tirarMalha(k);
  }
  dim.esquecerLonge(pcx, pcz, raio + 8);
  return fila.length;
}

// ---------------------------------------------------------------------
//  O CÉU (igual ao corDoCeu do Java)
// ---------------------------------------------------------------------
const U_CEU = {
  baixo: { value: new THREE.Color() }, alto: { value: new THREE.Color() }, sol: { value: new THREE.Vector3() },
  estrelas: { value: 0 }, dim: { value: 0 },
};
const matCeu = new THREE.ShaderMaterial({
  uniforms: U_CEU, side: THREE.BackSide, depthWrite: false, depthTest: false,
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
  fragmentShader: `
uniform vec3 baixo, alto, sol; uniform float estrelas; uniform int dim;
varying vec3 vDir;
float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
void main() {
  vec3 d = normalize(vDir);
  // o Java usa z para a frente; o Three.js usa -z: invertemos para ficar igual
  vec3 j = vec3(d.x, d.y, -d.z);
  vec3 c;
  if (dim == 1) { c = mix(baixo, alto, clamp(j.y * 0.8 + 0.5, 0.0, 1.0)); }
  else if (dim == 2) {
    float pl = j.x * 0.55 + j.y * 0.45 + j.z * 0.70;
    c = mix(baixo, alto, clamp(j.y * 1.2 + 0.4, 0.0, 1.0));
    float neb = ruido(vec2(j.x * 6.0 + 10.0, j.z * 6.0 + j.y * 4.0));
    c = mix(c, vec3(0.753, 0.282, 0.659), max(0.0, neb - 0.55) * 1.4);
    if (h2(floor(vec2(j.x * 400.0, j.z * 400.0 + j.y * 300.0))) > 0.994) c = vec3(1.0);
    float anel = abs(pl - 0.94);
    if (anel < 0.006 && abs(j.y * 0.9 - j.x * 0.3) < 0.9) c = vec3(0.91, 0.847, 0.627);
    if (pl > 0.975) c = mix(vec3(0.227, 0.659, 0.784), vec3(0.659, 0.941, 1.0), min(1.0, (pl - 0.975) * 30.0));
  } else {
    float s = dot(j, sol);
    float h = clamp(j.y * 1.4 + 0.15, 0.0, 1.0);
    c = mix(baixo, alto, h);
    if (estrelas > 0.0 && j.y > 0.05 && h2(floor(vec2(j.x * 400.0, j.z * 400.0 + j.y * 300.0))) > 0.997) c = mix(alto, vec3(1.0), estrelas);
    if (s > 0.9965) c = sol.y > -0.1 ? vec3(1.0, 0.949, 0.659) : mix(baixo, alto, 0.5);
    if (-s > 0.998 && -sol.y > -0.1) c = vec3(0.91, 0.925, 0.949);
  }
  gl_FragColor = vec4(c, 1.0);
}`,
});
const ceu = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), matCeu);
ceu.renderOrder = -10; ceu.frustumCulled = false;
cena.add(ceu);

const corHex = (c, h) => c.setHex(h);
function misturar(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
}
export function coresCeu() {
  if (J.dimAtual === NETHERMAIN) return [0x2E1428, 0x140A1A];
  if (J.dimAtual === ORIGIN) return [0x6A48B0, 0x0A0A28];
  const s = alturaSol();
  const dia = Math.max(0, Math.min(1, (s + 0.1) / 0.4)), por = Math.max(0, Math.min(1, 1 - Math.abs(s) / 0.25));
  return [misturar(misturar(0x1A2040, 0xCDE8FF, dia), 0xF4A06A, por * 0.7), misturar(misturar(0x05070F, 0x5FA8FF, dia), 0x5A5FA8, por * 0.5)];
}

// ---------------------------------------------------------------------
//  MODELOS (criaturas, jogadores, itens no chão): caixas coloridas
// ---------------------------------------------------------------------
const vsModelo = `
attribute vec3 cor; attribute float sombra;
varying vec3 vCor; varying float vSombra; varying vec2 vUv; varying float vDist;
void main() {
  vCor = cor; vSombra = sombra; vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const fsModelo = `
uniform float luz; uniform vec3 corNeblina; uniform float distMax; uniform float piscar; uniform float brilhoBranco;
uniform sampler2D mapa; uniform bool comMapa;
varying vec3 vCor; varying float vSombra; varying vec2 vUv; varying float vDist;
void main() {
  vec3 base = vCor;
  if (comMapa) { vec4 t = texture2D(mapa, vUv); if (t.a < 0.5) discard; base = t.rgb; }
  vec3 c = vSombra < 0.0 ? base : base * vSombra * max(luz, 0.4);
  if (brilhoBranco > 0.0) c = mix(c, vec3(1.0), brilhoBranco);
  if (piscar > 0.0) c = mix(c, vec3(1.0, 0.125, 0.125), 0.5);
  float n = clamp((vDist - distMax * 0.6) / (distMax * 0.4), 0.0, 1.0);
  gl_FragColor = vec4(mix(c, corNeblina, n), 1.0);
}`;
function materialModelo(mapa) {
  return new THREE.ShaderMaterial({
    uniforms: { luz: U_MUNDO.luz, corNeblina: U_MUNDO.corNeblina, distMax: U_MUNDO.distMax, piscar: { value: 0 }, brilhoBranco: { value: 0 },
      mapa: { value: mapa || null }, comMapa: { value: !!mapa } },
    vertexShader: vsModelo, fragmentShader: fsModelo,
  });
}
// Partes que brilham sozinhas (igual ao tracarModelo do Java)
function brilhaSozinho(nome, i) {
  if (nome && (nome.startsWith('VENTO') || nome.startsWith('PART'))) return true;
  switch (nome) {
    case 'FERRUGEM': return i === 6 || i === 7;
    case 'SHIEP': return i === 6 || i === 7 || i === 12;
    case 'BRASINHA': return true;
    case 'ORBINHO': return i < 3;
    case 'LAMPIAO': return i === 1 || i === 2;
    case 'ESCARAVELHO': return (i >= 7 && i <= 9) || i >= 13;
    case 'COGUMELITO': return i >= 3 && i <= 6;
    case 'VIAJANTE': return i >= 5 && i <= 8;
    case 'VIGIA': return i >= 3 && i !== 8;
    case 'CRISTAL_CURADOR': return i >= 1;
    case 'PRIMUS_CABECA': return i === 3 || i === 4;
    case 'BRASA': case 'ORBE': case 'FOGO_ESTELAR': return true;
    case 'GOLEM': return i === 8 || i === 9;
    default: return false;
  }
}
// Geometria de uma caixa com cor e sombra por face
const ORDEM_FACES = [[0, 1, 0.78], [0, -1, 0.78], [1, 1, 1.0], [1, -1, 0.55], [2, 1, 0.9], [2, -1, 0.9]];
function geoCaixa(c, cor, brilho, uvFn) {
  const [x0, y0, z0, x1, y1, z1] = c;
  const r = ((cor >> 16) & 255) / 255, g = ((cor >> 8) & 255) / 255, b = (cor & 255) / 255;
  const P = [], CO = [], S = [], UV = [], I = [];
  for (let f = 0; f < 6; f++) {
    const F = FACES[f];
    const base = P.length / 3;
    for (const k of F.c) {
      const p = [k[0] ? x1 : x0, k[1] ? y1 : y0, k[2] ? z1 : z0];
      P.push(...p); CO.push(r, g, b); S.push(brilho ? -1 : F.s);
      UV.push(...(uvFn ? uvFn(f, p) : [0, 0]));
    }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('cor', new THREE.Float32BufferAttribute(CO, 3));
  geo.setAttribute('sombra', new THREE.Float32BufferAttribute(S, 1));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  geo.setIndex(I);
  return geo;
}
const cacheGeo = new Map();
// Um modelo pronto: grupo com uma malha por caixa (para as pernas balançarem)
export function criarModelo(caixas, nome, mapa, uvFn) {
  const g = new THREE.Group();
  const mat = materialModelo(mapa);
  g.userData.mat = mat;
  g.userData.partes = [];
  caixas.forEach((c, i) => {
    const k = nome + ':' + i + (uvFn ? ':skin' : '');
    let geo = cacheGeo.get(k);
    if (!geo) { geo = geoCaixa(c, c[6] | 0, brilhaSozinho(nome, i), uvFn ? (f, p) => uvFn(i, f, p, c) : null); if (nome) cacheGeo.set(k, geo); }
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    g.add(m);
    g.userData.partes.push(m);
  });
  return g;
}

// ----- skin: o mesmo mapa do Minecraft (64 x 64) -----
const PARTES = DADOS.partesSkin;
function uvSkin(i, f, p, c) {
  // f = face na ordem FACES: +x, -x, +y, -y, +z, -z  -> face da skin: 2 direita, 3 esquerda, 4 cima, 5 baixo, 0 frente, 1 costas
  const pt = PARTES[i];
  const [u, v, w, h, dd] = pt;
  const [mnx, mny, mnz, mxx, mxy, mxz] = c;
  const fx = (mxx - p[0]) / (mxx - mnx), fy = (mxy - p[1]) / (mxy - mny), fz = (p[2] - mnz) / (mxz - mnz);
  let x, y;
  switch (f) {
    case 4: x = u + dd + fx * w; y = v + dd + fy * h; break;                 // frente (+z)
    case 5: x = u + 2 * dd + w + (1 - fx) * w; y = v + dd + fy * h; break;   // costas
    case 0: x = u + fz * dd; y = v + dd + fy * h; break;                     // direita (+x)
    case 1: x = u + dd + w + (1 - fz) * dd; y = v + dd + fy * h; break;      // esquerda
    case 2: x = u + dd + fx * w; y = v + fz * dd; break;                     // cima
    default: x = u + dd + w + fx * w; y = v + fz * dd; break;                // baixo
  }
  return [x / 64, y / 64];
}
const cacheTexSkin = new Map();
export function texturaSkin(img) {
  let t = cacheTexSkin.get(img);
  if (t) return t;
  t = new THREE.Texture(img);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true;
  cacheTexSkin.set(img, t);
  return t;
}
export function criarJogador(skinImg) {
  const caixas = MOD.MODELO_SKIN;
  const g = criarModelo(caixas.slice(0, 6), 'SKIN', texturaSkin(skinImg), uvSkin);
  // camada de fora (com transparência)
  const fora = criarModelo(caixas.slice(6), 'SKIN2', texturaSkin(skinImg), (i, f, p, c) => uvSkin(i + 6, f, p, c));
  fora.userData.partes.forEach(m => { g.add(m); g.userData.partes.push(m); });
  g.userData.matFora = fora.userData.mat;
  g.userData.pernas = MOD.PERNAS_SKIN;
  return g;
}

// ----- textura de um item (ícone) para os itens no chão -----
const cacheTexIcone = new Map();
function texIcone(id) {
  let t = cacheTexIcone.get(id);
  if (t) return t;
  t = new THREE.CanvasTexture(ICONES[id]);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  cacheTexIcone.set(id, t);
  return t;
}
const geoBlocoItem = new Map();
function geoBlocoTextura(id, t) {
  const k = id + ':' + t;
  let g = geoBlocoItem.get(k);
  if (g) return g;
  g = geoCaixa([-t, 0, -t, t, 2 * t, t], 0xFFFFFF, brilha(id), (f, p) => {
    const tf = f === 2 ? 1 : f === 3 ? 2 : 0;
    const [u0, v0] = uvDe(id, tf);
    let fu, fv;
    if (f === 2 || f === 3) { fu = (p[0] + t) / (2 * t); fv = (p[2] + t) / (2 * t); }
    else { fu = (f === 0 || f === 1 ? p[2] + t : p[0] + t) / (2 * t); fv = 1 - p[1] / (2 * t); }
    return [u0 + Math.min(0.999, Math.max(0.001, fu)) * UW, v0 + Math.min(0.999, Math.max(0.001, fv)) * VH];
  });
  geoBlocoItem.set(k, g);
  return g;
}
const matItemBloco = materialModelo(texBlocos);
export function criarItemSolto(id, qt) {
  const g = new THREE.Group();
  if (ehBloco(id)) {
    const m = new THREE.Mesh(geoBlocoTextura(id, 0.13), matItemBloco);
    g.add(m);
    if (qt > 1) { const m2 = new THREE.Mesh(geoBlocoTextura(id, 0.13), matItemBloco); m2.position.set(0.08, 0.05, 0.06); g.add(m2); }
  } else if (ICONES[id]) {
    const mat = new THREE.MeshBasicMaterial({ map: texIcone(id), alphaTest: 0.5, side: THREE.DoubleSide });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), mat);
    p.position.y = 0.2;
    g.add(p);
    g.userData.matIcone = mat;
  }
  return g;
}

// ---------------------------------------------------------------------
//  O CONTORNO do bloco na mira e as RACHADURAS
// ---------------------------------------------------------------------
const contorno = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
  new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.6 }));
contorno.visible = false;
cena.add(contorno);
const texRachaduras = [];
for (let e = 0; e < 10; e++) {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  for (let i = 0; i < 256; i++) if (DADOS.rachadura[i] < e + 1) { g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(i % 16, Math.floor(i / 16), 1, 1); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  texRachaduras.push(t);
}
const matRachadura = new THREE.MeshBasicMaterial({ map: texRachaduras[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
const rachadura = new THREE.Mesh(new THREE.BoxGeometry(1.003, 1.003, 1.003), matRachadura);
rachadura.visible = false;
cena.add(rachadura);

// ---------------------------------------------------------------------
//  AS MÃOS em primeira pessoa (igual ao Maos3D.java)
// ---------------------------------------------------------------------
const cenaMaos = new THREE.Scene();
const camMaos = new THREE.PerspectiveCamera(50, 16 / 9, 0.01, 10);
const U_MAO = { luz: { value: 1 } };
function matMao(mapa, escuro) {
  return new THREE.ShaderMaterial({
    uniforms: { luz: U_MAO.luz, mapa: { value: mapa }, escuro: { value: escuro ? 0.82 : 1 } },
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D mapa; uniform float luz; uniform float escuro; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vec4 t = texture2D(mapa, vUv); if (t.a < 0.5) discard;
        vec3 n = normalize(vN); if (dot(n, vP) > 0.0) n = -n;
        float sol = dot(n, normalize(vec3(-0.35, 0.85, 0.40)));
        float l = (0.62 + 0.38 * max(0.0, sol)) * max(0.45, luz);
        gl_FragColor = vec4(t.rgb * escuro * l, 1.0); }`,
  });
}
// cadeia de {rx, ry, rz, tx, ty, tz} do Java -> grupos encaixados do Three.js
function cadeia(lista, filho) {
  let atual = filho;
  for (const t of lista) {
    const g = new THREE.Group();
    g.rotation.order = 'ZYX';
    g.rotation.set(-t[0], -t[1], t[2]);
    g.position.set(t[3], t[4], -t[5]);
    g.add(atual);
    atual = g;
  }
  return atual;
}
function aplicarCadeia(grupoRaiz, lista) {
  // grupoRaiz foi criado por cadeia(): atualiza as rotações/posições sem recriar
  let g = grupoRaiz;
  for (let i = lista.length - 1; i >= 0; i--) {
    const t = lista[i];
    g.rotation.set(-t[0], -t[1], t[2]);
    g.position.set(t[3], t[4], -t[5]);
    g = g.children[0];
  }
}
// caixa com 6 texturas na ordem do Java: frente(+z), trás(-z), direita(+x), esquerda(-x), cima, baixo
function caixaComTexturas(mn, mx, texs) {
  const g = new THREE.Group();
  const w = mx[0] - mn[0], h = mx[1] - mn[1], d = mx[2] - mn[2];
  const cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2, cz = (mn[2] + mx[2]) / 2;
  // Three.js: z é para trás, então a "frente" do Java (+z) vira -z aqui
  const faces = [
    [texs[0], [w, h], [cx, cy, -(mx[2])], [0, Math.PI, 0]],
    [texs[1], [w, h], [cx, cy, -(mn[2])], [0, 0, 0]],
    [texs[2], [d, h], [mx[0], cy, -cz], [0, Math.PI / 2, 0]],
    [texs[3], [d, h], [mn[0], cy, -cz], [0, -Math.PI / 2, 0]],
    [texs[4], [w, d], [cx, mx[1], -cz], [-Math.PI / 2, 0, 0]],
    [texs[5], [w, d], [cx, mn[1], -cz], [Math.PI / 2, 0, 0]],
  ];
  for (const [t, [a, b], p, r] of faces) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), matMao(t));
    m.position.set(...p); m.rotation.set(...r);
    g.add(m);
  }
  return g;
}
const texCanvas = c => { const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
// as texturas do braço vêm da skin (braço direito + manga), igual ao texturasDoBraco do Java
let bracoSkin = null, bracoTexs = null;
function texturasDoBraco(img) {
  if (img === bracoSkin && bracoTexs) return bracoTexs;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, 64, 64).data;
  const cor = (p, face, a, b) => {
    const [u, v, w, h, d] = PARTES[p];
    let x, y;
    switch (face) {
      case 0: x = u + d + a; y = v + d + b; break;
      case 1: x = u + 2 * d + w + a; y = v + d + b; break;
      case 2: x = u + a; y = v + d + b; break;
      case 3: x = u + d + w + a; y = v + d + b; break;
      case 4: x = u + d + a; y = v + b; break;
      default: x = u + d + w + a; y = v + b;
    }
    const i = (y * 64 + x) * 4;
    return [px[i], px[i + 1], px[i + 2], px[i + 3]];
  };
  const corBraco = (face, a, b) => { const m = cor(10, face, a, b); return m[3] >= 128 ? m : cor(4, face, a, b); };
  const faz = (w, h, f) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const gg = c.getContext('2d'), im = gg.createImageData(w, h);
    for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) { const k = (b * w + a) * 4, v = f(a, b); im.data.set([v[0], v[1], v[2], 255], k); }
    gg.putImageData(im, 0, 0);
    return texCanvas(c);
  };
  // as texturas são desenhadas viradas para quem olha de fora (o Java desenha cada face com o canto 0 em cima à esquerda)
  bracoTexs = [
    faz(4, 4, (a, b) => corBraco(5, a, b)),
    faz(4, 4, (a, b) => corBraco(4, a, b)),
    faz(12, 4, (a, b) => corBraco(2, 3 - b, 11 - a)),
    faz(12, 4, (a, b) => corBraco(3, b, a)),
    faz(4, 12, (a, b) => corBraco(0, 3 - a, b)),
    faz(4, 12, (a, b) => corBraco(1, a, 11 - b)),
  ];
  bracoSkin = img;
  return bracoTexs;
}
const cacheTexBlocoMao = new Map();
function texturasDoBlocoMao(id) {
  let t = cacheTexBlocoMao.get(id);
  if (t) return t;
  const { texturaDoBloco } = DADOS_FUNC;
  const lado = texCanvas(texturaDoBloco(id, 0)), cima = texCanvas(texturaDoBloco(id, 1)), baixo = texCanvas(texturaDoBloco(id, 2));
  t = [lado, lado, lado, lado, cima, baixo];
  cacheTexBlocoMao.set(id, t);
  return t;
}
import * as DADOS_FUNC from './dados.js';
const cacheIconeEscuro = new Map();
function itemComEspessura(id, tam, grossura) {
  const g = new THREE.Group();
  const tex = texIcone(id);
  let escura = cacheIconeEscuro.get(id);
  if (!escura) { escura = tex; cacheIconeEscuro.set(id, escura); }
  for (let k = 0; k < 9; k++) {
    const z = -grossura / 2 + grossura * k / 8;
    const borda = k === 0 || k === 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam), matMao(tex, !borda));
    m.position.z = -z;
    g.add(m);
  }
  return g;
}
let maoMontada = null;       // { chave, raiz, item, escudo }
export function desenharMaos(dados) {
  // dados = { naMao, off, defendendo, soco, pernas, skin, visivel }
  const { naMao, off, defendendo, soco, pernas, skin, visivel } = dados;
  rdMaos.clear();
  if (!visivel) return;
  U_MAO.luz.value = luzDoDia();
  const chave = naMao + ':' + off + ':' + (defendendo ? 1 : 0) + ':' + (skin && skin.src);
  if (!maoMontada || maoMontada.chave !== chave) {
    while (cenaMaos.children.length) cenaMaos.remove(cenaMaos.children[0]);
    maoMontada = { chave };
    const escudoNaMao = naMao === B.ESCUDO, escudoNaOutra = off === B.ESCUDO;
    if (!(escudoNaMao && defendendo)) {
      const braco = caixaComTexturas([-0.11, -0.11, 0], [0.11, 0.11, 0.70], texturasDoBraco(skin));
      maoMontada.braco = cadeia([[-0.46, -0.16, 0.10, 0, 0, 0], [0, 0, 0, 0, 0, 0]], braco);
      cenaMaos.add(maoMontada.braco);
      if (naMao && !escudoNaMao) {
        let obj, lista;
        if (ehBloco(naMao)) {
          obj = caixaComTexturas([-0.13, -0.13, -0.13], [0.13, 0.13, 0.13], texturasDoBlocoMao(naMao));
          lista = [[0, 0.78, 0, 0, 0, 0], [0.32, 0, 0, 0, 0.13, 0.66], [-0.46, -0.16, 0.10, 0, 0, 0], [0, 0, 0, 0, 0, 0]];
        } else if (ICONES[naMao]) {
          const arma = ehFerramenta(naMao), tam = arma ? 0.62 : 0.40;
          obj = itemComEspessura(naMao, tam, arma ? 0.065 : 0.055);
          lista = [[0, 0, 0, tam * 0.30, tam * 0.30, 0], [0, 0, 0, 0, 0, 0], [arma ? -0.15 : -0.2, arma ? -0.40 : -0.45, arma ? 0.55 : 0.15, 0, 0, 0],
            [0, 0, 0, 0, 0.06, 0.66], [-0.46, -0.16, 0.10, 0, 0, 0], [0, 0, 0, 0, 0, 0]];
        }
        if (obj) { maoMontada.item = cadeia(lista, obj); maoMontada.listaItem = lista; cenaMaos.add(maoMontada.item); }
      }
    }
    if (escudoNaMao || escudoNaOutra) {
      const madeira = new THREE.DataTexture(new Uint8Array([140, 100, 56, 255]), 1, 1); madeira.needsUpdate = true;
      const ferro = new THREE.DataTexture(new Uint8Array([168, 168, 176, 255]), 1, 1); ferro.needsUpdate = true;
      const frente = document.createElement('canvas'); frente.width = 12; frente.height = 16;
      const fg = frente.getContext('2d');
      for (let y = 0; y < 16; y++) for (let x = 0; x < 12; x++) {
        const borda = x === 0 || x === 11 || y === 0 || y === 15, miolo = x >= 4 && x <= 7 && y >= 6 && y <= 9;
        fg.fillStyle = '#' + (borda ? 0x9A9AA0 : miolo ? (x === 4 || y === 6 ? 0xD8D8DE : 0xB0B0B8) : (x % 4 === 1 ? 0x6E4E2C : 0x8C6438)).toString(16).padStart(6, '0');
        fg.fillRect(x, y, 1, 1);
      }
      const tf = texCanvas(frente);
      const esc = caixaComTexturas([-0.21, -0.28, -0.03], [0.21, 0.28, 0.03], [madeira, tf, ferro, ferro, ferro, ferro]);
      maoMontada.escudo = cadeia([[0, 0, 0, 0, 0, 0]], esc);
      maoMontada.ladoEscudo = escudoNaMao ? 1 : -1;
      cenaMaos.add(maoMontada.escudo);
    } else if (off) {
      let obj, lista;
      if (ehBloco(off)) { obj = caixaComTexturas([-0.15, -0.15, -0.15], [0.15, 0.15, 0.15], texturasDoBlocoMao(off)); lista = [[0, 0.7, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]]; }
      else if (ICONES[off]) { obj = itemComEspessura(off, 0.45, 0.06); lista = [[0, 0.2, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]]; }
      if (obj) { maoMontada.off = cadeia(lista, obj); maoMontada.listaOff = lista; cenaMaos.add(maoMontada.off); }
    }
  }
  // animação (igual ao Java)
  const golpe = Math.sin(soco * Math.PI), golpe2 = Math.sin(Math.sqrt(soco) * Math.PI);
  const bobX = Math.sin(pernas) * 0.035, bobY = -Math.abs(Math.cos(pernas)) * 0.03;
  const baixa = defendendo ? 0.25 : 0;
  const ombro = [-golpe2 * 0.35, -golpe * 0.6, golpe2 * 0.2, 0.56 + bobX - golpe * 0.30, -0.59 + bobY - baixa + golpe * 0.10, 0.42 + golpe * 0.12];
  if (maoMontada.braco) aplicarCadeia(maoMontada.braco, [[-0.46, -0.16, 0.10, 0, 0, 0], ombro]);
  if (maoMontada.item) { const l = maoMontada.listaItem.slice(); l[l.length - 1] = ombro; aplicarCadeia(maoMontada.item, l); }
  if (maoMontada.escudo) {
    const lado = maoMontada.ladoEscudo;
    const pos = defendendo ? [-0.12, 0.30 * lado, 0.04, 0.24 * lado + bobX, -0.30 + bobY, 0.95] : [-0.15, -0.35 * lado, 0.06 * lado, 0.58 * lado + bobX, -0.56 + bobY, 1.05];
    aplicarCadeia(maoMontada.escudo, [pos]);
  }
  if (maoMontada.off) { const l = maoMontada.listaOff.slice(); l[l.length - 1] = [-0.1, 0.3, 0, -0.62 + bobX, -0.55 + bobY, 1.0]; aplicarCadeia(maoMontada.off, l); }
  rdMaos.render(cenaMaos, camMaos);
}

// ---------------------------------------------------------------------
//  DESENHAR UM QUADRO
// ---------------------------------------------------------------------
export function desenharMundo(cam) {
  const distMax = J.dimAtual === NETHERMAIN ? Math.min(48, DIST_OPCOES[J.opDist]) : DIST_OPCOES[J.opDist];
  const luz = luzDoDia();
  const [baixo, alto] = coresCeu();
  U_MUNDO.luz.value = luz;
  U_MUNDO.distMax.value = distMax;
  U_MUNDO.corNeblina.value.setHex(baixo);
  corHex(U_CEU.baixo.value, baixo); corHex(U_CEU.alto.value, alto);
  const s = alturaSol(), c = Math.cos(2 * Math.PI * J.tempoDia), n = Math.sqrt(c * c + s * s + 0.0625);
  U_CEU.sol.value.set(c / n, s / n, 0.25 / n);
  U_CEU.estrelas.value = J.dimAtual === ORIGIN ? 1 : J.dimAtual === NETHERMAIN ? 0 : Math.max(0, Math.min(1, (-s - 0.05) / 0.25));
  U_CEU.dim.value = J.dimAtual;
  camera.position.set(cam.x, cam.y, cam.z);
  // o Java usa yaw 0 = olhando para +z; o Three.js olha para -z: gira meia volta
  camera.rotation.set(cam.pitch, cam.yaw + Math.PI, 0);
  ceu.position.copy(camera.position);
  camera.far = distMax + 20; camera.updateProjectionMatrix();
  // contorno e rachaduras
  contorno.visible = J.alvoX !== -2147483648 && J.tela !== 6;
  if (contorno.visible) contorno.position.set(J.alvoX + 0.5, J.alvoY + 0.5, J.alvoZ + 0.5);
  rachadura.visible = contorno.visible && J.progresso > 0;
  if (rachadura.visible) {
    rachadura.position.copy(contorno.position);
    matRachadura.map = texRachaduras[Math.min(9, Math.floor(J.progresso * 10))];
  }
  rd.render(cena, camera);
}
export { THREE };
