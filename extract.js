// Generic form reader: walks the live DOM of an application form and returns
// every control it asks the candidate to answer. Nothing here knows about
// Greenhouse specifically except the container it looks for.
async function extractFields(page) {
  return await page.evaluate(() => {
    const form = document.querySelector('form');
    if (!form) throw new Error('No <form> found on the page');

    const labelFor = (el) => {
      if (el.id) {
        const l = form.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (l && l.innerText.trim()) return l.innerText.trim();
      }
      const aria = el.getAttribute('aria-label');
      if (aria && aria.trim()) return aria.trim();
      const lb = el.getAttribute('aria-labelledby');
      if (lb) {
        for (const id of lb.split(/\s+/)) {
          const n = document.getElementById(id);
          if (n && n.innerText.trim()) return n.innerText.trim();
        }
      }
      const wrap = el.closest('label');
      if (wrap && wrap.innerText.trim()) return wrap.innerText.trim();
      return '';
    };

    const kindOf = (el) => {
      if (el.type === 'file') return 'file';
      if (el.tagName === 'TEXTAREA') return 'textarea';
      if (el.tagName === 'SELECT') return 'select-native';
      if (el.getAttribute('role') === 'combobox') return 'select';
      if (el.type === 'checkbox') return 'checkbox';
      if (el.type === 'radio') return 'radio';
      if (el.type === 'tel') return 'tel';
      if (el.type === 'email') return 'email';
      if (el.type === 'url') return 'url';
      return 'text';
    };

    const clean = (s) => s.replace(/\s+/g, ' ').trim();
    const fields = [];
    const seen = new Set();
    let section = '';

    const walker = Array.from(form.querySelectorAll('h2, h3, h4, input, select, textarea'));
    for (const el of walker) {
      if (/^H[234]$/.test(el.tagName)) { section = clean(el.innerText); continue; }
      if (el.type === 'hidden') continue;
      if (!el.id) continue;                              // widget internals carry no id
      if (/__search-input$/.test(el.id)) continue;       // phone country search box
      if (el.closest('[aria-hidden="true"]')) continue;
      const key = el.id;
      if (seen.has(key)) continue;
      seen.add(key);

      const label = clean(labelFor(el));
      const ariaRequired = el.getAttribute('aria-required') === 'true';
      const required = ariaRequired || el.required || /\*\s*$/.test(label);
      const help = (() => {
        const box = el.closest('div[class]')?.parentElement;
        if (!box) return '';
        const t = clean(box.innerText || '');
        const l = clean(label);
        return t.startsWith(l) ? clean(t.slice(l.length)).slice(0, 200) : '';
      })();

      fields.push({
        field_id: el.id,
        label,
        kind: kindOf(el),
        required,
        section: section || 'Application',
        help_text: help
      });
    }
    return { url: location.href, title: document.title, field_count: fields.length, fields };
  });
}

// Opens each dropdown once and records the options it offers. This is the only
// place the adapter touches the page before filling; it always closes the menu.
async function collectOptions(page, fieldIds) {
  const out = {};
  for (const id of fieldIds) {
    try {
      await page.evaluate((id) => document.getElementById(id).scrollIntoView({ block: 'center' }), id);
      await page.click('#' + id, { timeout: 3000 });
      await page.waitForTimeout(350);
      out[id] = await page.evaluate((id) => {
        const inp = document.getElementById(id);
        const lbId = inp.getAttribute('aria-controls') || `react-select-${id}-listbox`;
        const lb = document.getElementById(lbId);
        if (!lb) return [];
        return Array.from(lb.querySelectorAll('[role="option"]')).map((o) => o.innerText.trim()).filter(Boolean);
      }, id);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(60);
    } catch (e) {
      out[id] = [];
    }
  }
  return out;
}

module.exports = { extractFields, collectOptions };
