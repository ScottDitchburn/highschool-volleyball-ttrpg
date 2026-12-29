// Headless check of the built proposal page: clicks through it, reports console errors, empty
// tables, unresolved values and horizontal overflow, and saves screenshots.
// node check-proposal.mjs <screenshot dir>   (run from the repo root)
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const out = process.argv[2];
const b = await chromium.launch({ channel: process.env.PW_CHANNEL || 'msedge' });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await p.goto(pathToFileURL('poc/volleyball-manager/volleyball-manager-proposal.html').href);
await p.screenshot({ path: out + '/s0.png' });
for (let i = 0; i < 7; i++) {
  await p.click(`#steps [data-step="${i}"]`);
  if (i === 1) await p.fill('#inSchool', 'Karasawa High');
  if (i === 3) await p.click('#scr [data-pos="MB"]');
  await p.locator('#ftue').screenshot({ path: `${out}/step${i}.png` });
}
await p.locator('#rules').screenshot({ path: out + '/rules.png' });
await p.click('#showcase');
await p.waitForTimeout(300);
const opened = await p.locator('#history .checks.open').count();
await p.locator('#match').screenshot({ path: out + '/match.png' });
await p.click('#setTabs [data-set="1"]');
await p.click('#expandAll');
const rows = await p.locator('#history .hrow').count(), openAll = await p.locator('#history .checks.open').count();
await p.click('#expandAll');
await p.click('#boxTabs [data-box="1"]');
await p.locator('#tests').screenshot({ path: out + '/tests.png' });
await p.locator('#backlog').screenshot({ path: out + '/backlog.png' });
await p.locator('#decisions').screenshot({ path: out + '/decisions.png' });
const report = await p.evaluate(() => {
  const text = document.querySelector('main').innerText;
  return {
    emptyTables: [...document.querySelectorAll('main table[id]')].filter(t => t.rows.length < 2).map(t => t.id),
    emptyParas: [...document.querySelectorAll('main p[id], main div[id]')].filter(e => !e.textContent.trim()).map(e => e.id),
    badValues: (text.match(/undefined|NaN|\[object|null%/g) || []).length,
    wide: document.documentElement.scrollWidth > window.innerWidth,
  };
});
await p.setViewportSize({ width: 390, height: 800 });
const wideM = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
await p.locator('#rules').screenshot({ path: out + '/rules-mobile.png' });
console.log('showcase rows opened:', opened, '| set 2 rows:', rows, 'open after expand-all:', openAll);
console.log('empty tables:', report.emptyTables, '| empty blocks:', report.emptyParas, '| bad values:', report.badValues);
console.log('overflow desktop/mobile:', report.wide, wideM, '| errors:', errs.length ? errs : 'none');
await b.close();
