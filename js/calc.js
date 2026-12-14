/* Калькуляторы: стройка, исследования, обучение, лечение, ускорения, ресурсы. */
"use strict";

const CALC = {
  tab: store("calcTab") || "build",
  handoff: null,           // данные, переданные из одного калькулятора в другой
  go(tab, payload) {
    this.handoff = payload || null;
    this.tab = tab;
    store("calcTab", tab);
    $$("#calcTabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.id === tab)));
    this.render();
    $("#page-calc").scrollIntoView({ behavior: "smooth", block: "start" });
  },
  render() {
    const body = $("#calcBody");
    body.oninput = null;
    (CALC_VIEWS[this.tab] || CALC_VIEWS.build)(body);
    this.handoff = null;
  },
};

const CALC_TABS = [
  ["build", "Стройка", "hammer", "Здание: уровни, ресурсы, время", undefined, "Сумеречный Дворец"],
  ["tech", "Исследования", "flask", "Технологии Академии с поиском", undefined, "Академия"],
  ["train", "Обучение", "helmet", "Юниты × количество с бонусом", undefined, "Барак"],
  ["heal", "Лечение", "heal", "Раненые: ресурсы и время", undefined, "Госпиталь"],
  ["speed", "Ускорения", "hourglass", "Набор без лишнего перебора", undefined, "Ускорение"],
  ["res", "Ресурсы", "scales", "Хватит ли на задуманное", undefined, "Склад"]];

const SPEED_KIND = { build: "Строительство", research: "Исследования", train: "Обучение", heal: "Лечение" };

/* ---------- алгоритм подбора ускорений ----------
 * Точный «рюкзак»: из имеющихся ускорителей набрать сумму >= цели с минимальным перебором.
 * Количества бьются на пачки 1, 2, 4, … (двоичное разбиение), для каждой суммы запоминается
 * пачка, на которой она впервые стала достижимой, — по этой цепочке восстанавливается набор. */
function planSpeedups(target, inventory) {
  const stock = {};
  for (const [d, n] of Object.entries(inventory)) if (+d > 0 && n > 0) stock[d] = n;
  const durs = Object.keys(stock).map(Number);
  const total = durs.reduce((s, d) => s + d * stock[d], 0);
  if (!durs.length || total <= target) return { plan: stock, rest: target - total, used: total };
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const unit = durs.reduce(gcd);
  const goal = Math.ceil(target / unit);
  const limit = goal + Math.max(...durs) / unit;
  const packs = [];
  for (const d of durs) {
    let n = stock[d], k = 1;
    while (n > 0) { const c = Math.min(k, n); packs.push([d, c]); n -= c; k *= 2; }
  }
  const first = new Int32Array(limit + 1).fill(-1);
  first[0] = packs.length;            // ноль достижим «до всех пачек»
  const reach = new Uint8Array(limit + 1);
  reach[0] = 1;
  packs.forEach(([d, c], p) => {
    const w = d * c / unit;
    for (let s = limit; s >= w; s--) {
      if (!reach[s] && reach[s - w]) { reach[s] = 1; first[s] = p; }
    }
  });
  let s = goal;
  while (s <= limit && !reach[s]) s++;
  const best = s;
  const plan = {};
  while (s > 0) {
    const p = first[s];
    const [d, c] = packs[p];
    plan[d] = (plan[d] || 0) + c;
    s -= d * c / unit;
  }
  return { plan, rest: target - best * unit, used: best * unit };
}

/* ---------- общие куски ---------- */
// Уровни зданий после 35-го игра пишет не числом: 36–40 — «Сияние I–V»,
// дальше у части зданий — уровни Энергилита, каждый за 5 этапов (41–45 — Энергилит 1 и т. д.)
const ROMAN = ["I", "II", "III", "IV", "V"];
let BUILD_BY_ID = null;
function lvName(buildId, n) {
  BUILD_BY_ID = BUILD_BY_ID || Object.fromEntries(DATA.buildings.map(b => [String(b.id), b]));
  const b = BUILD_BY_ID[String(buildId)];
  if (!b || n <= 35) return String(n);
  if (n <= 40) return b.hl ? "Сияние " + ROMAN[n - 36] : String(n);
  if (!b.cl) return String(n);
  const e = Math.ceil((n - 40) / 5), stage = n - 40 - (e - 1) * 5;
  return stage === 5 ? "Энергилит " + e : `Энергилит ${e}, этап ${stage}/5`;
}
// «38 — Сияние III» для списков; просто «20», если у уровня нет особого названия
function lvLabel(buildId, n) {
  const s = lvName(buildId, n);
  return s === String(n) ? s : `${n} — ${s}`;
}
function levelRange(levels, from, to) {
  return levels.filter(l => l[0] > from && l[0] <= to);
}
function bonusField(id, label, val) {
  return `<label class="f">${esc(label)}
    <input id="${id}" type="number" inputmode="decimal" min="0" step="0.1" value="${val ?? 0}"></label>`;
}
function actions(cost, sec, kind) {
  const btns = [];
  if (Object.keys(cost).length) btns.push(`<button class="btn s" data-act="res">Хватит ли ресурсов?</button>`);
  if (sec > 0) btns.push(`<button class="btn s" data-act="speed">Подобрать ускорения</button>`);
  return btns.length ? `<div class="acts">${btns.join("")}</div>` : "";
}
function wireActions(root, cost, sec, kind) {
  root.onclick = e => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "res") CALC.go("res", { cost });
    if (b.dataset.act === "speed") CALC.go("speed", { sec: Math.ceil(sec), kind });
  };
}
function levelOptions(max, sel, from, label = String) {
  let o = "";
  for (let i = from; i <= max; i++) o += `<option value="${i}" ${i === sel ? "selected" : ""}>${esc(label(i))}</option>`;
  return o;
}

/* ---------- стройка и исследования: общие куски ---------- */
function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}
// требования с отметкой: есть уже (✓) или придётся поднять (↑)
function reqChips(reqs, cur, kind) {
  const ids = Object.keys(reqs);
  if (!ids.length) return '<span class="mutedc">нет</span>';
  return '<div class="chips">' + ids.map(id => {
    const ok = (cur[id] || 0) >= reqs[id];
    const tech = kind === "tech";
    const name = tech ? (PLAN.T()[id] || {}).n || id : DATA.meta.names[id] || id;
    const lv = tech ? reqs[id] + " ур." : (s => s === String(reqs[id]) ? s + " ур." : s)(lvName(id, reqs[id]));
    return `<span class="chip rq ${ok ? "ok" : "up"}" title="${ok ? "Уже есть" : `Сейчас ${cur[id] || 0} — нужно поднять`}">${icon(ok ? "check" : "arrow")}${gimg(tech ? "tech" : "bld", id, "ch")}${esc(name)} <b>${esc(lv)}</b></span>`;
  }).join("") + "</div>";
}
function reqsOf(rows, idx) {
  const o = {};
  for (const l of rows) for (const [id, lv] of l[idx] || []) o[id] = Math.max(o[id] || 0, lv);
  return o;
}
// строка списка «по пути»: иконка, название, уровни, время, ресурсы
function stepRow(kind, s, sum) {
  const tech = kind === "tech";
  const obj = tech ? PLAN.T()[s.id] : PLAN.B()[s.id];
  const lv = n => (tech ? String(n) : lvName(s.id, n));
  const auto = !(s.id in (tech ? PLAN.techLv() : PLAN.city()));
  return `<button type="button" class="prow" data-go="${s.id}" data-from="${s.from}" data-to="${s.to}" title="Открыть в калькуляторе">
    <span class="pi">${gimg(tech ? "tech" : "bld", s.id, "pr-img") || icon(tech ? "flask" : "castle")}</span>
    <span class="pr-n">${esc(obj ? obj.n : s.id)}<small>${esc(lv(s.from))} → ${esc(lv(s.to))}${auto ? `<i class="auto" title="Ваш уровень не указан — взят минимум по требованиям игры">авто</i>` : ""}</small></span>
    <span class="pt">${icon("clock")}${fmtHuman(sum.fast)}</span>
    <span class="pc">${costLine(sum.cost, sum.items)}</span></button>`;
}
// итог: время, ресурсы, предметы, сила
function totalStats(tot, c, mainFast, label) {
  return `<div class="stats">
    ${stat("Время", fmtClock(tot.fast), fmtHuman(tot.fast) + (mainFast !== undefined && mainFast !== tot.fast ? ` · ${label} ${fmtHuman(mainFast)}` : ""), "big", "clock", "c-gold")}
    ${c.speed ? stat("Без бонусов", fmtClock(tot.time), `скорость +${c.speed}%`, "", "hourglass", "c-accent") : ""}
    ${tot.free >= 60 ? stat("Бесплатное ускорение", "−" + fmtHuman(tot.free), `${+c.free} мин × ${tot.n} ур.`, "ok", "hourglass", "c-ok") : ""}
    ${tot.power ? stat("Сила", "+" + fmtShort(tot.power), fmt(tot.power), "", "bolt", "c-gold") : ""}
    ${costTiles(tot.cost, tot.base)}
    ${itemTiles(tot.items)}
  </div>`;
}
function doneCard(text) {
  return `<div class="done-msg">${icon("check")}<span>${esc(text)}</span></div>`;
}
// таблица «По уровням»: время, итог с бонусом, ресурсы, предметы, требования
function levelTable(rows, cols, bon, c, lvText, reqText) {
  const keys = COST_KEYS.filter(k => rows.some(l => (l[cols.cost] || {})[k]));
  const items = [...new Set(rows.flatMap(l => (l[cols.items] || []).map(x => x[0])))];
  return `<details class="more"><summary>По уровням (${rows.length})</summary>
    <div class="tbl-wrap"><table><thead><tr><th>Ур.</th><th>Время</th><th>${c.speed || c.free ? "Итог" : "С бонусом"}</th>
      ${keys.map(k => `<th>${esc(resName(k))}</th>`).join("")}
      ${items.map(id => `<th>${esc(DATA.meta.itemNames[id] || id)}</th>`).join("")}<th class="l">Требования</th></tr></thead><tbody>
      ${rows.map(l => {
        const lc = bon.levelCost(l[cols.cost] || {}, c), it = l[cols.items] || [];
        return `<tr><td>${lvText(l[0])}</td><td>${fmtClock(l[cols.time])}</td><td>${fmtClock(bon.levelTime(l[cols.time], c))}</td>
          ${keys.map(k => `<td>${(l[cols.cost] || {})[k] ? fmtShort(lc[k]) : "—"}</td>`).join("")}
          ${items.map(id => `<td>${(x => x ? fmt(x[1]) : "—")(it.find(x => x[0] === id))}</td>`).join("")}
          <td class="l t">${reqText(l) || "—"}</td></tr>`;
      }).join("")}
    </tbody></table></div></details>`;
}

/* ---------- стройка ---------- */
function buildView(body) {
  const B = PLAN.B();
  const list = DATA.buildings.filter(b => !b.aux);
  const saved = store("build") || {};
  const st = { id: String(saved.id || "400000"), from: +saved.from || 0, to: +saved.to || 1, side: saved.side !== false };
  if (!B[st.id] || B[st.id].aux) st.id = String(list[0].id);
  const ho = CALC.handoff && CALC.handoff.build;
  if (ho) Object.assign(st, { id: String(ho.id), from: ho.from, to: ho.to, side: true });

  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon("hammer")}Что строим</h2>
      <details class="bpick" id="bPick"><summary id="bPickCur"></summary>
        <div class="bgrid">${list.map(b => `<button type="button" class="bpt" data-pick="${b.id}">
          <span class="bti">${gimg("bld", b.id, "bt-img") || icon("castle")}</span><span>${esc(b.n)}</span></button>`).join("")}</div></details>
      <div class="lvrow">
        <div class="fl">Сейчас${stepper("bFrom")}</div>
        <span class="lvarr">${icon("arrow")}</span>
        <div class="fl">Цель${stepper("bTo")}</div>
      </div>
      <div class="quick" id="bQuick"><span class="mutedc">Цель:</span>
        <button type="button" class="btn s" data-q="1">+1</button>
        <button type="button" class="btn s" data-q="5">+5</button>
        <button type="button" class="btn s" data-q="max">максимум</button></div>
      <p class="hint ih" id="bLvHint" hidden>${icon("info")}<span>36–40 — Сияние I–V, дальше — Энергилит: 5 этапов на уровень.</span></p>
      ${toggle("bSide", st.side, "Попутные здания", "Всё, что придётся улучшить по пути")}
      <div id="bSum"></div>
    </div>
    <div class="card stack" id="bOut"></div>
  </div>
  <section class="card bcard" id="cityPanel"></section>
  <section class="card bcard" id="buildBonus"></section>`;

  const fromSel = $("#bFrom"), toSel = $("#bTo"), out = $("#bOut"), city = $("#cityPanel");
  wireSteppers(body);

  function pickCur() {
    const b = B[st.id];
    $("#bPickCur").innerHTML = `<span class="bti">${gimg("bld", b.id, "bt-img") || icon("castle")}</span>
      <span class="pc-t"><b>${esc(b.n)}</b><small>макс. ${esc(lvLabel(b.id, PLAN.maxLv(b)))} · нажмите, чтобы сменить</small></span>`;
    $$("#bPick [data-pick]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.pick === st.id)));
  }
  function fillLevels() {
    const max = PLAN.maxLv(B[st.id]);
    st.from = Math.max(0, Math.min(st.from, max));
    st.to = Math.min(Math.max(st.to, Math.min(st.from + 1, max)), max);
    fromSel.innerHTML = levelOptions(max, st.from, 0, n => lvLabel(st.id, n));
    toSel.innerHTML = levelOptions(max, st.to, Math.min(st.from + 1, max), n => lvLabel(st.id, n));
    $("#bLvHint").hidden = !(B[st.id].hl || B[st.id].cl);
  }
  function pick(id, from, to) {
    st.id = String(id);
    st.from = from !== undefined ? from : PLAN.cityLevels()[st.id] || 0;
    st.to = to !== undefined ? to : st.from + 1;
    $("#bPick").open = false;
    pickCur(); fillLevels(); drawCity(); draw();
  }
  $("#bPick").addEventListener("click", e => { const b = e.target.closest("[data-pick]"); if (b) pick(b.dataset.pick); });
  fromSel.onchange = () => {
    st.from = +fromSel.value;
    PLAN.setCity(st.id, st.from);    // «Сейчас» — это и есть уровень здания в моём городе
    if (st.to <= st.from) st.to = st.from + 1;
    fillLevels(); drawCity(); draw();
  };
  toSel.onchange = () => { st.to = +toSel.value; draw(); };
  $("#bQuick").onclick = e => {
    const q = e.target.closest("[data-q]");
    if (!q) return;
    const max = PLAN.maxLv(B[st.id]);
    st.to = q.dataset.q === "max" ? max : Math.min(max, st.from + +q.dataset.q);
    fillLevels(); draw();
  };
  $("#bSide").onchange = e => { st.side = e.target.checked; draw(); };

  function citySummary() {
    const mine = PLAN.city(), n = Object.keys(mine).length, lv = PLAN.cityLevels();
    return `<div class="bsum csum"><span class="bs">${icon("castle")}Мой город:
      ${n ? `<b>${esc(B["400000"] ? B["400000"].n : "Дворец")} ${esc(lvName("400000", lv["400000"] || 0))}</b>` : "<b>не указан</b>"}</span>
      ${n ? `<span class="bs">указано <b>${n}</b></span>` : ""}
      <button type="button" class="btn ghost s" data-act="city">${icon("castle")}Настроить</button></div>`;
  }
  function drawCity() {
    const mine = PLAN.city(), lv = PLAN.cityLevels();
    city.innerHTML = `<div class="bhead"><h2>${icon("castle")}Мой город</h2>
        <span class="hint">Достаточно уровня Дворца — остальное подставится по требованиям игры. Где знаете точнее, поправьте.</span></div>
      <div class="ctiles">${DATA.buildings.map(b => {
        const id = String(b.id), has = id in mine, v = lv[id] || 0, max = PLAN.maxLv(b);
        const low = has && mine[id] < v;
        const opts = `<option value="">авто · ${esc(b.aux ? (v ? "есть" : "нет") : lvName(id, v))}</option>` +
          (b.aux ? `<option value="0" ${has && !mine[id] ? "selected" : ""}>нет</option><option value="${max}" ${has && mine[id] ? "selected" : ""}>есть</option>`
                 : levelOptions(max, has ? mine[id] : -1, 0, n => lvLabel(id, n)));
        return `<label class="ctile${has ? " on" : ""}${low ? " low" : ""}${id === st.id ? " cur" : ""}" title="${low ? `Для других зданий нужно не меньше ${esc(lvName(id, v))}` : esc(b.n)}">
          <span class="cti">${gimg("bld", id, "ct-img") || icon("castle")}</span>
          <span class="cn">${esc(b.n)}</span><select data-city="${id}">${opts}</select></label>`;
      }).join("")}</div>
      <div class="gall"><span class="mutedc">«авто» — минимум, без которого не построить то, что вы указали.</span>
        <button type="button" class="btn ghost s" data-cityreset>${icon("back")}Сбросить всё</button></div>`;
  }
  city.addEventListener("change", e => {
    const s = e.target.closest("[data-city]");
    if (!s) return;
    PLAN.setCity(s.dataset.city, s.value === "" ? null : +s.value);
    syncFromCity();
  });
  city.addEventListener("click", e => {
    if (!e.target.closest("[data-cityreset]")) return;
    store("city", {});
    syncFromCity();
  });
  function syncFromCity() {
    st.from = PLAN.cityLevels()[st.id] || 0;
    if (st.to <= st.from) st.to = st.from + 1;
    fillLevels(); drawCity(); draw();
  }

  function draw() {
    store("build", st);
    const b = B[st.id], c = BONUS.calc();
    const lvOf = id => PLAN.bLevels(id);
    const plan = PLAN.buildPlan({ [st.id]: st.to }, { [st.id]: st.from });
    const mainStep = plan.steps.find(s => s.id === st.id);
    const sideSteps = plan.steps.filter(s => s.id !== st.id).sort((x, y) => (y.to - y.from) - (x.to - x.from));
    const main = PLAN.sum(mainStep ? [mainStep] : [], BCOLS, lvOf, BONUS, c);
    const side = st.side ? sideSteps.map(s => ({ s, sum: PLAN.sum([s], BCOLS, lvOf, BONUS, c) })) : [];
    const tot = PLAN.merge(main, ...side.map(x => x.sum));
    const rows = mainStep ? mainStep.rows : [];
    $("#bSum").innerHTML = BONUS.summary(c) + citySummary();
    const lv = n => lvName(st.id, n);
    out.innerHTML = `
      <div class="ohead">${gimg("bld", b.id, "hd")}<div><h2>${esc(b.n)}</h2>
        <div class="olv"><b>${esc(lv(st.from))}</b>${icon("arrow")}<b>${esc(lv(st.to))}</b><span class="mutedc">· ${main.n} ${plural(main.n, "уровень", "уровня", "уровней")}</span></div></div></div>
      ${!rows.length ? doneCard("Цель уже достигнута — выберите уровень выше.") : `
      ${side.length ? `<div class="obadge">${icon("castle")}<span>Вместе с <b>${side.length}</b> ${plural(side.length, "попутным зданием", "попутными зданиями", "попутными зданиями")} — они уже в итоге</span></div>` : ""}
      ${totalStats(tot, c, side.length ? main.fast : undefined, "само здание")}
      ${side.length ? `<div class="plist"><h3>${icon("castle")}По пути улучшить</h3>
        ${(n => n ? `<div class="callout tip">${icon("info")}<div>Для ${n} ${plural(n, "здания", "зданий", "зданий")} уровень взят «авто» — минимум по требованиям игры.
          Укажите свои уровни, и итог станет точнее. <button type="button" class="btn s" data-act="city">${icon("castle")}Мой город</button></div></div>` : "")(side.filter(x => !(x.s.id in PLAN.city())).length)}
        ${side.map(x => stepRow("build", x.s, x.sum)).join("")}
        <p class="hint ih">${icon("info")}<span>Время — сумма всех улучшений. Во второй очереди стройки часть пойдёт параллельно.</span></p></div>` : ""}
      ${!st.side && sideSteps.length ? `<p class="callout warn">${icon("warn")}<span>По пути нужно улучшить ещё ${sideSteps.length} ${plural(sideSteps.length, "здание", "здания", "зданий")}. Включите «Попутные здания», чтобы добавить их в итог.</span></p>` : ""}
      <div><h3>Требования к цели</h3>${reqChips(reqsOf(rows, BCOLS.req), plan.cur, "build")}</div>
      ${actions(tot.cost, tot.fast)}
      ${levelTable(rows, BCOLS, BONUS, c, n => n + (lv(n) !== String(n) ? `<br><small class="mutedc">${esc(lv(n))}</small>` : ""),
        l => l[BCOLS.req].map(([id, v]) => esc((DATA.meta.names[id] || id) + " " + lvName(id, v))).join(", "))}`}`;
    out.onclick = e => {
      const a = e.target.closest("[data-act]"), g = e.target.closest("[data-go]");
      if (a && a.dataset.act === "res") CALC.go("res", { cost: tot.cost });
      if (a && a.dataset.act === "speed") CALC.go("speed", { sec: Math.ceil(tot.fast), kind: "build" });
      if (a && a.dataset.act === "city") city.scrollIntoView({ behavior: "smooth", block: "start" });
      if (g) { pick(g.dataset.go, +g.dataset.from, +g.dataset.to); $("#page-calc").scrollIntoView({ behavior: "smooth", block: "start" }); }
    };
  }
  $("#bSum").onclick = e => {
    const a = e.target.closest("[data-act]");
    if (a) (a.dataset.act === "city" ? city : $("#buildBonus")).scrollIntoView({ behavior: "smooth", block: "start" });
  };
  pickCur(); fillLevels(); drawCity();
  BONUS.panel($("#buildBonus"), () => draw());
}

/* ---------- исследования ---------- */
function techView(body) {
  const T = PLAN.T(), tabs = DATA.meta.techTabs, subs = DATA.meta.techSubs || {};
  const saved = store("tech") || {};
  const st = { mode: saved.mode === "tab" ? "tab" : "one", id: String(saved.id || DATA.techs[0].id),
    from: +saved.from || 0, to: +saved.to || 1, side: saved.side !== false,
    tab: String(saved.tab || Object.keys(tabs)[0]), tgt: saved.tgt || {} };
  if (!T[st.id]) st.id = String(DATA.techs[0].id);
  if (!tabs[st.tab]) st.tab = Object.keys(tabs)[0];
  const tabIds = tab => DATA.techs.filter(t => String(t.tab) === String(tab)).map(t => String(t.id));
  const lvOf = id => PLAN.tLevels(id);

  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon("flask")}Что изучаем</h2>
      <div class="bmode wide" id="tMode" role="tablist">
        <button type="button" data-mode="one" aria-selected="${st.mode === "one"}">Одно исследование</button>
        <button type="button" data-mode="tab" aria-selected="${st.mode === "tab"}">Целая ветка</button></div>
      <div class="stack" id="tOne">
        <div id="techPicker"></div>
        <div class="lvrow">
          <div class="fl">Сейчас${stepper("tFrom")}</div>
          <span class="lvarr">${icon("arrow")}</span>
          <div class="fl">Цель${stepper("tTo")}</div>
        </div>
        <div class="quick" id="tQuick"><span class="mutedc">Цель:</span>
          <button type="button" class="btn s" data-q="1">+1</button>
          <button type="button" class="btn s" data-q="5">+5</button>
          <button type="button" class="btn s" data-q="max">максимум</button></div>
      </div>
      <div class="brs" id="tTabs"></div>
      ${toggle("tSide", st.side, "Нужные исследования по пути", "Всё, без чего цель не открыть")}
      <label class="fl acad"><span>${icon("castle")}Моя Академия</span><select id="tAcad"></select></label>
      <div id="tSum"></div>
    </div>
    <div class="card stack" id="tOut"></div>
  </div>
  <section class="card" id="tList"></section>
  <section class="card" id="tAll"></section>
  <section class="card bcard" id="techBonus"></section>`;
  wireSteppers(body);
  const out = $("#tOut");

  // --- одно исследование ---
  const fromSel = $("#tFrom"), toSel = $("#tTo");
  const pk = picker($("#techPicker"), {
    items: DATA.techs.map(t => ({ id: String(t.id), label: t.n, ic: gimg("tech", t.id, "pk"),
      note: (tabs[t.tab] || "") + " · " + PLAN.maxLv(t) + " ур.", search: norm(t.n + " " + (tabs[t.tab] || "") + " " + t.d) })),
    placeholder: "Найти: название, ветка или эффект", selected: st.id,
    onPick: id => { st.id = id; st.from = PLAN.techLevels()[id] || 0; st.to = st.from + 1; fillLevels(); drawAll(); },
  });
  function fillLevels() {
    const max = PLAN.maxLv(T[st.id]);
    st.from = Math.max(0, Math.min(st.from, max));
    st.to = Math.min(Math.max(st.to, Math.min(st.from + 1, max)), max);
    fromSel.innerHTML = levelOptions(max, st.from, 0);
    toSel.innerHTML = levelOptions(max, st.to, Math.min(st.from + 1, max));
    $("#techPicker input").placeholder = T[st.id].n;
  }
  fromSel.onchange = () => {
    st.from = +fromSel.value;
    PLAN.setTech(st.id, st.from);
    if (st.to <= st.from) st.to = st.from + 1;
    fillLevels(); drawAll();
  };
  toSel.onchange = () => { st.to = +toSel.value; drawAll(); };
  $("#tQuick").onclick = e => {
    const q = e.target.closest("[data-q]");
    if (!q) return;
    const max = PLAN.maxLv(T[st.id]);
    st.to = q.dataset.q === "max" ? max : Math.min(max, st.from + +q.dataset.q);
    fillLevels(); drawAll();
  };

  // --- ветки ---
  function targetsOf(tab, cur, useTgt) {
    const o = {};
    for (const id of tabIds(tab)) {
      const max = PLAN.maxLv(T[id]), t = useTgt && st.tgt[id] !== undefined ? Math.min(st.tgt[id], max) : max;
      if (t > (cur[id] || 0)) o[id] = t;
    }
    return o;
  }
  function drawTabs() {
    const cur = PLAN.techLevels();
    $("#tTabs").innerHTML = Object.entries(tabs).map(([tab, name]) => {
      const ids = tabIds(tab), done = ids.filter(id => (cur[id] || 0) >= PLAN.maxLv(T[id])).length;
      const first = DATA.techs.find(t => String(t.tab) === tab);
      return `<button type="button" class="br" data-tab="${tab}" aria-pressed="${tab === st.tab}">
        <span class="bri">${first ? gimg("tech", first.id, "br-img") : icon("flask")}</span>
        <span class="brt">${esc(name)}<small>${done}/${ids.length}</small></span></button>`;
    }).join("");
  }
  $("#tTabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (b) { st.tab = b.dataset.tab; drawAll(); } };
  $("#tMode").onclick = e => {
    const b = e.target.closest("[data-mode]");
    if (!b) return;
    st.mode = b.dataset.mode;
    $$("#tMode button").forEach(x => x.setAttribute("aria-selected", String(x === b)));
    drawAll();
  };
  $("#tSide").onchange = e => { st.side = e.target.checked; drawAll(); };

  // --- Академия ---
  function fillAcad() {
    const b = PLAN.B()[ACADEMY], mine = PLAN.city(), v = PLAN.cityLevels()[ACADEMY] || 0;
    $("#tAcad").innerHTML = `<option value="">авто · ${esc(lvName(ACADEMY, v))}</option>` +
      levelOptions(PLAN.maxLv(b), ACADEMY in mine ? mine[ACADEMY] : -1, 0, n => lvLabel(ACADEMY, n));
  }
  $("#tAcad").onchange = e => { PLAN.setCity(ACADEMY, e.target.value === "" ? null : +e.target.value); drawAll(); };

  // здания, которых не хватает: план стройки с бонусами стройки
  function buildNeeds(bneed) {
    const city = PLAN.cityLevels(), short = {};
    for (const [id, lv] of Object.entries(bneed)) if ((city[id] || 0) < lv) short[id] = lv;
    if (!Object.keys(short).length) return null;
    const bc = BONUS.calc(), plan = PLAN.buildPlan(short);
    return { short, city, sum: PLAN.sum(plan.steps, BCOLS, id => PLAN.bLevels(id), BONUS, bc), steps: plan.steps };
  }
  function buildCallout(bn) {
    if (!bn) return "";
    const ids = Object.keys(bn.short);
    return `<div class="callout warn">${icon("castle")}<div>
      <b>Сначала нужно построить</b>
      <div class="chips need">${ids.map(id => `<span class="chip rq up">${gimg("bld", id, "ch")}${esc(DATA.meta.names[id] || id)}
        <b>${esc(lvName(id, bn.short[id]))}</b><small>у вас ${esc(lvName(id, bn.city[id] || 0))}</small></span>`).join("")}</div>
      <div class="cline"><span class="mutedc">Стройка с попутными (${bn.steps.length} ${plural(bn.steps.length, "здание", "здания", "зданий")}):</span>
        <span class="cl">${icon("clock")}${fmtHuman(bn.sum.fast)}</span>${costLine(bn.sum.cost, bn.sum.items)}</div>
      <div class="quick">${ids.map(id => `<button type="button" class="btn s" data-bgo="${id}" data-from="${bn.city[id] || 0}" data-to="${bn.short[id]}">${icon("hammer")}${esc(DATA.meta.names[id] || id)} — в стройку</button>`).join("")}</div>
      <p class="hint">Уровни зданий берутся из «Моего города» на вкладке «Стройка».</p></div></div>`;
  }
  function wireOut(tot, bn) {
    out.onclick = e => {
      const a = e.target.closest("[data-act]"), g = e.target.closest("[data-go]"), bg = e.target.closest("[data-bgo]");
      if (a && a.dataset.act === "res") CALC.go("res", { cost: PLAN.merge(tot, bn && bn.sum).cost });
      if (a && a.dataset.act === "speed") CALC.go("speed", { sec: Math.ceil(tot.fast), kind: "research" });
      if (bg) CALC.go("build", { build: { id: bg.dataset.bgo, from: +bg.dataset.from, to: +bg.dataset.to } });
      if (g) {
        st.mode = "one"; st.id = g.dataset.go; st.from = +g.dataset.from; st.to = +g.dataset.to;
        $$("#tMode button").forEach(x => x.setAttribute("aria-selected", String(x.dataset.mode === "one")));
        pk.set(st.id); fillLevels(); drawAll();
        $("#page-calc").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
  }

  function drawOne(c) {
    const t = T[st.id];
    const plan = PLAN.techPlan({ [st.id]: st.to }, { [st.id]: st.from });
    const mainStep = plan.steps.find(s => s.id === st.id);
    const sideSteps = plan.steps.filter(s => s.id !== st.id);
    const main = PLAN.sum(mainStep ? [mainStep] : [], TCOLS, lvOf, TBONUS, c);
    const side = st.side ? sideSteps.map(s => ({ s, sum: PLAN.sum([s], TCOLS, lvOf, TBONUS, c) })) : [];
    const tot = PLAN.merge(main, ...side.map(x => x.sum));
    const rows = mainStep ? mainStep.rows : [];
    const bn = buildNeeds(st.side ? plan.bneed : reqsOf(rows, TCOLS.breq));
    const treq = reqsOf(rows, TCOLS.req);
    delete treq[st.id];   // каждый уровень требует предыдущего уровня того же исследования
    out.innerHTML = `
      <div class="ohead">${gimg("tech", t.id, "hd")}<div><h2>${esc(t.n)}</h2>
        <div class="olv"><span class="tag">${esc(tabs[t.tab] || "")}</span><b>${st.from}</b>${icon("arrow")}<b>${st.to}</b><span class="mutedc">· из ${PLAN.maxLv(t)}</span></div></div></div>
      ${t.d ? `<p class="hint">${esc(t.d)}</p>` : ""}
      ${!rows.length ? doneCard("Цель уже достигнута — выберите уровень выше.") : `
      ${side.length ? `<div class="obadge">${icon("flask")}<span>Вместе с <b>${side.length}</b> ${plural(side.length, "нужным исследованием", "нужными исследованиями", "нужными исследованиями")} — они уже в итоге</span></div>` : ""}
      ${totalStats(tot, c, side.length ? main.fast : undefined, "само исследование")}
      ${buildCallout(bn)}
      ${side.length ? `<div class="plist"><h3>${icon("flask")}Сначала изучить</h3>${side.map(x => stepRow("tech", x.s, x.sum)).join("")}</div>` : ""}
      ${!st.side && sideSteps.length ? `<p class="callout warn">${icon("warn")}<span>Сначала нужно изучить ещё ${sideSteps.length} ${plural(sideSteps.length, "исследование", "исследования", "исследований")}. Включите «Нужные исследования по пути», чтобы добавить их в итог.</span></p>` : ""}
      <div><h3>Требования к цели</h3>${reqChips(reqsOf(rows, TCOLS.breq), PLAN.cityLevels(), "build")}
        ${Object.keys(treq).length ? `<div class="rq2">${reqChips(treq, plan.cur, "tech")}</div>` : ""}</div>
      ${actions(tot.cost, tot.fast)}
      ${bn ? `<p class="hint ih">${icon("info")}<span>«Хватит ли ресурсов?» учитывает и стройку по пути.</span></p>` : ""}
      ${levelTable(rows, TCOLS, TBONUS, c, n => String(n),
        l => [...l[TCOLS.breq].map(([id, v]) => esc((DATA.meta.names[id] || id) + " " + lvName(id, v))),
              ...l[TCOLS.req].filter(([id]) => String(id) !== st.id).map(([id, v]) => esc(((T[id] || {}).n || id) + " " + v))].join(", "))}`}`;
    wireOut(tot, bn);
  }

  function drawTab(c) {
    const cur = PLAN.techLevels(), ids = tabIds(st.tab), inTab = new Set(ids);
    const plan = PLAN.techPlan(targetsOf(st.tab, cur, true));
    const inside = plan.steps.filter(s => inTab.has(s.id)), outside = plan.steps.filter(s => !inTab.has(s.id));
    const mainSum = PLAN.sum(inside, TCOLS, lvOf, TBONUS, c);
    const side = st.side ? outside.map(s => ({ s, sum: PLAN.sum([s], TCOLS, lvOf, TBONUS, c) })) : [];
    const tot = PLAN.merge(mainSum, ...side.map(x => x.sum));
    const bn = buildNeeds(st.side ? plan.bneed : reqsOf(inside.flatMap(s => s.rows), TCOLS.breq));
    const done = ids.filter(id => (cur[id] || 0) >= PLAN.maxLv(T[id])).length;
    const first = DATA.techs.find(t => String(t.tab) === st.tab);
    out.innerHTML = `
      <div class="ohead">${first ? gimg("tech", first.id, "hd") : ""}<div><h2>Ветка «${esc(tabs[st.tab])}»</h2>
        <div class="olv"><span class="mutedc">${ids.length} ${plural(ids.length, "исследование", "исследования", "исследований")} · изучено полностью ${done}</span></div></div></div>
      ${!tot.n ? doneCard("Всё, что отмечено целью, уже изучено.") : `
      <div class="obadge">${icon("section")}<span>Осталось <b>${mainSum.n}</b> ${plural(mainSum.n, "уровень", "уровня", "уровней")} в ${inside.length} ${plural(inside.length, "исследовании", "исследованиях", "исследованиях")}${side.length ? ` и ${side.length} из других веток` : ""}</span></div>
      ${totalStats(tot, c, side.length ? mainSum.fast : undefined, "только ветка")}
      ${buildCallout(bn)}
      ${side.length ? `<div class="plist"><h3>${icon("flask")}Из других веток</h3>${side.map(x => stepRow("tech", x.s, x.sum)).join("")}</div>` : ""}
      ${!st.side && outside.length ? `<p class="callout warn">${icon("warn")}<span>Ещё ${outside.length} ${plural(outside.length, "исследование", "исследования", "исследований")} из других веток нужны по пути — включите «Нужные исследования по пути».</span></p>` : ""}
      ${actions(tot.cost, tot.fast)}`}`;
    wireOut(tot, bn);
    drawList(cur, plan, c);
  }

  // список исследований ветки: мой уровень и цель у каждого
  function drawList(cur, plan, c) {
    const mine = PLAN.techLv(), byStep = Object.fromEntries(plan.steps.map(s => [s.id, s]));
    let lastSub = null;
    const rows = DATA.techs.filter(t => String(t.tab) === st.tab).map(t => {
      const id = String(t.id), max = PLAN.maxLv(t), v = cur[id] || 0;
      const tg = st.tgt[id] !== undefined ? Math.max(v, Math.min(st.tgt[id], max)) : max;
      const s = byStep[id], sum = s ? PLAN.sum([s], TCOLS, lvOf, TBONUS, c) : null;
      const head = t.sub && t.sub !== lastSub ? `<h3 class="tsub">${esc(subs[st.tab + "_" + t.sub] || "")}</h3>` : "";
      lastSub = t.sub || null;
      const note = v >= max ? "изучено полностью" : s
        ? `${s.to - s.from} ур. · ${fmtHuman(sum.fast)}${Object.entries(sum.items).map(([i, n]) => ` · ${esc(DATA.meta.itemNames[i] || i)} ${fmtShort(n)}`).join("")}`
        : "цель достигнута";
      return head + `<div class="trow${v >= max ? " done" : ""}${id in mine ? " mine" : ""}" title="${esc(t.d)}">
        <span class="ti">${gimg("tech", id, "tr-img") || icon("flask")}</span>
        <span class="tn">${esc(t.n)}<small>${note}</small></span>
        <span class="tlv"><select data-tcur="${id}" aria-label="Мой уровень">${levelOptions(max, v, 0)}</select>
          ${icon("arrow")}<select data-ttgt="${id}" aria-label="Цель">${levelOptions(max, tg, v)}</select><small>/${max}</small></span></div>`;
    }).join("");
    $("#tList").innerHTML = `<div class="bhead"><h2>${icon("section")}Исследования ветки</h2>
        <span class="hint">Слева — ваш уровень (запоминается), справа — цель. Нужные по пути поднимутся сами.</span></div>
      <div class="quick">
        <button type="button" class="btn s" data-tq="max">${icon("star")}Цель — максимум</button>
        <button type="button" class="btn s" data-tq="none">Цель — ничего</button>
        <button type="button" class="btn ghost s" data-tq="learned">${icon("check")}Вся ветка изучена</button>
        <button type="button" class="btn ghost s" data-tq="reset">${icon("back")}Сбросить мои уровни</button></div>
      <div class="trows">${rows}</div>`;
  }
  $("#tList").addEventListener("change", e => {
    const t = e.target;
    if (t.dataset.tcur) PLAN.setTech(t.dataset.tcur, +t.value);
    if (t.dataset.ttgt) {
      const max = PLAN.maxLv(T[t.dataset.ttgt]);
      if (+t.value >= max) delete st.tgt[t.dataset.ttgt]; else st.tgt[t.dataset.ttgt] = +t.value;
    }
    drawAll();
  });
  $("#tList").addEventListener("click", e => {
    const q = e.target.closest("[data-tq]");
    if (!q) return;
    const ids = tabIds(st.tab), cur = PLAN.techLevels();
    if (q.dataset.tq === "max") ids.forEach(id => delete st.tgt[id]);
    if (q.dataset.tq === "none") ids.forEach(id => { st.tgt[id] = cur[id] || 0; });
    if (q.dataset.tq === "learned") PLAN.setTechMany(Object.fromEntries(ids.map(id => [id, PLAN.maxLv(T[id])])));
    if (q.dataset.tq === "reset") PLAN.setTechMany(Object.fromEntries(ids.map(id => [id, 0])));
    drawAll();
  });

  // сводка по всем веткам: сколько осталось до максимума
  function drawAllTabs(c) {
    const cur = PLAN.techLevels();
    const data = Object.entries(tabs).map(([tab, name]) => {
      const inTab = new Set(tabIds(tab));
      const plan = PLAN.techPlan(targetsOf(tab, cur, false));
      return { tab, name, sum: PLAN.sum(plan.steps.filter(s => inTab.has(s.id)), TCOLS, lvOf, TBONUS, c) };
    });
    const all = PLAN.merge(...data.map(d => d.sum));
    const itemIds = Object.keys(all.items).filter(id => all.items[id] > 0);
    const keys = COST_KEYS.filter(k => all.cost[k] >= 1);
    const cells = sum => `<td>${sum.n ? fmtHuman(sum.fast) : "—"}</td>
      ${itemIds.map(id => `<td>${sum.items[id] ? fmtShort(sum.items[id]) : "—"}</td>`).join("")}
      ${keys.map(k => `<td>${sum.cost[k] >= 1 ? fmtShort(sum.cost[k]) : "—"}</td>`).join("")}`;
    $("#tAll").innerHTML = `<div class="bhead"><h2>${icon("scales")}Все ветки до максимума</h2>
        <span class="hint">С вашими уровнями и бонусами. Нажмите на ветку, чтобы открыть её.</span></div>
      <div class="tbl-wrap"><table class="alltabs"><thead><tr><th class="l">Ветка</th><th>Ур.</th><th>Время</th>
        ${itemIds.map(id => `<th title="${esc(DATA.meta.itemNames[id] || id)}">${gimg("item", id, "ch") || esc(DATA.meta.itemNames[id] || id)}</th>`).join("")}
        ${keys.map(k => `<th title="${esc(resName(k))}">${resIcon(k, "ch")}</th>`).join("")}</tr></thead><tbody>
        ${data.map(d => `<tr class="${st.mode === "tab" && d.tab === st.tab ? "sel" : ""}" data-tab="${d.tab}"><td class="l t">${esc(d.name)}</td><td>${d.sum.n || "✓"}</td>${cells(d.sum)}</tr>`).join("")}
        <tr class="tot"><td class="l t">Всего</td><td>${all.n}</td>${cells(all)}</tr>
      </tbody></table></div>`;
  }
  $("#tAll").addEventListener("click", e => {
    const r = e.target.closest("tr[data-tab]");
    if (!r) return;
    st.tab = r.dataset.tab; st.mode = "tab";
    $$("#tMode button").forEach(x => x.setAttribute("aria-selected", String(x.dataset.mode === "tab")));
    drawAll();
    $("#page-calc").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  function drawAll() {
    store("tech", st);
    const c = TBONUS.calc();
    const one = st.mode === "one";
    $("#tOne").hidden = !one;
    $("#tTabs").hidden = one;
    $("#tList").hidden = one;
    $("#tSum").innerHTML = TBONUS.summary(c);
    fillAcad();
    if (one) drawOne(c); else { drawTabs(); drawTab(c); }
    drawAllTabs(c);
  }
  $("#tSum").onclick = e => { if (e.target.closest("[data-act=bonus]")) $("#techBonus").scrollIntoView({ behavior: "smooth", block: "start" }); };
  fillLevels();
  TBONUS.panel($("#techBonus"), () => drawAll());
}

const CALC_VIEWS = {
  build(body) { buildView(body); },
  tech(body) { techView(body); },

  train(body) { unitCalc(body, "train"); },
  heal(body) { unitCalc(body, "heal"); },

  speed(body) {
    const sp = DATA.meta.speedups;
    const st = Object.assign({ kind: "build", time: "1д 12ч", inv: {} }, store("speed") || {});
    if (CALC.handoff) { st.time = fmtClock(CALC.handoff.sec); st.kind = CALC.handoff.kind || st.kind; }
    body.innerHTML = `<div class="grid2">
      <div class="card stack">
        <h2>${icon("hourglass")}Подбор ускорений</h2>
        <div class="row">
          <label class="f">Что ускоряем<select id="spKind">${Object.entries(SPEED_KIND).map(([k, v]) =>
            `<option value="${k}" ${k === st.kind ? "selected" : ""}>${v}</option>`).join("")}</select></label>
          <label class="f">Сколько осталось<input id="spTime" type="text" value="${esc(st.time)}" placeholder="1д 2ч 30м"></label>
        </div>
        <p class="hint ih">${icon("info")}<span>Например: 2д 5ч 30м, 1д 02:30:00 или 90 (минуты).</span></p>
        <div><h3 id="spKindTitle"></h3><div class="inv" id="spInvKind"></div></div>
        <div><h3>Универсальные</h3><div class="inv" id="spInvUni"></div></div>
        <button class="btn ghost s" id="spClear" style="align-self:start">Очистить запас</button>
      </div>
      <div class="card stack" id="spOut"></div>
    </div>`;
    const inv = st.inv;
    function invFields(root, kind) {
      root.innerHTML = (sp[kind] || []).map(d => {
        const key = kind + ":" + d;
        return `<label><span class="u">${gimg("sp", kind + ":" + d, "ch")}${fmtSpeedup(d)}</span><input type="number" inputmode="numeric" min="0" data-k="${key}" value="${inv[key] || ""}" placeholder="0"></label>`;
      }).join("");
    }
    function drawInv() {
      $("#spKindTitle").textContent = "Только для: " + SPEED_KIND[st.kind];
      invFields($("#spInvKind"), st.kind);
      invFields($("#spInvUni"), "universal");
    }
    body.oninput = e => {
      const k = e.target.dataset.k;
      if (k) { inv[k] = Math.max(0, parseInt(e.target.value) || 0); draw(); }
    };
    $("#spKind").onchange = e => { st.kind = e.target.value; drawInv(); draw(); };
    $("#spTime").oninput = e => { st.time = e.target.value; draw(); };
    $("#spClear").onclick = () => { for (const k in inv) delete inv[k]; drawInv(); draw(); };

    function pick(kind) {
      const o = {};
      for (const d of sp[kind] || []) if (inv[kind + ":" + d]) o[d] = inv[kind + ":" + d];
      return o;
    }
    function draw() {
      store("speed", st);
      const out = $("#spOut");
      const target = parseDuration(st.time);
      if (!(target > 0)) { out.innerHTML = `<h2>Результат</h2><p class="hint warn">Не понял время. Пример: 1д 2ч 30м.</p>`; return; }
      const own = pick(st.kind), uni = pick("universal");
      const ownTotal = Object.entries(own).reduce((s, [d, n]) => s + d * n, 0);
      let planOwn, planUni = { plan: {}, used: 0 };
      if (ownTotal >= target) planOwn = planSpeedups(target, own);
      else {
        planOwn = { plan: own, used: ownTotal };
        planUni = planSpeedups(target - ownTotal, uni);
      }
      const used = planOwn.used + planUni.used;
      const rest = target - used;
      const chips = (plan, label, kind) => Object.entries(plan).filter(([, n]) => n > 0)
        .sort((a, b) => b[0] - a[0])
        .map(([d, n]) => `<span class="chip">${gimg("sp", kind + ":" + d, "ch")}${label} ${fmtSpeedup(+d)} <b>×${n}</b></span>`).join("");
      const allChips = chips(planOwn.plan, SPEED_KIND[st.kind], st.kind) + chips(planUni.plan, "Унив.", "universal");
      const totalHave = ownTotal + Object.entries(uni).reduce((s, [d, n]) => s + d * n, 0);
      out.innerHTML = `<h2>Результат</h2>
        <div class="stats">
          ${stat("Нужно закрыть", fmtClock(target), fmtHuman(target), "", "clock", "c-accent")}
          ${stat("Потратить", fmtClock(used), fmtHuman(used), "big", "hourglass", "c-gold")}
          ${rest > 0 ? stat("Не хватает", fmtClock(rest), fmtHuman(rest), "bad", "hourglass")
                     : stat("Перебор", fmtClock(-rest), -rest < 60 ? "почти без потерь" : fmtHuman(-rest), "ok", "star", "c-ok")}
          ${stat("Весь запас", fmtClock(totalHave), fmtHuman(totalHave), "", "banner", "c-accent")}
        </div>
        ${allChips ? `<div><h3>Использовать</h3><div class="plan chips">${allChips}</div></div>`
                   : `<p class="empty">Введите, сколько у вас ускорителей каждого номинала.</p>`}
        <p class="hint ih">${icon("info")}<span>Сначала — ускорения «${SPEED_KIND[st.kind]}», универсальные — на остаток. Лишнего времени меньше не получится.</span></p>`;
    }
    drawInv();
    draw();
  },

  res(body) {
    const st = Object.assign({ have: {}, need: {} }, store("res") || {});
    if (CALC.handoff) st.need = Object.fromEntries(COST_KEYS.map(k => [k, CALC.handoff.cost[k] ? String(Math.ceil(CALC.handoff.cost[k])) : ""]));
    body.innerHTML = `<div class="grid2">
      <div class="card stack">
        <h2>${icon("scales")}Хватит ли ресурсов</h2>
        <p class="hint ih">${icon("info")}<span>Пишите «1,5м», «250к». «Нужно» подставляют кнопки других калькуляторов.</span></p>
        <div class="tbl-wrap" style="background:transparent;border:0">
          <table><thead><tr><th>Ресурс</th><th>Есть</th><th>Нужно</th></tr></thead><tbody>
          ${COST_KEYS.map(k => `<tr><td class="t"><span class="u">${resIcon(k, "sm")}${esc(resName(k))}</span></td>
            <td><input type="text" inputmode="decimal" id="have_${k}" data-g="have" data-k="${k}" value="${esc(st.have[k] || "")}" placeholder="0"></td>
            <td><input type="text" inputmode="decimal" id="need_${k}" data-g="need" data-k="${k}" value="${esc(st.need[k] || "")}" placeholder="0"></td></tr>`).join("")}
          </tbody></table></div>
        <button class="btn ghost s" id="resClearNeed" style="align-self:start">Очистить «нужно»</button>
      </div>
      <div class="card stack" id="resOut"></div>
    </div>`;
    body.oninput = e => {
      const t = e.target;
      if (t.dataset.g) { st[t.dataset.g][t.dataset.k] = t.value; draw(); }
    };
    $("#resClearNeed").onclick = () => { st.need = {}; COST_KEYS.forEach(k => { $("#need_" + k).value = ""; }); draw(); };
    function draw() {
      store("res", st);
      let bad = false, any = false, err = false;
      const rows = COST_KEYS.map(k => {
        const have = parseAmount(st.have[k]), need = parseAmount(st.need[k]);
        if (isNaN(have) || isNaN(need)) { err = true; return ""; }
        if (!need) return "";
        any = true;
        const diff = have - need;
        if (diff < 0) bad = true;
        const pct = Math.min(100, have / need * 100);
        return `<tr><td class="t"><span class="u">${resIcon(k, "sm")}${esc(resName(k))}</span></td><td>${fmtShort(have)}</td><td>${fmtShort(need)}</td>
          <td class="${diff < 0 ? "badc" : "okc"}">${diff < 0 ? "−" + fmtShort(-diff) : "+" + fmtShort(diff)}</td>
          <td>${pct.toFixed(0)}%</td></tr>`;
      }).join("");
      const out = $("#resOut");
      if (err) { out.innerHTML = `<h2>Итог</h2><p class="hint warn">Не понял одно из чисел. Пример: 1,5м или 250к.</p>`; return; }
      if (!any) { out.innerHTML = `<h2>Итог</h2><p class="empty">Заполните колонку «Нужно» или нажмите «Хватит ли ресурсов?» в калькуляторе стройки, исследований или войск.</p>`; return; }
      out.innerHTML = `<h2>Итог</h2>
        <div class="stats">${stat("Вердикт", bad ? "Не хватает" : "Хватает", bad ? "добрать недостающее" : "можно запускать", bad ? "bad big" : "ok big", "scales", bad ? "" : "c-ok")}</div>
        <div class="tbl-wrap"><table><thead><tr><th>Ресурс</th><th>Есть</th><th>Нужно</th><th>Разница</th><th>Покрыто</th></tr></thead>
        <tbody>${rows}</tbody></table></div>`;
    }
    draw();
  },
};

/* ---------- обучение и лечение ---------- */
function unitCalc(body, mode) {
  const heal = mode === "heal";
  const key = mode;
  const st = Object.assign({ id: String(DATA.armies[0].id), count: 1000, bonus: 0 }, store(key) || {});
  const units = heal ? DATA.armies.filter(a => a.ht > 0) : DATA.armies;
  if (!units.find(u => String(u.id) === String(st.id))) st.id = String(units[0].id);
  const groups = {};
  for (const u of units) (groups[u.k] = groups[u.k] || []).push(u);
  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon(heal ? "heal" : "helmet")}${heal ? "Лечение раненых" : "Обучение войск"}</h2>
      <label class="f">Юнит<select id="${key}Unit">${Object.entries(groups).map(([g, list]) =>
        `<optgroup label="${esc(g)}">${list.map(u => `<option value="${u.id}" ${String(u.id) === String(st.id) ? "selected" : ""}>T${u.t} · ${esc(u.n)}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <div class="row">
        <label class="f">Количество<input id="${key}Count" type="text" inputmode="numeric" value="${esc(st.count)}"></label>
        ${bonusField(key + "Bonus", heal ? "Бонус скорости лечения, %" : "Бонус скорости обучения, %", st.bonus)}
      </div>
      ${heal ? `<p class="hint ih">${icon("info")}<span>Лечение — доля цены обучения (сверено с госпиталем). Герои со скидкой на сталь и топливо снизят цену, время — без помощи альянса.</span></p>` : `<p class="hint ih">${icon("info")}<span>Количество можно писать «10к», «1,2м».</span></p>`}
    </div>
    <div class="card stack" id="${key}Out"></div>
  </div>`;
  $("#" + key + "Unit").onchange = e => { st.id = e.target.value; draw(); };
  $("#" + key + "Count").oninput = e => { st.count = e.target.value; draw(); };
  $("#" + key + "Bonus").oninput = e => { st.bonus = parseFloat(e.target.value) || 0; draw(); };
  function draw() {
    store(key, st);
    const u = units.find(x => String(x.id) === String(st.id));
    const n = Math.max(0, Math.floor(parseAmount(st.count)) || 0);
    const per = heal ? u.time * u.ht / 100 : u.time;
    const mult = heal ? u.hr / 1000 : 1;
    const time = per * n, fast = withBonus(time, st.bonus);
    const cost = {};
    addCost(cost, u.c, n * mult);
    const out = $("#" + key + "Out");
    out.innerHTML = `<div><h2>${gimg("army", u.id, "hd")}<span>${esc(u.n)} × ${fmt(n)}</span></h2>
        <p class="hint">${esc(u.k)} · T${u.t} · ${esc(u.camp)}</p></div>
      <div class="stats">
        ${stat("Время с бонусом", fmtClock(fast), fmtHuman(fast), "big", "clock", "c-gold")}
        ${stat("Без бонуса", fmtClock(time), fmtHuman(time), "", "hourglass", "c-accent")}
        ${stat("На 1 шт.", fmtClock(withBonus(per, st.bonus)), (per % 1 ? per.toFixed(1) : per) + " с без бонуса", "", "helmet", "c-accent")}
        ${!heal ? stat("Сила", "+" + fmtShort(u.pw * n), fmt(u.pw * n), "", "bolt", "c-gold") : ""}
        ${resStats(cost)}
      </div>
      ${actions(cost, fast)}
      <details class="more"><summary>Характеристики юнита</summary>
        <div class="kv">
          <div><span>Атака</span><b>${u.atk}</b></div><div><span>Защита</span><b>${u.def}</b></div>
          <div><span>Здоровье</span><b>${u.hp}</b></div><div><span>Скорость</span><b>${u.spd}</b></div>
          <div><span>Груз</span><b>${u.load}</b></div><div><span>Сила</span><b>${u.pw}</b></div>
        </div></details>`;
    wireActions(out, cost, fast, heal ? "heal" : "train");
  }
  draw();
}

PAGES.calc = {
  init() {
    pills($("#calcTabs"), CALC_TABS, CALC.tab, id => CALC.go(id));
    CALC.render();
  },
};
