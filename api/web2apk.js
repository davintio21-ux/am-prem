export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const { url, name } = req.body || {};
  if (!url || !name) return res.status(400).json({ error: 'url & name wajib' });

  try {
    const api = `https://api.nexray.eu.cc/tools/web2apk?url=${encodeURIComponent(url)}&name=${encodeURIComponent(name)}`;
    const r = await fetch(api);
    const d = await r.json();
    if (!d || !d.status || !d.result) throw new Error(d.message || 'API gagal');
    return res.status(200).json({ ok: true, result: d.result });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
