/* Попутные постройки и исследования: что ещё нужно сделать по пути к цели.
   «Мой город» (какие здания есть, сколько копий, их уровни) и «Мои исследования» хранятся в браузере.
   Чего игрок не указал, то «авто»: минимум, без которого не построить указанное. Указанное всегда главнее. */
"use strict";

// столбцы уровня: здания [ур, время, ресурсы, предметы, требования, сила],
// исследования [ур, время, ресурсы, здания, сила, предметы, нужные исследования]
const BCOLS = { time: 1, cost: 2, items: 3, req: 4, power: 5 };
const TCOLS = { time: 1, cost: 2, breq: 3, power: 4, items: 5, req: 6 };
const ACADEMY = "403000", CASTLE = "400000", EMBASSY = "402000";

const PLAN = {
  _b: null, _t: null,
  B() { return this._b || (this._b = Object.fromEntries(DATA.buildings.map(b => [String(b.id), b]))); },
  T() { return this._t || (this._t = Object.fromEntries(DATA.techs.map(t => [String(t.id), t]))); },
  bLevels(id) { const b = PLAN.B()[id]; return b ? b.lv : []; },
  tLevels(id) { const t = PLAN.T()[id]; return t ? t.lv : []; },
  maxLv(obj) { return obj ? obj.lv[obj.lv.length - 1][0] : 0; },

  /* Замыкание требований: seeds {id: ур.} → уровни всего, без чего их не открыть. base — что уже есть:
     требования уже построенных уровней не проверяются (указанное игроком главнее). Уровень требования
     не выше максимума объекта (в данных «Таверна 14» при одном уровне Таверны). */
  closure(seeds, levelsOf, reqIdx, base) {
    const lvl = Object.assign({}, base || {}), done = Object.assign({}, base || {}), stack = [];
    const top = id => { const l = levelsOf(id); return l.length ? l[l.length - 1][0] : 0; };
    const raise = (id, l) => {
      id = String(id); l = Math.min(+l, top(id) || +l);
      if ((lvl[id] || 0) < l) { lvl[id] = l; stack.push(id); }
    };
    for (const [id, l] of Object.entries(seeds)) if (+l > 0) raise(id, l);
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

  /* ---------- Мой город ----------
     store("city") = {id: [ур. копии 1, ур. копии 2, …]}; [] — не построено; нет ключа — «авто».
     Старый формат {id: ур.} читается как одна копия. */
  city() {
    const raw = store("city") || {}, o = {};
    for (const [id, v] of Object.entries(raw)) o[id] = Array.isArray(v) ? v.map(Number).filter(x => x > 0) : (+v > 0 ? [+v] : []);
    return o;
  },
  setCopies(id, arr) {
    const c = store("city") || {};
    if (arr === null || arr === undefined) delete c[id]; else c[id] = arr.map(Number).filter(x => x > 0);
    store("city", c);
  },
  // «Сейчас» в калькуляторе — уровень самой высокой копии (0 — не построено, null — «авто»)
  setCity(id, lv) {
    if (lv === null || lv === "" || lv === undefined) return this.setCopies(id, null);
    if (!(+lv > 0)) return this.setCopies(id, []);
    const arr = this.copiesOf(id).arr.slice();
    if (!arr.length) arr.push(+lv);
    const top = arr.indexOf(Math.max(...arr));
    arr[top] = +lv;
    this.setCopies(id, arr.map(x => Math.min(x, +lv)));
  },
  citySeeds() {
    const seeds = {};
    for (const [id, arr] of Object.entries(this.city())) seeds[id] = arr.length ? Math.max(...arr) : 0;
    return seeds;
  },
  // сколько игра требует от каждого здания при указанных уровнях (без учёта самого указанного)
  cityNeed() { return this.closure(this.citySeeds(), id => this.bLevels(id), BCOLS.req); },
  // уровень здания для требований — самая высокая копия; указанное главнее «авто»
  cityLevels(over) {
    const seeds = this.citySeeds();
    const lv = this.closure(Object.assign({}, seeds, over || {}), id => this.bLevels(id), BCOLS.req);
    for (const [id, v] of Object.entries(seeds)) if (!(over && id in over)) lv[id] = v;
    return Object.assign(lv, over || {});
  },
  // сколько копий можно построить при таком уровне Дворца
  copiesAt(b, castle) {
    if (!b.am) return 1;
    let n = 0;
    for (const [base, amount] of b.am) if (castle >= base) n = amount;
    return n;
  },
  maxCopies(b) { return b.am ? b.am[b.am.length - 1][1] : 1; },
  unlockAt(b) { return b.am ? b.am[0][0] : 1; },
  // уровни копий здания: указанные или «авто» (все доступные копии на уровне «авто»)
  copiesOf(id) {
    const b = this.B()[id], mine = this.city();
    if (id in mine) return { arr: mine[id], auto: false };
    const lv = this.cityLevels(), v = lv[id] || 0;
    if (!v || !b) return { arr: [], auto: true };
    return { arr: Array(b.am && this.maxCopies(b) > 1 ? Math.max(1, this.copiesAt(b, lv[CASTLE] || 0)) : 1).fill(v), auto: true };
  },
  // уровень Дворца, с которого можно поставить n копий
  castleFor(b, n) {
    if (!b || !b.am) return 0;
    const a = b.am.find(x => x[1] >= n);
    return a ? a[0] : b.am[b.am.length - 1][0];
  },

  /* План стройки. targets {id: ур.}, force — уровни, которые считать текущими (выбранное «Сейчас»),
     copies {id: сколько копий довести до цели} — для Ферм, Лесопилок, Бараков и т. п.
     Копий больше, чем позволяет Дворец, — значит, сначала поднять Дворец. Требования у копий те же,
     что у первой, поэтому их проверяет только самая высокая копия.
     Возвращает шаги [{id, copy, from, to, rows}] и текущие уровни города. */
  buildPlan(targets, force, copies) {
    targets = Object.assign({}, targets);
    for (const [id, n] of Object.entries(copies || {})) {
      const c = this.castleFor(this.B()[id], n);
      if (n > 1 && c > (targets[CASTLE] || 0)) targets[CASTLE] = c;
    }
    const cur = this.cityLevels(force);
    const need = this.closure(targets, id => this.bLevels(id), BCOLS.req, cur);
    const steps = [];
    for (const [id, to] of Object.entries(need)) {
      const from = cur[id] || 0;
      if (to > from) steps.push({ id, copy: 0, from, to, rows: levelRange(this.bLevels(id), from, to) });
    }
    for (const [id, n] of Object.entries(copies || {})) {
      const to = targets[id];
      if (!(n > 1) || !to) continue;
      const arr = this.copiesOf(id).arr.slice().sort((a, b) => b - a);
      if (force && id in force) arr[0] = force[id];
      const rest = arr.slice(1).map(x => Math.min(x, arr[0] || 0)).sort((a, b) => b - a);
      for (let i = 1; i < n; i++) {
        const from = rest[i - 1] || 0;
        if (to > from) steps.push({ id, copy: i, from, to, rows: levelRange(this.bLevels(id), from, to) });
      }
    }
    return { steps, cur, need };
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
    const mine = this.techLv();
    const lv = this.closure(Object.assign({}, mine, over || {}), id => this.tLevels(id), TCOLS.req);
    for (const [id, v] of Object.entries(mine)) if (!(over && id in over)) lv[id] = v;   // указанное главнее
    return Object.assign(lv, over || {});
  },

  /* План исследований: targets {id: ур.}. Шаги — по всем исследованиям, которые придётся поднять
     (включая нужные по пути), и самые высокие требования к зданиям (Академия). */
  techPlan(targets, force) {
    const cur = this.techLevels(force);
    const need = this.closure(targets, id => this.tLevels(id), TCOLS.req, cur);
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
    const s = { n: 0, time: 0, fast: 0, free: 0, help: 0, base: {}, cost: {}, items: {}, power: 0 };
    for (const st of steps) {
      for (const l of st.rows) {
        const t = l[cols.time] || 0, tb = withBonus(t, c.speed), h = Math.min(tb, c.help || 0), f = bon.levelTime(t, c);
        s.n++; s.time += t; s.fast += f; s.help += h; s.free += tb - h - f;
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
    const o = { n: 0, time: 0, fast: 0, free: 0, help: 0, base: {}, cost: {}, items: {}, power: 0 };
    for (const s of sums) {
      if (!s) continue;
      for (const k of ["n", "time", "fast", "free", "help", "power"]) o[k] += s[k] || 0;
      addCost(o.base, s.base); addCost(o.cost, s.cost); addCost(o.items, s.items);
    }
    return o;
  },

  /* Срок стройки в несколько очередей. steps — [{id, copy, from, rows}]: уровни одной копии идут по порядку,
     уровень с требованием ждёт, пока нужное здание (копия 0) дорастёт. Порядок — по самой длинной цепочке. */
  schedule(steps, cols, dur, workers) {
    const by = new Map(), tasks = [];
    for (const s of steps) {
      for (const l of s.rows) {
        const key = `${s.id}#${s.copy || 0}:${l[0]}`;
        const deps = l[0] > s.from + 1 ? [`${s.id}#${s.copy || 0}:${l[0] - 1}`] : [];
        for (const [r, rl] of l[cols.req] || []) deps.push(`${r}#0:${rl}`);
        const t = { key, dur: dur(l[cols.time] || 0), deps, succ: [], left: 0, rank: 0 };
        by.set(key, t); tasks.push(t);
      }
    }
    for (const t of tasks) {
      t.deps = t.deps.filter(d => by.has(d) && d !== t.key);
      t.left = t.deps.length;
      for (const d of t.deps) by.get(d).succ.push(t);
    }
    const order = [], indeg = new Map(tasks.map(t => [t, t.left])), q = tasks.filter(t => !t.left);
    while (q.length) {
      const t = q.pop(); order.push(t);
      for (const s of t.succ) { indeg.set(s, indeg.get(s) - 1); if (!indeg.get(s)) q.push(s); }
    }
    for (let i = order.length - 1; i >= 0; i--) {
      const t = order[i];
      t.rank = t.dur + t.succ.reduce((m, s) => Math.max(m, s.rank), 0);
    }
    const ready = tasks.filter(t => !t.left), running = [];
    let now = 0, done = 0;
    while (done < tasks.length) {
      ready.sort((a, b) => b.rank - a.rank);
      while (running.length < workers && ready.length) { const t = ready.shift(); running.push({ t, end: now + t.dur }); }
      if (!running.length) break;
      running.sort((a, b) => a.end - b.end);
      const r = running.shift();
      now = r.end; done++;
      for (const s of r.t.succ) if (--s.left === 0) ready.push(s);
    }
    return now;
  },
};

/* ---------- общие куски интерфейса ---------- */
// «− [список] +» вокруг выбора уровня
function stepper(id, attrs) {
  return `<div class="stepper"><button type="button" class="sbtn" data-step="-1" data-for="${id}" aria-label="Меньше">−</button>
    <select id="${id}" ${attrs || ""}></select><button type="button" class="sbtn" data-step="1" data-for="${id}" aria-label="Больше">+</button></div>`;
}
function wireSteppers(root) {
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-step]");
    if (!b) return;
    const sel = document.getElementById(b.dataset.for);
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
// короткая строка ресурсов для списков
function costLine(cost, items) {
  const parts = COST_KEYS.filter(k => cost[k] >= 1).map(k => `<span class="cl">${resIcon(k, "ch")}${fmtShort(cost[k])}</span>`);
  for (const [id, n] of Object.entries(items || {})) if (n > 0) parts.push(`<span class="cl">${gimg("item", id, "ch")}${fmtShort(n)}</span>`);
  return parts.join("");
}
