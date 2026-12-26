// Open the actual standalone file with Chrome. Test output is private and temporary.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { pathToFileURL } = require('node:url'),
  { execFileSync: run } = require('node:child_process');
const assert = require('node:assert/strict');
function driver() {
  try {
    return require('playwright-core');
  } catch {}
  const root = path.join(os.homedir(), '.npm/_npx');
  for (const f of fs.readdirSync(root)) {
    const lib = path.join(root, f, 'node_modules/playwright-core');
    if (fs.existsSync(lib)) return require(lib);
  }
  throw Error('需要 playwright-core');
}
async function test() {
  const b = await driver().chromium.launch({ channel: 'chrome' });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-check-'));
  try {
    await require('./preview.cjs')(b, dir);
    const page = await b.newPage({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(__dirname, '../index.html')).href);
    const settings = () => page.evaluate(() => config());
    const flush = () => page.waitForFunction(() => !dirty && !!flow);
    const download = async (sel, name) => {
      const event = page.waitForEvent('download', { timeout: 45000 });
      await page.click(sel);
      const d = await event;
      const out = path.join(dir, name);
      await d.saveAs(out);
      return out;
    };
    const defaults = await settings();
    assert.equal(defaults.speed, 104);
    assert.equal(defaults.cover, 81);
    assert.equal(await page.evaluate(() => flow.count), 180);
    const screen = page.locator('#screen');
    const r = await screen.boundingBox();
    await page.mouse.move(r.x + r.width * 0.25, r.y + r.height * 0.24);
    await page.mouse.down();
    await page.mouse.move(r.x + r.width * 0.32, r.y + r.height * 0.41);
    await page.mouse.up();
    const moved = await settings();
    assert(moved.x > defaults.x && moved.y > defaults.y);
    await page.keyboard.press('Shift+ArrowRight');
    assert.equal((await settings()).x, moved.x + 10);
    for (const [name, value] of Object.entries({
      speed: 140,
      lag: 120,
      turn: 310,
      cover: 99,
      gap: 32,
      size: 100,
      soft: 140,
      ease: 50,
      initialScale: 43,
      dot: 88,
    })) {
      await page.fill('#' + name, String(value));
      assert.equal((await settings())[name], value);
    }
    await page.click('#reset');
    assert.deepEqual(await settings(), { ...defaults, x: moved.x + 10, y: moved.y });
    await page.fill('#words', '第一行\n\n🤟🏼🤟🏼🤟🏼🤟🏼🤟🏼\nWo 你好');
    await flush();
    const layout = await page.evaluate(() => ({
      rows: flow.rows.map((r) => [r.ink.parts.length, r.y]),
      count: flow.count,
    }));
    assert.equal(layout.rows.length, 3);
    assert.equal(layout.rows[1][0], 5);
    assert(layout.count > 180);
    assert(layout.rows[1][1] - layout.rows[0][1] > layout.rows[2][1] - layout.rows[1][1]);
    await page.click('[data-align=center]');
    await page.selectOption('#ratio', '1:1');
    await page.fill('#crop', '81');
    await page.fill('#speed', '160');
    await flush();
    const saved = await settings();
    const project = await download('#save', 'test.skydive');
    await page.click('#example');
    await page.setInputFiles('#file', project);
    await page.waitForFunction(() => state.speed === 160, undefined, { timeout: 8000 });
    assert.deepEqual(await settings(), saved);
    await page.click('#more');
    const picture = await download('#poster', 'test.png');
    await page.setInputFiles('#file', picture);
    await page.waitForFunction(() => source === 'test.png');
    await page.fill('#words', '');
    await page.waitForFunction(() => !flow);
    await page.fill('#words', '夏天\n🤟🏼');
    await flush();
    await page.click('#reset');
    await page.click('#showCover');
    const first = await download('[data-export=mp4]', 'a.mp4');
    await page.fill('#words', '再见\n小城\n🤟🏼');
    await flush();
    const second = await download('[data-export=mp4]', 'b.mp4');
    await page.click('#more');
    const zip = await download('[data-export=zip]', 'live.zip');
    run('unzip', ['-t', zip]);
    run('unzip', ['-q', zip, '-d', dir]);
    const files = fs.readdirSync(dir);
    const mov = path.join(
        dir,
        files.find((f) => f.endsWith('.MOV')),
      ),
      jpg = mov.slice(0, -3) + 'JPG';
    const digest = (f) =>
      run('ffmpeg', ['-v', 'error', '-xerror', '-i', f, '-map', '0:v', '-f', 'streamhash', '-']).toString();
    assert.equal(digest(second), digest(mov));
    assert.notEqual(digest(first), digest(second));
    if (process.platform === 'darwin')
      run('swift', ['-suppress-warnings', path.join(__dirname, 'verify.swift'), jpg, mov], {
        stdio: 'inherit',
      });
    for (const width of [320, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'overflow at ' + width,
      );
    }
    assert.deepEqual(errors, []);
    console.log('Studio checks passed');
  } finally {
    await b.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
