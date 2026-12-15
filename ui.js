// =====================================================================
//  ui.js — tudo o que é desenhado por cima do 3D (Desenho.java, TelaInventario.java,
//  Altar.java e Chat.java): barra de itens, corações, raios de energia, XP,
//  inventário, bancada, fornalha, baú, altar, criativo, chat, menus e
//  (novo!) a tela de trocas com os aldeões.
//  As coordenadas são as do Java: uma tela de 1280 x 720.
// =====================================================================
import {
  B, T, E, AR, NOMES, ICONES, RECEITAS, SKINS_PRONTAS, D, MAX_ID, ABAS, ITENS_ABA, ICONE_ABA, TODOS_OS_BLOCOS, TODOS_OS_ITENS,
  maxPilha, durabilidadeMax, temDurabilidade, ehFerramenta, danoArma, tempoRecarga, ehComida, ehBloco, ehPorta, ehCama,
  tempoQueima, receitaFornalha, TEMPO_FORNALHA, listaEnc, temAlgumEnc, descricaoEnc, nivelEnc, comEnc, sortearEnc, dicaEnc, encPorNome,
  ehPerigosa, normalizar, NOMES_MODO, NOMES_DIM, VERSAO, SOBREVIVENCIA, CRIATIVO, AVENTURA, ESPECTADOR, SUPERFICIE, NETHERMAIN, ORIGIN,
  ehOvo, OVOS, C,
} from './dados.js';
import {
  J, JL, JA, SEGUNDA, T_MENU, T_JOGO, T_PAUSA, T_MORTE, T_INVENTARIO, T_CHAT, T_OPCOES, T_CONECTANDO, T_ALDEAO,
  EST_INVENTARIO, EST_BANCADA, EST_FORNALHA, EST_BAU, EST_ALTAR, avisar, ehNoite, alturaSol, mundo, pegar, topo, QUAL_NOMES, DIST_OPCOES,
  dentroDoMundo, rnd, rndInt, shift, dimensao,
} from './estado.js';
import * as jogo from './jogo.js';
import { contar, remover, adicionar, soltarItem, progressoXp, carga, recipienteMudou, criaturaEm } from './jogo.js';
import { chefe, cristaisVivos, primusPousado, criarCriatura } from './criaturas.js';
import { rede } from './rede.js';
import { camera, ajustarTamanho, THREE } from './render.js';
import { NOMES_BIOMA, CORES_BIOMA } from './gerador.js';

export const telaUI = document.getElementById('telaui');
const g = telaUI.getContext('2d');
let escala = 1, ox = 0, oy = 0;
export function ajustarUI() {
  const dpr = Math.min(devicePixelRatio, 2);
  telaUI.width = Math.round(innerWidth * dpr); telaUI.height = Math.round(innerHeight * dpr);
  telaUI.style.width = innerWidth + 'px'; telaUI.style.height = innerHeight + 'px';
  escala = Math.min(innerWidth / JL, innerHeight / JA);
  ox = (innerWidth - JL * escala) / 2; oy = (innerHeight - JA * escala) / 2;
  g.setTransform(escala * dpr, 0, 0, escala * dpr, ox * dpr, oy * dpr);
  g.imageSmoothingEnabled = false;
}
export const paraVirtual = (cx, cy) => [(cx - ox) / escala, (cy - oy) / escala];

// ---------------------------------------------------------------------
//  Desenho básico (igual ao Java)
// ---------------------------------------------------------------------
const FONTE = '"Courier New", "DejaVu Sans Mono", monospace';
const rgb = (r, gg, b, a = 255) => `rgba(${r},${gg},${b},${a / 255})`;
const hex = c => '#' + (c & 0xFFFFFF).toString(16).padStart(6, '0');
function cor(c) { return c; }
export function texto(s, x, y, tam, c, alinhar = 0, alfa = 1) {
  g.font = `bold ${tam}px ${FONTE}`;
  const w = g.measureText(s).width;
  const xx = alinhar === 1 ? x - w / 2 : alinhar === 2 ? x - w : x;
  g.globalAlpha = Math.min(200 / 255, alfa);
  g.fillStyle = '#000'; g.fillText(s, xx + 2, y + 2);
  g.globalAlpha = alfa;
  g.fillStyle = c; g.fillText(s, xx, y);
  g.globalAlpha = 1;
  return w;
}
const larguraTexto = (s, tam) => { g.font = `bold ${tam}px ${FONTE}`; return g.measureText(s).width; };
function ret(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function moldura(x, y, w, h, c, esp = 1) { g.strokeStyle = c; g.lineWidth = esp; g.strokeRect(x + esp / 2, y + esp / 2, w - esp, h - esp); }
function escurecerFundo(a) { ret(-ox / escala, -oy / escala, innerWidth / escala, innerHeight / escala, rgb(0, 0, 0, a)); }
function titulo(s, y) { texto(s, JL / 2, y, 30, '#fff', 1); }
function icone(id, x, y, tam) { if (ICONES[id]) g.drawImage(ICONES[id], x, y, tam, tam); }
export function desenharSlot(x, y, tam, id, n, d, mostrarQtd) {
  if (!id) return;
  const m = Math.floor(tam / 10);
  icone(id, x + m, y + m, tam - 2 * m);
  if (mostrarQtd && n > 1) texto('' + n, x + tam - 3, y + tam - 4, 15, '#fff', 2);
  if (temDurabilidade(id) && d < durabilidadeMax(id)) {
    const frac = d / durabilidadeMax(id);
    ret(x + 5, y + tam - 7, tam - 10, 3, '#000');
    ret(x + 5, y + tam - 7, Math.floor((tam - 10) * frac), 2, rgb(Math.floor(255 * (1 - frac)), Math.floor(255 * frac), 40));
  }
}
function brilhoEncanto(x, y, tam) {
  const a = 0.45 + 0.35 * Math.sin(J.tempo * 4);
  g.strokeStyle = `rgba(191,115,255,${a})`; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, tam - 8, tam - 8);
}
function desenharCoracao(x, y, cheio) {
  const f = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  for (let l = 0; l < f.length; l++) for (let c = 0; c < 7; c++) if (f[l][c] === 'X') {
    const preenche = cheio === 2 || (cheio === 1 && c < 4);
    ret(x + c * 3, y + l * 3, 3, 3, preenche ? (l === 1 && c === 1 ? '#ffaaaa' : '#dc1e28') : '#281414');
  }
}
function desenharRaio(x, y, cheio) {
  const f = ['...XX', '..XX.', '.XXXX', 'XXXX.', '..XX.', '.XX..', 'XX...'];
  for (let l = 0; l < f.length; l++) for (let c = 0; c < 5; c++) if (f[l][c] === 'X') {
    const preenche = cheio === 2 || (cheio === 1 && l >= 3);
    ret(x + c * 3, y + l * 3 - 2, 3, 3, preenche ? '#ffd728' : '#32280a');
  }
}
function painel(x, y, w, h) {
  ret(x, y, w, h, rgb(198, 198, 198));
  ret(x, y, w, 3, '#fff'); ret(x, y, 3, h, '#fff');
  ret(x, y + h - 3, w, 3, rgb(85, 85, 85)); ret(x + w - 3, y, 3, h, rgb(85, 85, 85));
}
function dicaFlutuante(linhas) {
  let w = 0; for (const s of linhas) w = Math.max(w, larguraTexto(s, 15));
  const x = Math.min(J.mouseX + 16, JL - w - 24), y = J.mouseY - 10 - linhas.length * 18;
  ret(x, y, w + 16, linhas.length * 18 + 10, rgb(20, 0, 30, 235));
  moldura(x, y, w + 17, linhas.length * 18 + 11, rgb(90, 40, 160));
  linhas.forEach((s, i) => texto(s, x + 8, y + 20 + i * 18, 15, i === 0 ? '#fff' : rgb(200, 200, 200)));
}

// ---------------------------------------------------------------------
//  BOTÕES (igual ao Botao do Java)
// ---------------------------------------------------------------------
let botoes = [];
function botao(x, y, w, rotulo, acao, h = 40, ativo = () => true) { botoes.push({ x, y, w, h, rotulo, acao, ativo }); }
function desenharBotoes() {
  for (const b of botoes) {
    const ativo = b.ativo(), em = ativo && J.mouseX >= b.x && J.mouseX < b.x + b.w && J.mouseY >= b.y && J.mouseY < b.y + b.h;
    ret(b.x, b.y, b.w, b.h, '#000');
    ret(b.x + 2, b.y + 2, b.w - 4, b.h - 4, !ativo ? rgb(60, 60, 60) : em ? rgb(120, 135, 200) : rgb(115, 115, 115));
    const cl = !ativo ? rgb(80, 80, 80) : em ? rgb(170, 185, 245) : rgb(170, 170, 170);
    ret(b.x + 2, b.y + 2, b.w - 4, 3, cl); ret(b.x + 2, b.y + 2, 3, b.h - 4, cl);
    const ce = !ativo ? rgb(45, 45, 45) : em ? rgb(70, 80, 140) : rgb(75, 75, 75);
    ret(b.x + 2, b.y + b.h - 5, b.w - 4, 3, ce); ret(b.x + b.w - 5, b.y + 2, 3, b.h - 4, ce);
    texto(typeof b.rotulo === 'function' ? b.rotulo() : b.rotulo, b.x + b.w / 2, b.y + b.h / 2 + 7, 18, !ativo ? rgb(150, 150, 150) : em ? rgb(255, 255, 160) : '#fff', 1);
  }
}
function cliqueBotoes(mx, my) {
  for (const b of botoes) if (b.ativo() && mx >= b.x && mx < b.x + b.w && my >= b.y && my < b.y + b.h) { b.acao(); return true; }
  return false;
}

// ---------------------------------------------------------------------
//  TELAS
// ---------------------------------------------------------------------
export function abrirTela(nova) {
  J.tela = nova;
  botoes = [];
  const cx = JL / 2;
  if (nova !== T_JOGO) soltarMouse();
  switch (nova) {
    case T_PAUSA:
      botao(cx - 200, 220, 400, 'Voltar ao jogo', () => { abrirTela(T_JOGO); prenderMouse(); });
      botao(cx - 200, 270, 400, 'Opções', () => abrirTela(T_OPCOES));
      botao(cx - 200, 320, 400, () => 'Câmera: ' + (J.camModo === 0 ? '1ª pessoa' : J.camModo === 1 ? '3ª pessoa (atrás)' : '3ª pessoa (de frente)'), () => { J.camModo = (J.camModo + 1) % 3; });
      botao(cx - 200, 370, 400, () => 'Modo: ' + NOMES_MODO[J.modo], () => jogo.mudarModo(J.modo + 1));
      botao(cx - 200, 420, 400, 'Sair do servidor', () => { rede.sair(); location.reload(); });
      break;
    case T_OPCOES: {
      const lw = 380, c1 = cx - lw - 10, c2 = cx + 10;
      botao(c1, 160, lw, () => 'Qualidade: ' + QUAL_NOMES[J.opQual], () => { J.opQual = (J.opQual + 1) % QUAL_NOMES.length; ajustarTamanho(); salvarOpcoes(); });
      botao(c2, 160, lw, () => 'Distância: ' + DIST_OPCOES[J.opDist] + ' blocos', () => { J.opDist = (J.opDist + 1) % DIST_OPCOES.length; salvarOpcoes(); });
      botao(c1, 210, lw, () => 'Campo de visão: ' + (J.opFov === 70 ? 'Normal (70)' : J.opFov === 110 ? 'Muito alto! (110)' : '' + J.opFov), () => { J.opFov = J.opFov >= 110 ? 50 : J.opFov + 10; ajustarTamanho(); salvarOpcoes(); });
      botao(c2, 210, lw, () => 'Sensibilidade: ' + C.SENS_OPCOES[J.opSens] + '%', () => { J.opSens = (J.opSens + 1) % C.SENS_OPCOES.length; salvarOpcoes(); });
      botao(c1, 260, lw, () => 'Mostrar FPS: ' + (J.opMostrarFps ? 'Sim' : 'Não'), () => { J.opMostrarFps = !J.opMostrarFps; salvarOpcoes(); });
      botao(c2, 260, lw, () => 'Dificuldade: ' + C.NOMES_DIFIC[J.dificuldade], () => { J.dificuldade = (J.dificuldade + 1) % 4; salvarOpcoes(); });
      botao(cx - 200, 360, 400, 'Pronto', () => abrirTela(dentroDoMundo() ? T_PAUSA : T_MENU));
      break;
    }
    case T_MORTE:
      botao(cx - 200, 330, 400, 'Renascer', () => { jogo.renascer(); abrirTela(T_JOGO); prenderMouse(); });
      break;
    case T_MENU:
      montarMenu();
      break;
  }
}
export function salvarOpcoes() {
  try { localStorage.setItem('ms_opcoes', JSON.stringify({ q: J.opQual, d: J.opDist, f: J.opFov, s: J.opSens, fps: J.opMostrarFps, dif: J.dificuldade })); } catch { }
}
export function carregarOpcoes() {
  try {
    const o = JSON.parse(localStorage.getItem('ms_opcoes') || 'null');
    if (o) { J.opQual = o.q ?? 1; J.opDist = o.d ?? 2; J.opFov = o.f ?? 70; J.opSens = o.s ?? 3; J.opMostrarFps = o.fps ?? true; J.dificuldade = o.dif ?? 2; }
  } catch { }
}
export function prenderMouse() { document.getElementById('telaui').requestPointerLock?.(); }
export function soltarMouse() { if (document.pointerLockElement) document.exitPointerLock(); J.mousePreso = false; J.botaoEsq = J.botaoDir = false; }

// ----- o menu do começo: nome, skin e entrar -----
let editandoNome = true;
export let aoEntrar = () => { };
export function definirAoEntrar(f) { aoEntrar = f; }
function montarMenu() {
  botoes = [];
  const cx = JL / 2;
  botao(cx - 200, 470, 400, 'Jogar com os amigos', () => {
    J.nomeJogador = (J.nomeJogador || '').trim() || 'Jogador';
    try { localStorage.setItem('ms_nome', J.nomeJogador); } catch { }
    aoEntrar();
  }, 46);
  botao(cx - 200, 526, 195, '◀ Skin', () => trocarSkin(-1));
  botao(cx + 5, 526, 195, 'Skin ▶', () => trocarSkin(1));
  botao(cx - 200, 576, 400, 'Enviar minha skin (PNG)', () => document.getElementById('arquivoSkin').click());
  botao(cx - 200, 626, 195, 'Opções', () => abrirTela(T_OPCOES), 40);
  botao(cx + 5, 626, 195, () => 'Tela cheia', () => { document.documentElement.requestFullscreen?.(); }, 40);
}
function trocarSkin(d) {
  const n = SKINS_PRONTAS.length + (J.skinPropria ? 1 : 0);
  J.skinIndice = ((J.skinIndice + d) % n + n) % n;
  J.minhaSkin = J.skinIndice < SKINS_PRONTAS.length ? SKINS_PRONTAS[J.skinIndice] : J.skinPropria;
  try { localStorage.setItem('ms_skin', J.skinIndice); } catch { }
}
function desenharMenu() {
  escurecerFundo(70);
  g.font = `bold 92px ${FONTE}`;
  const nome = 'MINESTRAPT', w = g.measureText(nome).width, x = JL / 2 - w / 2, y = 150;
  for (let i = 8; i >= 1; i--) { g.fillStyle = rgb(60, 30, 10); g.fillText(nome, x + i, y + i); }
  const gr = g.createLinearGradient(0, y - 70, 0, y);
  gr.addColorStop(0, rgb(255, 200, 80)); gr.addColorStop(1, rgb(240, 110, 20));
  g.fillStyle = gr; g.fillText(nome, x, y);
  texto('Web', x + w - 70, y + 42, 34, rgb(100, 240, 255));
  texto('Um jogo de blocos feito pelo João', JL / 2, y + 45, 20, rgb(255, 255, 150), 1);
  // nome
  texto('Seu nome no jogo:', JL / 2 - 200, 240, 16, rgb(220, 220, 220));
  ret(JL / 2 - 200, 250, 400, 40, '#000');
  moldura(JL / 2 - 200, 250, 400, 40, editandoNome ? '#fff' : rgb(160, 160, 160), 2);
  texto(J.nomeJogador + (editandoNome && Math.floor(J.tempo * 2) % 2 === 0 ? '_' : ''), JL / 2 - 188, 278, 20, '#fff');
  // skin
  ret(JL / 2 - 60, 305, 120, 155, rgb(30, 30, 30, 200));
  desenharBonecoSkin(JL / 2, 312, 4);
  const nomeSkin = J.skinIndice < SKINS_PRONTAS.length ? D.skinsProntas[J.skinIndice] : 'Minha skin';
  texto(nomeSkin, JL / 2 + 80, 390, 16, '#fff');
  texto(`MineStrapt ${VERSAO} - no navegador!`, 12, JA - 12, 16, '#fff');
  texto('Feito com JavaScript + WebSocket', JL - 12, JA - 12, 16, '#fff', 2);
  if (J.dicaTela) texto(J.dicaTela, JL / 2, 700 - 30, 16, rgb(255, 200, 150), 1);
}
// A skin de frente (igual ao desenharBonecoSkin do Java)
const cacheSkinPx = new Map();
function pixelsDaSkin(img) {
  let p = cacheSkinPx.get(img);
  if (p) return p;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const cg = c.getContext('2d'); cg.drawImage(img, 0, 0);
  p = cg.getImageData(0, 0, 64, 64).data;
  cacheSkinPx.set(img, p);
  return p;
}
export function desenharBonecoSkin(cx, y, p) {
  const s = pixelsDaSkin(J.minhaSkin || SKINS_PRONTAS[0]);
  const partes = [[8, 8, 8, 8, -4, 0], [20, 20, 8, 12, -4, 8], [44, 20, 4, 12, -8, 8], [36, 52, 4, 12, 4, 8], [4, 20, 4, 12, -4, 20], [20, 52, 4, 12, 0, 20],
    [40, 8, 8, 8, -4, 0], [20, 36, 8, 12, -4, 8], [44, 36, 4, 12, -8, 8], [52, 52, 4, 12, 4, 8], [4, 36, 4, 12, -4, 20], [4, 52, 4, 12, 0, 20]];
  for (const pt of partes) for (let j = 0; j < pt[3]; j++) for (let i = 0; i < pt[2]; i++) {
    const k = ((pt[1] + j) * 64 + pt[0] + i) * 4;
    if (s[k + 3] < 128) continue;
    g.fillStyle = `rgb(${s[k]},${s[k + 1]},${s[k + 2]})`;
    g.fillRect(cx + (pt[4] + i) * p, y + (pt[5] + j) * p, p, p);
  }
}

// =====================================================================
//  O HUD
// =====================================================================
function projetar(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  if (v.z > 1 || v.z < -1) return null;
  // a tela 3D é espelhada (igual ao Java): x vira do outro lado
  const sx = (1 - v.x) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight;
  return paraVirtual(sx, sy);
}
function desenharNomes() {
  for (const o of J.outros.values()) {
    if (o.dim !== J.dimAtual || o.morto) continue;
    const d = Math.hypot(o.x - J.px, o.z - J.pz);
    if (d > 48) continue;
    const p = projetar(o.x, o.y + 2.2, o.z);
    if (!p) continue;
    const w = larguraTexto(o.nome, 15);
    ret(p[0] - w / 2 - 4, p[1] - 15, w + 8, 20, rgb(0, 0, 0, 110));
    texto(o.nome, p[0], p[1], 15, '#fff', 1);
  }
  for (const c of J.criaturas) if (c.tipo === T.ALDEAO && c.hmm > 0) {
    const p = projetar(c.x, c.y + 2.1, c.z);
    if (p) texto('Hmm!', p[0], p[1], 14, rgb(255, 255, 200), 1);
  }
}
function desenharHud() {
  desenharNomes();
  if (J.fogo > 0) {
    ret(0, JA - 140, JL, 140, rgb(255, 120, 20, Math.max(0, 60 + 40 * Math.sin(J.tempo * 12))));
    texto('Pegando fogo! (entre na água)', JL / 2, JA - 150, 16, rgb(255, 200, 120), 1);
  }
  const boss = chefe();
  if (boss && J.dimAtual === ORIGIN) {
    const w = 600, x = JL / 2 - w / 2, y = 34, cris = cristaisVivos(), V = T.VIDA_CRIATURA[T.PRIMUS];
    texto('PRIMUS DRACONICUS' + (primusPousado(boss) ? '  (POUSADO: ataque agora!)' : J.primusSendoCurado ? '  (sendo curado!)' : '') + (cris > 0 ? '   •   Cristais Curadores: ' + cris : ''), JL / 2, y - 8, 17, rgb(255, 200, 200), 1);
    ret(x - 3, y - 3, w + 6, 18, rgb(40, 0, 0, 200)); ret(x, y, w, 12, rgb(90, 20, 20));
    ret(x, y, Math.floor(w * Math.max(0, boss.vida) / V), 12, rgb(220, 40, 50)); ret(x, y, Math.floor(w * Math.max(0, boss.vida) / V), 3, rgb(255, 255, 255, 90));
  }
  if (J.mostrarCoords) {
    const dirs = ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'];
    const di = ((Math.round(Math.atan2(Math.sin(J.yaw), -Math.cos(J.yaw)) * 180 / Math.PI / 45) % 8) + 8) % 8;
    texto(`X ${J.px.toFixed(1)}   Y ${J.py.toFixed(1)}   Z ${J.pz.toFixed(1)}`, JL - 12, 50, 15, '#fff', 2);
    texto('Olhando para: ' + dirs[di] + '   •   ' + NOMES_DIM[J.dimAtual], JL - 12, 70, 15, rgb(220, 220, 220), 2);
    texto('Criaturas por perto: ' + J.criaturas.length, JL - 12, 90, 15, rgb(220, 220, 220), 2);
    if (J.dimAtual === SUPERFICIE && J.biomaAtual >= 0) {
      const cb = CORES_BIOMA[J.biomaAtual];
      texto('Bioma: ' + NOMES_BIOMA[J.biomaAtual], JL - 12, 110, 15, cb ? `rgb(${(cb >> 16) & 255},${(cb >> 8) & 255},${cb & 255})` : '#fff', 2);
    }
  }
  if (J.camModo !== 2 && !J.dormindo) {
    ret(JL / 2 - 10, JA / 2 - 1, 20, 2, rgb(255, 255, 255, 220)); ret(JL / 2 - 1, JA / 2 - 10, 2, 20, rgb(255, 255, 255, 220));
    const cg = carga();
    if (cg < 1 && J.modo !== ESPECTADOR) { ret(JL / 2 - 16, JA / 2 + 16, 32, 6, rgb(0, 0, 0, 150)); ret(JL / 2 - 15, JA / 2 + 17, Math.floor(30 * cg), 4, rgb(255, 255, 255, 230)); }
    if (J.golpeTempo > 0 && J.golpeTexto) texto(J.golpeTexto, JL / 2, JA / 2 + 44, 16, rgb(255, 220, 120), 1, Math.min(1, J.golpeTempo * 2));
    if (J.escudoDesativado > 0) texto('Escudo desativado: ' + Math.ceil(J.escudoDesativado) + 's', JL / 2, JA / 2 + 64, 14, rgb(255, 150, 120), 1);
  }
  if (J.modo !== ESPECTADOR) {
    const caixa = 50, x0 = JL / 2 - (9 * caixa) / 2, y0 = JA - caixa - 8;
    ret(x0 - 4, y0 - 4, 9 * caixa + 8, caixa + 8, rgb(0, 0, 0, 140));
    for (let i = 0; i < 9; i++) {
      const x = x0 + i * caixa;
      ret(x + 2, y0 + 2, caixa - 4, caixa - 4, rgb(90, 90, 90, 160));
      const mostrar = J.inv[i] && (J.modo === CRIATIVO || J.qt[i] > 0);
      if (mostrar) desenharSlot(x, y0, caixa, J.inv[i], J.qt[i], J.dur[i], J.modo !== CRIATIVO);
      if (mostrar && J.ench[i]) brilhoEncanto(x, y0, caixa);
      if (i === J.slot) moldura(x - 1, y0 - 1, caixa + 3, caixa + 3, '#fff', 3);
    }
    if (J.inv[SEGUNDA] && J.qt[SEGUNDA] > 0) {
      const xs = x0 - caixa - 14;
      ret(xs - 4, y0 - 4, caixa + 8, caixa + 8, rgb(0, 0, 0, 140)); ret(xs + 2, y0 + 2, caixa - 4, caixa - 4, rgb(90, 90, 90, 160));
      desenharSlot(xs, y0, caixa, J.inv[SEGUNDA], J.qt[SEGUNDA], J.dur[SEGUNDA], J.modo !== CRIATIVO);
    }
    const b = J.inv[J.slot], comVida = J.modo === SOBREVIVENCIA || J.modo === AVENTURA;
    if (b && (J.modo === CRIATIVO || J.qt[J.slot] > 0)) texto(NOMES[b], JL / 2, y0 - (comVida ? 56 : 14), 18, '#fff', 1);
    if (comVida) {
      for (let i = 0; i < 10; i++) {
        const v = J.vida - i * 2;
        desenharCoracao(x0 + i * 22, y0 - 40, v >= 2 ? 2 : v >= 1 ? 1 : 0);
        const e = J.energia - (9 - i) * 2;
        desenharRaio(x0 + 9 * caixa - 22 * 10 + i * 22 + 4, y0 - 40, e >= 2 ? 2 : e >= 1 ? 1 : 0);
      }
      const bw = 9 * caixa, by = y0 - 15;
      ret(x0 - 1, by - 1, bw + 2, 8, rgb(0, 0, 0, 170)); ret(x0, by, bw, 6, rgb(40, 80, 20)); ret(x0, by, Math.floor(bw * progressoXp()), 6, rgb(120, 230, 60));
      if (J.xpNivel > 0) texto('' + J.xpNivel, JL / 2, by - 1, 15, rgb(140, 255, 80), 1);
      if (J.xpTexto > 0) texto(J.xpAviso, JL / 2 + 60, by - 2, 13, rgb(170, 255, 120), 1, Math.min(1, J.xpTexto));
    }
  }
  const horas = ['Manhã', 'Tarde', 'Noite', 'Madrugada'];
  const qh = Math.floor(J.tempoDia * 4) % 4;
  if (J.mostrarDebug) { desenharDebug(); return; }
  texto('MineStrapt ' + VERSAO, 12, 26, 18, '#fff');
  texto('Modo: ' + NOMES_MODO[J.modo] + '  (F4)   •   F3: informações', 12, 48, 15, rgb(230, 230, 230));
  texto('Câmera: ' + (J.camModo === 0 ? '1ª pessoa' : J.camModo === 1 ? '3ª pessoa (atrás)' : '3ª pessoa (de frente)') + '  (F5)', 12, 68, 15, rgb(230, 230, 230));
  if (J.dimAtual === SUPERFICIE) texto('Hora: ' + horas[qh] + (ehNoite() && J.dificuldade > 0 ? '  - cuidado com as criaturas!' : ''), 12, 88, 15, rgb(230, 230, 230));
  else texto('Dimensão: ' + NOMES_DIM[J.dimAtual], 12, 88, 15, J.dimAtual === NETHERMAIN ? rgb(255, 170, 110) : rgb(170, 230, 255));
  if (J.voando && J.modo === CRIATIVO) texto('Voando (Espaço 2x para parar)', 12, 108, 15, rgb(150, 220, 255));
  texto('Online: ' + (J.outros.size + 1), 12, J.voando && J.modo === CRIATIVO ? 128 : 108, 15, rgb(200, 255, 200));
  if (J.alvoOutro) texto(J.alvoOutro.nome + (J.pvpServidor ? '' : '  (PvP desligado)'), JL / 2, JA / 2 - 22, 16, rgb(200, 220, 255), 1);
  if (J.alvoCriatura) {
    const c = J.alvoCriatura;
    texto(T.NOMES_CRIATURA[c.tipo] + '  ' + Math.ceil(c.vida) + '/' + T.VIDA_CRIATURA[c.tipo] + ' ♥', JL / 2, JA / 2 - 22, 16, ehPerigosa(c.tipo) ? rgb(255, 140, 110) : rgb(255, 230, 200), 1);
  }
  if (!J.mousePreso && J.tela === T_JOGO) texto('Clique para controlar a câmera', JL / 2, JA / 2 + 60, 20, '#fff', 1);
  if (J.dormindo) {
    ret(-ox / escala, -oy / escala, innerWidth / escala, innerHeight / escala, rgb(5, 5, 20, Math.min(215, J.dormirTempo / 2.6 * 215)));
    texto('Dormindo...', JL / 2, JA / 2 - 20, 30, '#fff', 1);
    texto('Esperando todo mundo do servidor ir dormir', JL / 2, JA / 2 + 20, 18, rgb(200, 200, 230), 1);
    texto('Shift: levantar da cama', JL / 2, JA / 2 + 60, 15, rgb(180, 180, 200), 1);
  }
}
function desenharDebug() {
  const l = [
    `MineStrapt ${VERSAO}  (${J.fps} FPS)`,
    `XYZ: ${J.px.toFixed(3)} / ${J.py.toFixed(3)} / ${J.pz.toFixed(3)}`,
    `Bloco: ${Math.floor(J.px)} ${Math.floor(J.py)} ${Math.floor(J.pz)}   Pedaço: ${Math.floor(J.px / 16)} ${Math.floor(J.pz / 16)}`,
    `Dimensão: ${NOMES_DIM[J.dimAtual]}   Bioma: ${J.biomaAtual >= 0 ? NOMES_BIOMA[J.biomaAtual] : '-'}`,
    `Hora: ${(J.tempoDia * 24).toFixed(1)}h   Sol: ${alturaSol().toFixed(2)}`,
    `Criaturas: ${J.criaturas.length}   Itens no chão: ${J.itensSoltos.length}   Online: ${J.outros.size + 1}`,
    `Semente: ${J.semente}`,
    J.alvoX !== -2147483648 ? `Mira: ${NOMES[pegar(J.alvoX, J.alvoY, J.alvoZ)]} (${J.alvoX} ${J.alvoY} ${J.alvoZ})` : 'Mira: nada',
  ];
  l.forEach((s, i) => { ret(8, 10 + i * 22, larguraTexto(s, 14) + 10, 21, rgb(0, 0, 0, 120)); texto(s, 13, 26 + i * 22, 14, '#fff'); });
}

// =====================================================================
//  INVENTÁRIO, BANCADA, FORNALHA, BAÚ E ALTAR (TelaInventario.java)
// =====================================================================
const SL = 50, PW = 9 * SL + 32, LIVRO_W = 300;
const C_GRADE = 100, C_SAIDA = 200, C_REC = 300, C_ALTAR = 400;
let painelX = 0, painelY = 0, painelH = 0, areaY = 0, invY = 0, barraY = 0, slotsTela = [], botaoLivro = null;

export function abrirEstacao(est) {
  J.estacao = est;
  if (est !== EST_BAU && est !== EST_FORNALHA) J.recAberto = null;
  abrirTela(T_INVENTARIO);
}
const alturaArea = () => J.estacao === EST_ALTAR ? 190 : J.estacao === EST_INVENTARIO ? 3 * SL + 30 : 3 * SL + 10;
const temLivro = () => J.estacao === EST_INVENTARIO || J.estacao === EST_BANCADA;
function calcularTela() {
  const ah = alturaArea();
  painelH = 44 + ah + 28 + 3 * SL + 10 + SL + 16;
  const livro = J.livroAberto && temLivro();
  painelX = livro ? JL / 2 - (PW + LIVRO_W + 10) / 2 + LIVRO_W + 10 : JL / 2 - PW / 2;
  painelY = Math.max(10, (JA - painelH) / 2);
  areaY = painelY + 44; invY = areaY + ah + 28; barraY = invY + 3 * SL + 10;
  slotsTela = [];
  const x0 = painelX + 16;
  for (let i = 9; i < 36; i++) slotsTela.push([i, x0 + ((i - 9) % 9) * SL, invY + Math.floor((i - 9) / 9) * SL]);
  for (let i = 0; i < 9; i++) slotsTela.push([i, x0 + i * SL, barraY]);
  botaoLivro = null;
  switch (J.estacao) {
    case EST_INVENTARIO: {
      slotsTela.push([SEGUNDA, x0 + 2 * SL + 30, areaY + 2 * SL + 20]);
      const gx = x0 + 5 * SL - 10, gy = areaY + 34;
      for (const k of [0, 1, 3, 4]) slotsTela.push([C_GRADE + k, gx + (k % 3) * SL, gy + Math.floor(k / 3) * SL]);
      slotsTela.push([C_SAIDA, gx + 2 * SL + 60, gy + SL / 2]);
      botaoLivro = [gx - SL - 6, gy + SL / 2 + 4, 40, 40];
      break;
    }
    case EST_BANCADA: {
      const gx = x0 + SL + 20, gy = areaY + 4;
      for (let k = 0; k < 9; k++) slotsTela.push([C_GRADE + k, gx + (k % 3) * SL, gy + Math.floor(k / 3) * SL]);
      slotsTela.push([C_SAIDA, gx + 3 * SL + 90, gy + SL]);
      botaoLivro = [x0 + 4, gy + SL + 4, 40, 40];
      break;
    }
    case EST_FORNALHA: {
      const fx = x0 + 2 * SL + 20;
      slotsTela.push([C_REC + 0, fx, areaY + 4], [C_REC + 1, fx, areaY + 4 + 2 * SL], [C_REC + 2, fx + 2 * SL + 70, areaY + 4 + SL]);
      break;
    }
    case EST_BAU:
      for (let k = 0; k < 27; k++) slotsTela.push([C_REC + k, x0 + (k % 9) * SL, areaY + 4 + Math.floor(k / 9) * SL]);
      break;
    case EST_ALTAR:
      slotsTela.push([C_ALTAR, x0 + 20, areaY + 50], [C_ALTAR + 1, x0 + 20 + SL + 10, areaY + 50]);
      break;
  }
}
const slotEm = (mx, my) => { for (const s of slotsTela) if (mx >= s[1] && mx < s[1] + SL && my >= s[2] && my < s[2] + SL) return s[0]; return -1; };
function refSlot(c) {
  if (c >= C_GRADE && c < C_GRADE + 9) return J.gradeFab[c - C_GRADE];
  if (c >= C_REC && c < C_REC + 27) return J.recAberto && c - C_REC < J.recAberto.s.length ? J.recAberto.s[c - C_REC] : null;
  if (c >= C_ALTAR && c < C_ALTAR + 2) return J.altarS[c - C_ALTAR];
  return null;
}
function pegarSlot(c) {
  if (c >= 0 && c <= SEGUNDA) return [J.inv[c], J.qt[c], J.dur[c], J.ench[c]];
  const r = refSlot(c);
  return r ? r.slice() : [0, 0, 0, 0];
}
function porSlot(c, id, q, d, e) {
  if (q <= 0 || !id) { id = 0; q = 0; d = 0; e = 0; }
  if (c >= 0 && c <= SEGUNDA) { J.inv[c] = id; J.qt[c] = q; J.dur[c] = d; J.ench[c] = e; return; }
  const r = refSlot(c);
  if (r) { r[0] = id; r[1] = q; r[2] = d; r[3] = e; }
  if (c >= C_REC && c < C_REC + 27) recipienteMudou();
}
function aceita(c, id) {
  if (c === C_SAIDA) return false;
  if (J.estacao === EST_FORNALHA && c === C_REC + 2) return false;
  if (J.estacao === EST_FORNALHA && c === C_REC + 1) return tempoQueima(id) > 0;
  if (c === C_ALTAR + 1) return id === B.SAFIRA;
  if (c === C_ALTAR) return listaEnc(id).length > 0;
  if (c >= C_REC && c < C_REC + 27 && !J.recAberto) return false;
  return true;
}
export function receitaDaGrade() {
  const tem = new Map();
  for (let k = 0; k < 9; k++) if (J.gradeFab[k][0] && J.gradeFab[k][1] > 0) tem.set(J.gradeFab[k][0], (tem.get(J.gradeFab[k][0]) || 0) + 1);
  if (!tem.size) return null;
  const maxEst = J.estacao === EST_BANCADA ? 1 : 0;
  for (const r of RECEITAS) {
    if (r.estacao > maxEst || r.ingredientes.length !== tem.size) continue;
    if (r.ingredientes.every(i => tem.get(i[0]) === i[1])) return r;
  }
  return null;
}
function gastarGrade() { for (const s of J.gradeFab) if (s[0] && s[1] > 0) { s[1]--; if (s[1] <= 0) s.fill(0); } }
function pegarResultado(tudo) {
  const r = receitaDaGrade();
  if (!r) return;
  if (tudo) {
    for (let vez = 0; vez < 64; vez++) {
      const sobra = adicionar(r.resultado, r.quantidade, durabilidadeMax(r.resultado), 0);
      if (sobra > 0) { soltarItem(r.resultado, sobra, durabilidadeMax(r.resultado), 0); gastarGrade(); break; }
      gastarGrade();
      if (receitaDaGrade() !== r) break;
    }
    return;
  }
  if (!J.mao) { J.mao = r.resultado; J.maoQt = r.quantidade; J.maoDur = durabilidadeMax(r.resultado); J.maoEnch = 0; gastarGrade(); }
  else if (J.mao === r.resultado && J.maoEnch === 0 && maxPilha(J.mao) > 1 && J.maoQt + r.quantidade <= maxPilha(J.mao)) { J.maoQt += r.quantidade; gastarGrade(); }
}
function encherGrade(r) {
  devolverGrade();
  const posicoes = J.estacao === EST_BANCADA ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [0, 1, 3, 4];
  const total = r.ingredientes.reduce((a, i) => a + i[1], 0);
  if (total > posicoes.length) { avisar('Essa receita não cabe aqui: use uma Bancada!'); return; }
  for (const i of r.ingredientes) if (J.modo !== CRIATIVO && contar(i[0]) < i[1]) { avisar('Faltam ingredientes: ' + i[1] + 'x ' + NOMES[i[0]]); return; }
  let p = 0;
  for (const i of r.ingredientes) for (let n = 0; n < i[1]; n++) {
    if (J.modo !== CRIATIVO) remover(i[0], 1);
    J.gradeFab[posicoes[p]] = [i[0], 1, durabilidadeMax(i[0]), 0];
    p++;
  }
}
function devolverGrade() {
  for (const s of J.gradeFab) {
    if (s[0] && s[1] > 0) { const sobra = adicionar(s[0], s[1], s[2], s[3]); if (sobra > 0) soltarItem(s[0], sobra, s[2], s[3]); }
    s.fill(0);
  }
}
function devolverTudo() {
  devolverGrade();
  for (const s of J.altarS) {
    if (s[0] && s[1] > 0) { const sobra = adicionar(s[0], s[1], s[2], s[3]); if (sobra > 0) soltarItem(s[0], sobra, s[2], s[3]); }
    s.fill(0);
  }
}
export function fecharInventario() {
  devolverTudo();
  if (J.mao) { const sobra = adicionar(J.mao, J.maoQt, J.maoDur, J.maoEnch); if (sobra > 0) soltarItem(J.mao, sobra, J.maoDur, J.maoEnch); J.mao = 0; J.maoQt = 0; }
  J.recAberto = null; J.estacao = EST_INVENTARIO;
  abrirTela(T_JOGO);
  prenderMouse();
}
const naGrade = id => J.gradeFab.reduce((n, s) => n + (s[0] === id ? s[1] : 0), 0);
const podeCriarAgora = r => J.modo === CRIATIVO || r.ingredientes.every(i => contar(i[0]) + naGrade(i[0]) >= i[1]);
const receitasDoLivro = () => RECEITAS.filter(r => r.estacao <= (J.estacao === EST_BANCADA ? 1 : 0));

function desenharSlotVazio(x, y, sob) {
  ret(x + 2, y + 2, SL - 4, SL - 4, sob ? rgb(165, 165, 200) : rgb(139, 139, 139));
  ret(x + 2, y + 2, SL - 4, 2, rgb(55, 55, 55)); ret(x + 2, y + 2, 2, SL - 4, rgb(55, 55, 55));
  ret(x + 2, y + SL - 4, SL - 4, 2, '#fff'); ret(x + SL - 4, y + 2, 2, SL - 4, '#fff');
}
function desenharSeta(x, y, frac) {
  const xs = [x, x + 34, x + 34, x + 52, x + 34, x + 34, x], ys = [y + 9, y + 9, y, y + 16, y + 32, y + 23, y + 23];
  const caminho = () => { g.beginPath(); g.moveTo(xs[0], ys[0]); for (let i = 1; i < 7; i++) g.lineTo(xs[i], ys[i]); g.closePath(); };
  caminho(); g.fillStyle = rgb(139, 139, 139); g.fill();
  if (frac > 0) { g.save(); g.beginPath(); g.rect(x, y, Math.floor(52 * frac), 33); g.clip(); caminho(); g.fillStyle = '#fff'; g.fill(); g.restore(); }
}
function desenharChama(x, y, frac) {
  const f = ['....X....', '...XX....', '...XXX...', '..XXXX.X.', '.XXXXXXX.', '.XXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..'];
  const acesas = Math.ceil(f.length * frac);
  for (let l = 0; l < f.length; l++) for (let c = 0; c < 9; c++) if (f[l][c] === 'X') {
    const acesa = l >= f.length - acesas;
    ret(x + c * 3, y + l * 3, 3, 3, acesa ? (l < 4 ? rgb(255, 230, 80) : l < 7 ? rgb(255, 150, 30) : rgb(230, 60, 20)) : rgb(139, 139, 139));
  }
}
function desenharLivroBotao(b, sob) {
  ret(b[0], b[1], b[2], b[3], sob ? rgb(120, 200, 120) : rgb(60, 140, 70));
  moldura(b[0], b[1], b[2], b[3], rgb(30, 70, 35));
  ret(b[0] + 8, b[1] + 9, b[2] - 16, b[3] - 18, rgb(230, 220, 180));
  ret(b[0] + 6, b[1] + 6, 5, b[3] - 12, rgb(40, 100, 50));
  for (let k = 0; k < 3; k++) ret(b[0] + 15, b[1] + 14 + k * 5, b[2] - 25, 2, rgb(90, 90, 90));
}
function tituloDaTela() {
  switch (J.estacao) {
    case EST_FORNALHA: return 'Fornalha';
    case EST_ALTAR: return 'Altar Rúnico';
    case EST_BAU: return J.recBloco === B.BAU_ORIGEM ? 'Baú da Origem' : J.recBloco === B.BAU_ANTIGO || J.recBloco === B.BAU_ANTIGO_ABERTO ? 'Baú Antigo' : 'Baú';
    default: return 'Fabricação';
  }
}
function desenharInventario() {
  calcularTela();
  escurecerFundo(120);
  painel(painelX, painelY, PW, painelH);
  const cinza = rgb(64, 64, 64), x0 = painelX + 16, sob = slotEm(J.mouseX, J.mouseY);
  if (J.estacao === EST_INVENTARIO) {
    ret(x0, areaY, 2 * SL + 20, 3 * SL + 20, rgb(30, 30, 30));
    moldura(x0, areaY, 2 * SL + 20, 3 * SL + 20, rgb(90, 90, 90));
    desenharBonecoSkin(x0 + SL + 10, areaY + 14, 4);
    texto('2ª mão', x0 + 2 * SL + 30, areaY + 2 * SL + 14, 12, cinza);
    texto(tituloDaTela(), x0 + 5 * SL - 10, areaY + 24, 17, cinza);
  } else texto(tituloDaTela(), x0, painelY + 32, 18, cinza);
  texto('Inventário', x0, invY - 8, 17, cinza);
  if (J.estacao === EST_INVENTARIO || J.estacao === EST_BANCADA) {
    const saida = slotsTela.find(s => s[0] === C_SAIDA);
    desenharSeta(saida[1] - 70, saida[2] + 8, receitaDaGrade() ? 1 : 0);
  }
  if (J.estacao === EST_FORNALHA) {
    const f = J.recAberto, fx = x0 + 2 * SL + 20;
    if (!f) texto('Abrindo...', fx + 2 * SL, areaY + 80, 16, cinza, 1);
    else {
      desenharChama(fx + 12, areaY + 4 + SL + 8, f.queimaMax > 0 ? Math.max(0, f.queima / f.queimaMax) : 0);
      desenharSeta(fx + SL + 12, areaY + 4 + SL + 8, f.prog / TEMPO_FORNALHA);
      texto('Cozinhar', fx - 10, areaY + 4 + SL / 2 + 6, 12, cinza, 2);
      texto('Combustível', fx - 10, areaY + 4 + 2 * SL + SL / 2 + 6, 12, cinza, 2);
    }
  }
  if (J.estacao === EST_BAU && !J.recAberto) texto('Abrindo...', painelX + PW / 2, areaY + 80, 16, cinza, 1);
  if (J.estacao === EST_ALTAR) desenharAltarPainel(x0, areaY);
  for (const [c, x, y] of slotsTela) {
    if (c === C_SAIDA) {
      ret(x - 6, y - 6, SL + 12, SL + 12, rgb(139, 139, 139));
      desenharSlotVazio(x, y, c === sob);
      const r = receitaDaGrade();
      if (r) desenharSlot(x, y, SL, r.resultado, r.quantidade, durabilidadeMax(r.resultado), true);
      continue;
    }
    desenharSlotVazio(x, y, c === sob);
    const e = pegarSlot(c);
    if (c === C_ALTAR + 1 && !e[0]) { g.globalAlpha = 0.25; icone(B.SAFIRA, x + 8, y + 8, SL - 16); g.globalAlpha = 1; }
    if (e[0] && e[1] > 0) { desenharSlot(x, y, SL, e[0], e[1], e[2], true); if (e[3]) brilhoEncanto(x, y, SL); }
    if (c === J.slot && c < 9) moldura(x + 1, y + 1, SL - 2, SL - 2, '#fff');
  }
  if (botaoLivro) { const b = botaoLivro; desenharLivroBotao(b, J.mouseX >= b[0] && J.mouseX < b[0] + b[2] && J.mouseY >= b[1] && J.mouseY < b[1] + b[3]); }
  const sobLivro = J.livroAberto && temLivro() ? desenharLivro() : null;
  if (sobLivro) {
    const l = [NOMES[sobLivro.resultado] + (sobLivro.quantidade > 1 ? ' x' + sobLivro.quantidade : '')];
    for (const i of sobLivro.ingredientes) l.push('  ' + i[1] + 'x ' + NOMES[i[0]] + '  (tem ' + (contar(i[0]) + naGrade(i[0])) + ')');
    l.push(podeCriarAgora(sobLivro) ? '  Clique: põe na grade' : '  Faltam ingredientes');
    dicaFlutuante(l);
  } else if (botaoLivro && J.mouseX >= botaoLivro[0] && J.mouseX < botaoLivro[0] + 40 && J.mouseY >= botaoLivro[1] && J.mouseY < botaoLivro[1] + 40) dicaFlutuante(['Livro de receitas']);
  else if (sob >= 0 && !J.mao) {
    if (sob === C_SAIDA && receitaDaGrade()) dicaFlutuante([NOMES[receitaDaGrade().resultado], '  Shift+clique: faz o máximo']);
    else if (sob !== C_SAIDA) { const e = pegarSlot(sob); if (e[0] && e[1] > 0) dicaFlutuante(dicaDoItem(e)); }
  } else if (J.estacao === EST_ALTAR && !J.mao) dicaDoAltar();
  if (J.mao) desenharSlot(J.mouseX - 25, J.mouseY - 25, 50, J.mao, J.maoQt, J.maoDur, true);
}
function dicaDoItem(e) {
  const id = e[0], l = [NOMES[id]];
  if (temDurabilidade(id)) l.push('  Durabilidade: ' + e[2] + '/' + durabilidadeMax(id));
  if (ehFerramenta(id)) l.push(`  Ataque: ${danoArma(id).toFixed(1)}   Recarga: ${tempoRecarga(id).toFixed(2)}s`);
  if (id === B.ESCUDO) l.push('  Segure o botão direito para defender');
  if (id === B.ITEM_CAMA) l.push('  Clique direito nela à noite para dormir');
  if (e[3] && temAlgumEnc(id, e[3])) l.push('  ✨ ' + descricaoEnc(id, e[3]));
  if (ehComida(id)) l.push('  Clique direito para comer');
  if (id === B.CARGA_VENTO) l.push('  Clique direito para jogar: empurra tudo!', '  Jogue no chão para dar um super pulo');
  if (ehOvo(id)) l.push('  Clique direito num bloco para chocar');
  if (tempoQueima(id) > 0) l.push(`  Combustível: cozinha ${(tempoQueima(id) / TEMPO_FORNALHA).toFixed(1)} itens`);
  if (receitaFornalha(id)) l.push('  Na Fornalha vira: ' + NOMES[receitaFornalha(id).resultado]);
  return l;
}
function desenharLivro() {
  const lx = painelX - LIVRO_W - 10, ly = painelY;
  painel(lx, ly, LIVRO_W, painelH);
  texto('Receitas', lx + 16, ly + 32, 18, rgb(64, 64, 64));
  const rs = receitasDoLivro(), cols = 5, linhas = Math.floor((painelH - 100) / 52), porPagina = cols * linhas;
  const paginas = Math.max(1, Math.ceil(rs.length / porPagina));
  J.livroPagina = Math.max(0, Math.min(J.livroPagina, paginas - 1));
  let sob = null;
  for (let i = 0; i < porPagina; i++) {
    const idx = J.livroPagina * porPagina + i;
    if (idx >= rs.length) break;
    const r = rs[idx], x = lx + 16 + (i % cols) * 54, y = ly + 48 + Math.floor(i / cols) * 52;
    const pode = podeCriarAgora(r), em = J.mouseX >= x && J.mouseX < x + 50 && J.mouseY >= y && J.mouseY < y + 50;
    ret(x, y, 50, 50, em ? rgb(170, 170, 215) : pode ? rgb(140, 190, 140) : rgb(150, 110, 110));
    moldura(x, y, 50, 50, rgb(60, 60, 60));
    desenharSlot(x, y, 50, r.resultado, r.quantidade, durabilidadeMax(r.resultado), true);
    if (!pode) ret(x + 1, y + 1, 48, 48, rgb(60, 30, 30, 90));
    if (em) sob = r;
  }
  const by = ly + painelH - 40;
  texto('◀', lx + 24, by + 20, 22, J.livroPagina > 0 ? rgb(40, 40, 40) : rgb(150, 150, 150));
  texto((J.livroPagina + 1) + '/' + paginas, lx + LIVRO_W / 2, by + 18, 15, rgb(64, 64, 64), 1);
  texto('▶', lx + LIVRO_W - 44, by + 20, 22, J.livroPagina < paginas - 1 ? rgb(40, 40, 40) : rgb(150, 150, 150));
  return sob;
}
function cliqueTela(mx, my, esq, dir, sh) {
  calcularTela();
  if (botaoLivro && mx >= botaoLivro[0] && mx < botaoLivro[0] + 40 && my >= botaoLivro[1] && my < botaoLivro[1] + 40) { J.livroAberto = !J.livroAberto; return; }
  if (J.livroAberto && temLivro()) {
    const lx = painelX - LIVRO_W - 10, ly = painelY;
    if (mx >= lx && mx < lx + LIVRO_W && my >= ly && my < ly + painelH) {
      const rs = receitasDoLivro(), cols = 5, linhas = Math.floor((painelH - 100) / 52), porPagina = cols * linhas, by = ly + painelH - 40;
      if (my >= by) { if (mx < lx + LIVRO_W / 2) J.livroPagina--; else J.livroPagina++; return; }
      for (let i = 0; i < porPagina; i++) {
        const idx = J.livroPagina * porPagina + i;
        if (idx >= rs.length) break;
        const x = lx + 16 + (i % cols) * 54, y = ly + 48 + Math.floor(i / cols) * 52;
        if (mx >= x && mx < x + 50 && my >= y && my < y + 50) { encherGrade(rs[idx]); return; }
      }
      return;
    }
  }
  if (J.estacao === EST_ALTAR && cliqueAltar(mx, my)) return;
  const dentro = mx >= painelX && mx < painelX + PW && my >= painelY && my < painelY + painelH;
  if (!dentro) {
    if (J.mao) {
      if (dir) { soltarItem(J.mao, 1, J.maoDur, J.maoEnch); J.maoQt--; if (J.maoQt <= 0) { J.mao = 0; J.maoQt = 0; J.maoEnch = 0; } }
      else { soltarItem(J.mao, J.maoQt, J.maoDur, J.maoEnch); J.mao = 0; J.maoQt = 0; J.maoEnch = 0; }
    }
    return;
  }
  const c = slotEm(mx, my);
  if (c < 0) return;
  if (c === C_SAIDA) { pegarResultado(sh); return; }
  if (sh && esq) { moverRapido(c); return; }
  const e = pegarSlot(c);
  const saidaFornalha = J.estacao === EST_FORNALHA && c === C_REC + 2;
  if (dir) {
    if (!J.mao) {
      if (!e[0] || e[1] <= 0) return;
      const metade = Math.ceil(e[1] / 2);
      J.mao = e[0]; J.maoQt = metade; J.maoDur = e[2]; J.maoEnch = e[3];
      porSlot(c, e[0], e[1] - metade, e[2], e[3]);
    } else if (!saidaFornalha && aceita(c, J.mao)) {
      if (!e[0] || e[1] <= 0) { porSlot(c, J.mao, 1, J.maoDur, J.maoEnch); J.maoQt--; }
      else if (e[0] === J.mao && e[3] === J.maoEnch && e[1] < maxPilha(J.mao)) { porSlot(c, e[0], e[1] + 1, e[2], e[3]); J.maoQt--; }
      if (J.maoQt <= 0) { J.mao = 0; J.maoQt = 0; J.maoEnch = 0; }
    }
    return;
  }
  if (!J.mao) {
    if (e[0] && e[1] > 0) { J.mao = e[0]; J.maoQt = e[1]; J.maoDur = e[2]; J.maoEnch = e[3]; porSlot(c, 0, 0, 0, 0); }
  } else if (saidaFornalha) {
    if (e[0] === J.mao && e[3] === J.maoEnch && J.maoQt + e[1] <= maxPilha(J.mao)) { J.maoQt += e[1]; porSlot(c, 0, 0, 0, 0); }
  } else if (!aceita(c, J.mao)) {
  } else if (!e[0] || e[1] <= 0) {
    const poe = c === C_ALTAR ? 1 : J.maoQt;
    porSlot(c, J.mao, poe, J.maoDur, J.maoEnch);
    J.maoQt -= poe;
    if (J.maoQt <= 0) { J.mao = 0; J.maoQt = 0; J.maoEnch = 0; }
  } else if (e[0] === J.mao && e[3] === J.maoEnch && maxPilha(J.mao) > 1) {
    const poe = Math.min(J.maoQt, maxPilha(J.mao) - e[1]);
    porSlot(c, e[0], e[1] + poe, e[2], e[3]);
    J.maoQt -= poe;
    if (J.maoQt <= 0) { J.mao = 0; J.maoQt = 0; J.maoEnch = 0; }
  } else if (c !== C_ALTAR || J.maoQt === 1) {
    const [a, b, d, en] = [J.mao, J.maoQt, J.maoDur, J.maoEnch];
    J.mao = e[0]; J.maoQt = e[1]; J.maoDur = e[2]; J.maoEnch = e[3];
    porSlot(c, a, b, d, en);
  }
}
export function trocarComBarra(c, b) {
  const e = pegarSlot(c), f = pegarSlot(b);
  if (f[0] && f[1] > 0 && !aceita(c, f[0])) return;
  if (J.estacao === EST_FORNALHA && c === C_REC + 2 && f[0]) return;
  porSlot(c, ...f); porSlot(b, ...e);
}
function moverRapido(c) {
  const e = pegarSlot(c);
  if (!e[0] || e[1] <= 0) return;
  if (c > SEGUNDA) { const sobra = adicionar(e[0], e[1], e[2], e[3]); porSlot(c, sobra > 0 ? e[0] : 0, sobra, e[2], e[3]); return; }
  const destinos = [];
  if (J.estacao === EST_BAU && J.recAberto) for (let k = 0; k < 27; k++) destinos.push(C_REC + k);
  else if (J.estacao === EST_FORNALHA && J.recAberto) {
    if (tempoQueima(e[0]) > 0 && !receitaFornalha(e[0])) destinos.push(C_REC + 1);
    else if (receitaFornalha(e[0])) destinos.push(C_REC + 0);
    else if (tempoQueima(e[0]) > 0) destinos.push(C_REC + 1);
  } else if (J.estacao === EST_ALTAR) {
    if (e[0] === B.SAFIRA) destinos.push(C_ALTAR + 1);
    else if (listaEnc(e[0]).length > 0 && !J.altarS[0][0]) { porSlot(C_ALTAR, e[0], 1, e[2], e[3]); porSlot(c, e[0], e[1] - 1, e[2], e[3]); return; }
  }
  if (!destinos.length) { const ini = c < 9 ? 9 : 0, fim = c < 9 ? 36 : 9; for (let k = ini; k < fim; k++) destinos.push(k); }
  let n = e[1];
  for (let passo = 0; passo < 2 && n > 0; passo++) for (const d of destinos) {
    if (n <= 0) break;
    if (!aceita(d, e[0])) continue;
    const f = pegarSlot(d);
    if (passo === 0 && f[0] === e[0] && f[3] === e[3] && maxPilha(e[0]) > 1 && f[1] < maxPilha(e[0])) {
      const poe = Math.min(n, maxPilha(e[0]) - f[1]); porSlot(d, f[0], f[1] + poe, f[2], f[3]); n -= poe;
    } else if (passo === 1 && (!f[0] || f[1] <= 0)) { porSlot(d, e[0], n, e[2], e[3]); n = 0; }
  }
  porSlot(c, n > 0 ? e[0] : 0, n, e[2], e[3]);
}

// ----- inventário do criativo (abas) -----
const { INV_X, INV_Y, INV_W, INV_H, ABA_W, ABA_H } = C;
const paletaCriativo = () => ITENS_ABA[J.abaCriativo] || [...TODOS_OS_BLOCOS, ...TODOS_OS_ITENS];
function abaNaTela(mx, my) {
  const y = INV_Y - 78;
  for (let i = 0; i < ABAS.length; i++) { const x = INV_X + 10 + i * (ABA_W + 3); if (mx >= x && mx < x + ABA_W && my >= y && my < y + ABA_H) return i; }
  return -1;
}
function itemCriativoNaTela(mx, my) {
  const todos = paletaCriativo();
  for (let i = 0; i < todos.length; i++) { const x = INV_X + 24 + (i % 16) * 56, y = INV_Y + 20 + Math.floor(i / 16) * 56; if (mx >= x && mx < x + 52 && my >= y && my < y + 52) return i; }
  return -1;
}
function desenharInvCriativo() {
  escurecerFundo(120);
  const sobAba = abaNaTela(J.mouseX, J.mouseY);
  for (let i = 0; i < ABAS.length; i++) {
    const x = INV_X + 10 + i * (ABA_W + 3), y = INV_Y - 78, ativa = i === J.abaCriativo;
    ret(x, y, ABA_W, ABA_H + (ativa ? 4 : 0), ativa ? rgb(198, 198, 198) : i === sobAba ? rgb(170, 170, 200) : rgb(140, 140, 140));
    ret(x, y, ABA_W, 2, ativa ? '#fff' : rgb(100, 100, 100)); ret(x, y, 2, ABA_H, ativa ? '#fff' : rgb(100, 100, 100));
    icone(ICONE_ABA[i], x + 4, y + 5, 24);
    texto(ABAS[i], x + 29, y + 22, ABAS[i].length > 9 ? 10 : 12, ativa ? rgb(40, 40, 40) : rgb(230, 230, 230));
  }
  painel(INV_X, INV_Y - 40, INV_W, INV_H + 60);
  const todos = paletaCriativo();
  texto(ABAS[J.abaCriativo] + '  (' + todos.length + ' itens)', INV_X + 24, INV_Y - 10, 20, rgb(60, 60, 60));
  texto('Setas ← → trocam de seção', INV_X + INV_W - 24, INV_Y - 10, 13, rgb(90, 90, 90), 2);
  const sob = itemCriativoNaTela(J.mouseX, J.mouseY);
  for (let i = 0; i < todos.length; i++) {
    const x = INV_X + 24 + (i % 16) * 56, y = INV_Y + 20 + Math.floor(i / 16) * 56;
    ret(x + 2, y + 2, 48, 48, i === sob ? rgb(160, 160, 220) : rgb(139, 139, 139));
    desenharSlot(x, y, 52, todos[i], 1, durabilidadeMax(todos[i]), false);
  }
  texto('Clique num item para pôr no espaço ' + (J.slot + 1) + ' da barra (1-9 troca o espaço, E fecha)', INV_X + INV_W / 2, INV_Y + INV_H + 5, 14, rgb(60, 60, 60), 1);
  if (sob >= 0) dicaFlutuante([NOMES[todos[sob]]]); else if (sobAba >= 0) dicaFlutuante([ABAS[sobAba]]);
}
function cliqueCriativo(mx, my) {
  const a = abaNaTela(mx, my);
  if (a >= 0) { J.abaCriativo = a; return; }
  const i = itemCriativoNaTela(mx, my);
  if (i < 0) return;
  const id = paletaCriativo()[i];
  J.inv[J.slot] = id; J.qt[J.slot] = maxPilha(id); J.dur[J.slot] = durabilidadeMax(id); J.ench[J.slot] = 0;
}

// ----- ALTAR RÚNICO -----
let semEnc = Math.floor(Math.random() * 1e9);
function rndSemente(s) { let a = s | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const itemAltar = () => J.altarS[0][1] > 0 ? J.altarS[0][0] : 0;
function custosAltar() { const r = rndSemente(semEnc * 31 + itemAltar()); return [1 + Math.floor(r() * 8), 9 + Math.floor(r() * 12), 21 + Math.floor(r() * 10)]; }
const ofertaAltar = i => sortearEnc(itemAltar(), custosAltar()[i], rndSemente(semEnc * 977 + itemAltar() * 13 + i));
const itemEncantavel = () => itemAltar() && listaEnc(itemAltar()).length > 0 && !temAlgumEnc(itemAltar(), J.altarS[0][3]);
const safirasNoAltar = () => J.altarS[1][0] === B.SAFIRA ? J.altarS[1][1] : 0;
const podePagarOferta = i => itemEncantavel() && (J.modo === CRIATIVO || (J.xpNivel >= custosAltar()[i] && safirasNoAltar() >= i + 1));
function encantarOferta(i) {
  const id = itemAltar();
  if (!id) { avisar('Coloque uma ferramenta, arma ou escudo no espaço da esquerda!'); return; }
  if (temAlgumEnc(id, J.altarS[0][3])) { avisar('Esse item já está encantado!'); return; }
  if (!itemEncantavel()) { avisar('Esse item não pode ser encantado.'); return; }
  const custo = custosAltar()[i];
  if (J.modo !== CRIATIVO) {
    if (J.xpNivel < custo) { avisar('Você precisa de nível ' + custo + ' de XP!'); return; }
    if (safirasNoAltar() < i + 1) { avisar('Coloque ' + (i + 1) + ' Safira' + (i > 0 ? 's' : '') + ' no espaço do meio!'); return; }
    J.altarS[1][1] -= i + 1; if (J.altarS[1][1] <= 0) J.altarS[1].fill(0);
    J.xpNivel -= i + 1;
  }
  J.altarS[0][3] = ofertaAltar(i);
  semEnc = Math.floor(Math.random() * 1e9);
  avisar('✨ ' + NOMES[id] + ': ' + descricaoEnc(id, J.altarS[0][3]));
}
function bencaoPrimordial() {
  const id = itemAltar();
  if (!id || !temAlgumEnc(id, J.altarS[0][3])) { avisar('Primeiro encante o item!'); return; }
  if (J.modo !== CRIATIVO) { if (contar(B.ESCAMA_PRIMORDIAL) < 1) { avisar('Você precisa de 1x ' + NOMES[B.ESCAMA_PRIMORDIAL] + '!'); return; } remover(B.ESCAMA_PRIMORDIAL, 1); }
  let e = J.altarS[0][3];
  for (const enc of listaEnc(id)) { const n = nivelEnc(id, e, enc); if (n > 0 && n < E.MAX_ENC[enc]) e = comEnc(id, e, enc, n + 1); }
  J.altarS[0][3] = e;
  avisar('✨ Bênção Primordial! ' + descricaoEnc(id, e));
}
const retOferta = i => [painelX + 16 + 160, areaY + 4 + i * 50, PW - 32 - 160, 44];
const retBencao = () => [painelX + 16 + 160, areaY + 154, PW - 32 - 160, 32];
const dentroR = (r, mx, my) => mx >= r[0] && mx < r[0] + r[2] && my >= r[1] && my < r[1] + r[3];
function desenharAltarPainel(x0, y) {
  const cinza = rgb(64, 64, 64);
  texto('Item', x0 + 20, y + 42, 12, cinza); texto('Safiras', x0 + 20 + SL + 10, y + 42, 12, cinza);
  texto('XP: nível ' + J.xpNivel, x0 + 14, y + 135, 14, rgb(40, 130, 30));
  if (J.modo === CRIATIVO) texto('(Criativo: grátis)', x0 + 14, y + 155, 12, cinza);
  ret(retOferta(0)[0] - 6, y, retOferta(0)[2] + 12, 152, rgb(110, 80, 60));
  const temItem = itemAltar() !== 0;
  for (let i = 0; i < 3; i++) {
    const r = retOferta(i), pode = podePagarOferta(i), sob = dentroR(r, J.mouseX, J.mouseY);
    ret(r[0], r[1], r[2], r[3], !temItem || !itemEncantavel() ? rgb(80, 70, 60) : pode ? (sob ? rgb(225, 205, 160) : rgb(205, 185, 140)) : rgb(140, 120, 100));
    moldura(r[0], r[1], r[2], r[3], rgb(60, 45, 35));
    if (!temItem || !itemEncantavel()) continue;
    ret(r[0] + 4, r[1] + 4, 36, 36, pode ? rgb(60, 160, 40) : rgb(90, 90, 90));
    texto('' + custosAltar()[i], r[0] + 22, r[1] + 29, 16, '#fff', 1);
    for (let k = 0; k <= i; k++) icone(B.SAFIRA, r[0] + 46 + k * 15, r[1] + 26, 16);
    let d = dicaEnc(itemAltar(), ofertaAltar(i));
    if (d.length > 22) d = d.substring(0, 21) + '…';
    texto(d, r[0] + 46, r[1] + 20, 13, pode ? rgb(40, 30, 60) : rgb(70, 60, 60));
  }
  const b = retBencao(), podeB = temItem && temAlgumEnc(itemAltar(), J.altarS[0][3]);
  ret(b[0], b[1], b[2], b[3], podeB ? (dentroR(b, J.mouseX, J.mouseY) ? rgb(190, 140, 255) : rgb(150, 100, 220)) : rgb(120, 110, 130));
  icone(B.ESCAMA_PRIMORDIAL, b[0] + 6, b[1] + 4, 24);
  texto('Bênção Primordial', b[0] + 36, b[1] + 22, 14, '#fff');
  if (podeB) texto('✨ ' + descricaoEnc(itemAltar(), J.altarS[0][3]), x0, y + 176, 11, rgb(110, 50, 170));
}
function dicaDoAltar() {
  for (let i = 0; i < 3; i++) if (dentroR(retOferta(i), J.mouseX, J.mouseY) && itemEncantavel()) {
    const c = custosAltar()[i], s = i > 0 ? 's' : '';
    dicaFlutuante([dicaEnc(itemAltar(), ofertaAltar(i)), '  Precisa: nível ' + c + ' de XP e ' + (i + 1) + ' Safira' + s, '  Gasta: ' + (i + 1) + ' níve' + (i > 0 ? 'is' : 'l') + ' e ' + (i + 1) + ' Safira' + s, '  Pode vir mais de um encantamento!']);
    return;
  }
  if (dentroR(retBencao(), J.mouseX, J.mouseY)) dicaFlutuante(['Bênção Primordial', '  +1 nível em cada encantamento', '  Gasta 1 Escama Primordial (do inventário)']);
}
function cliqueAltar(mx, my) {
  for (let i = 0; i < 3; i++) if (dentroR(retOferta(i), mx, my)) { encantarOferta(i); return true; }
  if (dentroR(retBencao(), mx, my)) { bencaoPrimordial(); return true; }
  return false;
}

// =====================================================================
//  TROCAS COM OS ALDEÕES (novo!)
// =====================================================================
const TROCAS = [
  [[B.GRAVETO, 16], [B.BARRA_COBRE, 2]], [[B.FRUTINHA, 8], [B.CARNE, 3]], [[B.CARVAO, 6], [B.BARRA_FERRO, 2]],
  [[B.ALGODAO, 6], [B.LA_BRANCA, 3]], [[B.BARRA_OURO, 3], [B.SAFIRA, 1]], [[B.LA_BRANCA, 4], [B.ITEM_CAMA, 1]],
  [[B.BARRA_FERRO, 4], [B.ESCUDO, 1]], [[B.RUBI, 1], [B.CARGA_VENTO, 4]], [[B.CARNE, 4], [B.BATERIA, 1]],
  [[B.PEDREGULHO, 32], [B.BARRA_FERRO, 1]], [[B.TABUAS, 20], [B.BARRA_OURO, 1]], [[B.BARRA_COBRE, 6], [B.OVO_INI + 2, 1]],
  [[B.ENGRENAGEM, 4], [B.CARGA_VENTO, 3]], [[B.PO_BRASA, 3], [B.LAMPADA, 2]], [[B.BARRA_OURO, 6], [B.OVO_INI + 4, 1]],
  [[B.COGUMELO, 4], [B.LEITE, 2]], [[B.FRAG_CRISTAL, 3], [B.SAFIRA, 1]], [[B.TRONCO, 12], [B.ITEM_PORTA, 2]],
];
let aldeaoAberto = null;
export function abrirTrocas(c) {
  if (!c.trocas) {
    const r = rndSemente(c.semente || Math.floor(c.x * 1000 + c.z));
    const idx = new Set();
    while (idx.size < 3) idx.add(Math.floor(r() * TROCAS.length));
    c.trocas = [...idx].map(i => TROCAS[i]);
  }
  aldeaoAberto = c;
  abrirTela(T_ALDEAO);
}
const retTroca = i => [JL / 2 - 230, 210 + i * 70, 460, 60];
function desenharTrocas() {
  escurecerFundo(120);
  painel(JL / 2 - 260, 130, 520, 330);
  texto('Aldeão', JL / 2 - 240, 168, 20, rgb(64, 64, 64));
  texto('Clique numa troca para trocar (E ou ESC fecha)', JL / 2 + 240, 168, 12, rgb(90, 90, 90), 2);
  const c = aldeaoAberto;
  c.trocas.forEach(([dar, ganhar], i) => {
    const r = retTroca(i), pode = J.modo === CRIATIVO || contar(dar[0]) >= dar[1], sob = dentroR(r, J.mouseX, J.mouseY);
    ret(r[0], r[1], r[2], r[3], pode ? (sob ? rgb(200, 230, 170) : rgb(170, 205, 145)) : rgb(160, 130, 120));
    moldura(r[0], r[1], r[2], r[3], rgb(70, 70, 70), 2);
    desenharSlot(r[0] + 10, r[1] + 5, 50, dar[0], dar[1], durabilidadeMax(dar[0]), true);
    texto(NOMES[dar[0]], r[0] + 66, r[1] + 36, 13, rgb(40, 40, 40));
    desenharSeta(r[0] + 200, r[1] + 14, pode ? 1 : 0);
    desenharSlot(r[0] + 270, r[1] + 5, 50, ganhar[0], ganhar[1], durabilidadeMax(ganhar[0]), true);
    texto(NOMES[ganhar[0]], r[0] + 326, r[1] + 36, 13, rgb(40, 40, 40));
  });
  texto('Você tem: ' + c.trocas.map(t => contar(t[0][0]) + 'x ' + NOMES[t[0][0]]).join('  •  '), JL / 2, 440, 12, rgb(70, 70, 70), 1);
}
function cliqueTrocas(mx, my) {
  aldeaoAberto.trocas.forEach(([dar, ganhar], i) => {
    if (!dentroR(retTroca(i), mx, my)) return;
    if (J.modo !== CRIATIVO && contar(dar[0]) < dar[1]) { avisar('Você precisa de ' + dar[1] + 'x ' + NOMES[dar[0]] + '!'); return; }
    if (J.modo !== CRIATIVO) remover(dar[0], dar[1]);
    jogo.guardarItem(ganhar[0], ganhar[1]);
    aldeaoAberto.hmm = 1.5;
    avisar('Troca feita! +' + ganhar[1] + ' ' + NOMES[ganhar[0]]);
  });
}

// =====================================================================
//  CHAT E COMANDOS (Chat.java)
// =====================================================================
export function chat(txt, corTexto = '#fff') { J.chatLinhas.push({ txt, cor: corTexto, quando: J.tempo }); if (J.chatLinhas.length > 100) J.chatLinhas.shift(); }
const info = t => chat(t, rgb(200, 230, 255));
const erro = t => chat(t, rgb(255, 150, 150));
function desenharChat(aberto) {
  const base = aberto ? JA - 48 : JA - 130;
  let linhas = 0;
  for (let i = J.chatLinhas.length - 1; i >= 0 && linhas < 10; i--) {
    const m = J.chatLinhas[i], idade = J.tempo - m.quando;
    if (!aberto && idade > 10) break;
    const alfa = aberto ? 1 : Math.max(0, Math.min(1, 10 - idade));
    const y = base - linhas * 22;
    ret(8, y - 17, 660, 22, rgb(0, 0, 0, 110 * alfa));
    texto(m.txt, 14, y, 15, m.cor, 0, alfa);
    linhas++;
  }
  if (aberto) {
    ret(8, JA - 36, JL - 16, 28, rgb(0, 0, 0, 170));
    texto(J.chatTexto + (Math.floor(J.tempo * 2) % 2 === 0 ? '_' : ''), 14, JA - 16, 16, '#fff');
    texto('Enter envia  •  ESC fecha  •  setas ↑↓ repetem  •  /ajuda mostra os comandos', JL - 14, JA - 44, 13, rgb(200, 200, 200), 2);
  }
}
function itemPorNome(nome) {
  const n = normalizar(nome);
  for (let id = 1; id < MAX_ID; id++) if (NOMES[id] && !ehPorta(id) && !ehCama(id) && normalizar(NOMES[id]) === n) return id;
  for (let id = 1; id < MAX_ID; id++) if (NOMES[id] && !ehPorta(id) && !ehCama(id) && normalizar(NOMES[id]).startsWith(n)) return id;
  return -1;
}
function criaturaPorNome(nome) {
  const n = normalizar(nome);
  for (let t = 0; t < T.NOMES_CRIATURA.length; t++) if (t !== T.CAIXINHA && normalizar(T.NOMES_CRIATURA[t]) === n) return t;
  for (let t = 0; t < T.NOMES_CRIATURA.length; t++) if (t !== T.CAIXINHA && n.length >= 4 && normalizar(T.NOMES_CRIATURA[t]).startsWith(n)) return t;
  return -1;
}
const coord = (txt, atual) => txt.startsWith('~') ? atual + (txt.length > 1 ? Number(txt.substring(1)) : 0) : Number(txt);
export function enviarChat(texto) {
  texto = texto.trim();
  if (!texto) return;
  J.chatHistorico.push(texto);
  if (!texto.startsWith('/')) { rede.enviar({ t: 'chat', txt: texto }); return; }
  const p = texto.substring(1).split(/\s+/), cmd = normalizar(p[0]), resto = p.slice(1).join(' ');
  switch (cmd) {
    case 'ajuda': {
      const lista = [...C.COMANDOS, ['vila', '', 'mostra onde fica a vila mais perto']];
      const pag = Math.max(1, Number(p[1]) || 1), por = 8, total = Math.ceil(lista.length / por);
      info(`Comandos (página ${Math.min(pag, total)}/${total}, use /ajuda ${Math.min(pag + 1, total)}):`);
      for (const c of lista.slice((pag - 1) * por, pag * por)) info('  /' + c[0] + ' ' + c[1] + ' - ' + c[2]);
      break;
    }
    case 'modo': {
      const m = ['sobrevivencia', 'criativo', 'aventura', 'espectador'].findIndex(x => x.startsWith(normalizar(p[1] || '')));
      if (m < 0 || !p[1]) erro('Use: /modo sobrevivencia | criativo | aventura | espectador'); else jogo.mudarModo(m);
      break;
    }
    case 'dar': {
      let n = 1, nome = resto;
      const ult = p[p.length - 1];
      if (p.length > 2 && /^\d+$/.test(ult)) { n = Math.min(64 * 36, Number(ult)); nome = p.slice(1, -1).join(' '); }
      const id = itemPorNome(nome);
      if (id < 0) { erro('Não conheço o item "' + nome + '". Veja /itens'); break; }
      const sobra = adicionar(id, n, 0);
      info('Você ganhou ' + (n - sobra) + 'x ' + NOMES[id]);
      break;
    }
    case 'itens': {
      const todos = [...TODOS_OS_BLOCOS, ...TODOS_OS_ITENS].map(i => NOMES[i]);
      const pag = Math.max(1, Number(p[1]) || 1), por = 30, total = Math.ceil(todos.length / por);
      info(`Itens (página ${pag}/${total}): ` + todos.slice((pag - 1) * por, pag * por).join(', '));
      break;
    }
    case 'criar': {
      let n = 1, nome = resto;
      if (p.length > 2 && /^\d+$/.test(p[p.length - 1])) { n = Math.min(20, Number(p[p.length - 1])); nome = p.slice(1, -1).join(' '); }
      const t = criaturaPorNome(nome);
      if (t < 0) { erro('Não conheço a criatura "' + nome + '". Ex.: ' + T.NOMES_CRIATURA.filter((_, i) => i !== T.CAIXINHA).join(', ')); break; }
      for (let i = 0; i < n; i++) {
        const c = criarCriatura(t, J.px + Math.sin(J.yaw) * 3 + (rnd() - 0.5), J.py + 0.5, J.pz + Math.cos(J.yaw) * 3 + (rnd() - 0.5));
        if (t === T.PRIMUS) { c.rastro = []; for (let k = 60; k >= 0; k--) c.rastro.push([c.x, c.y, c.z - k * 0.5]); }
        if (t === T.ALDEAO || t === T.GOLEM) { c.casaX = c.x; c.casaZ = c.z; }
      }
      info(n + 'x ' + T.NOMES_CRIATURA[t] + ' criado(s)!');
      break;
    }
    case 'limparcriaturas': J.criaturas = J.criaturas.filter(c => c.tipo === T.CAIXINHA); info('Todas as criaturas sumiram.'); break;
    case 'tp':
      if (p.length < 4) { erro('Use: /tp <x> <y> <z>   (~ = aqui)'); break; }
      J.px = coord(p[1], J.px); J.py = coord(p[2], J.py); J.pz = coord(p[3], J.pz); J.vy = 0; J.alturaQueda = J.py;
      info(`Teleportado para ${J.px.toFixed(1)} ${J.py.toFixed(1)} ${J.pz.toFixed(1)}`);
      break;
    case 'onde': info(`Você está em X ${J.px.toFixed(1)}  Y ${J.py.toFixed(1)}  Z ${J.pz.toFixed(1)} (${NOMES_DIM[J.dimAtual]})`); break;
    case 'inicio': J.px = J.spawnX; J.py = J.spawnY; J.pz = J.spawnZ; J.vy = 0; info('De volta ao começo!'); break;
    case 'definirinicio': J.spawnX = J.px; J.spawnY = J.py; J.spawnZ = J.pz; info('Ponto inicial definido aqui.'); break;
    case 'hora': {
      const nomes = { manha: 0.04, meiodia: 0.25, tarde: 0.4, pordosol: 0.48, noite: 0.6, meianoite: 0.75 };
      let v = nomes[normalizar(p[1] || '')];
      if (v === undefined && p[1] !== undefined && !isNaN(Number(p[1]))) v = ((Number(p[1]) - 6) / 24 + 1) % 1;
      if (v === undefined) { erro('Use: /hora manha | meiodia | tarde | noite | meianoite | 0-24'); break; }
      rede.enviar({ t: 'hora', v });
      break;
    }
    case 'ciclo': rede.enviar({ t: 'ciclo', v: normalizar(p[1] || '') !== 'parar' }); break;
    case 'dificuldade': {
      const d = ['pacifico', 'facil', 'normal', 'dificil'].findIndex(x => x.startsWith(normalizar(p[1] || 'x')));
      if (d < 0) erro('Use: /dificuldade pacifico | facil | normal | dificil'); else { J.dificuldade = d; info('Dificuldade: ' + C.NOMES_DIFIC[d]); salvarOpcoes(); }
      break;
    }
    case 'curar': J.vida = 20; J.energia = 20; J.fogo = 0; info('Vida e energia cheias!'); break;
    case 'limpar': J.inv.fill(0); J.qt.fill(0); J.ench.fill(0); info('Inventário vazio.'); break;
    case 'voar': if (J.modo === CRIATIVO || J.modo === ESPECTADOR) { J.voando = !J.voando; info(J.voando ? 'Voando!' : 'Parou de voar.'); } else erro('Só no modo Criativo.'); break;
    case 'manteritens': J.manterItens = normalizar(p[1] || '') === 'sim'; info('Manter itens ao desligar: ' + (J.manterItens ? 'sim' : 'não')); break;
    case 'nome': if (resto) { J.nomeJogador = resto.slice(0, 16); rede.enviar({ t: 'nome', nome: J.nomeJogador }); info('Agora você se chama ' + J.nomeJogador); } break;
    case 'bum': jogo.explodir(J.px + Math.sin(J.yaw) * 4, J.py + 1, J.pz + Math.cos(J.yaw) * 4, 2.6, 'brincou com /bum'); break;
    case 'dimensao': {
      const d = ['superficie', 'nethermain', 'origin'].findIndex(x => x.startsWith(normalizar(p[1] || 'x')) || ('the' + x).startsWith(normalizar(p[1] || 'x')));
      if (d < 0) erro('Use: /dimensao superficie | nethermain | origin'); else if (d === J.dimAtual) info('Você já está aí!'); else jogo.viajar(d);
      break;
    }
    case 'coords': J.mostrarCoords = !J.mostrarCoords; break;
    case 'desligar': jogo.machucar(1000, 'desligou'); break;
    case 'bioma': if (J.dimAtual === SUPERFICIE) info('Você está no bioma ' + NOMES_BIOMA[mundo.atual.gerador.bioma(Math.floor(J.px), Math.floor(J.pz))]); else info('Aqui não tem biomas.'); break;
    case 'localizar': case 'vila': localizar(cmd === 'vila' ? 'vila' : normalizar(p[1] || '')); break;
    case 'semente': info('Semente do mundo: ' + J.semente); break;
    case 'online': rede.enviar({ t: 'online' }); break;
    case 'xp': { const n = Number(p[1]); if (!n) erro('Use: /xp <níveis>'); else { J.xpNivel = Math.max(0, J.xpNivel + n); info('Nível de XP: ' + J.xpNivel); } break; }
    case 'encantar': {
      const id = J.inv[J.slot];
      if (!id || !listaEnc(id).length) { erro('Segure uma ferramenta, arma ou escudo na mão.'); break; }
      let nv = 1, nome = resto;
      if (p.length > 2 && /^\d+$/.test(p[p.length - 1])) { nv = Number(p[p.length - 1]); nome = p.slice(1, -1).join(' '); }
      const enc = encPorNome(nome);
      if (enc < 0 || !listaEnc(id).includes(enc)) { erro('Esse encantamento não serve para esse item. Pode: ' + listaEnc(id).map(e => E.NOME_ENC[e]).join(', ')); break; }
      J.ench[J.slot] = comEnc(id, J.ench[J.slot], enc, Math.min(nv, E.MAX_ENC[enc]));
      info('✨ ' + NOMES[id] + ': ' + descricaoEnc(id, J.ench[J.slot]));
      break;
    }
    case 'pvp': rede.enviar({ t: 'pvp', v: normalizar(p[1] || '') !== 'desligar' }); break;
    case 'cama': info(J.temCama ? `Sua cama: X ${J.camaX}  Y ${J.camaY}  Z ${J.camaZ}` : 'Você ainda não dormiu em nenhuma cama.'); break;
    default: erro('Comando desconhecido. Digite /ajuda');
  }
}
function localizar(alvo) {
  if (J.dimAtual !== SUPERFICIE) { erro('Só dá para localizar na Superfície.'); return; }
  const g = mundo.atual.gerador, bx = Math.floor(J.px), bz = Math.floor(J.pz);
  if (alvo.startsWith('vila') || alvo === 'aldeia') {
    let melhor = null, dm = 1e18;
    const rx0 = Math.floor(Math.floor(bx / 16) / 20), rz0 = Math.floor(Math.floor(bz / 16) / 20);
    for (let rx = rx0 - 3; rx <= rx0 + 3; rx++) for (let rz = rz0 - 3; rz <= rz0 + 3; rz++) {
      const v = g.centroDaVila(rx, rz);
      if (!v) continue;
      const d = Math.hypot(v.x - bx, v.z - bz);
      if (d < dm) { dm = d; melhor = v; }
    }
    if (!melhor) { erro('Nenhuma vila por perto. Ande mais um pouco!'); return; }
    info(`Vila mais perto: X ${melhor.x}  Z ${melhor.z}  (${Math.round(dm)} blocos)`);
    info(`Para ir até lá: /tp ${melhor.x} ${melhor.h + 2} ${melhor.z + 3}`);
    return;
  }
  if (alvo.startsWith('santu') || alvo.startsWith('portal') || alvo.startsWith('estrut')) {
    const rx0 = Math.floor(Math.floor(bx / 16) / 16), rz0 = Math.floor(Math.floor(bz / 16) / 16);
    let bxx = 0, bzz = 0, melhor = 1e18;
    for (let rx = rx0 - 2; rx <= rx0 + 2; rx++) for (let rz = rz0 - 2; rz <= rz0 + 2; rz++) {
      const p = g.pedacoDoSantuario(rx, rz), x = p[0] * 16 + 7, z = p[1] * 16 + 7, d = Math.hypot(x - bx, z - bz);
      if (d < melhor) { melhor = d; bxx = x; bzz = z; }
    }
    info(`Santuário Perdido mais perto: X ${bxx}  Z ${bzz}  (${Math.round(melhor)} blocos)`);
    info(`Para ir até lá: /tp ${bxx} ~ ${bzz - 6}   (dentro tem o Portal de Nethermain!)`);
    return;
  }
  const b = NOMES_BIOMA.findIndex(n => normalizar(n).startsWith(alvo));
  if (b < 0 || !alvo) { erro('Use: /localizar <bioma|santuario|vila>'); return; }
  for (let r = 0; r <= 12000; r += 32) for (let dx = -r; dx <= r; dx += 32) for (let dz = -r; dz <= r; dz += 32) {
    if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
    if (g.bioma(bx + dx, bz + dz) === b) { info(`${NOMES_BIOMA[b]} mais perto: X ${bx + dx}  Z ${bz + dz}`); return; }
  }
  erro('Não achei esse bioma por perto.');
}

// =====================================================================
//  DESENHAR TUDO E OS CLIQUES
// =====================================================================
export function desenharUI() {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, telaUI.width, telaUI.height);
  g.restore();
  const noJogo = dentroDoMundo();
  if (noJogo && J.danoPiscar > 0 && (J.tela === T_JOGO || J.tela === T_CHAT)) ret(-ox / escala, -oy / escala, innerWidth / escala, innerHeight / escala, rgb(255, 0, 0, J.danoPiscar * 200));
  if (noJogo && J.flashBranco > 0) ret(-ox / escala, -oy / escala, innerWidth / escala, innerHeight / escala, rgb(255, 255, 240, Math.min(1, J.flashBranco) * 220));
  if (noJogo && J.naAgua) ret(-ox / escala, -oy / escala, innerWidth / escala, innerHeight / escala, rgb(30, 79, 180, 120));
  switch (J.tela) {
    case T_MENU: desenharMenu(); break;
    case T_OPCOES: escurecerFundo(150); titulo('Opções', 110); break;
    case T_JOGO: desenharHud(); desenharChat(false); break;
    case T_CHAT: desenharHud(); desenharChat(true); break;
    case T_PAUSA: desenharHud(); escurecerFundo(140); titulo('Jogo pausado', 150); texto('Mande este endereço para os amigos: ' + location.origin, JL / 2, 520, 16, rgb(220, 220, 255), 1); break;
    case T_MORTE:
      ret(-ox / escala, -oy / escala, innerWidth / escala, innerHeight / escala, rgb(140, 0, 0, 120));
      texto('Você morreu!', JL / 2, 220, 56, '#fff', 1);
      texto(J.manterItens ? 'Não se preocupe: ele guardou todos os seus itens.' : 'Seus itens ficaram numa Caixinha onde você caiu. Busque em até 5 minutos!', JL / 2, 270, 20, rgb(255, 220, 220), 1);
      break;
    case T_INVENTARIO: desenharHud(); if (J.modo === CRIATIVO && J.estacao === EST_INVENTARIO) desenharInvCriativo(); else desenharInventario(); break;
    case T_ALDEAO: desenharHud(); desenharTrocas(); break;
    case T_CONECTANDO: escurecerFundo(170); titulo(J.statusConexao || 'Conectando...', 300); texto('.'.repeat(1 + Math.floor(J.tempo * 3) % 3), JL / 2, 350, 30, '#fff', 1); break;
  }
  desenharBotoes();
  if (J.opMostrarFps && J.tela !== T_MENU && !J.mostrarDebug) texto('FPS: ' + J.fps, JL - 12, 26, 18, '#fff', 2);
  if (J.avisoTempo > 0 && (J.tela === T_JOGO || J.tela === T_CHAT || J.tela === T_INVENTARIO || J.tela === T_ALDEAO)) {
    texto(J.aviso, JL / 2, J.tela === T_INVENTARIO ? (J.modo === CRIATIVO && J.estacao === EST_INVENTARIO ? 575 : 30) : JA / 2 - 120, 22, rgb(255, 255, 102), 1, Math.max(0, Math.min(1, J.avisoTempo)));
  }
}
export function cliqueUI(mx, my, botaoMouse) {
  if (cliqueBotoes(mx, my)) return true;
  if (J.tela === T_MENU) { editandoNome = mx >= JL / 2 - 200 && mx < JL / 2 + 200 && my >= 250 && my < 290; return true; }
  if (J.tela === T_INVENTARIO) {
    if (J.modo === CRIATIVO && J.estacao === EST_INVENTARIO) cliqueCriativo(mx, my);
    else cliqueTela(mx, my, botaoMouse === 0, botaoMouse === 2, shift());
    return true;
  }
  if (J.tela === T_ALDEAO) { cliqueTrocas(mx, my); return true; }
  return false;
}
// O que está embaixo do mouse no inventário (para as teclas 1-9)
export function slotSobMouse() { calcularTela(); return slotEm(J.mouseX, J.mouseY); }
export function letraNoMenu(e) {
  if (J.tela !== T_MENU || !editandoNome) return false;
  if (e.key === 'Backspace') J.nomeJogador = J.nomeJogador.slice(0, -1);
  else if (e.key === 'Enter') { botoes[0]?.acao(); }
  else if (e.key.length === 1 && J.nomeJogador.length < 16 && /[\p{L}\p{N} _-]/u.test(e.key)) J.nomeJogador += e.key;
  return true;
}
export function rodinhaUI(d) {
  if (J.tela === T_INVENTARIO && J.livroAberto) J.livroPagina += Math.sign(d);
}
