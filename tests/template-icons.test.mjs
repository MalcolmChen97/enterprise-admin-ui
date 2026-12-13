// The page templates follow references/icons.md: an inline lucide sprite, icon + label on header and menu actions,
// named icon-only compact controls, text-only form and dialog buttons, a muted icon in empty states and a small icon
// in error states that keep their danger tint. Every request outside the file system is blocked, as in templates.test.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../tools/build-adapters.mjs';

const DIR = join(ROOT, 'skills/enterprise-admin-ui/assets/templates');
const TEMPLATES = ['list.html', 'detail.html', 'form.html'];
let browser;

before(async () => {
  try {
    browser = await chromium.launch();
  } catch {
    browser = await chromium.launch({ channel: 'chrome' });
  }
});

after(async () => {
  if (browser) await browser.close();
});

async function open(name, state) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('**/*', (route) => (route.request().url().startsWith('file:') ? route.continue() : route.abort('internetdisconnected')));
  const url = pathToFileURL(join(DIR, name)).href + (state ? `?state=${state}` : '');
  await page.goto(url, { waitUntil: 'load' });
  return page;
}

// Each svg inside the element: its rendered size and whether it is hidden from assistive technology.
const icons = (page, selector) =>
  page.$eval(selector, (el) =>
    [...el.querySelectorAll('svg')].map((s) => {
      const r = s.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), hidden: s.getAttribute('aria-hidden') === 'true' };
    }),
  );
const text = (page, selector) => page.$eval(selector, (el) => el.textContent.trim());

test('sprite: every template has a lucide sprite with attribution', async () => {
  for (const name of TEMPLATES) {
    const html = readFileSync(join(DIR, name), 'utf8');
    assert.ok(html.includes('Lucide') && html.includes('ISC'), `${name}: attribution comment`);
    const page = await open(name);
    try {
      const sprite = await page.evaluate(() => {
        const ids = new Set([...document.querySelectorAll('symbol[id^="i-"]')].map((s) => s.id));
        const uses = [...document.querySelectorAll('use')].map((u) => u.getAttribute('href'));
        return {
          symbols: ids.size,
          missing: uses.filter((h) => !h || !ids.has(h.slice(1))),
          unhidden: [...document.querySelectorAll('svg:has(use)')].filter((s) => s.getAttribute('aria-hidden') !== 'true').length,
        };
      });
      assert.ok(sprite.symbols >= 5, `${name}: ${sprite.symbols} symbols`);
      assert.deepEqual(sprite.missing, [], `${name}: every <use> points to a symbol in the sprite`);
      assert.equal(sprite.unhidden, 0, `${name}: every icon is aria-hidden`);
    } finally {
      await page.close();
    }
  }
});

test('labelled actions carry a 16px icon and text', async () => {
  for (const [name, ids] of [['list.html', ['#btn-create', '#btn-export']], ['detail.html', ['#btn-print', '#btn-ship']], ['form.html', ['#add-line']]]) {
    const page = await open(name);
    try {
      for (const id of ids) {
        assert.deepEqual(await icons(page, id), [{ w: 16, h: 16, hidden: true }], `${name} ${id} icon`);
        assert.ok(await text(page, id), `${name} ${id} label`);
      }
    } finally {
      await page.close();
    }
  }
});

test('menu items carry a 16px icon and text', async () => {
  for (const [name, trigger, destructive] of [['list.html', '[data-menu]', 'delete'], ['detail.html', '#btn-more', 'cancel']]) {
    const page = await open(name);
    try {
      await page.click(trigger);
      const items = await page.$$eval('[role=menuitem]', (els) =>
        els.map((e) => {
          const svg = e.querySelectorAll('svg');
          const r = svg[0]?.getBoundingClientRect();
          return { act: e.dataset.act, n: svg.length, w: Math.round(r?.width ?? 0), h: Math.round(r?.height ?? 0), text: e.textContent.trim(),
            svgColor: svg[0] ? getComputedStyle(svg[0]).color : '', color: getComputedStyle(e).color };
        }),
      );
      assert.ok(items.length >= 2, `${name}: menu items`);
      for (const i of items) {
        assert.deepEqual([i.n, i.w, i.h], [1, 16, 16], `${name} ${i.act} icon`);
        assert.ok(i.text, `${name} ${i.act} label`);
      }
      const d = items.find((i) => i.act === destructive);
      assert.ok(d, `${name}: destructive item ${destructive}`);
      assert.equal(d.svgColor, d.color, `${name}: the destructive icon takes the text colour`);
    } finally {
      await page.close();
    }
  }
});

test('icon-only controls are named and show no text glyph', async () => {
  for (const [name, selectors] of [['list.html', ['#prev', '#next', '[data-menu]']], ['detail.html', ['#btn-more']], ['form.html', ['[aria-label^="Remove line"]']]]) {
    const page = await open(name);
    try {
      for (const s of selectors) {
        assert.equal(await text(page, s), '', `${name} ${s} has no text`);
        assert.deepEqual(await icons(page, s), [{ w: 16, h: 16, hidden: true }], `${name} ${s} icon`);
        const names = await page.$eval(s, (el) => [el.getAttribute('aria-label'), el.getAttribute('title')]);
        assert.ok(names[0] && names[1], `${name} ${s} aria-label and title`);
      }
    } finally {
      await page.close();
    }
  }
});

test('form and dialog buttons stay text only', async () => {
  for (const [name, ids] of [['form.html', ['#cancel', '#save-draft', '#save']], ['list.html', ['#confirm-cancel', '#confirm-ok']]]) {
    const page = await open(name);
    try {
      for (const id of ids) assert.equal(await page.$eval(id, (el) => el.querySelectorAll('svg').length), 0, `${name} ${id}`);
    } finally {
      await page.close();
    }
  }
});

test('sidebar links carry a 16px icon', async () => {
  for (const name of TEMPLATES) {
    const page = await open(name);
    try {
      const links = await page.$$eval('nav[aria-label="Main"] a', (els) =>
        els.map((a) => [...a.querySelectorAll('svg')].map((s) => Math.round(s.getBoundingClientRect().width))));
      assert.ok(links.length > 0, `${name}: nav links`);
      for (const l of links) assert.deepEqual(l, [16], `${name}: one 16px icon per link`);
    } finally {
      await page.close();
    }
  }
});

test('list search field has a leading search icon', async () => {
  const page = await open('list.html');
  try {
    const r = await page.$eval('[aria-label="Search orders by number or customer"]', (input) => {
      const svg = input.parentElement.querySelector('svg');
      const s = svg?.getBoundingClientRect();
      const i = input.getBoundingClientRect();
      return { w: Math.round(s?.width ?? 0), left: s?.left ?? -1, inputLeft: i.left, padding: parseFloat(getComputedStyle(input).paddingLeft) };
    });
    assert.equal(r.w, 16, 'a 16px icon beside the input');
    assert.ok(r.left >= r.inputLeft && r.left < r.inputLeft + 24, 'the icon sits at the start of the field');
    assert.ok(r.padding >= 24, 'the text starts after the icon');
  } finally {
    await page.close();
  }
});

test('empty states show one muted 32–40px icon', async () => {
  for (const name of ['list.html', 'detail.html']) {
    const page = await open(name, 'empty');
    try {
      const regions = await page.$$eval('[data-state="empty"]', (els) =>
        els.filter((e) => !e.hidden && e.getClientRects().length > 0).map((e) =>
          [...e.querySelectorAll('svg')].map((s) => ({ w: Math.round(s.getBoundingClientRect().width), hidden: s.getAttribute('aria-hidden') === 'true' }))));
      assert.ok(regions.length > 0, `${name}: a visible empty state`);
      for (const svgs of regions) {
        assert.equal(svgs.length, 1, `${name}: one icon per empty state`);
        assert.ok(svgs[0].w >= 32 && svgs[0].w <= 40 && svgs[0].hidden, `${name}: ${JSON.stringify(svgs[0])}`);
      }
    } finally {
      await page.close();
    }
  }
});

test('the list empty state swaps its icon between first use and no results', async () => {
  const page = await open('list.html', 'empty');
  try {
    const href = () => page.$eval('[data-state="empty"] use', (u) => u.getAttribute('href'));
    const title = await text(page, '#empty-title');
    const first = await href();
    assert.equal(first, title.startsWith('No orders yet') ? '#i-shopping-cart' : '#i-search-x', `${title}: ${first}`);
  } finally {
    await page.close();
  }
});

test('error states keep the danger tone with a small icon', async () => {
  for (const name of ['list.html', 'detail.html']) {
    const page = await open(name, 'error');
    try {
      const blocks = await page.$$eval('[data-state="error"]', (els) =>
        els.filter((e) => !e.hidden && e.getClientRects().length > 0).map((e) => ({
          svgs: [...e.querySelectorAll('svg')].map((s) => Math.round(s.getBoundingClientRect().width)),
          bg: getComputedStyle(e).backgroundColor,
        })));
      assert.ok(blocks.length > 0, `${name}: a visible error state`);
      for (const b of blocks) {
        assert.equal(b.svgs.length, 1, `${name}: one icon`);
        assert.ok(b.svgs[0] >= 16 && b.svgs[0] <= 20, `${name}: ${b.svgs[0]}px icon`);
        const [r, , blue, a = 1] = b.bg.match(/[\d.]+/g).map(Number);
        assert.ok(a > 0 && b.bg !== 'rgb(255, 255, 255)', `${name}: tinted background ${b.bg}`);
        assert.ok(r > blue, `${name}: a red tint ${b.bg}`);
      }
    } finally {
      await page.close();
    }
  }
});

test('no text glyphs stand in for icons', async () => {
  for (const name of TEMPLATES) {
    const page = await open(name);
    try {
      const glyphs = await page.$$eval('button', (els) => els.map((b) => b.textContent.trim()).filter((t) => ['‹', '›', '⋯', '×', '✕', '…'].includes(t)));
      assert.deepEqual(glyphs, [], name);
    } finally {
      await page.close();
    }
  }
});
