// Filler: types the mapped values into the live page. It never clicks a submit
// button and never answers a consent or attestation question.
async function clickOrFocus(page, id) {
  await page.evaluate((id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ block: 'center' });
  }, id);
  try {
    await page.click('#' + id, { timeout: 6000 });
  } catch (e) {
    if (process.env.DEBUG_CLICK) console.log('    click blocked on #' + id + ': ' + e.message.split('\n')[0]);
    await page.evaluate((id) => document.getElementById(id).focus(), id);
  }
}

const pathMod = require('path');
const fs = require('fs');

const norm = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').replace(/[+*]/g, '').trim();

function bestMatch(options, desired) {
  const d = norm(desired);
  const scored = options.map((o) => {
    const n = norm(o);
    if (n === d) return { o, s: 3 };
    if (n.startsWith(d)) return { o, s: 2 };
    if (n.includes(d)) return { o, s: 1 };
    return { o, s: 0 };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return scored.length ? scored[0].o : null;
}

async function readOptions(page, id) {
  return await page.evaluate((id) => {
    const inp = document.getElementById(id);
    const lbId = inp.getAttribute('aria-controls') || `react-select-${id}-listbox`;
    const lb = document.getElementById(lbId);
    if (!lb) return [];
    return Array.from(lb.querySelectorAll('[role="option"]')).map((o) => o.innerText.trim()).filter(Boolean);
  }, id);
}

async function readBack(page, id) {
  return await page.evaluate((id) => {
    const el = document.getElementById(id);
    if (!el) return '';
    if (el.type === 'file') return el.files && el.files[0] ? el.files[0].name : '';
    if (el.getAttribute('role') === 'combobox') {
      const box = el.closest('[class*="select__container"], [class*="select__control"]') || el.parentElement.parentElement;
      const single = box.querySelector('[class*="single-value"], [class*="singleValue"]');
      return single ? single.innerText.trim() : (el.value || '');
    }
    return el.value || '';
  }, id);
}

async function pickOption(page, id, desired) {
  await clickOrFocus(page, id);
  await page.waitForTimeout(350);
  await page.keyboard.type(String(desired), { delay: 25 });
  await page.waitForTimeout(750);
  let options = await readOptions(page, id);
  let pick = bestMatch(options, desired);
  if (!pick) {
    // Some autocompletes only return anything after the query settles.
    await page.waitForTimeout(900);
    options = await readOptions(page, id);
    pick = bestMatch(options, desired);
  }
  if (!pick) {
    await page.keyboard.press('Escape');
    return { ok: false, options, note: `No option matches "${desired}".` };
  }
  const clicked = await page.evaluate(({ id, pick }) => {
    const inp = document.getElementById(id);
    const lbId = inp.getAttribute('aria-controls') || `react-select-${id}-listbox`;
    const lb = document.getElementById(lbId);
    if (!lb) return false;
    const el = Array.from(lb.querySelectorAll('[role="option"]')).find((o) => o.innerText.trim() === pick);
    if (!el) return false;
    el.scrollIntoView({ block: 'center' });
    el.click();
    return true;
  }, { id, pick });
  await page.waitForTimeout(250);
  return { ok: clicked, options, value: pick, note: clicked ? '' : 'Option found but click failed.' };
}

async function fillField(page, field, opts) {
  const id = field.field_id;
  const value = field.value;
  if (field.status !== 'mapped') return { status: field.status, observed: '' };

  if (field.kind === 'file') {
    const abs = pathMod.isAbsolute(value) ? value : pathMod.resolve(process.cwd(), value);
    if (!fs.existsSync(abs)) return { status: 'failed', observed: '', note: 'File not found: ' + abs };
    const name = pathMod.basename(abs);
    await page.setInputFiles('#' + id, abs);
    // Greenhouse replaces the input and shows the attached file name; wait for it.
    for (let i = 0; i < 16; i++) {
      await page.waitForTimeout(500);
      const seen = await page.evaluate((n) => document.body.innerText.includes(n), name);
      if (seen) return { status: 'filled', observed: name, note: '' };
    }
    return { status: 'failed', observed: '', note: 'File name never appeared on the form after upload.' };
  }

  if (field.kind === 'select') {
    const r = await pickOption(page, id, value);
    if (!r.ok) return { status: 'failed', observed: '', note: r.note, options_seen: r.options };
    const observed = await readBack(page, id);
    return { status: observed ? 'filled' : 'failed', observed, note: observed ? '' : 'Selected but the field reads back empty.', options_seen: r.options };
  }

  await clickOrFocus(page, id);
  await page.fill('#' + id, '');
  if (field.kind === 'textarea') await page.waitForTimeout(120);
  await page.keyboard.type(String(value), { delay: opts && opts.typingDelay ? opts.typingDelay : 12 });
  await page.waitForTimeout(250);
  const observed = await readBack(page, id);
  return { status: observed ? 'filled' : 'failed', observed };
}

module.exports = { fillField, pickOption, readBack, bestMatch, clickOrFocus };
