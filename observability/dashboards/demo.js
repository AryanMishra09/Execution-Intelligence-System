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

/** Puts new content in place and keeps what the reader opened, scrolled and ticked. */
function replace(target, html) {
  const open = new Set([...target.querySelectorAll('details[open][data-key]')].map((d) => d.dataset.key));
  const scroll = Object.fromEntries([...target.querySelectorAll('[data-keep]')].map((e) => [e.dataset.keep, e.scrollTop]));
  const ticked = new Set([...target.querySelectorAll('input:checked')].map((i) => i.name + i.value));
  const focus = document.activeElement?.dataset?.do;
  target.innerHTML = html;
  for (const d of target.querySelectorAll('details[data-key]')) d.open = open.has(d.dataset.key);
  for (const e of target.querySelectorAll('[data-keep]')) e.scrollTop = scroll[e.dataset.keep] ?? 0;
  for (const i of target.querySelectorAll('input[type=checkbox]')) i.checked = ticked.has(i.name + i.value);
  if (focus) target.querySelector(`[data-do="${focus}"]:not(:disabled)`)?.focus();
}

if (view) {
  let last = '';
  let asking = Promise.resolve();
  const draw = () => (asking = asking.then(async () => {
    try {
      const reply = await fetch('/demo/view');
      if (!reply.ok) throw new Error();
      const html = await reply.text();
      // An open list would close if the page changed under it.
      if (problem?.dataset.lost) { problem.hidden = true; delete problem.dataset.lost; }
      if (html !== last && document.activeElement?.tagName !== 'SELECT') { last = html; replace(view, html); }
    } catch { if (problem) { problem.dataset.lost = '1'; problem.textContent = 'The service does not answer. Is it running?'; problem.hidden = false; } }
  }));
  const act = async (body) => { await send(body); await draw(); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-do]');
    if (!b) return;
    b.disabled = true;
    const seconds = Number(document.getElementById('seconds')?.value ?? 3);
    act({ do: b.dataset.do, auto: Boolean(b.dataset.auto), yes: Boolean(b.dataset.yes), kind: b.dataset.kind, seconds }).finally(() => { b.disabled = false; });
  });
  document.addEventListener('change', (e) => { if (e.target.id === 'seconds') { const auto = !document.querySelector('[data-do="pace"]')?.dataset.auto; e.target.blur(); act({ do: 'pace', auto, seconds: Number(e.target.value) }); } });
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
