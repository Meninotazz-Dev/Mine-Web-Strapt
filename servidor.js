// =====================================================================
//  servidor.js — o servidor do MineStrapt no SEU computador (Node.js)
//  Rode com:   node servidor.js          (porta 8080)
//         ou:  node servidor.js 3000     (outra porta)
//  Ele entrega o jogo (pasta "publico") e conversa com os navegadores por
//  WebSocket. O WebSocket foi escrito na mão: não precisa de "npm install".
// =====================================================================
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Sala, estadoNovo } from './servidor/sala.js';

const PASTA = path.dirname(fileURLToPath(import.meta.url));
const PUBLICO = path.join(PASTA, 'publico');
const ARQ_MUNDO = path.join(PASTA, 'mundo.json');
const PORTA = Number(process.env.PORT || process.argv[2] || 8080);

// ------------------------------- o mundo -------------------------------
let estado;
try {
  estado = JSON.parse(fs.readFileSync(ARQ_MUNDO, 'utf8'));
  console.log('Mundo carregado (semente ' + estado.seed + ').');
} catch {
  estado = estadoNovo();
  console.log('Criando um mundo novo, semente ' + estado.seed);
}
const sala = new Sala(estado);
let mudou = true;
function salvar(forcar) {
  const s = sala.pegarSujos();
  if (!forcar && !s.meta && !s.pedacos.size && !s.rec.size && !s.jog.size && !mudou) return;
  mudou = false;
  estado.tempo = sala.tempoAgora(); estado.tempoMs = Date.now();
  fs.writeFileSync(ARQ_MUNDO + '.tmp', JSON.stringify(estado));
  fs.renameSync(ARQ_MUNDO + '.tmp', ARQ_MUNDO);
}
setInterval(() => salvar(false), 15000);

// ------------------------------ site (HTTP) ------------------------------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const servidor = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/') url = '/index.html';
  const arquivo = path.normalize(path.join(PUBLICO, url));
  if (!arquivo.startsWith(PUBLICO + path.sep)) { res.writeHead(403); return res.end('Proibido'); }
  fs.readFile(arquivo, (erro, dados) => {
    if (erro) { res.writeHead(404); return res.end('Não achei: ' + url); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arquivo)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(dados);
  });
});

// ------------------------------- WebSocket -------------------------------
servidor.on('upgrade', (req, socket) => {
  const chave = req.headers['sec-websocket-key'];
  if (req.url.split('?')[0] !== '/ws' || !chave) return socket.destroy();
  // o "aperto de mão": uma conta com SHA-1 que prova que somos um servidor WebSocket
  const aceite = crypto.createHash('sha1').update(chave + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + aceite + '\r\n\r\n');
  socket.setNoDelay(true);
  const c = {
    buf: Buffer.alloc(0), pedacos: [], fechado: false,
    enviarTexto: s => enviarFrame(c, 0x81, Buffer.from(s)),
    fechar: () => fechar(c),
    socket,
  };
  sala.entrou(c);
  socket.on('data', d => { c.buf = Buffer.concat([c.buf, d]); try { lerFrames(c); } catch { fechar(c); } });
  socket.on('close', () => fechar(c));
  socket.on('error', () => fechar(c));
});
// cada mensagem vem num "frame": um cabeçalho pequeno + os dados
function lerFrames(c) {
  for (;;) {
    const b = c.buf;
    if (b.length < 2) return;
    const fim = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, mascara = (b[1] & 0x80) !== 0;
    let tam = b[1] & 0x7f, pos = 2;
    if (tam === 126) { if (b.length < 4) return; tam = b.readUInt16BE(2); pos = 4; }
    else if (tam === 127) { if (b.length < 10) return; tam = Number(b.readBigUInt64BE(2)); pos = 10; }
    if (tam > 1 << 20) return fechar(c);
    let k = null;
    if (mascara) { if (b.length < pos + 4) return; k = b.subarray(pos, pos + 4); pos += 4; }
    if (b.length < pos + tam) return;
    const dados = Buffer.from(b.subarray(pos, pos + tam));
    if (k) for (let i = 0; i < dados.length; i++) dados[i] ^= k[i & 3];
    c.buf = b.subarray(pos + tam);
    if (op === 8) return fechar(c);
    if (op === 9) { enviarFrame(c, 0x8A, dados); continue; }
    if (op === 10) continue;
    if (op === 1 || op === 0) {
      c.pedacos.push(dados);
      if (fim) { const texto = Buffer.concat(c.pedacos).toString('utf8'); c.pedacos = []; sala.mensagem(c, texto); }
    }
  }
}
function enviarFrame(c, primeiro, dados) {
  if (c.fechado) return;
  let cab;
  if (dados.length < 126) cab = Buffer.from([primeiro, dados.length]);
  else if (dados.length < 65536) { cab = Buffer.alloc(4); cab[0] = primeiro; cab[1] = 126; cab.writeUInt16BE(dados.length, 2); }
  else { cab = Buffer.alloc(10); cab[0] = primeiro; cab[1] = 127; cab.writeBigUInt64BE(BigInt(dados.length), 2); }
  c.socket.write(Buffer.concat([cab, dados]));
}
function fechar(c) {
  if (c.fechado) return;
  c.fechado = true;
  try { c.socket.end(Buffer.from([0x88, 0])); } catch { }
  c.socket.destroy();
  const nome = c.nome;
  sala.saiu(c);
  if (nome) console.log(nome + ' saiu. (' + sala.conexoes.size + ' online)');
}
// mantém a conexão viva (alguns sites desligam conexões paradas)
setInterval(() => { for (const c of sala.conexoes.values()) enviarFrame(c, 0x89, Buffer.alloc(0)); }, 20000);
const olaOriginal = sala.ola.bind(sala);
sala.ola = (c, m) => { olaOriginal(c, m); if (c.id) console.log(c.nome + ' entrou. (' + sala.conexoes.size + ' online)'); };

// ------------------------------- ligar! -------------------------------
function meusIPs() {
  const lista = [];
  for (const [nome, ifs] of Object.entries(os.networkInterfaces())) for (const i of ifs || []) {
    if (i.family !== 'IPv4' || i.internal) continue;
    let nota = 0;
    const n = nome.toLowerCase();
    if (/virtual|vmware|vbox|hyper-v|vethernet|wsl|docker|loopback|radmin|zerotier|tailscale|hamachi/.test(n)) nota -= 100;
    if (/wi-?fi|wlan|ethernet|eth|en\d/.test(n)) nota += 20;
    if (i.address.startsWith('192.168.')) nota += 10;
    if (i.address.startsWith('192.168.56.')) nota -= 50;
    lista.push({ ip: i.address, nota });
  }
  return lista.sort((a, b) => b.nota - a.nota).map(x => x.ip);
}
servidor.listen(PORTA, () => {
  const ips = meusIPs();
  console.log('');
  console.log('=============================================');
  console.log('  MineStrapt Web ligado!');
  console.log(`  Neste computador:  http://localhost:${PORTA}`);
  if (ips.length) console.log(`  Amigos no Wi-Fi:   http://${ips[0]}:${PORTA}`);
  for (const ip of ips.slice(1)) console.log(`     (ou tente:      http://${ip}:${PORTA})`);
  console.log('  Para desligar: aperte Ctrl+C (o mundo é salvo).');
  console.log('=============================================');
  console.log('');
});
servidor.on('error', e => {
  if (e.code === 'EADDRINUSE') console.log(`A porta ${PORTA} já está em uso. Feche o outro servidor ou use outra porta: node servidor.js 8081`);
  else console.log('Erro: ' + e.message);
  process.exit(1);
});
function desligar() { salvar(true); console.log('Mundo salvo. Tchau!'); process.exit(0); }
process.on('SIGINT', desligar);
process.on('SIGTERM', desligar);
