// Builds match-history-preview.html: the sample match in the short / expanded row format.
import fs from 'node:fs';
import { buildHistory } from '../engine/history.mjs';
import { HISTORY_CSS, HISTORY_JS } from './history-view.mjs';

const here = new URL('.', import.meta.url);
const match = JSON.parse(fs.readFileSync(new URL('./out/sample-match.json', here), 'utf8'));
const history = buildHistory(match);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Match history preview</title>
<style>
:root { --bg:#121212; --panel:#1b1b1b; --line:#2c2c2c; --text:#ececec; --dim:#9a9a9a; --primary:#E8741E; --good:#5fbf7a; --bad:#e8695f; }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--text); font:15px/1.45 system-ui, "Segoe UI", sans-serif; }
main { max-width:980px; margin:0 auto; padding:20px 16px 80px; }
h1 { font-size:22px; margin:0 0 4px; }
.sub { color:var(--dim); margin:0 0 16px; }
.bar { position:sticky; top:0; background:var(--bg); padding:10px 0; display:flex; gap:8px; flex-wrap:wrap; align-items:center; border-bottom:1px solid var(--line); z-index:2; }
button.tab, button.tool { background:var(--panel); color:var(--text); border:1px solid var(--line); border-radius:6px; padding:6px 12px; font:inherit; cursor:pointer; }
button.tab[aria-pressed="true"] { border-color:var(--primary); color:var(--primary); }
.spacer { flex:1; }
.legend { color:var(--dim); font-size:13px; margin:12px 0; }
.legend b { font-weight:600; }
.legend .good { color:var(--good); } .legend .bad { color:var(--bad); }
${HISTORY_CSS}
</style>
</head>
<body>
<main>
<h1 id="title"></h1>
<p class="sub">Match history preview. Each row is one touch and shows only its outcome. Select a row to see how it was resolved.</p>
<div class="bar" id="bar"></div>
<p class="legend">Rows read <b>team, action, player, detail, result</b>. Results are worded for the player on the row: <span class="good">green is good for them</span>, <span class="bad">red is bad</span>, bold ends the point. In the detail view the left card is the row's player, the right card is what they were up against, and the slider between them shows where the margin landed. Serves and attacks have no opponent roll, so their slider shows the kept d20 plus the player's stat against the fault or error line.</p>
<div id="list"></div>
</main>
<script>
const H = "__DATA__";
${HISTORY_JS}
let setIdx = 0, allOpen = false;
document.getElementById('title').textContent = H.teams[0].name + ' vs ' + H.teams[1].name + ' (' + H.sets.map(s => s.score.join('-')).join(', ') + ')';
function render() {
  const bar = document.getElementById('bar');
  bar.textContent = '';
  H.sets.forEach((s, i) => { const b = document.createElement('button'); b.className = 'tab'; b.textContent = 'Set ' + s.n + '  ' + H.teams[0].code + ' ' + s.score[0] + '-' + s.score[1] + ' ' + H.teams[1].code; b.setAttribute('aria-pressed', i === setIdx); b.onclick = () => { setIdx = i; render(); window.scrollTo(0, 0); }; bar.appendChild(b); });
  const sp = document.createElement('span'); sp.className = 'spacer'; bar.appendChild(sp);
  const t = document.createElement('button'); t.className = 'tool'; t.textContent = allOpen ? 'Collapse all' : 'Expand all';
  t.onclick = () => { allOpen = !allOpen; render(); };
  bar.appendChild(t);
  MatchHistory.renderSet(document.getElementById('list'), H, setIdx, { allOpen });
}
render();
</script>
</body>
</html>
`;
const out = new URL('../match-history-preview.html', here);
fs.writeFileSync(out, html.replace('"__DATA__"', () => JSON.stringify(history).replace(/</g, '\\u003c')));
console.log('wrote match-history-preview.html', (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
