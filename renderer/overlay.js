const canvas = document.getElementById('stageCanvas');
const ctx = canvas.getContext('2d');
const sizeBadge = document.getElementById('sizeBadge');
const toolbarWrap = document.getElementById('toolbarWrap');
const tooltipBar = document.getElementById('tooltipBar');
const textEditor = document.getElementById('textEditor');

const btnUndo = document.getElementById('btnUndo');
const btnRedo = document.getElementById('btnRedo');
const btnCopy = document.getElementById('btnCopy');
const btnSave = document.getElementById('btnSave');
const btnClose = document.getElementById('btnClose');

const HANDLE_RADIUS = 4.5;
const HANDLE_HIT = 10;

let bgImage = null;
let viewW = window.innerWidth;
let viewH = window.innerHeight;
let dpr = window.devicePixelRatio || 1;
let isMac = false;

let phase = 'idle'; // 'idle' | 'selecting' | 'editing'
let sel = null;

let currentTool = 'arrow';
let currentColor = '#e53935';
let currentSize = 4;

let annotations = [];
let redoStack = [];
let selectedIndex = -1;
let stepCounter = 1;

let pointerMode = null;
let activeHandle = null;
let dragStart = { x: 0, y: 0 };
let selSnapshot = null;
let draftItem = null;
let moveItemOrigin = null;
let textEditingPos = null;

window.snapAPI.onCaptureData((payload) => {
  isMac = payload.platform === 'darwin';
  viewW = payload.width || window.innerWidth;
  viewH = payload.height || window.innerHeight;
  dpr = window.devicePixelRatio || payload.scaleFactor || 1;

  const modKey = isMac ? 'Cmd' : 'Ctrl';
  btnUndo.dataset.tip = `Hoàn tác (${modKey}+Z)`;
  btnRedo.dataset.tip = `Làm lại (${modKey}+Shift+Z)`;
  btnCopy.dataset.tip = `Sao chép để dán vào chat (Enter hoặc ${modKey}+C)`;
  btnSave.dataset.tip = `Lưu ảnh PNG vào máy (${modKey}+S)`;
  tooltipBar.textContent = btnCopy.dataset.tip;

  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;

  bgImage = new Image();
  bgImage.onload = () => {
    resetAll();
    render();
  };
  bgImage.src = payload.dataUrl;
});

function resetAll() {
  phase = 'idle';
  sel = null;
  annotations = [];
  redoStack = [];
  selectedIndex = -1;
  stepCounter = 1;
  draftItem = null;
  hideTextEditor(false);
  sizeBadge.classList.add('hidden');
  toolbarWrap.classList.add('hidden');
  updateUndoRedoButtons();
}

function render() {
  if (!bgImage) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, viewW, viewH);

  ctx.drawImage(bgImage, 0, 0, viewW, viewH);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(0, 0, viewW, viewH);

  if (!sel || sel.w < 2 || sel.h < 2) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(sel.x, sel.y, sel.w, sel.h);
  ctx.clip();

  ctx.drawImage(bgImage, 0, 0, viewW, viewH);

  annotations.forEach((item, idx) => {
    drawAnnotation(ctx, item);
    if (idx === selectedIndex && currentTool === 'select') {
      drawSelectionOutline(ctx, item);
    }
  });

  if (draftItem) {
    drawAnnotation(ctx, draftItem);
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2;
  ctx.strokeRect(sel.x, sel.y, sel.w, sel.h);

  const handles = getSelectionHandles(sel);
  handles.forEach((h) => {
    ctx.beginPath();
    ctx.arc(h.x, h.y, HANDLE_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#2563eb';
    ctx.stroke();
  });
  ctx.restore();

  updateSizeBadge();
}

function drawAnnotation(targetCtx, item) {
  targetCtx.save();
  targetCtx.strokeStyle = item.color;
  targetCtx.fillStyle = item.color;
  targetCtx.lineWidth = item.size;
  targetCtx.lineCap = 'round';
  targetCtx.lineJoin = 'round';

  switch (item.type) {
    case 'pen': {
      if (item.points.length < 2) break;
      targetCtx.beginPath();
      targetCtx.moveTo(item.points[0].x, item.points[0].y);
      for (let i = 1; i < item.points.length; i++) {
        targetCtx.lineTo(item.points[i].x, item.points[i].y);
      }
      targetCtx.stroke();
      break;
    }

    case 'highlighter': {
      if (item.points.length < 2) break;
      targetCtx.globalAlpha = 0.36;
      targetCtx.lineWidth = item.size * 4.5;
      targetCtx.beginPath();
      targetCtx.moveTo(item.points[0].x, item.points[0].y);
      for (let i = 1; i < item.points.length; i++) {
        targetCtx.lineTo(item.points[i].x, item.points[i].y);
      }
      targetCtx.stroke();
      break;
    }

    case 'line': {
      targetCtx.beginPath();
      targetCtx.moveTo(item.x1, item.y1);
      targetCtx.lineTo(item.x2, item.y2);
      targetCtx.stroke();
      break;
    }

    case 'arrow': {
      drawArrow(targetCtx, item.x1, item.y1, item.x2, item.y2, item.size, item.color);
      break;
    }

    case 'rect': {
      targetCtx.strokeRect(item.x, item.y, item.w, item.h);
      break;
    }

    case 'ellipse': {
      const cx = item.x + item.w / 2;
      const cy = item.y + item.h / 2;
      const rx = Math.abs(item.w / 2);
      const ry = Math.abs(item.h / 2);
      if (rx < 1 || ry < 1) break;
      targetCtx.beginPath();
      targetCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      targetCtx.stroke();
      break;
    }

    case 'text': {
      const fontSize = getFontSize(item.size);
      targetCtx.font = `700 ${fontSize}px Roboto, -apple-system, BlinkMacSystemFont, sans-serif`;
      targetCtx.textBaseline = 'top';
      const lines = item.text.split('\n');
      const lineHeight = fontSize * 1.25;
      lines.forEach((line, i) => {
        targetCtx.shadowColor = 'rgba(255, 255, 255, 0.75)';
        targetCtx.shadowBlur = 3;
        targetCtx.fillText(line, item.x, item.y + i * lineHeight);
      });
      break;
    }

    case 'step': {
      const radius = 12 + item.size * 1.2;
      targetCtx.beginPath();
      targetCtx.arc(item.x, item.y, radius, 0, Math.PI * 2);
      targetCtx.fillStyle = item.color;
      targetCtx.fill();
      targetCtx.lineWidth = 2;
      targetCtx.strokeStyle = '#ffffff';
      targetCtx.stroke();

      targetCtx.fillStyle = item.color === '#ffffff' ? '#111827' : '#ffffff';
      targetCtx.font = `700 ${Math.round(radius * 1.05)}px Roboto, sans-serif`;
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      targetCtx.fillText(String(item.num), item.x, item.y + 0.5);
      break;
    }

    case 'mosaic': {
      drawMosaic(targetCtx, item);
      break;
    }
  }

  targetCtx.restore();
}

function drawArrow(targetCtx, x1, y1, x2, y2, size, color) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;

  const angle = Math.atan2(dy, dx);
  const headLen = Math.max(14, size * 4.2);
  const headAngle = Math.PI / 7;

  const shaftEndX = x2 - Math.cos(angle) * (headLen * 0.65);
  const shaftEndY = y2 - Math.sin(angle) * (headLen * 0.65);

  targetCtx.strokeStyle = color;
  targetCtx.fillStyle = color;
  targetCtx.lineWidth = size;
  targetCtx.beginPath();
  targetCtx.moveTo(x1, y1);
  targetCtx.lineTo(shaftEndX, shaftEndY);
  targetCtx.stroke();

  targetCtx.beginPath();
  targetCtx.moveTo(x2, y2);
  targetCtx.lineTo(
    x2 - headLen * Math.cos(angle - headAngle),
    y2 - headLen * Math.sin(angle - headAngle)
  );
  targetCtx.lineTo(
    x2 - headLen * Math.cos(angle + headAngle),
    y2 - headLen * Math.sin(angle + headAngle)
  );
  targetCtx.closePath();
  targetCtx.fill();
}

function drawMosaic(targetCtx, item) {
  const rx = Math.min(item.x, item.x + item.w);
  const ry = Math.min(item.y, item.y + item.h);
  const rw = Math.abs(item.w);
  const rh = Math.abs(item.h);
  if (rw < 4 || rh < 4 || !bgImage) return;

  const scaleX = bgImage.naturalWidth / viewW;
  const scaleY = bgImage.naturalHeight / viewH;
  const blockSize = item.blockSize || 10;

  const smallW = Math.max(1, Math.round(rw / blockSize));
  const smallH = Math.max(1, Math.round(rh / blockSize));

  const tmp = document.createElement('canvas');
  tmp.width = smallW;
  tmp.height = smallH;
  const tctx = tmp.getContext('2d');
  tctx.drawImage(
    bgImage,
    rx * scaleX,
    ry * scaleY,
    rw * scaleX,
    rh * scaleY,
    0,
    0,
    smallW,
    smallH
  );

  targetCtx.save();
  targetCtx.imageSmoothingEnabled = false;
  targetCtx.drawImage(tmp, 0, 0, smallW, smallH, rx, ry, rw, rh);
  targetCtx.restore();
}

function drawSelectionOutline(targetCtx, item) {
  const box = getItemBounds(item);
  if (!box) return;
  targetCtx.save();
  targetCtx.strokeStyle = '#2563eb';
  targetCtx.lineWidth = 1.5;
  targetCtx.setLineDash([4, 3]);
  targetCtx.strokeRect(box.x - 4, box.y - 4, box.w + 8, box.h + 8);
  targetCtx.restore();
}

function updateSizeBadge() {
  if (!sel || sel.w < 2 || sel.h < 2) {
    sizeBadge.classList.add('hidden');
    return;
  }
  sizeBadge.textContent = `${Math.round(sel.w)} × ${Math.round(sel.h)}`;
  sizeBadge.classList.remove('hidden');

  const badgeH = sizeBadge.offsetHeight || 22;
  const top = sel.y - badgeH - 6 >= 6 ? sel.y - badgeH - 6 : sel.y + 6;
  const left = Math.max(6, Math.min(sel.x, viewW - sizeBadge.offsetWidth - 6));

  sizeBadge.style.left = `${left}px`;
  sizeBadge.style.top = `${top}px`;
}

function positionToolbar() {
  if (!sel || phase !== 'editing') {
    toolbarWrap.classList.add('hidden');
    return;
  }

  toolbarWrap.classList.remove('hidden');
  const tbW = toolbarWrap.offsetWidth;
  const tbH = toolbarWrap.offsetHeight;
  const margin = 10;

  let left = sel.x + sel.w - tbW;
  let top = sel.y + sel.h + margin;

  if (top + tbH > viewH - 8) {
    top = sel.y - tbH - margin;
  }
  if (top < 8) {
    top = Math.max(8, sel.y + sel.h - tbH - margin);
  }

  left = Math.max(8, Math.min(left, viewW - tbW - 8));
  toolbarWrap.style.left = `${left}px`;
  toolbarWrap.style.top = `${top}px`;
}

function getSelectionHandles(r) {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  return [
    { name: 'nw', x: r.x, y: r.y, cursor: 'nwse-resize' },
    { name: 'n', x: cx, y: r.y, cursor: 'ns-resize' },
    { name: 'ne', x: r.x + r.w, y: r.y, cursor: 'nesw-resize' },
    { name: 'e', x: r.x + r.w, y: cy, cursor: 'ew-resize' },
    { name: 'se', x: r.x + r.w, y: r.y + r.h, cursor: 'nwse-resize' },
    { name: 's', x: cx, y: r.y + r.h, cursor: 'ns-resize' },
    { name: 'sw', x: r.x, y: r.y + r.h, cursor: 'nesw-resize' },
    { name: 'w', x: r.x, y: cy, cursor: 'ew-resize' }
  ];
}

function hitHandle(x, y) {
  if (!sel) return null;
  const handles = getSelectionHandles(sel);
  for (const h of handles) {
    if (Math.hypot(x - h.x, y - h.y) <= HANDLE_HIT) return h;
  }
  return null;
}

function isInsideRect(x, y, r) {
  return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function isNearBorder(x, y, r) {
  if (!r) return false;
  const pad = 6;
  const inOuter = x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
  const inInner = x >= r.x + pad && x <= r.x + r.w - pad && y >= r.y + pad && y <= r.y + r.h - pad;
  return inOuter && !inInner;
}

function getFontSize(size) {
  if (size <= 2) return 18;
  if (size <= 4) return 24;
  return 32;
}

function getItemBounds(item) {
  switch (item.type) {
    case 'rect':
    case 'ellipse':
    case 'mosaic': {
      const x = Math.min(item.x, item.x + item.w);
      const y = Math.min(item.y, item.y + item.h);
      return { x, y, w: Math.abs(item.w), h: Math.abs(item.h) };
    }
    case 'line':
    case 'arrow': {
      const x = Math.min(item.x1, item.x2);
      const y = Math.min(item.y1, item.y2);
      return { x, y, w: Math.abs(item.x2 - item.x1), h: Math.abs(item.y2 - item.y1) };
    }
    case 'pen':
    case 'highlighter': {
      const xs = item.points.map((p) => p.x);
      const ys = item.points.map((p) => p.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
    }
    case 'step': {
      const r = 12 + item.size * 1.2;
      return { x: item.x - r, y: item.y - r, w: r * 2, h: r * 2 };
    }
    case 'text': {
      const fontSize = getFontSize(item.size);
      ctx.save();
      ctx.font = `700 ${fontSize}px Roboto, -apple-system, BlinkMacSystemFont, sans-serif`;
      const lines = item.text.split('\n');
      const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width), 20);
      ctx.restore();
      return { x: item.x, y: item.y, w: maxW, h: lines.length * fontSize * 1.25 };
    }
  }
  return null;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function hitTestAnnotation(x, y) {
  for (let i = annotations.length - 1; i >= 0; i--) {
    const item = annotations[i];
    if (item.type === 'line' || item.type === 'arrow') {
      if (distToSegment(x, y, item.x1, item.y1, item.x2, item.y2) <= 10) return i;
    } else if (item.type === 'pen' || item.type === 'highlighter') {
      for (let j = 1; j < item.points.length; j++) {
        const p1 = item.points[j - 1];
        const p2 = item.points[j];
        if (distToSegment(x, y, p1.x, p1.y, p2.x, p2.y) <= 12) return i;
      }
    } else {
      const box = getItemBounds(item);
      if (box && x >= box.x - 6 && x <= box.x + box.w + 6 && y >= box.y - 6 && y <= box.y + box.h + 6) {
        return i;
      }
    }
  }
  return -1;
}

function translateAnnotation(item, dx, dy) {
  switch (item.type) {
    case 'rect':
    case 'ellipse':
    case 'mosaic':
    case 'text':
    case 'step':
      item.x += dx;
      item.y += dy;
      break;
    case 'line':
    case 'arrow':
      item.x1 += dx;
      item.y1 += dy;
      item.x2 += dx;
      item.y2 += dy;
      break;
    case 'pen':
    case 'highlighter':
      item.points.forEach((p) => {
        p.x += dx;
        p.y += dy;
      });
      break;
  }
}

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;

  if (!textEditor.classList.contains('hidden')) {
    hideTextEditor(true);
  }

  const x = e.clientX;
  const y = e.clientY;
  dragStart = { x, y };

  if (phase === 'idle') {
    phase = 'selecting';
    pointerMode = 'createSel';
    sel = { x, y, w: 0, h: 0 };
    toolbarWrap.classList.add('hidden');
    render();
    return;
  }

  if (phase === 'editing') {
    const handle = hitHandle(x, y);
    if (handle) {
      pointerMode = 'resizeSel';
      activeHandle = handle.name;
      selSnapshot = { ...sel };
      toolbarWrap.classList.add('hidden');
      return;
    }

    if (isNearBorder(x, y, sel)) {
      pointerMode = 'moveSel';
      selSnapshot = { ...sel };
      toolbarWrap.classList.add('hidden');
      return;
    }

    if (!isInsideRect(x, y, sel)) {
      selectedIndex = -1;
      render();
      return;
    }

    if (currentTool === 'select') {
      const hitIdx = hitTestAnnotation(x, y);
      selectedIndex = hitIdx;
      if (hitIdx !== -1) {
        pointerMode = 'moveItem';
        moveItemOrigin = { x, y };
        render();
      } else {
        pointerMode = 'moveSel';
        selSnapshot = { ...sel };
        toolbarWrap.classList.add('hidden');
      }
      return;
    }

    if (currentTool === 'text') {
      openTextEditor(x, y);
      return;
    }

    if (currentTool === 'step') {
      pushAnnotation({
        type: 'step',
        x,
        y,
        num: stepCounter++,
        color: currentColor,
        size: currentSize
      });
      render();
      return;
    }

    pointerMode = 'draw';
    selectedIndex = -1;

    if (currentTool === 'pen' || currentTool === 'highlighter') {
      draftItem = {
        type: currentTool,
        points: [{ x, y }],
        color: currentColor,
        size: currentSize
      };
    } else if (currentTool === 'line' || currentTool === 'arrow') {
      draftItem = {
        type: currentTool,
        x1: x,
        y1: y,
        x2: x,
        y2: y,
        color: currentColor,
        size: currentSize
      };
    } else if (currentTool === 'rect' || currentTool === 'ellipse') {
      draftItem = {
        type: currentTool,
        x,
        y,
        w: 0,
        h: 0,
        color: currentColor,
        size: currentSize
      };
    } else if (currentTool === 'mosaic') {
      draftItem = {
        type: 'mosaic',
        x,
        y,
        w: 0,
        h: 0,
        blockSize: currentSize === 2 ? 7 : currentSize === 4 ? 11 : 16
      };
    }
    render();
  }
});

canvas.addEventListener('dblclick', (e) => {
  if (phase === 'editing' && currentTool === 'select' && isInsideRect(e.clientX, e.clientY, sel)) {
    handleCopy();
  }
});

window.addEventListener('mousemove', (e) => {
  const x = e.clientX;
  const y = e.clientY;

  if (!pointerMode) {
    updateCursor(x, y);
    return;
  }

  if (pointerMode === 'createSel') {
    sel = {
      x: Math.min(dragStart.x, x),
      y: Math.min(dragStart.y, y),
      w: Math.abs(x - dragStart.x),
      h: Math.abs(y - dragStart.y)
    };
    render();
    return;
  }

  if (pointerMode === 'moveSel' && selSnapshot) {
    const dx = x - dragStart.x;
    const dy = y - dragStart.y;
    sel.x = Math.max(0, Math.min(viewW - sel.w, selSnapshot.x + dx));
    sel.y = Math.max(0, Math.min(viewH - sel.h, selSnapshot.y + dy));
    render();
    return;
  }

  if (pointerMode === 'resizeSel' && selSnapshot) {
    let { x: sx, y: sy, w: sw, h: sh } = selSnapshot;
    const right = sx + sw;
    const bottom = sy + sh;

    if (activeHandle.includes('e')) sw = x - sx;
    if (activeHandle.includes('s')) sh = y - sy;
    if (activeHandle.includes('w')) {
      sx = x;
      sw = right - x;
    }
    if (activeHandle.includes('n')) {
      sy = y;
      sh = bottom - y;
    }

    sel = {
      x: sw < 0 ? sx + sw : sx,
      y: sh < 0 ? sy + sh : sy,
      w: Math.max(20, Math.abs(sw)),
      h: Math.max(20, Math.abs(sh))
    };
    render();
    return;
  }

  if (pointerMode === 'moveItem' && selectedIndex !== -1) {
    const dx = x - moveItemOrigin.x;
    const dy = y - moveItemOrigin.y;
    translateAnnotation(annotations[selectedIndex], dx, dy);
    moveItemOrigin = { x, y };
    render();
    return;
  }

  if (pointerMode === 'draw' && draftItem) {
    if (draftItem.type === 'pen' || draftItem.type === 'highlighter') {
      draftItem.points.push({ x, y });
    } else if (draftItem.type === 'line' || draftItem.type === 'arrow') {
      let tx = x;
      let ty = y;
      if (e.shiftKey) {
        const dx = x - draftItem.x1;
        const dy = y - draftItem.y1;
        const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        const dist = Math.hypot(dx, dy);
        tx = draftItem.x1 + Math.cos(angle) * dist;
        ty = draftItem.y1 + Math.sin(angle) * dist;
      }
      draftItem.x2 = tx;
      draftItem.y2 = ty;
    } else if (draftItem.type === 'rect' || draftItem.type === 'ellipse' || draftItem.type === 'mosaic') {
      draftItem.w = x - draftItem.x;
      draftItem.h = y - draftItem.y;
    }
    render();
  }
});

window.addEventListener('mouseup', () => {
  if (!pointerMode) return;

  if (pointerMode === 'createSel') {
    if (sel && sel.w >= 12 && sel.h >= 12) {
      phase = 'editing';
      positionToolbar();
    } else {
      phase = 'idle';
      sel = null;
      sizeBadge.classList.add('hidden');
    }
  } else if (pointerMode === 'moveSel' || pointerMode === 'resizeSel') {
    positionToolbar();
  } else if (pointerMode === 'draw' && draftItem) {
    const valid =
      ((draftItem.type === 'pen' || draftItem.type === 'highlighter') && draftItem.points.length > 2) ||
      ((draftItem.type === 'line' || draftItem.type === 'arrow') &&
        Math.hypot(draftItem.x2 - draftItem.x1, draftItem.y2 - draftItem.y1) > 5) ||
      ((draftItem.type === 'rect' || draftItem.type === 'ellipse' || draftItem.type === 'mosaic') &&
        Math.abs(draftItem.w) > 4 &&
        Math.abs(draftItem.h) > 4);

    if (valid) {
      pushAnnotation(draftItem);
    }
    draftItem = null;
  }

  pointerMode = null;
  activeHandle = null;
  selSnapshot = null;
  render();
});

function updateCursor(x, y) {
  if (phase !== 'editing') {
    canvas.style.cursor = 'crosshair';
    return;
  }
  const handle = hitHandle(x, y);
  if (handle) {
    canvas.style.cursor = handle.cursor;
    return;
  }
  if (isNearBorder(x, y, sel)) {
    canvas.style.cursor = 'move';
    return;
  }
  if (isInsideRect(x, y, sel)) {
    if (currentTool === 'select') {
      canvas.style.cursor = hitTestAnnotation(x, y) !== -1 ? 'grab' : 'move';
    } else if (currentTool === 'text') {
      canvas.style.cursor = 'text';
    } else {
      canvas.style.cursor = 'crosshair';
    }
    return;
  }
  canvas.style.cursor = 'default';
}

function openTextEditor(x, y) {
  const fontSize = getFontSize(currentSize);
  textEditingPos = { x, y };
  textEditor.value = '';
  textEditor.style.left = `${x}px`;
  textEditor.style.top = `${y - 4}px`;
  textEditor.style.color = currentColor;
  textEditor.style.fontSize = `${fontSize}px`;
  textEditor.style.width = '140px';
  textEditor.style.height = `${fontSize * 1.4}px`;
  textEditor.classList.remove('hidden');
  setTimeout(() => textEditor.focus(), 10);
}

function hideTextEditor(commit) {
  if (textEditor.classList.contains('hidden')) return;
  const content = textEditor.value.trim();
  if (commit && content && textEditingPos) {
    pushAnnotation({
      type: 'text',
      x: textEditingPos.x,
      y: textEditingPos.y,
      text: content,
      color: currentColor,
      size: currentSize
    });
  }
  textEditor.classList.add('hidden');
  textEditor.value = '';
  textEditingPos = null;
  render();
}

textEditor.addEventListener('input', () => {
  textEditor.style.width = 'auto';
  textEditor.style.height = 'auto';
  textEditor.style.width = `${Math.max(120, textEditor.scrollWidth + 14)}px`;
  textEditor.style.height = `${Math.max(32, textEditor.scrollHeight + 4)}px`;
});

textEditor.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    hideTextEditor(true);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    hideTextEditor(false);
  }
});

function pushAnnotation(item) {
  annotations.push(item);
  redoStack = [];
  updateUndoRedoButtons();
}

function undo() {
  if (annotations.length === 0) return;
  const removed = annotations.pop();
  if (removed.type === 'step') {
    stepCounter = Math.max(1, stepCounter - 1);
  }
  redoStack.push(removed);
  selectedIndex = -1;
  updateUndoRedoButtons();
  render();
}

function redo() {
  if (redoStack.length === 0) return;
  const restored = redoStack.pop();
  if (restored.type === 'step') {
    stepCounter = Math.max(stepCounter, restored.num + 1);
  }
  annotations.push(restored);
  selectedIndex = -1;
  updateUndoRedoButtons();
  render();
}

function updateUndoRedoButtons() {
  btnUndo.disabled = annotations.length === 0;
  btnRedo.disabled = redoStack.length === 0;
}

function exportCroppedDataURL() {
  if (!sel || !bgImage) return null;
  if (!textEditor.classList.contains('hidden')) {
    hideTextEditor(true);
  }

  const scaleX = bgImage.naturalWidth / viewW;
  const scaleY = bgImage.naturalHeight / viewH;

  const out = document.createElement('canvas');
  out.width = Math.round(sel.w * scaleX);
  out.height = Math.round(sel.h * scaleY);
  const octx = out.getContext('2d');

  octx.drawImage(
    bgImage,
    sel.x * scaleX,
    sel.y * scaleY,
    sel.w * scaleX,
    sel.h * scaleY,
    0,
    0,
    out.width,
    out.height
  );

  octx.save();
  octx.scale(scaleX, scaleY);
  octx.translate(-sel.x, -sel.y);
  annotations.forEach((item) => drawAnnotation(octx, item));
  octx.restore();

  return out.toDataURL('image/png');
}

async function handleCopy() {
  const dataUrl = exportCroppedDataURL();
  if (dataUrl) {
    await window.snapAPI.copyImage(dataUrl);
  }
}

async function handleSave() {
  const dataUrl = exportCroppedDataURL();
  if (dataUrl) {
    await window.snapAPI.saveImage(dataUrl);
  }
}

document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    hideTextEditor(true);
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentTool = btn.dataset.tool;
    selectedIndex = -1;
    render();
  });
});

document.querySelectorAll('.color-dot').forEach((dot) => {
  dot.addEventListener('click', () => {
    document.querySelectorAll('.color-dot').forEach((d) => d.classList.remove('active'));
    dot.classList.add('active');
    currentColor = dot.dataset.color;
    if (!textEditor.classList.contains('hidden')) {
      textEditor.style.color = currentColor;
    }
  });
});

document.querySelectorAll('.size-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.size-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentSize = Number(btn.dataset.size);
  });
});

document.querySelectorAll('[data-tip]').forEach((el) => {
  el.addEventListener('mouseenter', () => {
    tooltipBar.textContent = el.dataset.tip;
  });
  el.addEventListener('mouseleave', () => {
    tooltipBar.textContent = btnCopy.dataset.tip;
  });
});

btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);
btnCopy.addEventListener('click', handleCopy);
btnSave.addEventListener('click', handleSave);
btnClose.addEventListener('click', () => window.snapAPI.closeOverlay());

window.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;

  if (e.key === 'Escape') {
    e.preventDefault();
    window.snapAPI.closeOverlay();
    return;
  }

  if (phase !== 'editing') return;

  if (e.key === 'Enter' || (mod && e.key.toLowerCase() === 'c')) {
    e.preventDefault();
    handleCopy();
  } else if (mod && e.key.toLowerCase() === 's') {
    e.preventDefault();
    handleSave();
  } else if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
    e.preventDefault();
    redo();
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIndex !== -1) {
    e.preventDefault();
    annotations.splice(selectedIndex, 1);
    selectedIndex = -1;
    updateUndoRedoButtons();
    render();
  } else if (!mod) {
    const map = {
      v: 'select',
      p: 'pen',
      l: 'line',
      a: 'arrow',
      r: 'rect',
      o: 'ellipse',
      h: 'highlighter',
      t: 'text',
      n: 'step',
      m: 'mosaic'
    };
    const tool = map[e.key.toLowerCase()];
    if (tool) {
      const btn = document.querySelector(`.tool-btn[data-tool="${tool}"]`);
      if (btn) btn.click();
    }
  }
});
