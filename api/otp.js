export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const { phone, count = 3 } = req.body || {};
  if (!phone) return res.status(400).json({ error: 'phone wajib' });

  const total = Math.min(Math.max(parseInt(count, 10) || 1, 1), 10);
  const API = 'https://api.theresav.biz.id/tools/otp?phone=' + encodeURIComponent(phone) + '&apikey=hammapi';

  let sukses = 0, gagal = 0; const hasil = [];
  for (let i = 1; i <= total; i++) {
    try {
      const r = await fetch(API);
      const d = await r.json();
      sukses++; hasil.push(`✅ ${i}. ${d.message || 'Success'}`);
    } catch (e) {
      gagal++; hasil.push(`❌ ${i}. ${e.message}`);
    }
    if (i < total) await new Promise(r => setTimeout(r, 1000));
  }
  return res.status(200).json({ ok: true, phone, total, sukses, gagal, hasil });
}
