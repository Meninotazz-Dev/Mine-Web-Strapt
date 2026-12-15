// =====================================================================
//  jogo.js — o jogador: andar, pular, vida, energia, inventário, quebrar,
//  colocar, combate, baús, fornalhas, portas, camas e dimensões.
//  (Jogador.java, Inventario.java, Combate.java, Acoes.java,
//   PortasECamas.java e Baus.java)
// =====================================================================
import {
  B, T, E, AR, MY, NIVEL_AGUA, SUPERFICIE, NETHERMAIN, ORIGIN, NOMES, DUREZA, DIR_X, DIR_Z,
  solido, liquido, forma, ehBloco, ehFerramenta, ehLanca, temDurabilidade, maxPilha, tipoFerramenta, nivelFerramenta,
  durabilidadeMax, danoArma, tempoRecarga, ehComida, categoria, nivelNecessario, ehPorta, portaAberta, ehCama, ehCabeceira,
  direcao, ehRecipiente, ehBauDeEstrutura, ehPerigosa, ehAnimal, defesaCriatura, nivelEnc, listaEnc, temAlgumEnc,
  descricaoEnc, xpParaProximo, xpDaCriatura, valorComida, tempoQueima, receitaFornalha, principalDaFornalha, TEMPO_FORNALHA,
  SOBREVIVENCIA, CRIATIVO, AVENTURA, ESPECTADOR, NOMES_MODO, DANO_DIFIC, ehOvo, criaturaDoOvo, NOMES_DIM, MX, MZ,
} from './dados.js';
import {
  J, mundo, pegar, topo, colideCaixa, colide, ehNoite, luzDoDia, avisar, rnd, rndInt, dimensao, L0, L1,
  LARG, ALT, OLHOS, SEGUNDA, SEM_ALVO, T_JOGO, T_INVENTARIO, T_CHAT, T_MORTE, T_PAUSA, EST_INVENTARIO, EST_BANCADA,
  EST_FORNALHA, EST_BAU, EST_ALTAR, tecla, shift, ctrl,
} from './estado.js';
import { rede, aplicarPendentes } from './rede.js';
import { chat } from './ui.js';
import { criarCriatura, teletransportar, explodirCriaturas, primusPousado } from './criaturas.js';
import { limparMalhas } from './render.js';

const ALT_CAMA = 9 / 16;
const COR_AVISO = '#ffe678';

// =====================================================================
//  INVENTÁRIO
// =====================================================================
export function contar(id) { let n = 0; for (let i = 0; i < 36; i++) if (J.inv[i] === id) n += J.qt[i]; return n; }
export function remover(id, n) {
  for (let i = 35; i >= 0 && n > 0; i--) if (J.inv[i] === id) {
    const tira = Math.min(n, J.qt[i]); J.qt[i] -= tira; n -= tira;
    if (J.qt[i] === 0) J.inv[i] = AR;
  }
}
// Guarda um item; devolve quantos não couberam
export function adicionar(id, n, durab = 0, encanto = 0) {
  if (!id || n <= 0) return 0;
  if (maxPilha(id) > 1) for (let i = 0; i < 36 && n > 0; i++)
    if (J.inv[i] === id && J.qt[i] < 64 && J.ench[i] === encanto) { const poe = Math.min(n, 64 - J.qt[i]); J.qt[i] += poe; n -= poe; }
  for (let i = 0; i < 36 && n > 0; i++) if (J.inv[i] === AR) {
    const poe = Math.min(n, maxPilha(id));
    J.inv[i] = id; J.qt[i] = poe; J.dur[i] = durab > 0 ? durab : durabilidadeMax(id); J.ench[i] = encanto; n -= poe;
  }
  if (n > 0) avisar('Inventário cheio!');
  return n;
}
// Guarda; o que não couber cai no chão
export function guardarItem(id, n) {
  const sobra = adicionar(id, n, 0);
  if (sobra > 0) soltarItemEm(id, sobra, 0, 0, J.px, J.py + 1, J.pz);
}
export function espacoPara(id) {
  let cabe = 0;
  for (let i = 0; i < 36; i++) {
    if (J.inv[i] === AR || J.qt[i] <= 0) cabe += maxPilha(id);
    else if (J.inv[i] === id && maxPilha(id) > 1) cabe += 64 - J.qt[i];
  }
  return cabe;
}
export function pertoDe(bloco) {
  const cx = Math.floor(J.px), cy = Math.floor(J.py), cz = Math.floor(J.pz);
  for (let x = cx - 4; x <= cx + 4; x++) for (let y = cy - 3; y <= cy + 4; y++) for (let z = cz - 4; z <= cz + 4; z++)
    if (pegar(x, y, z) === bloco) return true;
  return false;
}
export function trocarSegundaMao() {
  const s = J.slot;
  [J.inv[s], J.inv[SEGUNDA]] = [J.inv[SEGUNDA], J.inv[s]];
  [J.qt[s], J.qt[SEGUNDA]] = [J.qt[SEGUNDA], J.qt[s]];
  [J.dur[s], J.dur[SEGUNDA]] = [J.dur[SEGUNDA], J.dur[s]];
  [J.ench[s], J.ench[SEGUNDA]] = [J.ench[SEGUNDA], J.ench[s]];
  if (J.modo === CRIATIVO && J.inv[SEGUNDA] && J.qt[SEGUNDA] <= 0) J.qt[SEGUNDA] = 1;
}

// ----- itens soltos no chão (quem guarda é o servidor) -----
export function soltarItem(id, n, durab, encanto) {
  if (!id || n <= 0) return;
  const fx = Math.sin(J.yaw) * Math.cos(J.pitch), fz = Math.cos(J.yaw) * Math.cos(J.pitch);
  rede.enviar({ t: 'soltar', item: id, qt: n, dur: durab, ench: encanto, dim: J.dimAtual,
    x: J.px + fx * 0.6, y: J.py + 1.3, z: J.pz + fz * 0.6, vx: fx * 4.5, vy: 2.5 + Math.sin(J.pitch) * 3, vz: fz * 4.5, espera: 1.5 });
}
export function soltarItemEm(id, n, durab, encanto, x, y, z) {
  if (!id || n <= 0) return;
  rede.enviar({ t: 'soltar', item: id, qt: n, dur: durab, ench: encanto, dim: J.dimAtual,
    x: x + (rnd() - 0.5) * 0.4, y, z: z + (rnd() - 0.5) * 0.4, vx: (rnd() - 0.5) * 2, vy: 2 + rnd() * 2, vz: (rnd() - 0.5) * 2, espera: 0.5 });
}
export function soltarDaMao(tudo) {
  if (J.modo === ESPECTADOR) return;
  const id = J.inv[J.slot];
  if (!id || (J.qt[J.slot] <= 0 && J.modo !== CRIATIVO)) return;
  const n = tudo ? Math.max(1, J.qt[J.slot]) : 1;
  soltarItem(id, n, J.dur[J.slot], J.ench[J.slot]);
  if (J.modo !== CRIATIVO) { J.qt[J.slot] -= n; if (J.qt[J.slot] <= 0) { J.inv[J.slot] = AR; J.qt[J.slot] = 0; J.ench[J.slot] = 0; } }
}
export function atualizarItensSoltos(dt) {
  const podePegar = (J.tela === T_JOGO || J.tela === T_CHAT || J.tela === T_INVENTARIO) && J.modo !== ESPECTADOR && J.vida > 0;
  for (const it of J.itensSoltos) {
    if (it.dim !== J.dimAtual) continue;
    it.idade = (it.idade || 0) + dt;
    if (it.espera > 0) it.espera -= dt;
    const nx = it.x + it.vx * dt;
    if (solido(pegar(nx, it.y + 0.1, it.z))) it.vx = 0; else it.x = nx;
    const nz = it.z + it.vz * dt;
    if (solido(pegar(it.x, it.y + 0.1, nz))) it.vz = 0; else it.z = nz;
    const naAgua = pegar(it.x, it.y, it.z) === B.AGUA;
    it.vy -= (naAgua ? 4 : 22) * dt;
    if (naAgua) it.vy = Math.max(it.vy, 0.6);
    const ny = it.y + it.vy * dt;
    if (it.vy < 0 && solido(pegar(it.x, ny, it.z))) {
      it.y = Math.floor(ny) + 1; it.vy = 0;
      const atrito = Math.pow(0.02, dt); it.vx *= atrito; it.vz *= atrito;
    } else it.y = ny;
    if (solido(pegar(it.x, it.y + 0.05, it.z))) it.y = Math.floor(it.y + 0.05) + 1;
    if (!podePegar || it.espera > 0 || it.pedido) continue;
    const dx = it.x - J.px, dy = it.y - (J.py + 0.5), dz = it.z - J.pz;
    if (dx * dx + dy * dy + dz * dz > 1.6 * 1.6) continue;
    if (espacoPara(it.item) <= 0) continue;
    it.pedido = true;
    rede.enviar({ t: 'pegar', id: it.id });
  }
  J.itensSoltos = J.itensSoltos.filter(it => it.y > -10);
}

// =====================================================================
//  XP
// =====================================================================
export function ganharXp(pontos) {
  if (pontos <= 0 || J.modo === ESPECTADOR) return;
  for (const s of [J.slot, SEGUNDA]) {               // Remendo: conserta o item
    const id = J.inv[s];
    if (!id || !temDurabilidade(id) || nivelEnc(id, J.ench[s], E.REMENDO) <= 0) continue;
    let falta = durabilidadeMax(id) - J.dur[s];
    while (falta > 0 && pontos > 0) { const c = Math.min(2, falta); J.dur[s] += c; falta -= c; pontos--; }
  }
  const antes = J.xpNivel;
  J.xpPontos += pontos;
  while (J.xpPontos >= xpParaProximo(J.xpNivel)) { J.xpPontos -= xpParaProximo(J.xpNivel); J.xpNivel++; }
  if (pontos > 0) { J.xpAviso = '+' + pontos + ' XP'; J.xpTexto = 1.2; }
  if (J.xpNivel > antes && J.xpNivel % 5 === 0) avisar('Nível ' + J.xpNivel + '!');
}
export const progressoXp = () => Math.min(1, J.xpPontos / xpParaProximo(J.xpNivel));

// =====================================================================
//  O JOGADOR
// =====================================================================
export function renascer() {
  if (J.dimAtual !== SUPERFICIE) trocarDimensao(SUPERFICIE);
  J.px = J.spawnX; J.py = J.spawnY; J.pz = J.spawnZ;
  J.dormindo = false;
  if (J.temCama) {
    J.px = J.camaX + 0.5; J.pz = J.camaZ + 0.5; J.py = J.camaY + 1;
    if (ehCama(pegar(J.camaX, J.camaY, J.camaZ))) ficarDePeAoLado(J.camaX, J.camaY, J.camaZ);
    else {
      J.temCama = false; J.px = J.spawnX; J.py = J.spawnY; J.pz = J.spawnZ;
      chat('A sua cama sumiu ou foi quebrada, então você voltou ao ponto inicial.', '#ffc896');
    }
  }
  J.vx = J.vy = J.vz = J.empX = J.empZ = 0;
  J.vida = 20; J.energia = 20; J.cansaco = 0; J.invencivel = 0; J.escudoDesativado = 0; J.fogo = 0;
  J.alturaQueda = J.py;
  J.voando = J.modo === ESPECTADOR;
  let guarda = 0;
  while (colide() && guarda++ < MY) J.py += 1;
}

export function atualizarJogador(dt) {
  if (tecla('ArrowLeft')) J.yaw -= 2.2 * dt;
  if (tecla('ArrowRight')) J.yaw += 2.2 * dt;
  if (tecla('ArrowUp')) J.pitch += 1.8 * dt;
  if (tecla('ArrowDown')) J.pitch -= 1.8 * dt;
  J.pitch = Math.max(-1.55, Math.min(1.55, J.pitch));
  if (J.dormindo) {
    J.dormirTempo += dt;
    J.vx = J.vy = J.vz = 0;
    if (!ehNoite()) acordar('Bom dia!');
    return;
  }
  const atravessa = J.modo === ESPECTADOR;
  const noPe = pegar(J.px, J.py + 0.4, J.pz);
  const naAgua = liquido(noPe);
  if (noPe === B.MAGMA && J.modo !== ESPECTADOR) {
    J.magmaTimer += dt;
    J.fogo = Math.max(J.fogo, 4);
    if (J.magmaTimer > 0.5) { J.magmaTimer = 0; machucar(1.5 * Math.max(0.5, DANO_DIFIC[J.dificuldade]), 'caiu no magma'); }
  } else J.magmaTimer = 0;
  // fogo (Aspecto Flamejante ou magma): 1 de dano por segundo; a água apaga
  if (J.fogo > 0) {
    if (noPe === B.AGUA) J.fogo = 0;
    J.fogo -= dt; J.fogoTick += dt;
    if (J.fogoTick >= 1) { J.fogoTick = 0; machucar(1, 'pegou fogo'); }
  }
  const defendendo = bloqueando();
  const andandoTeclas = tecla('KeyW') || tecla('KeyA') || tecla('KeyS') || tecla('KeyD');
  if (!andandoTeclas) J.sprintBloqueado = false;
  const correndo = ctrl() && !J.sprintBloqueado && !defendendo && (J.energia > 6 || J.modo === CRIATIVO);
  const agachado = shift() && !J.voando;
  let vel = J.voando ? (correndo ? 20 : 10.8) : naAgua ? 2.6 : (agachado || defendendo) ? 1.4 : correndo ? 5.8 : 4.3;
  if (J.modo === ESPECTADOR) vel = correndo ? 24 : 12;
  const frX = Math.sin(J.yaw), frZ = Math.cos(J.yaw), laX = Math.cos(J.yaw), laZ = -Math.sin(J.yaw);
  let mx = 0, mz = 0;
  if (tecla('KeyW')) { mx += frX; mz += frZ; }
  if (tecla('KeyS')) { mx -= frX; mz -= frZ; }
  if (tecla('KeyD')) { mx += laX; mz += laZ; }
  if (tecla('KeyA')) { mx -= laX; mz -= laZ; }
  const tam = Math.hypot(mx, mz);
  if (tam > 0) { mx = mx / tam * vel; mz = mz / tam * vel; }
  J.vx = mx + J.empX; J.vz = mz + J.empZ;
  J.empX *= Math.pow(0.02, dt); J.empZ *= Math.pow(0.02, dt);
  if (tam > 0 && J.noChao) J.pernas += dt * (correndo ? 13 : 10); else J.pernas *= 0.85;
  J.correndo = correndo && tam > 0;

  const temEnergia = J.modo === SOBREVIVENCIA || J.modo === AVENTURA;
  if (temEnergia && J.dificuldade > 0) J.cansaco += dt * (0.015 + (tam > 0 ? 0.02 : 0) + (correndo && tam > 0 ? 0.1 : 0));

  if (J.voando) {
    J.vy = 0;
    if (tecla('Space')) J.vy = vel * 0.75;
    if (shift()) J.vy = -vel * 0.75;
    J.alturaQueda = J.py;
  } else {
    if (tecla('Space')) {
      if (J.noChao) { J.vy = 8.4; J.cansaco += 0.04; }
      else if (naAgua) J.vy = Math.max(J.vy, 3.2);
    }
    J.vy -= (naAgua ? 10 : 26) * dt;
    if (J.vy < -40) J.vy = -40;
    if (naAgua) { J.vy = Math.max(J.vy, -4); J.alturaQueda = J.py; }
  }
  const estavaNoChao = J.noChao, vyAntes = J.vy;
  if (atravessa) {
    J.px += J.vx * dt; J.py += J.vy * dt; J.pz += J.vz * dt; J.noChao = false;
  } else {
    J.px += J.vx * dt;
    if (colide() && !subirDegrau()) J.px -= J.vx * dt;
    else if (agachado && J.noChao && !temChaoEmbaixo()) J.px -= J.vx * dt;
    J.pz += J.vz * dt;
    if (colide() && !subirDegrau()) J.pz -= J.vz * dt;
    else if (agachado && J.noChao && !temChaoEmbaixo()) J.pz -= J.vz * dt;
    J.py += J.vy * dt;
    J.noChao = false;
    if (colide()) {
      J.py -= J.vy * dt;
      if (J.vy < 0) {
        J.noChao = true;
        // encosta certinho no chão (o Java faz isso com passos pequenos)
        for (let k = 0; k < 8; k++) { J.py -= 0.01; if (colide()) { J.py += 0.01; break; } }
      }
      J.vy = 0;
    }
  }
  J.px = Math.max(L0() + LARG, Math.min(L1() - LARG, J.px));
  J.pz = Math.max(L0() + LARG, Math.min(L1() - LARG, J.pz));
  // cacto espeta
  J.espinho -= dt;
  if (J.espinho <= 0 && temEnergia) {
    busca:
    for (let x = Math.floor(J.px - LARG - 0.08); x <= Math.floor(J.px + LARG + 0.08); x++)
      for (let y = Math.floor(J.py - 0.05); y <= Math.floor(J.py + 1.5); y++)
        for (let z = Math.floor(J.pz - LARG - 0.08); z <= Math.floor(J.pz + LARG + 0.08); z++)
          if (pegar(x, y, z) === B.CACTO) { machucar(1, 'abraçou um cacto'); J.espinho = 0.6; break busca; }
  }
  if (atravessa) J.py = Math.max(-5, Math.min(MY + 20, J.py));
  if (!J.noChao && !J.voando && J.py > J.alturaQueda) J.alturaQueda = J.py;
  if (J.noChao && !estavaNoChao && vyAntes < 0) {
    const queda = J.alturaQueda - J.py;
    if (queda > 3.5 && !J.semQueda) machucar(Math.floor(queda - 3) * DANO_DIFIC[J.dificuldade], 'caiu de muito alto');
    J.alturaQueda = J.py;
    J.semQueda = false;
  }
  if (J.noChao) J.alturaQueda = J.py;
  if (J.py < -30 && !atravessa) {
    if (J.modo === CRIATIVO) { J.py = topo(Math.floor(J.px), Math.floor(J.pz)) + 1; J.vy = 0; }
    else machucar(1000, 'caiu para fora do mundo');
  }
  if (temEnergia) {
    if (J.cansaco >= 1) { J.cansaco -= 1; J.energia = Math.max(0, J.energia - 1); }
    if (J.energia >= 16 && J.vida < 20 && J.vida > 0) {
      J.regen += dt;
      if (J.regen > 3) { J.vida = Math.min(20, J.vida + 1); J.regen = 0; J.cansaco += 0.4; }
    }
    if (J.energia <= 0 && J.dificuldade > 0) {
      J.fomeDano += dt;
      if (J.fomeDano > 4) { J.fomeDano = 0; if (J.vida > (J.dificuldade === 1 ? 10 : J.dificuldade === 2 ? 1 : 0)) machucar(1, 'ficou sem energia'); }
    }
  } else if (J.vida < 20) J.vida = 20;
}
function subirDegrau() {
  if (!J.noChao) return false;
  const antes = J.py;
  for (let sobe = 0.0625; sobe <= 0.6; sobe += 0.0625) { J.py = antes + sobe; if (!colide()) return true; }
  J.py = antes;
  return false;
}
function temChaoEmbaixo() { J.py -= 0.1; const tem = colide(); J.py += 0.1; return tem; }

export function machucar(dano, motivo = 'desligou') {
  const telaOk = J.tela === T_JOGO || J.tela === T_INVENTARIO || J.tela === T_CHAT || J.tela === T_PAUSA || J.tela === 20;
  if (J.modo === CRIATIVO || J.modo === ESPECTADOR || dano <= 0 || !telaOk || J.vida <= 0) return;
  if (J.dormindo) acordar(null);
  J.vida -= dano;
  J.danoPiscar = 0.35;
  if (J.vida <= 0) {
    J.vida = 0;
    if (J.mao) { adicionar(J.mao, J.maoQt, J.maoDur, J.maoEnch); J.mao = AR; }
    rede.enviar({ t: 'morte', msg: J.nomeJogador + ' ' + motivo + '.' });
    if (!J.manterItens) { deixarCaixinha(); J.xpNivel = 0; J.xpPontos = 0; }
    J.fogo = 0;
    import('./ui.js').then(ui => { if (J.tela === T_INVENTARIO) ui.fecharInventario(); ui.abrirTela(T_MORTE); });
  }
}
// Quando o jogador desliga, os itens ficam numa Caixinha
function deixarCaixinha() {
  let temAlgo = false;
  for (let i = 0; i < 37; i++) if (J.inv[i] && J.qt[i] > 0) temAlgo = true;
  if (!temAlgo) return;
  const c = criarCriatura(T.CAIXINHA, J.px, Math.max(1, J.py), J.pz);
  c.vida = 1000; c.vidaCaixa = 300;
  c.cInv = J.inv.slice(); c.cQt = J.qt.slice(); c.cDur = J.dur.slice(); c.cEnch = J.ench.slice(); c.dim = J.dimAtual;
  J.inv.fill(0); J.qt.fill(0); J.ench.fill(0);
  chat(`Seus itens ficaram numa Caixinha em X ${Math.floor(J.px)}  Y ${Math.floor(J.py)}  Z ${Math.floor(J.pz)}. Ela some em 5 minutos!`, '#ffdc78');
}
export function gastarFerramenta() {
  if (J.modo !== SOBREVIVENCIA && J.modo !== AVENTURA) return;
  const s = J.slot;
  if (!ehFerramenta(J.inv[s])) return;
  const inq = nivelEnc(J.inv[s], J.ench[s], E.INQUEBRAVEL);
  if (inq > 0 && rndInt(inq + 1) !== 0) return;
  J.dur[s]--;
  if (J.dur[s] <= 0) { avisar('Sua ' + NOMES[J.inv[s]] + ' quebrou!'); J.inv[s] = AR; J.qt[s] = 0; J.ench[s] = 0; }
}
export function mudarModo(novo) {
  J.modo = ((novo % 4) + 4) % 4;
  J.voando = J.modo === ESPECTADOR;
  if (J.modo !== ESPECTADOR) { let g = 0; while (colide() && g++ < MY) J.py += 1; }
  if (J.modo === CRIATIVO) {
    const padrao = [B.GRAMA, B.TERRA, B.PEDRA, B.PEDREGULHO, B.TABUAS, B.TRONCO, B.VIDRO, B.TIJOLO, B.LAMPADA];
    for (let i = 0; i < 9; i++) if (!J.inv[i]) { J.inv[i] = padrao[i]; J.qt[i] = 64; }
  }
  if (J.modo === CRIATIVO || J.modo === ESPECTADOR) { J.vida = 20; J.energia = 20; }
  avisar('Modo de jogo: ' + NOMES_MODO[J.modo]);
}

// =====================================================================
//  COMBATE (igual ao Minecraft 1.9+: recarga, crítico, golpe correndo, varrida, escudo)
// =====================================================================
export const armaNaMao = () => J.inv[J.slot] && (J.modo === CRIATIVO || J.qt[J.slot] > 0) ? J.inv[J.slot] : AR;
export const carga = () => Math.min(1, J.recarga / tempoRecarga(armaNaMao()));
export function bloqueando() {
  if (!J.botaoDir || !J.mousePreso || J.tela !== T_JOGO || J.escudoDesativado > 0 || J.dormindo || J.modo === ESPECTADOR) return false;
  const naMao = armaNaMao();
  if (naMao === B.ESCUDO) return true;
  if (J.inv[SEGUNDA] !== B.ESCUDO || J.qt[SEGUNDA] <= 0) return false;
  return !(ehBloco(naMao) || ehComida(naMao) || naMao === B.ITEM_PORTA || naMao === B.ITEM_CAMA || naMao === B.CARGA_VENTO || ehOvo(naMao));
}
function naFrente(ox, oz) {
  const ang = Math.atan2(ox - J.px, oz - J.pz);
  return Math.abs(Math.atan2(Math.sin(ang - J.yaw), Math.cos(ang - J.yaw))) < 100 * Math.PI / 180;
}
function gastarEscudo(n) {
  if (J.modo !== SOBREVIVENCIA && J.modo !== AVENTURA) return;
  const s = J.inv[J.slot] === B.ESCUDO ? J.slot : SEGUNDA;
  if (J.inv[s] !== B.ESCUDO) return;
  const inq = nivelEnc(B.ESCUDO, J.ench[s], E.INQUEBRAVEL);
  if (inq > 0 && rndInt(inq + 1) !== 0) return;
  J.dur[s] -= n;
  if (J.dur[s] <= 0) { avisar('Seu Escudo quebrou!'); J.inv[s] = AR; J.qt[s] = 0; J.ench[s] = 0; }
}
export function machucarDe(ox, oz, dano, motivo) {
  if (dano > 0 && bloqueando() && naFrente(ox, oz)) {
    gastarEscudo(1 + Math.floor(dano));
    J.golpeTexto = 'Defendido!'; J.golpeTempo = 0.6;
    return;
  }
  machucar(dano, motivo);
}
function calcularGolpe(arma) {
  const c = carga();
  let dano = danoArma(arma) * (0.2 + 0.8 * c * c);
  const e = arma ? J.ench[J.slot] : 0;
  const queda = J.alturaQueda - J.py;
  const pancada = tipoFerramenta(arma) === 5 && !J.noChao && !J.voando && J.vy < 0 && queda >= 1.5;
  if (pancada) {
    dano += 4 * Math.min(3, queda) + 2 * Math.max(0, Math.min(5, queda - 3)) + Math.max(0, queda - 8);
    dano += 0.5 * nivelEnc(arma, e, E.DENSIDADE) * queda;
  }
  const correndo = ctrl() && !J.sprintBloqueado && (J.energia > 6 || J.modo === CRIATIVO);
  const naAgua = liquido(pegar(J.px, J.py + 0.4, J.pz));
  const critico = c > 0.9 && !J.noChao && !J.voando && J.vy < 0 && !naAgua && !correndo && !pancada;
  if (critico) dano *= 1.5;
  const golpeCorrendo = correndo && c > 0.9;
  const empurrao = (5 + (golpeCorrendo ? 5 : 0) + 4 * nivelEnc(arma, e, E.REPULSAO)) * (0.4 + 0.6 * c);
  const varrida = tipoFerramenta(arma) === 4 && c > 0.9 && J.noChao && !correndo && !critico;
  if (golpeCorrendo) J.sprintBloqueado = true;
  J.golpeTexto = pancada ? 'PANCADA!' : critico ? 'Crítico!' : golpeCorrendo ? 'Empurrão!' : varrida ? 'Varrida!' : '';
  J.golpeTempo = J.golpeTexto ? 0.6 : 0;
  J.recarga = 0; J.soco = 1; J.socouRede = true;
  return { dano, critico, empurrao, varrida, pancada };
}
function extraEncanto(arma, e, tipoAlvo) {
  if (!arma || !e) return 0;
  let x = 0, n = nivelEnc(arma, e, E.AFIACAO);
  if (n > 0) x += 0.5 * n + 0.5;
  n = nivelEnc(arma, e, E.JULGAMENTO);
  if (n > 0 && (tipoAlvo === T.ESQUELETO || tipoAlvo === T.FERRUGEM || tipoAlvo === T.LAMPIAO)) x += 2.5 * n;
  n = nivelEnc(arma, e, E.RUINA);
  if (n > 0 && tipoAlvo === T.ESCARAVELHO) x += 2.5 * n;
  return x;
}
function depoisDaPancada(arma, x, z, alvo) {
  J.alturaQueda = J.py; J.vy = 0;
  for (const c of J.criaturas) {
    if (c === alvo || c.tipo === T.CAIXINHA || c.tipo === T.PRIMUS || c.vida <= 0) continue;
    const dx = c.x - x, dz = c.z - z; let d = Math.hypot(dx, dz);
    if (d > 3.5 || Math.abs(c.y - J.py) > 2.5) continue;
    d = Math.max(0.3, d); c.kx = dx / d * 6; c.kz = dz / d * 6; c.vy = 5;
  }
  const r = nivelEnc(arma, J.ench[J.slot], E.RAJADA);
  if (r > 0) { J.vy = 17 + 2.5 * r; J.alturaQueda = J.py; J.golpeTexto = 'Rajada de Vento!'; J.golpeTempo = 0.8; }
  J.tremor = Math.max(J.tremor, 0.3);
}
function varrer(x, y, z, alvo, danoAlvo) {
  const nl = nivelEnc(armaNaMao(), J.ench[J.slot], E.LAMINA);
  const dv = 1 + (nl > 0 ? danoAlvo * nl / (nl + 1) : 0);
  for (const c of J.criaturas) {
    if (c === alvo || c.tipo === T.CAIXINHA || c.tipo === T.PRIMUS || c.vida <= 0) continue;
    const dx = c.x - x, dz = c.z - z;
    if (dx * dx + dz * dz > 2.2 || Math.abs(c.y - y) > 1.2) continue;
    const d = Math.max(0.01, Math.hypot(c.x - J.px, c.z - J.pz));
    c.kx = (c.x - J.px) / d * 4; c.kz = (c.z - J.pz) / d * 4; c.vy = 3; c.piscar = 0.3;
    c.vida -= dv;
    if (c.vida <= 0) derrotar(c);
  }
}
export function atacarJogador(o) {
  const arma = armaNaMao();
  const g = calcularGolpe(arma);
  let dano = g.dano + extraEncanto(arma, J.ench[J.slot], -1);
  if (J.modo === CRIATIVO) dano = Math.max(dano, 8);
  const dx = o.x - J.px, dz = o.z - J.pz, d = Math.max(0.01, Math.hypot(dx, dz));
  rede.enviar({ t: 'ataque', alvo: o.id, dano, kx: dx / d * g.empurrao, ky: 4.5, kz: dz / d * g.empurrao,
    critico: g.critico, machado: tipoFerramenta(arma) === 3, fogo: 4 * nivelEnc(arma, J.ench[J.slot], E.ASPECTO) });
  o.piscar = 0.3;
  if (g.pancada) depoisDaPancada(arma, o.x, o.z, o);
  if (arma) gastarFerramenta();
}
export function receberGolpe(m) {
  if (J.modo === CRIATIVO || J.modo === ESPECTADOR || J.vida <= 0 || J.invencivel > 0) return;
  const de = J.outros.get(m.de);
  const ox = de ? de.x : J.px - m.kx, oz = de ? de.z : J.pz - m.kz;
  if (bloqueando() && naFrente(ox, oz)) {
    if (m.machado) { J.escudoDesativado = 5; avisar('O machado de ' + m.deNome + ' desativou o seu escudo por 5 segundos!'); }
    else { gastarEscudo(1 + Math.floor(m.dano)); J.golpeTexto = 'Defendido!'; J.golpeTempo = 0.6; }
    J.empX = m.kx * 0.3; J.empZ = m.kz * 0.3;
    return;
  }
  J.invencivel = 0.5;
  J.empX = m.kx; J.empZ = m.kz; J.vy = Math.max(J.vy, m.ky);
  if (m.fogo > 0) J.fogo = Math.max(J.fogo, m.fogo);
  machucar(m.dano, 'foi derrotado por ' + m.deNome);
}
export function atacar(c, arma) {
  if (c.tipo === T.CAIXINHA || c.vida <= 0) return;
  const temArma = arma && (J.modo === CRIATIVO || J.qt[J.slot] > 0);
  const g = calcularGolpe(temArma ? arma : AR);
  const e = temArma ? J.ench[J.slot] : 0;
  let dano = g.dano + extraEncanto(temArma ? arma : AR, e, c.tipo);
  const def = defesaCriatura(c.tipo) * Math.max(0, 1 - 0.15 * nivelEnc(arma, e, E.RUPTURA));
  dano *= 1 - def;
  if (c.tipo === T.PRIMUS) dano *= primusPousado(c) ? 1.0 : 0.6;
  if (J.modo === CRIATIVO) dano = 100;
  const dx = c.x - J.px, dz = c.z - J.pz, d = Math.max(0.01, Math.hypot(dx, dz));
  if (c.tipo !== T.PRIMUS && c.tipo !== T.VIGIA && c.tipo !== T.CRISTAL_CURADOR) {
    const k = c.tipo === T.GOLEM ? 0.15 : 1;
    c.kx = dx / d * g.empurrao * k; c.kz = dz / d * g.empurrao * k; c.vy = c.tipo === T.GOLEM ? 0 : 4.5;
  }
  c.piscar = 0.3;
  const fogoSeg = 4 * nivelEnc(arma, e, E.ASPECTO);
  if (fogoSeg > 0) c.fogo = Math.max(c.fogo || 0, fogoSeg);
  J.pilhagemAtual = nivelEnc(arma, e, E.PILHAGEM);
  if (g.varrida) varrer(c.x, c.y, c.z, c, dano);
  if (g.pancada) depoisDaPancada(arma, c.x, c.z, c);
  switch (c.tipo) {
    case T.FOFUCHO:
      c.fuga = 3;
      if (c.algodao <= 0) { guardarItem(B.ALGODAO, 1); avisar('+1 Algodão do Fofucho!'); c.algodao = 20; }
      break;
    case T.OVELHA:
      c.fuga = 3;
      if (c.algodao <= 0) { const n = 1 + rndInt(2); guardarItem(B.LA_BRANCA, n); avisar('+' + n + ' Lã Branca da Ovelha!'); c.algodao = 30; }
      break;
    case T.VACA: case T.ORBINHO: case T.COGUMELITO: c.fuga = 3; break;
    case T.VIAJANTE:
      if (!c.irritado) avisar('O Viajante Estelar ficou bravo!');
      c.irritado = true;
      if (rnd() < 0.45) teletransportar(c);
      break;
    case T.PRIMUS: case T.VIGIA: c.kx = c.kz = 0; break;
    case T.SHIEP: c.pavio = 0; break;
    case T.ALDEAO:
      c.fuga = 4;
      // bater num aldeão deixa os golens bravos com você
      for (const g2 of J.criaturas) if (g2.tipo === T.GOLEM && Math.hypot(g2.x - c.x, g2.z - c.z) < 24) g2.bravoComJogador = 30;
      avisar('Ei! Não bata nos aldeões!');
      break;
    case T.GOLEM: c.bravoComJogador = 30; break;
    case T.CRISTAL_CURADOR: c.vida = 0; derrotar(c); return;
  }
  c.vida -= dano;
  if (c.vida <= 0) derrotar(c);
  if (temArma) gastarFerramenta();
}
export function derrotar(c) {
  if (c.derrotadaContada) return;
  c.derrotadaContada = true;
  const n = 1 + rndInt(2) + (J.pilhagemAtual > 0 ? rndInt(J.pilhagemAtual + 1) : 0);
  J.pilhagemAtual = 0;
  ganharXp(xpDaCriatura(c.tipo));
  switch (c.tipo) {
    case T.CRISTAL_CURADOR: {
      explodir(c.x, c.y + 0.5, c.z, 1.4, 'estava perto demais de um Cristal Curador explodindo');
      const falta = J.criaturas.filter(k => k.tipo === T.CRISTAL_CURADOR && k.vida > 0 && k !== c).length;
      avisar(falta === 0 ? 'Todos os Cristais Curadores foram destruídos! O Primus não pode mais se curar!' : 'Cristal Curador destruído! Faltam ' + falta + '.');
      return;
    }
    case T.FOFUCHO: guardarItem(B.ALGODAO, n + 1); avisar('O Fofucho virou uma nuvem de algodão! +' + (n + 1) + ' Algodão'); break;
    case T.OVELHA: guardarItem(B.LA_BRANCA, n); guardarItem(B.CARNE, 1); avisar('+' + n + ' Lã Branca e +1 Carne'); break;
    case T.VACA: guardarItem(B.CARNE, n + 1); avisar('+' + (n + 1) + ' Carne'); break;
    case T.FERRUGEM: guardarItem(B.ENGRENAGEM, n); avisar('Ferrugem desmontado! +' + n + (n > 1 ? ' Engrenagens' : ' Engrenagem')); break;
    case T.ESQUELETO: guardarItem(B.GRAVETO, n + 1); avisar('Esqueleto derrotado! +' + (n + 1) + ' Gravetos'); break;
    case T.LAMPIAO: guardarItem(B.CHAMA_VIVA, 1); guardarItem(B.PO_BRASA, n); avisar('Lampião apagado! +1 Chama Viva e +' + n + ' Pó de Brasa'); break;
    case T.ESCARAVELHO: guardarItem(B.PO_BRASA, n); guardarItem(B.CARVAO, 1); avisar('Escaravelho derrotado! +' + n + ' Pó de Brasa e +1 Carvão'); break;
    case T.COGUMELITO: guardarItem(B.COGUMELO, n); avisar('+' + n + ' Cogumelo'); break;
    case T.VIAJANTE: guardarItem(B.POEIRA_ESTELAR, n + 2); avisar('O Viajante voltou para as estrelas! +' + (n + 2) + ' Poeira Estelar'); break;
    case T.VIGIA:
      guardarItem(B.NUCLEO_CRISTAL, 1); avisar('Vigia de Cristal derrotado! +1 Núcleo de Cristal');
      if (pegar(c.casaX, c.casaY, c.casaZ) === B.PEDESTAL) colocar(c.casaX, c.casaY, c.casaZ, B.PEDESTAL_VAZIO);
      break;
    case T.PRIMUS:
      for (const k of J.criaturas) if (k.tipo === T.CRISTAL_CURADOR) k.vida = 0;
      guardarItem(B.ESCAMA_PRIMORDIAL, 3); guardarItem(B.RUBI, 5); guardarItem(B.SAFIRA, 5); guardarItem(B.POEIRA_ESTELAR, 16);
      J.dragaoDerrotado = true; J.flashBranco = 1.2; J.tremor = 1.5;
      avisar('VOCÊ DERROTOU O PRIMUS DRACONICUS!');
      rede.enviar({ t: 'chat', txt: '★ ' + J.nomeJogador + ' derrotou o PRIMUS DRACONICUS! ★', sistema: true });
      break;
    case T.BRASINHA: guardarItem(B.PO_BRASA, n); avisar('Brasinha apagada! +' + n + ' Pó de Brasa'); break;
    case T.ORBINHO: guardarItem(B.POEIRA_ESTELAR, n + 1); avisar('O Orbinho virou poeira de estrelas! +' + (n + 1) + ' Poeira Estelar'); break;
    case T.SHIEP: guardarItem(B.CARVAO, n); avisar('Shiep apagado! +' + n + ' Carvão'); break;
    case T.GOLEM: { const f = 3 + rndInt(3); guardarItem(B.BARRA_FERRO, f); avisar('O Golem de Ferro caiu... +' + f + ' Barras de Ferro'); break; }
    case T.ALDEAO: avisar('Coitado do aldeão...'); break;
  }
}
// Explosão (Shiep, comando /bum, cama fora da Superfície)
export function explodir(x, y, z, raio, motivo) {
  const r = Math.ceil(raio);
  for (let ix = Math.floor(x) - r; ix <= Math.floor(x) + r; ix++)
    for (let iy = Math.trunc(y) - r; iy <= Math.trunc(y) + r; iy++)
      for (let iz = Math.floor(z) - r; iz <= Math.floor(z) + r; iz++) {
        const d2 = (ix + 0.5 - x) ** 2 + (iy + 0.5 - y) ** 2 + (iz + 0.5 - z) ** 2;
        if (d2 > raio * raio * (0.8 + rnd() * 0.35)) continue;
        const b = pegar(ix, iy, iz);
        if (b !== AR && b !== B.ROCHA_BASE && b !== B.AGUA) quebrar(ix, iy, iz, false);
      }
  const alcance = raio * 2.3;
  const dx = J.px - x, dy = (J.py + 0.9) - y, dz = J.pz - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d < alcance && J.modo !== ESPECTADOR) {
    const forca = 1 - d / alcance;
    machucarDe(x, z, forca * 16 * DANO_DIFIC[J.dificuldade], motivo);
    J.empX = dx / Math.max(d, 0.1) * 12 * forca; J.empZ = dz / Math.max(d, 0.1) * 12 * forca;
    J.vy = Math.max(J.vy, 9 * forca);
    J.tremor = Math.max(J.tremor, forca * 1.3);
    J.flashBranco = Math.max(J.flashBranco, forca * 0.8);
  }
  explodirCriaturas(x, y, z, alcance, 16);
  avisar('BUM!');
}

// =====================================================================
//  CARGA DE VENTO (novo!): uma bolinha de vento que empurra tudo, sem quebrar blocos
// =====================================================================
export function jogarCargaDeVento() {
  const fx = Math.sin(J.yaw) * Math.cos(J.pitch), fy = Math.sin(J.pitch), fz = Math.cos(J.yaw) * Math.cos(J.pitch);
  const c = { x: J.px + fx * 0.5, y: J.py + OLHOS - 0.1 + fy * 0.5, z: J.pz + fz * 0.5, vx: fx * 22, vy: fy * 22, vz: fz * 22, vida: 4, minha: true };
  J.cargas.push(c);
  rede.enviar({ t: 'carga', x: c.x, y: c.y, z: c.z, vx: c.vx, vy: c.vy, vz: c.vz, dim: J.dimAtual });
}
export function atualizarCargas(dt) {
  for (const c of J.cargas) {
    c.vida -= dt;
    const passos = 4;
    for (let k = 0; k < passos && c.vida > 0; k++) {
      const nx = c.x + c.vx * dt / passos, ny = c.y + c.vy * dt / passos, nz = c.z + c.vz * dt / passos;
      let bateu = solido(pegar(nx, ny, nz));
      if (!bateu) for (const cr of J.criaturas) {
        if (cr.vida <= 0 || cr.tipo === T.CAIXINHA) continue;
        const l = cr.tipo === T.PRIMUS ? 1 : (T.LARGURA_CRIATURA[cr.tipo] || 0.4) + 0.2;
        if (Math.abs(cr.x - nx) < l && Math.abs(cr.z - nz) < l && ny > cr.y && ny < cr.y + (T.ALTURA_CRIATURA[cr.tipo] || 1)) { bateu = true; break; }
      }
      if (!bateu && !c.minha && Math.abs(J.px - nx) < 0.5 && Math.abs(J.pz - nz) < 0.5 && ny > J.py && ny < J.py + ALT) bateu = true;
      if (bateu) { estourarVento(c.x, c.y, c.z, c.minha); c.vida = 0; break; }
      c.x = nx; c.y = ny; c.z = nz;
    }
    if (c.vida <= 0 && !c.estourou && c.minha) { c.estourou = true; }
  }
  J.cargas = J.cargas.filter(c => c.vida > 0);
}
export function estourarVento(x, y, z, minha) {
  // partículas de vento
  for (let i = 0; i < 18; i++) {
    const a = rnd() * Math.PI * 2, b = (rnd() - 0.3) * Math.PI;
    J.particulas.push({ x, y, z, vx: Math.cos(a) * Math.cos(b) * 5, vy: Math.sin(b) * 5, vz: Math.sin(a) * Math.cos(b) * 5, vida: 0.5 + rnd() * 0.3, cor: 0xC8F0FF });
  }
  const R = 2.8;
  const dx = J.px - x, dy = J.py + 0.9 - y, dz = J.pz - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d < R && J.modo !== ESPECTADOR) {
    const f = 1 - d / R;
    J.empX += dx / Math.max(d, 0.2) * 9 * f; J.empZ += dz / Math.max(d, 0.2) * 9 * f;
    J.vy = Math.max(J.vy, 6 + 9 * f);            // pulo de vento!
    J.alturaQueda = J.py; J.semQueda = true;      // a carga de vento não deixa você se machucar na queda
    J.voando = false;
  }
  for (const c of J.criaturas) {
    if (c.vida <= 0 || c.tipo === T.CAIXINHA || c.tipo === T.PRIMUS || c.tipo === T.CRISTAL_CURADOR) continue;
    const cx = c.x - x, cy = c.y + 0.5 - y, cz = c.z - z, cd = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (cd >= R + 0.5) continue;
    const f = 1 - cd / (R + 0.5);
    c.kx = cx / Math.max(cd, 0.2) * 10 * f; c.kz = cz / Math.max(cd, 0.2) * 10 * f; c.vy = 7 * f + 3;
    if (minha) { c.vida -= 1; c.piscar = 0.2; if (c.vida <= 0) derrotar(c); }
    if (ehAnimal(c.tipo)) c.fuga = 3;
  }
  // abre e fecha portas com o vento
  for (let ix = Math.floor(x) - 1; ix <= Math.floor(x) + 1; ix++) for (let iy = Math.floor(y) - 1; iy <= Math.floor(y) + 1; iy++) for (let iz = Math.floor(z) - 1; iz <= Math.floor(z) + 1; iz++)
    if (minha && ehPorta(pegar(ix, iy, iz)) && !ehPorta(pegar(ix, iy - 1, iz))) alternarPorta(ix, iy, iz);
}

// =====================================================================
//  QUEBRAR, COLOCAR, USAR
// =====================================================================
export function colocar(x, y, z, b) {
  if (y < 0 || y >= MY) return;
  if (J.dimAtual !== SUPERFICIE && (x < 0 || z < 0 || x >= MX || z >= MZ)) return;
  mundo.atual.por(x, y, z, b);
  rede.enviar({ t: 'bloco', dim: J.dimAtual, x, y, z, b });
}
export function quebrar(x, y, z, comDrop = true) {
  const b = pegar(x, y, z);
  colocar(x, y, z, AR);
  if (ehRecipiente(b)) quebrouRecipiente(x, y, z, b);
  if (ehPorta(b)) {
    if (ehPorta(pegar(x, y + 1, z))) colocar(x, y + 1, z, AR);
    else if (ehPorta(pegar(x, y - 1, z))) colocar(x, y - 1, z, AR);
  }
  if (ehCama(b)) {
    const d = direcao(b), s = ehCabeceira(b) ? -1 : 1;
    const ox = x + DIR_X[d] * s, oz = z + DIR_Z[d] * s;
    if (ehCama(pegar(ox, y, oz))) colocar(ox, y, oz, AR);
  }
}
export function criaturaEm(x, y, z) {
  for (const c of J.criaturas) {
    if (c.vida <= 0) continue;
    const l = T.LARGURA_CRIATURA[c.tipo];
    if (x < c.x + l && x + 1 > c.x - l && z < c.z + l && z + 1 > c.z - l && y < c.y + T.ALTURA_CRIATURA[c.tipo] && y + 1 > c.y) return true;
  }
  return false;
}
export function atualizarAcoes(dt) {
  if (J.esperaAcao > 0) J.esperaAcao -= dt;
  J.recarga += dt;
  const clique = J.cliqueNovo;
  J.cliqueNovo = false;
  if (!J.mousePreso || J.modo === ESPECTADOR || J.dormindo) { J.progresso = 0; return; }
  const naMao = J.inv[J.slot];
  const temItem = naMao && (J.modo === CRIATIVO || J.qt[J.slot] > 0);
  const defendendo = bloqueando();
  // Lança com Investida
  if (clique && J.botaoEsq && !defendendo && temItem && ehLanca(naMao) && carga() >= 0.9) {
    const inv2 = nivelEnc(naMao, J.ench[J.slot], E.INVESTIDA);
    if (inv2 > 0 && (J.energia > 6 || J.modo === CRIATIVO)) {
      const forca = 7 + 4 * inv2;
      J.empX += Math.sin(J.yaw) * forca; J.empZ += Math.cos(J.yaw) * forca;
      if (J.noChao) J.vy = Math.max(J.vy, 2.5);
      if (J.modo === SOBREVIVENCIA || J.modo === AVENTURA) J.energia = Math.max(0, J.energia - 0.5 * inv2);
      J.golpeTexto = 'Investida!'; J.golpeTempo = 0.6;
    }
  }
  // atacar
  if (J.botaoEsq && !defendendo && (J.alvoCriatura || J.alvoOutro)) {
    if (clique || carga() >= 1) {
      if (J.alvoOutro) { if (J.pvpServidor) atacarJogador(J.alvoOutro); else { avisar('O PvP está desligado neste servidor.'); J.recarga = 0; J.soco = 1; } }
      else atacar(J.alvoCriatura, naMao);
    }
    J.progresso = 0;
    return;
  }
  if (clique && J.alvoX === SEM_ALVO && !defendendo) { J.soco = 1; J.recarga = 0; J.socouRede = true; }
  const podeMexer = J.modo === SOBREVIVENCIA || J.modo === CRIATIVO;
  // quebrar
  if (J.botaoEsq && !defendendo && podeMexer && J.alvoX !== SEM_ALVO) {
    const b = pegar(J.alvoX, J.alvoY, J.alvoZ);
    J.soco = Math.max(J.soco, 0.55 + 0.45 * Math.abs(Math.sin(J.tempo * 9)));
    J.socouRede = true;
    if (J.modo === CRIATIVO) {
      if (J.esperaAcao <= 0) { quebrar(J.alvoX, J.alvoY, J.alvoZ); J.esperaAcao = 0.22; }
    } else if (b !== B.ROCHA_BASE) {
      const cat = categoria(b), tipo = temItem ? tipoFerramenta(naMao) : 0, nivel = temItem ? nivelFerramenta(naMao) : 0;
      let velocidade = (cat !== 0 && tipo === cat) ? (nivel === 1 ? 2 : nivel === 2 ? 4 : nivel === 3 ? 6 : 8) : 1;
      const efi = temItem ? nivelEnc(naMao, J.ench[J.slot], E.EFICIENCIA) : 0;
      if (efi > 0 && cat !== 0 && tipo === cat) velocidade += efi * efi + 1;
      const tempoQuebra = DUREZA[b] * (cat === 1 && tipo !== 1 ? 3.3 : 1) / velocidade;
      J.progresso += dt / Math.max(0.05, tempoQuebra);
      if (J.progresso >= 1) {
        quebrar(J.alvoX, J.alvoY, J.alvoZ);
        const dropa = cat !== 1 || (tipo === 1 && nivel >= nivelNecessario(b));
        if (dropa) soltarDrop(b, J.alvoX, J.alvoY, J.alvoZ);
        else avisar(tipo === 1 ? 'Precisa de uma picareta melhor!' : 'Precisa de uma picareta!');
        if (cat !== 0 || tipo === 4) gastarFerramenta();
        J.progresso = 0;
      }
    }
  } else J.progresso = 0;
  // vaca: leite; aldeão: trocas
  if (J.botaoDir && J.esperaAcao <= 0 && J.alvoCriatura) {
    const c = J.alvoCriatura;
    if (c.tipo === T.VACA) {
      if (c.algodao <= 0) { guardarItem(B.LEITE, 1); avisar('+1 Garrafa de Leite!'); c.algodao = 20; }
      else avisar('A vaca precisa descansar um pouquinho.');
      J.esperaAcao = 0.5; return;
    }
    if (c.tipo === T.ALDEAO) {
      import('./ui.js').then(ui => ui.abrirTrocas(c));
      J.esperaAcao = 0.5; J.botaoDir = false; return;
    }
  }
  // clique direito em blocos que fazem alguma coisa
  if (J.botaoDir && J.esperaAcao <= 0 && J.alvoX !== SEM_ALVO && J.modo !== ESPECTADOR && !shift()) {
    const b = pegar(J.alvoX, J.alvoY, J.alvoZ);
    const [x, y, z] = [J.alvoX, J.alvoY, J.alvoZ];
    const ui = () => import('./ui.js');
    if (ehPorta(b)) { alternarPorta(x, y, z); J.soco = 1; J.esperaAcao = 0.25; J.botaoDir = false; return; }
    if (ehCama(b)) { usarCama(x, y, z, b); J.esperaAcao = 0.5; J.botaoDir = false; return; }
    if (ehRecipiente(b)) { abrirRecipiente(x, y, z, b); J.esperaAcao = 0.3; J.botaoDir = false; return; }
    if (b === B.BANCADA) { ui().then(u => u.abrirEstacao(EST_BANCADA)); J.esperaAcao = 0.3; J.botaoDir = false; return; }
    if (b === B.ALTAR_RUNICO) { ui().then(u => u.abrirEstacao(EST_ALTAR)); J.esperaAcao = 0.3; J.botaoDir = false; return; }
    if (b === B.PORTAL_NETHERMAIN || b === B.PORTAL_ORIGIN) {
      const destino = b === B.PORTAL_NETHERMAIN ? (J.dimAtual === NETHERMAIN ? SUPERFICIE : NETHERMAIN) : (J.dimAtual === ORIGIN ? SUPERFICIE : ORIGIN);
      viajar(destino); J.esperaAcao = 1.0; J.botaoDir = false; return;
    }
  }
  // clique direito com o item da mão
  if (J.botaoDir && J.esperaAcao <= 0 && temItem) {
    if (naMao === B.CARGA_VENTO) {
      jogarCargaDeVento();
      if (J.modo !== CRIATIVO) { J.qt[J.slot]--; if (J.qt[J.slot] <= 0) { J.inv[J.slot] = AR; J.qt[J.slot] = 0; } }
      J.soco = 1; J.esperaAcao = 0.5;
      return;
    }
    if (ehOvo(naMao) && J.alvoX !== SEM_ALVO) {
      const t = criaturaDoOvo(naMao);
      const x = J.alvoX + J.alvoNX + 0.5, y = J.alvoY + J.alvoNY, z = J.alvoZ + J.alvoNZ + 0.5;
      const c = criarCriatura(t, x, y + (t === T.LAMPIAO ? 2 : 0), z);
      if (t === T.ALDEAO || t === T.GOLEM) { c.casaX = x; c.casaZ = z; c.doJogador = true; }
      avisar(T.NOMES_CRIATURA[t] + ' apareceu!');
      if (J.modo !== CRIATIVO) { J.qt[J.slot]--; if (J.qt[J.slot] <= 0) { J.inv[J.slot] = AR; J.qt[J.slot] = 0; } }
      J.soco = 1; J.esperaAcao = 0.3;
      return;
    }
    if (ehComida(naMao) && (J.modo === SOBREVIVENCIA || J.modo === AVENTURA)) {
      if (J.energia < 20) {
        const ganho = valorComida(naMao);
        J.energia = Math.min(20, J.energia + ganho); J.cansaco = 0;
        J.qt[J.slot]--;
        if (J.qt[J.slot] <= 0) { J.inv[J.slot] = AR; J.qt[J.slot] = 0; }
        avisar(naMao === B.BATERIA ? 'Bateria recarregada! +8 de energia' : 'Nham! +' + ganho + ' de energia');
      }
      J.esperaAcao = 0.5;
    } else if ((naMao === B.ITEM_PORTA || naMao === B.ITEM_CAMA) && podeMexer && J.alvoX !== SEM_ALVO) {
      const nx = J.alvoX + J.alvoNX, ny = J.alvoY + J.alvoNY, nz = J.alvoZ + J.alvoNZ;
      const ok = naMao === B.ITEM_PORTA ? colocarPorta(nx, ny, nz) : colocarCama(nx, ny, nz);
      if (ok) { J.soco = 1; if (J.modo === SOBREVIVENCIA) { J.qt[J.slot]--; if (J.qt[J.slot] <= 0) { J.qt[J.slot] = 0; J.inv[J.slot] = AR; } } }
      else avisar(naMao === B.ITEM_PORTA ? 'A porta precisa de 2 blocos livres em cima do chão.' : 'A cama precisa de 2 blocos livres em cima do chão.');
      J.esperaAcao = 0.3;
    } else if (ehBloco(naMao) && podeMexer && J.alvoX !== SEM_ALVO) {
      const nx = J.alvoX + J.alvoNX, ny = J.alvoY + J.alvoNY, nz = J.alvoZ + J.alvoNZ;
      const atual = pegar(nx, ny, nz);
      if ((atual === AR || liquido(atual)) && ny >= 0 && ny < MY && !criaturaEm(nx, ny, nz)) {
        mundo.atual.por(nx, ny, nz, naMao);
        if (colide()) mundo.atual.por(nx, ny, nz, atual);
        else {
          rede.enviar({ t: 'bloco', dim: J.dimAtual, x: nx, y: ny, z: nz, b: naMao });
          J.soco = 1;
          if (J.modo === SOBREVIVENCIA) { J.qt[J.slot]--; if (J.qt[J.slot] <= 0) { J.qt[J.slot] = 0; J.inv[J.slot] = AR; } }
          if (ehRecipiente(naMao)) rede.enviar({ t: 'rec_quebrar', dim: J.dimAtual, x: nx, y: ny, z: nz, quebrou: false });
        }
      }
      J.esperaAcao = 0.22;
    }
  }
}
export function soltarDrop(b, x, y, z) {
  const solta = (id, n) => soltarItemEm(id, n, 0, 0, x + 0.5, y + 0.5, z + 0.5);
  if (ehPorta(b)) { solta(B.ITEM_PORTA, 1); return; }
  if (ehCama(b)) { solta(B.ITEM_CAMA, 1); return; }
  const naMao = armaNaMao();
  const minerio = b === B.MIN_CARVAO || b === B.CRISTAL || b === B.MIN_RUBI || b === B.MIN_SAFIRA || b === B.BRASITA || b === B.CRISTAL_ORIGEM;
  if (naMao && nivelEnc(naMao, J.ench[J.slot], E.TOQUE_SUAVE) > 0 && b !== B.BAU_ORIGEM && b !== B.BAU_ANTIGO && b !== B.BAU_ANTIGO_ABERTO && b !== B.PEDESTAL) { solta(b, 1); return; }
  if (minerio) {
    if (b === B.MIN_CARVAO) ganharXp(rndInt(3));
    else if (b === B.BRASITA || b === B.CRISTAL_ORIGEM) ganharXp(1 + rndInt(3));
    else ganharXp(3 + rndInt(5));
    const fort = naMao ? nivelEnc(naMao, J.ench[J.slot], E.FORTUNA) : 0;
    if (fort > 0) { const extra = Math.max(0, rndInt(fort + 2) - 1); for (let k = 0; k < extra; k++) dropSimples(b, solta); }
  }
  dropSimples(b, solta);
}
function dropSimples(b, solta) {
  switch (b) {
    case B.GRAMA: case B.GRAMA_SECA: solta(B.TERRA, 1); break;
    case B.FOLHA_TROPICAL: case B.FOLHA_ARAUCARIA: case B.FOLHA_IPE: case B.FOLHAS:
      if (rnd() < (b === B.FOLHAS ? 0.18 : 0.15)) { solta(B.FRUTINHA, 1); avisar('+1 Frutinha!'); }
      else if (rnd() < 0.12) solta(B.GRAVETO, 1);
      break;
    case B.PEDRA: solta(B.PEDREGULHO, 1); break;
    case B.MIN_CARVAO: solta(B.CARVAO, 1); break;
    case B.CRISTAL: solta(B.FRAG_CRISTAL, 1 + rndInt(2)); break;
    case B.VIDRO: break;
    case B.BRASITA: solta(B.PO_BRASA, 1 + rndInt(2)); break;
    case B.CRISTAL_ORIGEM: solta(B.POEIRA_ESTELAR, 1 + rndInt(2)); break;
    case B.GRAMA_ESTELAR: solta(B.PEDRA_ESTELAR, 1); break;
    case B.MIN_RUBI: solta(B.RUBI, 1); break;
    case B.MIN_SAFIRA: solta(B.SAFIRA, 1); break;
    case B.BAU_ORIGEM: case B.BAU_ANTIGO: case B.BAU_ANTIGO_ABERTO: solta(B.BAU, 1); break;
    case B.PEDESTAL: solta(B.PEDESTAL_VAZIO, 1); break;
    default: solta(b, 1);
  }
}

// =====================================================================
//  PORTAS E CAMAS
// =====================================================================
function direcaoDoOlhar() {
  const ax = Math.sin(J.yaw), az = Math.cos(J.yaw);
  return Math.abs(az) >= Math.abs(ax) ? (az > 0 ? 0 : 2) : (ax > 0 ? 1 : 3);
}
function livre(x, y, z) { const a = pegar(x, y, z); return y >= 0 && y < MY && (a === AR || liquido(a)) && !criaturaEm(x, y, z); }
function colocarPorta(x, y, z) {
  if (!livre(x, y, z) || !livre(x, y + 1, z) || !solido(pegar(x, y - 1, z))) return false;
  const b = B.PORTA + direcaoDoOlhar(), a0 = pegar(x, y, z), a1 = pegar(x, y + 1, z);
  mundo.atual.por(x, y, z, b); mundo.atual.por(x, y + 1, z, b);
  if (colide()) { mundo.atual.por(x, y, z, a0); mundo.atual.por(x, y + 1, z, a1); return false; }
  colocar(x, y, z, b); colocar(x, y + 1, z, b);
  return true;
}
function colocarCama(x, y, z) {
  const d = direcaoDoOlhar(), hx = x + DIR_X[d], hz = z + DIR_Z[d];
  if (!livre(x, y, z) || !livre(hx, y, hz) || !solido(pegar(x, y - 1, z)) || !solido(pegar(hx, y - 1, hz))) return false;
  const a0 = pegar(x, y, z), a1 = pegar(hx, y, hz);
  mundo.atual.por(x, y, z, B.CAMA_PE + d); mundo.atual.por(hx, y, hz, B.CAMA_CABECA + d);
  if (colide()) { mundo.atual.por(x, y, z, a0); mundo.atual.por(hx, y, hz, a1); return false; }
  colocar(x, y, z, B.CAMA_PE + d); colocar(hx, y, hz, B.CAMA_CABECA + d);
  return true;
}
export function alternarPorta(x, y, z) {
  const b = pegar(x, y, z);
  if (!ehPorta(b)) return;
  const nova = portaAberta(b) ? B.PORTA + direcao(b) : B.PORTA_ABERTA + direcao(b);
  colocar(x, y, z, nova);
  if (ehPorta(pegar(x, y + 1, z))) colocar(x, y + 1, z, nova);
  if (ehPorta(pegar(x, y - 1, z))) colocar(x, y - 1, z, nova);
}
function usarCama(x, y, z, b) {
  if (J.dimAtual !== SUPERFICIE) {
    quebrar(x, y, z);
    explodir(x + 0.5, y + 0.5, z + 0.5, 2.6, 'tentou dormir numa cama fora da Superfície');
    avisar('A cama explodiu! Camas só funcionam na Superfície.');
    return;
  }
  let hx = x, hz = z;
  if (!ehCabeceira(b)) { hx = x + DIR_X[direcao(b)]; hz = z + DIR_Z[direcao(b)]; }
  const nova = !J.temCama || J.camaX !== hx || J.camaY !== y || J.camaZ !== hz;
  J.temCama = true; J.camaX = hx; J.camaY = y; J.camaZ = hz;
  if (nova) chat('Ponto de renascimento definido nesta cama!', '#ffe696');
  if (!ehNoite()) { avisar('Você só pode dormir à noite.'); return; }
  for (const c of J.criaturas)
    if (ehPerigosa(c.tipo) && c.vida > 0 && c.tipo !== T.PRIMUS && Math.abs(c.x - J.px) < 8 && Math.abs(c.z - J.pz) < 8 && Math.abs(c.y - J.py) < 5) {
      avisar('Você não pode dormir agora: tem monstros por perto!');
      return;
    }
  J.dormindo = true; J.dormirTempo = 0;
  J.px = hx + 0.5; J.pz = hz + 0.5; J.py = y + ALT_CAMA;
  J.vx = J.vy = J.vz = J.empX = J.empZ = 0; J.voando = false; J.progresso = 0;
  rede.enviar({ t: 'dormir', v: true });
}
export function acordar(msg) {
  if (!J.dormindo) return;
  J.dormindo = false;
  if (ehCama(pegar(J.camaX, J.camaY, J.camaZ))) ficarDePeAoLado(J.camaX, J.camaY, J.camaZ);
  rede.enviar({ t: 'dormir', v: false });
  if (msg) avisar(msg);
}
function ficarDePeAoLado(x, y, z) {
  for (let r = 1; r <= 2; r++) for (let ddx = -r; ddx <= r; ddx++) for (let ddz = -r; ddz <= r; ddz++) {
    if (Math.max(Math.abs(ddx), Math.abs(ddz)) !== r) continue;
    const cx = x + ddx, cz = z + ddz;
    for (let yy = y + 1; yy >= y - 1; yy--) {
      const chao = pegar(cx, yy - 1, cz);
      if (!solido(chao) || ehCama(chao) || solido(pegar(cx, yy, cz)) || solido(pegar(cx, yy + 1, cz))) continue;
      J.px = cx + 0.5; J.py = yy; J.pz = cz + 0.5;
      if (!colide()) { J.alturaQueda = J.py; return; }
    }
  }
  J.px = x + 0.5; J.pz = z + 0.5; J.py = y + ALT_CAMA; J.alturaQueda = J.py;
}

// =====================================================================
//  BAÚS E FORNALHAS (quem guarda é o servidor)
// =====================================================================
export function novoRecipiente(b) {
  const r = { tipo: b === B.FORNALHA ? 'fornalha' : 'bau', s: Array.from({ length: b === B.FORNALHA ? 3 : 27 }, () => [0, 0, 0, 0]),
    queima: 0, queimaMax: 0, prog: 0, ms: Date.now() };
  if (ehBauDeEstrutura(b)) gerarSaque(r, b);
  return r;
}
function gerarSaque(r, b) {
  const antigo = b === B.BAU_ANTIGO;
  const tesouros = !antigo ? [[B.BARRA_OURO, 2, 5], [B.BARRA_FERRO, 3, 6], [B.SAFIRA, 1, 3], [B.RUBI, 1, 2], [B.POEIRA_ESTELAR, 3, 8],
    [B.BATERIA, 1, 3], [B.FRAG_CRISTAL, 2, 4], [B.NUCLEO_CRISTAL, 1, 1], [B.CHAMA_VIVA, 1, 2], [B.BARRA_COBRE, 2, 6]]
    : J.dimAtual === NETHERMAIN ? [[B.PO_BRASA, 2, 6], [B.CHAMA_VIVA, 1, 2], [B.BARRA_OURO, 2, 4], [B.RUBI, 1, 2], [B.COGUMELO, 2, 5],
      [B.POEIRA_ESTELAR, 2, 4], [B.BATERIA, 1, 2], [B.CARVAO, 3, 8]]
      : [[B.BARRA_FERRO, 2, 5], [B.CARVAO, 3, 8], [B.BARRA_OURO, 1, 3], [B.FRUTINHA, 2, 5], [B.CARNE, 1, 3],
        [B.BARRA_COBRE, 2, 5], [B.PO_BRASA, 1, 3], [B.FRAG_CRISTAL, 1, 2], [B.GRAVETO, 3, 6], [B.LEITE, 1, 2], [B.CARGA_VENTO, 2, 4]];
  const n = 4 + rndInt(4);
  const poe = (id, q, d) => { for (let t = 0; t < 40; t++) { const i = rndInt(r.s.length); if (!r.s[i][0]) { r.s[i] = [id, q, d, 0]; return; } } };
  for (let i = 0; i < n; i++) { const t = tesouros[rndInt(tesouros.length)]; poe(t[0], t[1] + rndInt(t[2] - t[1] + 1), durabilidadeMax(t[0])); }
  if (!antigo && rnd() < 0.15) poe(B.PIC_RUBI, 1, durabilidadeMax(B.PIC_RUBI));
  if (antigo && rnd() < 0.25) poe(B.PIC_FERRO, 1, durabilidadeMax(B.PIC_FERRO));
  if (antigo && rnd() < 0.3) poe(B.OVO_INI + rndInt(5), 1, 0);    // um ovo de animal, aldeão ou golem!
}
export function abrirRecipiente(x, y, z, b) {
  J.recX = x; J.recY = y; J.recZ = z; J.recBloco = b;
  J.recAberto = null;   // espera o servidor mandar
  rede.enviar({ t: 'rec_abrir', dim: J.dimAtual, x, y, z, sugestao: novoRecipiente(b) });
  import('./ui.js').then(ui => ui.abrirEstacao(b === B.FORNALHA ? EST_FORNALHA : EST_BAU));
}
export function recipienteMudou() {
  const r = J.recAberto;
  if (!r) return;
  rede.enviar({ t: 'rec', dim: J.dimAtual, x: J.recX, y: J.recY, z: J.recZ, r: { ...r, idade: Date.now() - r.ms } });
}
export function recebeuRecipiente(m) {
  if (m.dim === J.dimAtual && m.x === J.recX && m.y === J.recY && m.z === J.recZ && J.tela === T_INVENTARIO && J.estacao !== EST_INVENTARIO) {
    const r = m.r;
    r.ms = Date.now() - Math.max(0, Math.min(r.idade || 0, 3600000));
    J.recAberto = r;
  }
}
function quebrouRecipiente(x, y, z, b) {
  rede.enviar({ t: 'rec_quebrar', dim: J.dimAtual, x, y, z, quebrou: true, saque: ehBauDeEstrutura(b) ? novoRecipiente(b) : null });
}
// A fornalha cozinha (contando o tempo que passou, igual ao Java)
export function atualizarFornalha(f) {
  if (!f || f.tipo !== 'fornalha') return false;
  const agora = Date.now();
  let dt = Math.max(0, Math.min(3600, (agora - f.ms) / 1000));
  f.ms = agora;
  let mudou = false, voltas = 0;
  while (dt > 1e-9 && voltas++ < 5000) {
    const ent = f.s[0], comb = f.s[1], sai = f.s[2];
    const r = receitaFornalha(ent[0]);
    let pode = false;
    if (r && ent[1] >= principalDaFornalha(r)[1]) pode = !sai[0] || !sai[1] || (sai[0] === r.resultado && sai[1] + r.quantidade <= maxPilha(r.resultado));
    if (f.queima <= 0 && pode && comb[0] && comb[1] > 0 && tempoQueima(comb[0]) > 0) {
      f.queima = f.queimaMax = tempoQueima(comb[0]);
      comb[1]--; if (comb[1] <= 0) { comb[0] = 0; comb[1] = 0; }
      mudou = true;
    }
    if (f.queima <= 0) { if (f.prog > 0) { f.prog = 0; mudou = true; } break; }
    const passo = pode ? Math.min(dt, Math.min(f.queima, TEMPO_FORNALHA - f.prog)) : Math.min(dt, f.queima);
    f.queima -= passo; dt -= passo;
    if (pode) {
      f.prog += passo;
      if (f.prog >= TEMPO_FORNALHA - 1e-9) {
        f.prog = 0;
        ent[1] -= principalDaFornalha(r)[1];
        if (ent[1] <= 0) { ent[0] = 0; ent[1] = 0; }
        if (!sai[0] || !sai[1]) { sai[0] = r.resultado; sai[1] = r.quantidade; sai[2] = durabilidadeMax(r.resultado); sai[3] = 0; }
        else sai[1] += r.quantidade;
        mudou = true;
      }
    } else f.prog = 0;
  }
  return mudou;
}
let relogioFornalha = 0;
export function atualizarFornalhaAberta(dt) {
  relogioFornalha += dt;
  if (relogioFornalha < 0.25) return;
  relogioFornalha = 0;
  if (J.recAberto && J.recAberto.tipo === 'fornalha' && atualizarFornalha(J.recAberto)) recipienteMudou();
}

// =====================================================================
//  DIMENSÕES
// =====================================================================
const posDim = [];
export function trocarDimensao(destino) {
  posDim[J.dimAtual] = [J.px, J.py, J.pz];
  J.criaturas = J.criaturas.filter(c => c.tipo === T.CAIXINHA);
  J.flechas = []; J.cargas = [];
  J.progresso = 0;
  J.dimAtual = destino;
  mundo.atual = dimensao(destino);
  aplicarPendentes(destino);
  limparMalhas();
}
export function viajar(destino) {
  const primeiraVez = !posDim[destino] && destino !== SUPERFICIE;
  trocarDimensao(destino);
  if (posDim[destino] && !primeiraVez) {
    [J.px, J.py, J.pz] = posDim[destino];
    let g = 0; while (colide() && g++ < MY) J.py += 1;
  } else if (destino === SUPERFICIE) {
    J.px = J.spawnX; J.py = J.spawnY; J.pz = J.spawnZ;
  } else {
    // primeira visita: acha um lugar seguro perto do meio e põe um portal de volta
    const cx = MX / 2, cz = MZ / 2;
    let ax = cx, az = cz, ay = -1;
    busca:
    for (let raio = 0; raio < 50; raio++) for (let dx = -raio; dx <= raio; dx++) for (let dz = -raio; dz <= raio; dz++) {
      const x = cx + dx, z = cz + dz;
      if (x < 3 || z < 3 || x >= MX - 3 || z >= MZ - 3) continue;
      const y = chaoDim(x, z);
      if (y > 2 && pegar(x, y, z) !== B.MAGMA && pegar(x, y + 1, z) === AR && pegar(x, y + 2, z) === AR
        && solido(pegar(x + 2, y, z)) && pegar(x + 2, y + 1, z) === AR) { ax = x; az = z; ay = y; break busca; }
    }
    if (ay < 0) {
      ay = 30;
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) colocar(ax + dx, ay, az + dz, destino === NETHERMAIN ? B.PEDRUMBRA : B.PEDRA_ESTELAR);
      for (let dy = 1; dy <= 3; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) colocar(ax + dx, ay + dy, az + dz, AR);
    }
    if (pegar(ax + 2, ay + 1, az) !== B.PORTAL_NETHERMAIN && pegar(ax + 2, ay + 1, az) !== B.PORTAL_ORIGIN)
      colocar(ax + 2, ay + 1, az, destino === NETHERMAIN ? B.PORTAL_NETHERMAIN : B.PORTAL_ORIGIN);
    J.px = ax + 0.5; J.py = ay + 1; J.pz = az + 0.5;
  }
  J.vx = J.vy = J.vz = J.empX = J.empZ = 0;
  J.alturaQueda = J.py;
  const msg = destino === NETHERMAIN ? 'Bem-vindo a Nethermain! Cuidado com o magma e as Brasinhas.'
    : destino === ORIGIN ? 'Bem-vindo a The Origin! Não caia das ilhas!' : 'De volta à Superfície!';
  avisar(msg);
  chat(msg, destino === NETHERMAIN ? '#ffaa6e' : destino === ORIGIN ? '#aae6ff' : '#c8ffc8');
}
export function chaoDim(x, z) {
  if (J.dimAtual === NETHERMAIN) {
    for (let y = 1; y < MY - 3; y++) if (solido(pegar(x, y, z)) && pegar(x, y + 1, z) === AR && pegar(x, y + 2, z) === AR && y < 40) return y;
    return 0;
  }
  return topo(x, z);
}
