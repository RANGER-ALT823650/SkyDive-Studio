// A local, deterministic sample. No customer images are bundled with the editor.
function landscape() {
  const c = document.createElement('canvas'),
    w = (c.width = 1080),
    h = (c.height = 1920),
    g = c.getContext('2d');
  let seed = 245358;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const grad = (y, z, stops) => {
    let q = g.createLinearGradient(0, y, 0, z);
    for (const [at, color] of stops) q.addColorStop(at, color);
    return q;
  };
  function glow(x, y, r, col) {
    let q = g.createRadialGradient(x, y, 1, x, y, r);
    q.addColorStop(0, col);
    q.addColorStop(1, col.slice(0, 7) + '00');
    g.fillStyle = q;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const horizon = 1320,
    sun = 736;
  g.fillStyle = grad(0, horizon, [
    [0, '#09162f'],
    [0.27, '#25468a'],
    [0.52, '#6d83bc'],
    [0.69, '#d99aa9'],
    [0.8, '#ffb581'],
    [1, '#ffe9b2'],
  ]);
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 360; i++) {
    g.globalAlpha = 0.13 + rand() * 0.8;
    g.fillStyle = '#fff5e6';
    g.beginPath();
    g.arc(rand() * w, Math.pow(rand(), 1.35) * 680, 0.45 + rand() ** 4 * 1.85, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  for (const [x, y, s] of [
    [833, 260, 1],
    [216, 145, 0.5],
    [920, 536, 0.6],
  ]) {
    glow(x, y, 27 * s, '#a6d5ff70');
    g.fillStyle = '#fff';
    g.beginPath();
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4,
        r = (j % 2 ? 2 : 13) * s;
      g.lineTo(x + Math.sin(a) * r, y + Math.cos(a) * r);
    }
    g.fill();
  }
  glow(sun, 953, 415, '#ffa252aa');
  glow(sun, 953, 195, '#ffcd79bb');
  g.fillStyle = '#fff6cf';
  g.beginPath();
  g.arc(sun, 956, 94, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 32; i++) {
    const x = rand() * 1450 - 200,
      y = 633 + rand() * 422,
      l = 40 + rand() * 480;
    for (let j = 0; j < 34; j++) {
      g.fillStyle = 'rgba(255,202,189,' + (0.008 + rand() * 0.036) + ')';
      g.beginPath();
      const dx = (rand() - 0.5) * l;
      g.ellipse(
        x + dx,
        y - dx * 0.053 + rand() ** 2 * 19,
        l * (0.05 + rand() * 0.29),
        rand() * 3.5,
        -0.05,
        0,
        7,
      );
      g.fill();
    }
  }
  const ridge = (points, jitter, fill, trees = 0) => {
    const heights = [];
    function split(x, y, u, v, a) {
      if (u - x <= 1) {
        heights[x] = y;
        return;
      }
      const z = (x + u) >> 1,
        m = (y + v) / 2 + a * (rand() - 0.5);
      split(x, y, z, m, a * 0.624);
      split(z, m, u, v, a * 0.624);
    }
    for (let i = 1; i < points.length; i++) split(...points[i - 1], ...points[i], jitter);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i < w; i++) {
      const y = heights[i];
      g.lineTo(i, y);
      if (trees && rand() < 0.37) {
        const z = rand() * trees;
        g.lineTo(i + 1, y - z * 0.64);
        g.lineTo(i + 2, y - z);
        g.lineTo(i + 4, y);
      }
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
  };
  ridge(
    [
      [0, 1048],
      [165, 938],
      [300, 1010],
      [424, 984],
      [620, 1090],
      [770, 1040],
      [927, 1070],
      [1080, 893],
    ],
    40,
    '#ae7790',
  );
  ridge(
    [
      [0, 1080],
      [215, 1050],
      [478, 1147],
      [609, 1115],
      [688, 1166],
      [867, 1068],
      [1080, 1018],
    ],
    44,
    '#835f83',
  );
  ridge(
    [
      [0, 937],
      [205, 1085],
      [330, 1110],
      [565, 1220],
      [745, 1255],
      [905, 1207],
      [1080, 1159],
    ],
    35,
    '#524d78',
    7,
  );
  ridge(
    [
      [0, 1320],
      [368, 1297],
      [572, 1254],
      [722, 1218],
      [889, 1135],
      [1080, 1098],
    ],
    27,
    '#383e68',
    10,
  );
  ridge(
    [
      [0, 1070],
      [170, 1169],
      [430, 1251],
      [584, 1315],
      [1080, 1323],
    ],
    25,
    '#222e55',
    19,
  );
  g.fillStyle = grad(horizon, h, [
    [0, '#ffbc95'],
    [0.17, '#a88098'],
    [0.52, '#535680'],
    [1, '#101c39'],
  ]);
  g.fillRect(0, horizon, w, h - horizon);
  for (let i = 0; i < 6500; i++) {
    const y = rand(),
      a = rand(),
      x = rand() * w;
    const light = Math.abs(x - sun) < (rand() ** 2 * 155 + 32) * (y + 0.42);
    g.fillStyle = light
      ? 'rgba(255,224,160,' + rand() * 0.72 * (1 - y) + ')'
      : rand() > 0.55
        ? '#fbbfa226'
        : '#1424492b';
    g.fillRect(x, horizon + y * (h - horizon), a * a * 70 + 3, 0.5 + rand() * 2.9);
  }
  for (const [x, y, s] of [
    [510, 795, 1],
    [584, 762, 0.72],
    [455, 821, 0.5],
  ]) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.fillStyle = '#242345';
    g.beginPath();
    g.moveTo(-27, -7);
    g.quadraticCurveTo(-9, -10, 0, 1);
    g.quadraticCurveTo(8, -10, 24, -13);
    g.quadraticCurveTo(9, -5, 1, 7);
    g.quadraticCurveTo(-11, -5, -27, -7);
    g.fill();
    g.restore();
  }
  g.save();
  g.beginPath();
  g.rect(0, 0, w, 1360);
  g.clip();
  ridge(
    [
      [0, 1139],
      [164, 1277],
      [383, 1339],
      [461, 1359],
      [1080, 1373],
    ],
    15,
    '#122544',
    32,
  );
  g.restore();
  g.fillStyle = grad(1350, h, [
    [0, '#1a244500'],
    [1, '#08132b94'],
  ]);
  g.fillRect(0, 1350, w, 570);
  ridge(
    [
      [0, 1774],
      [311, 1680],
      [597, 1602],
      [787, 1542],
      [1080, 1399],
    ],
    39,
    '#0c1c34',
    43,
  );
  ridge(
    [
      [0, 1466],
      [181, 1576],
      [356, 1717],
      [680, 1815],
      [1080, 1849],
    ],
    40,
    '#071326',
    85,
  );
  const im = g.getImageData(0, 0, w, h),
    p = im.data;
  for (let i = 0; i < p.length; i += 4) {
    const noise = (rand() + rand() - 1) * 10;
    for (let k = 0; k < 3; k++) p[i + k] += noise;
  }
  g.putImageData(im, 0, 0);
  return c;
}
