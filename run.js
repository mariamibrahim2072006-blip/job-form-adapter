// Phase 1 adapter: read a real application form, extract its fields, map them
// onto the internal schema, fill them from a profile, then stop before submit.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright-core');
const { extractFields, collectOptions } = require('./extract');
const { mapFields } = require('./map');
const { fillField } = require('./fill');
const { render } = require('./report');

const ROOT = __dirname;
const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? argv[i + 1] : dflt;
};

const URL_ARG = arg('url', 'https://job-boards.greenhouse.io/vercel/jobs/6288853004');
const outArg = arg('out', 'out');
const OUT = path.isAbsolute(outArg) ? outArg : path.join(ROOT, outArg);
const HEADLESS = arg('headless', 'true') !== 'false';
const SLOW = Number(arg('slow', '35'));

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const videoDir = path.join(OUT, 'video');
  fs.mkdirSync(videoDir, { recursive: true });

  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: HEADLESS,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars']
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('dialog', (d) => d.dismiss().catch(() => {}));

  const started = stamp();
  const t0 = Date.now();
  const T = (m) => console.log(`[${((Date.now()-t0)/1000).toFixed(1)}s] ${m}`);
  T('opening ' + URL_ARG);
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('#first_name', { timeout: 60000 });
  await page.waitForTimeout(2500);

  // Scroll to the form so the run is visible end to end.
  await page.evaluate(() => {
    const f = document.querySelector('form');
    if (f) f.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  await page.waitForTimeout(1800);

  T('page ready');
  const extracted = await extractFields(page);
  const selectIds = extracted.fields.filter((f) => f.kind === 'select').map((f) => f.field_id);
  const options = await collectOptions(page, selectIds);
  const openMenus = await page.evaluate(() => {
    document.body.click();
    return document.querySelectorAll('[role="listbox"]').length;
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  T('open menus after extraction: ' + openMenus);
  for (const f of extracted.fields) if (options[f.field_id]) f.options = options[f.field_id];

  T('fields extracted + options collected');
  const profile = JSON.parse(fs.readFileSync(path.join(ROOT, 'profile.json'), 'utf8'));
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema.json'), 'utf8'));
  const mapped = mapFields(extracted.fields, profile, schema);

  // The submit control is located, recorded, and never touched.
  const submit = await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => /submit application|submit/i.test(x.innerText || ''));
    return b ? { label: b.innerText.trim(), type: b.type } : null;
  });

  T('mapped; filling ' + mapped.filter((f) => f.status === 'mapped').length);
  const results = [];
  for (const f of mapped) {
    let r;
    try {
      r = await fillField(page, f, { typingDelay: SLOW });
    } catch (e) {
      r = { status: 'failed', observed: '', note: e.message.split('\n')[0] };
    }
    results.push({ ...f, status: r.status === 'filled' ? 'filled' : (f.status === 'mapped' ? (r.status || 'failed') : f.status), observed: r.observed || '', note: r.note || f.note || '', options_seen: r.options_seen });
    await page.waitForTimeout(60);
    T('  · ' + f.field_id + ' -> ' + f.status + (f.observed? ' ('+String(f.observed).slice(0,28)+')':''));
  }

  T('filled all');
  await page.waitForTimeout(800);

  // Screenshots of the form exactly as the adapter left it.
  const box = await page.evaluate(() => {
    const f = document.querySelector('form');
    const r = f.getBoundingClientRect();
    return {
      x: Math.max(0, r.x), y: r.y + window.scrollY, width: r.width, height: r.height,
      docH: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)
    };
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(700);
  const fullPath = path.join(OUT, '_full.png');
  await page.screenshot({ path: fullPath, fullPage: true });

  const clipX = Math.max(0, Math.round(box.x - 24));
  const clipY = Math.max(0, Math.round(box.y - 16));
  const clipW = Math.round(Math.min(box.width + 48, 1440 - clipX));
  const clipH = Math.round(Math.min(box.height + 32, box.docH - clipY));
  const crop = (out, x, y, w, h) => {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', fullPath, '-vf', `crop=${w}:${h}:${x}:${y}`, out]);
  };
  crop(path.join(OUT, '01-form-filled.png'), clipX, clipY, clipW, clipH);
  const ctxY = Math.max(0, clipY - 640);
  crop(path.join(OUT, '00-form-context.png'), clipX, ctxY, clipW, Math.min(1000, clipY + 320 - ctxY));
  const topH = Math.min(1250, clipH);
  crop(path.join(OUT, '02-form-filled-top.png'), clipX, clipY, clipW, topH);
  const botY = clipY + Math.max(0, clipH - 1250);
  crop(path.join(OUT, '03-form-filled-bottom.png'), clipX, botY, clipW, Math.min(1250, clipY + clipH - botY));

  const counts = {
    read: mapped.length,
    filled: results.filter((f) => f.status === 'filled').length,
    human_only: results.filter((f) => f.status === 'human_only').length,
    empty_in_profile: results.filter((f) => f.status === 'empty_in_profile').length,
    unmapped: results.filter((f) => f.status === 'unmapped').length,
    failed: results.filter((f) => f.status === 'failed').length,
    selects: mapped.filter((f) => f.kind === 'select').length,
    files: mapped.filter((f) => f.kind === 'file').length
  };

  const report = {
    job_title: (extracted.title || '').replace(/^Job Application for /, '').replace(/ at .*$/, '') || extracted.title,
    page_title: extracted.title,
    source_url: extracted.url,
    started_at: started,
    finished_at: stamp(),
    profile: 'profile.json',
    schema: 'schema.json',
    submit_control: submit,
    submitted: false,
    clip: { x: clipX, y: clipY, width: clipW, height: clipH },
    counts,
    fields: results
  };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(OUT, 'extracted-fields.json'), JSON.stringify({ ...extracted, fields: extracted.fields }, null, 2));
  fs.writeFileSync(path.join(OUT, 'field-map.html'), render(report));

  await page.waitForTimeout(1500);
  await context.close();
  const video = page.video();
  let videoPath = null;
  if (video) {
    const raw = await video.path();
    videoPath = path.join(OUT, 'run.webm');
    fs.copyFileSync(raw, videoPath);
  }
  await browser.close();

  if (videoPath) {
    try {
      execFileSync('ffmpeg', ['-y', '-i', videoPath, '-vf', 'scale=1440:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', path.join(OUT, 'run.mp4')], { stdio: 'ignore' });
      console.log('video ->', path.join(OUT, 'run.mp4'));
    } catch (e) {
      console.log('ffmpeg failed:', e.message);
    }
  }

  // Screenshot the report page from the same real data.
  const b2 = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  const p2 = await b2.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  await p2.goto('file://' + path.join(OUT, 'field-map.html'), { waitUntil: 'networkidle' });
  await p2.evaluate(() => document.fonts.ready);
  await p2.waitForTimeout(600);
  await p2.screenshot({ path: path.join(OUT, '04-field-map.png'), fullPage: true });
  await b2.close();

  console.log(JSON.stringify(counts, null, 1));
  console.log('done ->', OUT);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
