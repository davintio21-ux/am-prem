export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { email, link, customId } = req.body || {};
  if (!email || !link) {
    return res.status(400).json({ error: 'Email dan link wajib diisi' });
  }

  const IDENTITY_BASE = "https://www.googleapis.com/identitytoolkit/v3/relyingparty";
  const API_KEY = "AIzaSyDtG1AU22ErnQD60AzBAcaknySiz9_CEq0";
  const VERIFY_URL = "https://us-central1-alight-creative.cloudfunctions.net/verifyPurchase";

  const HEADERS = {
    'Content-Type': 'application/json',
    'x-android-package': 'com.alightcreative.motion',
    'x-android-cert': 'ECA6BF91B8715A6F810ED0BBFC65B6CD578F52A8',
    'User-Agent': 'dalvik/2.1.0 (linux; u; android 15; 23127pn0cc build/bp1a.250505.005)'
  };

  const PRO_HEADERS = {
    'Content-Type': 'application/json; charset=utf-8',
    'User-Agent': 'okhttp/3.12.1'
  };

  // Ambil oobCode dari link
  function extractCode(raw) {
    if (!raw) return null;
    let s = String(raw).trim();
    try { s = decodeURIComponent(s); } catch {}
    try {
      const u = new URL(s);
      let c = u.searchParams.get('oobCode');
      if (!c) {
        const n = u.searchParams.get('link') || u.searchParams.get('q');
        if (n) {
          try { c = new URL(n).searchParams.get('oobCode'); } catch {}
        }
      }
      if (c) return c;
    } catch {}
    const m = s.match(/oobCode=([a-zA-Z0-9_-]+)/i);
    return m ? m[1] : null;
  }

  try {
    const code = extractCode(link);
    if (!code) {
      return res.status(400).json({ error: 'oobCode tidak ditemukan di link' });
    }

    // 1. emailLinkSignin
    const signinRes = await fetch(`${IDENTITY_BASE}/emailLinkSignin?key=${API_KEY}`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        email,
        oobCode: code,
        clientType: 'CLIENT_TYPE_ANDROID'
      })
    });

    const signinData = await signinRes.json().catch(() => ({}));
    if (!signinRes.ok || !signinData.idToken) {
      return res.status(signinRes.status || 400).json({
        error: signinData.error?.message || 'Gagal login / link tidak valid'
      });
    }

    const idToken = signinData.idToken;

    // 2. verifyPurchase (promo premium)
    const orderId = customId || ('neo-' + Math.random().toString(36).slice(2, 14));

    const purchasePayload = {
      data: {
        productId: 'am.full.sub.annual.19q4',
        token: 'mmgaobamlahbbeccfplmbkbb.AO-J1OzqG0or_GJJIx-ms8GrTm-jaglCRfhQSRPUZKpl2YspYS-oN7_94uv8RC5vQbvd_Ios2pPDStZ2n7F0hLE3FiOU7HS3R6Fquulv5xLXFECSv4ctElw',
        skuType: 'subs',
        orderId
      }
    };

    const proHeaders = {
      ...PRO_HEADERS,
      'authorization': 'Bearer ' + idToken,
      'firebase-instance-id-token': 'cSDnCyp3T-uwp07z3tL86T:APA91bFkmvvsHw5nnqa1SBFci-99DRsKClLiETdRrVcJjS5yBx1v_FbCb1d8WhBuea_zmwnYBktyTIzcRhN4b6uNOUur9wPc0gKXmJDoZic0LhNq5V2s0xI'
    };

    const proRes = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: proHeaders,
      body: JSON.stringify(purchasePayload)
    });

    const proData = await proRes.json().catch(() => ({}));
    if (!proRes.ok) {
      return res.status(proRes.status || 400).json({
        error: proData.error?.message || 'Gagal aktivasi premium'
      });
    }

    return res.status(200).json({ ok: true, order: orderId });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Kesalahan jaringan' });
  }
}
