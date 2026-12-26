'use strict';
const $ = (id) => document.getElementById(id);
const icons = {
  shield: 'M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5z M8 12l3 3 5-6',
  save: 'M5 3h11l5 5v13H3V3z M7 3v6h9V3 M7 21v-8h10v8',
  movie: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2z M10 9l5 3-5 3z',
  live: 'M12 2a10 10 0 1 0 .01 0 M12 6a6 6 0 1 0 .01 0 M12 10a2 2 0 1 0 .01 0',
  down: 'M5 9l7 7 7-7',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  upload: 'M12 16V3M7 8l5-5 5 5M4 15v5h16v-5',
  image: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2z M3 17l5-5 4 4 4-6 5 6 M8 7a1.3 1.3 0 1 0 .01 0',
  replace: 'M4 7h16l-4-4M20 17H4l4 4',
  type: 'M4 8V4h16v4M12 5v15m-4 0h8',
  left: 'M4 5h16M4 10h10M4 15h16M4 20h10',
  center: 'M4 5h16M7 10h10M4 15h16M7 20h10',
  right: 'M4 5h16M10 10h10M4 15h16M10 20h10',
  move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  copy: 'M8 8h13v13H8zM15 5V3H3v12h2',
  cx: 'M12 2v20M3 6h18v4H3zM6 14h12v4H6z',
  cy: 'M2 12h20M6 3h4v18H6zM14 6h4v12h-4z',
  box: 'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  loop: 'M3 11V9a4 4 0 0 1 4-4h13l-3-3m3 3-3 3M21 13v2a4 4 0 0 1-4 4H4l3 3m-3-3 3-3',
  wave: 'M3 10v4M8 5v14M13 2v20M18 7v10M22 10v4',
  spark: 'M10 3l2 7 6 2-6 2-2 7-2-7-6-2 6-2zM19 2v6m-3-3h6',
  disc: 'M12 3a9 9 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0',
  play: 'M6 3L21 12L6 21Z',
  pause: 'M5 3h5v18H5zM14 3h5v18h-5z',
};
const icon = (id) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[id] + '"/></svg>';
document.querySelectorAll('[data-icon]').forEach((i) => (i.innerHTML = icon(i.dataset.icon)));
const limit = (n, a, b) => Math.min(b, Math.max(a, n));
const fill = (el) =>
  el.style.setProperty('--fill', (100 * (+el.value - el.min)) / Math.max(0.001, el.max - el.min) + '%');
const settings = { ...V3, dot: 100 };
const controls = {},
  state = { fontSize: 100, spacing: 140, align: 'left', ...settings };
const screenEl = $('screen'),
  view = $('view'),
  ctx = view.getContext('2d', { alpha: false }),
  seek = $('seek');
let source = '',
  image,
  background,
  flow,
  W,
  H,
  x,
  y,
  cropX = 0,
  cropY = 0,
  scale = 1,
  rev = 0,
  sample;
let frame = 0,
  playing = false,
  raf,
  prev,
  clock = 0,
  drag,
  showGuide = false,
  loop = false,
  dirty = false,
  working = false;
let refreshTimer,
  textReplayTimer,
  composing = false,
  toastTimer,
  loadToken = 0;
function toast(message, ms = 3600) {
  if (working) return;
  clearTimeout(toastTimer);
  $('exportStatus').hidden = false;
  $('exportStatus').textContent = message;
  if (ms) toastTimer = setTimeout(() => ($('exportStatus').hidden = true), ms);
}
$('exportStatus').onclick = () => {
  if (!working) $('exportStatus').hidden = true;
};
function busy(v) {
  working = v;
  clearTimeout(toastTimer);
  $('exportStatus').hidden = false;
  if (!v) toastTimer = setTimeout(() => ($('exportStatus').hidden = true), 6500);
}
function hint(s, warning = false) {
  $('hint').textContent = s;
  $('hint').classList.toggle('warn', warning);
}
const params = [
  ['types', 'fontSize', '字号', 6, 320, 'px'],
  ['types', 'spacing', '行距', 100, 260, '%'],
  ['motion', 'speed', '扫过速度', 65, 230, '%'],
  ['motion', 'ease', '加减速', 0, 100, '%'],
  ['motion', 'turn', '换行时间', 80, 480, 'ms'],
  ['ink', 'lag', '出字延迟', 0, 250, 'ms'],
  ['ink', 'gap', '点字间距', 0, 180, '%'],
  ['ink', 'soft', '显现时长', 0, 360, 'ms'],
  ['ink', 'initialScale', '起始字号', 10, 100, '%'],
  ['ball', 'dot', '可见直径', 35, 165, '%'],
  ['ball', 'size', '蒙版直径', 25, 115, '%'],
  ['ball', 'cover', '圆点覆盖', 0, 100, '%'],
];
const help = {
  dot: '相对于每行实际字形高度，100% 等高',
  size: '控制白点下的文字显现范围，不改变可见圆点大小',
  cover: '100% 时由圆点位置完全控制显现边缘',
  turn: '多行时，圆点沿弧线到达下一行所用的时间',
  gap: '蒙版与文字之间的间距，相对字号计算',
  spacing: '相邻行的基线距离，相对字号计算',
  initialScale: '每个字刚出现时相对于完整字号的比例',
};
function sync(name) {
  const [r, n] = controls[name];
  r.value = n.value = state[name];
  fill(r);
}
for (const [section, key, title, min, max, unit] of params) {
  const row = document.createElement('div');
  row.className = 'control';
  row.title = help[key] || title;
  row.innerHTML =
    '<label for="' +
    key +
    '">' +
    title +
    '</label><input id="' +
    key +
    '" type="range" min="' +
    min +
    '" max="' +
    max +
    '"><div class="number"><input aria-label="' +
    title +
    '数值" type="number" min="' +
    min +
    '" max="' +
    max +
    '"><span>' +
    unit +
    '</span></div>';
  $(section).appendChild(row);
  const [r, n] = (controls[key] = row.querySelectorAll('input'));
  const change = (el) => {
    if (el.value !== '') state[key] = limit(Math.round(+el.value), +r.min, +r.max);
    sync(key);
    schedule(section !== 'types');
  };
  r.oninput = () => change(r);
  n.onchange = () => change(n);
  n.onkeydown = (e) => {
    if (e.key === 'Enter') n.blur();
  };
  r.ondblclick = () => {
    if (key in settings) {
      state[key] = settings[key];
      sync(key);
      schedule(true);
    }
  };
  sync(key);
}
function syncUI() {
  for (const k in controls) sync(k);
  $('hex').textContent = $('color').value.toUpperCase();
  document
    .querySelectorAll('[data-align]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.align === state.align));
}
// Restrict encoding to a 4K pixel budget and use even video dimensions.
function renderBackground(reset = false, customCrop) {
  const iw = image.width,
    ih = image.height;
  let w = iw,
    h = ih;
  if ($('ratio').value !== 'auto') {
    const [a, b] = $('ratio').value.split(':').map(Number);
    const m = Math.floor(Math.min(iw / a, ih / b));
    w = a * m;
    h = b * m;
  }
  const max = Math.max(iw - w, ih - h),
    crop = $('crop');
  crop.max = max;
  crop.value = customCrop ?? Math.floor(max / 2);
  fill(crop);
  $('cropBox').hidden = !max;
  scale = Math.min(1, 3840 / Math.max(w, h), Math.sqrt(8294400 / (w * h)));
  if ($('ratio').value !== 'auto') {
    const [a, b] = $('ratio').value.split(':').map(Number);
    const m = Math.floor((w * scale) / a / 2) * 2;
    W = a * m;
    H = b * m;
  } else {
    W = 2 * Math.floor((w * scale) / 2);
    H = 2 * Math.floor((h * scale) / 2);
  }
  if (W < 8 || H < 8) throw Error('图片过窄，请换一张图片。');
  cropX = iw - w >= ih - h ? +crop.value : Math.floor((iw - w) / 2);
  cropY = ih - h > iw - w ? +crop.value : Math.floor((ih - h) / 2);
  $('cropVal').textContent = (iw - w >= ih - h ? '左侧 ' : '顶部 ') + crop.value + ' px';
  background = document.createElement('canvas');
  background.width = W;
  background.height = H;
  const g = background.getContext('2d', { alpha: false });
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, cropX, cropY, w, h, 0, 0, W, H);
  $('resolution').textContent = W + ' × ' + H + (scale < 1 ? ' · 已缩放' : '');
  $('dimensions').textContent = iw + ' × ' + ih;
  $('name').textContent = source;
  $('name').title = source;
  const thumb = $('thumb').getContext('2d', { alpha: false }),
    r = Math.max(88 / iw, 102 / ih);
  thumb.drawImage(image, (88 - r * iw) / 2, (102 - r * ih) / 2, iw * r, ih * r);
  const maxFont = Math.min(600, Math.max(10, Math.floor(Math.min(W, H) * 0.45)));
  for (const el of controls.fontSize) el.max = maxFont;
  if (reset) {
    state.fontSize = Math.max(8, Math.round(Math.min(W, H) * 0.078));
    x = Math.round(W * 0.1);
    y = Math.round(H * 0.23);
  }
  state.fontSize = Math.min(maxFont, state.fontSize);
  syncUI();
  fit();
  rev++;
}
function fit() {
  if (!W || !H) return;
  const space = $('space'),
    r = Math.min(space.clientWidth / W, space.clientHeight / H);
  if (!r) return;
  screenEl.style.width = Math.round(W * r) + 'px';
  screenEl.style.height = Math.round(H * r) + 'px';
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  view.width = Math.min(W, Math.round(W * r * dpr));
  view.height = Math.min(H, Math.round(H * r * dpr));
  ctx.setTransform(view.width / W, 0, 0, view.height / H, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  render();
}
function relative(box) {
  return box.map((n, i) => n + (i % 2 ? y - flow.firstY : x - flow.anchorX));
}
function place(px, py) {
  if (!flow) return;
  const [l, t, r, b] = flow.bounds;
  x = limit(Math.round(px), flow.anchorX - l + 1, W - r + flow.anchorX - 1);
  y = limit(Math.round(py), flow.firstY - t + 1, H - b + flow.firstY - 1);
  $('x').value = x;
  $('y').value = y;
  render();
}
function render() {
  if (!background) return;
  ctx.drawImage(background, 0, 0);
  const box = $('selection');
  box.hidden = !flow || playing || (!showGuide && !drag);
  if (!flow) return;
  flow.paint(ctx, frame, x, y);
  if (!box.hidden) {
    const [l, t, r, b] = relative(flow.textBox),
      p = (W * 6) / Math.max(1, screenEl.clientWidth);
    Object.assign(box.style, {
      left: ((l - p) / W) * 100 + '%',
      top: ((t - p) / H) * 100 + '%',
      width: ((r - l + 2 * p) / W) * 100 + '%',
      height: ((b - t + 2 * p) / H) * 100 + '%',
    });
  }
  seek.value = frame;
  fill(seek);
  $('time').innerHTML = (frame / 60).toFixed(2) + '<span>/ ' + (flow.count / 60).toFixed(2) + ' s</span>';
}
function transportIcon() {
  $('play').innerHTML = '<i>' + icon(playing ? 'pause' : 'play') + '</i>';
  $('play').setAttribute('aria-label', playing ? '暂停' : '播放');
}
function pause(at = frame) {
  clearTimeout(textReplayTimer);
  cancelAnimationFrame(raf);
  playing = false;
  frame = flow ? limit(at, 0, flow.count - 1) : 0;
  transportIcon();
  render();
}
function play(start = 0) {
  clearTimeout(textReplayTimer);
  if (dirty) {
    rebuild(false);
    start = 0;
  }
  if (!flow) return;
  cancelAnimationFrame(raf);
  playing = true;
  clock = start;
  prev = performance.now();
  transportIcon();
  function tick(now) {
    clock += Math.max(0, now - prev) * 0.06 * Number($('speedPreview').value);
    prev = now;
    if (clock >= flow.count) {
      if (!loop) {
        pause(flow.count - 1);
        return;
      }
      clock %= flow.count;
    }
    frame = Math.floor(clock);
    render();
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);
}
function toggle() {
  if (dirty) {
    rebuild(true);
    return;
  }
  if (playing) pause();
  else if (flow) play(frame >= flow.stillFrame || frame === flow.compare ? 0 : frame);
}
function schedule(replay) {
  clearTimeout(textReplayTimer);
  clearTimeout(refreshTimer);
  dirty = true;
  refreshTimer = setTimeout(() => rebuild(replay), replay ? 75 : 28);
}
function rebuild(replay = false) {
  clearTimeout(textReplayTimer);
  clearTimeout(refreshTimer);
  dirty = false;
  cancelAnimationFrame(raf);
  playing = false;
  transportIcon();
  rev++;
  const text = $('words').value;
  $('lineCount').textContent = text ? text.split('\n').length + ' 行' : '0 行';
  $('presetTag').textContent = Object.keys(settings).every((k) => state[k] === settings[k]) ? '默认' : '已调整';
  $('copied').hidden = true;
  try {
    flow = createFlow({
      W,
      H,
      text,
      requestedSize: state.fontSize,
      spacing: state.spacing / 100,
      align: state.align,
      color: $('color').value,
      weight: $('weight').value,
      cfg: { ...state },
    });
    if (flow.bounds[2] - flow.bounds[0] > W - 2 || flow.bounds[3] - flow.bounds[1] > H - 2)
      throw Error('圆点会超出画面，请减小字号或直径。');
    $('actual').textContent = flow.size < state.fontSize ? '已适配至 ' + flow.size + ' px' : '';
    $('metric').textContent =
      '实际直径 ' +
      flow.rows
        .slice(0, 4)
        .map((r) => +r.diameter.toFixed(1))
        .join(' / ') +
      (flow.rows.length > 4 ? ' …' : '') +
      ' px';
    seek.max = flow.count - 1;
    $('marks').replaceChildren(
      ...flow.rows.map((r) => {
        const m = document.createElement('b');
        m.style.left = (100 * (0.18 + r.t0) * 60) / flow.count + '%';
        m.style.width = (100 * r.span * 60) / flow.count + '%';
        return m;
      }),
    );
    frame = flow.still;
    place(x, y);
    hint(flow.size < state.fontSize ? '按画幅缩小字号，保留手动分行' : '拖动文字调整位置 · 方向键微调');
    if (replay) play();
  } catch (err) {
    flow = null;
    frame = 0;
    $('time').textContent = '—';
    $('marks').replaceChildren();
    $('metric').textContent = '';
    $('actual').textContent = '';
    hint(err.message, true);
    render();
  }
}
function point(e) {
  const r = screenEl.getBoundingClientRect();
  return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
}
screenEl.onpointerdown = (e) => {
  if (dirty) rebuild();
  if (!e.isPrimary || e.button !== 0 || !flow) return;
  clearTimeout(textReplayTimer);
  e.preventDefault();
  screenEl.focus({ preventScroll: true });
  screenEl.setPointerCapture(e.pointerId);
  const [a, b] = point(e),
    [l, t, r, h] = relative(flow.textBox),
    slop = (W * 12) / screenEl.clientWidth;
  if (playing || frame < flow.compare) pause(flow.still);
  if (a < l - slop || a > r + slop || b < t - slop || b > h + slop)
    place(x + a - (l + r) / 2, y + b - (t + h) / 2);
  drag = { a, b, x, y };
  render();
};
screenEl.onpointermove = (e) => {
  if (drag && e.isPrimary) {
    const [a, b] = point(e);
    place(drag.x + a - drag.a, drag.y + b - drag.b);
  }
};
screenEl.onlostpointercapture = screenEl.onpointercancel = () => {
  drag = null;
  render();
};
function move(px, py) {
  if (dirty) rebuild();
  if (flow) {
    pause(flow.still);
    place(px, py);
  }
}
$('cx').onclick = () => {
  if (flow) {
    const [l, , r] = relative(flow.textBox);
    move(x + (W - l - r) / 2, y);
  }
};
$('cy').onclick = () => {
  if (flow) {
    const [, t, , b] = relative(flow.textBox);
    move(x, y + (H - t - b) / 2);
  }
};
for (const k of ['x', 'y']) {
  $(k).onchange = () => move(+$('x').value, +$('y').value);
  $(k).onkeydown = (e) => {
    if (e.key === 'Enter') $(k).blur();
  };
}
$('guide').onclick = () => {
  $('guide').setAttribute('aria-pressed', (showGuide = !showGuide));
  render();
};
$('loop').onclick = () => {
  $('loop').setAttribute('aria-pressed', (loop = !loop));
};
$('alignFrame').onclick = () => {
  if (flow) pause(flow.compare);
};
$('showCover').onclick = () => {
  if (flow) pause(flow.still);
};
$('play').onclick = toggle;
$('start').onclick = () => play();
seek.oninput = () => pause(+seek.value);
$('reset').onclick = () => {
  Object.assign(state, settings);
  syncUI();
  rebuild(true);
};
$('equal').onclick = () => {
  state.dot = 100;
  sync('dot');
  rebuild();
  if (flow) pause(flow.compare);
};
$('color').oninput = () => {
  $('hex').textContent = $('color').value.toUpperCase();
  schedule(false);
};
$('weight').onchange = () => rebuild();
// Show the full layout while typing, then run one sweep after the last committed edit.
// IMEs can emit both compositionend and input for the same text.
function textEdited() {
  clearTimeout(refreshTimer);
  clearTimeout(textReplayTimer);
  dirty = true;
  refreshTimer = setTimeout(() => {
    rebuild();
    if (flow) textReplayTimer = setTimeout(() => play(0), 300);
  }, 28);
}
$('words').addEventListener('compositionstart', () => {
  composing = true;
  clearTimeout(refreshTimer);
  clearTimeout(textReplayTimer);
  if (playing) pause(flow.still);
});
$('words').oninput = (e) => {
  if (!composing && !e.isComposing) textEdited();
};
$('words').addEventListener('compositionend', () => {
  composing = false;
  textEdited();
});
$('ratio').onchange = () => {
  const u = x / W,
    v = y / H,
    n = state.fontSize / Math.min(W, H);
  try {
    renderBackground();
    x = u * W;
    y = v * H;
    state.fontSize = Math.max(6, Math.min(+controls.fontSize[0].max, Math.round(n * Math.min(W, H))));
    sync('fontSize');
    rebuild();
  } catch (e) {
    toast(e.message);
  }
};
$('crop').oninput = () => {
  renderBackground(false, +$('crop').value);
  render();
};
for (const b of document.querySelectorAll('[data-align]'))
  b.onclick = () => {
    state.align = b.dataset.align;
    syncUI();
    rebuild();
  };
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideMenu();
  if (e.metaKey || e.altKey || e.ctrlKey || e.target.matches('input,select,textarea')) return;
  if (e.code === 'Space' && !e.target.matches('button')) {
    e.preventDefault();
    toggle();
    return;
  }
  const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (v) {
    e.preventDefault();
    const n = e.shiftKey ? 10 : 1;
    move(x + v[0] * n, y + v[1] * n);
  }
});
function config() {
  return {
    version: 1,
    source,
    W,
    H,
    ratio: $('ratio').value,
    crop: +$('crop').value,
    text: $('words').value,
    x,
    y,
    weight: $('weight').value,
    color: $('color').value,
    ...state,
  };
}
// The board can change during an export. Retain this rendering and exact position.
function snapshot() {
  if (dirty) rebuild();
  if (!flow) {
    toast('请先输入能放入画面的文字。');
    return null;
  }
  return { source, W, H, x, y, flow, background, key: [rev, x, y].join('/') };
}
const studio = { snapshot, busy };
$('copy').onclick = async () => {
  if (dirty) rebuild();
  const s = JSON.stringify(config()),
    field = $('copied');
  field.value = s;
  try {
    await navigator.clipboard.writeText(s);
    toast('已复制文字、位置和动效参数。');
  } catch {
    field.hidden = false;
    field.select();
    if (document.execCommand('copy')) {
      field.hidden = true;
      toast('已复制参数。');
    }
  }
};
function saveFile(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function hideMenu() {
  $('menu').hidden = true;
  $('more').setAttribute('aria-expanded', 'false');
}
$('more').onclick = () => {
  $('menu').hidden = !$('menu').hidden;
  $('more').setAttribute('aria-expanded', !$('menu').hidden);
};
document.addEventListener('click', (e) => {
  if (!e.target.closest('#more')) hideMenu();
});
$('poster').onclick = () => {
  const shot = snapshot();
  if (!shot) return;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.drawImage(background, 0, 0);
  flow.paint(g, flow.still, x, y);
  const name = source.replace(/\.[^.]+$/, '') + '-SkyDive.png';
  c.toBlob((blob) => {
    if (blob) saveFile(name, blob);
  });
};
let original;
$('save').onclick = async () => {
  if (dirty) rebuild();
  const project = config();
  if (original) {
    project.picture = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = reject;
      fr.readAsDataURL(original);
    });
  } else project.picture = image.toDataURL();
  saveFile(
    project.source.replace(/\.[^.]+$/, '') + '.skydive',
    new Blob([JSON.stringify(project)], { type: 'application/json' }),
  );
  toast('工程包含原图和参数。拖回此页面即可继续编辑。');
};
function restore(p) {
  for (const k in controls) {
    const r = controls[k][0];
    state[k] = limit(Math.round(+p[k]), +r.min, +r.max);
  }
  $('words').value = p.text;
  $('weight').value = p.weight;
  $('color').value = p.color;
  state.align = p.align;
  x = p.x;
  y = p.y;
  syncUI();
}
function checkProject(p) {
  if (
    p.version !== 1 ||
    typeof p.text !== 'string' ||
    typeof p.source !== 'string' ||
    !/^#[a-f0-9]{6}$/i.test(p.color) ||
    !['left', 'center', 'right'].includes(p.align) ||
    !['auto', '9:16', '3:4', '1:1', '4:3', '16:9'].includes(p.ratio) ||
    !['400', '550', '680', '800'].includes(p.weight) ||
    ![p.crop, p.x, p.y, ...Object.keys(controls).map((k) => p[k])].every(Number.isFinite) ||
    !/^data:image\/(png|jpeg|avif|webp|bmp);base64,/i.test(p.picture)
  )
    throw Error('工程格式不正确。');
}
function example() {
  loadToken++;
  if (image !== sample) image?.close?.();
  source = '暮色山湖.png';
  image = sample ??= landscape();
  original = null;
  $('ratio').value = '9:16';
  renderBackground(true);
  restore({
    ...settings,
    align: 'left',
    fontSize: 108,
    spacing: 137,
    text: '去见山海\n也去见自己',
    x: 122,
    y: 440,
    weight: '680',
    color: '#ffffff',
  });
  rebuild();
  if (flow) pause(flow.compare);
}
async function loadFile(file) {
  if (!file) return;
  const token = ++loadToken;
  try {
    let p,
      blob = file;
    if (/\.skydive$/i.test(file.name)) {
      p = JSON.parse(await file.text());
      checkProject(p);
      blob = await (await fetch(p.picture)).blob();
    } else if (!/^image\/(png|jpeg|webp|bmp|avif)$/i.test(file.type))
      throw Error('请选择 PNG、JPEG、WebP、AVIF、BMP 或 .skydive 文件。');
    const input = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    if (token !== loadToken) {
      input.close();
      return;
    }
    if (
      Math.min(input.width, input.height) < 32 ||
      Math.max(input.width / input.height, input.height / input.width) > 100
    ) {
      input.close();
      throw Error('图片过小或比例过长。');
    }
    const wasSample = image === sample && $('words').value === '去见山海\n也去见自己';
    if (image !== sample) image?.close?.();
    source = p ? p.source : file.name;
    original = blob;
    image = input;
    $('ratio').value = p ? p.ratio : 'auto';
    renderBackground(true, p?.crop);
    if (p) restore(p);
    rebuild();
    if (flow) pause(flow.still);
    if (!p && wasSample) {
      $('words').focus({ preventScroll: true });
      $('words').select();
    }
    toast(p ? '已打开工程。' : '图片已导入，输入文字后自动预览。', 2200);
  } catch (err) {
    toast(err.name === 'EncodingError' ? '无法解码图片，请换用 PNG 或 JPEG。' : err.message);
  }
}
$('example').onclick = example;
$('picker').onclick = $('import').onclick = () => $('file').click();
$('file').onchange = () => {
  loadFile($('file').files[0]);
  $('file').value = '';
};
window.addEventListener('dragover', (e) => {
  if (e.dataTransfer.types.includes('Files')) {
    e.preventDefault();
    $('drop').hidden = false;
  }
});
window.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) $('drop').hidden = true;
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  $('drop').hidden = true;
  loadFile(e.dataTransfer.files[0]);
});
window.addEventListener('paste', (e) => {
  const file = e.clipboardData.files[0];
  if (file) {
    e.preventDefault();
    loadFile(file);
  }
});
new ResizeObserver(fit).observe($('space'));
example();
