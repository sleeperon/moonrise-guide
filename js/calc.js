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
function reqList(reqs) {
  // берём максимум требуемого уровня по каждому зданию
  const best = {};
  for (const [id, lv] of reqs) best[id] = Math.max(best[id] || 0, lv);
  const names = DATA.meta.names;
  const ids = Object.keys(best);
  if (!ids.length) return '<span class="mutedc">нет</span>';
  return '<div class="chips">' + ids.map(id => {
    const s = lvName(id, best[id]);
    return `<span class="chip">${gimg("bld", id, "ch")}${esc(names[id] || id)} <b>${esc(s)}</b>${s === String(best[id]) ? " ур." : ""}</span>`;
  }).join("") + "</div>";
}
function itemList(items) {
  const sum = {};
  for (const [id, n] of items) sum[id] = (sum[id] || 0) + n;
  const ids = Object.keys(sum);
  if (!ids.length) return "";
  return '<div class="chips">' + ids.map(id =>
    `<span class="chip">${gimg("item", id, "ch")}${esc(DATA.meta.itemNames[id] || "Предмет " + id)} <b>×${fmt(sum[id])}</b></span>`).join("") + "</div>";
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

/* ---------- стройка и исследования (общий движок уровней) ---------- */
function levelCalc(body, cfg) {
  const st = Object.assign({ id: cfg.defaultId, from: cfg.from || 0, to: cfg.to || 1, bonus: 0 }, store(cfg.key) || {});
  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon(cfg.icon)}${esc(cfg.title)}</h2>
      <div id="${cfg.key}Pick"></div>
      <div class="row">
        <label class="f">Сейчас, ур.<select id="${cfg.key}From"></select></label>
        <label class="f">Цель, ур.<select id="${cfg.key}To"></select></label>
      </div>
      <p class="hint ih" id="${cfg.key}LvHint" hidden>${icon("info")}<span>36–40 — Сияние I–V, дальше — Энергилит: 5 этапов на уровень.</span></p>
      ${cfg.profile ? `<div id="${cfg.key}Sum"></div>` : `${bonusField(cfg.key + "Bonus", cfg.bonusLabel, st.bonus)}
      <p class="hint ih" title="Формула: время / (1 + бонус%)">${icon("info")}<span>Бонус — в игре: Профиль → Бонусы.</span></p>`}
    </div>
    <div class="card stack" id="${cfg.key}Out"></div>
  </div>
  ${cfg.profile ? `<section class="card bcard" id="${cfg.key}Bonus"></section>` : ""}`;
  const byId = Object.fromEntries(cfg.list.map(x => [String(x.id), x]));
  if (!byId[st.id]) st.id = String(cfg.list[0].id);
  const fromSel = $("#" + cfg.key + "From"), toSel = $("#" + cfg.key + "To"), bonus = cfg.profile ? null : $("#" + cfg.key + "Bonus");
  const lvl = n => cfg.lvName ? cfg.lvName(st.id, n) : String(n);
  const lvlLabel = n => { const s = lvl(n); return s === String(n) ? s : `${n} — ${s}`; };

  cfg.mountPicker($("#" + cfg.key + "Pick"), st.id, id => { st.id = id; st.from = 0; st.to = 1; fillLevels(); draw(); });

  function fillLevels() {
    const max = byId[st.id].lv[byId[st.id].lv.length - 1][0];
    st.from = Math.min(st.from, max - 1);
    st.to = Math.min(Math.max(st.to, st.from + 1), max);
    fromSel.innerHTML = levelOptions(max - 1, st.from, 0, lvlLabel);
    toSel.innerHTML = levelOptions(max, st.to, st.from + 1, lvlLabel);
    const hint = $("#" + cfg.key + "LvHint");
    if (hint) hint.hidden = !cfg.lvName || max <= 35;
  }
  fromSel.onchange = () => { st.from = +fromSel.value; if (st.to <= st.from) st.to = st.from + 1; fillLevels(); draw(); };
  toSel.onchange = () => { st.to = +toSel.value; draw(); };
  if (bonus) bonus.oninput = () => { st.bonus = parseFloat(bonus.value) || 0; draw(); };

  function draw() {
    store(cfg.key, st);
    const obj = byId[st.id];
    const lv = levelRange(obj.lv, st.from, st.to);
    const T = cfg.cols;
    // с профилем бонусов (стройка): скорость, бесплатное ускорение и снижение цены — по каждому уровню
    const c = cfg.profile ? BONUS.calc(BONUS.state()) : null;
    const lvTime = sec => (c ? BONUS.levelTime(sec, c) : withBonus(sec, st.bonus));
    const lvCost = cost => (c ? BONUS.levelCost(cost, c) : cost);
    const base = {}, cost = {}, reqs = [], items = [];
    let time = 0, power = 0, fast = 0, freeSaved = 0;
    for (const l of lv) {
      time += l[T.time]; fast += lvTime(l[T.time]);
      if (c) freeSaved += withBonus(l[T.time], c.speed) - lvTime(l[T.time]);
      addCost(base, l[T.cost]); addCost(cost, lvCost(l[T.cost]));
      reqs.push(...l[T.req]);
      if (T.items !== undefined) items.push(...l[T.items]);
    }
    if (c) $("#" + cfg.key + "Sum").innerHTML = BONUS.summary(c);
    // сила в данных — итоговая для уровня, прирост = цель − текущий
    const prev = obj.lv.find(l => l[0] === st.from);
    if (lv.length) power = (lv[lv.length - 1][T.power] || 0) - (prev ? prev[T.power] || 0 : 0);
    const out = $("#" + cfg.key + "Out");
    const cut = RES_KEYS.some(k => (base[k] || 0) - (cost[k] || 0) >= 1);
    out.innerHTML = `
      <div><h2>${gimg(cfg.gk, obj.id, "hd")}<span>${esc(obj.n)}: ${esc(lvl(st.from))} → ${esc(lvl(st.to))}</span></h2>
        ${obj.d ? `<p class="hint">${esc(obj.d)}</p>` : ""}</div>
      <div class="stats">
        ${stat(c ? "Итоговое время" : "Время с бонусом", fmtClock(fast), fmtHuman(fast) + (c ? ` · бонус +${c.speed}%` : ""), "big", "clock", "c-gold")}
        ${stat("Без бонусов", fmtClock(time), fmtHuman(time), "", "hourglass", "c-accent")}
        ${freeSaved >= 60 ? stat("Бесплатное ускорение", "−" + fmtHuman(freeSaved), `${+c.free} мин × ${lv.length} ур.`, "ok", "hourglass", "c-ok") : ""}
        ${power ? stat("Сила", "+" + fmtShort(power), fmt(power), "", "bolt", "c-gold") : ""}
        ${cut ? RES_KEYS.filter(k => base[k]).map(k => stat(resName(k), fmtShort(cost[k]),
          `было ${fmtShort(base[k])} · −${Math.round((1 - (cost[k] || 0) / base[k]) * 100)}%`, "res-" + k, gimg("res", k) || k, "c-" + k)).join("") : resStats(cost)}
      </div>
      ${items.length ? `<div><h3>Предметы</h3>${itemList(items)}</div>` : ""}
      <div><h3>Требования к цели</h3>${reqList(reqs)}</div>
      ${actions(cost, fast)}
      <details class="more"><summary>По уровням (${lv.length})</summary>
        <div class="tbl-wrap"><table><thead><tr><th>Ур.</th><th>Время</th><th>${c ? "Итог" : "С бонусом"}</th>
          ${RES_KEYS.map(k => `<th>${esc(resName(k))}</th>`).join("")}<th class="l">Требования</th></tr></thead><tbody>
          ${lv.map(l => `<tr><td>${l[0]}${lvl(l[0]) !== String(l[0]) ? `<br><small class="mutedc">${esc(lvl(l[0]))}</small>` : ""}</td><td>${fmtClock(l[T.time])}</td><td>${fmtClock(lvTime(l[T.time]))}</td>
            ${(lc => RES_KEYS.map(k => `<td>${l[T.cost][k] ? fmtShort(lc[k]) : "—"}</td>`).join(""))(lvCost(l[T.cost]))}
            <td class="l t">${l[T.req].map(([id, v]) => esc((DATA.meta.names[id] || id) + " " + lvName(id, v))).join(", ") || "—"}</td></tr>`).join("")}
        </tbody></table></div></details>`;
    wireActions(out, cost, fast, cfg.speedKind);
  }
  fillLevels();
  if (cfg.profile) {
    const sum = $("#" + cfg.key + "Sum"), panel = $("#" + cfg.key + "Bonus");
    sum.onclick = e => { if (e.target.closest("[data-act=bonus]")) panel.scrollIntoView({ behavior: "smooth", block: "start" }); };
    BONUS.panel(panel, () => draw());
  }
  draw();
}

const CALC_VIEWS = {
  build(body) {
    levelCalc(body, {
      key: "build", title: "Улучшение здания", icon: "hammer", gk: "bld", bonusLabel: "Бонус скорости строительства, %",
      list: DATA.buildings, defaultId: "400000", speedKind: "build", from: 20, to: 22, lvName, profile: !!DATA.bonus,
      cols: { time: 1, cost: 2, items: 3, req: 4, power: 5 },
      mountPicker(root, sel, onPick) {
        root.innerHTML = `<label class="f">Здание<select id="buildSel">${DATA.buildings.map(b =>
          `<option value="${b.id}" ${String(b.id) === String(sel) ? "selected" : ""}>${esc(b.n)} (макс. ${esc(lvLabel(b.id, b.lv[b.lv.length - 1][0]))})</option>`).join("")}</select></label>`;
        $("#buildSel").onchange = e => onPick(e.target.value);
      },
    });
  },

  tech(body) {
    const tabs = DATA.meta.techTabs;
    levelCalc(body, {
      key: "tech", title: "Исследование", icon: "flask", gk: "tech", bonusLabel: "Бонус скорости исследований, %",
      list: DATA.techs, defaultId: String(DATA.techs[0].id), speedKind: "research",
      cols: { time: 1, cost: 2, req: 3, power: 4 },
      mountPicker(root, sel, onPick) {
        const items = DATA.techs.map(t => ({ id: t.id, label: t.n, ic: gimg("tech", t.id, "pk"),
          note: (tabs[t.tab] || "") + " · " + t.lv.length + " ур.",
          search: norm(t.n + " " + (tabs[t.tab] || "") + " " + t.d) }));
        const cur = DATA.techs.find(t => String(t.id) === String(sel));
        root.innerHTML = `<label class="f" for="techSearch">Найти исследование (название, ветка, эффект)</label><div id="techPicker"></div>`;
        picker($("#techPicker"), { items, placeholder: cur ? cur.n : "Например: строительство", selected: sel, onPick });
        $("#techPicker input").id = "techSearch";
      },
    });
  },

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
    if (CALC.handoff) st.need = Object.fromEntries(RES_KEYS.map(k => [k, CALC.handoff.cost[k] ? String(Math.ceil(CALC.handoff.cost[k])) : ""]));
    body.innerHTML = `<div class="grid2">
      <div class="card stack">
        <h2>${icon("scales")}Хватит ли ресурсов</h2>
        <p class="hint ih">${icon("info")}<span>Пишите «1,5м», «250к». «Нужно» подставляют кнопки других калькуляторов.</span></p>
        <div class="tbl-wrap" style="background:transparent;border:0">
          <table><thead><tr><th>Ресурс</th><th>Есть</th><th>Нужно</th></tr></thead><tbody>
          ${RES_KEYS.map(k => `<tr><td class="t"><span class="u">${resIcon(k, "sm")}${esc(resName(k))}</span></td>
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
    $("#resClearNeed").onclick = () => { st.need = {}; RES_KEYS.forEach(k => { $("#need_" + k).value = ""; }); draw(); };
    function draw() {
      store("res", st);
      let bad = false, any = false, err = false;
      const rows = RES_KEYS.map(k => {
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
