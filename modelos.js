// =====================================================================
//  modelos.js — põe na cena 3D as criaturas, os outros jogadores, os itens
//  no chão, as flechas, as cargas de vento e as partículas.
// =====================================================================
import { B, T, MOD, ICONES, SKINS_PRONTAS, ehBloco, ehFerramenta, tipoFerramenta, modeloDaCriatura, D } from './dados.js';
import { J, SEGUNDA } from './estado.js';
import { cena, criarModelo, criarJogador, criarItemSolto, THREE } from './render.js';
import { segmentosPrimus } from './criaturas.js';
import { bloqueando, armaNaMao } from './jogo.js';

const NOMES_MOD = ['FOFUCHO', 'FERRUGEM', 'ESQUELETO', 'SHIEP', 'OVELHA', 'VACA', 'CAIXINHA', 'BRASINHA', 'ORBINHO', 'LAMPIAO',
  'ESCARAVELHO', 'COGUMELITO', 'VIAJANTE', 'VIGIA', 'PRIMUS_CABECA', 'CRISTAL_CURADOR', 'ALDEAO', 'GOLEM'];
const PERNAS = [...MOD.PERNAS, [1, -1], [1, -1, 0, 0, 0, 0]];

const grupos = new Map();     // objeto -> grupo 3D
const usados = new Set();
function pegarGrupo(chave, criar) {
  let g = grupos.get(chave);
  if (!g) { g = criar(); cena.add(g); grupos.set(chave, g); }
  usados.add(chave);
  return g;
}
function balancar(g, pernas, balanco, soco = 0, base = null) {
  const ps = g.userData.partes;
  for (let i = 0; i < ps.length && i < pernas.length; i++) {
    if (!pernas[i]) { ps[i].position.z = 0; continue; }
    let desl = balanco * 0.3 * (pernas[i] === 2 ? 1 : pernas[i]);
    if (pernas[i] === 2) desl += soco * 0.35;
    ps[i].position.z = desl;
  }
}
function corDoItem(id) {
  const c = D.corItem[id];
  if (c) return c & 0xFFFFFF;
  const ic = ICONES[id];
  if (!ic) return 0xC0C0C0;
  const d = ic.getContext('2d').getImageData(0, 0, 32, 32).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 128) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  const cor = n ? ((r / n) << 16) | ((g / n) << 8) | (b / n) : 0xC0C0C0;
  D.corItem[id] = cor | 0x01000000;
  return cor;
}
// As caixas do item na mão do boneco (igual ao modeloPessoa do Java)
function caixasDaMao(itemMao, itemOff, defendendo) {
  const cx = [], pn = [];
  if (itemMao && itemMao !== B.ESCUDO) {
    const cor = corDoItem(itemMao);
    if (ehFerramenta(itemMao)) {
      const tf = tipoFerramenta(itemMao);
      cx.push([0.30, 0.69, -0.02, 0.375, 0.765, 0.24, 0x6B4A2B]); pn.push(2);
      if (tf === 4) { cx.push([0.24, 0.665, 0.24, 0.435, 0.79, 0.30, 0x5A5A62], [0.29, 0.69, 0.30, 0.385, 0.765, 0.92, cor], [0.305, 0.70, 0.92, 0.37, 0.755, 0.98, cor]); pn.push(2, 2, 2); }
      else if (tf === 5) { cx.push([0.305, 0.70, 0.24, 0.37, 0.755, 0.40, 0x6B4A2B], [0.23, 0.61, 0.40, 0.445, 0.845, 0.62, 0x8C8C96], [0.31, 0.845, 0.47, 0.365, 0.89, 0.55, 0xB070FF]); pn.push(2, 2, 2); }
      else if (tf === 6) { cx.push([0.31, 0.70, -0.40, 0.365, 0.755, 1.05, 0x6B4A2B], [0.295, 0.685, 1.05, 0.38, 0.77, 1.25, cor], [0.315, 0.705, 1.25, 0.36, 0.75, 1.34, cor]); pn.push(2, 2, 2); }
      else { cx.push([0.305, 0.70, 0.24, 0.37, 0.755, 0.52, 0x6B4A2B], [0.28, 0.62, 0.42, 0.395, 0.88, 0.56, cor]); pn.push(2, 2); }
    } else if (ehBloco(itemMao)) { cx.push([0.24, 0.60, 0.06, 0.44, 0.80, 0.26, cor]); pn.push(2); }
    else { cx.push([0.29, 0.66, 0.08, 0.39, 0.80, 0.22, cor]); pn.push(2); }
  }
  const escudo = itemMao === B.ESCUDO ? 1 : itemOff === B.ESCUDO ? -1 : 0;
  if (escudo) {
    const sx = escudo;
    if (defendendo) {
      const c0 = -0.13 * sx;
      cx.push([c0 - 0.27, 0.70, 0.27, c0 + 0.27, 1.40, 0.35, 0x9A9AA0], [c0 - 0.23, 0.74, 0.35, c0 + 0.23, 1.36, 0.36, 0x8C6438], [c0 - 0.06, 0.99, 0.36, c0 + 0.06, 1.11, 0.38, 0xC8C8CC]);
      pn.push(0, 0, 0);
    } else {
      const xa = 0.45 * sx, xb = 0.53 * sx, xd = 0.545 * sx;
      cx.push([Math.min(xa, xb), 0.56, -0.28, Math.max(xa, xb), 1.24, 0.28, 0x9A9AA0], [Math.min(xb, xd), 0.60, -0.24, Math.max(xb, xd), 1.20, 0.24, 0x8C6438]);
      pn.push(escudo === 1 ? 2 : -1, escudo === 1 ? 2 : -1);
    }
  }
  if (itemOff && itemOff !== B.ESCUDO) { cx.push([-0.39, 0.66, 0.08, -0.29, 0.80, 0.22, corDoItem(itemOff)]); pn.push(-1); }
  return [cx, pn];
}
// Um jogador (com skin) e o que ele segura
function atualizarPessoa(chave, p) {
  const k = chave + ':' + (p.skin ? p.skin.src : '') + ':' + p.naMao + ':' + p.off + ':' + (p.defendendo ? 1 : 0);
  const g = pegarGrupo(k, () => {
    const corpo = criarJogador(p.skin || SKINS_PRONTAS[0]);
    const [cx, pn] = caixasDaMao(p.naMao, p.off, p.defendendo);
    if (cx.length) {
      const extra = criarModelo(cx, null);
      extra.userData.partes.forEach(m => { corpo.add(m); corpo.userData.partes.push(m); });
      corpo.userData.pernas = [...MOD.PERNAS_SKIN, ...pn];
      corpo.userData.matExtra = extra.userData.mat;
    }
    return corpo;
  });
  g.position.set(p.x, p.y - (p.agacha ? 0.15 : 0), p.z);
  g.rotation.y = p.yaw;
  balancar(g, g.userData.pernas, Math.sin(p.pernas) * 0.35, p.soco || 0);
  for (const m of [g.userData.mat, g.userData.matFora, g.userData.matExtra]) if (m) m.uniforms.piscar.value = p.piscar > 0 ? 1 : 0;
  return g;
}

export function atualizarModelos(dt) {
  usados.clear();
  // ----- criaturas -----
  for (const c of J.criaturas) {
    if (c.tipo === T.CAIXINHA && c.dim !== J.dimAtual) continue;
    const nome = NOMES_MOD[c.tipo];
    const g = pegarGrupo(c, () => criarModelo(modeloDaCriatura(c.tipo), nome));
    let y = c.y, giro = c.yaw;
    if (c.tipo === T.CAIXINHA) { y += 0.08 + Math.sin(J.tempo * 3) * 0.08; giro = J.tempo; }
    if (c.tipo === T.VIAJANTE) y += 0.2 + Math.sin(J.tempo * 2.5 + c.x) * 0.12;
    g.position.set(c.x, y, c.z);
    g.rotation.y = giro;
    balancar(g, PERNAS[c.tipo] || [], Math.sin(c.pernas) * 0.35);
    if (c.tipo === T.GOLEM) {     // braços do golem sobem quando ele bate
      const ps = g.userData.partes, s = c.braco > 0 ? Math.sin(c.braco / 0.5 * Math.PI) * 0.5 : 0;
      ps[4].position.y = s; ps[5].position.y = s; ps[4].position.z = s * 0.6; ps[5].position.z = s * 0.6;
    }
    const mat = g.userData.mat;
    mat.uniforms.piscar.value = c.piscar > 0 ? 1 : 0;
    mat.uniforms.brilhoBranco.value = (c.tipo === T.SHIEP && c.pavio > 0 && Math.sin(J.tempo * (14 + (1.5 - c.pavio) * 20)) > 0) ? 0.65 : 0;
    if (c.tipo === T.PRIMUS) {
      const seg = segmentosPrimus(c);
      let ax = c.x, az = c.z;
      seg.forEach((s, i) => {
        const cauda = i >= seg.length - 3;
        const sg = pegarGrupo(c.id + ':seg' + i + (cauda ? 'c' : ''), () => criarModelo(cauda ? MOD.MODELO_PRIMUS_CAUDA : MOD.MODELO_PRIMUS_CORPO, cauda ? 'PRIMUS_CAUDA' : 'PRIMUS_CORPO'));
        sg.position.set(s[0], s[1] - (i % 2 ? 0.05 : 0), s[2]);
        sg.rotation.y = Math.atan2(ax - s[0], az - s[2]);
        sg.userData.mat.uniforms.piscar.value = c.piscar > 0 ? 1 : 0;
        ax = s[0]; az = s[2];
      });
    }
  }
  // ----- outros jogadores -----
  for (const o of J.outros.values()) {
    if (o.dim !== J.dimAtual || o.morto) continue;
    // anda suave até a última posição que chegou
    const k = Math.min(1, dt * 12);
    o.x += (o.ax - o.x) * k; o.y += (o.ay - o.y) * k; o.z += (o.az - o.z) * k;
    let d = o.ayaw - o.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); o.yaw += d * k;
    if (o.piscar > 0) o.piscar -= dt;
    o.soco = Math.max(0, (o.soco || 0) - dt * 4);
    atualizarPessoa('o' + o.id, o);
  }
  // ----- você mesmo, na terceira pessoa -----
  if (J.camModo > 0 && J.modo !== 3) {
    atualizarPessoa('eu', { x: J.px, y: J.py, z: J.pz, yaw: J.yaw, pernas: J.pernas, soco: J.soco, piscar: J.danoPiscar,
      agacha: (J.teclas.ShiftLeft || J.teclas.ShiftRight) && !J.voando, skin: J.minhaSkin, naMao: armaNaMao(),
      off: J.qt[SEGUNDA] > 0 ? J.inv[SEGUNDA] : 0, defendendo: bloqueando() });
  }
  // ----- itens no chão -----
  for (const it of J.itensSoltos) {
    if (it.dim !== J.dimAtual) continue;
    const g = pegarGrupo('item' + it.id + ':' + (it.qt > 1 ? 2 : 1), () => criarItemSolto(it.item, it.qt));
    g.position.set(it.x, it.y + 0.12 + Math.sin(J.tempo * 3 + (it.id % 100)) * 0.06, it.z);
    g.rotation.y = J.tempo * 1.8 + (it.id % 100);
  }
  // ----- flechas e tiros -----
  for (const f of J.flechas) {
    const caixas = f.tipo === 0 ? MOD.MODELO_FLECHA : MOD.MODELOS_PROJETIL[f.tipo];
    const nome = f.tipo === 0 ? 'FLECHA' : ['', 'BRASA', 'ORBE', 'FOGO_ESTELAR'][f.tipo];
    const g = pegarGrupo(f, () => criarModelo(caixas, nome));
    g.position.set(f.x, f.y, f.z);
    g.rotation.y = f.tipo === 0 ? Math.atan2(f.vx, f.vz) : J.tempo * 6;
  }
  // ----- cargas de vento -----
  for (const c of J.cargas) {
    const g = pegarGrupo(c, () => criarModelo([[-0.14, -0.14, -0.14, 0.14, 0.14, 0.14, 0xC8F0FF], [-0.09, -0.2, -0.09, 0.09, 0.2, 0.09, 0x9ED8F0], [-0.2, -0.05, -0.05, 0.2, 0.05, 0.05, 0xFFFFFF]], 'VENTO'));
    g.position.set(c.x, c.y, c.z);
    g.rotation.y = J.tempo * 12; g.rotation.x = J.tempo * 7;
  }
  // ----- partículas -----
  for (const p of J.particulas) {
    p.vida -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 0.92; p.vy *= 0.92; p.vz *= 0.92;
    const g = pegarGrupo(p, () => criarModelo([[-0.05, -0.05, -0.05, 0.05, 0.05, 0.05, p.cor]], 'PART' + p.cor));
    g.position.set(p.x, p.y, p.z);
  }
  J.particulas = J.particulas.filter(p => p.vida > 0);
  // tira o que não existe mais
  for (const [k, g] of grupos) if (!usados.has(k)) { cena.remove(g); grupos.delete(k); }
}
