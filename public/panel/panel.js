// ─── CONFIG ───────────────────────────────────────────────
const CW = 1920, CH = 1080;
const PW = 960,  PH = 540;
const SC = PW / CW; // 0.5

// ─── STATE ────────────────────────────────────────────────
let elements   = {};
let selectedId = null;
let cropId     = null;
let cropState  = null; // Canva-style: { top, left, right, bottom, imgW, imgH, ... }

// ─── WEBSOCKET ────────────────────────────────────────────
let socket = null;

function wsSend(data) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(data));
  }
}

function connectWS() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(proto + '//' + location.host);

  socket.onopen = () => {
    document.getElementById('statusDot').className = 'status-dot ok';
    document.getElementById('statusText').textContent = 'Conectado';
  };
  socket.onclose = () => {
    document.getElementById('statusDot').className = 'status-dot err';
    document.getElementById('statusText').textContent = 'Desconectado';
    setTimeout(connectWS, 2000);
  };
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    switch (msg.type) {
      case 'init':
        elements = {};
        (msg.elements || []).forEach(el => { elements[el.id] = norm(el); });
        renderAll(); break;
      case 'add_element':
        elements[msg.element.id] = norm(msg.element); renderAll(); break;
      case 'update_element':
        if (elements[msg.element.id]) { Object.assign(elements[msg.element.id], norm(msg.element)); renderAll(); } break;
      case 'delete_element':
        delete elements[msg.id]; if (selectedId === msg.id) selectedId = null; renderAll(); break;
      case 'toggle_visibility':
        if (elements[msg.id]) { elements[msg.id].visible = !msg.hidden; renderAll(); } break;
      case 'clear_all':
        elements = {}; selectedId = null; renderAll(); break;
    }
  };
}

function norm(el) {
  return {
    ...el,
    visible:    el.visible    !== undefined ? el.visible    : !el.hidden,
    w:          el.w          !== undefined ? el.w          : el.width,
    h:          el.h          !== undefined ? el.h          : el.height,
    width:      el.width      !== undefined ? el.width      : el.w,
    height:     el.height     !== undefined ? el.height     : el.h,
    content:    el.content    !== undefined ? el.content    : el.text,
    text:       el.text       !== undefined ? el.text       : el.content,
    fontFamily: el.fontFamily !== undefined ? el.fontFamily : el.font,
    font:       el.font       !== undefined ? el.font       : el.fontFamily,
  };
}

// ─── RENDER ───────────────────────────────────────────────
function renderAll() { renderPreview(); renderSidebar(); renderProps(); }

function renderPreview() {
  const preview = document.getElementById('preview');
  preview.querySelectorAll('.ov-el').forEach(e => e.remove());
  Object.values(elements).forEach(el => preview.appendChild(buildPreviewEl(el)));
}

function buildPreviewEl(el) {
  const div = document.createElement('div');
  div.className = 'ov-el' + (el.id === selectedId ? ' sel' : '') + (!el.visible ? ' hid' : '');
  div.dataset.id = el.id;
  div.style.left   = (el.x * SC) + 'px';
  div.style.top    = (el.y * SC) + 'px';
  div.style.width  = (el.w * SC) + 'px';
  div.style.height = (el.h * SC) + 'px';
  div.style.zIndex = el.z || 1;

  if (el.type === 'text') {
    const span = document.createElement('div');
    span.className   = 'ov-text';
    span.textContent = el.content;
    span.style.fontSize   = (el.fontSize * SC) + 'px';
    span.style.color      = el.color || '#fff';
    span.style.fontFamily = el.fontFamily || 'Arial';
    span.style.fontWeight = el.bold ? '700' : '400';
    const op = (el.bgOpacity || 0) / 100;
    if (op > 0) {
      span.style.background   = hexRgba(el.bgColor || '#000', op);
      span.style.padding      = '4px 8px';
      span.style.borderRadius = '4px';
    }
    div.appendChild(span);

  } else if (el.type === 'image' || el.type === 'gif') {
    const img = document.createElement('img');
    img.className = 'ov-img';
    img.src = el.url;
    if (el.crop) {
      div.style.overflow = 'hidden';
      img.style.objectFit = 'none';
      img.style.width  = (el.crop.srcW * SC) + 'px';
      img.style.height = (el.crop.srcH * SC) + 'px';
      img.style.objectPosition = '-' + (el.crop.x * SC) + 'px -' + (el.crop.y * SC) + 'px';
    }
    div.appendChild(img);

  } else if (el.type === 'video') {
    const vid = document.createElement('video');
    vid.className = 'ov-vid';
    vid.src = el.url; vid.loop = true; vid.autoplay = true;
    vid.muted = (el.muted !== false); vid.volume = el.volume || 1;
    div.appendChild(vid);

    const vc = document.createElement('div');
    vc.className = 'vid-ctrl';

    // FIX: use wsSend, not socket.emit
    const playBtn = document.createElement('button');
    playBtn.className = 'vc'; playBtn.textContent = '▶';
    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      wsSend({ type: 'media_control', id: el.id, action: 'play' });
      vid.play();
    });

    const pauseBtn = document.createElement('button');
    pauseBtn.className = 'vc'; pauseBtn.textContent = '⏸';
    pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      wsSend({ type: 'media_control', id: el.id, action: 'pause' });
      vid.pause();
    });

    const muteBtn = document.createElement('button');
    muteBtn.className = 'vc'; muteBtn.textContent = '🔊';
    muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      el.muted = !el.muted; vid.muted = el.muted;
      muteBtn.textContent = el.muted ? '🔇' : '🔊';
      wsSend({ type: 'update_element', element: { id: el.id, muted: el.muted } });
    });

    const volSlider = document.createElement('input');
    volSlider.type = 'range'; volSlider.min = '0'; volSlider.max = '1'; volSlider.step = '0.05';
    volSlider.value = el.volume || 1;
    volSlider.style.cssText = 'width:55px;accent-color:var(--accent2);cursor:pointer';
    volSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      const v = parseFloat(volSlider.value);
      el.volume = v; vid.volume = v;
      wsSend({ type: 'media_control', id: el.id, action: 'volume', value: v });
    });

    vc.appendChild(playBtn); vc.appendChild(pauseBtn);
    vc.appendChild(muteBtn); vc.appendChild(volSlider);
    div.appendChild(vc);
  }

  // Resize handle — FIX: onUp now uses wsSend not socket.emit
  if (el.id === selectedId && el.visible !== false) {
    const rh = document.createElement('div');
    rh.className = 'resize-h';
    rh.addEventListener('mousedown', (e) => {
      e.preventDefault(); e.stopPropagation(); startResize(e, el.id);
    });
    div.appendChild(rh);
  }

  div.addEventListener('mousedown', (e) => {
    if (e.target.classList.contains('resize-h')) return;
    if (e.target.classList.contains('vc'))       return;
    if (e.target.tagName === 'INPUT')             return;
    e.preventDefault();
    selectEl(el.id);
    startDrag(e, el.id);
  });

  return div;
}

// ─── DRAG ─────────────────────────────────────────────────
function startDrag(e, id) {
  const el = elements[id]; if (!el) return;
  const ox = e.clientX - el.x * SC;
  const oy = e.clientY - el.y * SC;

  function onMove(ev) {
    el.x = Math.max(0, Math.min(CW - el.w, (ev.clientX - ox) / SC));
    el.y = Math.max(0, Math.min(CH - el.h, (ev.clientY - oy) / SC));
    const dom = document.querySelector('[data-id="' + id + '"]');
    if (dom) { dom.style.left = el.x * SC + 'px'; dom.style.top = el.y * SC + 'px'; }
  }
  function onUp() {
    wsSend({ type: 'update_element', element: { id, x: el.x, y: el.y } });
    renderProps();
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  }
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

// ─── RESIZE — FIXED ───────────────────────────────────────
function startResize(e, id) {
  const el = elements[id];
  const sx = e.clientX, sy = e.clientY;
  const sw = el.w, sh = el.h;

  function onMove(ev) {
    el.w = Math.max(30, sw + (ev.clientX - sx) / SC);
    el.h = Math.max(20, sh + (ev.clientY - sy) / SC);
    const dom = document.querySelector('[data-id="' + id + '"]');
    if (dom) { dom.style.width = el.w * SC + 'px'; dom.style.height = el.h * SC + 'px'; }
    renderProps();
  }
  function onUp() {
    // FIXED: was socket.emit() — now uses wsSend()
    wsSend({ type: 'update_element', element: { id, w: el.w, h: el.h, width: el.w, height: el.h } });
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  }
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

// ─── SIDEBAR ──────────────────────────────────────────────
function renderSidebar() {
  const list = document.getElementById('elList');
  const all  = Object.values(elements);
  document.getElementById('elCount').textContent = all.length;
  if (!all.length) { list.innerHTML = '<p class="empty-msg">Sin elementos todavia.</p>'; return; }

  list.innerHTML = '';
  const icons = { text: '✏️', image: '🖼', gif: '🎞', video: '🎥' };

  [...all].reverse().forEach(el => {
    const item = document.createElement('div');
    item.className = 'el-item' + (el.id === selectedId ? ' sel' : '') + (!el.visible ? ' hid' : '');

    const thumb = document.createElement('div'); thumb.className = 'el-thumb';
    if (el.type === 'image' || el.type === 'gif') {
      const i = document.createElement('img'); i.src = el.url; thumb.appendChild(i);
    } else if (el.type === 'video') {
      const v = document.createElement('video'); v.src = el.url; thumb.appendChild(v);
    } else { thumb.textContent = icons[el.type] || '?'; }

    const info = document.createElement('div'); info.className = 'el-info';
    info.innerHTML = '<div class="el-name">' + escHtml(el.name || el.type) + '</div><div class="el-type">' + el.type + '</div>';

    const btns = document.createElement('div'); btns.className = 'el-btns';
    const visBtn = document.createElement('button');
    visBtn.className = 'el-btn' + (el.visible ? ' vis-on' : '');
    visBtn.textContent = el.visible ? '👁' : '🙈'; visBtn.title = 'Mostrar/Ocultar';
    visBtn.addEventListener('click', ev => { ev.stopPropagation(); toggleVis(el.id); });
    const delBtn = document.createElement('button');
    delBtn.className = 'el-btn del-btn'; delBtn.textContent = '✕'; delBtn.title = 'Eliminar';
    delBtn.addEventListener('click', ev => { ev.stopPropagation(); deleteEl(el.id); });
    btns.appendChild(visBtn); btns.appendChild(delBtn);

    item.appendChild(thumb); item.appendChild(info); item.appendChild(btns);
    item.addEventListener('click', () => selectEl(el.id));
    list.appendChild(item);
  });
}

// ─── PROPERTIES ───────────────────────────────────────────
function renderProps() {
  const body = document.getElementById('propsBody');
  if (!selectedId || !elements[selectedId]) {
    body.innerHTML = '<div class="no-sel"><div style="font-size:2rem;margin-bottom:8px">🎛</div>Selecciona un elemento</div>';
    return;
  }
  const el = elements[selectedId];
  body.innerHTML = '';

  addSection(body, 'Posicion X / Y', () => {
    const row = mkEl('div', 'prop-row');
    row.appendChild(numInp(Math.round(el.x), v => updProp('x', v)));
    row.appendChild(numInp(Math.round(el.y), v => updProp('y', v)));
    return [row];
  });
  addSection(body, 'Tamano W / H', () => {
    const row = mkEl('div', 'prop-row');
    row.appendChild(numInp(Math.round(el.w), v => updProp('w', v)));
    row.appendChild(numInp(Math.round(el.h), v => updProp('h', v)));
    return [row];
  });
  addDiv(body);

  if (el.type === 'text') {
    addSection(body, 'Tamano fuente', () => {
      const inp = numInp(el.fontSize, v => updTextProp('fontSize', v));
      inp.setAttribute('min', '8'); inp.setAttribute('max', '400');
      const pills = mkEl('div', 'size-pills');
      [24, 36, 48, 64, 96, 128].forEach(s => {
        const p = mkEl('div', 'size-pill'); p.textContent = s;
        p.addEventListener('click', () => updTextProp('fontSize', s));
        pills.appendChild(p);
      });
      return [inp, pills];
    });
    addSection(body, 'Fuente', () => {
      const sel = document.createElement('select'); sel.className = 'input';
      ['Syne','Space Mono','Arial','Impact','Georgia','Comic Sans MS','Verdana'].forEach(f => {
        const opt = document.createElement('option'); opt.value = f; opt.textContent = f;
        if (el.fontFamily === f) opt.selected = true; sel.appendChild(opt);
      });
      sel.addEventListener('change', () => updTextProp('fontFamily', sel.value));
      return [sel];
    });
    addSection(body, 'Colores', () => {
      const row = mkEl('div', 'prop-row'); row.style.gap = '8px';
      row.appendChild(colInp(el.color || '#ffffff', v => updTextProp('color', v)));
      row.appendChild(lbl('Texto'));
      row.appendChild(colInp(el.bgColor || '#000000', v => updTextProp('bgColor', v)));
      row.appendChild(lbl('Fondo'));
      return [row];
    });
    addSection(body, 'Opacidad fondo', () => {
      const label = document.createElement('div'); label.style.cssText = 'font-size:11px;color:var(--muted)';
      label.textContent = (el.bgOpacity || 0) + '%';
      const sl = document.createElement('input'); sl.type = 'range'; sl.className = 'slider';
      sl.min = '0'; sl.max = '100'; sl.value = el.bgOpacity || 0;
      sl.addEventListener('input', () => { label.textContent = sl.value + '%'; updTextProp('bgOpacity', +sl.value); });
      return [sl, label];
    });
    addSection(body, 'Contenido', () => {
      const ta = document.createElement('textarea'); ta.className = 'input'; ta.rows = 3;
      ta.value = el.content; ta.style.resize = 'vertical';
      ta.addEventListener('change', () => updTextProp('content', ta.value));
      return [ta];
    });
  }

  if (el.type === 'image' || el.type === 'gif') {
    addSection(body, 'Recorte', () => {
      const btn = document.createElement('button'); btn.className = 'btn btn-sm';
      btn.textContent = el.crop ? '✂️ Editar recorte' : '✂️ Recortar';
      btn.addEventListener('click', () => openCrop(el.id));
      const items = [btn];
      if (el.crop) {
        const rm = document.createElement('button'); rm.className = 'btn btn-sm btn-danger';
        rm.textContent = '✕ Quitar recorte';
        rm.addEventListener('click', () => {
          el.crop = null;
          wsSend({ type: 'update_element', element: { id: el.id, crop: null } });
          renderAll();
        });
        items.push(rm);
      }
      return items;
    });
  }

  if (el.type === 'video') {
    addSection(body, 'Controles video', () => {
      const row = mkEl('div', 'prop-row');
      const pb = document.createElement('button'); pb.className = 'btn btn-sm'; pb.textContent = '▶ Play';
      pb.addEventListener('click', () => {
        wsSend({ type: 'media_control', id: el.id, action: 'play' });
        const vid = document.querySelector('[data-id="'+el.id+'"] video');
        if (vid) vid.play();
      });
      const pause = document.createElement('button'); pause.className = 'btn btn-sm'; pause.textContent = '⏸ Pausa';
      pause.addEventListener('click', () => {
        wsSend({ type: 'media_control', id: el.id, action: 'pause' });
        const vid = document.querySelector('[data-id="'+el.id+'"] video');
        if (vid) vid.pause();
      });
      row.appendChild(pb); row.appendChild(pause);
      return [row];
    });
    addSection(body, 'Volumen', () => {
      const label = document.createElement('div'); label.style.cssText = 'font-size:11px;color:var(--muted)';
      label.textContent = Math.round((el.volume || 1) * 100) + '%';
      const sl = document.createElement('input'); sl.type = 'range'; sl.className = 'slider';
      sl.min = '0'; sl.max = '1'; sl.step = '0.05'; sl.value = el.volume || 1;
      sl.addEventListener('input', () => {
        const v = parseFloat(sl.value); label.textContent = Math.round(v * 100) + '%'; el.volume = v;
        wsSend({ type: 'media_control', id: el.id, action: 'volume', value: v });
        const vid = document.querySelector('[data-id="'+el.id+'"] video');
        if (vid) vid.volume = v;
      });
      return [sl, label];
    });
  }

  addDiv(body);
  const delBtn = document.createElement('button'); delBtn.className = 'btn btn-danger';
  delBtn.textContent = '🗑 Eliminar elemento';
  delBtn.addEventListener('click', () => deleteEl(el.id));
  body.appendChild(delBtn);
}

function addSection(parent, title, fn) {
  const sec = mkEl('div', 'prop-section');
  const l = mkEl('div', 'prop-label'); l.textContent = title;
  sec.appendChild(l); fn().forEach(e => sec.appendChild(e)); parent.appendChild(sec);
}
function addDiv(p) { p.appendChild(mkEl('div', 'prop-divider')); }
function mkEl(tag, cls) { const e = document.createElement(tag); e.className = cls; return e; }
function numInp(val, onChange) {
  const i = document.createElement('input'); i.type = 'number'; i.className = 'input'; i.value = val;
  i.addEventListener('change', () => onChange(parseFloat(i.value))); return i;
}
function colInp(val, onChange) {
  const i = document.createElement('input'); i.type = 'color'; i.value = val;
  i.style.cssText = 'width:36px;height:30px;border-radius:5px;border:1px solid var(--border);cursor:pointer;padding:2px;background:var(--surface2)';
  i.addEventListener('input', () => onChange(i.value)); return i;
}
function lbl(txt) { const s = document.createElement('span'); s.style.cssText = 'font-size:11px;color:var(--muted)'; s.textContent = txt; return s; }

// ─── ELEMENT ACTIONS ──────────────────────────────────────
function selectEl(id) { selectedId = id; renderAll(); }

function toggleVis(id) {
  const el = elements[id]; if (!el) return;
  el.visible = !el.visible; el.hidden = !el.visible;
  wsSend({ type: 'toggle_visibility', id, hidden: !el.visible });
  renderAll();
}

function deleteEl(id) {
  if (!confirm('¿Eliminar este elemento?')) return;
  delete elements[id]; if (selectedId === id) selectedId = null;
  wsSend({ type: 'delete_element', id }); renderAll();
}

function updProp(prop, value) {
  if (!selectedId || !elements[selectedId]) return;
  const el = elements[selectedId]; el[prop] = value;
  if (prop === 'w') el.width = value; if (prop === 'h') el.height = value;
  wsSend({ type: 'update_element', element: { id: selectedId, [prop]: value } });
  renderPreview();
}

function updTextProp(prop, value) {
  if (!selectedId || !elements[selectedId]) return;
  const el = elements[selectedId]; el[prop] = value;
  if (prop === 'content') el.text = value;
  if (prop === 'fontFamily') el.font = value;
  wsSend({ type: 'update_element', element: { id: selectedId, [prop]: value } });
  renderPreview(); renderProps();
}

// ─── TEXT MODAL ───────────────────────────────────────────
function openTextModal() { document.getElementById('textModal').classList.remove('hidden'); document.getElementById('txtContent').focus(); }
function closeTextModal() { document.getElementById('textModal').classList.add('hidden'); }

function addText() {
  const content = document.getElementById('txtContent').value.trim();
  if (!content) { toast('Escribe algo primero'); return; }
  const fontSize   = parseInt(document.getElementById('txtSize').value) || 48;
  const color      = document.getElementById('txtColor').value;
  const bgColor    = document.getElementById('txtBgColor').value;
  const bgOpacity  = parseInt(document.getElementById('txtBgOp').value) || 0;
  const fontFamily = document.getElementById('txtFont').value;
  const w = Math.max(200, content.length * fontSize * 0.55);
  const h = fontSize * 1.6 + 16;
  const el = { id: uid(), type: 'text', name: content.slice(0, 24), text: content, content, fontSize, color, bgColor, bgOpacity, font: fontFamily, fontFamily, x: 80, y: 80, w, h, width: w, height: h, visible: true, hidden: false, z: Date.now() };
  elements[el.id] = el;
  wsSend({ type: 'add_element', element: el });
  selectedId = el.id; renderAll(); closeTextModal(); document.getElementById('txtContent').value = '';
}

// ─── UPLOAD ───────────────────────────────────────────────
async function uploadFile(input, type) {
  const file = input.files[0]; if (!file) return;
  toast('Subiendo archivo...');
  const fd = new FormData(); fd.append('file', file);
  try {
    const res = await fetch('/upload', { method: 'POST', body: fd });
    const data = await res.json();
    if (!data.url) throw new Error('No URL');
    const w = type === 'video' ? 640 : 400;
    const h = type === 'video' ? 360 : 300;
    const el = { id: uid(), type, name: file.name, url: data.url, filename: data.filename, x: 80, y: 80, w, h, width: w, height: h, visible: true, hidden: false, z: Date.now(), volume: 1, muted: false, crop: null };
    elements[el.id] = el;
    wsSend({ type: 'add_element', element: el });
    selectedId = el.id; renderAll(); toast('Elemento agregado');
  } catch (err) { console.error(err); toast('Error al subir el archivo'); }
  input.value = '';
}

// ─── CROP — CANVA STYLE ───────────────────────────────────
// cropState tracks how much is hidden from each edge (in display pixels)
// { top, left, right, bottom, imgW, imgH, imgOffX, imgOffY, natW, natH }

function openCrop(id) {
  cropId = id;
  const el = elements[id]; if (!el) return;
  document.getElementById('cropModal').classList.remove('hidden');
  const img = document.getElementById('cropImg');
  img.src = el.url;
  img.onload = initCanvaCrop;
}

function closeCrop() {
  // Remove handles
  document.querySelectorAll('.ch').forEach(h => h.remove());
  document.getElementById('cropModal').classList.add('hidden');
  cropId = null; cropState = null;
}

function initCanvaCrop() {
  const img   = document.getElementById('cropImg');
  const wrap  = document.getElementById('cropWrap');
  const iRect = img.getBoundingClientRect();
  const wRect = wrap.getBoundingClientRect();
  const el    = elements[cropId];

  let top = 0, left = 0, right = 0, bottom = 0;
  if (el.crop) {
    const sx = iRect.width  / el.crop.srcW;
    const sy = iRect.height / el.crop.srcH;
    left   = el.crop.x * sx;
    top    = el.crop.y * sy;
    right  = (el.crop.srcW - el.crop.x - el.crop.w) * sx;
    bottom = (el.crop.srcH - el.crop.y - el.crop.h) * sy;
  }

  cropState = {
    top, left, right, bottom,
    imgW:    iRect.width,
    imgH:    iRect.height,
    imgOffX: iRect.left - wRect.left,
    imgOffY: iRect.top  - wRect.top,
    natW:    img.naturalWidth,
    natH:    img.naturalHeight,
  };
  updateCropOverlay();
}

function updateCropOverlay() {
  if (!cropState) return;
  const { top, left, right, bottom, imgW, imgH, imgOffX, imgOffY } = cropState;
  const cw = imgW - left - right;
  const ch = imgH - top  - bottom;
  const bx = imgOffX + left;
  const by = imgOffY + top;

  // Update crop box
  const box = document.getElementById('cropBox');
  box.style.left   = bx + 'px';
  box.style.top    = by + 'px';
  box.style.width  = cw + 'px';
  box.style.height = ch + 'px';

  // Remove old handles
  document.querySelectorAll('.ch').forEach(h => h.remove());

  const wrap = document.getElementById('cropWrap');

  // Define 8 handles: 4 sides + 4 corners
  const handles = [
    { side:'top',          x: bx+cw/2-20, y: by-5,      w:40,  h:10, cursor:'ns-resize'  },
    { side:'bottom',       x: bx+cw/2-20, y: by+ch-5,   w:40,  h:10, cursor:'ns-resize'  },
    { side:'left',         x: bx-5,       y: by+ch/2-20, w:10, h:40, cursor:'ew-resize'  },
    { side:'right',        x: bx+cw-5,    y: by+ch/2-20, w:10, h:40, cursor:'ew-resize'  },
    { side:'top-left',     x: bx-6,       y: by-6,       w:14, h:14, cursor:'nw-resize'  },
    { side:'top-right',    x: bx+cw-8,    y: by-6,       w:14, h:14, cursor:'ne-resize'  },
    { side:'bottom-left',  x: bx-6,       y: by+ch-8,    w:14, h:14, cursor:'sw-resize'  },
    { side:'bottom-right', x: bx+cw-8,    y: by+ch-8,    w:14, h:14, cursor:'se-resize'  },
  ];

  handles.forEach(({ side, x, y, w, h, cursor }) => {
    const el = document.createElement('div');
    el.className = 'ch';
    el.style.cssText = 'position:absolute;z-index:20;background:rgba(6,182,212,0.9);border-radius:3px;'
      + 'left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px;cursor:'+cursor;
    el.addEventListener('mousedown', ev => { ev.preventDefault(); ev.stopPropagation(); startCropHandle(ev, side); });
    wrap.appendChild(el);
  });
}

function startCropHandle(e, side) {
  const startX = e.clientX;
  const startY = e.clientY;
  const snap   = { ...cropState };
  const { imgW, imgH } = cropState;
  const MIN = 30;

  function onMove(ev) {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;

    if (side.includes('top') && !side.includes('bottom'))
      cropState.top    = Math.max(0, Math.min(imgH - snap.bottom - MIN, snap.top + dy));
    if (side.includes('bottom') && !side.includes('top'))
      cropState.bottom = Math.max(0, Math.min(imgH - snap.top    - MIN, snap.bottom - dy));
    if (side.includes('left') && !side.includes('right'))
      cropState.left   = Math.max(0, Math.min(imgW - snap.right  - MIN, snap.left + dx));
    if (side.includes('right') && !side.includes('left'))
      cropState.right  = Math.max(0, Math.min(imgW - snap.left   - MIN, snap.right - dx));

    updateCropOverlay();
  }

  function onUp() {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  }

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

function applyCrop() {
  if (!cropId || !cropState) return;
  const { top, left, right, bottom, imgW, imgH, natW, natH } = cropState;
  const sx = natW / imgW, sy = natH / imgH;
  const crop = {
    x:    Math.round(left   * sx),
    y:    Math.round(top    * sy),
    w:    Math.round((imgW - left - right)  * sx),
    h:    Math.round((imgH - top  - bottom) * sy),
    srcW: natW,
    srcH: natH
  };
  elements[cropId].crop = crop;
  wsSend({ type: 'update_element', element: { id: cropId, crop } });
  renderAll(); closeCrop(); toast('Recorte aplicado');
}

// Add crop handle style
(function() {
  const style = document.createElement('style');
  style.textContent = '#cropWrap { position:relative; } #cropBox { position:absolute; border:2px solid var(--accent2); box-shadow:0 0 0 9999px rgba(0,0,0,0.55); pointer-events:none; z-index:5; } .ch { position:absolute; }';
  document.head.appendChild(style);
})();

// ─── TOOLBAR WIRING ───────────────────────────────────────
document.getElementById('btnText').addEventListener('click', openTextModal);
document.getElementById('txtCancel').addEventListener('click', closeTextModal);
document.getElementById('txtConfirm').addEventListener('click', addText);
document.getElementById('cropCancel').addEventListener('click', closeCrop);
document.getElementById('cropConfirm').addEventListener('click', applyCrop);
document.getElementById('inputImage').addEventListener('change', function() { uploadFile(this, 'image'); });
document.getElementById('inputGif').addEventListener('change',   function() { uploadFile(this, 'gif'); });
document.getElementById('inputVideo').addEventListener('change', function() { uploadFile(this, 'video'); });
document.getElementById('btnClear').addEventListener('click', () => {
  if (!confirm('¿Limpiar todo el lienzo?')) return;
  elements = {}; selectedId = null; wsSend({ type: 'clear_all' }); renderAll();
});
document.getElementById('textModal').addEventListener('click', e => { if (e.target === document.getElementById('textModal')) closeTextModal(); });
document.getElementById('cropModal').addEventListener('click', e => { if (e.target === document.getElementById('cropModal')) closeCrop(); });

// ─── KEYBOARD ─────────────────────────────────────────────
document.addEventListener('keydown', e => {
  const tag = document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (!selectedId || !elements[selectedId]) return;
  const el = elements[selectedId], step = e.shiftKey ? 10 : 1;
  if (e.key === 'ArrowLeft')  { e.preventDefault(); el.x -= step; wsSend({ type:'update_element', element:{id:selectedId, x:el.x} }); renderPreview(); }
  if (e.key === 'ArrowRight') { e.preventDefault(); el.x += step; wsSend({ type:'update_element', element:{id:selectedId, x:el.x} }); renderPreview(); }
  if (e.key === 'ArrowUp')    { e.preventDefault(); el.y -= step; wsSend({ type:'update_element', element:{id:selectedId, y:el.y} }); renderPreview(); }
  if (e.key === 'ArrowDown')  { e.preventDefault(); el.y += step; wsSend({ type:'update_element', element:{id:selectedId, y:el.y} }); renderPreview(); }
  if (e.key === 'Delete' || e.key === 'Backspace') deleteEl(selectedId);
  if (e.key.toLowerCase() === 'v') toggleVis(selectedId);
});

// ─── UTILS ────────────────────────────────────────────────
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function hexRgba(hex, a) {
  const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  return 'rgba('+r+','+g+','+b+','+a+')';
}
function escHtml(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

connectWS();
