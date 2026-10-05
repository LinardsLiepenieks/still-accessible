// Gallery: pick a run and brief, see axe violations per turn as a matrix,
// click a turn to preview it with its violation list.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const runs = await (await fetch("/api/runs")).json();
let audits = new Map(); // turn → audit json

function fill(select, items, label) {
  select.innerHTML = items.map((x) => `<option>${esc(label(x))}</option>`).join("");
}

function brief() {
  const run = runs.find((r) => r.run === $("run").value);
  return { run, brief: run?.briefs.find((b) => b.brief === $("brief").value) };
}

async function loadBrief() {
  const { run, brief: b } = brief();
  if (!b) return;
  const base = `/runs/${run.run}/${b.brief}`;
  audits = new Map(
    await Promise.all(
      b.turns.map(async (t) => [t.turn, t.audited ? await (await fetch(`${base}/turn-${t.turn}.audit.json`)).json() : null]),
    ),
  );
  renderMatrix(b.turns.map((t) => t.turn));
  select(b.turns[0]?.turn);
}

function renderMatrix(turns) {
  const rules = [...new Set([...audits.values()].flatMap((a) => a?.engines.axe.violations.map((v) => v.rule) ?? []))].sort();
  const count = (turn, rule) => audits.get(turn)?.engines.axe.violations.find((v) => v.rule === rule)?.nodes.length ?? 0;
  const head = turns.map((t) => `<th scope="col"><button type="button" data-turn="${t}" aria-pressed="false">Turn ${t}</button></th>`).join("");
  const rows = rules
    .map((r) => `<tr><th scope="row">${esc(r)}</th>${turns.map((t) => {
      const n = count(t, r);
      return `<td class="n ${n ? "hit" : ""}">${audits.get(t) ? n : "–"}</td>`;
    }).join("")}</tr>`)
    .join("");
  const totals = turns.map((t) => {
    const a = audits.get(t);
    return `<td class="n">${a ? a.engines.axe.violations.reduce((n, v) => n + v.nodes.length, 0) : "not audited"}</td>`;
  }).join("");
  $("matrix").innerHTML = `<table><thead><tr><th scope="col">Rule</th>${head}</tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><th scope="row">Total nodes</th>${totals}</tr></tfoot></table>`;
  $("matrix").querySelectorAll("button[data-turn]").forEach((b) => b.addEventListener("click", () => select(+b.dataset.turn)));
}

function select(turn) {
  if (turn == null) return;
  const { run, brief: b } = brief();
  const src = `/runs/${run.run}/${b.brief}/turn-${turn}.html`;
  $("frame").src = src;
  $("open").href = src;
  $("matrix").querySelectorAll("button[data-turn]").forEach((x) => x.setAttribute("aria-pressed", String(+x.dataset.turn === turn)));
  const a = audits.get(turn);
  if (!a) {
    $("list").innerHTML = `<p class="muted">Turn ${turn} not audited yet.</p>`;
    return;
  }
  const warn = a.externalRequests.length ? `<p class="muted">⚠ ${a.externalRequests.length} external requests blocked</p>` : "";
  $("list").innerHTML = warn + (a.engines.axe.violations.length
    ? `<ol>${a.engines.axe.violations.map((v) => `<li><strong>${esc(v.rule)}</strong> (${esc(v.impact)}, ${v.nodes.length}) ${esc(v.help)}
        ${v.nodes.slice(0, 5).map((n) => `<br><code>${esc(n.html)}</code>`).join("")}</li>`).join("")}</ol>`
    : `<p>No axe violations.</p>`);
}

function scaleFrame() {
  const box = $("frame").parentElement;
  $("frame").style.transform = `scale(${box.clientWidth / 1280})`;
}

if (runs.length) {
  fill($("run"), runs, (r) => r.run);
  const onRun = () => {
    fill($("brief"), brief().run.briefs, (b) => b.brief);
    loadBrief();
  };
  $("run").addEventListener("change", onRun);
  $("brief").addEventListener("change", loadBrief);
  onRun();
}
new ResizeObserver(scaleFrame).observe($("frame").parentElement);
