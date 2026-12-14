/* Сравнение героев: до трёх героев рядом — статы на максимуме, походные таланты, ветки Способностей, навыки.
   Отметки «Сравнить» на карточках Справочника хранятся в gaider.cmp. */
"use strict";

const CMP_MAX = 3;

function cmpList() { return (store("cmp") || []).filter(id => talHero(id)).slice(0, CMP_MAX); }
function cmpSet(l) { store("cmp", l.slice(0, CMP_MAX)); cmpBar(); cmpMarks(); }
function cmpToggle(id) {
  id = +id;
  const l = cmpList();
  if (l.includes(id)) cmpSet(l.filter(x => x !== id));
  else { if (l.length >= CMP_MAX) l.shift(); l.push(id); cmpSet(l); }
}

// отметки на карточках и плашка снизу
function cmpMarks() {
  const l = cmpList();
  $$("[data-cmp]").forEach(b => {
    const on = l.includes(+b.dataset.cmp);
    b.setAttribute("aria-pressed", String(on));
    b.title = on ? "Убрать из сравнения" : "Добавить в сравнение (до трёх героев)";
  });
}
function cmpBar() {
  const bar = $("#cmpBar");
  if (!bar) return;
  const l = cmpList();
  bar.hidden = !l.length;
  bar.innerHTML = l.length ? `<span class="cmp-faces">${l.map(id => {
    const h = talHero(id);
    return `<span class="cmp-face" title="${esc(h.n)}">${gimg("hero", h.id, "ch") || esc(h.n.slice(0, 2))}</span>`;
  }).join("")}</span>
    <button type="button" class="btn s" data-cmp-open ${l.length < 2 ? "disabled" : ""}>${icon("scales")}${l.length < 2 ? "Отметьте ещё героя" : `Сравнить ${l.length}`}</button>
    <button type="button" class="srch-x" data-cmp-clear title="Очистить сравнение" aria-label="Очистить сравнение">✕</button>` : "";
}

// ячейки строки: значения по героям, лучшее подсвечено
function cmpNumRow(label, ic, vals, fmtFn) {
  // подсветка — только когда есть с кем сравнить: значение у двух героев и больше, и не у всех одинаковое
  const got = vals.filter(v => v !== null), best = Math.max(...got);
  const mark = got.length > 1 && got.filter(x => x === best).length < got.length;
  return { label, ic, cells: vals.map(v => v === null ? `<span class="mutedc">—</span>`
    : `<b class="${mark && v === best ? "cmp-best" : ""}">${fmtFn ? fmtFn(v) : fmt(v)}</b>`) };
}
const cmpPct = s => { const m = String(s || "").match(/[\d.,]+/); return m ? parseFloat(m[0].replace(",", ".")) : null; };

function cmpRows(H) {
  const rows = [];
  const top = h => h.g[h.g.length - 1];
  rows.push({ label: "Класс и фракция", cells: H.map(h => `${esc(h.cls)} · ${esc(h.fac)}${h.fury ? `<small>ярость: ${esc(h.fury.toLowerCase())}</small>` : ""}`) });
  rows.push({ label: "Звёзды", cells: H.map(h => `<span class="stars">${stars(h.star)}<span class="mutedc">${stars(h.maxStar - h.star)}</span></span>`) });
  rows.push({ head: "Статы на максимуме" });
  rows.push(cmpNumRow("Атака", "swords", H.map(h => top(h)[3])));
  rows.push(cmpNumRow("Защита", "shield", H.map(h => top(h)[4])));
  rows.push(cmpNumRow("Здоровье", "heal", H.map(h => top(h)[5])));

  // походные таланты: объединение по названию, значение — на максимуме звёзд и пробуждения
  const names = [];
  H.forEach(h => (h.tal || []).forEach(t => { if (!names.includes(t[0])) names.push(t[0]); }));
  if (names.length) {
    rows.push({ head: "Походные таланты", note: "один талант на максимуме звёзд и пробуждения" });
    H.some(h => h.boost) && rows.push({ label: "Кого усиливают", cells: H.map(h => h.boost ? esc(h.boost) : `<span class="mutedc">—</span>`) });
    names.forEach(n => {
      const raw = H.map(h => { const t = (h.tal || []).find(x => x[0] === n); return t ? t[2][t[2].length - 1] : null; });
      const r = cmpNumRow(n, null, raw.map(cmpPct), v => v);
      r.cells = r.cells.map((c, i) => raw[i] === null ? c : c.replace(/>[^<]*<\/b>$/, `>${esc(raw[i])}</b>`));
      const home = H.some(h => (h.tal || []).some(t => t[0] === n && t[1]));
      if (home) r.label += " · без марша";
      rows.push(r);
    });
  }

  // ветки Способностей: вся ветка на максимуме, топ процентных бонусов
  const T = talData();
  if (T) {
    rows.push({ head: "Способности", note: "ветка целиком, главные бонусы" });
    const recs = H.map(h => T.heroes.find(x => x[0] === h.id));
    const maxLines = Math.max(0, ...recs.map(r => r ? r[2].length : 0));
    for (let i = 0; i < maxLines; i++) {
      rows.push({ label: `Ветка ${i + 1}`, cells: recs.map((rec, k) => {
        const l = rec && rec[2][i];
        if (!l) return `<span class="mutedc">—</span>`;
        const nodes = talNodes(T, l), full = Object.fromEntries(nodes.map(n => [n.id, n.max]));
        const best = [...talBonus(nodes, full).values()]
          .filter(b => talParts(b.node)[1] === "%" && !talParts(b.node)[2])
          .sort((a, b) => b.v - a.v).slice(0, 2)
          .map(b => `${esc(talParts(b.node)[0])} <b>+${talNum(b.v)}%</b>`);
        return `<b>${esc(T.lines[l].n)}</b>${T.lines[l].home ? ` <span class="mutedc">· без марша</span>` : ""}<small>${best.join("<br>")}</small>
          <button type="button" class="btn ghost s" data-tal-hero="${H[k].id}" data-tal-line="${l}">${icon("scales")}Посчитать</button>`;
      }) });
    }
  }
  rows.push({ head: "Навыки" });
  rows.push({ label: "", cells: H.map(h => h.sk.map(s => `<span class="chip" title="${esc(s[1])}">${esc(s[0])}</span>`).join(" ")) });
  return rows;
}

function cmpDraw() {
  const body = $("#cmpBody"), l = cmpList(), H = l.map(talHero);
  const others = DATA.heroes.filter(h => !l.includes(h.id)).sort((a, b) => b.star - a.star || a.n.localeCompare(b.n, "ru"));
  const add = l.length < CMP_MAX ? `<label class="cmp-add">${icon("crown")}<select id="cmpAdd"><option value="">+ Добавить героя</option>${others.map(h =>
    `<option value="${h.id}">${esc(h.n)} · ${esc(h.cls)} · ${h.star}★</option>`).join("")}</select></label>` : "";
  if (!H.length) { body.innerHTML = `${add}<p class="empty">Выберите героев для сравнения.</p>`; return; }
  const n = H.length;
  body.innerHTML = `${add}<div class="tbl-wrap"><table class="cmp-t cmp-n${n}">
    <thead><tr>${H.map(h => `<th><div class="cmp-h fac-${FAC_N[h.fac] || 0}">
      <span class="cmp-big">${gimg("hero", h.id) || icon("crown")}</span><b>${esc(h.n)}</b><small>${esc(h.full)}</small>
      <button type="button" class="srch-x cmp-rm" data-cmp-rm="${h.id}" aria-label="Убрать ${esc(h.n)}">✕</button></div></th>`).join("")}</tr></thead>
    <tbody>${cmpRows(H).map(r => r.head
      ? `<tr class="cmp-sec"><th colspan="${n}">${esc(r.head)}${r.note ? `<small>${esc(r.note)}</small>` : ""}</th></tr>`
      : `${r.label ? `<tr class="cmp-l"><th colspan="${n}">${r.ic ? icon(r.ic) : ""}${esc(r.label)}</th></tr>` : ""}<tr class="cmp-v">${r.cells.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}
    </tbody></table></div>
    <p class="hint">${icon("info")} Статы — база на максимуме звёзд и ранга. Подсвечено лучшее значение в строке.</p>`;
}

function cmpOpen() {
  let box = $("#cmp");
  if (!box) {
    box = document.createElement("div");
    box.id = "cmp";
    box.className = "srch";
    box.innerHTML = `<div class="srch-panel cmp-panel" role="dialog" aria-label="Сравнение героев">
      <div class="srch-bar">${icon("scales")}<b class="acc-title">Сравнение героев</b>
        <button type="button" class="srch-x" id="cmpX" aria-label="Закрыть">✕</button></div>
      <div class="srch-res acc-body" id="cmpBody"></div></div>`;
    document.body.appendChild(box);
    const close = () => { box.hidden = true; document.body.classList.remove("srch-on"); };
    box._close = close;
    $("#cmpX").onclick = close;
    box.addEventListener("click", e => {
      if (e.target === box) { close(); return; }
      const rm = e.target.closest("[data-cmp-rm]");
      if (rm) { cmpToggle(rm.dataset.cmpRm); cmpDraw(); return; }
      const t = e.target.closest("[data-tal-hero]");
      if (t) { close(); talOpenCalc(t.dataset.talHero, t.dataset.talLine); }
    });
    box.addEventListener("change", e => {
      if (e.target.id === "cmpAdd" && e.target.value) { cmpToggle(e.target.value); cmpDraw(); }
    });
  }
  box.hidden = false;
  document.body.classList.add("srch-on");
  cmpDraw();
}

document.addEventListener("click", e => {
  const t = e.target.closest("[data-cmp]");
  if (t) { e.preventDefault(); cmpToggle(t.dataset.cmp); return; }
  if (e.target.closest("[data-cmp-open]")) { cmpOpen(); return; }
  if (e.target.closest("[data-cmp-clear]")) cmpSet([]);
});
document.addEventListener("keydown", e => {
  const box = $("#cmp");
  if (e.key === "Escape" && box && !box.hidden) box._close();
});
