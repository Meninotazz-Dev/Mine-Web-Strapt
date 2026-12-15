// =====================================================================
//  criaturas.js — as criaturas (Criaturas.java e Chefe.java) e as novas:
//  ALDEÕES e GOLENS DE FERRO, que moram nas vilas.
//  Igual ao Java, cada jogador cuida das criaturas perto dele.
// =====================================================================
import { B, T, AR, MY, MX, MZ, SUPERFICIE, NETHERMAIN, ORIGIN, C, solido, forma, ehFolha, ehPerigosa, ehAnimal, DANO_DIFIC,
  SOBREVIVENCIA, AVENTURA, ESPECTADOR, brilha } from './dados.js';
import { J, mundo, pegar, colideCaixa, topo, ehNoite, luzDoDia, avisar, rnd, rndInt, L0, L1, ALT, LARG, OLHOS, SEM_ALVO, T_MORTE } from './estado.js';
import { machucarDe, adicionar, derrotar, explodir, chaoDim, guardarItem } from './jogo.js';
import { chat } from './ui.js';

const SEGMENTOS_PRIMUS = C.SEGMENTOS_PRIMUS, ESPACO_SEGMENTO = C.ESPACO_SEGMENTO;
const L = t => T.LARGURA_CRIATURA[t], A = t => T.ALTURA_CRIATURA[t];

export function criarCriatura(tipo, x, y, z) {
  const c = { tipo, x, y, z, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, yaw: rnd() * Math.PI * 2, vida: T.VIDA_CRIATURA[tipo],
    timer: 0, fuga: 0, ataque: 0, piscar: 0, pernas: 0, algodao: 0, preso: 0, desvio: 0, desvioAng: 0, pavio: 0, morrendo: 0,
    fogo: 0, fogoTick: 0, derrotada: false, noChao: false, andando: false, irritado: false, fase: 0, tiros: 0, angulo: 0,
    id: Math.random() };
  J.criaturas.push(c);
  return c;
}

// =====================================================================
//  LUZ (de 0 a 15), igual ao Minecraft: monstros nascem no escuro
// =====================================================================
function luzDoCeu(x, y, z) {
  if (J.dimAtual !== SUPERFICIE) return 0;
  for (let yy = Math.max(y, 0); yy < MY; yy++) { const b = pegar(x, yy, z); if (solido(b) && b !== B.VIDRO && !forma(b)) return 0; }
  const d = Math.max(0, Math.min(1, (luzDoDia() - 0.28) / 0.72));
  return Math.round(4 + 11 * d);
}
function luzDeBlocos(x, y, z) {
  let melhor = 0;
  for (let dx = -14; dx <= 14; dx++) for (let dy = -14 + Math.abs(dx); dy <= 14 - Math.abs(dx); dy++) {
    const resto = 14 - Math.abs(dx) - Math.abs(dy);
    for (let dz = -resto; dz <= resto; dz++) {
      const d = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
      if (15 - d <= melhor) continue;
      if (brilha(mundo.atual.pegarSeExiste(x + dx, y + dy, z + dz))) melhor = 15 - d;
    }
  }
  return melhor;
}
const escuridao = (x, y, z) => { const c = luzDoCeu(x, y, z); return 15 - (c >= 15 ? 15 : Math.max(c, luzDeBlocos(x, y, z))); };

// =====================================================================
//  CRIAR CRIATURAS POR PERTO
// =====================================================================
function tentarCriar(tipo) {
  const ang = rnd() * Math.PI * 2, raio = 14 + rnd() * 14;
  const x = Math.floor(J.px + Math.cos(ang) * raio), z = Math.floor(J.pz + Math.sin(ang) * raio);
  if (x < L0() + 2 || z < L0() + 2 || x >= L1() - 2 || z >= L1() - 2) return;
  if (J.dimAtual === SUPERFICIE && !mundo.atual.pedacos.has(Math.floor(x / 16) + ',' + Math.floor(z / 16))) return;
  const y = chaoDim(x, z);
  if (y <= 0) return;
  const b = pegar(x, y, z);
  if (pegar(x, y + 1, z) !== AR || pegar(x, y + 2, z) !== AR) return;
  if ((tipo === T.FOFUCHO || tipo === T.OVELHA || tipo === T.VACA) && b !== B.GRAMA && b !== B.GRAMA_SECA) return;
  if (tipo === T.VIAJANTE && b !== B.GRAMA_ESTELAR) return;
  if ((tipo === T.COGUMELITO || tipo === T.ESCARAVELHO) && b !== B.PEDRUMBRA) return;
  if (tipo === T.ORBINHO && b !== B.GRAMA_ESTELAR) return;
  if (b === B.MAGMA || ehFolha(b) || b === B.CACTO || b === B.AGUA || b === B.VIDRO) return;
  criarCriatura(tipo, x + 0.5, y + (tipo === T.LAMPIAO ? 3.5 : 1), z + 0.5);
}
function tentarCriarNoEscuro(tipo) {
  if (J.dormindo) return false;
  const ang = rnd() * Math.PI * 2, raio = 12 + rnd() * 16;
  const x = Math.floor(J.px + Math.cos(ang) * raio), z = Math.floor(J.pz + Math.sin(ang) * raio);
  if (!mundo.atual.pedacos.has(Math.floor(x / 16) + ',' + Math.floor(z / 16))) return false;
  const tp = topo(x, z), y0 = Math.floor(J.py);
  for (const inicio of [y0 + 10, tp + 1])
    for (let y = Math.min(MY - 3, inicio); y >= Math.max(2, y0 - 20); y--) {
      const chao = pegar(x, y - 1, z);
      if (!solido(chao) || forma(chao) || ehFolha(chao) || chao === B.CACTO || chao === B.VIDRO || chao === B.MAGMA || chao === B.ROCHA_BASE) continue;
      if (pegar(x, y, z) !== AR || pegar(x, y + 1, z) !== AR) continue;
      if (Math.abs(x + 0.5 - J.px) < 9 && Math.abs(z + 0.5 - J.pz) < 9 && Math.abs(y - J.py) < 6) continue;
      // monstros não nascem dentro das vilas
      const v = mundo.atual.gerador?.vilaPerto(x, z);
      if (v && Math.hypot(v.x - x, v.z - z) < 30) continue;
      if (escuridao(x, y, z) < 9) continue;
      criarCriatura(tipo, x + 0.5, y, z + 0.5);
      return true;
    }
  return false;
}
// Quando você chega perto de uma vila, os aldeões e o golem aparecem
function povoarVilas() {
  if (J.dimAtual !== SUPERFICIE) return;
  const g = mundo.atual.gerador;
  const v = g.vilaPerto(J.px, J.pz);
  if (!v) return;
  const k = v.x + ',' + v.z;
  if (J.vilasPovoadas.has(k) || Math.hypot(v.x - J.px, v.z - J.pz) > 48) return;
  if (!mundo.atual.pedacos.has(Math.floor(v.x / 16) + ',' + Math.floor(v.z / 16))) return;
  J.vilasPovoadas.add(k);
  const casas = v.casas;
  for (let i = 0; i < Math.min(casas.length, 5); i++) {
    const c = casas[i];
    const a = criarCriatura(T.ALDEAO, c.x + 0.5, c.base + 1, c.z + 0.5);
    a.casaX = v.x; a.casaZ = v.z; a.semente = Math.floor(rnd() * 1e9);
  }
  const go = criarCriatura(T.GOLEM, v.x + 4.5, topo(v.x + 4, v.z) + 1, v.z + 0.5);
  go.casaX = v.x; go.casaZ = v.z;
  chat('Você achou uma vila! Os aldeões gostam de fazer trocas (clique direito neles).', '#c8ffc8');
}

// =====================================================================
//  ATUALIZAR TODAS AS CRIATURAS
// =====================================================================
export function atualizarCriaturas(dt) {
  J.timerSpawn -= dt;
  if (J.timerSpawn <= 0) {
    J.timerSpawn = 1;
    let animais = 0, perigosas = 0;
    for (const c of J.criaturas) { if (ehAnimal(c.tipo)) animais++; else if (ehPerigosa(c.tipo)) perigosas++; }
    if (J.dimAtual === NETHERMAIN) {
      if (J.dificuldade > 0 && perigosas < 4 + J.dificuldade && rnd() < 0.6) tentarCriar([T.BRASINHA, T.BRASINHA, T.LAMPIAO, T.ESCARAVELHO][rndInt(4)]);
      if (animais < 4 && rnd() < 0.3) tentarCriar(T.COGUMELITO);
    } else if (J.dimAtual === ORIGIN) {
      const viajantes = J.criaturas.filter(c => c.tipo === T.VIAJANTE).length;
      if (animais < 6 && rnd() < 0.5) tentarCriar(T.ORBINHO);
      if (viajantes < 4 && rnd() < 0.3) tentarCriar(T.VIAJANTE);
      J.timerVigias -= 1;
      if (J.timerVigias <= 0) { J.timerVigias = 3; acordarVigias(); }
      if (!J.dragaoDerrotado && J.dificuldade > 0 && !chefe()) { J.timerChefe += 1; if (J.timerChefe > 8) { J.timerChefe = 0; criarPrimus(); } }
    } else {
      if (!ehNoite() && animais < 8 && rnd() < 0.5) tentarCriar([T.FOFUCHO, T.OVELHA, T.VACA][rndInt(3)]);
      povoarVilas();
    }
    if (J.dimAtual === SUPERFICIE && J.dificuldade > 0 && perigosas < 3 + J.dificuldade * 2) {
      const op = [T.FERRUGEM, T.ESQUELETO, T.SHIEP];
      for (let t = 0; t < 3; t++) if (tentarCriarNoEscuro(op[rndInt(3)])) break;
    }
  }
  const podeSerAtacado = (J.modo === SOBREVIVENCIA || J.modo === AVENTURA) && J.tela !== T_MORTE && J.vida > 0;
  const explodiram = [];
  for (const c of J.criaturas) {
    const l = L(c.tipo), a = A(c.tipo);
    if (c.tipo === T.CAIXINHA) {
      if (c.dim !== J.dimAtual) continue;
      c.vidaCaixa -= dt;
      c.vy -= 20 * dt; c.y += c.vy * dt;
      if (colideCaixa(c.x, c.y, c.z, l, a)) { c.y -= c.vy * dt; c.vy = 0; }
      const dx = c.x - J.px, dy = (c.y + 0.2) - (J.py + 0.9), dz = c.z - J.pz;
      if (J.modo !== ESPECTADOR && J.tela !== T_MORTE && Math.sqrt(dx * dx + dy * dy + dz * dz) < 1.5) {
        for (let i = 0; i < c.cInv.length; i++) if (c.cInv[i] && c.cQt[i] > 0) adicionar(c.cInv[i], c.cQt[i], c.cDur[i], c.cEnch[i] || 0);
        avisar('Você recuperou seus itens!');
        c.remover = true;
      } else if (c.vidaCaixa <= 0) { chat('A Caixinha de itens sumiu...', '#c8c8c8'); c.remover = true; }
      continue;
    }
    if (c.vida <= 0) {
      if (!c.derrotada) { c.derrotada = true; c.morrendo = c.tipo === T.SHIEP && c.pavio > 0 ? 0.01 : 0.7; }
      c.morrendo -= dt; c.piscar = 0.2; c.y -= 0.9 * dt; c.kx = c.kz = 0;
      if (c.morrendo <= 0) c.remover = true;
      continue;
    }
    if (c.tipo === T.PRIMUS) { if (J.dimAtual !== ORIGIN) { c.remover = true; continue; } atualizarPrimus(c, dt, podeSerAtacado); continue; }
    if (c.tipo === T.CRISTAL_CURADOR) { if (J.dimAtual !== ORIGIN) { c.remover = true; continue; } c.yaw += dt * 1.3; if (c.piscar > 0) c.piscar -= dt; continue; }
    if (c.fogo > 0) {
      c.fogo -= dt; c.fogoTick += dt;
      if (c.fogoTick >= 1) { c.fogoTick = 0; c.vida -= 1; c.piscar = 0.2; if (c.vida <= 0) { derrotar(c); continue; } }
    }
    c.timer -= dt;
    if (c.piscar > 0) c.piscar -= dt;
    if (c.algodao > 0) c.algodao -= dt;
    if (c.ataque > 0) c.ataque -= dt;
    if (c.bravoComJogador > 0) c.bravoComJogador -= dt;
    const dxp = J.px - c.x, dzp = J.pz - c.z, dist = Math.hypot(dxp, dzp);
    const paraBip = Math.atan2(dxp, dzp);
    let vel = 0, dirYaw = c.yaw, olharBip = false;
    const vendo = podeSerAtacado && dist < 20 && Math.abs(J.py - c.y) < 8;
    const naAgua = pegar(c.x, c.y + 0.3, c.z) === B.AGUA;
    const morde = (dano, motivo, emp, pulo) => {
      machucarDe(c.x, c.z, dano * DANO_DIFIC[J.dificuldade], motivo);
      J.empX = dxp / Math.max(0.01, dist) * emp; J.empZ = dzp / Math.max(0.01, dist) * emp;
      if (pulo) J.vy = Math.max(J.vy, pulo);
    };
    switch (c.tipo) {
      case T.LAMPIAO:
        flutuar(c, 3.2, dt);
        if (vendo && dist < 18) {
          olharBip = true;
          const enxerga = temVisao(c);
          if (!enxerga || dist > 10) { dirYaw = paraBip; vel = 2.6; } else if (dist < 5) { dirYaw = paraBip + Math.PI; vel = 2.2; }
          if (enxerga && c.ataque <= 0) { atirar(c.x, c.y + 0.5, c.z, 1, 11, 0.5); c.ataque = 2.2 + rnd(); }
        } else { vel = vagar(c); dirYaw = c.yaw; }
        break;
      case T.ESCARAVELHO:
        if (vendo && dist < 16) {
          dirYaw = paraBip; vel = 2.5;
          if (dist < 1.2 && Math.abs(J.py - c.y) < 1.5 && c.ataque <= 0) { morde(3, 'foi mordido por um Escaravelho de Magma', 5); c.ataque = 1.0; }
        } else { vel = vagar(c); dirYaw = c.yaw; }
        break;
      case T.COGUMELITO:
        if (c.fuga > 0) { c.fuga -= dt; dirYaw = Math.atan2(-dxp, -dzp); vel = 3.5; } else { vel = vagar(c) * 0.9; dirYaw = c.yaw; }
        break;
      case T.VIAJANTE:
        if (c.irritado && podeSerAtacado && dist < 24) {
          dirYaw = paraBip; vel = 3.4;
          if (dist > 10 && rnd() < dt * 0.4) teletransportar(c);
          if (dist < 1.4 && Math.abs(J.py - c.y) < 1.8 && c.ataque <= 0) { morde(4, 'foi derrubado por um Viajante Estelar', 6); c.ataque = 1.1; }
        } else { vel = vagar(c) * 0.8; dirYaw = c.yaw; }
        break;
      case T.VIGIA:
        vel = 0;
        if (vendo && dist < 14) { olharBip = true; if (c.ataque <= 0 && temVisao(c)) { atirar(c.x, c.y + 0.95, c.z, 2, 6, 0.2); c.ataque = 2.8 + rnd(); } }
        break;
      case T.BRASINHA:
        if (vendo && dist < 12) {
          dirYaw = paraBip; vel = 2.6;
          if (dist < 1.0 && Math.abs(J.py - c.y) < 1.5 && c.ataque <= 0) { morde(2, 'foi queimado por uma Brasinha', 5); J.fogo = Math.max(J.fogo, 2); c.ataque = 1.0; }
        } else { vel = vagar(c); dirYaw = c.yaw; }
        break;
      case T.ORBINHO: {
        if (c.fuga > 0) { c.fuga -= dt; dirYaw = Math.atan2(-dxp, -dzp); vel = 3; } else { vel = vagar(c) * 0.8; dirYaw = c.yaw; }
        let chao = -1;
        for (let yy = Math.floor(c.y); yy >= Math.max(0, Math.floor(c.y) - 6); yy--) if (solido(pegar(c.x, yy, c.z))) { chao = yy; break; }
        const alvoY = (chao >= 0 ? chao + 1.6 : c.y) + Math.sin(J.tempo * 2 + c.x) * 0.3;
        c.vy = (alvoY - c.y) * 2 + 24 * dt;
        break;
      }
      case T.FOFUCHO: case T.OVELHA: case T.VACA:
        if (c.fuga > 0) { c.fuga -= dt; dirYaw = Math.atan2(-dxp, -dzp); vel = c.tipo === T.VACA ? 3.5 : 4.5; }
        else {
          if (c.timer <= 0) { c.timer = 2 + rnd() * 4; c.andando = rnd() < 0.6; c.yaw = rnd() * Math.PI * 2; }
          dirYaw = c.yaw; vel = c.andando ? (c.tipo === T.FOFUCHO ? 1.3 : 0.9) : 0;
        }
        break;
      case T.FERRUGEM:
        if (vendo && dist < 18) {
          dirYaw = paraBip; vel = 2.7;
          if (dist < 1.3 && Math.abs(J.py - c.y) < 1.8 && c.ataque <= 0) { morde(3, 'foi desmontado por um Ferrugem', 6, 4); c.ataque = 1.1; }
        } else vel = vagar(c);
        if (vel === 0 || !vendo) dirYaw = c.yaw;
        break;
      case T.ESQUELETO:
        if (vendo && dist < 18) {
          const enxerga = temVisao(c);
          olharBip = true;
          if (!enxerga || dist > 12) { dirYaw = paraBip; vel = 2.4; } else if (dist < 6) { dirYaw = paraBip + Math.PI; vel = 2.0; } else vel = 0;
          if (enxerga && c.ataque <= 0 && dist < 16) { atirarFlecha(c); c.ataque = 2.0 + rnd(); }
        } else { vel = vagar(c); dirYaw = c.yaw; }
        break;
      case T.SHIEP:
        if (vendo && dist < 16) {
          if (c.pavio > 0) {
            c.pavio -= dt; olharBip = true;
            if (dist > 4.5) c.pavio = 0; else if (c.pavio <= 0) explodiram.push(c);
          } else {
            dirYaw = paraBip; vel = 2.5;
            if (dist < 2.0 && Math.abs(J.py - c.y) < 2) { c.pavio = 1.5; avisar('Tsssssss...'); }
          }
        } else { c.pavio = 0; vel = vagar(c); dirYaw = c.yaw; }
        break;
      // ----- NOVOS: aldeão e golem de ferro -----
      case T.ALDEAO: {
        // foge dos monstros, volta para perto da vila e passeia
        let perigo = null, dp = 8;
        for (const o of J.criaturas) if (ehPerigosa(o.tipo) && o.vida > 0) { const d = Math.hypot(o.x - c.x, o.z - c.z); if (d < dp) { dp = d; perigo = o; } }
        if (c.fuga > 0 || perigo) {
          if (c.fuga > 0) c.fuga -= dt;
          const ox = perigo ? perigo.x : J.px, oz = perigo ? perigo.z : J.pz;
          dirYaw = Math.atan2(c.x - ox, c.z - oz); vel = 3.0;
        } else if (c.casaX !== undefined && Math.hypot(c.casaX - c.x, c.casaZ - c.z) > 22) {
          dirYaw = Math.atan2(c.casaX - c.x, c.casaZ - c.z); vel = 1.4;
        } else if (dist < 4 && podeSerAtacado !== undefined) {
          olharBip = true; vel = 0;                               // fica olhando para você quando está perto
        } else {
          if (c.timer <= 0) { c.timer = 3 + rnd() * 4; c.andando = rnd() < 0.55; c.yaw = rnd() * Math.PI * 2; }
          dirYaw = c.yaw; vel = c.andando ? 1.1 : 0;
        }
        if (rnd() < dt * 0.04 && dist < 10) c.hmm = 1.2;            // "Hmm!"
        if (c.hmm > 0) c.hmm -= dt;
        break;
      }
      case T.GOLEM: {
        // protege a vila: ataca o monstro mais perto (ou você, se você bateu em alguém da vila)
        let alvo = null, da = 16;
        for (const o of J.criaturas) if (ehPerigosa(o.tipo) && o.vida > 0 && o.tipo !== T.PRIMUS) { const d = Math.hypot(o.x - c.x, o.z - c.z); if (d < da) { da = d; alvo = o; } }
        if (c.bravoComJogador > 0 && podeSerAtacado && dist < 20) {
          dirYaw = paraBip; vel = 2.2;
          if (dist < 1.8 && Math.abs(J.py - c.y) < 2.5 && c.ataque <= 0) { morde(7, 'foi arremessado por um Golem de Ferro', 4, 10); c.ataque = 1.4; c.braco = 0.5; }
        } else if (alvo) {
          dirYaw = Math.atan2(alvo.x - c.x, alvo.z - c.z); vel = 2.0;
          if (da < 2.0 && c.ataque <= 0) {
            alvo.vida -= 7 + rndInt(8); alvo.piscar = 0.3; alvo.vy = 9; alvo.kx = Math.sin(dirYaw) * 4; alvo.kz = Math.cos(dirYaw) * 4;
            if (alvo.tipo === T.SHIEP) alvo.pavio = 0;
            c.ataque = 1.3; c.braco = 0.5;
          }
        } else if (c.casaX !== undefined && Math.hypot(c.casaX - c.x, c.casaZ - c.z) > 18) {
          dirYaw = Math.atan2(c.casaX - c.x, c.casaZ - c.z); vel = 1.0;
        } else {
          if (c.timer <= 0) { c.timer = 4 + rnd() * 5; c.andando = rnd() < 0.4; c.yaw = rnd() * Math.PI * 2; }
          dirYaw = c.yaw; vel = c.andando ? 0.8 : 0;
        }
        if (c.braco > 0) c.braco -= dt;
        break;
      }
    }
    // de dia, as perigosas se desmontam no sol
    if (J.dimAtual === SUPERFICIE && ehPerigosa(c.tipo) && c.tipo !== T.BRASINHA && !ehNoite() && rnd() < dt * 0.25
      && luzDoCeu(Math.floor(c.x), Math.floor(c.y + 0.5), Math.floor(c.z)) >= 12) c.vida = 0;
    if (naAgua) vel *= 0.45;
    if (c.desvio > 0) { c.desvio -= dt; dirYaw += c.desvioAng; }
    else if (c.preso > 0.5) { c.desvio = 1.0 + rnd(); c.desvioAng = rnd() < 0.5 ? 1.4 : -1.4; c.preso = 0; }
    if (olharBip) c.yaw = paraBip; else if (vel > 0) c.yaw = dirYaw;
    c.vx = Math.sin(dirYaw) * vel + c.kx;
    c.vz = Math.cos(dirYaw) * vel + c.kz;
    c.kx *= Math.pow(0.02, dt); c.kz *= Math.pow(0.02, dt);
    c.vy -= (naAgua ? 8 : 24) * dt;
    if (naAgua) c.vy = Math.max(c.vy, 1.2);
    if (vel > 0 && c.noChao) c.pernas += dt * 9;
    let bateu = false;
    c.x += c.vx * dt; if (colideCaixa(c.x, c.y, c.z, l, a)) { c.x -= c.vx * dt; bateu = true; }
    c.z += c.vz * dt; if (colideCaixa(c.x, c.y, c.z, l, a)) { c.z -= c.vz * dt; bateu = true; }
    c.y += c.vy * dt;
    c.noChao = false;
    if (colideCaixa(c.x, c.y, c.z, l, a)) { c.y -= c.vy * dt; if (c.vy < 0) c.noChao = true; c.vy = 0; }
    // não entra dentro do jogador
    const sepX = c.x - J.px, sepZ = c.z - J.pz, sep = Math.hypot(sepX, sepZ);
    if (sep < 0.65 && sep > 0.001 && Math.abs(c.y - J.py) < 1.8 && J.modo !== ESPECTADOR) {
      const nx = c.x + sepX / sep * (0.65 - sep), nz = c.z + sepZ / sep * (0.65 - sep);
      if (!colideCaixa(nx, c.y, nz, l, a)) { c.x = nx; c.z = nz; }
    }
    if (bateu && vel > 0) c.preso += dt; else c.preso = Math.max(0, c.preso - dt);
    const pula = c.tipo === T.FOFUCHO || c.tipo === T.BRASINHA;
    if (c.noChao && vel > 0 && (bateu || (pula && rnd() < dt * 2))) c.vy = pula ? 5.5 : 7.5;
    if (c.vida <= 0 && !c.derrotada && (c.tipo !== T.ALDEAO)) { /* golem matou */ }
    const longe = (c.tipo === T.ALDEAO || c.tipo === T.GOLEM) ? 90 : 60;
    if (dist > longe || c.y < -20) c.remover = true;
  }
  for (const c of explodiram) { c.vida = 0; c.derrotada = true; c.morrendo = 0.01; explodir(c.x, c.y + 0.5, c.z, 2.6, 'foi explodido por um Shiep'); }
  if (J.dificuldade === 0) for (const c of J.criaturas) if (ehPerigosa(c.tipo)) c.remover = true;
  J.criaturas = J.criaturas.filter(c => !c.remover);
  atualizarFlechas(dt);
}

function flutuar(c, altura, dt) {
  let chaoY = -1;
  for (let yy = Math.floor(c.y); yy >= Math.max(0, Math.floor(c.y) - 8); yy--) if (solido(pegar(c.x, yy, c.z))) { chaoY = yy; break; }
  const alvoY = (chaoY >= 0 ? chaoY + 1 + altura : c.y) + Math.sin(J.tempo * 2 + c.x) * 0.3;
  c.vy = (alvoY - c.y) * 2 + 24 * dt;
}
export function teletransportar(c) {
  for (let tent = 0; tent < 12; tent++) {
    const ang = rnd() * Math.PI * 2, r = 3 + rnd() * 4;
    const x = Math.floor(J.px + Math.cos(ang) * r), z = Math.floor(J.pz + Math.sin(ang) * r);
    if (x < L0() + 1 || z < L0() + 1 || x >= L1() - 1 || z >= L1() - 1) continue;
    const y = chaoDim(x, z);
    if (y <= 0 || !solido(pegar(x, y, z)) || pegar(x, y + 1, z) !== AR || pegar(x, y + 2, z) !== AR) continue;
    c.x = x + 0.5; c.y = y + 1; c.z = z + 0.5; c.kx = c.kz = 0; c.piscar = 0.3;
    return;
  }
}
function vagar(c) {
  if (c.timer <= 0) { c.timer = 3 + rnd() * 3; c.andando = rnd() < 0.5; c.yaw = rnd() * Math.PI * 2; }
  return c.andando ? 1.0 : 0;
}
export function lancarRaio(ox, oy, oz, dx, dy, dz, max) {
  for (let t = 0; t < max; t += 0.05) if (solido(pegar(ox + dx * t, oy + dy * t, oz + dz * t))) return t;
  return max;
}
function temVisao(c) {
  const ox = c.x, oy = c.y + 1.6, oz = c.z;
  const dx = J.px - ox, dy = (J.py + 1.4) - oy, dz = J.pz - oz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d < 0.01) return true;
  return lancarRaio(ox, oy, oz, dx / d, dy / d, dz / d, d) >= d - 0.05;
}
export function explodirCriaturas(x, y, z, alcance, forcaDano) {
  for (const c of J.criaturas) {
    if (c.tipo === T.CAIXINHA) continue;
    const cx = c.x - x, cy = c.y + 0.5 - y, cz = c.z - z, cd = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (cd >= alcance) continue;
    const forca = 1 - cd / alcance;
    c.kx = cx / Math.max(cd, 0.1) * 10 * forca; c.kz = cz / Math.max(cd, 0.1) * 10 * forca; c.vy = 8 * forca;
    c.vida -= forca * forcaDano;
    if (ehAnimal(c.tipo)) c.fuga = 4;
  }
}

// =====================================================================
//  FLECHAS, BRASAS, ORBES E FOGO ESTELAR
// =====================================================================
function atirarFlecha(c) {
  const f = { tipo: 0, vida: 5, x: c.x + Math.sin(c.yaw) * 0.5, y: c.y + 1.3, z: c.z + Math.cos(c.yaw) * 0.5 };
  const tx = J.px - f.x, ty = (J.py + 1.1) - f.y, tz = J.pz - f.z;
  const d = Math.sqrt(tx * tx + ty * ty + tz * tz), t = Math.max(0.1, d / 16);
  f.vx = tx / t + (rnd() - 0.5) * 1.4; f.vz = tz / t + (rnd() - 0.5) * 1.4; f.vy = ty / t + 0.5 * 12 * t;
  J.flechas.push(f);
}
export function atirar(x, y, z, tipo, velocidade, erro) {
  const tx = J.px - x, ty = (J.py + 1.1) - y, tz = J.pz - z, d = Math.max(0.1, Math.sqrt(tx * tx + ty * ty + tz * tz));
  J.flechas.push({ tipo, vida: 5, x, y, z, vx: tx / d * velocidade + (rnd() - 0.5) * erro * 2, vy: ty / d * velocidade + (rnd() - 0.5) * erro * 2, vz: tz / d * velocidade + (rnd() - 0.5) * erro * 2 });
}
function atualizarFlechas(dt) {
  const podeSerAtacado = J.modo === SOBREVIVENCIA || J.modo === AVENTURA;
  for (const f of J.flechas) {
    f.vida -= dt;
    const voando = f.vx !== 0 || f.vy !== 0 || f.vz !== 0;
    if (voando && f.tipo === 2) {
      const tx = J.px - f.x, ty = J.py + 1.1 - f.y, tz = J.pz - f.z, d = Math.max(0.1, Math.sqrt(tx * tx + ty * ty + tz * tz));
      f.vx += (tx / d * 6 - f.vx) * dt * 1.2; f.vy += (ty / d * 6 - f.vy) * dt * 1.2; f.vz += (tz / d * 6 - f.vz) * dt * 1.2;
    }
    if (voando) {
      if (f.tipo === 0) f.vy -= 12 * dt;
      const nx = f.x + f.vx * dt, ny = f.y + f.vy * dt, nz = f.z + f.vz * dt;
      if (solido(pegar(nx, ny, nz))) { f.vx = f.vy = f.vz = 0; f.vida = f.tipo === 0 ? Math.min(f.vida, 1.5) : 0; }
      else { f.x = nx; f.y = ny; f.z = nz; }
      if (podeSerAtacado && J.vida > 0 && Math.abs(f.x - J.px) < LARG + 0.15 && Math.abs(f.z - J.pz) < LARG + 0.15 && f.y > J.py && f.y < J.py + ALT) {
        const danos = [2.5, 2.5, 3, 4];
        const motivos = ['foi acertado por uma flecha de Esqueleto', 'foi queimado pela brasa de um Lampião',
          'foi atingido pelo orbe de um Vigia de Cristal', 'foi queimado pelo fogo estelar do Primus Draconicus'];
        machucarDe(f.x - f.vx, f.z - f.vz, danos[f.tipo] * DANO_DIFIC[J.dificuldade], motivos[f.tipo]);
        J.empX = f.vx * 0.25; J.empZ = f.vz * 0.25;
        f.vida = 0;
      }
    }
  }
  J.flechas = J.flechas.filter(f => f.vida > 0);
}

// =====================================================================
//  THE ORIGIN: vigias e o chefão PRIMUS DRACONICUS
// =====================================================================
function acordarVigias() {
  const bx = Math.floor(J.px), bz = Math.floor(J.pz);
  for (let x = Math.max(0, bx - 24); x < Math.min(MX, bx + 24); x++)
    for (let z = Math.max(0, bz - 24); z < Math.min(MZ, bz + 24); z++)
      for (let y = 10; y < MY - 1; y++) {
        if (pegar(x, y, z) !== B.PEDESTAL) continue;
        if (J.criaturas.some(c => c.tipo === T.VIGIA && Math.abs(c.x - (x + 0.5)) < 0.6 && Math.abs(c.z - (z + 0.5)) < 0.6)) continue;
        const v = criarCriatura(T.VIGIA, x + 0.5, y + 1, z + 0.5);
        v.casaX = x; v.casaY = y; v.casaZ = z;
      }
}
export const chefe = () => J.criaturas.find(c => c.tipo === T.PRIMUS && c.vida > 0) || null;
export const cristaisVivos = () => J.criaturas.filter(c => c.tipo === T.CRISTAL_CURADOR && c.vida > 0).length;
export const primusPousado = c => c.tipo === T.PRIMUS && c.fase === 3 && c.preso > 0;
export function segmentosPrimus(c) {
  const seg = [];
  const r = c.rastro;
  let i = r.length - 1, falta = ESPACO_SEGMENTO, ax = c.x, ay = c.y, az = c.z;
  for (let s = 0; s < SEGMENTOS_PRIMUS; s++) {
    while (i >= 0) {
      const pt = r[i];
      const d = Math.sqrt((pt[0] - ax) ** 2 + (pt[1] - ay) ** 2 + (pt[2] - az) ** 2);
      if (d >= falta) { const t = falta / d; ax += (pt[0] - ax) * t; ay += (pt[1] - ay) * t; az += (pt[2] - az) * t; falta = ESPACO_SEGMENTO; break; }
      falta -= d; ax = pt[0]; ay = pt[1]; az = pt[2]; i--;
    }
    seg.push([ax, ay, az]);
  }
  return seg;
}
function criarPrimus() {
  construirTorresCristal();
  const c = criarCriatura(T.PRIMUS, MX / 2 + 25, 50, MZ / 2);
  c.rastro = [];
  for (let i = 60; i >= 0; i--) c.rastro.push([c.x, c.y, c.z - i * 0.5]);
  c.timer = 6;
  chat('Um rugido ecoa pelas ilhas... PRIMUS DRACONICUS acordou! Os Cristais Curadores nas torres curam ele.', '#ff7878');
  avisar('PRIMUS DRACONICUS acordou!');
}
function construirTorresCristal() {
  const cx = MX / 2, cz = MZ / 2;
  import('./jogo.js').then(({ colocar }) => {
    for (let k = 0; k < 8; k++) {
      const ang = k * Math.PI * 2 / 8;
      const x = cx + Math.round(Math.cos(ang) * 11), z = cz + Math.round(Math.sin(ang) * 11);
      const base = Math.max(20, topo(x, z)), alt = 7 + (k % 3) * 3, topoY = Math.min(MY - 5, base + alt);
      if (pegar(x, topoY, z) !== B.TIJOLO_ESTELAR) {
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let y = base - 3; y <= topoY; y++) if (y > 0) colocar(x + dx, y, z + dz, B.TIJOLO_ESTELAR);
        for (let y = topoY + 1; y <= topoY + 3; y++) colocar(x, y, z, AR);
        if (k % 4 === 1) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let y = topoY + 1; y <= topoY + 3; y++)
          if (dx !== 0 || dz !== 0 || y === topoY + 3) colocar(x + dx, y, z + dz, B.VIDRO);
      }
      if (!J.criaturas.some(c => c.tipo === T.CRISTAL_CURADOR && Math.abs(c.x - (x + 0.5)) < 0.6 && Math.abs(c.z - (z + 0.5)) < 0.6))
        criarCriatura(T.CRISTAL_CURADOR, x + 0.5, topoY + 1, z + 0.5);
    }
  });
}
function atualizarPrimus(c, dt, podeSerAtacado) {
  c.timer -= dt;
  if (c.ataque > 0) c.ataque -= dt;
  if (c.piscar > 0) c.piscar -= dt;
  const cx = MX / 2, cz = MZ / 2, VIDA = T.VIDA_CRIATURA[T.PRIMUS];
  let alvoX, alvoY, alvoZ, vel = 11;
  const furioso = c.vida < VIDA / 2;
  J.primusSendoCurado = false;
  let perto = null, melhor = 40 * 40;
  for (const k of J.criaturas) {
    if (k.tipo !== T.CRISTAL_CURADOR || k.vida <= 0) continue;
    const d2 = (k.x - c.x) ** 2 + (k.y - c.y) ** 2 + (k.z - c.z) ** 2;
    if (d2 < melhor) { melhor = d2; perto = k; }
  }
  if (perto && c.vida < VIDA) { c.vida = Math.min(VIDA, c.vida + 2 * dt); J.primusSendoCurado = true; }
  if (c.fase === 1 && podeSerAtacado) {
    alvoX = J.px; alvoY = J.py + 1; alvoZ = J.pz; vel = furioso ? 19 : 15;
    const d = Math.sqrt((J.px - c.x) ** 2 + (J.py + 1 - c.y) ** 2 + (J.pz - c.z) ** 2);
    if (d < 2 || c.timer <= 0) { c.fase = 0; c.timer = 5 + rnd() * 3; }
  } else if (c.fase === 3) {
    const ty = topo(Math.floor(cx), Math.floor(cz));
    alvoX = cx; alvoY = ty + 2.2; alvoZ = cz; vel = 10;
    const d = Math.sqrt((alvoX - c.x) ** 2 + (alvoY - c.y) ** 2 + (alvoZ - c.z) ** 2);
    if (c.preso <= 0 && d < 1.6) { c.preso = 8; avisar('O Primus pousou! Agora é a hora de atacar!'); }
    if (c.preso > 0) {
      c.preso -= dt; c.vx = c.vy = c.vz = 0; c.x = alvoX; c.y = alvoY; c.z = alvoZ;
      c.yaw = Math.atan2(J.px - c.x, J.pz - c.z);
      if (c.ataque <= 0 && podeSerAtacado) { for (let k = 0; k < 3; k++) atirar(c.x, c.y + 0.5, c.z, 3, 12, 1.4); c.ataque = furioso ? 0.9 : 1.3; }
      if (c.preso <= 0) { c.fase = 0; c.timer = 6; c.vy = 9; }
      atualizarRastro(c); encostou(c, podeSerAtacado, furioso);
      return;
    }
    if (c.timer <= -12) { c.fase = 0; c.timer = 4; }
  } else {
    c.angulo += dt * (furioso ? 0.6 : 0.45);
    alvoX = cx + Math.cos(c.angulo) * 24; alvoZ = cz + Math.sin(c.angulo) * 24; alvoY = 48 + Math.sin(c.angulo * 2.3) * 5;
    if (furioso) vel = 14;
    if (c.fase === 2 && c.ataque <= 0 && podeSerAtacado) {
      atirar(c.x, c.y, c.z, 3, furioso ? 16 : 13, 0.6); c.ataque = furioso ? 0.3 : 0.45;
      if (--c.tiros <= 0) { c.fase = 0; c.timer = 5 + rnd() * 3; }
    }
    if (c.fase === 4 && c.ataque <= 0 && podeSerAtacado) {
      atirar(J.px + (rnd() - 0.5) * 10, J.py + 20, J.pz + (rnd() - 0.5) * 10, 3, 14, 2.5); c.ataque = furioso ? 0.2 : 0.32;
      if (--c.tiros <= 0) { c.fase = 0; c.timer = 5 + rnd() * 3; }
    }
    if (c.fase === 0 && c.timer <= 0) {
      const r = rnd(), chancePouso = cristaisVivos() === 0 ? 0.40 : 0.18;
      if (r < chancePouso) { c.fase = 3; c.preso = 0; c.timer = 0; avisar('O Primus está descendo para pousar no meio da ilha!'); }
      else if (r < chancePouso + 0.27) { c.fase = 1; c.timer = 4; if (podeSerAtacado) avisar('Cuidado! O Primus vai dar um rasante!'); }
      else if (r < chancePouso + 0.54 || (!furioso && r < 0.9)) { c.fase = 2; c.timer = 4; c.tiros = furioso ? 9 : 5; }
      else { c.fase = 4; c.timer = 5; c.tiros = furioso ? 22 : 14; if (podeSerAtacado) avisar('Chuva de estrelas! Fique se mexendo!'); }
    }
  }
  const dx = alvoX - c.x, dy = alvoY - c.y, dz = alvoZ - c.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d > 0.01) {
    const k = Math.min(1, dt * 2.2);
    c.vx += (dx / d * vel - c.vx) * k; c.vy += (dy / d * vel - c.vy) * k; c.vz += (dz / d * vel - c.vz) * k;
  }
  c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
  c.y = Math.max(8, Math.min(MY + 10, c.y));
  c.yaw = Math.atan2(c.vx, c.vz);
  atualizarRastro(c); encostou(c, podeSerAtacado, furioso);
}
function atualizarRastro(c) {
  const u = c.rastro[c.rastro.length - 1];
  if (Math.abs(u[0] - c.x) + Math.abs(u[1] - c.y) + Math.abs(u[2] - c.z) > 0.25) { c.rastro.push([c.x, c.y, c.z]); if (c.rastro.length > 200) c.rastro.shift(); }
}
function encostou(c, podeSerAtacado, furioso) {
  if (!podeSerAtacado || c.ataque > 0) return;
  for (const sg of segmentosPrimus(c)) {
    const ex = J.px - sg[0], ey = J.py + 0.9 - sg[1], ez = J.pz - sg[2];
    if (ex * ex + ey * ey + ez * ez < 2.4) {
      machucarDe(sg[0], sg[2], (furioso ? 8 : 6) * DANO_DIFIC[J.dificuldade], 'foi atropelado pelo Primus Draconicus');
      const n = Math.max(0.1, Math.hypot(ex, ez));
      J.empX = ex / n * 12; J.empZ = ez / n * 12; J.vy = Math.max(J.vy, 8);
      c.ataque = 1.2;
      break;
    }
  }
}

// =====================================================================
//  A MIRA: qual bloco, criatura ou jogador está no meio da tela
// =====================================================================
function raioCaixa(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let t0 = 0, t1 = 1e30;
  const o = [ox, oy, oz], d = [dx, dy, dz], mn = [x0, y0, z0], mx = [x1, y1, z1];
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < mn[k] || o[k] > mx[k]) return -1; continue; }
    let a = (mn[k] - o[k]) / d[k], b = (mx[k] - o[k]) / d[k];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  return t0;
}
export function mirar(cam) {
  J.alvoX = SEM_ALVO; J.alvoCriatura = null; J.alvoOutro = null;
  if (J.modo === ESPECTADOR || J.camModo === 2) return;
  const ox = cam.x, oy = cam.y, oz = cam.z;
  const fx = Math.cos(J.pitch) * Math.sin(J.yaw), fy = Math.sin(J.pitch), fz = Math.cos(J.pitch) * Math.cos(J.yaw);
  let ix = Math.floor(ox), iy = Math.floor(oy), iz = Math.floor(oz);
  const sx = fx > 0 ? 1 : -1, sy = fy > 0 ? 1 : -1, sz = fz > 0 ? 1 : -1;
  const tdx = Math.abs(1 / fx), tdy = Math.abs(1 / fy), tdz = Math.abs(1 / fz);
  let tmx = (fx > 0 ? ix + 1 - ox : ox - ix) * tdx, tmy = (fy > 0 ? iy + 1 - oy : oy - iy) * tdy, tmz = (fz > 0 ? iz + 1 - oz : oz - iz) * tdz;
  let nx = 0, ny = 0, nz = 0, t = 0, tBloco = 1e30;
  const alcance = (J.camModo ? 4 : 0) + 5;
  while (t < alcance) {
    if (tmx < tmy && tmx < tmz) { t = tmx; tmx += tdx; ix += sx; nx = -sx; ny = 0; nz = 0; }
    else if (tmy < tmz) { t = tmy; tmy += tdy; iy += sy; nx = 0; ny = -sy; nz = 0; }
    else { t = tmz; tmz += tdz; iz += sz; nx = 0; ny = 0; nz = -sz; }
    const bm = pegar(ix, iy, iz);
    if (solido(bm)) {
      const fm = forma(bm);
      if (fm) {
        const tb = raioCaixa(ox, oy, oz, fx, fy, fz, ix + fm[0], iy + fm[1], iz + fm[2], ix + fm[3], iy + fm[4], iz + fm[5]);
        if (tb < 0) continue;
        const hx = ox + fx * tb - ix, hy = oy + fy * tb - iy, hz = oz + fz * tb - iz;
        const e = 1e-4;
        nx = Math.abs(hx - fm[0]) < e ? -1 : Math.abs(hx - fm[3]) < e ? 1 : 0;
        ny = !nx && Math.abs(hy - fm[1]) < e ? -1 : !nx && Math.abs(hy - fm[4]) < e ? 1 : 0;
        nz = !nx && !ny ? (Math.abs(hz - fm[2]) < e ? -1 : 1) : 0;
        t = tb;
      }
      const ddx = ix + 0.5 - J.px, ddy = iy + 0.5 - (J.py + OLHOS), ddz = iz + 0.5 - J.pz;
      if (Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz) <= 5.5) { J.alvoX = ix; J.alvoY = iy; J.alvoZ = iz; J.alvoNX = nx; J.alvoNY = ny; J.alvoNZ = nz; tBloco = t; }
      break;
    }
  }
  let melhor = tBloco;
  for (const c of J.criaturas) {
    if (c.tipo === T.CAIXINHA || c.vida <= 0) continue;
    const caixas = c.tipo === T.PRIMUS ? [[c.x, c.y, c.z], ...segmentosPrimus(c)].map(s => [s[0] - 0.7, s[1] - 0.6, s[2] - 0.7, s[0] + 0.7, s[1] + 0.7, s[2] + 0.7])
      : [[c.x - L(c.tipo), c.y, c.z - L(c.tipo), c.x + L(c.tipo), c.y + A(c.tipo), c.z + L(c.tipo)]];
    for (const k of caixas) {
      const tc = raioCaixa(ox, oy, oz, fx, fy, fz, ...k);
      if (tc < 0 || tc >= melhor) continue;
      const cxm = (k[0] + k[3]) / 2, cym = (k[1] + k[4]) / 2, czm = (k[2] + k[5]) / 2;
      if (Math.hypot(cxm - J.px, cym - (J.py + OLHOS), czm - J.pz) > 5.5 + (c.tipo === T.GOLEM ? 1 : 0)) continue;
      melhor = tc; J.alvoCriatura = c;
    }
  }
  for (const o of J.outros.values()) {
    if (o.dim !== J.dimAtual || o.morto) continue;
    const tc = raioCaixa(ox, oy, oz, fx, fy, fz, o.x - 0.35, o.y, o.z - 0.35, o.x + 0.35, o.y + 1.85, o.z + 0.35);
    if (tc < 0 || tc >= melhor || Math.hypot(o.x - J.px, o.z - J.pz) > 5) continue;
    melhor = tc; J.alvoOutro = o; J.alvoCriatura = null;
  }
  if (J.alvoCriatura || J.alvoOutro) J.alvoX = SEM_ALVO;
}
