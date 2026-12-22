/* Мастерство: Снаряжение, Самоцветы, Кристаллы, Руны, Престиж и Реликвии Святой — Магическая Руда, бонус и
   нужные звёзды вещей по уровням. Данные — data/grow.json → refine (grow_data.py). Настройки — gaider.refine.
   Улучшение и звёзды самих реликвий не считаются: опыта материалов и цен «Развития» в таблицах игры нет. */
"use strict";

CALC_TABS.push(["refine", "Мастерство", "gem", "Сколько Магической Руды нужно до цели", undefined, "Магическая Руда"]);

// чем меряется условие «N вещей не ниже X★» у каждого вида
const REF_UNIT = { 1: ["часть", "части", "частей"], 2: ["самоцвет", "самоцвета", "самоцветов"], 3: ["кристалл", "кристалла", "кристаллов"],
  4: ["руна", "руны", "рун"], 5: ["Престиж", "Престижа", "Престижей"], 6: ["реликвия", "реликвии", "реликвий"] };

function refData() { return DATA.grow && DATA.grow.refine; }
function refCond(kind, c) {
  if (!c) return "";
  const [t, n, x] = c, u = REF_UNIT[kind] || ["вещь", "вещи", "вещей"];
  return t === 2 ? `${n} ${plural(n, ...u)} не ниже ${x}-го ур.` : `${n} ${plural(n, ...u)} не ниже ${x}★`;
}
// условия на пути a → b, подряд одинаковые — одной строкой: [[с ур., до ур., условие]]
function refSteps(K, a, b) {
  const out = [];
  for (let lv = a; lv < b; lv++) {
    const c = K[3][lv][2], key = c ? c.join(",") : "";
    const last = out[out.length - 1];
    if (last && last.key === key) last.to = lv + 1;
    else out.push({ key, from: lv, to: lv + 1, c });
  }
  return out.filter(s => s.c);
}

function refineView(body) {
  const R = refData();
  if (!R) { body.innerHTML = `<p class="hint">Нет данных о Мастерстве — соберите data/grow.json скриптом build_data.py.</p>`; return; }
  const kinds = Object.fromEntries(R.kinds.map(k => [String(k[0]), k]));
  const st = Object.assign({ kind: "6", lv: {}, have: "" }, store("refine") || {});
  const ho = CALC.handoff && CALC.handoff.refine;
  if (ho && kinds[ho.kind]) st.kind = String(ho.kind);
  if (!kinds[st.kind]) st.kind = String(R.kinds[R.kinds.length - 1][0]);
  const maxOf = k => kinds[k][3].length - 1;
  const lvOf = k => { const m = maxOf(k), l = st.lv[k] || [0, Math.min(10, m)]; return [Math.min(l[0], m), Math.min(Math.max(l[1], l[0]), m)]; };
  const short = n => n.replace(/^Мастерство\s+/, "");

  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon("gem")}Что качаем</h2>
      <label class="fl">Мастерство<select id="rfKind">${R.kinds.map(k =>
        `<option value="${k[0]}" ${String(k[0]) === st.kind ? "selected" : ""}>${esc(short(k[1]))}</option>`).join("")}</select></label>
      <div class="row"><label class="f">Сейчас, ур.<select id="rfFrom"></select></label>
        <label class="f">Цель, ур.<select id="rfTo"></select></label></div>
      <div class="gall" id="rfQuick"></div>
      <label class="srow"><span class="sci">${gimg("item", String(R.ore), "ch") || icon("gem")}</span>
        <span class="scn">${esc(growName(String(R.ore)))}<small>есть в запасе</small></span>
        <input type="number" inputmode="numeric" min="0" step="1" id="rfHave" value="${esc(st.have)}" placeholder="0"></label>
      ${bagNote()}
    </div>
    <div class="card stack" id="rfOut"></div>
  </div>
  <section class="card" id="rfRelics"></section>`;
  fold($("#rfRelics"), "Реликвии Святой", "какие бонусы дают");

  function fillLevels() {
    const [a, b] = lvOf(st.kind), m = maxOf(st.kind);
    $("#rfFrom").innerHTML = levelOptions(m, a, 0);
    $("#rfTo").innerHTML = levelOptions(m, b, 0);
    $("#rfQuick").innerHTML = [["+1", 1], ["+5", 5], ["+10", 10], ["Максимум", m]].map(([t, n]) =>
      `<button type="button" class="btn ghost s" data-rq="${n === m ? "max" : n}">${t}</button>`).join("");
  }
  function draw() {
    store("refine", st);
    const K = kinds[st.kind], [a, b] = lvOf(st.kind), rows = K[3];
    const ore = rows.slice(a, b).reduce((s, r) => s + r[1], 0);
    const have = +st.have || 0, miss = Math.max(0, ore - have);
    const steps = refSteps(K, a, b), need = steps[steps.length - 1];
    const bonus = K[2].map(n => `<li><span>${esc(n)}</span><b>+${talNum(rows[a][0])}% → <em>+${talNum(rows[b][0])}%</em></b></li>`).join("");
    $("#rfOut").innerHTML = a >= b ? `<h2>Итог</h2><p class="empty">Цель должна быть выше нынешнего уровня.</p>` : `
      <div class="ohead"><div><h2>${esc(K[1])}</h2><div class="olv"><span class="tag">${a} → ${b}</span><span class="mutedc">${b - a} ${plural(b - a, "уровень", "уровня", "уровней")}</span></div></div></div>
      <div class="stats">
        ${stat(growName(String(R.ore)), fmtShort(ore), fmt(ore), "big", gimg("item", String(R.ore)) || "gem", "c-gold")}
        ${have ? stat("Хватает", have >= ore ? "да" : `${Math.floor(have / ore * 100)}%`, miss ? `не хватает ${fmt(miss)}` : `останется ${fmt(have - ore)}`, have >= ore ? "ok" : "", "scales", have >= ore ? "c-ok" : "c-accent") : ""}
        ${need ? stat("Нужно для цели", refCond(+st.kind, need.c), "к последнему уровню пути", "", "star", "c-accent") : ""}
      </div>
      <ul class="rf-bonus">${bonus}</ul>
      ${steps.length ? `<div class="plist"><h3>${icon("star")}Звёзды по пути</h3><ul class="rf-steps">${steps.map(s =>
        `<li><span class="tag">${s.from} → ${s.to}</span>${esc(refCond(+st.kind, s.c))}</li>`).join("")}</ul></div>` : ""}
      <details class="more"><summary>Все уровни</summary><div class="tbl-wrap"><table>
        <thead><tr><th>Ур.</th><th>Бонус</th><th>Руда на след.</th><th class="l">Условие</th></tr></thead>
        <tbody>${rows.map((r, i) => `<tr${i >= a && i < b ? ` class="rf-on"` : ""}><td>${i}</td><td>+${talNum(r[0])}%</td><td>${i < rows.length - 1 ? fmt(r[1]) : "—"}</td>
          <td class="l t">${i < rows.length - 1 ? esc(refCond(+st.kind, r[2])) : "максимум"}</td></tr>`).join("")}</tbody></table></div></details>`;
    drawRelics();
  }
  // реликвии: какие есть, с какого уровня Святой, что усиливают + советы
  function drawRelics() {
    const box = $("#rfRelics");
    if (st.kind !== "6" || !R.relics.length) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<h2>${icon("moon")}Реликвии Святой <small>${R.relics.length}</small></h2>
      <div class="rf-rel">${R.relics.map((r, i) => `<div class="rf-r">
        <span class="rf-ri">${gimg("item", String(318001 + i)) || icon("moon")}</span>
        <div><b>${esc(r[0])}</b><small>с ${r[1]}-го ур. Святой</small>
          <ul>${r[2].map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div>`).join("")}</div>
      <p class="hint ih">${icon("bulb")}<span>Звёзды для Мастерства считаются по надетым реликвиям. D-класс проще всего довести до высоких звёзд: наденьте такие на время повышения Мастерства, потом верните S.</span></p>
      <p class="hint ih">${icon("bulb")}<span>Фрагменты и Камни Усиления Реликвий дают очки в событии «Реликвии Святой», а синтез — нет: сундуки с ними копите к событию.</span></p>
      <p class="hint ih">${icon("info")}<span>Улучшение (уровни 1–20) и звёзды самих реликвий здесь не считаются: сколько опыта дают фрагменты и сколько стоит «Развитие», в файлах игры нет. Камень Усиления — 10 опыта.</span></p>`;
  }
  const setLv = (i, v) => { const l = lvOf(st.kind); l[i] = v; if (i === 0 && l[1] < v) l[1] = v; st.lv[st.kind] = l; };
  $("#rfKind").onchange = e => { st.kind = e.target.value; fillLevels(); draw(); };
  $("#rfFrom").onchange = e => { setLv(0, +e.target.value); fillLevels(); draw(); };
  $("#rfTo").onchange = e => { setLv(1, +e.target.value); draw(); };
  $("#rfQuick").onclick = e => {
    const q = e.target.closest("[data-rq]");
    if (!q) return;
    const a = lvOf(st.kind)[0], m = maxOf(st.kind);
    setLv(1, q.dataset.rq === "max" ? m : Math.min(m, a + +q.dataset.rq));
    fillLevels(); draw();
  };
  $("#rfHave").oninput = e => { st.have = e.target.value; draw(); };
  fillLevels(); draw();
}
CALC_VIEWS.refine = refineView;
