// =====================================================================
//  sala.js — o "cérebro" do servidor (igual nos dois jeitos de ligar:
//  no seu computador com o Node e na internet com o Cloudflare).
//  Ele guarda: os blocos mudados, baús e fornalhas, itens no chão,
//  a hora do dia e as coisas de cada jogador (pelo nome).
//  As criaturas ficam com cada jogador (igual ao MineStrapt em Java).
// =====================================================================
const MAX_JOGADORES = 20;
const DURACAO_DIA = 600;          // segundos (10 minutos)
const VIDA_ITEM = 300;            // itens no chão somem em 5 minutos
const MAX_ID = 200, MY = 64;

const num = v => (typeof v === 'number' && Number.isFinite(v)) ? v : 0;
const int = v => Math.floor(num(v));

export function estadoNovo() {
  return {
    seed: Math.floor(Math.random() * 2147483647),
    tempo: 0.04, tempoMs: Date.now(), ciclo: true, pvp: true,
    mudancas: { 0: {}, 1: {}, 2: {} },        // dim -> "cx,cz" -> "x,y,z" -> bloco
    recipientes: {},                          // "dim:x,y,z" -> recipiente
    itens: {}, proxItem: 1,
    jogadores: {},                            // nome minúsculo -> dados salvos
  };
}

export class Sala {
  // salvar(sujos) é chamado de tempos em tempos com o que mudou
  constructor(estado) {
    this.e = estado;
    for (const d of [0, 1, 2]) if (!this.e.mudancas[d]) this.e.mudancas[d] = {};
    this.conexoes = new Map();     // id -> conexão { id, nome, enviar(obj), fechar(), x, y, z, dim, skin, dormindo }
    this.proxId = 1;
    this.sujos = { meta: false, pedacos: new Set(), rec: new Set(), jog: new Set() };
  }
  // ---------- hora do dia ----------
  tempoAgora() {
    const e = this.e;
    if (!e.ciclo) return e.tempo;
    return (e.tempo + (Date.now() - e.tempoMs) / 1000 / DURACAO_DIA) % 1;
  }
  mudarTempo(v) { this.e.tempo = ((v % 1) + 1) % 1; this.e.tempoMs = Date.now(); this.sujos.meta = true; }

  paraTodos(obj, menos) { const s = JSON.stringify(obj); for (const c of this.conexoes.values()) if (c !== menos) c.enviarTexto(s); }
  enviar(c, obj) { c.enviarTexto(JSON.stringify(obj)); }
  avisoChat(txt, cor) { this.paraTodos({ t: 'chat', txt, cor }); }

  // ---------- entrar e sair ----------
  entrou(c) { c.id = 0; }      // ainda não disse "ola"
  saiu(c) {
    if (!c.id || !this.conexoes.has(c.id)) return;
    this.conexoes.delete(c.id);
    this.paraTodos({ t: 'saiu', id: c.id });
    this.avisoChat(c.nome + ' saiu do jogo.', '#ffff96');
    this.verificarSono();
  }

  // ---------- as mensagens ----------
  mensagem(c, texto) {
    if (texto.length > 200000) return;
    let m;
    try { m = JSON.parse(texto); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (!c.id) { if (m.t === 'ola') this.ola(c, m); else c.fechar(); return; }
    const f = this['m_' + m.t];
    if (f) f.call(this, c, m);
  }
  ola(c, m) {
    if (this.conexoes.size >= MAX_JOGADORES) { this.enviar(c, { t: 'erro', txt: 'O servidor está cheio!' }); c.fechar(); return; }
    let nome = String(m.nome || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16) || 'Jogador';
    while ([...this.conexoes.values()].some(o => o.nome.toLowerCase() === nome.toLowerCase())) nome = (nome.slice(0, 13) + Math.floor(Math.random() * 100));
    c.nome = nome; c.id = this.proxId++;
    c.skin = this.skinValida(m.skin);
    c.x = 0; c.y = 0; c.z = 0; c.dim = 0; c.yaw = 0; c.dormindo = false;
    const eu = this.e.jogadores[nome.toLowerCase()] || null;
    if (eu) { c.x = num(eu.x); c.y = num(eu.y); c.z = num(eu.z); c.dim = int(eu.dim); }
    // os blocos mudados de cada dimensão, num formato simples: "x,y,z" -> bloco
    const mud = {};
    for (const d of [0, 1, 2]) { mud[d] = {}; for (const p of Object.values(this.e.mudancas[d])) Object.assign(mud[d], p); }
    this.limparItensVelhos();
    this.enviar(c, {
      t: 'bemvindo', id: c.id, nome, seed: this.e.seed, tempo: this.tempoAgora(), ciclo: this.e.ciclo, pvp: this.e.pvp,
      mudancas: mud, itens: Object.values(this.e.itens), eu,
      jogadores: [...this.conexoes.values()].map(o => ({ id: o.id, nome: o.nome, x: o.x, y: o.y, z: o.z, yaw: o.yaw, dim: o.dim, skin: o.skin })),
    });
    this.conexoes.set(c.id, c);
    this.paraTodos({ t: 'entrou', j: { id: c.id, nome, x: c.x, y: c.y, z: c.z, yaw: 0, dim: c.dim, skin: c.skin } }, c);
    this.avisoChat(nome + ' entrou no jogo!', '#ffff96');
  }
  skinValida(s) {
    s = String(s || 'p:0');
    if (/^p:\d$/.test(s)) return s;
    if (s.startsWith('data:image/png;base64,') && s.length < 60000) return s;
    return 'p:0';
  }
  m_pos(c, m) {
    c.x = num(m.x); c.y = num(m.y); c.z = num(m.z); c.yaw = num(m.yaw); c.dim = int(m.dim);
    this.paraTodos({ t: 'pos', id: c.id, x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: num(m.pitch), dim: c.dim,
      naMao: int(m.naMao), off: int(m.off), pernas: num(m.pernas), soco: m.soco ? 1 : 0, f: int(m.f) }, c);
  }
  m_bloco(c, m) {
    const dim = int(m.dim), x = int(m.x), y = int(m.y), z = int(m.z), b = int(m.b);
    if (dim < 0 || dim > 2 || y < 0 || y >= MY || b < 0 || b >= 100) return;
    if (Math.hypot(x + 0.5 - c.x, z + 0.5 - c.z) > 40) return;      // longe demais: trapaça (ou bug)
    const cx = Math.floor(x / 16), cz = Math.floor(z / 16), kp = cx + ',' + cz;
    const pedacos = this.e.mudancas[dim];
    if (!pedacos[kp]) pedacos[kp] = {};
    pedacos[kp][x + ',' + y + ',' + z] = b;
    this.sujos.pedacos.add(dim + ':' + kp);
    this.paraTodos({ t: 'bloco', dim, x, y, z, b }, c);
  }
  m_chat(c, m) {
    const txt = String(m.txt || '').slice(0, 200).trim();
    if (!txt) return;
    if (m.sistema) this.avisoChat(txt, '#ffdc78');
    else this.paraTodos({ t: 'chat', nome: c.nome, txt });
  }
  m_online(c) { this.enviar(c, { t: 'chat', txt: 'Online (' + this.conexoes.size + '): ' + [...this.conexoes.values()].map(o => o.nome).join(', '), cor: '#c8e6ff' }); }
  m_nome(c, m) {
    const nome = String(m.nome || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16);
    if (!nome || [...this.conexoes.values()].some(o => o !== c && o.nome.toLowerCase() === nome.toLowerCase())) return;
    this.avisoChat(c.nome + ' agora se chama ' + nome, '#ffff96');
    c.nome = nome;
    this.paraTodos({ t: 'nome', id: c.id, nome }, c);
  }
  m_skin(c, m) { c.skin = this.skinValida(m.skin); this.paraTodos({ t: 'skin', id: c.id, skin: c.skin }, c); }
  m_morte(c, m) { this.avisoChat(String(m.msg || c.nome + ' desligou.').slice(0, 200), '#ff9696'); }
  m_salvar(c, m) {
    const d = m.d || {};
    const ok = Array.isArray(d.inv) && d.inv.length === 37;
    if (!ok) return;
    const limpa = a => a.slice(0, 37).map(v => int(v));
    this.e.jogadores[c.nome.toLowerCase()] = {
      x: num(d.x), y: num(d.y), z: num(d.z), dim: Math.max(0, Math.min(2, int(d.dim))), yaw: num(d.yaw),
      inv: limpa(d.inv).map(v => v >= 0 && v < MAX_ID ? v : 0), qt: limpa(d.qt).map(v => Math.max(0, Math.min(64, v))),
      dur: limpa(d.dur), ench: limpa(d.ench), vida: num(d.vida), energia: num(d.energia), xpNivel: int(d.xpNivel), xpPontos: int(d.xpPontos),
      modo: Math.max(0, Math.min(3, int(d.modo))), temCama: !!d.temCama, camaX: int(d.camaX), camaY: int(d.camaY), camaZ: int(d.camaZ), dragao: !!d.dragao,
    };
    this.sujos.jog.add(c.nome.toLowerCase());
  }
  // ---------- hora, ciclo e camas ----------
  m_hora(c, m) { this.mudarTempo(num(m.v)); this.paraTodos({ t: 'hora', v: this.tempoAgora(), ciclo: this.e.ciclo }); this.avisoChat(c.nome + ' mudou a hora.', '#ffff96'); }
  m_ciclo(c, m) { this.e.tempo = this.tempoAgora(); this.e.tempoMs = Date.now(); this.e.ciclo = !!m.v; this.sujos.meta = true; this.paraTodos({ t: 'hora', v: this.e.tempo, ciclo: this.e.ciclo }); }
  m_dormir(c, m) { c.dormindo = !!m.v; this.verificarSono(); }
  verificarSono() {
    const todos = [...this.conexoes.values()];
    if (!todos.length || !todos.every(o => o.dormindo)) return;
    clearTimeout(this.timerSono);
    this.timerSono = setTimeout(() => {
      if (![...this.conexoes.values()].every(o => o.dormindo)) return;
      this.mudarTempo(0.02);
      for (const o of this.conexoes.values()) o.dormindo = false;
      this.paraTodos({ t: 'acordar', v: this.e.tempo });
    }, 2600);
  }
  m_pvp(c, m) {
    const dono = [...this.conexoes.values()].sort((a, b) => a.id - b.id)[0];
    if (dono !== c) { this.enviar(c, { t: 'chat', txt: 'Só quem está há mais tempo no servidor (' + dono.nome + ') pode mudar o PvP.', cor: '#ff9696' }); return; }
    this.e.pvp = !!m.v; this.sujos.meta = true;
    this.paraTodos({ t: 'pvp', v: this.e.pvp });
  }
  m_ataque(c, m) {
    if (!this.e.pvp) return;
    const alvo = this.conexoes.get(int(m.alvo));
    if (!alvo || alvo.dim !== c.dim || Math.hypot(alvo.x - c.x, alvo.z - c.z) > 7) return;
    this.enviar(alvo, { t: 'golpe', de: c.id, deNome: c.nome, dano: Math.min(60, num(m.dano)), kx: num(m.kx), ky: num(m.ky), kz: num(m.kz), machado: !!m.machado, fogo: Math.min(20, num(m.fogo)) });
  }
  m_carga(c, m) { this.paraTodos({ t: 'carga', x: num(m.x), y: num(m.y), z: num(m.z), vx: num(m.vx), vy: num(m.vy), vz: num(m.vz), dim: int(m.dim) }, c); }

  // ---------- itens no chão ----------
  criarItem(it) {
    const item = { id: this.e.proxItem++, item: int(it.item), qt: Math.max(1, Math.min(64 * 36, int(it.qt))), dur: int(it.dur), ench: int(it.ench),
      dim: int(it.dim), x: num(it.x), y: num(it.y), z: num(it.z), vx: num(it.vx), vy: num(it.vy), vz: num(it.vz), espera: num(it.espera), nasceu: Date.now() };
    if (item.item <= 0 || item.item >= MAX_ID) return;
    this.e.itens[item.id] = item;
    this.sujos.meta = true;
    this.paraTodos({ t: 'item', item });
  }
  m_soltar(c, m) { this.criarItem(m); }
  m_pegar(c, m) {
    const id = int(m.id), it = this.e.itens[id];
    if (!it) { this.enviar(c, { t: 'item_falhou', id }); return; }
    delete this.e.itens[id];
    this.sujos.meta = true;
    this.paraTodos({ t: 'item_pego', id, por: c.id });
  }
  limparItensVelhos() {
    const agora = Date.now();
    for (const [k, it] of Object.entries(this.e.itens)) if (agora - (it.nasceu || 0) > VIDA_ITEM * 1000) delete this.e.itens[k];
  }

  // ---------- baús e fornalhas ----------
  recValido(r) {
    if (!r || !Array.isArray(r.s) || (r.s.length !== 27 && r.s.length !== 3)) return null;
    return { tipo: r.s.length === 3 ? 'fornalha' : 'bau', s: r.s.map(e => {
      const id = int(e?.[0]), q = int(e?.[1]);
      return id > 0 && id < MAX_ID && q > 0 && q <= 64 ? [id, q, int(e[2]), int(e[3])] : [0, 0, 0, 0];
    }), queima: num(r.queima), queimaMax: num(r.queimaMax), prog: num(r.prog), ms: Date.now() - Math.max(0, Math.min(3600000, num(r.idade))) };
  }
  m_rec_abrir(c, m) {
    const k = int(m.dim) + ':' + int(m.x) + ',' + int(m.y) + ',' + int(m.z);
    let r = this.e.recipientes[k];
    if (!r) { r = this.recValido({ ...m.sugestao, idade: 0 }); if (!r) return; this.e.recipientes[k] = r; this.sujos.rec.add(k); }
    this.enviar(c, { t: 'rec', dim: int(m.dim), x: int(m.x), y: int(m.y), z: int(m.z), r: { ...r, idade: Date.now() - r.ms } });
  }
  m_rec(c, m) {
    const k = int(m.dim) + ':' + int(m.x) + ',' + int(m.y) + ',' + int(m.z);
    const r = this.recValido(m.r);
    if (!r) return;
    this.e.recipientes[k] = r; this.sujos.rec.add(k);
    // quem está com o mesmo baú aberto vê a mudança
    this.paraTodos({ t: 'rec', dim: int(m.dim), x: int(m.x), y: int(m.y), z: int(m.z), r: { ...r, idade: Date.now() - r.ms } }, c);
  }
  m_rec_quebrar(c, m) {
    const dim = int(m.dim), x = int(m.x), y = int(m.y), z = int(m.z), k = dim + ':' + x + ',' + y + ',' + z;
    let r = this.e.recipientes[k];
    delete this.e.recipientes[k]; this.sujos.rec.add(k);
    if (!m.quebrou) return;
    if (!r && m.saque) r = this.recValido({ ...m.saque, idade: 0 });
    if (!r) return;
    for (const e of r.s) if (e[0] && e[1] > 0)
      this.criarItem({ item: e[0], qt: e[1], dur: e[2], ench: e[3], dim, x: x + 0.5 + (Math.random() - 0.5) * 0.4, y: y + 0.5, z: z + 0.5 + (Math.random() - 0.5) * 0.4,
        vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 2, espera: 0.5 });
  }

  // ---------- o que precisa ser salvo ----------
  pegarSujos() {
    const s = this.sujos;
    this.sujos = { meta: false, pedacos: new Set(), rec: new Set(), jog: new Set() };
    return s;
  }
}
