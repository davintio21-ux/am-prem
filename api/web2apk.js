export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const { url, name } = req.body || {};
  if (!url || !name) return res.status(400).json({ error: 'URL dan nama app wajib diisi' });

  const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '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';
  const OWNER = process.env.GITHUB_OWNER || 'davintio21-ux';
  const REPO  = process.env.GITHUB_REPO  || 'ghbuilder-stack'; // sesuaikan nama repo GHBuilder kamu

  const appId = 'com.kaneki.' + name.toLowerCase().replace(/[^a-z0-9]/g, '');

  try {
    // 1. Cari workflow file di repo
    const wfRes = await fetch(
      `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows`,
      {
        headers: {
          Authorization: `Bearer ${GITHUB_TOKEN}`,
          Accept: 'application/vnd.github+json'
        }
      }
    );
    const wfData = await wfRes.json();
    const workflow = wfData.workflows?.[0];
    if (!workflow) throw new Error('Workflow tidak ditemukan di repo ' + REPO);

    // 2. Trigger workflow_dispatch
    const trigger = await fetch(
      `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${workflow.id}/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${GITHUB_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ref: 'main',
          inputs: {
            app_name: name,
            package_id: appId,
            website_url: url
          }
        })
      }
    );

    if (!trigger.ok) {
      const err = await trigger.text();
      throw new Error('Trigger gagal: ' + err.slice(0, 200));
    }

    // 3. Tunggu lalu ambil run terbaru
    await new Promise(r => setTimeout(r, 6000));
    const runsRes = await fetch(
      `https://api.github.com/repos/${OWNER}/${REPO}/actions/runs?event=workflow_dispatch&per_page=1`,
      {
        headers: {
          Authorization: `Bearer ${GITHUB_TOKEN}`,
          Accept: 'application/vnd.github+json'
        }
      }
    );
    const runs = await runsRes.json();
    const run = runs.workflow_runs?.[0];

    return res.status(200).json({
      ok: true,
      run_id: run?.id || null,
      status_url: run?.html_url || `https://github.com/${OWNER}/${REPO}/actions`,
      message: 'Build APK dimulai! Cek progress di GitHub Actions (5-10 menit), lalu download dari Artifacts.'
    });

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
