// =====================================================================
//  dados.js — TUDO o que o MineStrapt sabe sobre blocos, itens, receitas,
//  criaturas e encantamentos. Os números e as texturas vieram direto do
//  jogo em Java (pasta dados/: dados.json, texturas.png, icones.png).
// =====================================================================

async function carregarImagem(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

export const D = await (await fetch('dados/dados.json')).json();
export const IMG_TEX = await carregarImagem('dados/texturas.png');
const IMG_ICONES = await carregarImagem('dados/icones.png');
export const SKINS_PRONTAS = await Promise.all(D.skinsProntas.map((_, i) => carregarImagem(`dados/skin${i}.png`)));

// ---------- números de cada bloco e item (iguais ao Java) ----------
export const B = { ...D.Blocos };
export const C = D.Config;
export const T = D.TiposCriatura;      // tipos de criatura
export const E = D.Encantamentos;      // encantamentos
export const R = D.Ruido;              // biomas

// =====================================================================
//  COISAS NOVAS DA VERSÃO WEB
// =====================================================================
// Itens novos
B.CARGA_VENTO = 144;
B.OVO_INI = 145;
// Criaturas novas
T.ALDEAO = 16; T.GOLEM = 17;
T.NOMES_CRIATURA.push('Aldeão', 'Golem de Ferro');
T.LARGURA_CRIATURA.push(0.3, 0.7);
T.ALTURA_CRIATURA.push(1.9, 2.7);
T.VIDA_CRIATURA.push(20, 100);
// Os ovos de invocação (na ordem dos números de item)
export const OVOS = [T.FOFUCHO, T.OVELHA, T.VACA, T.ALDEAO, T.GOLEM, T.FERRUGEM, T.ESQUELETO, T.SHIEP,
  T.BRASINHA, T.LAMPIAO, T.ESCARAVELHO, T.COGUMELITO, T.ORBINHO, T.VIAJANTE];
export const ehOvo = id => id >= B.OVO_INI && id < B.OVO_INI + OVOS.length;
export const criaturaDoOvo = id => OVOS[id - B.OVO_INI];

// ---------- nomes ----------
export const NOMES = D.nomes.slice();
NOMES[B.CARGA_VENTO] = 'Carga de Vento';
OVOS.forEach((t, i) => { NOMES[B.OVO_INI + i] = 'Ovo de ' + T.NOMES_CRIATURA[t]; });

// ---------- receitas ----------
export const RECEITAS = D.receitas.map(r => ({ resultado: r.r, quantidade: r.q, estacao: r.e, ingredientes: r.i }));
RECEITAS.push({ resultado: B.CARGA_VENTO, quantidade: 4, estacao: 1, ingredientes: [[B.ALGODAO, 3], [B.FRAG_CRISTAL, 1]] });

// ---------- propriedades ----------
export const AR = 0;
export const MAX_ID = C.MAX_ID || 200;
export const NUM_BLOCOS = B.NUM_BLOCOS;
export const MY = C.MY, CH = C.CH, MX = C.MX, MZ = C.MZ;
export const NIVEL_AGUA = C.NIVEL_AGUA;
export const SUPERFICIE = 0, NETHERMAIN = 1, ORIGIN = 2;

export const solido = b => b !== AR && b !== B.AGUA && b !== B.MAGMA;
export const liquido = b => b === B.AGUA || b === B.MAGMA;
export const brilha = b => !!D.brilha[b];
export const ehBloco = id => id > 0 && id < NUM_BLOCOS;
export const ehFerramenta = id => !!D.ehFerramenta[id];
export const ehLanca = id => id >= B.LANCA_MADEIRA && id <= B.LANCA_RUBI;
export const temDurabilidade = id => ehFerramenta(id) || id === B.ESCUDO;
export const maxPilha = id => (ehFerramenta(id) || id === B.ESCUDO || id === B.ITEM_CAMA) ? 1 : 64;
export const tipoFerramenta = id => D.tipoFerramenta[id] || 0;
export const nivelFerramenta = id => D.nivelFerramenta[id] || 0;
export const durabilidadeMax = id => D.durabilidadeMax[id] || 0;
export const danoArma = id => D.danoArma[id] ?? 1;
export const tempoRecarga = id => D.tempoRecarga[id] ?? 0.25;
export const ehComida = id => !!D.ehComida[id];
export const categoria = b => D.categoria[b] || 0;
export const nivelNecessario = b => D.nivelNecessario[b] || 1;
export const DUREZA = D.dureza;
export const forma = b => (b > 0 && b < NUM_BLOCOS) ? D.forma[b] : null;
export const ehPorta = b => b >= B.PORTA && b < B.PORTA + 8;
export const portaAberta = b => b >= B.PORTA_ABERTA && b < B.PORTA_ABERTA + 4;
export const ehCama = b => b >= B.CAMA_PE && b < B.CAMA_PE + 8;
export const ehCabeceira = b => b >= B.CAMA_CABECA && b < B.CAMA_CABECA + 4;
export const direcao = b => ehPorta(b) ? (b - B.PORTA) % 4 : ehCama(b) ? (b - B.CAMA_PE) % 4 : 0;
export const DIR_X = [0, 1, 0, -1], DIR_Z = [1, 0, -1, 0];
export const ehFolha = b => b === B.FOLHAS || b === B.FOLHA_TROPICAL || b === B.FOLHA_ARAUCARIA || b === B.FOLHA_IPE;
// Blocos que deixam ver através (folhas, vidro, portas...)
export const transparente = b => b === AR || ehFolha(b) || b === B.VIDRO || b === B.AGUA || b === B.CACTO
  || ehPorta(b) || ehCama(b) || b === B.PORTAL_NETHERMAIN || b === B.PORTAL_ORIGIN;

export const ehRecipiente = b => b === B.BAU || b === B.BAU_ORIGEM || b === B.BAU_ANTIGO || b === B.BAU_ANTIGO_ABERTO || b === B.FORNALHA;
export const ehBauDeEstrutura = b => b === B.BAU_ORIGEM || b === B.BAU_ANTIGO;

export const TODOS_OS_BLOCOS = D.todosBlocos;
export const TODOS_OS_ITENS = [...D.todosItens, B.CARGA_VENTO, ...OVOS.map((_, i) => B.OVO_INI + i)];
export const ABAS = C.ABAS.slice();
export const ITENS_ABA = C.ITENS_ABA.map(a => a ? a.slice() : null);
ITENS_ABA[6].push(B.CARGA_VENTO);
ITENS_ABA[8].push(B.CARGA_VENTO, ...OVOS.map((_, i) => B.OVO_INI + i));
export const ICONE_ABA = C.ICONE_ABA;

export const ehPerigosa = t => t === T.FERRUGEM || t === T.ESQUELETO || t === T.SHIEP || t === T.BRASINHA || t === T.LAMPIAO
  || t === T.ESCARAVELHO || t === T.VIGIA || t === T.PRIMUS;
export const ehAnimal = t => t === T.FOFUCHO || t === T.OVELHA || t === T.VACA || t === T.ORBINHO || t === T.COGUMELITO;
export const defesaCriatura = t => t === T.FERRUGEM ? 0.2 : t === T.VIGIA ? 0.4 : t === T.PRIMUS ? 0.3 : t === T.GOLEM ? 0.35 : 0;

// =====================================================================
//  ENCANTAMENTOS (igual ao Java: 3 bits por encantamento, bit 31 = formato novo)
// =====================================================================
const NOVO = 1 << 31;
export function listaEnc(id) {
  if (id === B.ESCUDO) return E.DO_ESCUDO;
  switch (tipoFerramenta(id)) {
    case 1: case 2: return E.FERRAMENTA;
    case 3: return E.MACHADO;
    case 4: return E.ESPADA;
    case 5: return E.DA_CLAVA;
    case 6: return E.DA_LANCA;
    default: return [];
  }
}
export function nivelEnc(id, e, enc) {
  if (!e) return 0;
  const l = listaEnc(id);
  for (let k = 0; k < l.length; k++) if (l[k] === enc) return (e >>> (3 * k)) & 7;
  return 0;
}
export function comEnc(id, e, enc, nivel) {
  e = e === 0 ? NOVO : e;
  const l = listaEnc(id);
  for (let k = 0; k < l.length; k++) if (l[k] === enc) {
    const n = Math.max(0, Math.min(7, nivel));
    e = (e & ~(7 << (3 * k))) | (n << (3 * k)) | NOVO;
  }
  return e;
}
export function temAlgumEnc(id, e) { return listaEnc(id).some(enc => nivelEnc(id, e, enc) > 0); }
function combinam(a, b) {
  if (a === b) return false;
  const dano = [E.AFIACAO, E.JULGAMENTO, E.RUINA, E.DENSIDADE, E.RUPTURA];
  if (dano.includes(a) && dano.includes(b)) return false;
  if ((a === E.FORTUNA && b === E.TOQUE_SUAVE) || (a === E.TOQUE_SUAVE && b === E.FORTUNA)) return false;
  return true;
}
function combinaComTudo(id, e, enc) { return listaEnc(id).every(x => x === enc || nivelEnc(id, e, x) <= 0 || combinam(x, enc)); }
const ROMANO = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export const nomeComNivel = (enc, n) => E.MAX_ENC[enc] === 1 ? E.NOME_ENC[enc] : E.NOME_ENC[enc] + ' ' + ROMANO[n];
export function descricaoEnc(id, e) {
  return listaEnc(id).map(enc => [enc, nivelEnc(id, e, enc)]).filter(x => x[1] > 0).map(x => nomeComNivel(x[0], x[1])).join(', ');
}
export function sortearEnc(id, poder, rnd) {
  const l = listaEnc(id);
  if (!l.length) return 0;
  let e = NOVO;
  const sorteio = l.slice().sort(() => rnd() - 0.5);
  let quantos = 1, chance = (poder + 1) / 50;
  while (rnd() < chance && quantos < 4) { quantos++; chance /= 2; }
  let colocados = 0;
  for (const enc of sorteio) {
    if (colocados >= quantos) break;
    if (!combinaComTudo(id, e, enc)) continue;
    if (enc === E.REMENDO && poder < 15) continue;
    let n = Math.ceil(E.MAX_ENC[enc] * Math.min(1, (poder + Math.floor(rnd() * 6)) / 30));
    n = Math.max(1, Math.min(E.MAX_ENC[enc], n));
    e = comEnc(id, e, enc, n);
    colocados++;
  }
  return e;
}
export function dicaEnc(id, e) {
  for (const enc of listaEnc(id)) { const n = nivelEnc(id, e, enc); if (n > 0) return nomeComNivel(enc, n) + ' . . . ?'; }
  return '?';
}
export function encPorNome(s) {
  const t = normalizar(s);
  for (let i = 0; i < E.NUM_ENC; i++) if (normalizar(E.NOME_ENC[i]) === t) return i;
  for (let i = 0; i < E.NUM_ENC; i++) if (normalizar(E.NOME_ENC[i]).startsWith(t)) return i;
  return -1;
}
export function normalizar(t) { return t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

// =====================================================================
//  FORNALHA E BAÚS
// =====================================================================
export const TEMPO_FORNALHA = 5.0;
export function tempoQueima(id) {
  switch (id) {
    case B.CARVAO: return 8 * TEMPO_FORNALHA;
    case B.PO_BRASA: return 12 * TEMPO_FORNALHA;
    case B.CHAMA_VIVA: return 32 * TEMPO_FORNALHA;
    case B.BATERIA: return 6 * TEMPO_FORNALHA;
    case B.TRONCO: case B.TABUAS: case B.BANCADA: case B.COGUMELO_HASTE: return 1.5 * TEMPO_FORNALHA;
    case B.GRAVETO: return 0.5 * TEMPO_FORNALHA;
    default: return 0;
  }
}
export function principalDaFornalha(r) { return r.ingredientes.find(i => i[0] !== B.CARVAO) || r.ingredientes[0]; }
export function receitaFornalha(id) {
  if (!id) return null;
  return RECEITAS.find(r => r.estacao === 2 && principalDaFornalha(r)[0] === id) || null;
}

// =====================================================================
//  MODELOS DAS CRIATURAS (caixas: xmin, ymin, zmin, xmax, ymax, zmax, cor). A frente é +z.
// =====================================================================
export const MOD = D.Modelos;
MOD.MODELO_ALDEAO = [
  [-0.22, 0.00, -0.10, -0.02, 0.72, 0.10, 0x4A3A2A],
  [0.02, 0.00, -0.10, 0.22, 0.72, 0.10, 0x4A3A2A],
  [-0.26, 0.72, -0.16, 0.26, 1.40, 0.16, 0x7A5A3A],   // manto marrom
  [-0.26, 0.72, 0.16, 0.26, 1.05, 0.18, 0x6A4A2E],
  [-0.30, 1.08, -0.02, 0.30, 1.24, 0.34, 0x7A5A3A],   // braços cruzados
  [-0.22, 1.40, -0.22, 0.22, 1.86, 0.22, 0xD8A888],   // cabeça
  [-0.05, 1.46, 0.22, 0.05, 1.70, 0.30, 0xC08868],    // narigão
  [-0.16, 1.66, 0.22, -0.06, 1.72, 0.235, 0x2A6A3A],
  [0.06, 1.66, 0.22, 0.16, 1.72, 0.235, 0x2A6A3A],
  [-0.18, 1.76, 0.22, 0.18, 1.80, 0.235, 0x5A3A2A],   // sobrancelha
];
MOD.MODELO_GOLEM = [
  [-0.42, 0.00, -0.18, -0.10, 1.00, 0.18, 0xC8C4BC],
  [0.10, 0.00, -0.18, 0.42, 1.00, 0.18, 0xC8C4BC],
  [-0.62, 1.00, -0.32, 0.62, 2.05, 0.32, 0xD8D4CA],   // peitoral
  [-0.40, 1.00, -0.26, 0.40, 1.30, 0.26, 0xC0BCB2],
  [-0.92, 0.50, -0.18, -0.62, 2.00, 0.18, 0xD0CCC2],  // braços compridos
  [0.62, 0.50, -0.18, 0.92, 2.00, 0.18, 0xD0CCC2],
  [-0.26, 2.05, -0.26, 0.26, 2.60, 0.24, 0xD8D4CA],   // cabeça
  [-0.06, 2.12, 0.24, 0.06, 2.36, 0.34, 0xC0BCB2],    // nariz
  [-0.18, 2.36, 0.24, -0.08, 2.44, 0.25, 0xC02818],   // olhos vermelhos
  [0.08, 2.36, 0.24, 0.18, 2.44, 0.25, 0xC02818],
  [-0.62, 1.70, 0.32, 0.20, 1.80, 0.33, 0x5A8A3A],    // cipó
  [-0.30, 1.30, 0.32, -0.20, 1.80, 0.33, 0x5A8A3A],
];
export function modeloDaCriatura(t) {
  const nomes = ['FOFUCHO', 'FERRUGEM', 'ESQUELETO', 'SHIEP', 'OVELHA', 'VACA', 'CAIXINHA', 'BRASINHA', 'ORBINHO', 'LAMPIAO',
    'ESCARAVELHO', 'COGUMELITO', 'VIAJANTE', 'VIGIA', 'PRIMUS_CABECA', 'CRISTAL_CURADOR', 'ALDEAO', 'GOLEM'];
  return MOD['MODELO_' + nomes[t]];
}

// =====================================================================
//  ÍCONES (32 x 32) e as TEXTURAS de cada face
// =====================================================================
export const ICONES = [];
for (let id = 1; id < MAX_ID; id++) {
  if (!D.temIcone[id]) continue;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  c.getContext('2d').drawImage(IMG_ICONES, (id % 20) * 32, Math.floor(id / 20) * 32, 32, 32, 0, 0, 32, 32);
  ICONES[id] = c;
}
// Texturas cruas (16x16) de um bloco: face 0 = lado, 1 = cima, 2 = baixo
export const TEX_COL = 32, TEX_LIN = Math.ceil(NUM_BLOCOS * 3 / 32);
export function texturaDoBloco(id, face) {
  const k = id * 3 + face;
  const c = document.createElement('canvas'); c.width = c.height = 16;
  c.getContext('2d').drawImage(IMG_TEX, (k % TEX_COL) * 16, Math.floor(k / TEX_COL) * 16, 16, 16, 0, 0, 16, 16);
  return c;
}

// ---------- desenho pixel a pixel (igual ao Texturas.java) para os itens novos ----------
function icone16(desenhar) {
  const t = new Array(256).fill(0);
  const px = (x, y, c) => { if (x >= 0 && y >= 0 && x < 16 && y < 16) t[y * 16 + x] = 0xFF000000 | c; };
  const bola = (cx, cy, r, c) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) px(x, y, c); };
  desenhar(px, bola);
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  for (let i = 0; i < 256; i++) {
    const v = t[i]; if (!v) continue;
    g.fillStyle = '#' + (v & 0xFFFFFF).toString(16).padStart(6, '0');
    g.fillRect((i % 16) * 2, Math.floor(i / 16) * 2, 2, 2);
  }
  return c;
}
// Carga de Vento: bolinha de vento azul clarinho com redemoinho
ICONES[B.CARGA_VENTO] = icone16((px, bola) => {
  bola(8, 8, 5.5, 0x9ED8F0); bola(8, 8, 4, 0xC8F0FF); bola(8, 8, 2, 0xFFFFFF);
  for (let a = 0; a < 7; a++) { const ang = a * 0.9; px(Math.round(8 + Math.cos(ang) * (2 + a * 0.6)), Math.round(8 + Math.sin(ang) * (2 + a * 0.6)), 0x5AA8D8); }
  px(2, 4, 0xC8F0FF); px(13, 11, 0xC8F0FF); px(3, 12, 0x9ED8F0);
});
// Ovos: forma de ovo com a cor principal da criatura e pintinhas da segunda cor
export const CORES_OVO = {};
OVOS.forEach((t, i) => {
  const modelo = modeloDaCriatura(t);
  const cores = modelo ? [...new Set(modelo.map(b => b[6]))] : [0xEEEEEE, 0x888888];
  const fundo = cores[0], pinta = cores.find(c => c !== fundo) ?? 0x303030;
  CORES_OVO[t] = [fundo, pinta];
  ICONES[B.OVO_INI + i] = icone16(px => {
    for (let y = 2; y <= 14; y++) {
      const larg = y < 8 ? Math.round(Math.sqrt(Math.max(0, 1 - ((y - 8) / 6.5) ** 2)) * 4.2) : Math.round(Math.sqrt(Math.max(0, 1 - ((y - 8) / 6.8) ** 2)) * 5.2);
      for (let x = 8 - larg; x < 8 + larg; x++) px(x, y, fundo);
    }
    const pintas = [[6, 5], [10, 7], [5, 9], [9, 11], [11, 4], [7, 12]];
    for (const [x, y] of pintas) { px(x, y, pinta); px(x + 1, y, pinta); }
    px(6, 3, 0xFFFFFF); px(5, 4, 0xFFFFFF);
  });
});

// Comida: quanto de energia cada uma dá (igual ao Acoes.java)
export const valorComida = id => id === B.FRUTINHA ? 3 : id === B.COGUMELO ? 4 : id === B.LEITE ? 5 : id === B.CARNE ? 6 : 8;

export function xpParaProximo(nivel) {
  if (nivel < 16) return 2 * nivel + 7;
  if (nivel < 31) return 5 * nivel - 38;
  return 9 * nivel - 158;
}
export function xpDaCriatura(t) {
  if (t === T.PRIMUS) return 1000;
  if (t === T.VIGIA) return 15;
  if (t === T.CRISTAL_CURADOR) return 10;
  if (t === T.GOLEM) return 10;
  if (ehPerigosa(t)) return 5;
  if (ehAnimal(t)) return 1 + (t * 7) % 3;
  return 0;
}

export const NOMES_MODO = C.NOMES_MODO;
export const SOBREVIVENCIA = 0, CRIATIVO = 1, AVENTURA = 2, ESPECTADOR = 3;
export const NOMES_DIM = C.NOMES_DIM;
export const DANO_DIFIC = C.DANO_DIFIC;
export const VERSAO = '10.4 Web';
