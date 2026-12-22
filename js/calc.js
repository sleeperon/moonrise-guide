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
    const pick = $("#calcPick select");
    if (pick) { pick.value = tab; $("#calcPick .pic").innerHTML = calcPic(tab); }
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
function actions(cost, sec, kind, extra) {
  const btns = [];
  if (Object.keys(cost).length) btns.push(`<button class="btn s" data-act="res">Хватит ли ресурсов?</button>`);
  if (sec > 0) btns.push(`<button class="btn s" data-act="speed">Подобрать ускорения</button>`);
  if (extra) btns.push(extra);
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
  const lv = n => (tech ? String(n) : n ? lvName(s.id, n) : "нет");
  const auto = !(s.id in (tech ? PLAN.techLv() : PLAN.city()));
  return `<button type="button" class="prow" data-go="${s.id}" data-from="${s.from}" data-to="${s.to}" title="Открыть в калькуляторе">
    <span class="pi">${gimg(tech ? "tech" : "bld", s.id, "pr-img") || icon(tech ? "flask" : "castle")}</span>
    <span class="pr-n">${esc(obj ? obj.n : s.id)}${s.copy ? ` <span class="mutedc">· копия ${s.copy + 1}</span>` : ""}<small>${esc(lv(s.from))} → ${esc(lv(s.to))}${auto ? `<i class="auto" title="Ваш уровень не указан — взят минимум по требованиям игры">авто</i>` : ""}</small></span>
    <span class="pt">${icon("clock")}${fmtHuman(sum.fast)}</span>
    <span class="pc">${costLine(sum.cost, sum.items)}</span></button>`;
}
// итог: время, ресурсы, предметы, сила; extra — плитки сверху (срок в несколько очередей)
function totalStats(tot, c, mainFast, label, extra) {
  return `<div class="stats">
    ${stat("Время", fmtClock(tot.fast), fmtHuman(tot.fast) + (mainFast !== undefined && mainFast !== tot.fast ? ` · ${label} ${fmtHuman(mainFast)}` : ""), "big", "clock", "c-gold")}
    ${extra || ""}
    ${c.speed ? stat("Без бонусов", fmtClock(tot.time), `скорость +${c.speed}%`, "", "hourglass", "c-accent") : ""}
    ${tot.help >= 60 ? stat("Помощь альянса", "−" + fmtHuman(tot.help), `${c.helpN} × ${c.helpS} сек × ${tot.n} ур.`, "ok", "banner", "c-ok") : ""}
    ${tot.free >= 60 ? stat("Бесплатное ускорение", "−" + fmtHuman(tot.free), `${+c.free} мин × ${tot.n} ур.`, "ok", "hourglass", "c-ok") : ""}
    ${tot.power ? stat("Сила", "+" + fmtShort(tot.power), fmt(tot.power), "", "bolt", "c-gold") : ""}
    ${costTiles(tot.cost, tot.base)}
    ${itemTiles(tot.items)}
  </div>`;
}
function queueStat(span, q) {
  return stat(`В ${q} ${plural(q, "очередь", "очереди", "очередей")}`, fmtClock(span), fmtHuman(span) + " · по календарю", "", "calendar", "c-accent");
}
function doneCard(text) {
  return `<div class="done-msg">${icon("check")}<span>${esc(text)}</span></div>`;
}
// таблица «По уровням»: время, итог с бонусом, ресурсы, предметы, требования
function levelTable(rows, cols, bon, c, lvText, reqText) {
  const keys = COST_KEYS.filter(k => rows.some(l => (l[cols.cost] || {})[k]));
  const items = [...new Set(rows.flatMap(l => (l[cols.items] || []).map(x => x[0])))];
  return `<details class="more"><summary>По уровням (${rows.length})</summary>
    <div class="tbl-wrap"><table><thead><tr><th>Ур.</th><th>Время</th><th>${c.speed || c.free || c.help ? "Итог" : "С бонусом"}</th>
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

/* Передать итог в «Очки событий»: прирост Силы и минуты ускорений, которые уйдут на это */
function toScore(tot, kind) {
  const b = kind === "build";
  CALC.go("score", { score: { inp: {
    [b ? "Рост Силы зданий" : "Рост Силы исследований"]: Math.round(tot.power),
    [b ? "Ускорение стройки, мин" : "Ускорение исследований, мин"]: Math.ceil(tot.fast / 60) } } });
}

/* ---------- здания: группы и открытие ---------- */
const BGROUPS = [["Главные", b => !b.cat], ["Ресурсы", b => b.cat === 1], ["Войска", b => b.cat === 2]];
function bGroups(list) {
  return BGROUPS.map(([t, f]) => [t, list.filter(f).sort((a, b) => (a.ord || 999) - (b.ord || 999))]).filter(g => g[1].length);
}
// здание, которое можно поставить в нескольких экземплярах (Фермы, Лесопилки, Бараки…)
function multi(b) { return !!b && PLAN.maxCopies(b) > 1; }
// с какого уровня Дворца здание можно поставить (требование 1-го уровня или открытие копий)
function castleUnlock(b) {
  const r1 = (b.lv.find(l => l[0] === 1) || [])[BCOLS.req] || [];
  const c = (r1.find(([r]) => String(r) === CASTLE) || [])[1] || 0;
  return Math.max(c, b.am ? b.am[0][0] : 0);
}

/* ---------- стройка ---------- */
function buildView(body) {
  const B = PLAN.B();
  const list = DATA.buildings.filter(b => !b.aux);
  const saved = store("build") || {};
  const st = { id: String(saved.id || CASTLE), from: +saved.from || 0, to: +saved.to || 1, side: saved.side !== false,
    n: +saved.n || 0, q: +saved.q === 2 ? 2 : 1 };
  if (!B[st.id] || B[st.id].aux) st.id = String(list[0].id);
  const ho = CALC.handoff && CALC.handoff.build;
  if (ho) Object.assign(st, { id: String(ho.id), from: ho.from, to: ho.to, side: true, n: 1 });

  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon("hammer")}Что строим</h2>
      <div class="selrow"><span class="bti" id="bSelImg"></span>
        <label class="fl grow">Здание<select id="bSel"></select></label></div>
      <div class="lvrow">
        <div class="fl">Сейчас${stepper("bFrom")}</div>
        <span class="lvarr">${icon("arrow")}</span>
        <div class="fl">Цель${stepper("bTo")}</div>
      </div>
      <div class="quick" id="bQuick"><span class="mutedc">Цель:</span>
        <button type="button" class="btn s" data-q="1">+1</button>
        <button type="button" class="btn s" data-q="5">+5</button>
        <button type="button" class="btn s" data-q="castle" id="bQCastle">как Дворец</button>
        <button type="button" class="btn s" data-q="max">максимум</button></div>
      <p class="hint ih" id="bLvHint" hidden>${icon("info")}<span>36–40 — Сияние I–V, дальше — Энергилит: 5 этапов на уровень.</span></p>
      <label class="fl acad" id="bCopiesRow" hidden><span>${icon("castle")}Улучшить</span><select id="bCopies"></select></label>
      ${toggle("bSide", st.side, "Попутные здания", "Всё, что придётся улучшить по пути")}
      <div class="fl acad"><span>${icon("hammer")}Очереди стройки</span>
        <div class="seg big" id="bQ"><button type="button" data-qn="1">одна</button><button type="button" data-qn="2">две</button></div></div>
      <div id="bSum"></div>
    </div>
    <div class="card stack" id="bOut"></div>
  </div>
  <section class="card" id="bPlan" hidden></section>
  <section class="card bcard" id="cityPanel"></section>
  <section class="card bcard" id="buildBonus"></section>`;

  const fromSel = $("#bFrom"), toSel = $("#bTo"), out = $("#bOut"), city = $("#cityPanel"), planSec = $("#bPlan");
  const lvOf = id => PLAN.bLevels(id);
  wireSteppers(body);

  // --- что строим ---
  function fillSel() {
    const lv = PLAN.cityLevels();
    $("#bSel").innerHTML = bGroups(list).map(([t, bs]) => `<optgroup label="${esc(t)}">${bs.map(b => {
      const id = String(b.id), v = lv[id] || 0, n = PLAN.copiesOf(id).arr.length;
      return `<option value="${id}" ${id === st.id ? "selected" : ""}>${esc(b.n)} — ${esc(v ? lvName(id, v) : "нет")}${n > 1 ? ` ×${n}` : ""}</option>`;
    }).join("")}</optgroup>`).join("");
    $("#bSelImg").innerHTML = gimg("bld", st.id, "bt-img") || icon("castle");
  }
  function fillCopies() {
    const b = B[st.id], row = $("#bCopiesRow");
    row.hidden = !multi(b);
    if (!multi(b)) { st.n = 1; return; }
    const max = PLAN.maxCopies(b), have = PLAN.copiesOf(st.id).arr.length, castle = PLAN.cityLevels()[CASTLE] || 0;
    if (!st.n) st.n = Math.max(1, have);
    st.n = Math.min(st.n, max);
    let o = "";
    for (let i = 1; i <= max; i++) {
      const c = PLAN.castleFor(b, i);
      o += `<option value="${i}" ${i === st.n ? "selected" : ""}>${i === 1 ? "одну (самую высокую)" : i + " шт."}${i === have && i > 1 ? " — все мои" : ""}${c > castle ? ` — нужен Дворец ${esc(lvName(CASTLE, c))}` : ""}</option>`;
    }
    $("#bCopies").innerHTML = o;
  }
  function fillLevels() {
    const max = PLAN.maxLv(B[st.id]);
    st.from = Math.max(0, Math.min(st.from, max));
    st.to = Math.min(Math.max(st.to, Math.min(st.from + 1, max)), max);
    fromSel.innerHTML = levelOptions(max, st.from, 0, n => (n ? lvLabel(st.id, n) : "нет"));
    toSel.innerHTML = levelOptions(max, st.to, Math.min(st.from + 1, max), n => lvLabel(st.id, n));
    $("#bLvHint").hidden = !(B[st.id].hl || B[st.id].cl);
    $("#bQCastle").hidden = st.id === CASTLE;
  }
  function fillQ() { $$("#bQ button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.qn === st.q))); }
  function pick(id, from, to, n) {
    st.id = String(id); st.n = n || 0;
    st.from = from !== undefined ? from : PLAN.cityLevels()[st.id] || 0;
    st.to = to !== undefined ? to : st.from + 1;
    fillSel(); fillCopies(); fillLevels(); drawCity(); draw();
  }
  $("#bSel").onchange = e => pick(e.target.value);
  fromSel.onchange = () => {
    st.from = +fromSel.value;
    PLAN.setCity(st.id, st.from);    // «Сейчас» — это и есть уровень здания в моём городе
    if (st.to <= st.from) st.to = st.from + 1;
    cityChanged(true);
  };
  toSel.onchange = () => { st.to = +toSel.value; draw(); };
  $("#bQuick").onclick = e => {
    const q = e.target.closest("[data-q]");
    if (!q) return;
    const max = PLAN.maxLv(B[st.id]), castle = PLAN.cityLevels()[CASTLE] || 0;
    st.to = q.dataset.q === "max" ? max : q.dataset.q === "castle" ? Math.min(max, Math.max(castle, st.from + 1))
      : Math.min(max, st.from + +q.dataset.q);
    fillLevels(); draw();
  };
  $("#bCopies").onchange = e => { st.n = +e.target.value; draw(); };
  $("#bSide").onchange = e => { st.side = e.target.checked; draw(); };
  $("#bQ").onclick = e => {
    const b = e.target.closest("[data-qn]");
    if (!b) return;
    st.q = +b.dataset.qn; fillQ(); draw();
  };

  // «Мой город» поменялся: пересчитать всё (уровень Посольства влияет на помощь альянса)
  function cityChanged(keepFrom) {
    if (!keepFrom) {
      st.from = PLAN.cityLevels()[st.id] || 0;
      if (st.to <= st.from) st.to = st.from + 1;
    }
    fillSel(); fillCopies(); fillLevels(); drawCity();
    if (BONUS.refresh) BONUS.refresh(); else draw();
  }

  // --- Мой город ---
  function citySummary() {
    const mine = PLAN.city(), n = Object.keys(mine).length, lv = PLAN.cityLevels();
    return `<div class="bsum csum"><span class="bs">${icon("castle")}Мой город:
      ${n ? `<b>${esc(B[CASTLE] ? B[CASTLE].n : "Дворец")} ${esc(lvName(CASTLE, lv[CASTLE] || 0))}</b>` : "<b>не указан</b>"}</span>
      ${n ? `<span class="bs">указано <b>${n}</b> из ${DATA.buildings.length}</span>` : ""}
      ${planList().length ? `<span class="bs">${icon("star")}в плане <b>${planList().length}</b></span>` : ""}
      <button type="button" class="btn ghost s" data-act="city">${icon("castle")}Настроить</button></div>`;
  }
  function cityRow(b, mine, need, castle) {
    const id = String(b.id), exp = id in mine, arr = PLAN.copiesOf(id).arr, has = arr.length > 0;
    const max = PLAN.maxLv(b), top = has ? Math.max(...arr) : 0, unlock = castleUnlock(b);
    const low = exp && has && (need[id] || 0) > top, lowNo = exp && !has && (need[id] || 0) > 0;
    const notes = [];
    if (low || lowNo) notes.push(`<span class="cw">игре нужно не меньше ${esc(lvName(id, need[id]))}</span>`);
    else if (!has && unlock > castle) notes.push(`откроется с Дворца ${esc(lvName(CASTLE, unlock))}`);
    else if (multi(b)) notes.push(`до ${PLAN.maxCopies(b)} шт. · сейчас можно ${PLAN.copiesAt(b, castle)}`);
    if (!exp) notes.push(`<i class="auto" title="Не указано — взят минимум по требованиям игры">авто</i>`);
    // уровень: у одиночного здания — рядом с переключателем, у копий — отдельной строкой «сколько штук + уровни»
    let lvl = "", inl = "";
    if (has && !b.aux) {
      const one = (v, i) => `<select data-lv="${id}" data-copy="${i}" aria-label="Уровень${arr.length > 1 ? `, копия ${i + 1}` : ""}">${levelOptions(max, v, 1, n => lvLabel(id, n))}</select>`;
      if (multi(b)) {
        inl = `<select class="cnt" data-cnt="${id}" aria-label="Сколько штук">${
          Array.from({ length: PLAN.maxCopies(b) }, (_, i) => `<option value="${i + 1}" ${i + 1 === arr.length ? "selected" : ""}>${i + 1} шт.</option>`).join("")}</select>`;
        lvl = `<div class="crl">${arr.map(one).join("")}</div>`;
      } else inl = one(arr[0], 0);
    }
    return `<div class="crow${has ? " on" : ""}${exp ? " mine" : ""}${low || lowNo ? " low" : ""}${id === st.id ? " cur" : ""}">
      <span class="cri">${gimg("bld", id, "ct-img") || icon("castle")}</span>
      <span class="crn"><b>${esc(b.n)}</b><small>${notes.join(" ")}</small></span>
      <span class="crs">${exp ? `<button type="button" class="cra" data-auto="${id}" title="Вернуть «авто»" aria-label="Вернуть «авто»">${icon("back")}</button>` : ""}
        ${inl}<label class="csw"><input type="checkbox" data-has="${id}" ${has ? "checked" : ""}><span class="tg" aria-hidden="true"></span><span class="csl">${has ? "есть" : "нет"}</span></label></span>
      ${lvl}</div>`;
  }
  function drawCity() {
    const mine = PLAN.city(), need = PLAN.cityNeed(), castle = PLAN.cityLevels()[CASTLE] || 0;
    const known = Object.keys(mine).length;
    city.innerHTML = `<div class="bhead"><h2>${icon("castle")}Мой город</h2>
        <span class="hint">Отметьте, какие здания у вас есть и какого они уровня. Что не трогали — «авто»: минимум, который требует игра.</span></div>
      <div class="quick cq">
        <button type="button" class="btn s" data-cq="like" ${castle ? "" : "disabled"}>${icon("castle")}Все здания как Дворец${castle ? ` (${esc(lvName(CASTLE, castle))})` : ""}</button>
        <button type="button" class="btn ghost s" data-cq="auto" ${known ? "" : "disabled"}>${icon("back")}Всё на «авто»</button>
        <span class="mutedc">указано ${known} из ${DATA.buildings.length}${castle ? "" : " · начните с уровня Дворца"}</span></div>
      <div class="quick cq">
        <button type="button" class="btn ghost s" data-cq="share" ${known ? "" : "disabled"}>${icon("arrow")}Поделиться городом</button>
        <button type="button" class="btn ghost s" data-cq="load">${icon("down")}Загрузить по ссылке или коду</button>
        ${store("shareBackup") ? `<button type="button" class="btn ghost s" data-cq="undo">${icon("back")}Вернуть мой город</button>` : ""}
        <span class="mutedc">в ссылке — уровни, исследования, план, VIP и бонусы</span></div>
      ${bGroups(DATA.buildings).map(([t, bs]) => `<h3 class="cgh">${esc(t)}</h3>
        <div class="cgrid">${bs.map(b => cityRow(b, mine, need, castle)).join("")}</div>`).join("")}`;
  }
  city.addEventListener("change", e => {
    const t = e.target, id = t.dataset.has || t.dataset.lv || t.dataset.cnt;
    if (!id) return;
    const b = B[id], arr = PLAN.copiesOf(id).arr.slice();
    if (t.dataset.has) {
      if (!t.checked) PLAN.setCopies(id, []);
      else {
        const castle = PLAN.cityLevels()[CASTLE] || 0;
        const v = Math.min(PLAN.maxLv(b), Math.max(1, PLAN.cityNeed()[id] || 0));
        PLAN.setCopies(id, Array(multi(b) ? Math.max(1, PLAN.copiesAt(b, castle)) : 1).fill(v));
      }
    } else if (t.dataset.cnt) {
      const n = +t.value, next = arr.slice(0, n);
      while (next.length < n) next.push(next[next.length - 1] || 1);
      PLAN.setCopies(id, next);
    } else {
      arr[+t.dataset.copy] = +t.value;
      PLAN.setCopies(id, arr);
    }
    cityChanged();
  });
  city.addEventListener("click", e => {
    const a = e.target.closest("[data-auto]"), q = e.target.closest("[data-cq]");
    if (a) { PLAN.setCopies(a.dataset.auto, null); cityChanged(); }
    if (!q) return;
    if (["share", "load", "undo"].includes(q.dataset.cq)) { SHARE.action(q.dataset.cq); return; }
    const known = Object.keys(PLAN.city()).length;
    if (q.dataset.cq === "auto") {
      if (!confirm("Сбросить все здания на «авто»?")) return;
      store("city", {});
    } else if (!likeCastle()) return;
    cityChanged();
  });
  // все здания — как Дворец: что уже открыто, того же уровня (не выше своего максимума), копий — сколько можно
  function likeCastle() {
    const castle = PLAN.cityLevels()[CASTLE] || 0, known = Object.keys(PLAN.city()).length;
    if (!castle || (known > 1 && !confirm(`Поставить всем зданиям уровень Дворца (${lvName(CASTLE, castle)})? Указанные уровни заменятся.`))) return false;
    const c = {};
    for (const b of DATA.buildings) {
      const id = String(b.id), max = PLAN.maxLv(b);
      if (id === CASTLE) c[id] = [castle];
      else if (castleUnlock(b) > castle) c[id] = [];
      else c[id] = Array(multi(b) ? Math.max(1, PLAN.copiesAt(b, castle)) : 1).fill(b.aux ? max : Math.min(castle, max));
    }
    store("city", c);
    return true;
  }

  // --- мой план: несколько целей сразу ---
  function planList() { return store("bplan") || []; }
  function addToPlan() {
    const l = planList().filter(x => x.id !== st.id);
    l.push({ id: st.id, to: st.to, n: multi(B[st.id]) ? st.n || 1 : 1 });
    store("bplan", l);
    drawPlan(); draw();
    planSec.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function drawPlan() {
    const l = planList().filter(x => B[x.id]);
    planSec.hidden = !l.length;
    if (!l.length) { planSec.innerHTML = ""; return; }
    const c = BONUS.calc(), targets = {}, copies = {};
    for (const x of l) {
      targets[x.id] = Math.max(targets[x.id] || 0, x.to);
      if (x.n > 1) copies[x.id] = Math.max(copies[x.id] || 0, x.n);
    }
    const plan = PLAN.buildPlan(targets, null, copies), ids = new Set(l.map(x => x.id));
    const sideSteps = plan.steps.filter(s => !ids.has(s.id)).sort((x, y) => (y.to - y.from) - (x.to - x.from));
    const tot = PLAN.sum(plan.steps, BCOLS, lvOf, BONUS, c);
    const span = st.q > 1 && tot.n ? PLAN.schedule(plan.steps, BCOLS, t => BONUS.levelTime(t, c), st.q) : 0;
    planSec.innerHTML = `<div class="bhead"><h2>${icon("star")}Мой план стройки</h2>
        <span class="hint">Несколько целей сразу. Общие попутные здания считаются один раз.</span></div>
      <div class="ptargets">${l.map(x => {
        const b = B[x.id], from = plan.cur[x.id] || 0, sum = PLAN.sum(plan.steps.filter(s => s.id === x.id), BCOLS, lvOf, BONUS, c);
        return `<div class="ptg"><span class="pi">${gimg("bld", x.id, "pr-img") || icon("castle")}</span>
          <span class="pr-n">${esc(b.n)}${x.n > 1 ? ` <span class="mutedc">×${x.n}</span>` : ""}
            <small>${from >= x.to && !sum.n ? "готово" : `${esc(from ? lvName(x.id, from) : "нет")} → ${esc(lvName(x.id, x.to))} · ${fmtHuman(sum.fast)}`}</small></span>
          <span class="pact"><button type="button" class="btn ghost s" data-pedit="${x.id}">Открыть</button>
            <button type="button" class="btn ghost s" data-pdel="${x.id}" aria-label="Убрать из плана">✕</button></span></div>`;
      }).join("")}</div>
      ${!tot.n ? doneCard("Все цели плана уже достигнуты.") : `
      ${totalStats(tot, c, undefined, "", span ? queueStat(span, st.q) : "")}
      ${sideSteps.length ? `<details class="more"><summary>Попутные здания (${sideSteps.length})</summary>
        <div class="plist">${sideSteps.map(s => stepRow("build", s, PLAN.sum([s], BCOLS, lvOf, BONUS, c))).join("")}</div></details>` : ""}
      ${actions(tot.cost, tot.fast, "build", `<button class="btn s" data-act="score">${icon("crown")}Очки событий</button>`)}`}
      <div class="gall"><button type="button" class="btn ghost s" data-pclear>${icon("back")}Очистить план</button></div>`;
    planSec.onclick = e => {
      const a = e.target.closest("[data-act]"), g = e.target.closest("[data-go]");
      const ed = e.target.closest("[data-pedit]"), del = e.target.closest("[data-pdel]");
      if (a && a.dataset.act === "res") CALC.go("res", { cost: tot.cost });
      if (a && a.dataset.act === "speed") CALC.go("speed", { sec: Math.ceil(tot.fast), kind: "build" });
      if (a && a.dataset.act === "score") toScore(tot, "build");
      if (del) { store("bplan", planList().filter(x => x.id !== del.dataset.pdel)); drawPlan(); draw(); }
      if (e.target.closest("[data-pclear]")) { store("bplan", []); drawPlan(); draw(); }
      if (ed || g) {
        const x = ed && planList().find(p => p.id === ed.dataset.pedit);
        if (x) pick(x.id, undefined, x.to, x.n); else pick(g.dataset.go, +g.dataset.from, +g.dataset.to);
        $("#page-calc").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
  }

  // --- итог по выбранному зданию ---
  function draw() {
    store("build", st);
    const b = B[st.id], c = BONUS.calc();
    const n = multi(b) ? st.n || 1 : 1;
    const plan = PLAN.buildPlan({ [st.id]: st.to }, { [st.id]: st.from }, n > 1 ? { [st.id]: n } : null);
    const mainSteps = plan.steps.filter(s => s.id === st.id);
    const mainStep = mainSteps.find(s => !s.copy) || mainSteps[0];
    const copySteps = mainSteps.filter(s => s.copy);
    const sideSteps = plan.steps.filter(s => s.id !== st.id).sort((x, y) => (y.to - y.from) - (x.to - x.from));
    const main = PLAN.sum(mainSteps, BCOLS, lvOf, BONUS, c);
    const side = st.side ? sideSteps.map(s => ({ s, sum: PLAN.sum([s], BCOLS, lvOf, BONUS, c) })) : [];
    const tot = PLAN.merge(main, ...side.map(x => x.sum));
    const rows = mainStep ? mainStep.rows : [];
    const span = st.q > 1 && tot.n ? PLAN.schedule([...mainSteps, ...side.map(x => x.s)], BCOLS, t => BONUS.levelTime(t, c), st.q) : 0;
    const inPlan = planList().some(x => x.id === st.id);
    $("#bSum").innerHTML = BONUS.summary(c) + citySummary();
    const lv = k => (k ? lvName(st.id, k) : "нет");
    out.innerHTML = `
      <div class="ohead">${gimg("bld", b.id, "hd")}<div><h2>${esc(b.n)}</h2>
        <div class="olv"><b>${esc(lv(st.from))}</b>${icon("arrow")}<b>${esc(lv(st.to))}</b>${n > 1 ? `<span class="tag">×${n} шт.</span>` : ""}<span class="mutedc">· ${main.n} ${plural(main.n, "уровень", "уровня", "уровней")}</span></div></div></div>
      ${!main.n ? doneCard("Цель уже достигнута — выберите уровень выше.") : `
      ${side.length ? `<div class="obadge">${icon("castle")}<span>Вместе с <b>${side.length}</b> ${plural(side.length, "попутным зданием", "попутными зданиями", "попутными зданиями")} — они уже в итоге</span></div>` : ""}
      ${totalStats(tot, c, side.length ? main.fast : undefined, "само здание", span ? queueStat(span, st.q) : "")}
      ${copySteps.length ? `<div class="plist"><h3>${icon("castle")}Остальные копии</h3>
        ${copySteps.map(s => stepRow("build", s, PLAN.sum([s], BCOLS, lvOf, BONUS, c))).join("")}</div>` : ""}
      ${side.length ? `<div class="plist"><h3>${icon("castle")}По пути улучшить</h3>
        ${(k => k ? `<div class="callout tip">${icon("info")}<div>Для ${k} ${plural(k, "здания", "зданий", "зданий")} уровень взят «авто» — минимум по требованиям игры.
          Отметьте свои уровни в «Моём городе», и итог станет точнее.
          <div class="quick"><button type="button" class="btn s" data-act="like">${icon("castle")}Все здания как Дворец</button>
            <button type="button" class="btn ghost s" data-act="city">Настроить по одному</button></div></div></div>` : "")(side.filter(x => !(x.s.id in PLAN.city())).length)}
        ${side.map(x => stepRow("build", x.s, x.sum)).join("")}
        ${st.q < 2 ? `<p class="hint ih">${icon("info")}<span>Время — сумма всех улучшений. Есть вторая очередь стройки — включите «две», и калькулятор посчитает срок.</span></p>` : ""}</div>` : ""}
      ${!st.side && sideSteps.length ? `<p class="callout warn">${icon("warn")}<span>По пути нужно улучшить ещё ${sideSteps.length} ${plural(sideSteps.length, "здание", "здания", "зданий")}. Включите «Попутные здания», чтобы добавить их в итог.</span></p>` : ""}
      <div><h3>Требования к цели</h3>${reqChips(reqsOf(rows, BCOLS.req), plan.cur, "build")}</div>`}
      ${actions(main.n ? tot.cost : {}, main.n ? tot.fast : 0, "build",
        `<button class="btn s${inPlan ? "" : " primary"}" data-act="plan">${icon("star")}${inPlan ? "Обновить в плане" : "Добавить в план"}</button>` +
        (main.n ? `<button class="btn s" data-act="score">${icon("crown")}Очки событий</button>` : ""))}
      ${main.n ? levelTable(rows, BCOLS, BONUS, c, k => k + (lv(k) !== String(k) ? `<br><small class="mutedc">${esc(lv(k))}</small>` : ""),
        l => l[BCOLS.req].map(([id, v]) => esc((DATA.meta.names[id] || id) + " " + lvName(id, v))).join(", ")) : ""}`;
    out.onclick = e => {
      const a = e.target.closest("[data-act]"), g = e.target.closest("[data-go]");
      if (a && a.dataset.act === "res") CALC.go("res", { cost: tot.cost });
      if (a && a.dataset.act === "speed") CALC.go("speed", { sec: Math.ceil(tot.fast), kind: "build" });
      if (a && a.dataset.act === "city") city.scrollIntoView({ behavior: "smooth", block: "start" });
      if (a && a.dataset.act === "plan") addToPlan();
      if (a && a.dataset.act === "score") toScore(tot, "build");
      if (a && a.dataset.act === "like" && likeCastle()) cityChanged();
      if (g && g.dataset.go !== st.id) { pick(g.dataset.go, +g.dataset.from, +g.dataset.to); $("#page-calc").scrollIntoView({ behavior: "smooth", block: "start" }); }
    };
    drawPlan();
  }
  $("#bSum").onclick = e => {
    const a = e.target.closest("[data-act]");
    if (a) (a.dataset.act === "city" ? city : $("#buildBonus")).scrollIntoView({ behavior: "smooth", block: "start" });
  };
  fillSel(); fillCopies(); fillLevels(); fillQ(); drawCity();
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
  if (st.mode === "one") st.tab = String(T[st.id].tab);
  const tabIds = tab => DATA.techs.filter(t => String(t.tab) === String(tab)).map(t => String(t.id));
  const lvOf = id => PLAN.tLevels(id);
  const findKey = t => `${t.n} — ${tabs[t.tab] || ""}`;
  const byKey = Object.fromEntries(DATA.techs.map(t => [findKey(t), String(t.id)]));

  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon("flask")}Что изучаем</h2>
      <label class="fl">Ветка<select id="tTab"></select></label>
      <div class="selrow"><span class="bti" id="tSelImg"></span>
        <label class="fl grow">Исследование<select id="tSel"></select></label></div>
      <input type="search" class="tfind" id="tFind" list="tFindList" placeholder="Найти по названию во всех ветках" autocomplete="off">
      <datalist id="tFindList">${DATA.techs.map(t => `<option value="${esc(findKey(t))}"></option>`).join("")}</datalist>
      <div class="stack" id="tOne">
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
  const out = $("#tOut"), fromSel = $("#tFrom"), toSel = $("#tTo");

  // --- выбор: ветка и исследование списками ---
  function fillSels() {
    const cur = PLAN.techLevels();
    $("#tTab").innerHTML = Object.entries(tabs).map(([tab, name]) => {
      const ids = tabIds(tab), done = ids.filter(id => (cur[id] || 0) >= PLAN.maxLv(T[id])).length;
      return `<option value="${tab}" ${tab === st.tab ? "selected" : ""}>${esc(name)} · изучено ${done} из ${ids.length}</option>`;
    }).join("");
    const groups = [];
    for (const t of DATA.techs.filter(x => String(x.tab) === st.tab)) {
      const g = t.sub ? subs[st.tab + "_" + t.sub] || "" : "";
      if (!groups.length || groups[groups.length - 1][0] !== g) groups.push([g, []]);
      groups[groups.length - 1][1].push(t);
    }
    const opt = t => { const id = String(t.id); return `<option value="${id}" ${st.mode === "one" && id === st.id ? "selected" : ""}>${esc(t.n)} · ${cur[id] || 0}/${PLAN.maxLv(t)}</option>`; };
    $("#tSel").innerHTML = `<option value="" ${st.mode === "tab" ? "selected" : ""}>Вся ветка — ${tabIds(st.tab).length} исследований</option>` +
      groups.map(([g, ts]) => g ? `<optgroup label="${esc(g)}">${ts.map(opt).join("")}</optgroup>` : ts.map(opt).join("")).join("");
    const first = DATA.techs.find(t => String(t.tab) === st.tab);
    $("#tSelImg").innerHTML = gimg("tech", st.mode === "one" ? st.id : first && first.id, "bt-img") || icon("flask");
  }
  function fillLevels() {
    const max = PLAN.maxLv(T[st.id]);
    st.from = Math.max(0, Math.min(st.from, max));
    st.to = Math.min(Math.max(st.to, Math.min(st.from + 1, max)), max);
    fromSel.innerHTML = levelOptions(max, st.from, 0);
    toSel.innerHTML = levelOptions(max, st.to, Math.min(st.from + 1, max));
  }
  function pickTech(id, from, to) {
    st.mode = "one"; st.id = String(id); st.tab = String(T[st.id].tab);
    st.from = from !== undefined ? from : PLAN.techLevels()[st.id] || 0;
    st.to = to !== undefined ? to : st.from + 1;
    fillLevels(); drawAll();
  }
  $("#tTab").onchange = e => { st.tab = e.target.value; st.mode = "tab"; drawAll(); };
  $("#tSel").onchange = e => { if (e.target.value) pickTech(e.target.value); else { st.mode = "tab"; drawAll(); } };
  $("#tFind").addEventListener("input", e => {
    const id = byKey[e.target.value];
    if (!id) return;
    e.target.value = ""; e.target.blur();
    pickTech(id);
  });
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
  $("#tSide").onchange = e => { st.side = e.target.checked; drawAll(); };

  // --- ветки ---
  function targetsOf(tab, cur, useTgt) {
    const o = {};
    for (const id of tabIds(tab)) {
      const max = PLAN.maxLv(T[id]), t = useTgt && st.tgt[id] !== undefined ? Math.min(st.tgt[id], max) : max;
      if (t > (cur[id] || 0)) o[id] = t;
    }
    return o;
  }

  // --- Академия ---
  function fillAcad() {
    const b = PLAN.B()[ACADEMY], mine = PLAN.city(), v = PLAN.cityLevels()[ACADEMY] || 0;
    const my = ACADEMY in mine ? (mine[ACADEMY].length ? Math.max(...mine[ACADEMY]) : 0) : -1;
    $("#tAcad").innerHTML = `<option value="">авто · ${esc(v ? lvName(ACADEMY, v) : "нет")}</option>` +
      levelOptions(PLAN.maxLv(b), my, 0, n => (n ? lvLabel(ACADEMY, n) : "нет"));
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
        <b>${esc(lvName(id, bn.short[id]))}</b><small>у вас ${esc(bn.city[id] ? lvName(id, bn.city[id]) : "нет")}</small></span>`).join("")}</div>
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
      if (a && a.dataset.act === "score") toScore(tot, "tech");
      if (bg) CALC.go("build", { build: { id: bg.dataset.bgo, from: +bg.dataset.from, to: +bg.dataset.to } });
      if (g) {
        pickTech(g.dataset.go, +g.dataset.from, +g.dataset.to);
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
      ${actions(tot.cost, tot.fast, "research", `<button class="btn s" data-act="score">${icon("crown")}Очки событий</button>`)}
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
      ${actions(tot.cost, tot.fast, "research", `<button class="btn s" data-act="score">${icon("crown")}Очки событий</button>`)}`}`;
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
    drawAll();
    $("#page-calc").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  function drawAll() {
    store("tech", st);
    const c = TBONUS.calc();
    const one = st.mode === "one";
    $("#tOne").hidden = !one;
    $("#tList").hidden = one;
    $("#tSum").innerHTML = TBONUS.summary(c);
    fillSels(); fillAcad();
    if (one) drawOne(c); else drawTab(c);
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
    </div>
    <section class="card stack" id="resProd">
      <div class="bhead"><h2>${icon("sprout")}Добыча зданий и когда накоплю</h2>
        <span class="hint">Уровни Ферм, Лесопилок и других зданий — из «Моего города».</span></div>
      <div class="row">
        <label class="f">Уровень VIP<select data-vip>${vipOptions(vipLv(), v => v.prod ? ` · +${v.prod}%` : "")}</select></label>
        <label class="f">Ещё бонус к добыче, %<input type="text" inputmode="decimal" data-px value="${esc(st.prodX || "")}" placeholder="0"></label>
      </div>
      <p class="hint ih">${icon("info")}<span>«Ещё бонус» — технологии «Экономики», герои, Владения. Итог видно в игре: здание → «Подробнее».</span></p>
      <div id="resProdOut"></div>
    </section>`;
    body.oninput = e => {
      const t = e.target;
      if (t.dataset.g) { st[t.dataset.g][t.dataset.k] = t.value; draw(); }
      if (t.matches("[data-vip]")) { store("vip", t.value === "" ? null : +t.value); draw(); }
      if (t.matches("[data-px]")) { st.prodX = t.value; draw(); }
    };
    body.onclick = e => {
      if (!e.target.closest("[data-act=city]")) return;
      CALC.go("build");
      setTimeout(() => { const c = $("#cityPanel"); if (c) c.scrollIntoView({ behavior: "smooth", block: "start" }); }, 150);
    };
    $("#resClearNeed").onclick = () => { st.need = {}; COST_KEYS.forEach(k => { $("#need_" + k).value = ""; }); draw(); };
    // добыча в час по ресурсам: все копии зданий из «Моего города», бонус VIP (кроме Эссенции) и «ещё бонус»
    function production() {
      const vip = vipInfo(vipLv()).prod, extra = parseFloat(String(st.prodX || "").replace(",", ".")) || 0, out = {};
      for (const b of DATA.buildings) {
        if (!b.pr) continue;
        const arr = PLAN.copiesOf(String(b.id)).arr.filter(lv => lv > 0);
        const o = out[b.prk] = out[b.prk] || { base: 0, cap: 0, list: [], bonus: (b.prk === "ess" ? 0 : vip) + extra };
        for (const lv of arr) { const r = b.pr[Math.min(lv, b.pr.length) - 1] || [0, 0]; o.base += r[0]; o.cap += r[1]; }
        o.list.push(`${esc(b.n)}${arr.length > 1 ? ` ×${arr.length}` : ""}${arr.length ? `: ${arr.join(", ")}` : " — нет"}`);
      }
      for (const o of Object.values(out)) o.rate = o.base * (1 + o.bonus / 100);
      return out;
    }
    function drawProd() {
      const P = production(), fmtWhen = new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      let anyNeed = false;
      const rows = COST_KEYS.filter(k => P[k]).map(k => {
        const p = P[k], have = parseAmount(st.have[k]) || 0, need = parseAmount(st.need[k]) || 0, miss = need - have;
        let when = "—";
        if (need) {
          anyNeed = true;
          if (miss <= 0) when = `<span class="okc">уже хватает</span>`;
          else if (p.rate > 0) { const sec = miss / p.rate * 3600; when = `<b>${fmtHuman(sec)}</b><small>${esc(fmtWhen.format(Date.now() + sec * 1000))}</small>`; }
          else when = `<span class="badc">нет добычи</span>`;
        }
        return `<tr><td class="t"><span class="u">${resIcon(k, "sm")}${esc(resName(k))}</span><small class="pb">${p.list.join("; ")}</small></td>
          <td>${p.rate ? fmtShort(p.rate) : "—"}${p.bonus && p.base ? `<small>+${+p.bonus.toFixed(2)}%</small>` : ""}</td><td class="hm">${p.rate ? fmtShort(p.rate * 24) : "—"}</td>
          <td class="hm">${p.cap ? fmtShort(p.cap) + `<small>≈ ${fmtHuman(p.cap / (p.base || 1) * 3600)}</small>` : "—"}</td><td class="when">${when}</td></tr>`;
      }).join("");
      $("#resProdOut").innerHTML = `<div class="tbl-wrap"><table class="prodt"><thead><tr><th class="l">Ресурс и здания</th><th>В час</th><th class="hm">В сутки</th><th class="hm">Вмещают до сбора</th><th>Когда накоплю</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
        <p class="hint ih">${icon("info")}<span>${anyNeed ? "«Когда накоплю» — только добычей зданий, без сбора на карте, наград и сундуков." : "Заполните «Есть» и «Нужно» выше — появится, через сколько накопится недостающее."}
          Здание перестаёт копить, когда заполнено, — забирайте вовремя.</span></p>
        <button type="button" class="btn ghost s" data-act="city" style="align-self:start">${icon("castle")}Уровни зданий — в «Моём городе»</button>`;
    }
    function draw() {
      store("res", st);
      drawProd();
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

// порядок и группы: на компьютере — плитки, на телефоне — один список
const CALC_GROUPS = [["Город", ["build", "tech", "train", "heal", "speed", "res"]], ["Ресурсы", ["gather", "stock", "shop", "boxes"]], ["Прокачка", ["grow", "talent", "refine"]],
  ["Бой", ["raid", "hunt", "tower", "season"]], ["Клан и события", ["week", "score", "mobil", "ally"]]];
function calcPic(id) { const t = CALC_TABS.find(x => x[0] === id) || CALC_TABS[0]; return (t[5] && tImg(t[5])) || icon(t[2]); }

PAGES.calc = {
  init() {
    const order = CALC_GROUPS.flatMap(g => g[1]), at = id => (order.includes(id) ? order.indexOf(id) : 99);
    CALC_TABS.sort((a, b) => at(a[0]) - at(b[0]));
    if (!CALC_VIEWS[CALC.tab]) CALC.tab = "build";
    pills($("#calcTabs"), CALC_TABS, CALC.tab, id => CALC.go(id));
    const name = id => (CALC_TABS.find(t => t[0] === id) || [])[1];
    const groups = CALC_GROUPS.map(([g, ids]) => `<optgroup label="${g}">${ids.filter(name).map(id => `<option value="${id}"${id === CALC.tab ? " selected" : ""}>${esc(name(id))}</option>`).join("")}</optgroup>`).join("");
    $("#calcPick").innerHTML = `<span class="pic">${calcPic(CALC.tab)}</span><label class="fl">Калькулятор<select>${groups}</select></label>`;
    $("#calcPick select").onchange = e => CALC.go(e.target.value);
    CALC.render();
  },
};
