// =====================================================================
//  rede.js — conversa com o servidor por WebSocket.
//  As mensagens são objetos JSON com um campo "t" (tipo).
// =====================================================================
import { J, mundo, criarMundo, dimensao, topo, avisar, SEGUNDA, T_JOGO, T_CONECTANDO, T_MENU, T_INVENTARIO } from './estado.js';
import { SKINS_PRONTAS, NOMES, SUPERFICIE, B } from './dados.js';
import { limparMalhas } from './render.js';

export const rede = {
  ws: null,
  enviar(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); },
  sair() { try { salvarJogador(); this.ws?.close(); } catch { } },
  conectar,
};

const imgSkinCache = new Map();
export function imagemDaSkin(codigo) {
  if (!codigo) return SKINS_PRONTAS[0];
  if (codigo.startsWith('p:')) return SKINS_PRONTAS[Number(codigo.slice(2))] || SKINS_PRONTAS[0];
  let img = imgSkinCache.get(codigo);
  if (!img) { img = new Image(); img.src = codigo; imgSkinCache.set(codigo, img); }
  return img.complete && img.naturalWidth ? img : SKINS_PRONTAS[0];
}
export function codigoDaMinhaSkin() {
  return J.skinIndice < SKINS_PRONTAS.length ? 'p:' + J.skinIndice : (J.skinPropriaDados || 'p:0');
}

function conectar() {
  const ui = import('./ui.js');
  ui.then(u => u.abrirTela(T_CONECTANDO));
  J.statusConexao = 'Conectando ao servidor...';
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  rede.ws = ws;
  ws.onopen = () => rede.enviar({ t: 'ola', nome: J.nomeJogador, skin: codigoDaMinhaSkin(), versao: 1 });
  ws.onmessage = e => { try { receber(JSON.parse(e.data)); } catch (err) { console.error(err); } };
  ws.onclose = () => {
    if (J.tela === T_MENU) return;
    J.online = false;
    ui.then(u => {
      u.abrirTela(T_MENU);
      J.dicaTela = 'A conexão com o servidor caiu. O servidor foi desligado? Tente de novo.';
    });
  };
}

async function receber(m) {
  const jogo = await import('./jogo.js');
  const ui = await import('./ui.js');
  switch (m.t) {
    case 'bemvindo': {
      J.id = m.id; J.online = true; J.pvpServidor = m.pvp; J.tempoDia = m.tempo; J.cicloDia = m.ciclo;
      J.nomeJogador = m.nome;
      limparMalhas();
      criarMundo(m.seed);
      J.criaturas = []; J.flechas = []; J.cargas = []; J.vilasPovoadas = new Set();
      J.pendentes = m.mudancas;   // { "0": {"x,y,z": b}, "1": ..., "2": ... }
      aplicarPendentes(0);
      J.itensSoltos = m.itens || [];
      J.outros = new Map();
      for (const o of m.jogadores) novoOutro(o);
      // onde nascer
      const [sx, sz] = mundo.atual.gerador.lugarDeNascer();
      J.spawnX = sx + 0.5; J.spawnZ = sz + 0.5; J.spawnY = topo(sx, sz) + 1;
      const eu = m.eu;
      if (eu) restaurarJogador(eu, jogo);
      else {
        J.px = J.spawnX; J.py = J.spawnY; J.pz = J.spawnZ;
        J.inv.fill(0); J.qt.fill(0); J.dur.fill(0); J.ench.fill(0);
        J.vida = 20; J.energia = 20; J.modo = m.modoPadrao || 0;
      }
      J.alturaQueda = J.py;
      ui.abrirTela(T_JOGO);
      ui.prenderMouse();
      ui.chat('Bem-vindo, ' + J.nomeJogador + '! (' + (m.jogadores.length + 1) + ' online)', '#c8ffc8');
      if (!eu) ui.chat('Dica: aperte E para o inventário e T para o chat. /ajuda mostra os comandos.', '#c8e6ff');
      break;
    }
    case 'entrou': novoOutro(m.j); break;
    case 'saiu': J.outros.delete(m.id); break;
    case 'pos': {
      const o = J.outros.get(m.id);
      if (!o) break;
      if (o.dim !== m.dim) { o.x = m.x; o.y = m.y; o.z = m.z; }
      o.ax = m.x; o.ay = m.y; o.az = m.z; o.ayaw = m.yaw; o.pitch = m.pitch; o.dim = m.dim;
      o.naMao = m.naMao; o.off = m.off; o.agacha = !!(m.f & 1); o.defendendo = !!(m.f & 2); o.morto = !!(m.f & 4);
      o.pernas = m.pernas; if (m.soco) o.soco = 1;
      break;
    }
    case 'bloco': {
      const d = mundo.dims[m.dim];
      if (d) d.por(m.x, m.y, m.z, m.b);
      else { J.pendentes[m.dim] = J.pendentes[m.dim] || {}; J.pendentes[m.dim][m.x + ',' + m.y + ',' + m.z] = m.b; }
      break;
    }
    case 'chat': ui.chat(m.nome ? '<' + m.nome + '> ' + m.txt : m.txt, m.cor || (m.nome ? '#fff' : '#ffff96')); break;
    case 'rec': jogo.recebeuRecipiente(m); break;
    case 'item': J.itensSoltos.push(m.item); break;
    case 'item_pego': {
      const it = J.itensSoltos.find(i => i.id === m.id);
      J.itensSoltos = J.itensSoltos.filter(i => i.id !== m.id);
      if (m.por === J.id && it) {
        const sobra = jogo.adicionar(it.item, it.qt, it.dur, it.ench);
        if (sobra > 0) jogo.soltarItemEm(it.item, sobra, it.dur, it.ench, J.px, J.py + 1, J.pz);
      }
      break;
    }
    case 'item_falhou': { const it = J.itensSoltos.find(i => i.id === m.id); if (it) it.pedido = false; break; }
    case 'golpe': jogo.receberGolpe(m); break;
    case 'hora': J.tempoDia = m.v; if (m.ciclo !== undefined) J.cicloDia = m.ciclo; break;
    case 'acordar': if (J.dormindo) { J.tempoDia = m.v; jogo.acordar('Bom dia! Todo mundo dormiu e a noite passou.'); } break;
    case 'skin': { const o = J.outros.get(m.id); if (o) { o.skinCodigo = m.skin; o.skin = imagemDaSkin(m.skin); } break; }
    case 'nome': { const o = J.outros.get(m.id); if (o) o.nome = m.nome; break; }
    case 'pvp': J.pvpServidor = m.v; ui.chat('PvP ' + (m.v ? 'ligado' : 'desligado') + ' neste servidor.', '#ffdc96'); break;
    case 'carga': {
      if (m.dim === J.dimAtual) J.cargas.push({ x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz, vida: 4, minha: false });
      break;
    }
    case 'erro': J.dicaTela = m.txt; ui.abrirTela(T_MENU); break;
  }
}
// aplica os blocos mudados de uma dimensão (quando ela é criada aqui)
export function aplicarPendentes(dim) {
  const lista = J.pendentes?.[dim];
  if (!lista) return;
  const d = dimensao(dim);
  for (const [k, b] of Object.entries(lista)) { const [x, y, z] = k.split(',').map(Number); d.por(x, y, z, b); }
  d.sujos.clear();
  delete J.pendentes[dim];
}
function novoOutro(o) {
  if (o.id === J.id) return;
  J.outros.set(o.id, { id: o.id, nome: o.nome, x: o.x, y: o.y, z: o.z, ax: o.x, ay: o.y, az: o.z, yaw: o.yaw || 0, ayaw: o.yaw || 0,
    dim: o.dim || 0, naMao: 0, off: 0, pernas: 0, soco: 0, piscar: 0, skinCodigo: o.skin, skin: imagemDaSkin(o.skin) });
}

// ----- guardar o jogador no servidor (para voltar com tudo) -----
export function salvarJogador() {
  if (!J.online) return;
  rede.enviar({ t: 'salvar', d: {
    x: J.px, y: J.py, z: J.pz, dim: J.dimAtual, yaw: J.yaw, inv: J.inv, qt: J.qt, dur: J.dur, ench: J.ench,
    vida: J.vida, energia: J.energia, xpNivel: J.xpNivel, xpPontos: J.xpPontos, modo: J.modo,
    temCama: J.temCama, camaX: J.camaX, camaY: J.camaY, camaZ: J.camaZ, dragao: J.dragaoDerrotado,
  } });
}
function restaurarJogador(d, jogo) {
  for (const k of ['inv', 'qt', 'dur', 'ench']) if (Array.isArray(d[k])) for (let i = 0; i < 37; i++) J[k][i] = d[k][i] | 0;
  J.vida = d.vida > 0 ? d.vida : 20; J.energia = d.energia ?? 20; J.xpNivel = d.xpNivel | 0; J.xpPontos = d.xpPontos | 0;
  J.modo = d.modo | 0; J.temCama = !!d.temCama; J.camaX = d.camaX | 0; J.camaY = d.camaY | 0; J.camaZ = d.camaZ | 0;
  J.dragaoDerrotado = !!d.dragao; J.yaw = d.yaw || 0;
  if (d.dim && d.dim !== SUPERFICIE) { jogo.trocarDimensao(d.dim); aplicarPendentes(d.dim); }
  J.px = d.x; J.py = d.y; J.pz = d.z;
}
