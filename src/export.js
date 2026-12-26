// Offline H.264 and Apple Live Photo export. A snapshot freezes edits during encoding.
(() => {
  'use strict';
  const bytes = (...v) => Uint8Array.of(...v),
    ascii = (s) => new TextEncoder().encode(s);
  const u16 = (n) => bytes(n >>> 8, n),
    u32 = (n) => bytes(n >>> 24, n >>> 16, n >>> 8, n),
    zero = (n) => new Uint8Array(n);
  function join(...parts) {
    const out = zero(parts.reduce((n, p) => n + p.length, 0));
    let i = 0;
    for (const p of parts) {
      out.set(p, i);
      i += p.length;
    }
    return out;
  }
  const box = (type, ...parts) => join(u32(8 + parts.reduce((n, p) => n + p.length, 0)), ascii(type), ...parts);
  const full = (type, ...parts) => box(type, u32(0), ...parts);
  const ints = (...v) => join(...v.map(u32));
  const matrix = ints(65536, 0, 0, 0, 65536, 0, 0, 0, 1 << 30);
  const fps = 60,
    tick = 10,
    scale = fps * tick;
  const stamp = () => Math.floor(Date.now() / 1000) + 2082844800;
  function movie({ samples, keys, config, colors, W, H, still }, id) {
    const count = samples.length,
      duration = count * tick;
    const live = !!id,
      now = stamp(),
      time = ints(now, now),
      width = W * 65536,
      height = H * 65536;
    const ftyp = live
      ? box('ftyp', ascii('qt  '), u32(0), ascii('qt  '))
      : box('ftyp', ascii('isom'), u32(512), ascii('isomiso2avc1mp41'));
    const mvhd = full(
      'mvhd',
      time,
      ints(scale, duration, 65536),
      u16(256),
      zero(10),
      matrix,
      zero(24),
      u32(live ? 3 : 2),
    );
    const offset = ftyp.length + 8;
    const videoSize = samples.reduce((n, a) => n + a.length, 0);
    const marker = live ? join(ints(9, 1), bytes(0)) : zero(0);
    const dataRef = full('dref', u32(1), box(live ? 'alis' : 'url ', u32(1)));
    const dataHandler = box('hdlr', u32(0), ascii('dhlralisappl'), zero(8), bytes(0));
    function track(meta) {
      const n = meta ? 1 : count,
        delay = meta ? still * tick : 0;
      const tkhd = box(
        'tkhd',
        u32(live ? 15 : 7),
        time,
        ints(meta ? 2 : 1, 0, delay + n * tick),
        zero(16),
        matrix,
        meta ? zero(8) : ints(width, height),
      );
      const edts = box(
        'edts',
        full('elst', u32(meta ? 2 : 1), meta ? ints(delay, -1, 65536) : zero(0), ints(n * tick, 0, 65536)),
      );
      const mdhd = full('mdhd', time, ints(scale, n * tick), u16(0x55c4), u16(0));
      const hdlr = full(
        'hdlr',
        live ? ascii('mhlr') : zero(4),
        ascii(meta ? 'meta' : 'vide'),
        live ? ascii('appl') : zero(4),
        zero(8),
        bytes(0),
      );
      const header = meta
        ? box('gmhd', full('gmin', u16(64), u16(32768), u16(32768), u16(32768), zero(4)))
        : box('vmhd', u32(1), zero(8));
      const entry = meta
        ? box(
            'mebx',
            zero(6),
            u16(1),
            box(
              'keys',
              box(
                '\0\0\0\x01',
                box('keyd', ascii('mdtacom.apple.quicktime.still-image-time')),
                box('dtyp', ints(0, 65)),
              ),
            ),
          )
        : box(
            'avc1',
            zero(6),
            u16(1),
            zero(16),
            u16(W),
            u16(H),
            ints(72 << 16, 72 << 16, 0),
            u16(1),
            zero(32),
            u16(24),
            u16(65535),
            box('avcC', config),
            box('colr', ascii(live ? 'nclc' : 'nclx'), ...colors.map(u16), live ? zero(0) : bytes(0)),
            box('pasp', ints(1, 1)),
          );
      const stbl = box(
        'stbl',
        full('stsd', u32(1), entry),
        full('stts', ints(1, n, tick)),
        meta ? zero(0) : full('stss', ints(keys.length, ...keys)),
        full('stsc', ints(1, 1, n, 1)),
        meta ? full('stsz', ints(9, 1)) : full('stsz', ints(0, n, ...samples.map((a) => a.length))),
        full('stco', ints(1, offset + (meta ? videoSize : 0))),
      );
      return box(
        'trak',
        tkhd,
        edts,
        box('mdia', mdhd, hdlr, box('minf', header, live ? dataHandler : zero(0), box('dinf', dataRef), stbl)),
      );
    }
    const meta = live
      ? box(
          'meta',
          full('hdlr', zero(4), ascii('mdta'), zero(14)),
          full('keys', u32(1), box('mdta', ascii('com.apple.quicktime.content.identifier'))),
          box('ilst', box('\0\0\0\x01', box('data', ints(1, 0), ascii(id)))),
        )
      : zero(0);
    return new Blob(
      [
        ftyp,
        u32(8 + videoSize + marker.length),
        ascii('mdat'),
        ...samples,
        marker,
        box('moov', mvhd, track(false), live ? track(true) : zero(0), meta),
      ],
      { type: live ? 'video/quicktime' : 'video/mp4' },
    );
  }
  // Big-endian TIFF, ExifIFD and Apple MakerNote tag 17. All offsets within the
  // MakerNote are relative to its own header. The matching MOV uses a timed mebx sample.
  async function pairedJPEG({ cover: jpeg, W, H }, id) {
    const note = join(
      ascii('Apple iOS\0'),
      u16(1),
      ascii('MM'),
      u16(1),
      u16(17),
      u16(2),
      ints(37, 32, 0),
      ascii(id),
      bytes(0),
    );
    const field = (tag, type, len, value) => join(u16(tag), u16(type), ints(len, value));
    const exif = join(
      ascii('Exif\0\0MM'),
      u16(42),
      u32(8),
      u16(1),
      field(0x8769, 4, 1, 26),
      u32(0),
      u16(4),
      field(0x927c, 7, note.length, 80),
      field(0xa001, 3, 1, 65536),
      field(0xa002, 4, 1, W),
      field(0xa003, 4, 1, H),
      u32(0),
      note,
      bytes(0),
    );
    const a = new Uint8Array(await jpeg.arrayBuffer());
    const start = a[2] === 255 && a[3] === 224 ? 4 + a[4] * 256 + a[5] : 2;
    return new Blob([a.subarray(0, start), bytes(255, 225), u16(exif.length + 2), exif, a.subarray(start)], {
      type: 'image/jpeg',
    });
  }
  async function encode({ W, H, x, y, flow, background }, progress) {
    const { count, still, stillFrame } = flow;
    if (!window.VideoEncoder) throw Error('请在这台 Mac 上用新版 Chrome 打开预览。');
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d', { alpha: false });
    const rate = Math.min(65000000, Math.max(8000000, Math.round(W * H * 12)));
    const options = {
      codec: W * H > 3500000 ? 'avc1.640034' : 'avc1.640033',
      width: W,
      height: H,
      framerate: fps,
      bitrate: rate,
      latencyMode: 'realtime',
      avc: { format: 'avc' },
    };
    if (!(await VideoEncoder.isConfigSupported(options)).supported)
      throw Error('当前浏览器不支持这个尺寸的 H.264 编码，请使用 Mac 上的 Chrome。');
    const samples = [],
      keys = [];
    let config,
      colors = [1, 1, 1],
      failure,
      cover;
    const encoder = new VideoEncoder({
      error: (e) => (failure = e),
      output(chunk, meta) {
        if (chunk.timestamp !== Math.round((samples.length * 1e6) / fps))
          failure = Error('编码帧顺序异常，请使用 Chrome。');
        const cfg = meta?.decoderConfig;
        if (cfg?.description) {
          config = new Uint8Array(cfg.description);
          const c = cfg.colorSpace;
          if (c)
            colors = [
              c.primaries === 'bt470bg' ? 5 : 1,
              c.transfer === 'iec61966-2-1' ? 13 : 1,
              c.matrix === 'smpte170m' ? 6 : c.matrix === 'bt470bg' ? 5 : 1,
            ];
        }
        const v = zero(chunk.byteLength);
        chunk.copyTo(v);
        if (chunk.type === 'key') keys.push(samples.length + 1);
        samples.push(v);
      },
    });
    try {
      encoder.configure(options);
      for (let i = 0; i < count; i++) {
        const started = performance.now();
        while (encoder.encodeQueueSize > 5 && !failure) {
          if (performance.now() - started > 30000) throw Error('编码超时，请降低输出分辨率后重试。');
          await new Promise((r) => setTimeout(r, 5));
        }
        if (failure) throw failure;
        if (i <= stillFrame) {
          g.drawImage(background, 0, 0);
          flow.paint(g, i, x, y);
        }
        if (i === still) cover = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 1));
        const ts = Math.round((i * 1e6) / fps);
        const frame = new VideoFrame(canvas, {
          timestamp: ts,
          duration: Math.round(((i + 1) * 1e6) / fps) - ts,
        });
        try {
          encoder.encode(frame, { keyFrame: i % 60 === 0 });
        } finally {
          frame.close();
        }
        if (i % 6 === 0) {
          progress(i);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      await encoder.flush();
      if (failure) throw failure;
      if (!config || samples.length !== count || !cover || keys[0] !== 1)
        throw Error('编码不完整，请重新导出。');
      return { samples, keys, config, colors, cover, W, H, still };
    } finally {
      if (encoder.state !== 'closed') encoder.close();
    }
  }
  // Lossless, uncompressed ZIP for browsers without a writable directory handle.
  async function zip(files) {
    const table = Uint32Array.from({ length: 256 }, (_, x) => {
      for (let i = 0; i < 8; i++) x = (x >>> 1) ^ (x & 1 ? 0xedb88320 : 0);
      return x;
    });
    const le = (n) => u32(n).reverse(),
      short = (n) => u16(n).reverse();
    const parts = [],
      directory = [];
    const d = new Date(),
      day = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let offset = 0;
    for (const [name, blob] of files) {
      const label = ascii(name),
        a = new Uint8Array(await blob.arrayBuffer());
      let crc = -1;
      for (const v of a) crc = table[(crc ^ v) & 255] ^ (crc >>> 8);
      const fields = join(
        short(20),
        short(2048),
        zero(4),
        short(day),
        le(~crc),
        le(a.length),
        le(a.length),
        short(label.length),
        short(0),
      );
      const head = join(le(0x04034b50), fields, label);
      parts.push(head, blob);
      directory.push(join(le(0x02014b50), short(20), fields, zero(10), le(offset), label));
      offset += head.length + a.length;
    }
    const central = join(...directory);
    return new Blob(
      [
        ...parts,
        central,
        le(0x06054b50),
        zero(4),
        short(files.length),
        short(files.length),
        le(central.length),
        le(offset),
        short(0),
      ],
      { type: 'application/zip' },
    );
  }
  function download(name, file) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000);
  }
  const buttons = Array.from(document.querySelectorAll('[data-export]'));
  const status = $('exportStatus');
  // Keep the selected parent, never the generated JPG/MOV subfolder.
  // Only the native picker grants access. Restoring a handle never writes to it.
  const locationKey = 'skydive-live:' + location.pathname;
  let lastFolder = null;
  function showLastFolder(name) {
    if (!name) return;
    const label = '上次实况目录 · ' + name;
    document.querySelectorAll('.last-folder').forEach((el) => {
      el.textContent = el.title = label;
      el.hidden = false;
    });
    document.querySelector('[data-export="live"]').title = label;
  }
  async function folderStore(folder) {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('SkyDiveStudio-exports', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('locations');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('locations', folder ? 'readwrite' : 'readonly');
        const store = tx.objectStore('locations');
        const request = folder ? store.put(folder, locationKey) : store.get(locationKey);
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }
  if (window.showDirectoryPicker) {
    try {
      showLastFolder(localStorage.getItem(locationKey));
    } catch {}
    folderStore()
      .then((folder) => {
        if (lastFolder || folder?.kind !== 'directory') return;
        lastFolder = folder;
        showLastFolder(folder.name);
      })
      .catch(() => {});
  }
  function rememberFolder(folder) {
    lastFolder = folder;
    showLastFolder(folder.name);
    try {
      localStorage.setItem(locationKey, folder.name);
    } catch {}
    // Private browsing or restricted file origins may not persist directory handles.
    folderStore(folder).catch(() => {});
  }
  async function chooseFolder() {
    const options = { mode: 'readwrite', id: 'sky-dive' };
    if (!lastFolder) return window.showDirectoryPicker(options);
    try {
      return await window.showDirectoryPicker({ ...options, startIn: lastFolder });
    } catch (e) {
      if (e.name !== 'NotFoundError' && e.name !== 'TypeError') throw e;
      return window.showDirectoryPicker(options);
    }
  }
  let cached = null,
    working = false;
  async function run(kind) {
    if (working) return;
    const shot = studio.snapshot();
    if (!shot) return;
    const {
      x,
      y,
      source,
      key,
      flow: { count },
    } = shot;
    working = true;
    studio.busy(true);
    buttons.forEach((b) => (b.disabled = true));
    const label = 'X ' + x + ' · Y ' + y;
    const id = crypto.randomUUID().toUpperCase();
    const name =
      source
        .replace(/\.[^.]+$/, '')
        .replace(/[\\/:*?"<>|]/g, '_')
        .slice(0, 60) +
      '-SkyDive-' +
      id.slice(0, 8);
    let folder;
    try {
      if (kind === 'live' && window.showDirectoryPicker) {
        status.textContent = '选择保存位置，将新建一个实况文件夹。';
        try {
          folder = await chooseFolder();
          rememberFolder(folder);
        } catch (e) {
          if (e.name === 'AbortError') throw e;
          folder = null;
        }
      }
      if (!cached || cached.key !== key) {
        status.textContent = '正在准备原尺寸画面…';
        const result = await encode(
          shot,
          (i) => (status.textContent = label + ' · 正在编码 ' + Math.round((i * 100) / count) + '%'),
        );
        cached = { key, result };
      }
      const result = cached.result;
      if (kind === 'mp4') {
        download(name + '.mp4', movie(result));
        status.textContent = label + ' · 已发起 MP4 下载。';
        return;
      }
      const pair = [
        [name + '.JPG', await pairedJPEG(result, id)],
        [name + '.MOV', movie(result, id)],
      ];
      if (folder) {
        try {
          const dir = await folder.getDirectoryHandle(name, { create: true });
          for (const [file, blob] of pair) {
            const handle = await dir.getFileHandle(file, { create: true });
            const writer = await handle.createWritable();
            await writer.write(blob);
            await writer.close();
            if ((await handle.getFile()).size !== blob.size) throw Error('文件未完整写入');
          }
          status.textContent =
            label + ' · 已保存到 ' + folder.name + '/' + name + '。将 JPG 和 MOV 一起导入「照片」。';
          return;
        } catch {
          status.textContent = '无法写入完整配对，正在生成 ZIP…';
        }
      }
      download(name + '.zip', await zip(pair));
      status.textContent = label + ' · 请解压 ZIP，将 JPG 和 MOV 一起导入「照片」。';
    } catch (e) {
      status.textContent = e.name === 'AbortError' ? '已取消导出。' : '导出失败 · ' + e.message;
      if (e.name !== 'AbortError') console.error(e);
    } finally {
      working = false;
      studio.busy(false);
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  for (const button of buttons) button.onclick = () => run(button.dataset.export);
})();
