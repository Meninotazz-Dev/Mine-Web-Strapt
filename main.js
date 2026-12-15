// =====================================================================
//  main.js — liga tudo: o "loop" do jogo (60 vezes por segundo),
//  o teclado e o mouse. (Jogo.java e Entrada.java)
// =====================================================================
import { B, T, C, SKINS_PRONTAS, SUPERFICIE, CRIATIVO, ESPECTADOR, liquido, ICONES, maxPilha, durabilidadeMax } from './dados.js';
import {
  J, mundo, criarMundo, pegar, topo, colide, OLHOS, SEGUNDA, T_MENU, T_JOGO, T_PAUSA, T_MORTE, T_INVENTARIO, T_CHAT, T_OPCOES,
  T_CONECTANDO, T_ALDEAO, EST_INVENTARIO, dentroDoMundo, avisar, shift, tecla,
} from './estado.js';
import { ajustarTamanho, atualizarPedacos, desenharMundo, desenharMaos, limparMalhas } from './render.js';
import { atualizarModelos } from './modelos.js';
import * as jogo from './jogo.js';
import { atualizarCriaturas, mirar, lancarRaio } from './criaturas.js';
import * as ui from './ui.js';
import { rede, salvarJogador, codigoDaMinhaSkin } from './rede.js';

// ---------------------------------------------------------------------
//  Começo
// ---------------------------------------------------------------------
ui.carregarOpcoes();
try {
  J.nomeJogador = localStorage.getItem('ms_nome') || '';
  const dados = localStorage.getItem('ms_skin_propria');
  if (dados) { const img = new Image(); img.src = dados; await img.decode(); J.skinPropria = img; J.skinPropriaDados = dados; }
  J.skinIndice = Number(localStorage.getItem('ms_skin') || 0);
} catch { }
if (J.skinIndice >= SKINS_PRONTAS.length && !J.skinPropria) J.skinIndice = 0;
J.minhaSkin = J.skinIndice < SKINS_PRONTAS.length ? SKINS_PRONTAS[J.skinIndice] : J.skinPropria;

function redimensionar() { ajustarTamanho(); ui.ajustarUI(); }
addEventListener('resize', redimensionar);
redimensionar();

// Um mundo bonito no fundo do menu
const sementeMenu = Math.floor(Math.random() * 1e9);
criarMundo(sementeMenu);
{
  const [sx, sz] = mundo.atual.gerador.lugarDeNascer();
  J.px = sx + 0.5; J.pz = sz + 0.5; J.py = topo(sx, sz) + 3;
}
ui.definirAoEntrar(() => rede.conectar());
ui.abrirTela(T_MENU);
document.getElementById('carregando').style.display = 'none';

// Enviar uma skin própria (PNG 64 x 64 ou 64 x 32)
document.getElementById('arquivoSkin').addEventListener('change', async e => {
  const f = e.target.files[0];
  if (!f) return;
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
  const img = new Image(); img.src = url; await img.decode();
  if (img.width !== 64 || (img.height !== 64 && img.height !== 32)) { J.dicaTela = 'A skin precisa ter 64 x 64 pixels (formato do Minecraft).'; return; }
  // skin antiga (64 x 32): copia braço e perna para o lado esquerdo
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  if (img.height === 32) { g.save(); g.drawImage(img, 0, 16, 16, 16, 16, 48, 16, 16); g.drawImage(img, 40, 16, 16, 16, 32, 48, 16, 16); g.restore(); }
  const dados = c.toDataURL('image/png');
  const final = new Image(); final.src = dados; await final.decode();
  J.skinPropria = final; J.skinPropriaDados = dados; J.skinIndice = SKINS_PRONTAS.length; J.minhaSkin = final;
  try { localStorage.setItem('ms_skin_propria', dados); localStorage.setItem('ms_skin', J.skinIndice); } catch { }
  J.dicaTela = 'Skin carregada!';
  if (J.online) rede.enviar({ t: 'skin', skin: codigoDaMinhaSkin() });
});

// ---------------------------------------------------------------------
//  O LOOP
// ---------------------------------------------------------------------
let antes = performance.now(), quadros = 0, tempoFps = 0, envioPos = 0, envioSalvar = 0, relogioBioma = 0;
const cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
function quadro(agora) {
  requestAnimationFrame(quadro);
  const dt = Math.min(0.05, (agora - antes) / 1000);
  antes = agora;
  J.tempo += dt;
  quadros++; tempoFps += dt;
  if (tempoFps >= 0.5) { J.fps = Math.round(quadros / tempoFps); quadros = 0; tempoFps = 0; }

  const noJogo = J.online && J.tela !== T_MENU && J.tela !== T_CONECTANDO;
  if (noJogo) {
    if (J.cicloDia) J.tempoDia = (J.tempoDia + dt / C.DURACAO_DIA) % 1;
    if (J.tela !== T_MORTE) {
      jogo.atualizarJogador(dt);
      jogo.atualizarAcoes(dt);
    }
    atualizarCriaturas(dt);
    jogo.atualizarItensSoltos(dt);
    jogo.atualizarCargas(dt);
    jogo.atualizarFornalhaAberta(dt);
    for (const k of ['avisoTempo', 'danoPiscar', 'flashBranco', 'golpeTempo', 'xpTexto', 'invencivel', 'escudoDesativado']) if (J[k] > 0) J[k] = Math.max(0, J[k] - dt);
    J.tremor = Math.max(0, J.tremor - dt * 1.5);
    J.soco = Math.max(0, J.soco - dt * 3.5);
    // rede: posição 10 vezes por segundo
    envioPos += dt;
    if (envioPos > 0.1) {
      envioPos = 0;
      const naMao = jogo.armaNaMao();
      rede.enviar({ t: 'pos', x: +J.px.toFixed(3), y: +J.py.toFixed(3), z: +J.pz.toFixed(3), yaw: +J.yaw.toFixed(3), pitch: +J.pitch.toFixed(3), dim: J.dimAtual,
        naMao, off: J.qt[SEGUNDA] > 0 ? J.inv[SEGUNDA] : 0, pernas: +J.pernas.toFixed(2), soco: J.socouRede ? 1 : 0,
        f: ((shift() && !J.voando) ? 1 : 0) | (jogo.bloqueando() ? 2 : 0) | (J.tela === T_MORTE ? 4 : 0) });
      J.socouRede = false;
    }
    envioSalvar += dt;
    if (envioSalvar > 5) { envioSalvar = 0; salvarJogador(); }
    relogioBioma += dt;
    if (relogioBioma > 0.5 && J.dimAtual === SUPERFICIE) { relogioBioma = 0; J.biomaAtual = mundo.atual.gerador.bioma(Math.floor(J.px), Math.floor(J.pz)); }
  } else {
    // menu: a câmera gira devagar sobre o mundo
    J.yaw += dt * 0.05; J.pitch = -0.15;
    J.tempoDia = 0.2;
  }
  // a câmera (1ª pessoa, 3ª pessoa atrás ou de frente)
  const agacha = shift() && !J.voando && J.tela === T_JOGO ? 0.25 : 0;
  const ox = J.px, oy = J.py + OLHOS - agacha - (J.dormindo ? 1.3 : 0), oz = J.pz;
  const pfx = Math.cos(J.pitch) * Math.sin(J.yaw), pfy = Math.sin(J.pitch), pfz = Math.cos(J.pitch) * Math.cos(J.yaw);
  cam.yaw = J.yaw; cam.pitch = J.pitch;
  if (J.camModo === 0 || !noJogo) { cam.x = ox; cam.y = oy; cam.z = oz; }
  else {
    const sinal = J.camModo === 1 ? -1 : 1;
    let dist = 4;
    const bate = lancarRaio(ox, oy, oz, pfx * sinal, pfy * sinal, pfz * sinal, dist);
    if (bate < dist) dist = Math.max(0.3, bate - 0.25);
    cam.x = ox + pfx * dist * sinal; cam.y = oy + pfy * dist * sinal; cam.z = oz + pfz * dist * sinal;
    if (J.camModo === 2) { cam.yaw = J.yaw + Math.PI; cam.pitch = -J.pitch; }
  }
  if (J.tremor > 0) { cam.yaw += (Math.random() - 0.5) * J.tremor * 0.08; cam.pitch += (Math.random() - 0.5) * J.tremor * 0.08; }
  J.naAgua = liquido(pegar(cam.x, cam.y, cam.z)) && noJogo;
  if (noJogo && J.tela !== T_MORTE) mirar(cam); else J.alvoX = -2147483648;

  atualizarPedacos(noJogo ? 2 : 3);
  atualizarModelos(dt);
  desenharMundo(cam);
  desenharMaos({ naMao: jogo.armaNaMao(), off: J.qt[SEGUNDA] > 0 ? J.inv[SEGUNDA] : 0, defendendo: jogo.bloqueando(),
    soco: J.soco, pernas: J.pernas, skin: J.minhaSkin || SKINS_PRONTAS[0],
    visivel: noJogo && J.camModo === 0 && J.modo !== ESPECTADOR && !J.dormindo && J.tela !== T_MORTE });
  ui.desenharUI();
}
requestAnimationFrame(quadro);

// ---------------------------------------------------------------------
//  TECLADO
// ---------------------------------------------------------------------
let ultimoEspaco = 0, histChat = -1;
addEventListener('keydown', e => {
  if (ui.letraNoMenu(e)) { e.preventDefault(); return; }
  // chat aberto: as letras vão para o texto
  if (J.tela === T_CHAT) {
    e.preventDefault();
    if (e.key === 'Enter') { ui.enviarChat(J.chatTexto); J.chatTexto = ''; ui.abrirTela(T_JOGO); ui.prenderMouse(); }
    else if (e.key === 'Escape') { J.chatTexto = ''; ui.abrirTela(T_JOGO); ui.prenderMouse(); }
    else if (e.key === 'Backspace') J.chatTexto = J.chatTexto.slice(0, -1);
    else if (e.key === 'ArrowUp' && J.chatHistorico.length) { histChat = histChat < 0 ? J.chatHistorico.length - 1 : Math.max(0, histChat - 1); J.chatTexto = J.chatHistorico[histChat]; }
    else if (e.key === 'ArrowDown' && histChat >= 0) { histChat = Math.min(J.chatHistorico.length - 1, histChat + 1); J.chatTexto = J.chatHistorico[histChat]; }
    else if (e.key.length === 1 && J.chatTexto.length < 120) J.chatTexto += e.key;
    return;
  }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'F1', 'F3', 'F4', 'F5', 'F6', 'Slash', 'Quote'].includes(e.code) || (e.ctrlKey && e.code === 'KeyW')) e.preventDefault();
  J.teclas[e.code] = true;
  if (e.repeat) return;
  const k = e.code;
  if (!J.online) return;
  if (J.tela === T_JOGO) {
    if (k === 'Escape') { ui.abrirTela(T_PAUSA); return; }
    if (k === 'KeyE') { ui.abrirEstacao(EST_INVENTARIO); return; }
    if (k === 'KeyT' || k === 'Enter') { J.chatTexto = ''; histChat = -1; ui.abrirTela(T_CHAT); J.teclas = {}; return; }
    if (k === 'Slash') { J.chatTexto = '/'; histChat = -1; ui.abrirTela(T_CHAT); J.teclas = {}; return; }
    if (k.startsWith('Digit') && k !== 'Digit0') J.slot = Number(k[5]) - 1;
    if (k === 'KeyQ') jogo.soltarDaMao(e.ctrlKey);
    if (k === 'KeyF') jogo.trocarSegundaMao();
    if (k === 'F3') J.mostrarDebug = !J.mostrarDebug;
    if (k === 'F4') jogo.mudarModo(J.modo + 1);
    if (k === 'F5') J.camModo = (J.camModo + 1) % 3;
    if (k === 'F6') J.mostrarCoords = !J.mostrarCoords;
    if (k === 'Space') {
      const agora = performance.now();
      if ((J.modo === CRIATIVO) && agora - ultimoEspaco < 300) { J.voando = !J.voando; J.vy = 0; }
      ultimoEspaco = agora;
    }
    if ((k === 'ShiftLeft' || k === 'ShiftRight') && J.dormindo) jogo.acordar(null);
  } else if (J.tela === T_INVENTARIO) {
    if (k === 'Escape' || k === 'KeyE') { ui.fecharInventario(); return; }
    if (k.startsWith('Digit') && k !== 'Digit0') {
      const s = ui.slotSobMouse(), b = Number(k[5]) - 1;
      if (J.modo === CRIATIVO && J.estacao === EST_INVENTARIO) J.slot = b;
      else if (s >= 0 && s !== b) ui.trocarComBarra(s, b);
    }
    if (J.modo === CRIATIVO && J.estacao === EST_INVENTARIO) {
      if (k === 'ArrowRight') J.abaCriativo = (J.abaCriativo + 1) % C.ABAS.length;
      if (k === 'ArrowLeft') J.abaCriativo = (J.abaCriativo + C.ABAS.length - 1) % C.ABAS.length;
    }
  } else if (J.tela === T_ALDEAO) {
    if (k === 'Escape' || k === 'KeyE') { ui.abrirTela(T_JOGO); ui.prenderMouse(); }
  } else if (J.tela === T_PAUSA) {
    if (k === 'Escape') { ui.abrirTela(T_JOGO); ui.prenderMouse(); }
  } else if (J.tela === T_OPCOES) {
    if (k === 'Escape') ui.abrirTela(dentroDoMundo() && J.online ? T_PAUSA : T_MENU);
  }
});
addEventListener('keyup', e => { J.teclas[e.code] = false; });
addEventListener('blur', () => { J.teclas = {}; J.botaoEsq = J.botaoDir = false; });
addEventListener('beforeunload', () => salvarJogador());

// ---------------------------------------------------------------------
//  MOUSE
// ---------------------------------------------------------------------
const telaUI = document.getElementById('telaui');
document.addEventListener('pointerlockchange', () => {
  J.mousePreso = document.pointerLockElement === telaUI;
  if (!J.mousePreso) { J.botaoEsq = J.botaoDir = false; if (J.tela === T_JOGO && J.online) ui.abrirTela(T_PAUSA); }
});
addEventListener('mousemove', e => {
  if (J.mousePreso) {
    const s = 0.0025 * C.SENS_OPCOES[J.opSens] / 100;
    J.yaw += e.movementX * s;
    J.pitch = Math.max(-1.55, Math.min(1.55, J.pitch - e.movementY * s));
  } else {
    [J.mouseX, J.mouseY] = ui.paraVirtual(e.clientX, e.clientY);
  }
});
telaUI.addEventListener('mousedown', e => {
  e.preventDefault();
  if (J.tela === T_JOGO && J.online) {
    if (!J.mousePreso) { ui.prenderMouse(); return; }
    if (e.button === 0) { J.botaoEsq = true; J.cliqueNovo = true; }
    if (e.button === 2) J.botaoDir = true;
    if (e.button === 1 && J.alvoX !== -2147483648 && J.modo === CRIATIVO) {   // botão do meio: copia o bloco
      const b = pegar(J.alvoX, J.alvoY, J.alvoZ);
      if (b && b !== B.ROCHA_BASE) { J.inv[J.slot] = b; J.qt[J.slot] = 64; J.dur[J.slot] = 0; J.ench[J.slot] = 0; }
    }
    return;
  }
  [J.mouseX, J.mouseY] = ui.paraVirtual(e.clientX, e.clientY);
  ui.cliqueUI(J.mouseX, J.mouseY, e.button);
});
addEventListener('mouseup', e => { if (e.button === 0) J.botaoEsq = false; if (e.button === 2) J.botaoDir = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => {
  if (J.tela === T_JOGO && J.mousePreso) J.slot = ((J.slot + Math.sign(e.deltaY)) % 9 + 9) % 9;
  else ui.rodinhaUI(e.deltaY);
}, { passive: true });

// para os testes automáticos
window.__ms = { J, mundo, jogo, ui, rede };
