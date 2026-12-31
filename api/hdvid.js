export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  try {
    let link, resolution = '1080p';

    const ct = req.headers['content-type'] || '';
    if (ct.includes('multipart/form-data')) {
      // Upload file dari galeri → pakai tmpfiles/catbox lalu kirim ke nexray
      const busboy = (await import('busboy')).default;
      const bb = busboy({ headers: req.headers });
      const chunks = [];
      let fileName = 'video.mp4', mimeType = 'video/mp4';

      bb.on('file', (name, file, info) => {
        fileName = info.filename || fileName;
        mimeType = info.mimeType || mimeType;
        file.on('data', d => chunks.push(d));
      });
      bb.on('field', (name, val) => { if (name === 'res') resolution = val; });

      await new Promise((resolve, reject) => {
        bb.on('finish', resolve);
        bb.on('error', reject);
        req.pipe(bb);
      });

      const buf = Buffer.concat(chunks);
      // Upload ke catbox
      const fd = new FormData();
      fd.append('reqtype', 'fileupload');
      fd.append('fileToUpload', new Blob([buf], { type: mimeType }), fileName);
      const up = await fetch('https://catbox.moe/user/api.php', { method: 'POST', body: fd });
      link = (await up.text()).trim();
      if (!link.startsWith('http')) throw new Error('Upload gagal: ' + link.slice(0,100));
    } else {
      const body = req.body || {};
      link = body.url;
      resolution = body.res || resolution;
      if (!link) return res.status(400).json({ error: 'URL video wajib' });
    }

    const api = `https://api.nexray.eu.cc/tools/v1/hdvideo?url=${encodeURIComponent(link)}&resolusi=${encodeURIComponent(resolution)}`;
    const r = await fetch(api);
    const d = await r.json();
    if (!d || !d.status || !d.result) throw new Error(d.message || 'API nexray gagal');

    return res.status(200).json({ ok: true, result: d.result });
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Gagal proses HD Video' });
  }
}
