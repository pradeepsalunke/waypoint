// Browser checks for every workflow. Start the app with `npm start -- --port 5195`, then `npm run e2e`.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import puppeteer from 'puppeteer-core';

const AXE = createRequire(import.meta.url).resolve('axe-core');

const BASE = process.env.URL ?? 'http://localhost:5195/';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS = process.env.SHOTS ?? 'e2e/shots';
mkdirSync(SHOTS, { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;

async function check(name, run, { width = 1440, height = 900, hash = '', dark = false } = {}) {
  const context = await browser.createBrowserContext(); // own storage, so checks cannot affect each other
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.setViewport({ width, height, hasTouch: width < 768, isMobile: width < 768 });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
  const t = tools(page, context);
  try {
    await page.goto(BASE + hash);
    await page.waitForSelector('.row.active, .card.active, .detail, .settings, .empty', { timeout: 8000 });
    await run(t, page, context);
    if (errors.length) throw new Error('Console: ' + errors.join(' | '));
    console.log('ok    ' + name);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: `${SHOTS}/fail-${name.replace(/\W+/g, '-')}.png` }).catch(() => {});
  }
  await context.close();
}

function tools(page, context) {
  const text = (s) => page.$eval(s, (e) => e.innerText.trim());
  const t = {
    text,
    count: (s) => page.$$eval(s, (e) => e.length),
    total: async () => +(await text('.topbar .count')).split('\n')[0].match(/\d+/)[0],
    key: async (...keys) => { for (const k of keys) { await page.keyboard.press(k); await sleep(60); } },
    combo: async (...keys) => { for (const k of keys.slice(0, -1)) await page.keyboard.down(k); await page.keyboard.press(keys.at(-1)); for (const k of keys.slice(0, -1)) await page.keyboard.up(k); await sleep(90); },
    type: async (s) => { await page.keyboard.type(s); await sleep(60); },
    until: (fn, ...args) => page.waitForFunction(fn, { timeout: 4000 }, ...args),
    has: (s, wanted) => t.until((sel, w) => [...document.querySelectorAll(sel)].some((e) => e.innerText.includes(w)), s, wanted),
    gone: (s) => t.until((sel) => !document.querySelector(sel), s),
    shot: (name) => page.screenshot({ path: `${SHOTS}/${name}.png` }),
    is: (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); },
    reload: async () => { await page.reload(); await page.waitForSelector('.row, .card, .detail, .empty'); await sleep(200); },
    tab: async (hash = '') => { const p = await context.newPage(); await p.goto(BASE + hash); await p.waitForSelector('.row, .card'); return p; },
  };
  return t;
}

const board = '#/team/FER/issues?view=board';
const checks = [
  ['create by keyboard, keep draft, survive refresh', async (t, page) => {
    await t.key('c'); await t.type('Harbour lights stay on'); await t.key('Escape'); await t.gone('.composer');
    await t.key('c'); t.is(await page.$eval('.composer-name', (e) => e.value), 'Harbour lights stay on', 'draft');
    await t.combo(mod, 'Enter'); await t.gone('.composer'); await t.has('.row', 'Harbour lights stay on');
    await t.has('.toast', 'Created FER-37'); await t.reload(); await t.has('.row', 'Harbour lights stay on'); t.is(await t.total(), 37, 'total');
    await t.combo(mod, 'z'); await sleep(200); t.is(await t.total(), 36, 'undo after refresh');
    await t.combo('Shift', mod, 'z'); await sleep(200); t.is(await t.total(), 37, 'redo');
  }],
  ['empty title shows a message', async (t, page) => {
    await t.key('c'); await t.combo(mod, 'Enter'); await t.has('.field-error', 'title');
    t.is(await page.evaluate(() => document.activeElement.className), 'composer-name', 'focus');
  }],
  ['typing never triggers shortcuts', async (t) => {
    await t.key('c'); await t.type('spalxvcjk?/'); t.is(await t.count('.picker, .help, .command'), 0, 'layers');
  }],
  ['change status, priority, assignee and labels by keyboard', async (t) => {
    const id = await t.text('.row.active .code');
    for (const [k, word] of [['s', 'done'], ['p', 'low'], ['a', 'dana']]) { await t.key(k); await t.type(word); await t.key('Enter'); await t.gone('.picker'); }
    await t.key('l'); await t.type('docs'); await t.key('Enter', 'Escape'); await t.gone('.picker'); await t.key('Enter');
    await t.has('.panel', 'Done');
    for (const w of ['Low', 'Dana Kim', 'Docs']) await t.has('.panel', w);
    t.is((await t.text('.topbar .code')).split(/\s/)[0], id, 'same issue');
    for (const w of ['Status:', 'Priority:', 'Assignee:', 'Added label Docs']) await t.has('.activity', w);
    await t.shot('issue');
  }],
  ['bulk edit is one undo', async (t) => {
    await t.combo('Shift', 'ArrowDown'); await t.combo('Shift', 'ArrowDown'); await t.has('.bulk', '3 selected'); await t.shot('bulk');
    await t.key('s'); await t.type('canc'); await t.key('Enter'); await t.has('.toast', 'on 3 issues');
    await t.key('Escape'); await t.combo(mod, 'z'); await t.has('.toast', 'Undid');
    await t.combo(mod, 'z'); await t.has('.toast', 'Nothing to undo');
  }],
  ['Escape closes one layer at a time', async (t) => {
    await t.key('c'); await (await t.count('.composer')); await t.type('x');
    await clickText(t, '.composer .chip', 'Todo'); await t.has('.picker', 'Backlog'); await t.key('Escape'); await t.gone('.picker');
    t.is(await t.count('.composer'), 1, 'composer stays'); await t.key('Escape'); await t.gone('.composer');
  }],
  ['command menu runs actions and finds issues', async (t, page) => {
    await t.combo(mod, 'k'); await t.has('.command-about', 'FER-'); await t.shot('command'); await t.type('board'); await t.key('Enter'); await page.waitForSelector('.board');
    await t.combo(mod, 'k'); await t.type('wheelchair'); await t.key('Enter'); await page.waitForSelector('.detail'); t.is((await t.text('.topbar .code')).split(/\s/)[0], 'FER-8', 'issue');
  }],
  ['filters live in the URL and can be saved', async (t, page) => {
    await t.key('f'); await t.type('label'); await t.key('Enter'); await t.type('bug'); await t.key('Enter', 'Escape'); await t.gone('.picker');
    if (!page.url().includes('label=bug')) throw new Error('URL: ' + page.url());
    const n = await t.total(); await t.reload(); t.is(await t.total(), n, 'after refresh');
    await clickText(t, '.link', 'Save view'); await sleep(80); await page.focus('.name-view input'); await t.type('My bugs'); await t.key('Enter'); await t.has('.sidebar a[aria-current]', 'My bugs');
    await clickText(t, '.sidebar a', 'All issues'); await sleep(200); t.is(await t.total(), 36, 'all'); await page.goBack(); await sleep(250); t.is(await t.total(), n, 'Back');
    await t.key('Enter'); await page.waitForSelector('.detail'); await t.key('Escape'); await page.waitForSelector('.row'); t.is(await t.total(), n, 'filters kept after opening an issue');
  }],
  ['saved view opens from its own link', async (t) => { await t.has('.topbar h1', 'Urgent and open'); }, { hash: '#/views/urgent' }],
  ['no matches and clear', async (t) => {
    await t.key('/'); await t.type('zzzz'); await t.has('.empty', 'Nothing matches'); await clickText(t, '.empty .btn', 'Clear filters'); await sleep(200); t.is(await t.total(), 36, 'all');
  }],
  ['move a card by keyboard', async (t, page) => {
    const id = await t.text('.card.active .code'); await t.key('Space', 'ArrowRight', 'ArrowDown'); t.is(await t.count('.card.lifted'), 1, 'lifted'); await t.shot('lifted'); await t.key('Escape'); t.is(await column(page, id), 'Backlog', 'cancelled');
    await t.key('Space', 'ArrowRight', 'ArrowDown', 'Space'); await sleep(150); t.is(await column(page, id), 'Todo', 'moved'); await t.reload(); t.is(await column(page, id), 'Todo', 'after refresh');
    await t.combo(mod, 'z'); await sleep(150); t.is(await column(page, id), 'Backlog', 'undone');
  }, { hash: board }],
  ['drag a card by mouse, under a filter', async (t, page) => {
    const id = await page.$eval('.column:nth-child(2) .card .code', (e) => e.innerText);
    const [a, b] = [await box(page, '.column:nth-child(2) .card h3'), await box(page, '.column:nth-child(5) .cards')];
    await page.mouse.move(a.x + 40, a.y + 6); await page.mouse.down(); await page.mouse.move(a.x + 70, a.y + 20, { steps: 5 }); await page.mouse.move(b.x + 90, b.y + 50, { steps: 14 }); await sleep(250); await t.shot('drag'); await page.mouse.up();
    await t.has('.toast', `${id} moved to Done, which this filter hides`); t.is(await t.count('.board'), 1, 'still on the board');
    await clickText(t, '.toast button', 'Undo'); await sleep(200); t.is(await column(page, id), 'Todo', 'undone');
  }, { hash: board + '&status=todo,review' }],
  ['a failed save rolls back and can be retried', async (t, page) => {
    await page.click('.switch input'); await clickText(t, '.sidebar a', 'All issues'); await page.waitForSelector('.row.active');
    const before = await t.text('.row.active .title'); await t.key('s'); await t.type('canc'); await t.key('Enter'); await t.has('.toast.error', 'put it back'); t.is(await t.text('.row.active .title'), before, 'row'); await t.shot('error');
    await t.key('c'); await t.type('Keep this text'); await t.combo(mod, 'Enter'); await t.has('.field-error', 'still here'); t.is(await page.$eval('.composer-name', (e) => e.value), 'Keep this text', 'text kept'); await t.key('Escape');
    await clickText(t, '.sidebar a', 'Settings'); await page.waitForSelector('.switch'); await page.click('.switch input'); await clickText(t, '.toast button', 'Try again'); await sleep(250); await clickText(t, '.sidebar a', 'All issues'); await page.waitForSelector('.row'); await t.has('.group-row', 'Canceled\n3');
  }, { hash: '#/settings' }],
  ['delete, restore and missing issues', async (t, page) => {
    await clickText(t, '.topbar .btn', 'Delete'); await t.has('.empty', 'was deleted'); await clickText(t, '.empty .btn', 'Restore'); await page.waitForSelector('.detail-title');
    await page.goto(BASE + '#/issue/FER-999'); await t.has('.empty', 'doesn’t exist');
  }, { hash: '#/issue/FER-3' }],
  ['edit text, empty title comes back, refresh keeps it', async (t, page) => {
    await page.click('.detail-title', { clickCount: 3 }); await t.type('Bicycles for foot passengers'); await t.key('Enter'); await page.click('.detail-body'); await t.type('Up to two each.'); await page.reload(); await page.waitForSelector('.detail-title'); await sleep(200);
    t.is(await page.$eval('.detail-title', (e) => e.value), 'Bicycles for foot passengers', 'title'); t.is(await page.$eval('.detail-body', (e) => e.value), 'Up to two each.', 'body');
    await page.click('.detail-title', { clickCount: 3 }); await t.key('Backspace'); await t.has('.field-error', 'needs a title'); await page.click('.detail-body'); await sleep(80); t.is(await page.$eval('.detail-title', (e) => e.value), 'Bicycles for foot passengers', 'restored');
  }, { hash: '#/issue/FER-3' }],
  ['two tabs stay in step', async (t, page) => {
    const other = await t.tab(); await page.bringToFront(); await t.key('c'); await t.type('From the first tab'); await t.combo(mod, 'Enter'); await t.gone('.composer');
    await other.waitForFunction(() => document.body.innerText.includes('From the first tab'), { timeout: 4000 });
  }],
  ['5,000 issues stay fast', async (t, page) => {
    await clickText(t, '.setting .btn', 'Load 5,000'); await page.waitForSelector('.row'); await sleep(300); t.is(await t.total(), 5000, 'total'); if ((await t.count('.row')) > 80) throw new Error('list is not virtual');
    const ms = await page.evaluate(async () => { const s = performance.now(); for (let i = 0; i < 60; i++) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true })); await new Promise(requestAnimationFrame); } return (performance.now() - s) / 60; });
    console.log(`      ${ms.toFixed(1)} ms per key press`); if (ms > 34) throw new Error('slow'); t.is(await t.count('.row.active'), 1, 'active row on screen');
    await t.key('s'); await t.type('done'); const s = Date.now(); await t.key('Enter'); await t.gone('.picker'); console.log(`      status change ${Date.now() - s} ms`);
    await t.key('v'); await page.waitForSelector('.board'); t.is(await t.count('.card'), 360, 'cards limited');
  }, { hash: '#/settings' }],
  ...[[1440, 900], [1024, 768], [768, 1024], [390, 844], [320, 640]].flatMap(([width, height]) => [['list', ''], ['board', board], ['issue', '#/issue/FER-1'], ['settings', '#/settings']].map(([name, hash]) => [`${name} fits ${width}px`, async (t, page) => {
    const wide = await page.evaluate(() => { const w = innerWidth; const inside = (e) => e.closest('.board, .filterbar, .sidebar, .sr, .skip, .bulk, .new-issue span, .segmented span, .danger-text span'); return [document.documentElement.scrollWidth > w && 'page', ...[...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > w + 1 && !inside(e); }).slice(0, 3).map((e) => e.className || e.tagName)].filter(Boolean); });
    t.is(wide, [], 'too wide');
    if (width < 768) { const small = await page.$$eval('.topbar button, .panel button, .filterbar button', (b) => b.map((e) => [e.getBoundingClientRect(), e.innerText || e.ariaLabel]).filter(([r]) => r.width && r.height < 40).map(([, n]) => n)); t.is(small, [], 'small targets'); }
    await t.shot(`${name}-${width}`);
  }, { width, height, hash }])),
  ['phone: pick status from a bottom sheet, open the menu', async (t, page) => {
    await page.tap('.prop-value'); await t.has('.picker', 'Backlog'); await sleep(150); await t.shot('phone-sheet'); await page.touchscreen.tap(100, 100); await t.gone('.picker'); await page.tap('.topbar .icon-btn'); await sleep(250); await t.shot('phone-menu'); await clickText(t, '.sidebar a', 'Bug board'); await page.waitForSelector('.board');
    await page.tap('.new-issue'); await page.waitForSelector('.composer'); await sleep(200); await t.shot('phone-composer');
  }, { width: 390, height: 844, hash: '#/issue/FER-1' }],
  ...[false, true].flatMap((dark) => [['list', '', []], ['board', board, []], ['issue', '#/issue/FER-1', []], ['settings', '#/settings', []], ['form', '', ['c']], ['command menu', '', ['menu']], ['picker', '', ['s']], ['selection', '', ['x']]].map(([name, hash, keys]) => [`accessible ${name}${dark ? ' (dark)' : ''}`, async (t, page) => {
    for (const k of keys) k === 'menu' ? await t.combo(mod, 'k') : await t.key(k);
    await sleep(350); await page.addScriptTag({ path: AXE });
    const found = await page.evaluate(async () => (await axe.run()).violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0].target} ${v.nodes[0].failureSummary.split('\n')[1]}`));
    t.is(found, [], 'axe');
  }, { hash, dark }])),
  ['dark theme', async (t, page) => { await t.shot('dark-list'); await t.key('v'); await page.waitForSelector('.board'); await t.shot('dark-board'); }, { dark: true }],
];

const box = async (page, s) => (await page.$(s)).boundingBox();
const column = (page, id) => page.$$eval('.column', (cols, want) => cols.find((c) => [...c.querySelectorAll('.code')].some((e) => e.innerText === want))?.querySelector('h2').innerText, id);
async function clickText(t, selector, words) {
  await t.has(selector, words);
  await t.until((s, w) => { const e = [...document.querySelectorAll(s)].find((x) => x.innerText.includes(w)); e?.click(); return !!e; }, selector, words);
}

const only = process.argv[2];
const queue = checks.filter(([name]) => !only || name.includes(only));
const total = queue.length;
// Focus and BroadcastChannel are per page, so a few at a time is safe and quick.
await Promise.all(Array.from({ length: 4 }, async () => { for (let c; (c = queue.shift()); ) await check(...c); }));
await browser.close();
console.log(`\n${total - failed} of ${total} passed`);
process.exit(failed ? 1 : 0);
