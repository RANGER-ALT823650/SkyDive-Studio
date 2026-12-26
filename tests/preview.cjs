// Browser integration checks. Use a real temporary directory handle in file:// IndexedDB.
// Substitute only the system picker, which cannot be driven in headless Chrome.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function checkPreview(b, dir) {
  const context = await b.newContext();
  const url = pathToFileURL(path.join(__dirname, '../index.html')).href;
  let page = await context.newPage();
  await page.goto(url);
  const expectSweep = async (text) => {
    await page.waitForFunction(
      (s) => !dirty && flow?.rows[0].str === s && playing && frame >= 13 && frame < flow.stillFrame,
      text,
      { timeout: 3000 },
    );
    const start = await page.evaluate(() => frame);
    await page.waitForFunction((n) => frame > n && playing, start, { timeout: 1500 });
    await page.click('#showCover');
  };

  // First edit, repeated spaces, non-breaking and ideographic spaces, mixed Emoji.
  for (const text of ['Sky Dive', 'A  B', '你　好', '你好 🤟🏼', 'Sky\u00a0Dive']) {
    await page.fill('#words', text);
    await expectSweep(text);
  }
  await page.fill('#words', '');
  await page.locator('#words').pressSequentially('A B', { delay: 55 });
  await expectSweep('A B');
  await page.evaluate(() => {
    const field = $('words');
    field.setRangeText('粘贴  带 空格', 0, field.value.length);
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
  });
  await expectSweep('粘贴  带 空格');
  await page.fill('#words', '');
  await page.waitForFunction(() => !dirty && !flow);
  await page.focus('#words');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.imeSetComposition', { text: 'ni hao', selectionStart: 6, selectionEnd: 6 });
  await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() => playing), false);
  await cdp.send('Input.insertText', { text: '你 好' });
  await expectSweep('你 好');
  await page.fill('#words', '封面 测试');
  await page.waitForFunction(() => !dirty);
  await page.click('#showCover');
  await page.waitForTimeout(450);
  assert(await page.evaluate(() => !playing && frame === flow.still));

  const folder = fs.mkdtempSync(path.join(dir, '导出目录-'));
  await page.evaluate(() => {
    window.addEventListener(
      'drop',
      async (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.tempHandle = await e.dataTransfer.items[0].getAsFileSystemHandle();
      },
      { capture: true, once: true },
    );
  });
  for (const type of ['dragEnter', 'dragOver', 'drop']) {
    await cdp.send('Input.dispatchDragEvent', {
      type,
      x: 80,
      y: 200,
      data: { items: [], files: [folder], dragOperationsMask: 1 },
    });
  }
  await page.waitForFunction(() => window.tempHandle?.kind === 'directory');
  await page.evaluate(() => {
    window.showDirectoryPicker = async () => window.tempHandle;
    // No need to encode a full movie or request disk writes during this picker test.
    window.VideoEncoder = undefined;
  });
  await page.click('[data-export=live]');
  await page.waitForFunction(async () => {
    const db = await new Promise((resolve) => {
      const req = indexedDB.open('SkyDiveStudio-exports');
      req.onsuccess = () => resolve(req.result);
    });
    const saved = await new Promise((resolve) => {
      const req = db
        .transaction('locations')
        .objectStore('locations')
        .get('skydive-live:' + location.pathname);
      req.onsuccess = () => resolve(req.result);
    });
    db.close();
    return saved && (await saved.isSameEntry(window.tempHandle));
  });
  await page.close();
  page = await context.newPage();
  await page.goto(url);
  const label = page.locator('header > .last-folder');
  await label.waitFor();
  assert((await label.innerText()).includes(path.basename(folder)));
  await page.evaluate(() => {
    window.calls = [];
    window.showDirectoryPicker = async ({ startIn, id }) => {
      window.calls.push([startIn?.name, id, startIn?.kind]);
      if (window.stale && startIn) throw new DOMException('gone', 'NotFoundError');
      throw new DOMException('cancel', 'AbortError');
    };
  });
  await page.click('[data-export=live]');
  await page.waitForFunction(() => !working);
  assert.deepEqual(await page.evaluate(() => window.calls), [[path.basename(folder), 'sky-dive', 'directory']]);
  assert.match(await page.locator('#exportStatus').innerText(), /取消/);
  await page.evaluate(() => {
    window.stale = true;
  });
  await page.click('[data-export=live]');
  await page.waitForFunction(() => !working);
  assert.equal(await page.evaluate(() => window.calls.length), 3);
  assert(await page.evaluate(() => !window.calls.at(-1)[0]));
  assert((await label.innerText()).includes(path.basename(folder)));
  await context.close();
  console.log('First preview and export location checks passed');
}
module.exports = checkPreview;
