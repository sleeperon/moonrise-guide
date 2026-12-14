/* Попутные постройки и исследования: что ещё нужно сделать по пути к цели.
   Профили «Мой город» (уровни зданий) и «Мои исследования» хранятся в браузере. Указывать всё не нужно:
   достаточно главного (например, уровня Дворца) — минимум остального выводится из требований игры. */
"use strict";

// столбцы уровня: здания [ур, время, ресурсы, предметы, требования, сила],
// исследования [ур, время, ресурсы, здания, сила, предметы, нужные исследования]
const BCOLS = { time: 1, cost: 2, items: 3, req: 4, power: 5 };
const TCOLS = { time: 1, cost: 2, breq: 3, power: 4, items: 5, req: 6 };
const ACADEMY = "403000";

const PLAN = {
  _b: null, _t: null,
  B() { return this._b || (this._b = Object.fromEntries(DATA.buildings.map(b => [String(b.id), b]))); },
  T() { return this._t || (this._t = Object.fromEntries(DATA.techs.map(t => [String(t.id), t]))); },
  bLevels(id) { const b = PLAN.B()[id]; return b ? b.lv : []; },
  tLevels(id) { const t = PLAN.T()[id]; return t ? t.lv : []; },
  maxLv(obj) { return obj ? obj.lv[obj.lv.length - 1][0] : 0; },

  /* Замыкание требований: seeds {id: ур.} → минимальные уровни всего, без чего эти уровни не открыть
     (сами seeds тоже входят). levelsOf(id) — уровни объекта, reqIdx — где в уровне требования того же вида. */
  closure(seeds, levelsOf, reqIdx) {
    const lvl = {}, done = {}, stack = [];
    const raise = (id, l) => { id = String(id); if ((lvl[id] || 0) < l) { lvl[id] = l; stack.push(id); } };
    for (const [id, l] of Object.entries(seeds)) if (+l > 0) raise(id, +l);
    while (stack.length) {
      const id = stack.pop();
      const l = lvl[id], from = done[id] || 0;
      if (l <= from) continue;
      done[id] = l;
      for (const row of levelsOf(id)) {
        if (row[0] > from && row[0] <= l) for (const [r, rl] of row[reqIdx] || []) raise(r, rl);
      }
    }
    return lvl;
  },

  /* ---------- Мой город ---------- */
  city() { return store("city") || {}; },               // только то, что указал пользователь
  setCity(id, lv) {
    const c = this.city();
    if (lv === null || lv === "" || lv === undefined) delete c[id]; else c[id] = +lv;
    store("city", c);
  },
  cityLevels(over) {                                    // указанное + минимум, без которого его не построить
    return this.closure(Object.assign({}, this.city(), over || {}), id => this.bLevels(id), BCOLS.req);
  },

  /* План стройки: targets {id: ур.} от текущих уровней города. force — уровни, которые считать текущими
     (выбранное «Сейчас» у главного здания). Возвращает шаги [{id, from, to, rows}] и уровни города. */
  buildPlan(targets, force) {
    const cur = this.cityLevels(force);
    Object.assign(cur, force || {});
    const need = this.closure(Object.assign({}, cur, targets), id => this.bLevels(id), BCOLS.req);
    Object.assign(need, targets);
    const steps = [];
    for (const [id, to] of Object.entries(need)) {
      const from = cur[id] || 0;
      if (to > from) steps.push({ id, from, to, rows: levelRange(this.bLevels(id), from, to) });
    }
    return { steps, cur };
  },

  /* ---------- Мои исследования ---------- */
  techLv() { return store("techLv") || {}; },
  setTech(id, lv) {
    const c = this.techLv();
    if (lv === null || lv === "" || lv === undefined || +lv <= 0) delete c[id]; else c[id] = +lv;
    store("techLv", c);
  },
  setTechMany(map) {
    const c = this.techLv();
    for (const [id, lv] of Object.entries(map)) { if (+lv > 0) c[id] = +lv; else delete c[id]; }
    store("techLv", c);
  },
  techLevels(over) {
    return this.closure(Object.assign({}, this.techLv(), over || {}), id => this.tLevels(id), TCOLS.req);
  },

  /* План исследований: targets {id: ур.}. Шаги — по всем исследованиям, которые придётся поднять
     (включая нужные по пути), и самые высокие требования к зданиям (Академия). */
  techPlan(targets, force) {
    const cur = this.techLevels(force);
    Object.assign(cur, force || {});
    const need = this.closure(Object.assign({}, cur, targets), id => this.tLevels(id), TCOLS.req);
    Object.assign(need, targets);
    const steps = [], bneed = {};
    for (const [id, to] of Object.entries(need)) {
      const from = cur[id] || 0;
      if (to <= from) continue;
      const rows = levelRange(this.tLevels(id), from, to);
      steps.push({ id, from, to, rows });
      for (const r of rows) for (const [b, l] of r[TCOLS.breq] || []) bneed[b] = Math.max(bneed[b] || 0, l);
    }
    return { steps, cur, bneed };
  },

  /* Сумма по шагам: время (с бонусом), ресурсы (со скидкой), предметы, сила. bon — makeBonus(), c — его calc(). */
  sum(steps, cols, levelsOf, bon, c) {
    const s = { n: 0, time: 0, fast: 0, free: 0, base: {}, cost: {}, items: {}, power: 0 };
    for (const st of steps) {
      for (const l of st.rows) {
        const t = l[cols.time] || 0, f = bon.levelTime(t, c);
        s.n++; s.time += t; s.fast += f; s.free += withBonus(t, c.speed) - f;
        addCost(s.base, l[cols.cost] || {});
        addCost(s.cost, bon.levelCost(l[cols.cost] || {}, c));
        for (const [id, n] of l[cols.items] || []) s.items[id] = (s.items[id] || 0) + n;
      }
      if (st.rows.length) {
        const prev = levelsOf(st.id).find(l => l[0] === st.from);
        s.power += (st.rows[st.rows.length - 1][cols.power] || 0) - (prev ? prev[cols.power] || 0 : 0);
      }
    }
    return s;
  },
  merge(...sums) {
    const o = { n: 0, time: 0, fast: 0, free: 0, base: {}, cost: {}, items: {}, power: 0 };
    for (const s of sums) {
      if (!s) continue;
      for (const k of ["n", "time", "fast", "free", "power"]) o[k] += s[k];
      addCost(o.base, s.base); addCost(o.cost, s.cost); addCost(o.items, s.items);
    }
    return o;
  },
};

/* ---------- общие куски интерфейса ---------- */
// «− [список] +» вокруг выбора уровня
function stepper(id) {
  return `<div class="stepper"><button type="button" class="sbtn" data-step="-1" data-for="${id}" aria-label="Меньше">−</button>
    <select id="${id}"></select><button type="button" class="sbtn" data-step="1" data-for="${id}" aria-label="Больше">+</button></div>`;
}
function wireSteppers(root) {
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-step]");
    if (!b) return;
    const sel = $("#" + b.dataset.for);
    const i = sel.selectedIndex + +b.dataset.step;
    if (i < 0 || i >= sel.options.length) return;
    sel.selectedIndex = i;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
// переключатель с подписью
function toggle(id, on, title, sub) {
  return `<label class="tgl"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span class="tg" aria-hidden="true"></span>
    <span class="tgt"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span></label>`;
}
// плитки ресурсов: со скидкой — «было … · −N%»
function costTiles(cost, base) {
  return COST_KEYS.filter(k => cost[k] || (base && base[k])).map(k => {
    const was = base && base[k], cut = was ? 1 - (cost[k] || 0) / was : 0;
    return stat(resName(k), fmtShort(cost[k]), cut >= 0.005 ? `было ${fmtShort(was)} · −${Math.round(cut * 100)}%` : fmt(cost[k]),
      "res-" + k, gimg("res", k) || k, "c-" + k);
  }).join("");
}
// плитки предметов: ихор, чертежи, гранулы
function itemTiles(items) {
  return Object.entries(items).filter(([, n]) => n > 0).map(([id, n]) =>
    stat(DATA.meta.itemNames[id] || "Предмет " + id, fmtShort(n), fmt(n), "item", gimg("item", id) || "gem", "c-gold")).join("");
}
// короткая строка ресурсов для списков: «🍖 1,2 млн · 🌲 800 тыс»
function costLine(cost, items) {
  const parts = COST_KEYS.filter(k => cost[k] >= 1).map(k => `<span class="cl">${resIcon(k, "ch")}${fmtShort(cost[k])}</span>`);
  for (const [id, n] of Object.entries(items || {})) if (n > 0) parts.push(`<span class="cl">${gimg("item", id, "ch")}${fmtShort(n)}</span>`);
  return parts.join("");
}
