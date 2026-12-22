/* Расчёт отряда (без интерфейса): складывает бонусы всех источников из data/squad.json и сравнивает отряды.
   Бонусы сложены так же, как в отчёте игры о бое: «Атака Юнитов» + «Атака своего рода» и т. д.
   Самой формулы боя в данных игры нет (бой считает сервер), поэтому сила отряда — оценка:
   удар = юниты × Атака × (1 + урон), стойкость = юниты × (Защита + ОЗ) × (1 + снижение урона),
   сила = корень из (удар × стойкость): во сколько раз больше сила, настолько больше таких же врагов по плечу. */
"use strict";

const SQ_T = [null, "Пехота", "Наездники", "Стрелки", "Транспорт"];           // наша нумерация родов войск
const SQ_BEATS = { 1: 3, 3: 2, 2: 1 };                                         // кто кого: пехота → стрелки → наездники → пехота
const SQ_ADV = 20;                                                             // урон по «своей» жертве, % (configarmys.damage)
const SQ_MAXROWS = 2;                                                          // сколько ещё видов войск можно добавить к главному

const SQ = {
  D() { return DATA.squad; },
  army(t, tier) { return DATA.armies.find(a => a.k === SQ_T[t] && a.t === tier); },
  tiers(t) { return DATA.armies.filter(a => a.k === SQ_T[t]).map(a => a.t).sort((a, b) => b - a); },

  /* ---------- снаряжение: группы одинаковых ячеек ---------- */
  // id → {kind: номер вида в таблице, n: название, cells: ячейки, mod: ключ таблицы Модификаций}
  groups() {
    if (this._groups) return this._groups;
    const C = this.D().cells, g = {};
    const add = (id, n, kind, f, mod, part) => {
      g[id] = { id, n, kind, mod, part, cells: C.filter(f), stars: Object.keys(this.D().seq[kind]).map(Number) };
    };
    add("gear", "Снаряжение", 1, c => c[0] === 1);
    add("gem1", "Самоцветы Пехоты", 4, c => c[0] === 4 && c[2] === 1, ["gem", "1"], 1);
    add("gem2", "Самоцветы Наездников", 4, c => c[0] === 4 && c[2] === 3, ["gem", "3"], 3);
    add("gem3", "Самоцветы Стрелков", 4, c => c[0] === 4 && c[2] === 2, ["gem", "2"], 2);
    add("ultra", "Ультрасамоцветы", 5, c => c[0] === 5, ["gem", "4"], 1);
    add("cry1", "Кристаллы Пехоты", 10, c => c[0] === 10 && c[2] === 1, ["cry", "1"], 1);
    add("cry2", "Кристаллы Наездников", 10, c => c[0] === 10 && c[2] === 3, ["cry", "3"], 3);
    add("cry3", "Кристаллы Стрелков", 10, c => c[0] === 10 && c[2] === 2, ["cry", "2"], 2);
    add("rune1", "Руны Завоевателя", 14, c => c[0] === 14 && c[2] === 1, ["rune", "1"], 1);
    add("rune2", "Руны Борца", 14, c => c[0] === 14 && c[2] === 2, ["rune", "2"], 2);
    add("rune3", "Руны Титана", 14, c => c[0] === 14 && c[2] === 3, ["rune", "3"], 3);
    return (this._groups = g);
  },
  lvMax(kind, s) { return (this.D().seq[kind][s] || []).length; },
  // настройка ячейки: своя или общая для группы
  cell(g, i) { const c = (g && g.c && g.c[i]) || g || {}; return { s: c.s || 0, l: c.l || 0, m: c.m || 0 }; },

  /* ---------- сложение ---------- */
  add(acc, st, mult = 1) { for (const k in st) acc[k] = (acc[k] || 0) + st[k] * mult; return acc; },
  cellStats(g, cell, c) {
    const acc = {};
    if (!c.s) return acc;
    const seq = this.D().seq[g.kind][c.s] || [];
    const v = seq[Math.min(seq.length, c.l || seq.length) - 1] || 0;
    cell[3].forEach((k, i) => { acc[k] = (acc[k] || 0) + (g.kind === 14 && i > 2 ? v / 2 : v); });
    if (g.mod && c.m && c.s >= 6) this.add(acc, this.D().mods[g.mod[0]][g.mod[1]][c.m][0]);
    return acc;
  },
  groupStats(S, id) {
    const g = this.groups()[id], st = S.eq[id], acc = {};
    if (st) g.cells.forEach((cell, i) => this.add(acc, this.cellStats(g, cell, this.cell(st, i))));
    return acc;
  },
  heroStats(id, f, home) {
    const h = this.D().heroes[id], acc = {};
    if (!h) return acc;
    const i = Math.min(f, h.f.length - 1);
    for (const [k, hm, v] of h.t) if (!!hm === !!home) acc[k] = (acc[k] || 0) + (v[i] || 0);
    return acc;
  },
  heroLines(id) { return (this.D().heroes[id] || {}).ln || []; },
  // nd — уровни узлов из калькулятора «Способности» {узел: ур.}; без них — по ступени dep
  abilityStats(id, dep, nd) {
    const acc = {};
    if (nd) {
      this.heroLines(id).forEach(l => { const N = (this.D().lines[l] || {}).nd || {}; for (const n in N) if (nd[n]) acc[N[n][0]] = (acc[N[n][0]] || 0) + N[n][1][Math.min(N[n][1].length, nd[n]) - 1]; });
      return acc;
    }
    if (dep) this.heroLines(id).forEach(l => { const x = this.D().lines[l]; if (x && x.lv[dep]) this.add(acc, x.lv[dep]); });
    return acc;
  },
  beast(id) { return this.D().beasts.find(b => b.id === id); },
  beastStats(b, troop) {
    const acc = {}, B = b && this.beast(b.id);
    if (!B) return acc;
    for (const [star, k, base, plus] of B.sk) if (k && b.s >= star) acc[k] = (acc[k] || 0) + base + plus * (b.s - star);
    if (b.s >= 7) {
      acc.M = (acc.M || 0) + (this.D().beastLv[B.c][b.lv || 0] || 0);
      if (b.g && B.g.length) this.add(acc, B.g[b.g - 1][1]);
    }
    return acc;
  },
  helperStats(h) {
    const acc = {}, B = h && this.beast(h.id);
    if (B && B.help && h.s >= 9 && B.help[1]) acc[B.help[1]] = B.help[2] + B.help[3] * (h.s - 9);
    return acc;
  },
  beastEffects(S) {
    const out = [], B = S.beast && this.beast(S.beast.id), H = S.help && this.beast(S.help.id);
    // «К Пехоте: …» — эффект только для пехоты, другим родам не показываем
    const mine = n => { const m = /^К (Пех|Наез|Стрел|Тран)/.exec(n || ""); return !m || { Пех: 1, Наез: 2, Стрел: 3, Тран: 4 }[m[1]] === S.t; };
    if (B) for (const [star, k, base, plus, n] of B.sk) if (!k && S.beast.s >= star && star >= 9 && mine(n)) out.push([B.n, n, base + plus * (S.beast.s - star)]);
    if (H && H.help && !H.help[1] && S.help.s >= 9) out.push([H.n + " (помощник)", H.help[4], H.help[2] + H.help[3] * (S.help.s - 9)]);
    return out;
  },
  charmStats(S) {
    const acc = {}, D = this.D(), c = S.charm || {};
    for (const s in c.n || {}) for (const k of ["a0", "d0", "h0"]) acc[k] = (acc[k] || 0) + (D.charmStar[s] || 0) * (+c.n[s] || 0);
    for (const h in c.ex || {}) {
      const [r, aw] = c.ex[h], e = D.charms[h];
      if (e && e.r[r]) for (const [lv, k, v] of e.r[r]) if (aw >= lv) acc[k] = (acc[k] || 0) + v;
    }
    return acc;
  },
  jadeStats(S) {
    const acc = {};
    for (const [j, cls, lv, n] of S.jade || []) {
      const J = this.D().jade[j];
      if (J && n) acc[J[2]] = (acc[J[2]] || 0) + J[3][cls][lv - 1] * n;
    }
    return acc;
  },
  refineStats(S) {
    const acc = {}, K = DATA.grow && DATA.grow.refine ? DATA.grow.refine.kinds : [];
    K.forEach((k, i) => {
      const lv = (S.ref || [])[i] || 0, v = (k[3][lv] || [0])[0];
      if (v) (k[0] === 5 ? ["m0", "r0"] : ["a0", "d0", "h0"]).forEach(x => { acc[x] = (acc[x] || 0) + v; });
    });
    return acc;
  },
  // списки с общим уровнем и своими значениями: {l: общий, c: {id: уровень}}
  lvOf(g, id) { return g && g.c && g.c[id] != null ? g.c[id] : (g && g.l) || 0; },
  gloryStats(S) {
    const acc = {};
    for (const [id, , keys, v] of this.D().glory) { const x = v[this.lvOf(S.glory, id)] || 0; if (x) keys.forEach(k => { acc[k] = (acc[k] || 0) + x; }); }
    return acc;
  },
  honorStats(S) {
    const acc = {};
    for (const [id, , k, from, v] of this.D().honor) { const l = this.lvOf(S.honor, id); if (l >= from) acc[k] = (acc[k] || 0) + v[Math.min(v.length - 1, l - from)]; }
    return acc;
  },
  saintStats(S) {
    const acc = {};
    for (const [id, , k, v] of this.D().saint) { const l = this.lvOf(S.saint, id); if (l) acc[k] = (acc[k] || 0) + v[Math.min(v.length, l) - 1]; }
    return acc;
  },
  // S.tech — точные уровни технологий {id: ур.}; без них — «изучено всё, что доступно на N ур.»
  acadStats(S) {
    if (S.tech) {
      const acc = {};
      for (const id in S.tech) for (const [k, v] of this.D().techs[id] || []) acc[k] = (acc[k] || 0) + v[Math.min(v.length, S.tech[id]) - 1];
      return acc;
    }
    const r = this.D().academy.filter(x => x[0] <= (S.acad || 0)).pop();
    return r ? Object.assign({}, r[1]) : {};
  },
  vipStats(S) { return Object.assign({}, this.D().vip[S.vip || 0]); },
  bondStats(S) { const acc = {}; this.D().bonds.forEach((b, i) => { const l = (S.bond || {})[i]; if (l) this.add(acc, b.lv[Math.min(l, b.lv.length) - 1][2]); }); return acc; },
  homeStats(S) { const acc = {}; for (const h in S.home || {}) this.add(acc, this.heroStats(h, S.home[h], true)); return acc; },
  manStats(S) {
    const m = S.man || {}, acc = {};
    for (const k of ["a", "d", "h", "m", "r"]) if (+m[k]) acc[k + "0"] = +m[k];
    for (const k of ["M", "R"]) if (+m[k]) acc[k] = +m[k];
    return acc;
  },
  // облики героев: бонус действует сразу после получения и на всех, даже если героя нет в марше
  skinStats(S) { const acc = {}; for (const [id, , , st] of this.D().skins || []) if ((S.skin || {})[id]) this.add(acc, st); return acc; },
  office(S) { const o = this.D().office[(S.office || 0) - 1]; return o ? o[1] : {}; },

  // все источники: [id, название, бонусы]
  parts(S) {
    const g = this.groups(), p = [];
    const add = (id, n, st) => { if (Object.values(st).some(v => v)) p.push([id, n, st]); };
    const her = {}, abl = {};
    (S.hero || []).forEach(h => { if (h) { this.add(her, this.heroStats(h.id, h.f, false)); this.add(abl, this.abilityStats(h.id, h.dep, h.nd)); } });
    add("hero", "Герои в марше", her);
    add("abil", "Способности героев", abl);
    add("beast", "Дух Зверя", this.add(this.beastStats(S.beast), this.helperStats(S.help)));
    add("gear", "Снаряжение", this.groupStats(S, "gear"));
    const gem = {}, cry = {}, rune = {};
    [1, 2, 3].forEach(i => { this.add(gem, this.groupStats(S, "gem" + i)); this.add(cry, this.groupStats(S, "cry" + i)); this.add(rune, this.groupStats(S, "rune" + i)); });
    add("gem", "Самоцветы", gem);
    add("ultra", "Ультрасамоцветы", this.groupStats(S, "ultra"));
    add("cry", "Кристаллы", cry);
    add("rune", "Руны", rune);
    add("jade", "Яшма", this.jadeStats(S));
    add("ref", "Мастерство", this.refineStats(S));
    add("charm", "Обереги", this.charmStats(S));
    add("home", "Герои Развития", this.homeStats(S));
    add("bond", "Связи героев", this.bondStats(S));
    add("skin", "Облики героев", this.skinStats(S));
    add("acad", "Академия", this.acadStats(S));
    add("saint", "Церковь", this.saintStats(S));
    add("glory", "Престиж", this.gloryStats(S));
    add("honor", "Сияние зданий", this.honorStats(S));
    add("trove", "Наследие Предков", this.add({}, this.D().trove, (S.trove || 0) / 100));
    add("ally", "Технологии Альянса", this.add({}, this.D().ally, (S.ally || 0) / 100));
    add("lord", "Навыки Владыки", this.add({}, this.D().lord, (S.lord || 0) / 100));
    add("vip", "VIP", this.vipStats(S));
    add("office", "Должность", this.office(S));
    add("man", "Реликвии и прочее", this.manStats(S));
    return p;
  },

  /* ---------- итог ---------- */
  calc(S) {
    const parts = this.parts(S), T = {};
    parts.forEach(([, , st]) => this.add(T, st));
    return this.sum(S, parts, T);
  },
  // T — сумма бонусов всех источников; отдельно от calc, чтобы быстро перебирать прибавки (js/stock.js)
  sum(S, parts, T) {
    const castle = this.D().march[Math.max(0, (S.castle || 1) - 1)] || 0;
    const march = Math.round(castle + (T.M || 0));
    const rally = Math.round((this.D().rally[Math.max(0, (S.hall || 1) - 1)] || 0) + (T.R || 0));
    const total = S.cnt > 0 ? S.cnt : march;
    const extra = (S.rows || []).map(r => ({ t: r.t, tier: r.tier, n: Math.round(total * (r.p || 0) / 100) })).filter(r => r.n > 0 && this.army(r.t, r.tier));
    const main = { t: S.t, tier: S.tier, n: Math.max(0, total - extra.reduce((s, r) => s + r.n, 0)) };
    const rows = [main, ...extra].map(r => {
      const u = this.army(r.t, r.tier) || this.army(r.t, this.tiers(r.t)[0]);
      const st = k => (T[k + 0] || 0) + (T[k + r.t] || 0);
      const fix = S.fix && S.fix.on ? S.fix : null;
      const b = k => (fix && fix[k] !== "" && fix[k] != null ? +fix[k] || 0 : st(k));
      const p = { a: b("a"), d: b("d"), h: b("h"), m: b("m"), r: b("r"), t: st("t"), x: T["x" + r.t] || 0, y: T["y" + r.t] || 0, l: st("l") };
      ["pa", "pd", "ph", "ca", "cd", "ch", "ga", "gd", "gh", "va", "vd", "vh"].forEach(k => { p[k] = st(k); });
      return { t: r.t, tier: r.tier, n: r.n, u, p };
    });
    return { S, parts, T, march, rally, total, rows };
  },

  // бьёт ли род a род b с преимуществом: треугольник, а Транспорт — жертва всех боевых родов
  beats(a, b) { return !!b && (SQ_BEATS[a] === b || (a !== 4 && b === 4)); },

  // удар и стойкость ряда против рода foe (0 — без преимущества) в условиях ctx
  // ctx: "" поле, "c" атака крепости, "g" оборона крепости, "v" Падшие и Квиллы
  hit(r, foe, ctx = "") {
    const adv = this.beats(r.t, foe);
    const A = r.p.a + (adv ? r.p.x : 0) + this.sit(r, "a", ctx);
    return r.u.atk * (1 + A / 100) * (1 + r.p.m / 100) * (adv ? 1 + SQ_ADV / 100 : 1);
  },
  hold(r, foe, ctx = "") {
    const adv = this.beats(r.t, foe);
    const d = r.p.d + (adv ? r.p.y : 0) + this.sit(r, "d", ctx), h = r.p.h + this.sit(r, "h", ctx);
    return (r.u.def * (1 + d / 100) + r.u.hp * (1 + h / 100)) * (1 + r.p.r / 100);
  },
  sit(r, k, ctx) {
    if (ctx === "c") return r.p["c" + k] + r.p["p" + k];
    if (ctx === "g") return r.p["g" + k];
    if (ctx === "v") return r.p["v" + k];
    return 0;
  },
  // сила отряда против состава соперника
  force(R, foes, ctx = "") {
    const N = foes ? foes.reduce((s, f) => s + f.n, 0) || 1 : 1;
    let hit = 0, hold = 0;
    for (const r of R.rows) {
      if (!foes) { hit += r.n * this.hit(r, 0, ctx); hold += r.n * this.hold(r, 0, ctx); continue; }
      for (const f of foes) { const w = f.n / N; hit += r.n * w * this.hit(r, f.t, ctx); hold += r.n * w * this.hold(r, f.t, ctx); }
    }
    return { hit, hold, f: Math.sqrt(hit * hold) };
  },
  // A против B: во сколько раз сильнее; where — "" поле, "c" A штурмует крепость, "g" A обороняет
  duel(A, B, where = "") {
    const back = where === "c" ? "g" : where === "g" ? "c" : "";
    const fa = this.force(A, B.rows, where), fb = this.force(B, A.rows, back);
    const k = fa.f / (fb.f || 1);
    return { k, A: fa, B: fb, left: k > 1 ? Math.sqrt(1 - 1 / (k * k)) : 0, lost: k < 1 ? Math.sqrt(1 - k * k) : 0 };
  },
  // зеркальный соперник: та же прокачка и число юнитов, но другой род войск
  mirror(R, t) {
    const m = R.rows[0], tier = this.army(t, m.tier) ? m.tier : this.tiers(t)[0];
    return { rows: [{ t, tier, n: R.total, u: this.army(t, tier), p: m.p }] };
  },

  /* ---------- состояния ---------- */
  empty(t = 1) {
    return { v: 1, n: "Мой отряд", t, tier: 10, cnt: 0, rows: [], castle: 30, hall: 30, hero: [null, null, null, null, null], beast: null, help: null, eq: {},
      jade: [], ref: [0, 0, 0, 0, 0, 0], charm: { n: {}, ex: {} }, home: {}, bond: {}, skin: {}, acad: 0, saint: { l: 0, c: {} }, glory: { l: 0, c: {} },
      honor: { l: 0, c: {} }, trove: 0, ally: 0, lord: 0, vip: 0, office: 0, man: {}, fix: { on: false } };
  },
  // чужие (из ссылки) и старые данные: собираем отряд заново, берём только известные поля и числа в допустимых пределах
  norm(S) {
    const obj = x => (x && typeof x === "object" ? x : {}), arr = x => (Array.isArray(x) ? x : []), D = this.D(), G = this.groups();
    const num = (v, max, min = 0) => { v = Number(v); return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : min; };
    const int = (v, max, min) => Math.round(num(v, max, min));
    // {id: число} — только известные id и значения больше нуля
    const map = (x, ok, max) => { const o = {}; for (const k in obj(x)) if (ok(k)) { const v = int(x[k], typeof max === "function" ? max(k) : max); if (v) o[k] = v; } return o; };
    const troop = t => ([1, 2, 3, 4].includes(+t) ? +t : 1), tierOf = (t, x) => (this.army(t, +x) ? +x : this.tiers(t)[0]);
    S = obj(S);
    const o = this.empty(troop(S.t));
    if (S.n) o.n = String(S.n).slice(0, 40);
    if (S.tier !== undefined || !this.army(o.t, o.tier)) o.tier = tierOf(o.t, S.tier);
    o.cnt = int(S.cnt, 1e8);
    o.rows = arr(S.rows).slice(0, SQ_MAXROWS).map(obj).map(r => ({ t: troop(r.t), tier: tierOf(troop(r.t), r.tier), p: int(r.p, 100) }));
    o.castle = int(S.castle === undefined ? o.castle : S.castle, D.march.length, 1);
    o.hall = int(S.hall === undefined ? o.hall : S.hall, D.rally.length, 1);
    o.hero = [0, 1, 2, 3, 4].map(i => {
      const h = obj(arr(S.hero)[i]), H = D.heroes[h.id];
      if (!H) return null;
      const x = { id: +h.id, f: int(h.f, H.f.length - 1), dep: [2, 3, 4, 5].includes(+h.dep) ? +h.dep : 0 };
      if (h.nd) x.nd = map(h.nd, k => /^\d{1,9}$/.test(k), 99);
      return x;
    });
    const beast = (b, min) => { b = obj(b); if (!this.beast(+b.id)) return null; const s = int(b.s, 11, min); return { id: +b.id, s, lv: s < 7 ? 0 : int(b.lv, 100), g: s < 7 ? 0 : int(b.g, 4) }; };
    o.beast = beast(S.beast, 1); o.help = beast(S.help, 9);
    for (const id in G) {
      const g = obj(S.eq)[id];
      if (!g) continue;
      const cell = c => { c = obj(c); const st = G[id].stars.includes(+c.s) ? +c.s : 0; return { s: st, l: st ? int(c.l, this.lvMax(G[id].kind, st)) : 0, m: st >= 6 && G[id].mod ? int(c.m, 10) : 0 }; };
      o.eq[id] = cell(g);
      const own = {};
      G[id].cells.forEach((_, i) => { if (obj(g.c)[i]) own[i] = cell(g.c[i]); });
      if (Object.keys(own).length) o.eq[id].c = own;
    }
    o.jade = arr(S.jade).map(arr).filter(x => D.jade[x[0]]).map(x => [+x[0], int(x[1], 2), int(x[2], 10, 1), int(x[3], 2)]).filter(x => x[3]);
    const K = DATA.grow && DATA.grow.refine ? DATA.grow.refine.kinds : [];
    o.ref = o.ref.map((_, i) => int(arr(S.ref)[i], K[i] ? K[i][3].length - 1 : 40));
    const ch = obj(S.charm);
    o.charm.n = map(ch.n, k => ["4", "5", "6", "7"].includes(k), 200);
    for (const h in obj(ch.ex)) { const x = arr(ch.ex[h]), r = int(x[0], 5); if (D.charms[h] && r) o.charm.ex[h] = [r, [0, 2, 4, 6].includes(+x[1]) ? +x[1] : 0]; }
    for (const h in obj(S.home)) if (D.heroes[h]) o.home[h] = int(S.home[h], D.heroes[h].f.length - 1);
    o.skin = map(S.skin, k => (D.skins || []).some(x => String(x[0]) === k), 1);
    o.bond = map(S.bond, k => !!D.bonds[k], k => D.bonds[k].lv.length);
    for (const [k, max] of [["saint", 32], ["glory", 50], ["honor", 90]]) {
      const x = obj(S[k]), ids = new Set(D[k].map(r => String(r[0])));
      o[k].l = int(x.l, max);
      for (const id in obj(x.c)) if (ids.has(id)) o[k].c[id] = int(x.c[id], max);
    }
    o.acad = int(S.acad, 65);
    if (S.tech) o.tech = map(S.tech, k => !!D.techs[k], k => D.techs[k][0][1].length);
    for (const k of ["trove", "ally", "lord"]) o[k] = int(S[k], 100);
    o.vip = int(S.vip, D.vip.length - 1);
    o.office = int(S.office, D.office.length);
    for (const k of ["a", "d", "h", "m", "r", "M", "R"]) { const v = num(obj(S.man)[k], k < "a" ? 1e8 : 1e6); if (v) o.man[k] = v; }
    const fx = obj(S.fix);
    o.fix.on = !!fx.on;
    for (const k of ["a", "d", "h", "m", "r"]) if (fx[k] !== undefined && fx[k] !== null && fx[k] !== "") o.fix[k] = num(fx[k], 1e6);
    if ([1, 2, 3, 4].includes(S.lvl)) o.lvl = S.lvl;
    return o;
  },

  // ценность бонусов героя, Духа или связи для рода войск
  worth(st, t) {
    let v = 0;
    for (const k of ["a", "d", "h"]) v += (st[k + 0] || 0) + (st[k + t] || 0);
    for (const k of ["m", "r"]) v += 6 * ((st[k + 0] || 0) + (st[k + t] || 0));
    if (t === 4) v += 2 * (st.S || 0) + ((st.S1 || 0) + (st.S2 || 0) + (st.S3 || 0) + (st.S4 || 0)) / 2 + 2 * ((st.l0 || 0) + (st.l4 || 0));
    return v + (st.M || 0) / 400;
  },
  marchHeroes(t, cap) {
    const D = this.D().heroes, out = [];
    for (const id in D) {
      const h = D[id], top = this.heroStats(id, 99, false), w = this.worth(top, t);
      if (!w) continue;
      // «поколение» героя — его самый сильный талант на максимуме
      const peak = Math.max(...h.t.filter(x => !x[1]).map(x => x[2][x[2].length - 1]));
      if (cap && peak > cap) continue;
      out.push({ id: +id, w, peak, ab: this.worth(this.abilityStats(id, 5), t) });
    }
    return out.sort((a, b) => b.w + b.ab - a.w - a.ab);
  },
  homeHeroes(t) {
    const D = this.D().heroes, out = [];
    for (const id in D) { const st = this.heroStats(id, 99, true), w = this.worth(st, t) + (st.R || 0) / 4000; if (w) out.push({ id: +id, w, st }); }
    return out.sort((a, b) => b.w - a.w);
  },
  beastsFor(t) {
    return this.D().beasts.map(b => ({ b, w: this.worth(this.beastStats({ id: b.id, s: 11, lv: 100, g: 4 }), t) + (b.t2 === t ? 40 : 0), own: b.t === t || b.t2 === t }))
      .filter(x => (x.b.t === 0 || x.b.t === t)).sort((a, b) => b.w - a.w);
  },
  formIdx(id, star, aw) {
    const f = (this.D().heroes[id] || { f: [] }).f;
    let best = 0;
    f.forEach(([s, a], i) => { if (s < star || (s === star && a <= aw)) best = i; });
    return best;
  },
  jadeIdx(key, type) { return this.D().jade.findIndex(j => j[2] === key && j[1] === type); },

  // готовые отряды: 1 старт, 2 середина, 3 сильный, 4 максимум
  preset(level, t) {
    const P = {
      1: { n: "Старт", tier: 9, castle: 26, cap: 250, hf: [5, 2], dep: 0, beast: ["B", 4, 0, 0], gear: 4, gem: 3, ultra: 0, cry: 3, rune: 0, mod: 0, ref: [5, 2, 2, 0, 0, 0], charm: {}, exr: 0,
        acad: 25, ally: 40, lord: 60, trove: 2, saint: 10, glory: 5, honor: 0, vip: 8, jade: null, home: 0, hf2: null, bond: 0 },
      2: { n: "Середина", tier: 11, castle: 35, cap: 540, hf: [5, 5], dep: 3, beast: ["A", 7, 30, 1, 240], gear: 6, gem: 5, ultra: 5, cry: 5, rune: 5, mod: 0, ref: [15, 12, 12, 10, 4, 4], charm: { 5: 14 }, exr: 4, exw: 4, exn: 14,
        acad: 35, ally: 75, lord: 100, trove: 15, saint: 18, glory: 20, honor: 0, vip: 10, jade: [1, 5], home: 4, hf2: [5, 3], bond: 1 },
      3: { n: "Сильный", tier: 12, castle: 42, cap: 720, hf: [6, 5], dep: 4, beast: ["A", 9, 60, 3, 480], gear: 7, gem: 6, ultra: 6, cry: 7, rune: 6, mod: 3, ref: [24, 20, 22, 20, 14, 10], charm: { 5: 24, 6: 10 }, exr: 5, exw: 4, exn: 24,
        acad: 45, ally: 100, lord: 100, trove: 30, saint: 24, glory: 30, honor: 40, vip: 14, jade: [2, 5], home: 8, hf2: [5, 8], bond: 2 },
      4: { n: "Максимум", tier: 99, castle: 90, cap: 0, hf: [6, 8], dep: 5, beast: ["A", 11, 100, 4], gear: 9, gem: 9, ultra: 9, cry: 9, rune: 9, mod: 10, ref: [40, 40, 40, 40, 40, 30], charm: { 7: 64 }, exr: 5, exw: 6, exn: 99,
        acad: 65, ally: 100, lord: 100, trove: 100, saint: 32, glory: 50, honor: 90, vip: 20, jade: [2, 10], home: 99, hf2: [6, 8], bond: 3 },
    }[level];
    const S = this.empty(t), combat = t === 4 ? 1 : t, top = this.tiers(t)[0];
    S.n = P.n; S.lvl = level;
    S.tier = Math.min(P.tier, top); S.castle = P.castle; S.hall = P.castle;
    this.marchHeroes(t, P.cap).slice(0, 5).forEach((h, i) => { S.hero[i] = { id: h.id, f: this.formIdx(h.id, ...P.hf), dep: P.dep }; });
    const [cls, s, lv, g, cap] = P.beast;
    const B = this.beastsFor(t).filter(x => x.b.c === cls && (!cap || Math.max(...x.b.sk.filter(k => /^a/.test(k[1])).map(k => k[2] + k[3] * 10)) <= cap));
    if (B[0]) S.beast = { id: B[0].b.id, s, lv, g };
    if (level > 2 && B[1]) S.help = { id: B[1].b.id, s };
    const full = (kind, st, m) => st ? { s: st, l: this.lvMax(kind, st), m: st >= 6 ? m : 0 } : null;
    S.eq = { gear: full(1, P.gear, 0), ultra: full(5, P.ultra, P.mod) };
    [1, 2, 3].forEach(i => {
      const own = i === combat || level === 4;
      S.eq["gem" + i] = own ? full(4, P.gem, P.mod) : full(4, Math.max(2, P.gem - 2), 0);
      S.eq["cry" + i] = own ? full(10, P.cry, P.mod) : null;
      S.eq["rune" + i] = full(14, P.rune, P.mod);
    });
    S.ref = P.ref.slice();
    if (P.jade) S.jade = this.bestJade(t, ...P.jade, level);
    S.charm = { n: Object.assign({}, P.charm), ex: {} };
    if (P.exr) this.charmHeroes(t).slice(0, P.exn).forEach(x => { S.charm.ex[x.id] = [P.exr, P.exw]; });
    this.homeHeroes(t).slice(0, P.home).forEach(h => { S.home[h.id] = this.formIdx(h.id, ...(P.hf2 || [5, 0])); });
    if (P.bond) this.D().bonds.forEach((b, i) => { S.bond[i] = Math.min(P.bond, b.lv.length); });
    S.acad = P.acad; S.ally = P.ally; S.lord = P.lord; S.trove = P.trove; S.vip = P.vip;
    S.saint.l = P.saint; S.glory.l = P.glory; S.honor.l = P.honor;
    return S;
  },
  charmHeroes(t) {
    const out = [];
    for (const id in this.D().charms) {
      const st = {};
      for (const [, k, v] of this.D().charms[id].r[5] || []) st[k] = (st[k] || 0) + v;
      const w = this.worth(st, t) + (st.R || 0) / 4000;
      if (w) out.push({ id: +id, w, st });
    }
    return out.sort((a, b) => b.w - a.w);
  },
  // Яшма: по 2 одинаковые; 12 слотов Базовой (4★ и 6★), 6 Поддержки (5★), 6 Силы (7★)
  bestJade(t, cls, lv, level) {
    const base = (t === 4 ? [] : [["a" + t, 1], ["d" + t, 1], ["h" + t, 1]]).concat([["a0", 1], ["d0", 1], ["h0", 1]]);
    const list = base.concat([["M", 2], [t === 4 ? "l4" : "R", 2], [t === 4 ? "R" : "l" + t, 2]]).concat(level > 2 && t !== 4 ? [["m" + t, 3], ["r" + t, 3]] : []);
    return list.map(([k, ty]) => [this.jadeIdx(k, ty), cls, lv, 2]).filter(x => x[0] >= 0);
  },

  /* ---------- что усилить ---------- */
  // шаги улучшения: [id источника, подпись, изменение копии состояния]; null — уже максимум
  steps(S) {
    const g = this.groups(), own = S.t === 4 ? 1 : S.t, out = [];
    const copy = () => JSON.parse(JSON.stringify(S));
    const put = (id, label, fn) => { const c = copy(); if (fn(c) !== false) out.push({ id, label, S: c }); };
    const starUp = (c, gid) => {
      const G = g[gid], cur = c.eq[gid] || { s: 0, l: 0, m: 0 }, min = G.stars[0];
      const up = x => { const s = x.s ? x.s + 1 : min; if (s > 9) return false; x.s = s; x.l = this.lvMax(G.kind, s); return true; };
      let ok = up(cur);
      for (const i in cur.c || {}) ok = up(cur.c[i]) || ok;
      c.eq[gid] = cur;
      return ok;
    };
    const star = (S.eq.gear || {}).s || 0;
    const to = gid => { const G = g[gid], s = (S.eq[gid] || {}).s || 0; return s ? s + 1 : G.stars[0]; };
    put("gear", `Снаряжение до ${to("gear")}★`, c => starUp(c, "gear"));
    put("gem", `Самоцветы своего рода до ${to("gem" + own)}★`, c => starUp(c, "gem" + own));
    put("ultra", `Ультрасамоцветы до ${to("ultra")}★`, c => starUp(c, "ultra"));
    put("cry", `Кристаллы своего рода до ${to("cry" + own)}★`, c => starUp(c, "cry" + own));
    put("rune", `Руны до ${to("rune1")}★`, c => [1, 2, 3].map(i => starUp(c, "rune" + i)).some(Boolean));
    const mod = (ids, label, id) => put(id, label, c => {
      let ok = false;
      ids.forEach(gid => { const x = c.eq[gid]; if (x && x.s >= 6 && (x.m || 0) < 10) { x.m = (x.m || 0) + 1; ok = true; } });
      return ok;
    });
    mod(["gem" + own], "Модификация Самоцветов +1", "gem");
    mod(["ultra"], "Модификация Ультрасамоцветов +1", "ultra");
    mod(["cry" + own], "Модификация Кристаллов +1", "cry");
    mod(["rune1", "rune2", "rune3"], "Модификация Рун +1", "rune");
    const K = DATA.grow && DATA.grow.refine ? DATA.grow.refine.kinds : [];
    K.forEach((k, i) => put("ref", `${k[1]}: +5 уровней`, c => {
      const max = k[3].length - 1, lv = c.ref[i] || 0;
      if (lv >= max) return false;
      c.ref[i] = Math.min(max, lv + 5);
    }));
    put("hero", "Пробуждение +1 всем героям марша", c => { let ok = false; c.hero.forEach(h => { if (h && h.f < this.D().heroes[h.id].f.length - 1) { h.f++; ok = true; } }); return ok; });
    put("abil", "Способности: следующая ступень", c => {
      let ok = false;
      c.hero.forEach(h => {
        if (!h || !this.heroLines(h.id).length) return;
        if (h.nd) {   // свои узлы: первая ступень, которая даёт больше, чем уже изучено
          const now = this.worth(this.abilityStats(h.id, 0, h.nd), S.t), d = [2, 3, 4, 5].find(x => this.worth(this.abilityStats(h.id, x), S.t) > now + 1);
          if (d) { h.nd = this.nodesTo(h.id, d, h.nd); ok = true; }
        } else if ((h.dep || 0) < 5) { h.dep = h.dep ? h.dep + 1 : 2; ok = true; }
      });
      return ok;
    });
    put("beast", "Дух Зверя: +1★", c => { if (!c.beast || c.beast.s >= 11) return false; c.beast.s++; });
    put("beast", "Гены Духа: следующая ступень", c => { if (!c.beast || c.beast.s < 7 || (c.beast.g || 0) >= 4) return false; c.beast.g = (c.beast.g || 0) + 1; });
    const bestB = this.beastsFor(S.t)[0];
    if (S.beast && bestB && bestB.b.id !== S.beast.id) put("beast", `Сменить Духа на «${bestB.b.n}» той же звезды`, c => { c.beast.id = bestB.b.id; });
    put("charm", "Обереги: +10 штук 5★", c => {
      const n = Object.values(c.charm.n).reduce((s, x) => s + (+x || 0), 0);
      if (n >= 64) return false;
      c.charm.n[5] = (+c.charm.n[5] || 0) + Math.min(10, 64 - n);
    });
    put("charm", "Обереги: +1★ всем", c => {
      const n = c.charm.n, m = {};
      let ok = false;
      for (const s of [4, 5, 6, 7]) { const x = +n[s] || 0; if (!x) continue; const u = Math.min(7, s + 1); m[u] = (m[u] || 0) + x; if (u !== s) ok = true; }
      c.charm.n = m;
      return ok;
    });
    put("home", "Пробуждение +1 героям Развития", c => { let ok = false; for (const h in c.home) if (c.home[h] < this.D().heroes[h].f.length - 1) { c.home[h]++; ok = true; } return ok; });
    const lvl = (id, key, step, max, label) => put(id, label, c => {
      const x = c[key];
      let ok = false;
      if (x.l < max) { x.l = Math.min(max, (x.l || 0) + step); ok = true; }
      for (const i in x.c) if (x.c[i] < max) { x.c[i] = Math.min(max, x.c[i] + step); ok = true; }
      return ok;
    });
    lvl("saint", "saint", 2, 32, "Церковь: навыки Святой +2 ур.");
    lvl("glory", "glory", 5, 50, "Престиж зданий +5 ур.");
    if (S.castle >= 36) lvl("honor", "honor", 5, 90, "Сияние зданий +5 ур.");
    const now = this.worth(this.acadStats(S), S.t);
    const ac = this.D().academy.find(x => (S.tech ? this.worth(this.acadStats({ tech: this.techsTo(x[0], S.tech) }), S.t) > now + 5 : x[0] > (S.acad || 0)));
    if (ac) put("acad", `Технологии Академии до ${ac[0]}-го ур.`, c => { c.acad = Math.max(c.acad, ac[0]); if (c.tech) c.tech = this.techsTo(ac[0], c.tech); });
    put("jade", "Яшма: +1 уровень всей", c => { let ok = false; c.jade.forEach(x => { if (x[2] < 10) { x[2]++; ok = true; } }); return ok; });
    put("trove", "Наследие Предков: +5%", c => { if ((c.trove || 0) >= 100) return false; c.trove = Math.min(100, (c.trove || 0) + 5); });
    const nt = this.tiers(S.t)[0];
    if (S.tier < nt) put("army", `Войска Т${S.tier + 1}`, c => { c.tier++; });
    if (S.rows.length) put("army", "Убрать непрофильные войска из марша", c => { c.rows = []; });
    return out;
  },
  advice(S, R) {
    const base = this.force(R).f;
    if (!base) return [];
    return this.steps(S).map(x => {
      const gain = (this.force(this.calc(x.S)).f / base - 1) * 100, P = gain > 0.05 ? this.price(S, x.S) : null;
      return { id: x.id, label: x.label, S: x.S, gain, P, rate: P && P.pts && !P.open ? gain / (P.pts / 1e6) : 0 };   // прирост на 1 млн очков
    }).filter(x => x.gain > 0.05).sort((a, b) => b.gain - a.gain);
  },

  // уровень отряда 0–100: логарифмическая шкала от голых войск Т1 до максимума этого рода
  bounds(t) {
    this._b = this._b || {};
    if (this._b[t]) return this._b[t];
    const lo = this.empty(t); lo.tier = 1; lo.castle = 1;
    const f = S => this.force(this.calc(S));
    const p = [1, 2, 3, 4].map(l => f(this.preset(l, t)));
    return (this._b[t] = { lo: f(lo), p });
  },
  level(R) {
    const b = this.bounds(R.rows[0].t), f = this.force(R).f;
    if (!f) return { pct: 0, i: 0 };
    const sc = x => Math.log(x / b.lo.f) / Math.log(b.p[3].f / b.lo.f) * 100;
    const pct = Math.max(0, Math.min(100, sc(f)));
    const marks = b.p.map(x => sc(x.f));
    return { pct, marks, i: marks.filter(m => pct >= m - 1.5).length };
  },
};
