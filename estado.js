// =====================================================================
//  estado.js — TUDO o que o jogo lembra (igual ao Estado.java)
//  e o acesso aos blocos do mundo nas 3 dimensões.
// =====================================================================
import { B, AR, MY, CH, MX, MZ, SUPERFICIE, NETHERMAIN, ORIGIN, solido, forma, C } from './dados.js';
import { Gerador, gerarNethermain, gerarOrigin } from './gerador.js';

export const JL = 1280, JA = 720;
export const LARG = 0.3, ALT = 1.8, OLHOS = 1.6;
export const SEGUNDA = 36;
export const SEM_ALVO = -2147483648;
export const DIST_OPCOES = C.DIST_OPCOES;              // 32, 48, 64, 96, 128
export const QUAL_RES = [[320, 180], [480, 270], [640, 360], [960, 540], [0, 0]];
export const QUAL_NOMES = ['Baixa', 'Média', 'Alta', 'Muito alta', 'Tela cheia'];

// Telas
export const T_MENU = 0, T_JOGO = 3, T_PAUSA = 4, T_MORTE = 6, T_INVENTARIO = 7, T_CHAT = 9, T_OPCOES = 2, T_CONECTANDO = 14, T_ALDEAO = 20;
export const EST_INVENTARIO = 0, EST_BANCADA = 1, EST_FORNALHA = 2, EST_BAU = 3, EST_ALTAR = 4;

export const J = {
  // tela e opções
  tela: T_MENU, tempo: 0, fps: 0,
  opDist: 2, opQual: 1, opFov: 70, opSens: 3, opMostrarFps: true,
  mostrarDebug: false, mostrarCoords: false, camModo: 0,
  mouseX: 0, mouseY: 0, mousePreso: false, teclas: {}, botaoEsq: false, botaoDir: false, cliqueNovo: false,
  aviso: '', avisoTempo: 0, dicaTela: '',
  // jogador
  nomeJogador: 'Jogador', minhaSkin: null, skinIndice: 0, id: 0,
  px: 0.5, py: 40, pz: 0.5, vx: 0, vy: 0, vz: 0, empX: 0, empZ: 0, yaw: 0, pitch: 0,
  noChao: false, voando: false, alturaQueda: 40, pernas: 0, soco: 0, socouRede: false,
  vida: 20, energia: 20, cansaco: 0, regen: 0, fomeDano: 0, magmaTimer: 0, espinho: 0,
  danoPiscar: 0, flashBranco: 0, tremor: 0, invencivel: 0, escudoDesativado: 0, fogo: 0, fogoTick: 0,
  xpNivel: 0, xpPontos: 0, xpAviso: '', xpTexto: 0,
  modo: 0, dificuldade: 2, manterItens: false, sprintBloqueado: false,
  golpeTexto: '', golpeTempo: 0, recarga: 1, esperaAcao: 0, progresso: 0, pilhagemAtual: 0,
  dormindo: false, dormirTempo: 0, temCama: false, camaX: 0, camaY: 0, camaZ: 0,
  spawnX: 0.5, spawnY: 40, spawnZ: 0.5,
  // inventário (36 = segunda mão)
  inv: new Array(37).fill(0), qt: new Array(37).fill(0), dur: new Array(37).fill(0), ench: new Array(37).fill(0),
  slot: 0, mao: 0, maoQt: 0, maoDur: 0, maoEnch: 0,
  estacao: 0, gradeFab: Array.from({ length: 9 }, () => [0, 0, 0, 0]), altarS: [[0, 0, 0, 0], [0, 0, 0, 0]],
  livroAberto: false, livroPagina: 0, abaCriativo: 0,
  recAberto: null, recX: 0, recY: 0, recZ: 0, recBloco: 0, recipientes: new Map(),
  // mira
  alvoX: SEM_ALVO, alvoY: 0, alvoZ: 0, alvoNX: 0, alvoNY: 0, alvoNZ: 0, alvoCriatura: null, alvoOutro: null,
  // mundo
  semente: 0, tempoDia: 0.04, cicloDia: true, dimAtual: SUPERFICIE,
  criaturas: [], flechas: [], itensSoltos: [], cargas: [], particulas: [],
  timerSpawn: 0, timerVigias: 0, timerChefe: 0, dragaoDerrotado: false, primusSendoCurado: false,
  vilasPovoadas: new Set(),
  // multijogador
  online: false, outros: new Map(), pvpServidor: true,
  chatLinhas: [], chatTexto: '', chatHistorico: [],
  biomaAtual: -1,
};

// Os comandos de cada tecla (igual ao Java, mas com os nomes do navegador)
export const tecla = codigo => !!J.teclas[codigo];
export const shift = () => tecla('ShiftLeft') || tecla('ShiftRight');
export const ctrl = () => tecla('ControlLeft') || tecla('ControlRight');

// =====================================================================
//  O MUNDO: 3 dimensões, cada uma guardada em pedaços de 16 x 64 x 16
// =====================================================================
export const idx = (lx, y, lz) => (y * CH + lz) * CH + lx;

export class Dimensao {
  constructor(num, semente) {
    this.num = num;
    this.pedacos = new Map();
    this.mudancas = new Map();       // "x,y,z" -> bloco (o que os jogadores mudaram)
    this.sujos = new Set();          // pedaços que precisam ser redesenhados
    this.fixa = num !== SUPERFICIE;
    if (num === SUPERFICIE) this.gerador = new Gerador(semente);
    else {
      const m = num === NETHERMAIN ? gerarNethermain(semente * 31 + 7919) : gerarOrigin(semente * 31 + 2 * 7919);
      for (let cx = 0; cx < MX / CH; cx++) for (let cz = 0; cz < MZ / CH; cz++) {
        const p = new Uint8Array(CH * CH * MY);
        for (let y = 0; y < MY; y++) for (let lz = 0; lz < CH; lz++) for (let lx = 0; lx < CH; lx++)
          p[idx(lx, y, lz)] = m[(y * MZ + cz * CH + lz) * MX + cx * CH + lx];
        this.pedacos.set(cx + ',' + cz, p);
      }
    }
  }
  chave(cx, cz) { return cx + ',' + cz; }
  // Pega o pedaço (cria se ainda não existe e se puder)
  pedaco(cx, cz, criar = true) {
    const k = cx + ',' + cz;
    let p = this.pedacos.get(k);
    if (p || this.fixa || !criar) return p || null;
    p = this.gerador.gerarPedaco(cx, cz);
    // aplica o que já foi mudado neste pedaço
    const lista = this.mudancasPorPedaco?.get(k);
    if (lista) for (const [i, b] of lista) p[i] = b;
    this.pedacos.set(k, p);
    return p;
  }
  pegar(x, y, z) {
    if (y < 0 || y >= MY) return AR;
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    const p = this.pedaco(cx, cz, !this.fixa);
    return p ? p[idx(x - cx * CH, y, z - cz * CH)] : AR;
  }
  // Só lê o que já existe (não cria pedaços novos: para o desenho e para as criaturas)
  pegarSeExiste(x, y, z) {
    if (y < 0 || y >= MY) return AR;
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    const p = this.pedacos.get(cx + ',' + cz);
    return p ? p[idx(x - cx * CH, y, z - cz * CH)] : AR;
  }
  por(x, y, z, b) {
    if (y < 0 || y >= MY) return;
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH), k = cx + ',' + cz;
    const i = idx(x - cx * CH, y, z - cz * CH);
    // lembra a mudança (para quando o pedaço for criado de novo)
    if (!this.mudancasPorPedaco) this.mudancasPorPedaco = new Map();
    let lista = this.mudancasPorPedaco.get(k);
    if (!lista) { lista = new Map(); this.mudancasPorPedaco.set(k, lista); }
    lista.set(i, b);
    const p = this.pedaco(cx, cz, !this.fixa);
    if (!p) return;
    p[i] = b;
    this.sujos.add(k);
    const lx = x - cx * CH, lz = z - cz * CH;
    if (lx === 0) this.sujos.add((cx - 1) + ',' + cz);
    if (lx === CH - 1) this.sujos.add((cx + 1) + ',' + cz);
    if (lz === 0) this.sujos.add(cx + ',' + (cz - 1));
    if (lz === CH - 1) this.sujos.add(cx + ',' + (cz + 1));
  }
  // Esquece pedaços longe (o que foi mudado continua guardado em mudancasPorPedaco)
  esquecerLonge(pcx, pcz, raio) {
    if (this.fixa) return;
    for (const k of this.pedacos.keys()) {
      const [cx, cz] = k.split(',').map(Number);
      if (Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) > raio) this.pedacos.delete(k);
    }
  }
}

export const mundo = { dims: [], atual: null };

export function criarMundo(semente) {
  J.semente = semente;
  mundo.dims = [new Dimensao(SUPERFICIE, semente), null, null];
  mundo.atual = mundo.dims[0];
  J.dimAtual = SUPERFICIE;
}
export function dimensao(n) {
  if (!mundo.dims[n]) mundo.dims[n] = new Dimensao(n, J.semente);
  return mundo.dims[n];
}

export const pegar = (x, y, z) => mundo.atual.pegar(Math.floor(x), Math.floor(y), Math.floor(z));
export const L0 = () => J.dimAtual === SUPERFICIE ? -15000000 : 0;
export const L1 = () => J.dimAtual === SUPERFICIE ? 15000000 : MX;

export function topo(x, z) {
  for (let y = MY - 1; y >= 0; y--) if (solido(pegar(x, y, z))) return y;
  return 0;
}

// Encosta em algum bloco sólido? (caixa de largura 2l e altura a, com os pés em y)
export function colideCaixa(x, y, z, l, a) {
  const x1 = Math.floor(x - l), x2 = Math.floor(x + l), y1 = Math.floor(y), y2 = Math.floor(y + a), z1 = Math.floor(z - l), z2 = Math.floor(z + l);
  for (let i = x1; i <= x2; i++) for (let j = y1; j <= y2; j++) for (let k = z1; k <= z2; k++) {
    const b = pegar(i, j, k);
    if (!solido(b)) continue;
    const fm = forma(b);
    if (!fm) return true;
    if (x + l > i + fm[0] && x - l < i + fm[3] && y + a > j + fm[1] && y < j + fm[4] && z + l > k + fm[2] && z - l < k + fm[5]) return true;
  }
  return false;
}
export const colide = () => colideCaixa(J.px, J.py, J.pz, LARG, ALT);

export const alturaSol = () => Math.sin(2 * Math.PI * J.tempoDia);
export const ehNoite = () => alturaSol() < -0.08;
export function luzDoDia() {
  if (J.dimAtual === NETHERMAIN) return 0.6;
  if (J.dimAtual === ORIGIN) return 0.9;
  const s = alturaSol();
  return 0.28 + 0.72 * Math.max(0, Math.min(1, (s + 0.15) / 0.45));
}
export const dentroDoMundo = () => J.tela !== T_MENU && J.tela !== T_CONECTANDO && mundo.atual !== null;

export function avisar(t) { J.aviso = t; J.avisoTempo = 2.5; }
export const rnd = Math.random;
export const rndInt = n => Math.floor(Math.random() * n);
