// =====================================================================
//  worker.js — o servidor do MineStrapt NA INTERNET, de graça, com https:
//  Cloudflare Workers + Durable Objects (um "objeto" que guarda o mundo e
//  segura os WebSockets de todo mundo). O site (pasta "publico") também
//  fica no Cloudflare. O "cérebro" é o mesmo do servidor.js: servidor/sala.js
// =====================================================================
import { DurableObject } from 'cloudflare:workers';
import { Sala, estadoNovo } from './servidor/sala.js';

export class SalaMineStrapt extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.conexoes = new Map();          // WebSocket -> conexão da Sala
    ctx.blockConcurrencyWhile(async () => {
      const meta = await ctx.storage.get('meta');
      let e;
      if (!meta) e = estadoNovo();
      else {
        e = { ...meta, mudancas: { 0: {}, 1: {}, 2: {} }, recipientes: {}, jogadores: {} };
        for (const [k, v] of await ctx.storage.list({ prefix: 'p:' })) { const [, d, kp] = k.split(':'); e.mudancas[d][kp] = v; }
        for (const [k, v] of await ctx.storage.list({ prefix: 'r:' })) e.recipientes[k.slice(2)] = v;
        for (const [k, v] of await ctx.storage.list({ prefix: 'j:' })) e.jogadores[k.slice(2)] = v;
      }
      this.sala = new Sala(e);
      if (!meta) { this.sala.sujos.meta = true; await this.salvar(); }
      // quem já estava conectado (o objeto pode ter "dormido" e acordado)
      for (const ws of ctx.getWebSockets()) {
        const a = ws.deserializeAttachment();
        const c = this.conexao(ws);
        if (a && a.id) {
          Object.assign(c, a);
          this.sala.conexoes.set(c.id, c);
          this.sala.proxId = Math.max(this.sala.proxId, c.id + 1);
        }
      }
    });
  }
  conexao(ws) {
    let c = this.conexoes.get(ws);
    if (!c) {
      c = { enviarTexto: s => { try { ws.send(s); } catch { } }, fechar: () => { try { ws.close(1000, 'tchau'); } catch { } } };
      this.conexoes.set(ws, c);
      this.sala.entrou(c);
    }
    return c;
  }
  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Use WebSocket', { status: 426 });
    const par = new WebSocketPair();
    this.ctx.acceptWebSocket(par[1]);
    this.conexao(par[1]);
    return new Response(null, { status: 101, webSocket: par[0] });
  }
  async webSocketMessage(ws, msg) {
    const c = this.conexao(ws);
    const tinhaId = c.id;
    this.sala.mensagem(c, typeof msg === 'string' ? msg : new TextDecoder().decode(msg));
    if (!tinhaId && c.id) ws.serializeAttachment({ id: c.id, nome: c.nome, skin: c.skin, x: c.x, y: c.y, z: c.z, dim: c.dim });
    this.agendarSalvar();
  }
  async webSocketClose(ws) { this.fechou(ws); }
  async webSocketError(ws) { this.fechou(ws); }
  fechou(ws) {
    const c = this.conexoes.get(ws);
    if (c) { this.sala.saiu(c); this.conexoes.delete(ws); }
    this.salvar();
  }
  agendarSalvar() {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.salvar(); }, 10000);
  }
  async salvar() {
    const s = this.sala.pegarSujos(), e = this.sala.e, st = this.ctx.storage;
    const gravar = {}, apagar = [];
    for (const k of s.pedacos) { const [d, kp] = k.split(':'); gravar['p:' + d + ':' + kp] = e.mudancas[d][kp]; }
    for (const k of s.rec) { if (e.recipientes[k]) gravar['r:' + k] = e.recipientes[k]; else apagar.push('r:' + k); }
    for (const k of s.jog) gravar['j:' + k] = e.jogadores[k];
    if (s.meta || s.pedacos.size || s.rec.size || s.jog.size) {
      this.sala.limparItensVelhos();
      gravar.meta = { seed: e.seed, tempo: this.sala.tempoAgora(), tempoMs: Date.now(), ciclo: e.ciclo, pvp: e.pvp, itens: e.itens, proxItem: e.proxItem };
    }
    const chaves = Object.keys(gravar);
    for (let i = 0; i < chaves.length; i += 100) {
      const lote = {};
      for (const k of chaves.slice(i, i + 100)) lote[k] = gravar[k];
      await st.put(lote);
    }
    if (apagar.length) await st.delete(apagar);
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') return env.SALA.get(env.SALA.idFromName('mundo')).fetch(req);
    return env.ASSETS.fetch(req);
  },
};
