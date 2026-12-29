// Shared match-history view: CSS and browser code used by the standalone preview and the proposal page.
// Everything is scoped under a .mh wrapper so it can sit inside another page's styles.

export const HISTORY_CSS = `
.mh { --mh-panel:#1b1b1b; --mh-deep:#161616; --mh-line:#2c2c2c; --mh-text:#ececec; --mh-dim:#9a9a9a; --mh-accent:#E8741E; --mh-good:#5fbf7a; --mh-bad:#e8695f; --mh-neutral:#b9b9b9; --mh-t0:#E8741E; --mh-t1:#5aa9e6; color:var(--mh-text); }
.mh .rally { background:var(--mh-panel); border:1px solid var(--mh-line); border-radius:8px; margin:12px 0; overflow:hidden; }
.mh .rhead { padding:8px 12px; font-weight:600; border-bottom:1px solid var(--mh-line); display:flex; flex-wrap:wrap; gap:6px 14px; }
.mh .rhead span + span { color:var(--mh-dim); font-weight:400; }
.mh .notes { padding:4px 12px; color:var(--mh-dim); font-size:13px; border-bottom:1px solid var(--mh-line); }
.mh .hrow { display:grid; grid-template-columns:4px 44px 80px minmax(110px,150px) 1fr auto 16px; gap:0 10px; align-items:center; width:100%; text-align:left; background:none; border:0; border-bottom:1px solid var(--mh-line); border-radius:0; color:inherit; font:inherit; padding:6px 12px 6px 0; cursor:pointer; }
.mh .hrow:hover { background:#222; }
.mh .hrow.flat { cursor:default; }
.mh .hrow.flat:hover { background:none; }
.mh .stripe { align-self:stretch; }
.mh .t0 .stripe { background:var(--mh-t0); } .mh .t1 .stripe { background:var(--mh-t1); }
.mh .code { font-weight:700; font-size:12px; letter-spacing:.04em; background:none; padding:0; }
.mh .t0 .code, .mh .code.t0 { color:var(--mh-t0); } .mh .t1 .code, .mh .code.t1 { color:var(--mh-t1); }
.mh .action { font-weight:600; }
.mh .detail { color:var(--mh-dim); min-width:0; }
.mh .result { justify-self:end; white-space:nowrap; }
.mh .good { color:var(--mh-good); } .mh .bad { color:var(--mh-bad); } .mh .neutral { color:var(--mh-neutral); }
.mh .final { font-weight:700; }
.mh .caret { color:var(--mh-dim); font-size:11px; }
.mh .hrow[aria-expanded="true"] .caret { transform:rotate(90deg); }
.mh .checks { display:none; padding:8px 12px 12px 26px; border-bottom:1px solid var(--mh-line); background:var(--mh-deep); }
.mh .checks.open { display:block; }
.mh .check + .check { margin-top:18px; padding-top:14px; border-top:1px dashed var(--mh-line); }
.mh .ctitle { font-weight:600; margin-bottom:8px; font-size:15px; }
.mh .opts { color:var(--mh-dim); font-size:13px; margin-bottom:10px; }
.mh .opts div:first-child { color:var(--mh-text); }
.mh .duel { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.9fr) minmax(0,1fr); gap:12px; align-items:stretch; }
.mh .duel.solo { grid-template-columns:minmax(0,1fr) minmax(0,2.9fr); }
.mh .side { background:var(--mh-panel); border:1px solid var(--mh-line); border-radius:8px; padding:10px 12px; min-width:0; }
.mh .side.t0 { border-top:3px solid var(--mh-t0); } .mh .side.t1 { border-top:3px solid var(--mh-t1); } .mh .side.fixed { border-top:3px solid var(--mh-dim); }
.mh .swho { font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.mh .srole { color:var(--mh-dim); font-size:12.5px; margin-bottom:8px; }
.mh .nums { display:flex; align-items:center; gap:10px; }
.mh .hdie { width:46px; height:46px; border:2px solid var(--mh-text); border-radius:8px; display:grid; place-items:center; font-size:22px; font-weight:700; flex:none; }
.mh .hdie.low { width:30px; height:30px; font-size:14px; font-weight:500; border:1px solid var(--mh-line); color:var(--mh-dim); text-decoration:line-through; }
.mh .hdie.none { border-style:dashed; border-color:var(--mh-line); color:var(--mh-dim); font-size:12px; font-weight:500; }
.mh .arrow { color:var(--mh-dim); margin-left:auto; }
.mh .total { text-align:right; }
.mh .total b { display:block; font-size:28px; line-height:1; }
.mh .total span, .mh .cap { color:var(--mh-dim); font-size:11px; text-transform:uppercase; letter-spacing:.06em; }
.mh .mid { display:flex; flex-direction:column; justify-content:center; min-width:0; }
.mh .scap { text-align:center; margin-bottom:6px; }
.mh .sum { margin-top:8px; padding-top:6px; border-top:1px solid var(--mh-line); color:var(--mh-dim); font-size:12.5px; }
.mh .sum div { display:flex; gap:8px; }
.mh .sum div span:first-child { min-width:38px; text-align:right; color:var(--mh-text); }
.mh .track { position:relative; display:flex; height:26px; border-radius:6px; overflow:hidden; border:1px solid var(--mh-line); }
.mh .zone { display:grid; place-items:center; font-size:12px; color:var(--mh-dim); border-right:1px solid var(--mh-line); white-space:nowrap; overflow:hidden; min-width:0; }
.mh .zone:last-child { border-right:0; }
.mh .zone.on { background:rgba(232,116,30,.22); color:var(--mh-text); font-weight:700; }
.mh .zone.fail { background:rgba(232,105,95,.16); }
.mh .zone.fail.on { background:rgba(232,105,95,.38); }
.mh .rail { position:relative; height:34px; }
.mh .tick { position:absolute; top:2px; transform:translateX(-50%); font-size:11px; color:var(--mh-dim); white-space:nowrap; }
.mh .pin { position:absolute; top:-3px; bottom:18px; width:0; border-left:2px solid var(--mh-text); transform:translateX(-1px); pointer-events:none; }
.mh .pin::after { content:attr(data-v); position:absolute; bottom:-18px; left:50%; transform:translateX(-50%); background:var(--mh-text); color:#111; font-size:12px; font-weight:700; padding:0 6px; border-radius:4px; white-space:nowrap; }
.mh .pin.good::after { background:var(--mh-good); } .mh .pin.bad::after { background:var(--mh-bad); color:#fff; }
.mh .hnote { color:var(--mh-dim); font-size:13px; margin-top:6px; }
.mh .snote { text-align:center; margin-top:0; }
.mh .point { padding:8px 12px; font-weight:600; display:flex; flex-wrap:wrap; gap:6px 14px; }
.mh .point .len { color:var(--mh-dim); font-weight:400; }
@media (max-width:640px) {
  .mh .duel, .mh .duel.solo { grid-template-columns:1fr; }
  .mh .mid { padding:6px 0 0; }
  .mh .zone { font-size:11px; }
  .mh .hrow { grid-template-columns:4px 40px 1fr auto 14px; grid-template-areas:"s c a r k" "s c p p k" "s c d d k"; padding-right:8px; }
  .mh .stripe { grid-area:s; } .mh .hrow .code { grid-area:c; } .mh .action { grid-area:a; } .mh .player { grid-area:p; } .mh .detail { grid-area:d; font-size:13px; } .mh .result { grid-area:r; } .mh .caret { grid-area:k; }
}
`;

// Defines window.MatchHistory.renderSet(listEl, history, setIndex, { allOpen }) and .open(listEl, rallyNumber).
export const HISTORY_JS = `
window.MatchHistory = (() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sg = v => (Math.round(v * 10) === 0 ? '0.0' : (v > 0 ? '+' : '') + v.toFixed(1));
  function sideNode(H, p) {
    const team = p.who && p.who.endsWith('(' + H.teams[1].code + ')') ? 't1' : p.who && p.who.endsWith('(' + H.teams[0].code + ')') ? 't0' : 'fixed';
    const box = el('div', 'side ' + team);
    box.appendChild(el('div', 'swho', p.who));
    box.appendChild(el('div', 'srole', p.role));
    const nums = el('div', 'nums');
    if (p.dice) {
      nums.appendChild(el('span', 'hdie', p.kept));
      nums.appendChild(el('span', 'hdie low', p.dice[p.dice[0] === p.kept ? 1 : 0]));
    } else nums.appendChild(el('span', 'hdie none', 'no roll'));
    const tot = el('div', 'total');
    tot.appendChild(el('b', null, p.total));
    tot.appendChild(el('span', null, 'total'));
    nums.appendChild(el('span', 'arrow', '='));
    nums.appendChild(tot);
    box.appendChild(nums);
    const sum = el('div', 'sum');
    const add = (v, t) => { const d = el('div'); d.appendChild(el('span', null, v)); d.appendChild(el('span', null, t)); sum.appendChild(d); };
    if (p.dice) { add(String(p.kept), 'd20, higher of ' + p.dice.join(' and ')); add('+' + p.stat, p.statLabel); }
    else add(p.base, 'base difficulty');
    for (const m of p.mods) { const i = m.indexOf(' '); add(m.slice(0, i), m.slice(i + 1)); }
    box.appendChild(sum);
    return box;
  }
  function sliderNode(s) {
    const pos = v => ((v - s.lo) / (s.hi - s.lo)) * 100;
    const wrap = el('div', 'slider'), track = el('div', 'track'), rail = el('div', 'rail');
    for (const z of s.zones) {
      const n = el('div', 'zone' + (z.fail ? ' fail' : '') + (z.on ? ' on' : ''), z.name);
      n.style.width = (pos(z.to) - pos(z.from)) + '%';
      n.title = z.title || z.name;
      track.appendChild(n);
    }
    const placed = [pos(s.value)];
    for (const t of s.ticks) {
      const x = pos(t.v);
      if (placed.some(q => Math.abs(q - x) < 9)) continue;
      placed.push(x);
      const n = el('span', 'tick', t.label);
      n.style.left = x + '%';
      rail.appendChild(n);
    }
    const pin = el('div', 'pin ' + s.tone);
    pin.style.left = pos(s.value) + '%';
    pin.dataset.v = s.valueLabel;
    rail.appendChild(pin);
    wrap.appendChild(el('div', 'cap scap', s.cap));
    wrap.appendChild(track);
    wrap.appendChild(rail);
    return wrap;
  }
  function marginSlider(c) {
    const fin = c.bands.filter(b => b.from != null).map(b => b.from);
    const lo0 = Math.min(...fin, c.margin), hi0 = Math.max(...fin, c.margin), pad = Math.max(3, (hi0 - lo0) * 0.25);
    const lo = lo0 - pad, hi = hi0 + pad, asc = c.bands.slice().reverse();
    return sliderNode({ lo, hi, cap: 'margin', value: c.margin, valueLabel: sg(c.margin), tone: c.tone,
      zones: asc.map((b, i) => ({ name: b.name, on: b.on, from: b.from == null ? lo : b.from, to: i + 1 < asc.length ? asc[i + 1].from : hi, title: b.name + (b.from == null ? '' : ' from ' + sg(b.from)) })),
      ticks: asc.filter(b => b.from != null).map(b => ({ v: b.from, label: sg(b.from) })) });
  }
  function riskSlider(r) {
    const zones = [];
    if (!r.none && r.edge > r.lo) zones.push({ name: r.word, fail: true, on: r.failed, from: r.lo, to: Math.min(r.edge, r.hi), title: r.label });
    zones.push({ name: 'In', on: !r.failed, from: r.none ? r.lo : Math.max(r.edge, r.lo), to: r.hi, title: r.label });
    const ticks = (r.none ? [] : [{ v: r.edge, label: r.edgeLabel }]).concat([{ v: r.lo, label: r.loLabel }, { v: r.hi, label: r.hiLabel }]);
    const wrap = sliderNode({ lo: r.lo, hi: r.hi, cap: r.cap, value: Math.min(r.value, r.hi), valueLabel: r.valueLabel, tone: r.failed ? 'bad' : 'neutral', zones, ticks });
    wrap.appendChild(el('div', 'hnote snote', r.label + '.'));
    return wrap;
  }
  function fitZones(root) { for (const z of root.querySelectorAll('.zone')) if (z.textContent && z.scrollWidth > z.clientWidth + 1) z.textContent = ''; }
  function checkNode(H, c) {
    const box = el('div', 'check');
    if (c.options) { const o = el('div', 'opts'); c.options.forEach(t => o.appendChild(el('div', null, t))); box.appendChild(o); }
    const title = el('div', 'ctitle');
    title.append(c.name + ': ');
    title.appendChild(el('span', c.tone, c.result));
    box.appendChild(title);
    const duel = el('div', 'duel' + (c.against ? '' : ' solo'));
    duel.appendChild(sideNode(H, c.roll));
    const mid = el('div', 'mid');
    if (c.bands && c.margin != null) mid.appendChild(marginSlider(c));
    else if (c.risk) mid.appendChild(riskSlider(c.risk));
    duel.appendChild(mid);
    if (c.against) duel.appendChild(sideNode(H, c.against));
    box.appendChild(duel);
    if (c.note) box.appendChild(el('div', 'hnote', c.note));
    return box;
  }
  function renderSet(list, H, setIdx, opts = {}) {
    list.textContent = '';
    list.classList.add('mh');
    for (const r of H.sets[setIdx].rallies) {
      const card = el('section', 'rally');
      card.dataset.rally = r.n;
      const head = el('div', 'rhead');
      r.header.split(' | ').forEach(p => head.appendChild(el('span', null, p)));
      card.appendChild(head);
      if (r.notes) card.appendChild(el('div', 'notes', r.notes));
      for (const row of r.rows) {
        const has = row.checks.length > 0;
        const b = el(has ? 'button' : 'div', 'hrow t' + row.team + (has ? '' : ' flat'));
        b.appendChild(el('span', 'stripe'));
        b.appendChild(el('span', 'code', row.code));
        b.appendChild(el('span', 'action', row.action));
        b.appendChild(el('span', 'player', row.player));
        b.appendChild(el('span', 'detail', row.detail));
        b.appendChild(el('span', 'result ' + row.tone + (row.final ? ' final' : ''), row.result));
        b.appendChild(el('span', 'caret', has ? '\\u25B6' : ''));
        card.appendChild(b);
        if (has) {
          const box = el('div', 'checks' + (opts.allOpen ? ' open' : ''));
          row.checks.forEach(c => box.appendChild(checkNode(H, c)));
          b.setAttribute('aria-expanded', !!opts.allOpen);
          b.onclick = () => { const open = box.classList.toggle('open'); b.setAttribute('aria-expanded', open); if (open) fitZones(box); };
          card.appendChild(box);
        }
      }
      const pt = el('div', 'point');
      r.point.split(' | ').forEach((p, i) => pt.appendChild(el('span', i === 0 ? 't' + r.winner + ' code' : null, p)));
      pt.appendChild(el('span', 'len', r.length));
      card.appendChild(pt);
      list.appendChild(card);
    }
    if (opts.allOpen) fitZones(list);
  }
  // Scrolls a rally into view (inside its scroll container if it has one) and opens every row in it.
  function open(list, rallyN) {
    const card = list.querySelector('[data-rally="' + rallyN + '"]');
    if (!card) return;
    for (const b of card.querySelectorAll('button.hrow[aria-expanded="false"]')) b.click();
    card.scrollIntoView({ block: 'start' });
  }
  return { renderSet, open };
})();
`;
