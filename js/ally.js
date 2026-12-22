/* Технологии Альянса: сколько вкладов и дней нужно клану до цели и в каком порядке учить.
   Данные — data/ally.json. Каждый вклад даёт 250 очков технологии, множитель ×1…×20 в среднем 2,22 (AllianceDonateRatio).
   Настройки — gaider.ally: {goal: "p:…" или id, lv, men, per, have: {id: ур.}, tab}. */
"use strict";

CALC_TABS.push(["ally", "Технологии Альянса", "banner", "Сколько вкладов и дней нужно клану", undefined, "Подарок Альянса"]);

const ALLY_MULT = 2.22;
// готовые цели: [код, название, что даёт, [[технология, уровень]…]]
const ALLY_GOALS = [
  ["men", "Больше мест", "+50 мест в альянсе", [[7100000, 10]]],
  ["fast", "Стройка и исследования", "+23% к скорости", [[7100100, 5], [7100200, 5], [7101000, 10], [7101100, 10]]],
  ["hosp", "Госпиталь", "+50 000 мест каждому", [[7100500, 5], [7101400, 10]]],
  ["ahosp", "Госпиталь Альянса", "вместимость ×2", [[7102300, 10]]],
  ["rally", "Размер рейда", "+24 участника", [[7200400, 5], [7200900, 10]]],
  ["t1", "Пехота", "Атака +15%, Защита +5%, ОЗ +20%", [[7200000, 5], [7200500, 5], [7201000, 10], [7201500, 10], [7202200, 10]]],
  ["t2", "Наездники", "Атака +15%, Защита +5%, ОЗ +20%", [[7200200, 5], [7200700, 5], [7201200, 10], [7201700, 10], [7202400, 10]]],
  ["t3", "Стрелки", "Атака +15%, Защита +5%, ОЗ +20%", [[7200100, 5], [7200600, 5], [7201100, 10], [7201600, 10], [7202300, 10]]],
  ["dome", "Навык «Неуязвимость»", "купол всем во Владениях", [[7300400, 1]]],
];

const ALLY = {
  T(id) { return (this._m || (this._m = new Map(DATA.ally.techs.map(t => [t[0], t])))).get(+id); },
  // шаги по порядку: [[id, с уровня, до уровня]…]; условия игры — предыдущие технологии хотя бы 1-го уровня
  plan(goals, have) {
    const lv = Object.assign({}, have), out = [];
    const up = (id, to) => {
      if ((lv[id] || 0) >= to) return;
      this.T(id)[7].forEach(x => up(x, 1));
      out.push([id, lv[id] || 0, to]); lv[id] = to;
    };
    goals.forEach(([id, to]) => up(id, to));
    return out;
  },
  // вклады и сроки: полоску заполняют заранее, а изучается одна технология за раз
  run(steps, perDay) {
    let pts = 0, hours = 0, fill = 0, done = 0;
    const rate = perDay * 250 * ALLY_MULT, rows = steps.map(([id, a, b]) => {
      const t = this.T(id); let p = 0, h = 0;
      for (let i = a; i < b; i++) { p += t[5][i]; h += t[6][i]; fill += t[5][i] / rate; done = Math.max(done, fill) + t[6][i] / 24; }
      pts += p; hours += h;
      return { id, a, b, n: p / 250 / ALLY_MULT, h, day: done };
    });
    return { rows, n: pts / 250 / ALLY_MULT, hours, days: done, fill };
  },
  bonus(t, lv) { const v = t[4][lv - 1]; return v ? `+${fmt(v)}${t[3]}` : ""; },
};

CALC_VIEWS.ally = function allyView(body) {
  const D = DATA.ally;
  if (!D) { body.innerHTML = `<p class="hint">Данные о технологиях не загрузились — обновите страницу.</p>`; return; }
  const st = Object.assign({ goal: "p:men", lv: 10, men: 50, per: 10, have: {}, tab: 1 }, store("ally") || {});
  if (!st.have || typeof st.have !== "object") st.have = {};
  const img = (id, c) => gimg("al", id, c) || icon("banner"), preset = () => ALLY_GOALS.find(g => "p:" + g[0] === st.goal);
  if (!preset() && !ALLY.T(st.goal)) st.goal = "p:men";
  const seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const days = d => (d < 1 ? "меньше дня" : `${fmt(Math.round(d))} ${plural(Math.round(d), "день", "дня", "дней")}`);
  const opt = (v, t) => `<option value="${v}"${String(v) === String(st.goal) ? " selected" : ""}>${esc(t)}</option>`;

  body.innerHTML = `<div id="alRoot"><div class="grid2">
    <div class="card stack"><h2>${icon("banner")}Цель клана</h2>
      <label class="fl">Что нужно<select data-a="goal"><optgroup label="Готовые цели">${ALLY_GOALS.map(g => opt("p:" + g[0], `${g[1]}: ${g[2]}`)).join("")}</optgroup>${D.tabs.map((n, i) => `<optgroup label="${n}">${D.techs.filter(t => t[2] === i + 1).map(t => opt(t[0], t[1])).join("")}</optgroup>`).join("")}</select></label>
      <label class="fl" id="alLv">До уровня<select data-a="lv"></select></label>
      <div class="se-2"><label class="fl">Сколько человек вкладывает<input type="number" inputmode="numeric" min="1" max="100" data-a="men" value="${+st.men || 50}"></label><label class="fl">Вкладов в день с каждого<input type="number" inputmode="numeric" min="1" max="48" data-a="per" value="${+st.per || 10}"></label></div>
      <p class="hint">Попытка копится 30 минут, запас — 20: заходя дважды в день, можно сделать 40.</p>
    </div>
    <div class="card stack" id="alOut"></div></div>
    <section class="card" id="alAll"></section>
    <section class="card" id="alHave"></section></div>`;
  const root = $("#alRoot");
  fold($("#alHave"), "Что клан уже изучил", "отметьте, чтобы срок стал точнее");
  const goals = () => { const p = preset(); return p ? p[3] : [[+st.goal, Math.min(+st.lv || 1, ALLY.T(st.goal)[5].length)]]; };
  const perDay = () => Math.max(1, Math.min(100, +st.men || 1)) * Math.max(1, Math.min(48, +st.per || 1));

  function out() {
    const p = preset(), t = p ? ALLY.T(p[3][p[3].length - 1][0]) : ALLY.T(st.goal), max = t[5].length;
    $("#alLv").hidden = !!p;
    if (!p) { st.lv = Math.max(1, Math.min(max, +st.lv || max)); $("[data-a=lv]", root).innerHTML = sqOpts(seq(1, max).map(n => [n, `${n}${ALLY.bonus(t, n) ? ` (${ALLY.bonus(t, n)})` : ""}`]), st.lv); }
    const R = ALLY.run(ALLY.plan(goals(), st.have), perDay()), each = R.n / Math.max(1, +st.men || 1), slow = R.fill > R.hours / 24;
    $("#alOut").innerHTML = `<div class="ohead"><div class="otile">${img(t[0])}</div><div><h2>${esc(p ? p[1] : t[1])}</h2><div class="olv"><span class="tag">${p ? esc(p[2]) : `${st.lv}-й уровень${ALLY.bonus(t, st.lv) ? `, ${ALLY.bonus(t, st.lv)}` : ""}`}</span></div></div></div>
      ${!R.rows.length ? `<p class="sq-tip">${icon("star")}<span>Уже изучено.</span></p>` : `
      <div class="stats">${stat("Вкладов от клана", fmt(Math.round(R.n)), `по ${fmt(Math.ceil(each))} с человека`, "big", "banner", "c-gold")}${stat("Срок", days(R.days), slow ? "держат вклады" : "держат таймеры", "big", "hourglass", "c-accent")}${stat("Таймеры", days(R.hours / 24), "изучение по одной", "", "clock")}${stat("Очков Альянса", fmtShort(each * 250 * ALLY_MULT), "каждому за вклады", "", "star")}</div>
      <p class="sq-tip">${icon("bulb")}<span>${slow ? `Быстрее — только вкладами: ещё 10 вкладов в день с каждого сократят срок до <b>${days(ALLY.run(ALLY.plan(goals(), st.have), perDay() + 10 * Math.max(1, +st.men || 1)).days)}</b>.` : "Вкладов хватает — следите, чтобы R4 и R5 сразу запускали следующую технологию."}</span></p>
      <h3>Порядок изучения</h3>
      <div class="al-s">${R.rows.map((r, i) => { const x = ALLY.T(r.id), b = ALLY.bonus(x, r.b); return `<div class="al-i"><span class="al-n">${i + 1}</span><span class="tw-im">${img(r.id)}</span><span class="tw-n"><b>${esc(x[1])}</b><small>${r.a ? `${r.a} → ${r.b}` : r.b > 1 ? `до ${r.b}` : "1"} ур.${b ? ` · ${b}` : ""}</small></span><em>${fmtShort(r.n)} вкл.<small>к ${fmt(Math.max(1, Math.ceil(r.day)))}-му дню</small></em></div>`; }).join("")}</div>`}`;
  }

  function all() {
    const L = ALLY_GOALS.map(g => ({ g, R: ALLY.run(ALLY.plan(g[3], st.have), perDay()) })).sort((a, b) => a.R.days - b.R.days), top = Math.max(...L.map(x => x.R.days), 1);
    $("#alAll").innerHTML = `<h2>${icon("scales")}Что ближе всего</h2>
      <div class="al-g">${L.map(({ g, R }) => `<button type="button" class="al-c ${"p:" + g[0] === st.goal ? "on" : ""}" data-ag="p:${g[0]}"><span class="tw-im">${img(g[3][g[3].length - 1][0])}</span><span class="tw-n"><b>${esc(g[1])}</b><small>${esc(g[2])}</small><span class="sq-sb"><i class="${R.n ? "" : "ok"}" style="width:${R.n ? Math.max(3, R.days / top * 100).toFixed(0) : 100}%"></i></span></span><em>${R.n ? days(R.days) : "готово"}<small>${R.n ? `${fmtShort(R.n)} вкладов` : ""}</small></em></button>`).join("")}</div>
      <p class="sq-tip">${icon("bulb")}<span>По опыту клана, первыми качают «Расширение Альянса» и Госпиталь Альянса, военную ветку — потом. Чтобы открыть следующую технологию, предыдущим хватает 1-го уровня.</span></p>`;
  }

  function have() {
    const L = D.techs.filter(t => t[2] === +st.tab), n = Object.keys(st.have).length;
    $("#alHave").innerHTML = `<h2>${icon("check")}Что уже изучено</h2>
      <div class="row"><label class="fl">Ветка<select data-a="tab">${sqOpts(D.tabs.map((x, i) => [i + 1, x]), st.tab)}</select></label>${n ? `<button type="button" class="btn ghost s" data-ax>Очистить</button>` : ""}</div>
      <div class="al-h">${L.map(t => `<label class="se-n ${st.have[t[0]] >= t[5].length ? "done" : st.have[t[0]] ? "on" : ""}"><span class="tw-im">${img(t[0])}</span><b>${esc(t[1])}</b><select data-ah="${t[0]}" aria-label="Уровень">${sqOpts(seq(0, t[5].length).map(x => [x, x ? `ур. ${x}` : "нет"]), st.have[t[0]] || 0)}</select></label>`).join("")}</div>
      <p class="hint">Вклады и таймеры — из таблиц игры. Вклад считаем с множителем: он бывает от ×1 до ×20, в среднем ×2,2. Срок — если изучение запускают сразу, без пауз. «Рекомендованная технология» пойдёт чуть быстрее.</p>`;
  }

  const draw = w => { store("ally", st); out(); all(); if (w) have(); };
  root.onchange = e => {
    const t = e.target, k = t.dataset.a;
    if (t.dataset.ah) {
      const id = +t.dataset.ah, v = +t.value;
      if (v) { st.have[id] = v; ALLY.plan([[id, v]], {}).forEach(([x, , to]) => { if (x !== id) st.have[x] = Math.max(st.have[x] || 0, to); }); } else delete st.have[id];
      draw(true);
    } else if (k === "tab") { st.tab = +t.value; store("ally", st); have(); }
    else if (k) {
      st[k] = k === "goal" ? t.value : Math.max(1, Math.min(k === "men" ? 100 : k === "per" ? 48 : 10, Math.floor(+t.value || 1)));
      if (k === "goal") st.lv = 10;
      if (k === "men" || k === "per") t.value = st[k];
      draw();
    }
  };
  root.onclick = e => {
    const b = e.target.closest("[data-ag]");
    if (b) { st.goal = b.dataset.ag; $("[data-a=goal]", root).value = st.goal; draw(); $("#alOut").scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    else if (e.target.closest("[data-ax]")) { st.have = {}; draw(true); }
  };
  draw(true);
};
