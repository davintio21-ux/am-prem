import crypto from 'crypto';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const { url, name } = req.body || {};
  if (!url || !name) return res.status(400).json({ error: 'URL dan nama app wajib diisi' });

  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER || 'davintio21-ux';
  const repo  = process.env.GITHUB_REPO; // isi nama repo GHBuilder lengkap di Vercel env

  if (!token || !repo) {
    return res.status(500).json({ error: 'GITHUB_TOKEN / GITHUB_REPO belum diset di Vercel' });
  }

  const buildId = crypto.randomUUID();
  const appId = 'com.kaneki.' + name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  const safeName = name.replace(/[^\w\s-]/g, '').trim() || 'KanekiApp';

  const basePath = `builds/${buildId}`;
  const ghHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  };

  async function putFile(path, content, message) {
    const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
      method: 'PUT',
      headers: ghHeaders,
      body: JSON.stringify({
        message: message || `Add ${path}`,
        content: Buffer.from(content).toString('base64'),
        branch: 'main'
      })
    });
    if (!r.ok) {
      const t = await r.text();
      throw new Error(`GitHub PUT ${path} gagal: ${t.slice(0, 200)}`);
    }
  }

  try {
    // 1. Buat metadata project
    const meta = {
      app_name: safeName,
      package_id: appId,
      website_url: url,
      created_at: new Date().toISOString()
    };
    await putFile(`${basePath}/.ghbuilder-meta.json`, JSON.stringify(meta, null, 2), `meta ${buildId}`);

    // 2. Buat source.zip berisi index.html redirect ke URL
    //    (workflow GHBuilder mendeteksi ZIP → mode webview)
    const indexHtml = `<!doctype html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeName}</title>
<script>location.replace(${JSON.stringify(url)});</script>
</head><body></body></html>`;

    // ZIP sederhana (store, tanpa kompresi) dengan 1 file index.html
    const zipBuf = makeStoreZip('index.html', Buffer.from(indexHtml, 'utf8'));

    await putFile(`${basePath}/source.zip`, zipBuf.toString('base64'), `source ${buildId}`);

    // 3. Trigger workflow build-apk
    const trig = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/actions/workflows/build-apk.yml/dispatches`,
      {
        method: 'POST',
        headers: ghHeaders,
        body: JSON.stringify({
          ref: 'main',
          inputs: {
            build_id: buildId,
            run_label: safeName
          }
        })
      }
    );

    if (!trig.ok) {
      const t = await trig.text();
      throw new Error('Trigger workflow gagal: ' + t.slice(0, 200));
    }

    return res.status(200).json({
      ok: true,
      build_id: buildId,
      message: `Build APK dimulai untuk ${safeName}. Tunggu 5-10 menit lalu cek folder builds/${buildId} di repo GitHub atau tab Actions.`,
      actions_url: `https://github.com/${owner}/${repo}/actions`
    });

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}

/* ===== ZIP STORE sederhana (tanpa dependency) ===== */
function makeStoreZip(filename, data) {
  const nameBuf = Buffer.from(filename, 'utf8');

  // Local file header
  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0);  // signature
  localHeader.writeUInt16LE(20, 4);          // version needed
  localHeader.writeUInt16LE(0, 6);           // flags
  localHeader.writeUInt16LE(0, 8);           // method = store
  localHeader.writeUInt16LE(0, 10);          // mod time
  localHeader.writeUInt16LE(0, 12);          // mod date
  localHeader.writeUInt32LE(crc32(data) >>> 0, 14);
  localHeader.writeUInt32LE(data.length, 18); // compressed size
  localHeader.writeUInt32LE(data.length, 22); // uncompressed size
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);

  // Central directory header
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0, 8);
  central.writeUInt16LE(0, 10);
  central.writeUInt16LE(0, 12);
  central.writeUInt16LE(0, 14);
  central.writeUInt32LE(crc32(data) >>> 0, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE(0, 38); // offset local header = 0
  central.writeUInt16LE(0, 42);

  const localPart = Buffer.concat([localHeader, nameBuf, data]);
  const centralPart = Buffer.concat([central, nameBuf]);

  // End of central directory
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(centralPart.length, 12);
  eocd.writeUInt32LE(localPart.length, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([localPart, centralPart, eocd]);
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
