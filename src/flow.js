// A Edit V3 ink mask. Visible dot height is measured separately on each line.
const V3 = Object.freeze({
  lag: 53,
  gap: 42,
  soft: 92,
  size: 68,
  speed: 104,
  turn: 235,
  ease: 58,
  cover: 81,
  initialScale: 72,
});
function createFlow({ W, H, text, requestedSize, spacing, align, color, cfg, weight }) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const timing = { start: 180 };
  const lines = text
    .split('\n')
    .map((str, i) => ({ str, i }))
    .filter((l) => l.str.trim());
  if (!lines.length) throw Error('输入文字后即可预览。');
  if (lines.length > 50 || text.length > 2000) throw Error('这段文字太长，请分成多张图。');
  const clamp = (v) => Math.max(0, Math.min(1, v)),
    smooth = (v) => ((v = clamp(v)), v * v * (3 - 2 * v));
  const font = (size) =>
    weight + ' ' + size + 'px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';
  const off = document.createElement('canvas');
  off.width = W;
  const g = off.getContext('2d');
  const gr = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

  // Keep manual line breaks and blank-line spacing. Fit the entire block, never break a grapheme.
  let size = requestedSize;
  const lineCount = lines.at(-1).i + 1;
  function fits(n) {
    g.font = font(n);
    return (
      (lineCount - 1) * n * spacing + 1.4 * n < H - 4 &&
      lines.every(
        ({ str }) =>
          g.measureText(str).width + n * (1.65 + cfg.size / 200 + Math.max(0, cfg.dot - 100) / 140) < W - 4,
      )
    );
  }
  if (!fits(size)) {
    let lo = 3,
      hi = size;
    while (hi - lo > 1) {
      const m = Math.floor((hi + lo) / 2);
      if (fits(m)) lo = m;
      else hi = m;
    }
    size = lo;
    if (size < 4 || !fits(size)) throw Error('画面放不下这段文字，请缩短文案或调整分行。');
  }
  off.height = Math.max(80, 2 * Math.ceil(size * 1.5));
  const midY = off.height / 2;
  g.font = font(size);
  const gap = size * spacing,
    firstY = Math.ceil(size * 0.75),
    anchorX = Math.ceil(size * 0.6);
  const maxWidth = Math.max(...lines.map(({ str }) => g.measureText(str).width));
  const factor = { left: 0, center: 0.5, right: 1 }[align];
  const r = (size * cfg.size) / 200,
    lag = cfg.lag / 1000,
    soft = cfg.soft / 1000;
  const cadence = 0.752 + cfg.turn / 1000;
  const rows = lines.map(({ str, i: lineIndex }, i) => {
    const w = g.measureText(str).width,
      x = anchorX + Math.round((maxWidth - w) * factor),
      y = firstY + lineIndex * gap;
    const a0 = i * cadence,
      turn = i + 1 < lines.length ? cfg.turn / 1000 : 0,
      deadline = a0 + 0.752 + turn;
    const p = cfg;
    const maxSpan = Math.max(0.085, deadline - a0 - turn);
    const span = maxSpan * (0.96 - (0.68 * (p.speed - 65)) / 165);
    const t0 = a0,
      t1 = t0 + span;
    const L = Math.min(lag, 0.39 * (deadline - a0)),
      S = Math.min(soft, 0.56 * (deadline - a0));
    const end = x + w + r + 0.16 * size;
    const walk = (u) => {
      u = clamp(u);
      return u + ((smooth(u) - u) * p.ease) / 100;
    };
    const pos = (t) => x + 0.18 * r + (end - x - 0.18 * r) * walk((t - t0) / span);
    const dist = (p.gap / 100) * size;
    const cuts = [0];
    for (const { index, segment } of gr.segment(str)) {
      cuts.push(Math.round(x + g.measureText(str.slice(0, index + segment.length)).width));
    }
    cuts[cuts.length - 1] = off.width;
    const finish = Math.min(deadline + 0.007, t1 + L + S);
    return { str, x, y, w, r, t0, t1, span, size, end, turn, pos, walk, L, S, dist, cuts, finish };
  });
  // Keep the original V3 timing and ink mask. Size the visible disc to the rendered ink.
  for (const row of rows) {
    const { sheet, top } = (row.ink = splitInk(row));
    row.diameter = ((sheet.height - 2) * cfg.dot) / 100;
    row.cy = Math.round(row.y) + top + sheet.height / 2 - midY;
    if (row.diameter <= 0 || !row.ink.parts.length) throw Error('没有可见字形');
  }
  const last = rows.at(-1);
  const exit = Math.min(last.t0 + 0.712, last.t1 + last.L * (1 - cfg.cover / 100) + 0.44);
  const stillFrame = Math.ceil(60 * (timing.start / 1000 + Math.max(last.finish, exit + 0.115)));
  // Shape the whole line once. In a kerned pair like Wo, both letters can
  // occupy the same columns. Keep every connected stroke on a single sprite.
  function splitInk(row) {
    const { str, x, w, size, cuts } = row;
    const canvas = document.createElement('canvas');
    const W = (canvas.width = off.width),
      H = (canvas.height = off.height);
    const c = canvas.getContext('2d', { willReadFrequently: true });
    c.font = font(size);
    c.fillStyle = color;
    c.fillText(str, x, midY + size * 0.32);
    const pixels = c.getImageData(0, 0, W, H).data;
    const seen = new Uint8Array(W * H),
      queue = new Int32Array(W * H);
    const cells = cuts.slice(1).map((end, i) => ({
      a: Math.max(x, cuts[i]),
      b: Math.min(x + w, end),
      lo: W,
      hi: 0,
      ink: [],
    }));
    let top = H,
      bottom = 0;
    for (let start = 0; start < seen.length; start++) {
      if (seen[start] || !pixels[start * 4 + 3]) continue;
      let count = 1,
        lo = W,
        hi = 0;
      seen[start] = 1;
      queue[0] = start;
      for (let j = 0; j < count; j++) {
        const p = queue[j],
          u = p % W,
          v = (p / W) | 0;
        lo = Math.min(lo, u);
        hi = Math.max(hi, u + 1);
        top = Math.min(top, v);
        bottom = Math.max(bottom, v + 1);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const q = p + dy * W + dx;
            if (u + dx < 0 || u + dx >= W || seen[q] || !pixels[q * 4 + 3]) continue;
            seen[q] = 1;
            queue[count++] = q;
          }
      }
      // Dots and accents follow their base. A ligature crossing the centers
      // of adjacent cells scales as one, together with any detached marks.
      const mid = (lo + hi) / 2;
      let i = 0;
      while (i + 1 < cells.length && cells[i].b <= mid) i++;
      const cell = cells[i];
      cell.lo = Math.min(cell.lo, lo);
      cell.hi = Math.max(cell.hi, hi);
      cell.ink.push(queue.slice(0, count));
      for (let j = 1; j < cells.length; j++) {
        const prev = cells[j - 1],
          next = cells[j];
        if (lo <= (prev.a + prev.b) / 2 && hi >= (next.a + next.b) / 2) next.join = true;
      }
    }
    const groups = [];
    for (const cell of cells) {
      if (!cell.join) {
        groups.push(cell);
        continue;
      }
      const last = groups.at(-1);
      last.b = cell.b;
      last.lo = Math.min(last.lo, cell.lo);
      last.hi = Math.max(last.hi, cell.hi);
      last.ink.push(...cell.ink);
    }
    // Leave transparent padding so bilinear filtering can't borrow a neighbour.
    const parts = groups.filter((cell) => cell.ink.length);
    let width = 0;
    for (const part of parts) {
      part.sx = width;
      part.lo--;
      part.hi++;
      width += part.hi - part.lo;
    }
    const sheet = document.createElement('canvas');
    sheet.width = Math.max(1, width);
    sheet.height = Math.max(1, bottom - top + 2);
    top--;
    const pen = sheet.getContext('2d'),
      im = pen.createImageData(sheet.width, sheet.height);
    for (const part of parts) {
      for (const component of part.ink)
        for (const p of component) {
          const q = (((p / W) | 0) - top) * width + (p % W) - part.lo + part.sx;
          im.data[4 * q] = pixels[4 * p];
          im.data[4 * q + 1] = pixels[4 * p + 1];
          im.data[4 * q + 2] = pixels[4 * p + 2];
          im.data[4 * q + 3] = pixels[4 * p + 3];
        }
      delete part.ink;
    }
    pen.putImageData(im, 0, 0);
    return { parts, sheet, top };
  }
  function growEdge(row, left, right) {
    const { parts, sheet, top } = (row.ink ??= splitInk(row));
    const initial = cfg.initialScale / 100,
      h = sheet.height,
      y = Math.round(row.y);
    ctx.save();
    ctx.globalAlpha *= g.globalAlpha;
    g.globalAlpha = 1;
    for (const { a, b, lo, hi, sx } of parts) {
      if (lo >= right) continue;
      const w = hi - lo;
      if (hi <= left) {
        ctx.drawImage(sheet, sx, 0, w, h, lo, y + top - midY, w, h);
        continue;
      }
      // Apply the original screen-space feather before scaling this whole glyph.
      g.clearRect(lo, top, w, h);
      g.drawImage(sheet, sx, 0, w, h, lo, top, w, h);
      // Keep color emoji intact while fading the ink.
      g.globalCompositeOperation = 'destination-in';
      g.fillRect(lo, top, w, h);
      g.globalCompositeOperation = 'source-over';
      const progress = smooth((right - a) / Math.max(0.01, right - left + b - a));
      const scale = initial + (1 - initial) * progress,
        center = (a + b) / 2;
      ctx.drawImage(
        off,
        lo,
        top,
        w,
        h,
        center + (lo - center) * scale,
        y + (top - midY) * scale,
        w * scale,
        h * scale,
      );
    }
    ctx.restore();
  }
  function printRow(row, t, first) {
    const { x, y, w, r, size, str, t0, t1, span, pos, S, L, dist, finish } = row;
    if (t < t0) return;
    const base = midY + size * 0.32;
    g.globalAlpha = 1;
    g.clearRect(0, 0, off.width, off.height);
    g.font = font(size);
    g.fillStyle = color;
    g.textBaseline = 'alphabetic';
    if (t >= finish) g.fillText(str, x, base);
    else {
      // Reveal the fixed, already typeset line in the wake of the leading disc.
      const edge = (time) =>
        pos(time) - r - dist + (dist + size * 0.2) * smooth((time - t0 - span * 0.78) / (0.22 * span));
      const tail = Math.min(t1 + L + S, finish);
      const time = t0 + ((t - t0) * (t1 + L + S - t0)) / (tail - t0);
      // Blend the previous time-based mask into a spatial feather inside the disc.
      // The trailing tangent must be opaque at full coverage, even on a fast sweep.
      const mix = cfg.cover / 100,
        center = pos(t);
      const left = (1 - mix) * edge(time - L - S) + mix * (center - r);
      const right = (1 - mix) * edge(time - L) + mix * (center + 0.55 * r);
      if (mix && first) {
        g.globalAlpha = 1 - mix * (1 - smooth((t - t0) / 0.098));
      }
      if (right < x - 4) return;
      const grad = g.createLinearGradient(Math.min(left, right - 0.1), 0, right, 0);
      grad.addColorStop(0, '#fff');
      grad.addColorStop(0.32, '#ffffffc9');
      grad.addColorStop(0.69, '#ffffff39');
      grad.addColorStop(1, '#fff0');
      g.fillStyle = grad;
      return growEdge(row, left, right);
    }
    ctx.drawImage(off, 0, Math.round(y) - midY);
  }
  function draw(ms) {
    const t = (ms - timing.start) / 1000;
    ctx.clearRect(-leadX, -leadY, canvas.width, canvas.height);
    if (t < 0) return;
    let x, y, r;
    ctx.save();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (t < row.t0) {
        if (t < rows[i - 1].t1) break;
        const prev = rows[i - 1],
          u = smooth((t - row.t0 + prev.turn) / Math.max(0.001, prev.turn)),
          v = 1 - u;
        const to = row.pos(row.t0),
          h = v ** 3 + 3 * v * v * u * 1.18 + 3 * v * u * u * 0.22;
        x = to + (prev.end - to) * h;
        y = prev.cy + (row.cy - prev.cy) * (1 - v ** 3);
        r = (prev.diameter + (row.diameter - prev.diameter) * u) / 2;
        break;
      }
      printRow(row, t, i === 0);
      x = row.pos(t);
      y = row.cy;
      r = row.diameter / 2;
    }
    const alpha = smooth(t / 0.098),
      out = smooth((t - exit) / 0.115);
    if (out < 1) {
      ctx.globalAlpha *= alpha * (1 - out);
      if (alpha < 0.99) ctx.filter = 'blur(' + (1 - alpha) * 11 + 'px)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  // At least three seconds. Allow a complete still after the last line.
  const count = Math.max(180, stillFrame + 48),
    still = count - 30;
  const textBox = [Infinity, Infinity, 0, 0];
  for (const row of rows) {
    const ink = row.ink,
      top = Math.round(row.y) + ink.top + 1 - midY;
    textBox[0] = Math.min(textBox[0], ...ink.parts.map((p) => p.lo + 1));
    textBox[1] = Math.min(textBox[1], top);
    textBox[2] = Math.max(textBox[2], ...ink.parts.map((p) => p.hi - 1));
    textBox[3] = Math.max(textBox[3], top + ink.sheet.height - 2);
  }
  const bounds = textBox.slice();
  const expand = (x, y, r) => {
    bounds[0] = Math.min(bounds[0], Math.floor(x - r));
    bounds[1] = Math.min(bounds[1], Math.floor(y - r));
    bounds[2] = Math.max(bounds[2], Math.ceil(x + r));
    bounds[3] = Math.max(bounds[3], Math.ceil(y + r));
  };
  for (const [j, row] of rows.entries()) {
    const r = row.diameter / 2;
    expand(row.pos(row.t0), row.cy, r);
    expand(row.end, row.cy, r);
    if (j) {
      const prev = rows[j - 1],
        to = row.pos(row.t0);
      for (let k = 0; k <= 50; k++) {
        const u = k / 50,
          v = 1 - u,
          h = v ** 3 + 3 * v * v * u * 1.18 + 3 * v * u * u * 0.22;
        expand(
          to + (prev.end - to) * h,
          prev.cy + (row.cy - prev.cy) * (1 - v ** 3),
          (prev.diameter + (row.diameter - prev.diameter) * u) / 2,
        );
      }
    }
  }
  // The local text canvas can be extended to leave room for the arc and entrance blur.
  const pad = 40;

  const leadX = pad - Math.min(0, bounds[0]),
    leadY = pad - Math.min(0, bounds[1]);
  canvas.width = Math.ceil(bounds[2] + leadX + pad);
  canvas.height = Math.ceil(bounds[3] + leadY + pad);
  ctx.translate(leadX, leadY);
  let lastFrame = -1;
  function paint(g, frame, x, y) {
    const n = Math.max(0, Math.min(frame, stillFrame));
    if (lastFrame !== n) {
      draw((1000 * n) / 60);
      lastFrame = n;
    }
    g.drawImage(canvas, x - anchorX - leadX, y - firstY - leadY);
  }
  return {
    size,
    anchorX,
    firstY,
    rows,
    textBox,
    bounds,
    paint,
    count,
    still,
    stillFrame,
    compare: Math.round(60 * (timing.start / 1000 + last.t1 + 0.052)),
  };
}
