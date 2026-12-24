// The only script of the pages. It asks for the current picture and sends the clicks. All rules are on the server.
const view = document.getElementById('view');
const problem = document.getElementById('problem');

async function send(body) {
  if (problem) problem.hidden = true;
  try {
    const reply = await fetch('/demo/do', { method: 'POST', headers: { 'content-type': 'application/json', 'x-demo': '1' }, body: JSON.stringify(body) });
    if (!reply.ok) throw new Error((await reply.json()).error);
  } catch (error) { if (problem) { problem.textContent = error.message; problem.hidden = false; } }
}

let wanted = '';
/** Puts new content in place and keeps what the reader opened, scrolled and ticked. */
function replace(target, html) {
  const open = new Set([...target.querySelectorAll('details[open][data-key]')].map((d) => d.dataset.key));
  const scroll = Object.fromEntries([...target.querySelectorAll('[data-keep]')].map((e) => [e.dataset.keep, e.scrollTop]));
  const ticked = new Set([...target.querySelectorAll('input:checked')].map((i) => i.name + i.value));
  // The control that has the keyboard keeps it, also when a click has just switched it off.
  const own = (e) => (e?.dataset?.do ? `[data-do="${e.dataset.do}"]${e.dataset.kind ? `[data-kind="${e.dataset.kind}"]` : ''}` : e?.dataset?.tab ? `[data-tab="${e.dataset.tab}"]` : e?.id && target.contains(e) ? `#${e.id}` : '');
  const active = own(document.activeElement);
  if (active) wanted = active;
  else if (document.activeElement !== document.body) wanted = '';
  const known = new Set([...target.querySelectorAll('details[data-key]')].map((d) => d.dataset.key));
  const tab = target.querySelector('[role=tab][aria-selected=true]')?.dataset.tab;
  const across = Object.fromEntries([...target.querySelectorAll('[data-end]')].map((e) => [e.dataset.keep, e.scrollLeft + e.clientWidth >= e.scrollWidth - 40 ? Infinity : e.scrollLeft]));
  target.innerHTML = html;
  for (const d of target.querySelectorAll('details[data-key]')) if (known.has(d.dataset.key)) d.open = open.has(d.dataset.key);
  for (const e of target.querySelectorAll('[data-keep]')) e.scrollTop = scroll[e.dataset.keep] ?? 0;
  for (const i of target.querySelectorAll('input[type=checkbox]')) i.checked = ticked.has(i.name + i.value);
  if (tab) show(target, tab);
  for (const e of target.querySelectorAll('[data-end]')) e.scrollLeft = across[e.dataset.keep] === Infinity || across[e.dataset.keep] === undefined ? e.scrollWidth : across[e.dataset.keep];
  // The newest step of the story stays in sight.
  const step = target.querySelector('.steps .last:last-of-type, .steps .last');
  if (step) { const list = step.parentElement; const at = [...list.querySelectorAll('.last')].at(-1); list.scrollTop = at.offsetTop - list.offsetTop - list.clientHeight / 2; }
  // After an answer, its button is gone. Then the next step is the natural place.
  if (wanted) (target.querySelector(wanted) ?? target.querySelector('[data-do=step], [data-do=new]'))?.focus({ preventScroll: true });
}

/** Shows one tab. Without the chosen one, for example in another story, the first stays open. */
function show(target, key) {
  if (!target.querySelector(`[data-panel="${key}"]`)) return;
  for (const t of target.querySelectorAll('[role=tab]')) t.setAttribute('aria-selected', String(t.dataset.tab === key));
  for (const p of target.querySelectorAll('[role=tabpanel]')) p.hidden = p.dataset.panel !== key;
}

if (view) {
  view.addEventListener('click', (e) => { const t = e.target.closest('[role=tab]'); if (!t) return; show(view, t.dataset.tab); for (const x of view.querySelectorAll('[data-end]')) x.scrollLeft = x.scrollWidth; });
  let last = '';
  // An open list would close if the page changed under it. Ten seconds are enough to choose.
  let choosing;
  const done = () => { clearTimeout(choosing); choosing = undefined; };
  view.addEventListener('mousedown', (e) => { if (e.target.tagName === 'SELECT') { done(); choosing = setTimeout(done, 10_000); } });
  view.addEventListener('focusout', done);
  view.addEventListener('keydown', (e) => {
    const all = [...view.querySelectorAll('[role=tab]')];
    const next = all[(all.indexOf(e.target) + { ArrowRight: 1, ArrowLeft: all.length - 1 }[e.key]) % all.length];
    if (e.target.role === 'tab' && next) { e.preventDefault(); next.focus(); next.click(); }
  });
  let asking = Promise.resolve();
  const draw = () => (asking = asking.then(async () => {
    try {
      const reply = await fetch('/demo/view');
      if (!reply.ok) throw new Error();
      const html = await reply.text();
      if (problem?.dataset.lost) { problem.hidden = true; delete problem.dataset.lost; }
      if (html !== last && !choosing) { last = html; replace(view, html); }
    } catch { if (problem) { problem.dataset.lost = '1'; problem.textContent = 'The service does not answer. Is it running?'; problem.hidden = false; } }
  }));
  const act = async (body) => { await send(body); await draw(); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-do]');
    if (!b) return;
    if (b.getAttribute('aria-busy')) return;
    b.setAttribute('aria-busy', 'true');
    const seconds = Number(document.getElementById('seconds')?.value ?? 3);
    act({ do: b.dataset.do, auto: Boolean(b.dataset.auto), yes: Boolean(b.dataset.yes), kind: b.dataset.kind, seconds }).finally(() => b.removeAttribute('aria-busy'));
  });
  document.addEventListener('change', (e) => { if (e.target.id === 'seconds') { const auto = !document.querySelector('[data-do="pace"]')?.dataset.auto; done(); act({ do: 'pace', auto, seconds: Number(e.target.value) }); } });
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'start') return;
    e.preventDefault();
    const form = new FormData(e.target);
    act({ do: 'start', scenario: e.submitter.value, live: form.getAll('live'), ask: form.has('ask'), auto: form.has('auto'), seconds: 3 }).then(() => scrollTo(0, 0));
  });
  setInterval(() => { if (!document.hidden) draw(); }, 700);
  draw();
}

// The pages of one run show new events by themselves.
const main = document.querySelector('main[data-refresh]');
if (main) setInterval(async () => {
  if (document.hidden || document.activeElement?.tagName === 'SELECT' || main.querySelector('details[open]')) return;
  const reply = await fetch(location.href).catch(() => null);
  if (!reply?.ok) return;
  const fresh = new DOMParser().parseFromString(await reply.text(), 'text/html').querySelector('main');
  if (fresh && fresh.innerHTML !== main.innerHTML) main.innerHTML = fresh.innerHTML;
}, 3000);

// The page of a prepared meeting: the lines appear one after the other.
const lines = document.getElementById('lines');
const play = document.getElementById('play');
if (lines && play) {
  const all = [...lines.children];
  let timer;
  const stop = () => { clearInterval(timer); timer = undefined; play.textContent = 'Play the meeting'; };
  play.addEventListener('click', () => {
    if (timer) return stop();
    let next = all.findIndex((l) => l.hidden);
    if (next < 0) { next = 0; for (const l of all) l.hidden = true; }
    play.textContent = 'Pause';
    timer = setInterval(() => { if (next >= all.length) return stop(); all[next].hidden = false; all[next].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); next++; }, 1100);
  });
  document.getElementById('all')?.addEventListener('click', () => { stop(); for (const l of all) l.hidden = false; });
}
for (const s of document.querySelectorAll('select[data-go]')) s.addEventListener('change', () => s.form.submit());
