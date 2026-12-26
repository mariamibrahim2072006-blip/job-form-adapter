// Renders the run report as a quiet, typographic page from the run's own JSON.
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATUS = {
  filled:         { label: 'Filled',            cls: 'ok' },
  mapped:         { label: 'Mapped',            cls: 'ok' },
  human_only:     { label: 'Human only',        cls: 'human' },
  empty_in_profile:{ label: 'Empty in profile', cls: 'muted' },
  unmapped:       { label: 'Unmapped',          cls: 'muted' },
  failed:         { label: 'Failed',            cls: 'bad' }
};

function render(report) {
  const rows = report.fields.map((f) => {
    const st = STATUS[f.status] || STATUS.unmapped;
    const value = f.observed || f.value || '';
    return `<tr>
      <td class="f">
        <div class="label">${esc(String(f.label).replace(/\*$/, ''))}${f.required ? '<span class="req">*</span>' : ''}</div>
        <div class="mono id">#${esc(f.field_id)}</div>
      </td>
      <td class="mono kind">${esc(f.kind)}</td>
      <td class="mono path">${f.schema_path ? esc(f.schema_path) : '<span class="dash">—</span>'}</td>
      <td class="val">${value ? esc(value) : '<span class="dash">—</span>'}${f.note ? `<div class="note">${esc(f.note)}</div>` : ''}</td>
      <td class="s"><span class="pill ${st.cls}">${st.label}</span></td>
    </tr>`;
  }).join('\n');

  const counts = report.counts;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Phase 1 adapter — run report</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  :root{
    --ink:#0b0d10; --ink-2:#454a52; --line:#e4e4e0; --line-soft:#efefec;
    --paper:#ffffff; --navy:#101b4c;
    --ok:#0e6b3c; --ok-bg:#eef6f1;
    --human:#7a4b00; --human-bg:#fbf3e6;
    --bad:#8c1d18; --bad-bg:#fbeeed;
    --muted:#3a3f46; --muted-bg:#f3f3f1;
  }
  *{box-sizing:border-box}
  html,body{margin:0;background:var(--paper);color:var(--ink)}
  body{font-family:Inter,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.5;-webkit-font-smoothing:antialiased}
  .mono{font-family:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;letter-spacing:-.1px}
  .wrap{max-width:1120px;margin:0 auto;padding:56px 40px 64px}
  .kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--navy);font-weight:600}
  h1{font-size:30px;line-height:1.15;letter-spacing:-.02em;font-weight:600;margin:14px 0 0}
  .sub{margin-top:10px;font-size:13.5px;color:var(--ink-2)}
  .sub .mono{color:var(--ink);word-break:break-all}
  .stats{display:flex;gap:44px;margin:34px 0 0;padding:18px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
  .stat .n{font-size:22px;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
  .stat .k{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-2);margin-top:3px}
  .bar{display:flex;align-items:center;justify-content:space-between;margin:38px 0 0}
  .bar h2{font-size:12px;letter-spacing:.1em;text-transform:uppercase;font-weight:600;margin:0}
  .bar .hint{font-size:12px;color:var(--ink-2)}
  table{width:100%;border-collapse:collapse;margin-top:12px}
  thead th{text-align:left;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;font-weight:600;color:var(--ink-2);padding:0 12px 8px 0;border-bottom:1px solid var(--line)}
  tbody td{padding:12px 12px 12px 0;border-bottom:1px solid var(--line-soft);vertical-align:top}
  tbody tr:last-child td{border-bottom:1px solid var(--line)}
  td.f{width:30%}
  td.f .label{font-weight:500;font-size:13px}
  td.f .req{color:var(--navy);margin-left:2px;font-weight:600;font-size:12px}
  td.f .id{color:var(--ink-2);margin-top:3px}
  td.kind{width:9%;color:var(--ink-2);white-space:nowrap}
  td.path{width:26%;color:var(--navy);word-break:break-word}
  td.val{width:26%;word-break:break-word}
  td.s{width:9%;text-align:right;white-space:nowrap}
  .dash{color:#9a9a94}
  .note{margin-top:4px;font-size:12px;color:var(--ink-2)}
  .pill{display:inline-block;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;font-weight:600;padding:3px 8px;border-radius:3px}
  .pill.ok{color:var(--ok);background:var(--ok-bg)}
  .pill.human{color:var(--human);background:var(--human-bg)}
  .pill.muted{color:var(--muted);background:var(--muted-bg)}
  .pill.bad{color:var(--bad);background:var(--bad-bg)}
  footer{margin-top:26px;padding-top:16px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:24px;font-size:12px;color:var(--ink-2)}
  footer .stop{color:var(--ink);font-weight:500}
</style></head>
<body><div class="wrap">
  <div class="kicker">Phase 1 adapter · run report</div>
  <h1>${esc(report.job_title)}</h1>
  <div class="sub">Source form <span class="mono">${esc(report.source_url)}</span> · read ${esc(report.started_at)}</div>

  <div class="stats">
    <div class="stat"><div class="n">${counts.read}</div><div class="k">fields read</div></div>
    <div class="stat"><div class="n">${counts.filled}</div><div class="k">filled from profile</div></div>
    <div class="stat"><div class="n">${counts.human_only}</div><div class="k">left for the candidate</div></div>
    <div class="stat"><div class="n">${counts.empty_in_profile + counts.unmapped}</div><div class="k">no value to send</div></div>
    <div class="stat"><div class="n">0</div><div class="k">submitted</div></div>
  </div>

  <div class="bar">
    <h2>Form fields → internal schema</h2>
    <div class="hint">${counts.selects} dropdowns · ${counts.files} file inputs · ${counts.failed} failed</div>
  </div>

  <table>
    <thead><tr><th>Field on the form</th><th>Type</th><th>Schema path</th><th>Value written</th><th></th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>

  <footer>
    <div class="stop">Stopped before submit. No application was sent.</div>
    <div>Consent and attestation questions are never answered. Schema v1.0 · profile.json</div>
  </footer>
</div></body></html>`;
}

module.exports = { render };
