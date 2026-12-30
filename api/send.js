export default async function handler(req, res) {
  // CORS header biar aman kalau dipanggil dari domain Vercel sendiri
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email } = req.body || {};
  if (!email) {
    return res.status(400).json({ error: 'Email wajib diisi' });
  }

  const IDENTITY_BASE = "https://www.googleapis.com/identitytoolkit/v3/relyingparty";
  const API_KEY = "AIzaSyDtG1AU22ErnQD60AzBAcaknySiz9_CEq0";

  const HEADERS = {
    'Content-Type': 'application/json',
    'x-android-package': 'com.alightcreative.motion',
    'x-android-cert': 'ECA6BF91B8715A6F810ED0BBFC65B6CD578F52A8',
    'User-Agent': 'dalvik/2.1.0 (linux; u; android 15; 23127pn0cc build/bp1a.250505.005)'
  };

  try {
    // 1. createAuthUri
    await fetch(`${IDENTITY_BASE}/createAuthUri?key=${API_KEY}`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        identifier: email,
        continueUri: "http://localhost"
      })
    });

    // 2. minta link verifikasi
    const payload = {
      requestType: 6,
      email: email,
      androidInstallApp: true,
      canHandleCodeInApp: true,
      continueUrl: "https://alightcreative.com?ui_sid=0366624874&ui_sd=0",
      iosBundleId: "com.alightcreative.motion",
      androidPackageName: "com.alightcreative.motion",
      androidMinimumVersion: "585",
      clientType: "CLIENT_TYPE_ANDROID"
    };

    const r = await fetch(`${IDENTITY_BASE}/getOobConfirmationCode?key=${API_KEY}`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify(payload)
    });

    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      return res.status(r.status).json({
        error: d.error?.message || 'Gagal mengirim email'
      });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Kesalahan jaringan'
    });
  }
}
