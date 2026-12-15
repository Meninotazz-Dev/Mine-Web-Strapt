// =====================================================================
//  gerador.js — cria o mundo (igual ao Mundo.java, Ruido.java e Estruturas.java)
//  Superfície: 8 biomas brasileiros, cavernas, minérios, água, árvores,
//  Santuários Perdidos e (novo!) VILAS com aldeões e golens.
//  Nethermain e The Origin: dimensões de 160 x 64 x 160 blocos.
// =====================================================================
import { B, R, AR, MY, CH, MX, MZ, NIVEL_AGUA, solido, ehFolha } from './dados.js';

export const REGIAO_SANTUARIO = 16;
export const REGIAO_VILA = 20;          // uma vila a cada 20 x 20 pedaços (320 x 320 blocos), se o lugar for bom

// ---------------- números "aleatórios" que sempre dão o mesmo resultado ----------------
export function h2(x, z, s) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9E3779B1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h & 0xFFFFFF) / 0xFFFFFF;
}
export function h3(x, y, z, s) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x61C88647) ^ Math.imul(z | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9E3779B1);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h & 0xFFFFFF) / 0xFFFFFF;
}
export function ruido(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z);
  let fx = x - xi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = h2(xi, zi, s), b = h2(xi + 1, zi, s), c = h2(xi, zi + 1, s), d = h2(xi + 1, zi + 1, s);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
}
export function ruido3(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = h3(xi, yi, zi, s), b = h3(xi + 1, yi, zi, s), c = h3(xi, yi + 1, zi, s), d = h3(xi + 1, yi + 1, zi, s);
  const e = h3(xi, yi, zi + 1, s), f = h3(xi + 1, yi, zi + 1, s), g = h3(xi, yi + 1, zi + 1, s), h = h3(xi + 1, yi + 1, zi + 1, s);
  const ab = a + (b - a) * fx, cd = c + (d - c) * fx, ef = e + (f - e) * fx, gh = g + (h - g) * fx;
  const p1 = ab + (cd - ab) * fy, p2 = ef + (gh - ef) * fy;
  return p1 + (p2 - p1) * fz;
}
// Gerador de números aleatórios com semente (no lugar do java.util.Random)
export function aleatorio(semente) {
  let a = semente | 0;
  const f = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.int = n => Math.floor(f() * n);
  f.bool = () => f() < 0.5;
  return f;
}

// ---------------- biomas ----------------
const { CERRADO, FLORESTA, PANTANAL, CAATINGA, DESERTO, MONTANHAS, MANGUE, ARAUCARIAS } = R;
export const NOMES_BIOMA = R.NOMES_BIOMA;
export const CORES_BIOMA = R.CORES_BIOMA;
const fbm = (x, z, s) => ruido(x, z, s) * 0.65 + ruido(x * 2.7, z * 2.7, s + 17) * 0.35;

export function biomaPuro(x, z, s) {
  const mont = fbm(x / 520, z / 520, s + 300);
  if (mont > R.LIM_MONT) return MONTANHAS;
  const t = fbm(x / 800, z / 800, s + 100), u = fbm(x / 640, z / 640, s + 200);
  if (t < R.T1) return ARAUCARIAS;
  if (t < R.T2) return u < R.U2 ? CERRADO : PANTANAL;
  if (u < R.U1) return DESERTO;
  if (u < R.U2) return CAATINGA;
  if (u < R.U3) return FLORESTA;
  return MANGUE;
}

// =====================================================================
//  O GERADOR DA SUPERFÍCIE (um por mundo, por causa dos "caches")
// =====================================================================
export class Gerador {
  constructor(semente) {
    this.s = semente | 0;
    this.cacheBioma = new Map();
    this.cacheParam = new Map();
  }
  bioma(x, z) { return biomaPuro(x, z, this.s); }
  biomaGrade(gx, gz) {
    const k = gx * 73856093 ^ gz * 19349663;
    let b = this.cacheBioma.get(k);
    if (b === undefined) { b = this.bioma(gx * 8, gz * 8); this.cacheBioma.set(k, b); }
    return b;
  }
  paramGrade(gx, gz) {
    const k = gx * 73856093 ^ gz * 19349663;
    let p = this.cacheParam.get(k);
    if (p) return p;
    let base = 0, amp = 0, peso = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const w = (3 - Math.abs(i)) * (3 - Math.abs(j));
      const b = this.biomaGrade(gx + i, gz + j);
      base += R.BASE_BIOMA[b] * w; amp += R.AMP_BIOMA[b] * w; peso += w;
    }
    p = [base / peso, amp / peso];
    if (this.cacheParam.size > 30000) this.cacheParam.clear();
    this.cacheParam.set(k, p);
    return p;
  }
  alturaEm(x, z) {
    const s = this.s;
    const gx = Math.floor(x / 8), gz = Math.floor(z / 8);
    const fx = (x - gx * 8) / 8, fz = (z - gz * 8) / 8;
    const a = this.paramGrade(gx, gz), b = this.paramGrade(gx + 1, gz), c = this.paramGrade(gx, gz + 1), d = this.paramGrade(gx + 1, gz + 1);
    const base = (a[0] * (1 - fx) + b[0] * fx) * (1 - fz) + (c[0] * (1 - fx) + d[0] * fx) * fz;
    const amp = (a[1] * (1 - fx) + b[1] * fx) * (1 - fz) + (c[1] * (1 - fx) + d[1] * fx) * fz;
    const n = ruido(x / 40, z / 40, s) * 2 - 1;
    const n2 = ruido(x / 14, z / 14, s + 7) * 2 - 1;
    const pico = Math.max(0, amp - 6) * Math.pow(Math.max(0, ruido(x / 24, z / 24, s + 23) - 0.45), 1.5) * 2.2;
    const h = base + n * amp + n2 * (1 + amp * 0.2) + pico;
    return Math.max(3, Math.min(MY - 8, Math.floor(h)));
  }
  minerio(x, y, z) {
    const s = h3(x, y, z, this.s + 77);
    if (s < 0.012) return B.MIN_CARVAO;
    if (s < 0.020 && y < 30) return B.MIN_FERRO;
    if (s < 0.023 && y < 18) return B.MIN_OURO;
    if (s < 0.026 && y < 14) return B.CRISTAL;
    if (s < 0.034) return B.CASCALHO;
    if (s < 0.046 && y < 40) return B.MIN_COBRE;
    if (s < 0.0485 && y < 10) return B.MIN_RUBI;
    return B.PEDRA;
  }
  caverna(x, y, z) {
    const a = ruido3(x / 22, y / 12, z / 22, this.s + 501) - 0.5;
    if (Math.abs(a) > 0.05) return false;
    const b = ruido3(x / 22, y / 12, z / 22, this.s + 733) - 0.5;
    return Math.abs(b) < 0.05;
  }

  // Cria um pedaço de 16 x 64 x 16. Índice: (y * 16 + z) * 16 + x
  gerarPedaco(cx, cz) {
    const b = new Uint8Array(CH * CH * MY);
    const x0 = cx * CH, z0 = cz * CH, s = this.s;
    const M = 4, L = CH + 2 * M;
    const alt = [], bio = [];
    for (let i = 0; i < L; i++) {
      alt.push(new Int16Array(L)); bio.push(new Int8Array(L));
      for (let k = 0; k < L; k++) { alt[i][k] = this.alturaEm(x0 - M + i, z0 - M + k); bio[i][k] = this.bioma(x0 - M + i, z0 - M + k); }
    }
    for (let lx = 0; lx < CH; lx++) for (let lz = 0; lz < CH; lz++) {
      const x = x0 + lx, z = z0 + lz, h = alt[lx + M][lz + M], bm = bio[lx + M][lz + M];
      const molhado = bm === MANGUE || bm === PANTANAL;
      const praia = h <= NIVEL_AGUA + 1 && !molhado;
      let cima, baixo = B.TERRA;
      switch (bm) {
        case CERRADO: cima = B.GRAMA_SECA; break;
        case CAATINGA: cima = ruido(x / 6, z / 6, s + 9) < 0.5 ? B.GRAMA_SECA : ruido(x / 4, z / 4, s + 10) < 0.3 ? B.CASCALHO : B.TERRA; break;
        case DESERTO: cima = B.AREIA; baixo = B.AREIA; break;
        case MONTANHAS:
          if (h > 44) { cima = B.NEVE; baixo = B.PEDRA; }
          else if (h > 39) { cima = h2(x, z, s + 12) < 0.6 ? B.PEDRA : B.CASCALHO; baixo = B.PEDRA; }
          else cima = B.GRAMA;
          break;
        case MANGUE: cima = B.LAMA; baixo = B.LAMA; break;
        case PANTANAL: cima = h <= NIVEL_AGUA ? B.LAMA : B.GRAMA; break;
        default: cima = B.GRAMA;
      }
      if (praia) { cima = B.AREIA; baixo = B.AREIA; }
      for (let y = 0; y < MY; y++) {
        let v = AR;
        if (y === 0) v = B.ROCHA_BASE;
        else if (y < h - 3) v = this.minerio(x, y, z);
        else if (y < h) v = baixo;
        else if (y === h) v = cima;
        else if (y <= NIVEL_AGUA) v = B.AGUA;
        b[(y * CH + lz) * CH + lx] = v;
      }
      for (let y = 2; y < h - 3; y++) if (this.caverna(x, y, z)) b[(y * CH + lz) * CH + lx] = AR;
    }
    for (let i = 0; i < L; i++) for (let k = 0; k < L; k++) {
      const x = x0 - M + i, z = z0 - M + k, h = alt[i][k], bm = bio[i][k];
      if (h2(x, z, s + 50) >= R.ARVORES_BIOMA[bm]) continue;
      if (bm === MANGUE) { if (h < NIVEL_AGUA - 2) continue; }
      else if (h <= NIVEL_AGUA) continue;
      if (bm === MONTANHAS && h > 39) continue;
      this.plantar(b, x0, z0, x, h, z, bm);
    }
    if (this.temSantuario(cx, cz)) this.construirSantuario(b, cx, cz);
    this.construirVilas(b, cx, cz);
    return b;
  }

  por(b, x0, z0, x, y, z, v, troca) {
    const lx = x - x0, lz = z - z0;
    if (lx < 0 || lz < 0 || lx >= CH || lz >= CH || y < 1 || y >= MY) return;
    const i = (y * CH + lz) * CH + lx;
    if (troca || b[i] === AR) b[i] = v;
  }
  copa(b, x0, z0, x, y, z, raio, folha, cantos) {
    for (let dx = -raio; dx <= raio; dx++) for (let dz = -raio; dz <= raio; dz++) {
      if (!cantos && Math.abs(dx) === raio && Math.abs(dz) === raio) continue;
      if (dx * dx + dz * dz > raio * raio + 1) continue;
      this.por(b, x0, z0, x + dx, y, z + dz, folha, false);
    }
  }
  plantar(b, x0, z0, x, h, z, bm) {
    const s = this.s, r1 = h2(x, z, s + 51), r2 = h2(x, z, s + 52), y = h + 1;
    const T = B.TRONCO, p = (xx, yy, zz, v, t) => this.por(b, x0, z0, xx, yy, zz, v, t), copa = (...a) => this.copa(b, x0, z0, ...a);
    switch (bm) {
      case CERRADO: case PANTANAL: {
        if (r2 < 0.22) {
          const alt = 5 + Math.floor(r1 * 3);
          for (let k = 0; k < alt; k++) p(x, y + k, z, T, true);
          copa(x, y + alt - 1, z, 2, B.FOLHA_IPE, false);
          copa(x, y + alt, z, 1, B.FOLHA_IPE, true);
          break;
        }
        const alt = 2 + Math.floor(r1 * 2);
        const ddx = r2 < 0.6 ? 1 : -1, ddz = r2 < 0.4 ? 0 : r2 < 0.8 ? 1 : -1;
        for (let k = 0; k < alt; k++) p(x, y + k, z, T, true);
        p(x + ddx, y + alt, z + ddz, T, true);
        p(x + ddx, y + alt + 1, z + ddz, T, true);
        copa(x + ddx, y + alt + 1, z + ddz, 2, B.FOLHAS, false);
        copa(x + ddx, y + alt + 2, z + ddz, 1, B.FOLHAS, false);
        break;
      }
      case FLORESTA: {
        if (r2 < 0.35) {
          p(x, y, z, T, true);
          copa(x, y, z, 1, B.FOLHA_TROPICAL, true);
          p(x, y + 1, z, B.FOLHA_TROPICAL, false);
          break;
        }
        const alt = 8 + Math.floor(r1 * 5);
        for (let k = 0; k < alt; k++) p(x, y + k, z, T, true);
        copa(x, y + alt - 2, z, 3, B.FOLHA_TROPICAL, false);
        copa(x, y + alt - 1, z, 3, B.FOLHA_TROPICAL, false);
        copa(x, y + alt, z, 2, B.FOLHA_TROPICAL, false);
        copa(x, y + alt + 1, z, 1, B.FOLHA_TROPICAL, false);
        for (let c = 0; c < 4; c++) {
          const cx = x + (c < 2 ? (c === 0 ? 3 : -3) : 0), cz = z + (c >= 2 ? (c === 2 ? 3 : -3) : 0);
          const comp = 1 + Math.floor(h2(x + c, z, s + 53) * 4);
          for (let k = 1; k <= comp; k++) p(cx, y + alt - 2 - k, cz, B.FOLHA_TROPICAL, false);
        }
        break;
      }
      case CAATINGA: case DESERTO: {
        if (bm === CAATINGA && r2 < 0.35) {
          p(x, y, z, T, true); p(x, y + 1, z, T, true); p(x + 1, y + 2, z, T, true); p(x - 1, y + 2, z + 1, T, true);
          break;
        }
        const alt = bm === DESERTO ? 1 + Math.floor(r1 * 3) : 3 + Math.floor(r1 * 3);
        for (let k = 0; k < alt; k++) p(x, y + k, z, B.CACTO, true);
        if (bm === CAATINGA && alt >= 4) {
          const bx = r2 < 0.65 ? 1 : 0, bz = 1 - bx;
          p(x + bx, y + 1, z + bz, B.CACTO, true); p(x + bx, y + 2, z + bz, B.CACTO, true);
          p(x - bx, y + 2, z - bz, B.CACTO, true); p(x - bx, y + 3, z - bz, B.CACTO, true);
        }
        break;
      }
      case MONTANHAS: {
        const alt = 5 + Math.floor(r1 * 3);
        for (let k = 0; k < alt; k++) p(x, y + k, z, T, true);
        for (let k = 2; k <= alt; k++) copa(x, y + k, z, (alt - k) % 3 === 0 ? 1 : Math.floor((alt - k) / 2) > 1 ? 2 : 1, B.FOLHA_ARAUCARIA, false);
        p(x, y + alt, z, B.FOLHA_ARAUCARIA, false);
        break;
      }
      case MANGUE: {
        const base = Math.max(h + 1, NIVEL_AGUA + 1);
        for (const rz of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          for (let yy = h - 1; yy <= base; yy++) p(x + rz[0] * 2, yy, z + rz[1] * 2, T, true);
          p(x + rz[0], base + 1, z + rz[1], T, true);
        }
        const alt = 3 + Math.floor(r1 * 2);
        for (let k = 1; k <= alt + 1; k++) p(x, base + k, z, T, true);
        copa(x, base + alt, z, 2, B.FOLHAS, false);
        copa(x, base + alt + 1, z, 2, B.FOLHAS, false);
        copa(x, base + alt + 2, z, 1, B.FOLHAS, true);
        break;
      }
      case ARAUCARIAS: {
        if (r2 < 0.3) {
          const alt = 4 + Math.floor(r1 * 2);
          for (let k = 0; k < alt; k++) p(x, y + k, z, T, true);
          copa(x, y + alt - 1, z, 2, B.FOLHAS, false);
          copa(x, y + alt, z, 1, B.FOLHAS, true);
          break;
        }
        const alt = 9 + Math.floor(r1 * 5);
        for (let k = 0; k < alt; k++) p(x, y + k, z, T, true);
        const t = y + alt;
        copa(x, t - 1, z, 1, B.FOLHA_ARAUCARIA, true);
        copa(x, t, z, 3, B.FOLHA_ARAUCARIA, false);
        for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
          const d = Math.hypot(dx, dz);
          if (d > 2.6 && d <= 4.3) p(x + dx, t + 1, z + dz, B.FOLHA_ARAUCARIA, false);
        }
        for (let k = 1; k <= 3; k++) {
          const yy = t - 1 + Math.floor((k + 1) / 2);
          p(x + k, yy, z, T, true); p(x - k, yy, z, T, true); p(x, yy, z + k, T, true); p(x, yy, z - k, T, true);
        }
        break;
      }
    }
  }

  // Procura terra firme perto do (0, 0) para nascer
  lugarDeNascer() {
    for (let raio = 0; raio <= 2000; raio += 4)
      for (let dx = -raio; dx <= raio; dx += 4)
        for (let dz = -raio; dz <= raio; dz += 4) {
          if (Math.abs(dx) !== raio && Math.abs(dz) !== raio) continue;
          const h = this.alturaEm(dx, dz), bm = this.bioma(dx, dz);
          if (h > NIVEL_AGUA + 1 && bm !== MANGUE && bm !== PANTANAL) return [dx, dz];
        }
    return [0, 0];
  }

  // ---------------- Santuário Perdido (com o Portal de Nethermain) ----------------
  pedacoDoSantuario(rx, rz) {
    const s = this.s;
    return [rx * REGIAO_SANTUARIO + 1 + Math.floor(h2(rx, rz, s + 900) * (REGIAO_SANTUARIO - 2)),
            rz * REGIAO_SANTUARIO + 1 + Math.floor(h2(rx, rz, s + 901) * (REGIAO_SANTUARIO - 2))];
  }
  temSantuario(cx, cz) {
    const p = this.pedacoDoSantuario(Math.floor(cx / REGIAO_SANTUARIO), Math.floor(cz / REGIAO_SANTUARIO));
    return p[0] === cx && p[1] === cz;
  }
  construirSantuario(b, cx, cz) {
    const s = this.s, x0 = cx * CH, z0 = cz * CH, I = (lx, y, lz) => (y * CH + lz) * CH + lx;
    const planta = v => ehFolha(v) || v === B.TRONCO || v === B.CACTO;
    let base = Math.max(this.alturaEm(x0 + 7, z0 + 7), NIVEL_AGUA + 1);
    base = Math.min(base, MY - 14);
    for (let lx = 1; lx <= 13; lx++) for (let lz = 1; lz <= 13; lz++) {
      const x = x0 + lx, z = z0 + lz, dentro = lx >= 2 && lx <= 12 && lz >= 2 && lz <= 12;
      if (dentro) for (let y = base; y >= 1; y--) {
        const i = I(lx, y, lz);
        if (y < base && solido(b[i]) && !planta(b[i])) break;
        b[i] = y === base ? (h3(x, y, z, s + 3) < 0.6 ? B.PEDRA : B.PEDREGULHO) : B.PEDREGULHO;
      }
      for (let y = base + 1; y < Math.min(MY, base + 10); y++) { const i = I(lx, y, lz); if (dentro || planta(b[i])) b[i] = AR; }
    }
    for (let lx = 3; lx <= 11; lx++) for (let lz = 3; lz <= 11; lz++) {
      const borda = lx === 3 || lx === 11 || lz === 3 || lz === 11;
      if (!borda) continue;
      const canto = (lx === 3 || lx === 11) && (lz === 3 || lz === 11), porta = lx === 7 || lz === 7, alt = canto ? 6 : 4;
      for (let k = 1; k <= alt; k++) {
        if (porta && k <= 2) continue;
        const q = h3(x0 + lx, base + k, z0 + lz, s + 4);
        if (!canto && k >= 3 && q < 0.35) continue;
        b[I(lx, base + k, lz)] = canto ? B.PEDREGULHO : q < 0.55 ? B.TIJOLO : B.PEDREGULHO;
      }
    }
    for (let lx = 4; lx <= 10; lx++) for (let lz = 4; lz <= 10; lz++) if (h3(x0 + lx, base + 5, z0 + lz, s + 5) < 0.45) b[I(lx, base + 5, lz)] = B.PEDREGULHO;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) b[I(7 + dx, base, 7 + dz)] = dx !== 0 && dz !== 0 ? B.BRASITA : B.PEDRUMBRA;
    b[I(7, base + 1, 7)] = B.PORTAL_NETHERMAIN;
    b[I(4, base + 1, 4)] = B.BAU_ANTIGO; b[I(10, base + 1, 10)] = B.BAU_ANTIGO;
    b[I(4, base + 1, 10)] = B.LAMPADA; b[I(10, base + 1, 4)] = B.LAMPADA;
  }

  // ---------------- VILAS (novo!) ----------------
  // O centro da vila de uma região (ou null se ali não dá: água, montanha, mangue...)
  centroDaVila(rx, rz) {
    const k = rx * 1000003 + rz;
    if (!this.vilas) this.vilas = new Map();
    if (this.vilas.has(k)) return this.vilas.get(k);
    const s = this.s;
    let v = null;
    const x = (rx * REGIAO_VILA + 3 + Math.floor(h2(rx, rz, s + 1200) * (REGIAO_VILA - 6))) * CH + 8;
    const z = (rz * REGIAO_VILA + 3 + Math.floor(h2(rx, rz, s + 1201) * (REGIAO_VILA - 6))) * CH + 8;
    const bm = this.bioma(x, z), h = this.alturaEm(x, z);
    const bom = [CERRADO, CAATINGA, DESERTO, ARAUCARIAS, FLORESTA].includes(bm);
    let plano = true;
    for (const [dx, dz] of [[-16, 0], [16, 0], [0, -16], [0, 16], [-12, -12], [12, 12]]) {
      const hh = this.alturaEm(x + dx, z + dz);
      if (hh <= NIVEL_AGUA || Math.abs(hh - h) > 6) plano = false;
    }
    if (bom && plano && h > NIVEL_AGUA + 1 && h < MY - 16) {
      const r = aleatorio(Math.imul(rx, 92821) ^ Math.imul(rz, 68917) ^ s);
      const casas = [];
      // casas dos dois lados das ruas que saem do poço (ruas em cruz)
      const lados = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dz] of lados) {
        const n = 1 + r.int(2);
        for (let i = 0; i < n; i++) {
          const dist = 7 + i * 9 + r.int(2);
          const lado = r.bool() ? 1 : -1;
          const w = 5 + r.int(2) * 2, p = 5 + r.int(2);
          const cxh = x + dx * dist + (dz !== 0 ? lado * (3 + Math.ceil(w / 2)) : 0);
          const czh = z + dz * dist + (dx !== 0 ? lado * (3 + Math.ceil(p / 2)) : 0);
          // a porta fica virada para a rua
          const porta = dz !== 0 ? (lado > 0 ? 3 : 1) : (lado > 0 ? 2 : 0);
          casas.push({ x: cxh, z: czh, w, p, porta, alt: 4 + r.int(2), base: this.alturaEm(cxh, czh), tipo: r.int(3) });
        }
      }
      const postes = [];
      for (const [dx, dz] of lados) postes.push([x + dx * 5 + dz * 2, z + dz * 5 + dx * 2]);
      v = { x, z, h, casas, postes, comp: 26, bioma: bm };
    }
    this.vilas.set(k, v);
    return v;
  }
  vilaPerto(x, z) {
    const rx = Math.floor(Math.floor(x / CH) / REGIAO_VILA), rz = Math.floor(Math.floor(z / CH) / REGIAO_VILA);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const v = this.centroDaVila(rx + i, rz + j);
      if (v && Math.abs(v.x - x) < 40 && Math.abs(v.z - z) < 40) return v;
    }
    return null;
  }
  construirVilas(b, cx, cz) {
    const x0 = cx * CH, z0 = cz * CH;
    const rx = Math.floor(cx / REGIAO_VILA), rz = Math.floor(cz / REGIAO_VILA);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const v = this.centroDaVila(rx + i, rz + j);
      if (!v) continue;
      if (v.x + 40 < x0 || v.x - 40 > x0 + CH || v.z + 40 < z0 || v.z - 40 > z0 + CH) continue;
      this.desenharVila(b, x0, z0, v);
    }
  }
  desenharVila(b, x0, z0, v) {
    const I = (lx, y, lz) => (y * CH + lz) * CH + lx;
    const dentro = (x, z) => x >= x0 && x < x0 + CH && z >= z0 && z < z0 + CH;
    const pegar = (x, y, z) => dentro(x, z) && y >= 0 && y < MY ? b[I(x - x0, y, z - z0)] : -1;
    const por = (x, y, z, val) => { if (dentro(x, z) && y >= 1 && y < MY) b[I(x - x0, y, z - z0)] = val; };
    const deserto = v.bioma === DESERTO;
    const chao = deserto ? B.AREIA : B.CASCALHO;
    // ruas em cruz (cascalho no chão) que seguem o terreno
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let k = 0; k <= v.comp; k++) for (let w = -1; w <= 1; w++) {
        const x = v.x + dx * k + (dz !== 0 ? w : 0), z = v.z + dz * k + (dx !== 0 ? w : 0);
        if (!dentro(x, z)) continue;
        const h = this.alturaEm(x, z);
        if (h <= NIVEL_AGUA) { por(x, NIVEL_AGUA, z, B.TABUAS); continue; }   // ponte de tábuas na água
        por(x, h, z, chao);
        for (let y = h + 1; y < Math.min(MY, h + 6); y++) if (ehFolha(pegar(x, y, z)) || pegar(x, y, z) === B.CACTO || pegar(x, y, z) === B.TRONCO) por(x, y, z, AR);
      }
    }
    // o poço no meio
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const x = v.x + dx, z = v.z + dz, borda = Math.abs(dx) === 2 || Math.abs(dz) === 2;
      for (let y = v.h - 3; y <= v.h; y++) por(x, y, z, borda ? B.PEDREGULHO : (y === v.h ? B.AGUA : B.AGUA));
      for (let y = v.h + 1; y <= v.h + 5; y++) por(x, y, z, AR);
      if (borda) por(x, v.h + 1, z, B.PEDREGULHO);
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) { por(x, v.h + 2, z, B.TRONCO); por(x, v.h + 3, z, B.TRONCO); }
      por(x, v.h + 4, z, B.TABUAS);
    }
    // postes de luz
    for (const [x, z] of v.postes) {
      const h = this.alturaEm(x, z);
      for (let y = h + 1; y <= h + 3; y++) por(x, y, z, B.TRONCO);
      por(x, h + 4, z, B.LAMPADA);
    }
    // as casas
    for (const c of v.casas) this.desenharCasa(por, pegar, c, deserto);
  }
  desenharCasa(por, pegar, c, deserto) {
    const hw = Math.floor(c.w / 2), hp = Math.floor(c.p / 2);
    const xa = c.x - hw, xb = c.x + hw, za = c.z - hp, zb = c.z + hp, base = c.base;
    const parede = deserto ? B.AREIA : c.tipo === 2 ? B.TIJOLO : B.TABUAS;
    const coluna = deserto ? B.PEDREGULHO : B.TRONCO;
    // alicerce até o chão e espaço livre por cima
    for (let x = xa - 1; x <= xb + 1; x++) for (let z = za - 1; z <= zb + 1; z++) {
      const borda = x < xa || x > xb || z < za || z > zb;
      if (!borda) for (let y = base; y >= Math.max(1, base - 8); y--) {
        const at = pegar(x, y, z);
        if (y < base && at !== -1 && solido(at) && !ehFolha(at) && at !== B.TRONCO && at !== B.CACTO) break;
        por(x, y, z, B.PEDREGULHO);
      }
      for (let y = base + 1; y <= base + c.alt + 4; y++) {
        const at = pegar(x, y, z);
        if (!borda || ehFolha(at) || at === B.TRONCO || at === B.CACTO) por(x, y, z, AR);
      }
    }
    // paredes, janelas e porta
    const px = c.porta === 1 ? xb : c.porta === 3 ? xa : c.x, pz = c.porta === 0 ? zb : c.porta === 2 ? za : c.z;
    for (let y = base + 1; y <= base + c.alt; y++) for (let x = xa; x <= xb; x++) for (let z = za; z <= zb; z++) {
      const bx = x === xa || x === xb, bz = z === za || z === zb;
      if (!bx && !bz) continue;
      const canto = bx && bz;
      const janela = !canto && y === base + 2 && ((bx && (z - c.z) % 2 === 0 && z !== za && z !== zb) || (bz && (x - c.x) % 2 === 0 && x !== xa && x !== xb));
      if (x === px && z === pz && y <= base + 2) { por(x, y, z, AR); continue; }
      por(x, y, z, canto ? coluna : janela ? B.VIDRO : parede);
    }
    // porta de verdade (direção da porta: 0 = +Z ...)
    const dirPorta = [0, 1, 2, 3][c.porta];
    por(px, base + 1, pz, B.PORTA + dirPorta); por(px, base + 2, pz, B.PORTA + dirPorta);
    // piso e telhado em degraus
    for (let x = xa + 1; x < xb; x++) for (let z = za + 1; z < zb; z++) por(x, base, z, deserto ? B.AREIA : B.TABUAS);
    for (let k = 0; k <= Math.min(hw, hp) + 1; k++) {
      for (let x = xa - 1 + k; x <= xb + 1 - k; x++) for (let z = za - 1 + k; z <= zb + 1 - k; z++) {
        const borda = x === xa - 1 + k || x === xb + 1 - k || z === za - 1 + k || z === zb + 1 - k;
        if (borda || k === Math.min(hw, hp) + 1) por(x, base + c.alt + 1 + k, z, deserto ? B.PEDREGULHO : c.tipo === 1 ? B.TIJOLO : B.TRONCO);
      }
    }
    // dentro: luz, cama ou baú com tesouro e uma bancada
    por(xa + 1, base + 1, za + 1, c.tipo === 0 ? B.BANCADA : B.FORNALHA);
    por(xb - 1, base + 1, zb - 1, B.BAU_ANTIGO);
    por(c.x, base + c.alt, c.z, B.LAMPADA);
  }
}

// =====================================================================
//  NETHERMAIN: caverna gigante com teto, cogumelos e magma
// =====================================================================
export function gerarNethermain(semente) {
  const r = aleatorio(semente);
  const m = new Uint8Array(MX * MY * MZ), I = (x, y, z) => (y * MZ + z) * MX + x;
  const nivelMagma = 8;
  for (let x = 0; x < MX; x++) for (let z = 0; z < MZ; z++) {
    const chao = Math.floor(14 + (ruido(x / 18, z / 18, semente) * 2 - 1) * 7 + (ruido(x / 7, z / 7, semente + 5) * 2 - 1) * 2);
    const teto = Math.floor(46 + (ruido(x / 15, z / 15, semente + 9) * 2 - 1) * 8);
    const pilar = ruido(x / 6, z / 6, semente + 13) > 0.82;
    for (let y = 0; y < MY; y++) {
      let v;
      if (y === 0 || y === MY - 1) v = B.ROCHA_BASE;
      else if (y <= chao || y >= teto || pilar) v = r() < 0.025 ? B.BRASITA : B.PEDRUMBRA;
      else if (y <= nivelMagma) v = B.MAGMA;
      else v = AR;
      m[I(x, y, z)] = v;
    }
  }
  for (let i = 0; i < 70; i++) {
    const x = 4 + r.int(MX - 8), z = 4 + r.int(MZ - 8);
    let y = 1;
    while (y < MY - 2 && m[I(x, y, z)] !== AR) y++;
    if (y <= nivelMagma + 1 || m[I(x, y - 1, z)] !== B.PEDRUMBRA) continue;
    const alt = 4 + r.int(4);
    let cabe = true;
    for (let k = 0; k < alt + 3; k++) if (y + k >= MY - 1 || m[I(x, y + k, z)] !== AR) cabe = false;
    if (!cabe) continue;
    for (let k = 0; k < alt; k++) m[I(x, y + k, z)] = B.COGUMELO_HASTE;
    const t = y + alt;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
      if (m[I(x + dx, t, z + dz)] === AR) m[I(x + dx, t, z + dz)] = B.COGUMELO_LUZ;
      if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1 && m[I(x + dx, t + 1, z + dz)] === AR) m[I(x + dx, t + 1, z + dz)] = B.COGUMELO_LUZ;
    }
  }
  for (let i = 0; i < 300; i++) {
    const x = 1 + r.int(MX - 2), z = 1 + r.int(MZ - 2);
    let y = MY - 2;
    while (y > 1 && m[I(x, y, z)] !== AR) y--;
    if (y > nivelMagma + 3) m[I(x, y, z)] = B.COGUMELO_LUZ;
  }
  construirCidadelas(m, I, r);
  return m;
}

function construirCidadelas(m, I, r) {
  const feitas = [];
  for (let tent = 0; tent < 40 && feitas.length < 3; tent++) {
    const ang = r() * Math.PI * 2, dist = 30 + r() * 32;
    const cx = Math.floor(MX / 2 + Math.cos(ang) * dist), cz = Math.floor(MZ / 2 + Math.sin(ang) * dist);
    if (cx < 12 || cz < 12 || cx >= MX - 12 || cz >= MZ - 12) continue;
    if (feitas.some(f => Math.hypot(f[0] - cx, f[2] - cz) < 30)) continue;
    let chao = 1;
    for (let y = 1; y < 40; y++) if (m[I(cx, y, cz)] !== AR && m[I(cx, y + 1, cz)] === AR) { chao = y; break; }
    const base = Math.max(13, Math.min(26, chao));
    const TP = B.TIJOLO_PEDRUMBRA;
    for (let x = cx - 6; x <= cx + 6; x++) for (let z = cz - 6; z <= cz + 6; z++) {
      m[I(x, base, z)] = TP;
      const pilar = (x - cx) % 4 === 0 && (z - cz) % 4 === 0;
      for (let y = base - 1; y >= 1 && (pilar || y >= base - 1); y--) {
        if (m[I(x, y, z)] === B.PEDRUMBRA || m[I(x, y, z)] === B.BRASITA) break;
        m[I(x, y, z)] = TP;
      }
      for (let y = base + 1; y <= base + 8 && y < MY - 1; y++) m[I(x, y, z)] = AR;
    }
    for (let x = cx - 5; x <= cx + 5; x++) for (let z = cz - 5; z <= cz + 5; z++) {
      if (!(Math.abs(x - cx) === 5 || Math.abs(z - cz) === 5)) continue;
      const porta = x === cx || z === cz;
      for (let k = 1; k <= 5; k++) {
        if (porta && k <= 3) continue;
        const janela = k === 3 && ((x - cx + z - cz) % 3 === 0) && !porta;
        m[I(x, base + k, z)] = janela ? AR : k === 5 && (x + z) % 2 === 0 ? B.BRASITA : TP;
      }
    }
    for (let x = cx - 5; x <= cx + 5; x++) for (let z = cz - 5; z <= cz + 5; z++) m[I(x, base + 6, z)] = TP;
    for (let k = 7; k <= 9 && base + k < MY - 1; k++) { m[I(cx - 5, base + k, cz - 5)] = TP; m[I(cx + 5, base + k, cz + 5)] = TP; }
    if (base + 10 < MY - 1) { m[I(cx - 5, base + 10, cz - 5)] = B.LAMPADA; m[I(cx + 5, base + 10, cz + 5)] = B.LAMPADA; }
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) m[I(cx + dx, base, cz + dz)] = B.BRASITA;
    m[I(cx, base + 1, cz)] = B.PORTAL_ORIGIN;
    m[I(cx - 3, base + 1, cz - 3)] = B.BAU_ANTIGO; m[I(cx + 3, base + 1, cz + 3)] = B.BAU_ANTIGO;
    m[I(cx + 3, base + 1, cz - 3)] = B.LAMPADA; m[I(cx - 3, base + 1, cz + 3)] = B.LAMPADA;
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 6; k <= 14; k++) {
      const x = cx + d[0] * k, z = cz + d[1] * k;
      if (x < 2 || z < 2 || x >= MX - 2 || z >= MZ - 2) break;
      for (let w = -1; w <= 1; w++) {
        const xx = x + (d[1] !== 0 ? w : 0), zz = z + (d[0] !== 0 ? w : 0);
        if (m[I(xx, base, zz)] === AR || m[I(xx, base, zz)] === B.MAGMA) m[I(xx, base, zz)] = TP;
        for (let y = base + 1; y <= base + 3; y++) if (m[I(xx, y, zz)] !== TP) m[I(xx, y, zz)] = AR;
      }
    }
    feitas.push([cx, base, cz]);
  }
}

// =====================================================================
//  THE ORIGIN: ilhas flutuantes, árvores de cristal e cidades com torres
// =====================================================================
export function gerarOrigin(semente) {
  const r = aleatorio(semente);
  const m = new Uint8Array(MX * MY * MZ), I = (x, y, z) => (y * MZ + z) * MX + x;
  const ilhas = [[MX / 2, 34, MZ / 2, 14]];
  for (let i = 0; i < 22; i++) ilhas.push([10 + r.int(MX - 20), 18 + r.int(28), 10 + r.int(MZ - 20), 4 + r.int(8)]);
  for (const [cx, cy, cz, raio] of ilhas) {
    for (let x = cx - raio; x <= cx + raio; x++) for (let z = cz - raio; z <= cz + raio; z++) {
      if (x < 1 || z < 1 || x >= MX - 1 || z >= MZ - 1) continue;
      const d = Math.hypot(x - cx, z - cz) + (ruido(x / 4, z / 4, semente) - 0.5) * 2.5;
      if (d > raio) continue;
      const topo = cy + Math.trunc((ruido(x / 6, z / 6, semente + 3) - 0.5) * 3);
      const fundo = topo - Math.trunc((raio - d) * 0.9) - 1;
      for (let y = Math.max(1, fundo); y <= Math.min(MY - 2, topo); y++)
        m[I(x, y, z)] = y === topo ? B.GRAMA_ESTELAR : (y < topo - 1 && r() < 0.025) ? B.MIN_SAFIRA : B.PEDRA_ESTELAR;
    }
    const arvores = Math.floor(raio / 3);
    for (let k = 0; k < arvores; k++) {
      const x = cx + r.int(raio + 1) - Math.floor(raio / 2), z = cz + r.int(raio + 1) - Math.floor(raio / 2);
      if (x < 2 || z < 2 || x >= MX - 2 || z >= MZ - 2) continue;
      let y = MY - 2;
      while (y > 1 && m[I(x, y, z)] === AR) y--;
      if (m[I(x, y, z)] !== B.GRAMA_ESTELAR || (x === MX / 2 && z === MZ / 2)) continue;
      const alt = 2 + r.int(4);
      for (let h = 1; h <= alt && y + h < MY - 1; h++) m[I(x, y + h, z)] = B.CRISTAL_ORIGEM;
      if (y + alt + 1 < MY - 1) {
        if (m[I(x + 1, y + alt, z)] === AR) m[I(x + 1, y + alt, z)] = B.CRISTAL_ORIGEM;
        if (m[I(x - 1, y + alt - 1, z)] === AR) m[I(x - 1, y + alt - 1, z)] = B.CRISTAL_ORIGEM;
      }
    }
  }
  let feitas = 0;
  for (let k = 1; k < ilhas.length && feitas < 6; k++) {
    const il = ilhas[k];
    if (il[3] < 7) continue;
    const torres = 1 + r.int(3);
    for (let t = 0; t < torres; t++) {
      const tx = il[0] + (t === 0 ? 0 : (r.bool() ? 1 : -1) * (3 + r.int(3)));
      const tz = il[2] + (t === 0 ? 0 : (r.bool() ? 1 : -1) * (3 + r.int(3)));
      if (tx < 4 || tz < 4 || tx >= MX - 4 || tz >= MZ - 4) continue;
      let base = MY - 2;
      while (base > 1 && m[I(tx, base, tz)] === AR) base--;
      if (base < 5) continue;
      let alt = 7 + r.int(7);
      if (base + alt + 4 >= MY - 1) alt = MY - 6 - base;
      if (alt < 5) continue;
      construirTorre(m, I, r, tx, base, tz, alt);
    }
    feitas++;
  }
  return m;
}

function construirTorre(m, I, r, cx, base, cz, alt) {
  const TE = B.TIJOLO_ESTELAR;
  for (let y = base; y <= base + alt; y++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const parede = Math.abs(dx) === 2 || Math.abs(dz) === 2, piso = (y - base) % 4 === 0;
    const canto = Math.abs(dx) === 2 && Math.abs(dz) === 2;
    const janela = parede && !canto && (y - base) % 4 === 2 && (dx === 0 || dz === 0);
    const porta = dz === 2 && dx === 0 && (y === base + 1 || y === base + 2);
    m[I(cx + dx, y, cz + dz)] = porta ? AR : janela ? B.VIDRO : (parede || piso) ? TE : AR;
  }
  for (let y = base + 1; y < base + alt; y++) {
    const fase = (y - base) % 4, ex = fase === 1 ? -1 : fase === 2 ? 0 : 1;
    m[I(cx + ex, y, cz - 1)] = TE;
    if ((y - base) % 4 === 0) m[I(cx + ex, y, cz - 1)] = AR;
  }
  for (let y = base + 4; y < base + alt; y += 4) { m[I(cx, y, cz - 1)] = AR; m[I(cx + 1, y, cz - 1)] = AR; }
  const topo = base + alt;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++)
    if ((Math.abs(dx) === 2 || Math.abs(dz) === 2) && (dx + dz) % 2 === 0) m[I(cx + dx, topo + 1, cz + dz)] = TE;
  m[I(cx, topo + 1, cz)] = B.PEDESTAL;
  m[I(cx - 1, base + 1, cz + 1)] = B.CRISTAL_ORIGEM;
  m[I(cx + 1, base + 1, cz + 1)] = B.BAU_ORIGEM;
  if (alt > 8) m[I(cx - 1, base + 5, cz + 1)] = r.bool() ? B.BAU_ORIGEM : B.CRISTAL_ORIGEM;
}
