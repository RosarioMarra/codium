// Modalità aula: il PC del docente serve l'app e fa da relay per le sessioni live
// sulla rete locale. Nessun database: i documenti condivisi restano solo in memoria.
//
//   npm run aula            (compila e avvia)
//   PORT=8080 npm run aula  (porta diversa)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import QRCode from 'qrcode';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT) || 5173;

if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error('Cartella dist/ non trovata: esegui prima "npm run build" (oppure usa "npm run aula").');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.zip': 'application/zip', '.ttf': 'font/ttf',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      // interfacce virtuali in fondo
      const virtual = /vEthernet|VirtualBox|VMware|docker|br-|veth|utun|tailscale|zerotier/i.test(name);
      out.push({ ip: a.address, virtual });
    }
  }
  return out.sort((a, b) => Number(a.virtual) - Number(b.virtual)).map((a) => a.ip);
}

const urls = () => lanAddresses().map((ip) => `http://${ip}:${PORT}/`);

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/aula.json') {
    res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ aula: true, urls: urls(), port: PORT }));
    return;
  }
  let file = path.normalize(path.join(root, decodeURIComponent(url.pathname)));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  fs.createReadStream(file).pipe(res);
});


// ---------- relay Yjs (protocollo y-websocket), solo in memoria ----------
const MSG_SYNC = 0;
const MSG_AWARENESS = 1;
const docs = new Map();

function getDoc(name) {
  let d = docs.get(name);
  if (d) return d;
  const doc = new Y.Doc({ gc: true });
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null);
  const conns = new Map(); // ws -> Set<clientID> controllati
  d = { doc, awareness, conns };
  doc.on('update', (update) => {
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, MSG_SYNC);
    syncProtocol.writeUpdate(enc, update);
    const msg = encoding.toUint8Array(enc);
    conns.forEach((_, c) => send(d, c, msg));
  });
  awareness.on('update', ({ added, updated, removed }, origin) => {
    const changed = added.concat(updated, removed);
    const ids = conns.get(origin);
    if (ids) {
      added.forEach((id) => ids.add(id));
      removed.forEach((id) => ids.delete(id));
    }
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, MSG_AWARENESS);
    encoding.writeVarUint8Array(enc, awarenessProtocol.encodeAwarenessUpdate(awareness, changed));
    const msg = encoding.toUint8Array(enc);
    conns.forEach((_, c) => send(d, c, msg));
  });
  docs.set(name, d);
  return d;
}

function send(d, ws, msg) {
  if (ws.readyState > 1) return close(d, ws);
  try {
    ws.send(msg, (err) => err && close(d, ws));
  } catch {
    close(d, ws);
  }
}

function close(d, ws) {
  const ids = d.conns.get(ws);
  if (!ids) return;
  d.conns.delete(ws);
  awarenessProtocol.removeAwarenessStates(d.awareness, [...ids], null);
  try { ws.close(); } catch { /* già chiuso */ }
}

function setupConnection(ws, name) {
  const d = getDoc(name);
  ws.binaryType = 'arraybuffer';
  d.conns.set(ws, new Set());
  ws.on('message', (data) => {
    try {
      const dec = decoding.createDecoder(new Uint8Array(data));
      const enc = encoding.createEncoder();
      const type = decoding.readVarUint(dec);
      if (type === MSG_SYNC) {
        encoding.writeVarUint(enc, MSG_SYNC);
        syncProtocol.readSyncMessage(dec, enc, d.doc, ws);
        if (encoding.length(enc) > 1) send(d, ws, encoding.toUint8Array(enc));
      } else if (type === MSG_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(d.awareness, decoding.readVarUint8Array(dec), ws);
      }
    } catch (e) {
      console.error('Messaggio non valido:', e.message);
    }
  });
  // ping per rilevare i PC scollegati
  let alive = true;
  ws.on('pong', () => { alive = true; });
  const ping = setInterval(() => {
    if (!alive) { clearInterval(ping); return close(d, ws); }
    alive = false;
    try { ws.ping(); } catch { clearInterval(ping); close(d, ws); }
  }, 30000);
  ws.on('close', () => { clearInterval(ping); close(d, ws); });
  // passo 1 della sincronizzazione + stati di presenza
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, MSG_SYNC);
  syncProtocol.writeSyncStep1(enc, d.doc);
  send(d, ws, encoding.toUint8Array(enc));
  const states = d.awareness.getStates();
  if (states.size) {
    const e2 = encoding.createEncoder();
    encoding.writeVarUint(e2, MSG_AWARENESS);
    encoding.writeVarUint8Array(e2, awarenessProtocol.encodeAwarenessUpdate(d.awareness, [...states.keys()]));
    send(d, ws, encoding.toUint8Array(e2));
  }
}

const wss = new WebSocketServer({ noServer: true });
const rooms = new Map();
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (!url.pathname.startsWith('/ws/')) return socket.destroy();
  const docName = decodeURIComponent(url.pathname.slice(4));
  wss.handleUpgrade(req, socket, head, (ws) => {
    rooms.set(docName, (rooms.get(docName) ?? 0) + 1);
    log(`+ connessione alla stanza ${docName.replace(/^codium-/, '')} (${rooms.get(docName)} collegati)`);
    ws.on('close', () => {
      rooms.set(docName, rooms.get(docName) - 1);
      log(`- disconnessione dalla stanza ${docName.replace(/^codium-/, '')} (${rooms.get(docName)} collegati)`);
    });
    setupConnection(ws, docName);
  });
});

const log = (s) => console.log(`[${new Date().toLocaleTimeString('it-IT')}] ${s}`);

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`La porta ${PORT} è già in uso. Prova: PORT=8080 npm run aula`);
  else console.error(e);
  process.exit(1);
});

server.listen(PORT, '0.0.0.0', async () => {
  const list = urls();
  console.log('\n  Codium · modalità aula\n');
  console.log(`  Sul tuo PC:      http://localhost:${PORT}/`);
  if (!list.length) console.log('  Nessuna rete trovata: collega il PC al Wi-Fi o all’hotspot.');
  list.forEach((u, i) => console.log(`  ${i === 0 ? 'Per gli studenti:' : '                 '} ${u}`));
  if (list[0]) {
    console.log('\n  Gli studenti possono inquadrare questo QR code:\n');
    console.log(await QRCode.toString(list[0], { type: 'terminal', small: true }));
  }
  console.log('  Apri l’indirizzo, crea o apri un progetto e premi "Avvia lezione".');
  console.log('  Se il sistema chiede il permesso del firewall, consenti le reti private.');
  console.log('  Per fermare il server: Ctrl+C\n');
});
