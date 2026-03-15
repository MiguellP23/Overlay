const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 3000;
const UPLOADS_DIR = path.join(__dirname, 'public/uploads');

if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, uuidv4() + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|mp4|webm|mov/;
    const ok = allowed.test(path.extname(file.originalname).toLowerCase()) || allowed.test(file.mimetype);
    cb(null, ok);
  }
});

let canvasElements = [];

function broadcastAll(data) {
  const msg = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) client.send(msg);
  });
}

function broadcastExcept(data, excludeWs) {
  const msg = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN && client !== excludeWs) client.send(msg);
  });
}

wss.on('connection', (ws) => {
  console.log('Client connected, total:', wss.clients.size);
  ws.send(JSON.stringify({ type: 'init', elements: canvasElements }));

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      switch (msg.type) {
        case 'add_element':
          canvasElements.push(msg.element);
          broadcastExcept({ type: 'add_element', element: msg.element }, ws);
          break;
        case 'update_element':
          canvasElements = canvasElements.map(e =>
            e.id === msg.element.id ? { ...e, ...msg.element } : e
          );
          broadcastExcept({ type: 'update_element', element: msg.element }, ws);
          break;
        case 'delete_element':
          canvasElements = canvasElements.filter(e => e.id !== msg.id);
          broadcastAll({ type: 'delete_element', id: msg.id });
          break;
        case 'toggle_visibility': {
          const t = canvasElements.find(e => e.id === msg.id);
          if (t) { t.hidden = !t.hidden; broadcastAll({ type: 'toggle_visibility', id: msg.id, hidden: t.hidden }); }
          break;
        }
        // media_control: relay play/pause/volume to canvas clients
        case 'media_control':
          broadcastExcept({ type: 'media_control', id: msg.id, action: msg.action, value: msg.value }, ws);
          break;
        case 'clear_all':
          canvasElements = [];
          broadcastAll({ type: 'clear_all' });
          break;
        case 'bring_to_front': {
          const el = canvasElements.find(e => e.id === msg.id);
          if (el) { canvasElements = [...canvasElements.filter(e => e.id !== msg.id), el]; broadcastAll({ type: 'reorder', elements: canvasElements.map(e => e.id) }); }
          break;
        }
        case 'send_to_back': {
          const el = canvasElements.find(e => e.id === msg.id);
          if (el) { canvasElements = [el, ...canvasElements.filter(e => e.id !== msg.id)]; broadcastAll({ type: 'reorder', elements: canvasElements.map(e => e.id) }); }
          break;
        }
      }
    } catch (e) { console.error('WS error:', e); }
  });

  ws.on('close', () => console.log('Client disconnected, total:', wss.clients.size));
});

app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' });
  res.json({ url: `/uploads/${req.file.filename}`, filename: req.file.filename, originalName: req.file.originalname, mimetype: req.file.mimetype });
});

app.delete('/upload/:filename', (req, res) => {
  const fp = path.join(UPLOADS_DIR, path.basename(req.params.filename));
  if (fs.existsSync(fp)) { fs.unlinkSync(fp); res.json({ ok: true }); }
  else res.status(404).json({ error: 'Not found' });
});

app.use('/uploads', express.static(UPLOADS_DIR));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => res.redirect('/panel'));
app.get('/panel', (req, res) => res.sendFile(path.join(__dirname, 'public/panel/index.html')));
app.get('/canvas', (req, res) => res.sendFile(path.join(__dirname, 'public/canvas/index.html')));

server.listen(PORT, () => {
  console.log(`\n⚡ StreamOverlay listo!`);
  console.log(`📺 Panel de Mods:  http://localhost:${PORT}/panel`);
  console.log(`🎯 Lienzo (TikTok): http://localhost:${PORT}/canvas\n`);
});
