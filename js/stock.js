/* «Потратить запас»: игрок вводит, что лежит в рюкзаке, сайт раскладывает это по шагам прокачки так, чтобы
   отряд со страницы «Отряд» вырос сильнее всего. Цены — из таблиц (data/squad.json, grow.json, techs.json).
   Подбор жадный: каждый раз берём шаг с лучшим приростом силы на долю потраченного запаса. Материалы разных
   видов вещей не пересекаются, поэтому этого хватает. Настройки — gaider.stock ({id предмета: шт.}). */
"use strict";

CALC_TABS.push(["stock", "Потратить запас", "scales", "Куда вложить материалы, чтобы стать сильнее", undefined, "Сундук с Материалами"]);

const STOCK_KIND = { 1: "Снаряжение", 4: "Самоцветы", 5: "Ультрасамоцветы", 10: "Кристаллы", 14: "Руны" };
const STOCK_UP = { 1: 1, 4: 2, 5: 3, 10: 4, 14: 5 };                             // последняя цифра Усилителей вида: 31240x, 31260x, 31270x
const STOCK_ORE = 512001, STOCK_SIGN = 513001, STOCK_PTS = 622000, STOCK_WH = [314001, 314002];

// предметы, которые раскладывает этот расчёт (для общего запаса)
function stockIds() {
  const S = DATA.squad.shard, ups = Object.values(STOCK_UP).flatMap(u => [312400, 312600, 312700].map(b => b + u));
  return [...new Set([...Object.values(S).flat().map(x => x[0]), ...ups, 321001, 322001, 323001, STOCK_ORE, STOCK_SIGN, ...STOCK_WH, ...[0, 1, 2, 3, 4, 5].map(c => STOCK_PTS + c)])];
}

const STOCK = {
  // запас игрока → валюты подбора: e1… — опыт вида, i<id> — предметы, t — секунды исследований, g — Дары Войны
  have(st) {
    const D = SQ.D(), o = {}, put = (k, v) => { if (v > 0) o[k] = (o[k] || 0) + v; }, known = new Set();
    for (const kind in D.shard) D.shard[kind].forEach(([id, v]) => { known.add(String(id)); put("e" + kind, (+st[id] || 0) * v); });
    for (const id in st) if (/^\d+$/.test(id) && !known.has(id)) put("i" + id, Math.floor(+st[id] || 0));
    put("t", ((+st.tr || 0) + (+st.tu || 0)) * 3600);
    put("g", +st.g || 0);
    return o;
  },

  solve(S0, have, speed) {
    const S = SQ.norm(S0), D = SQ.D(), G = SQ.groups(), R0 = SQ.calc(S), T = Object.assign({}, R0.T), left = Object.assign({}, have);
    // «Статы из отчёта»: отталкиваемся от них, прибавки считаем сверху
    if (S.fix.on) for (const k of ["a", "d", "h", "m", "r"]) if (S.fix[k] !== undefined) T[k + 0] = (T[k + 0] || 0) + S.fix[k] - R0.rows[0].p[k];
    const S1 = Object.assign({}, S, { fix: { on: false } });
    const force = add => SQ.force(SQ.sum(S1, null, add ? SQ.add(Object.assign({}, T), add) : T)).f;
    const diff = (a, b) => { const o = Object.assign({}, b); for (const k in a) o[k] = (o[k] || 0) - a[k]; return o; };
    const W = { cell: {}, ref: S.ref.slice(), glory: {}, nd: {}, charm: {}, saint: {}, tech: null }, used = {};
    const tracks = [];

    /* --- вещи: уровень, звезда, Модификация --- */
    for (const gid in G) {
      const g = G[gid], U = D.up[g.kind], e = "e" + g.kind;
      W.cell[gid] = g.cells.map((_, i) => { const c = SQ.cell(S.eq[gid], i); return { s: c.s, l: c.s ? c.l || SQ.lvMax(g.kind, c.s) : 0, m: c.m }; });
      g.cells.forEach((cell, i) => {
        const w = W.cell[gid][i];
        if (!w.s) return;
        tracks.push({ grp: gid, i, opts() {
          const out = [], max = SQ.lvMax(g.kind, w.s), base = SQ.cellStats(g, cell, w);
          const sum = (a, b) => { let n = 0; for (let l = a; l < b; l++) n += U.exp[l - 1] || 0; return n; };
          const go = (s, l, m, need, star) => out.push({ need, star, d: diff(base, SQ.cellStats(g, cell, { s, l, m })), put() { w.s = s; w.l = l; w.m = m; } });
          for (const n of [1, 2, 4]) if (w.l + n <= max) go(w.s, w.l + n, w.m, { [e]: sum(w.l, w.l + n) });
          const up = (U.star[w.s] || []);
          if (up.length && w.s < 9) {
            const top = SQ.lvMax(g.kind, w.s + 1), fill = sum(w.l, max);
            for (const n of [0, 2, 5]) if (max + n <= top) {
              const need = {}; if (fill + sum(max, max + n)) need[e] = fill + sum(max, max + n);
              up.forEach(([id, c]) => { need["i" + id] = c; });
              go(w.s + 1, max + n, w.m, need, !n);
            }
          }
          const M = g.mod && w.s >= 6 && D.mods[g.mod[0]][g.mod[1]][w.m + 1];
          if (M) go(w.s, w.l, w.m + 1, { ["i" + SQ_MOD[g.mod[0]]]: M[1] });
          return out;
        } });
      });
    }
    /* --- Мастерство: нужны звёзды вещей (у Престижа — уровни) --- */
    const K = DATA.grow && DATA.grow.refine ? DATA.grow.refine.kinds : [], cells = ids => ids.flatMap(x => W.cell[x]);
    const okRef = (kind, c) => {
      if (!c) return true;
      const list = { 1: () => cells(["gear"]).map(x => x.s), 2: () => cells(["gem1", "gem2", "gem3", "ultra"]).map(x => x.s), 3: () => cells(["cry1", "cry2", "cry3"]).map(x => x.s),
        4: () => cells(["rune1", "rune2", "rune3"]).map(x => x.s), 5: () => Object.values(W.glory) }[kind];
      return !list || list().filter(x => x >= c[2]).length >= c[1];
    };
    K.forEach((k, i) => tracks.push({ grp: "ref", i, cond: true, opts() {
      const lv = W.ref[i] || 0, a = k[3][lv], b = k[3][lv + 1];
      if (!b || !okRef(k[0], a[2])) return [];
      const d = {}; (k[0] === 5 ? ["m0", "r0"] : ["a0", "d0", "h0"]).forEach(x => { d[x] = b[0] - a[0]; });
      return [{ need: { ["i" + STOCK_ORE]: a[1] }, d, put() { W.ref[i] = lv + 1; } }];
    } }));
    /* --- Престиж зданий --- */
    D.glory.forEach(([id, , keys, v]) => {
      W.glory[id] = SQ.lvOf(S.glory, id);
      tracks.push({ grp: "glory", i: id, opts() {
        const lv = W.glory[id], c = (D.signs[id] || [])[lv];
        if (lv + 1 >= v.length || !c || S.castle < (D.gunl[id] || [])[lv + 1]) return [];
        const d = {}; keys.forEach(x => { d[x] = v[lv + 1] - v[lv]; });
        return [{ need: { ["i" + STOCK_SIGN]: c }, d, put() { W.glory[id] = lv + 1; } }];
      } });
    });
    /* --- Способности: ступень вместе с обязательными предшественницами --- */
    const TL = DATA.grow && DATA.grow.talent;
    S.hero.forEach((h, i) => {
      if (!h || !TL) return;
      const aw = D.heroes[h.id].f[h.f], color = (TL.heroes.find(x => x[0] === h.id) || [0, 0])[1];
      W.nd[i] = Object.assign({}, h.nd || SQ.nodesTo(h.id, h.dep || 0));
      if (aw[0] < 5) return;
      SQ.heroLines(h.id).forEach(line => {
        const nodes = talNodes(TL, line), by = Object.fromEntries(nodes.map(n => [n.id, n])), st = (D.lines[line] || {}).nd || {};
        nodes.filter(n => st[n.id]).forEach(n => tracks.push({ grp: "abil", i, ids: null, opts() {
          const cur = W.nd[i], out = [];
          this.ids = new Set([`${i}:${n.id}`]);
          for (const to of new Set([(cur[n.id] || 0) + 1, n.max])) {
            if (to > n.max || to <= (cur[n.id] || 0)) continue;
            const eff = talClosure(nodes, cur, { [n.id]: to }).eff, p = [0, 0], d = {}, ch = {};
            let ok = true;
            for (const x in eff) {
              const a = cur[x] || 0, b = eff[x], N = by[x];
              if (b <= a) continue;
              if (N.s > aw[1]) ok = false;
              const c = talCost(N, a, b); p[0] += c[0]; p[1] += c[1];
              if (st[x]) d[st[x][0]] = (d[st[x][0]] || 0) + st[x][1][b - 1] - (a ? st[x][1][a - 1] : 0);
              ch[x] = b; this.ids.add(`${i}:${x}`);
            }
            const need = {}; if (p[0]) need["i" + STOCK_PTS] = p[0]; if (p[1]) need["i" + (STOCK_PTS + color)] = p[1];
            if (ok) out.push({ need, d, ids: Object.keys(ch).map(x => `${i}:${x}`), put() { Object.assign(cur, ch); } });
          }
          return out;
        } }));
      });
    });
    /* --- обереги: считаем, что прокачаны до потолка своей звезды; у поднятых сейчас до потолка нужна ещё Стружка --- */
    const C = DATA.grow && DATA.grow.charm;
    if (C) for (const s of [4, 5, 6]) {
      W.charm[s] = { full: +S.charm.n[s] || 0, low: 0 };
      W.charm[s + 1] = W.charm[s + 1] || { full: +S.charm.n[s + 1] || 0, low: 0 };
      tracks.push({ grp: "charm", i: s, cond: true, opts() {
        const w = W.charm[s], n = {}, v = D.charmStar[s + 1] - D.charmStar[s];
        if (!w.full && !w.low) return [];
        C.stars[s - 4][2].forEach(([id, c]) => { n["i" + id] = c; });
        if (!w.full) n.echarm = C.tot[C.stars[s - 4][0] - 1] - C.tot[C.stars[s - 5][0] - 1];
        return [{ need: n, d: { a0: v, d0: v, h0: v }, star: true, put() { if (w.full) w.full--; else w.low--; W.charm[s + 1].low++; } }];
      } });
    }
    /* --- Церковь --- */
    D.saint.forEach(([id, , k, v]) => {
      W.saint[id] = SQ.lvOf(S.saint, id);
      tracks.push({ grp: "saint", i: id, opts() {
        const lv = W.saint[id], c = (D.gifts[id] || [])[lv];
        if (lv >= v.length || !c) return [];
        return [{ need: { g: c }, d: { [k]: v[lv] - (lv ? v[lv - 1] : 0) }, put() { W.saint[id] = lv + 1; } }];
      } });
    });
    /* --- Академия: технология вместе с попутными --- */
    const techCost = { res: {}, time: 0 };
    if (have.t && S.tech) {
      const own = PLAN.techLevels();
      W.tech = Object.assign({}, own);
      for (const id in S.tech) W.tech[id] = Math.max(W.tech[id] || 0, S.tech[id]);
      W.tech0 = Object.assign({}, W.tech);
      for (const id in D.techs) tracks.push({ grp: "acad", i: id, ids: null, opts() {
        this.ids = new Set([id]);
        const t = SQ.techBy(id), cur = W.tech, to = (cur[id] || 0) + 1;
        if (!t || to > t.lv.length) return [];
        const eff = PLAN.closure({ [id]: to }, x => PLAN.tLevels(x), TCOLS.req, cur), d = {}, res = {}, ch = {};
        let time = 0, ok = true;
        for (const x in eff) {
          const a = cur[x] || 0, b = eff[x];
          if (b <= a) continue;
          this.ids.add(x); ch[x] = b;
          for (const r of levelRange(PLAN.tLevels(x), a, b)) {
            if ((r[TCOLS.items] || []).length || (r[TCOLS.breq] || []).some(([bid, l]) => String(bid) === ACADEMY && S.acad && l > S.acad)) ok = false;
            time += r[TCOLS.time]; addCost(res, r[TCOLS.cost]);
          }
          for (const [k, v] of D.techs[x] || []) d[k] = (d[k] || 0) + v[b - 1] - (a ? v[a - 1] : 0);
        }
        time = withBonus(time, speed || 0);
        return ok && time ? [{ need: { t: time }, d, ids: Object.keys(ch), put() { Object.assign(cur, ch); addCost(techCost.res, res); techCost.time += time; } }] : [];
      } });
    }

    /* --- подбор: самый выгодный шаг из посильных, пока они есть --- */
    const f0 = force();
    let f = f0;
    const look = t => {
      t.best = null; t.score = 0;
      for (const o of t.opts()) {
        let part = 0, ok = true;
        for (const c in o.need) { if (!(left[c] >= o.need[c])) { ok = false; break; } part += o.need[c] / have[c]; }
        if (!ok || !part) continue;
        const gain = Math.log(force(o.d) / f), sc = gain / part;
        if (gain > 1e-9 && sc > t.score) { t.score = sc; t.best = o; }
      }
    };
    tracks.forEach(look);
    for (let n = 0; n < 6000; n++) {
      let a = null, b = 0;
      for (const t of tracks) if (t.best && (!a || t.score > a.score)) { if (a) b = Math.max(b, a.score); a = t; } else if (t.best) b = Math.max(b, t.score);
      if (!a) break;
      look(a);                                              // оценка могла устареть: запас и статы уже другие
      if (!a.best || a.score < b - 1e-12) continue;
      const o = a.best;
      for (const c in o.need) { left[c] -= o.need[c]; (used[a.grp] = used[a.grp] || {})[c] = (used[a.grp][c] || 0) + o.need[c]; }
      SQ.add(T, o.d); o.put(); f = force();
      look(a);
      for (const t of tracks) if (t !== a && (t.cond || (o.ids && t.ids && o.ids.some(x => t.ids.has(x))))) look(t);
    }

    /* --- чего чуть-чуть не хватило: новая звезда вещи или оберега --- */
    const near = {};
    tracks.forEach(t => {
      for (const o of t.opts().filter(x => x.star)) {
        const miss = {}; let part = 0, n = 0;
        for (const c in o.need) { const x = o.need[c] - (left[c] || 0); n++; if (x > 0) { miss[c] = x; part += x / o.need[c]; } }
        part /= n;
        if (part > 0 && part < .6 && Object.keys(o.need).some(c => left[c] > 0) && (!near[t.grp] || part < near[t.grp].part)) near[t.grp] = { grp: t.grp, i: t.i, part, miss, gain: (force(o.d) / f - 1) * 100 };
      }
    });

    /* --- новый отряд --- */
    const B = JSON.parse(JSON.stringify(S));
    delete B.lvl;
    for (const gid in W.cell) if (S.eq[gid]) { const c = W.cell[gid]; B.eq[gid] = Object.assign({}, c[0], { c: Object.fromEntries(c.map((x, i) => [i, Object.assign({}, x)])) }); }
    B.ref = W.ref;
    B.glory = { l: S.glory.l, c: W.glory };
    B.saint = { l: S.saint.l, c: W.saint };
    S.hero.forEach((h, i) => { if (h && used.abil && JSON.stringify(W.nd[i]) !== JSON.stringify(h.nd || SQ.nodesTo(h.id, h.dep || 0))) B.hero[i].nd = W.nd[i]; });
    if (C) for (const s in W.charm) { const n = W.charm[s].full + W.charm[s].low; if (n) B.charm.n[s] = n; else delete B.charm.n[s]; }
    if (W.tech) B.tech = Object.fromEntries(Object.keys(D.techs).filter(id => W.tech[id]).map(id => [id, W.tech[id]]));
    if (S.fix.on) for (const k of ["a", "d", "h", "m", "r"]) if (S.fix[k] !== undefined) B.fix[k] = Math.round(((T[k + 0] || 0) + (T[k + S.t] || 0)) * 10) / 10;
    return { S, B: SQ.norm(B), f0, f, left, used, near: Object.values(near).filter(x => x.gain >= .1).sort((a, b) => a.part - b.part).slice(0, 4), W, techCost };
  },
};

/* ---------- вид ---------- */
function stockName(id) { return itemName(id) || growName(id); }
// валюта подбора словами и картинкой: [img, название]
function stockCur(c) {
  if (c === "t") return [tImg("Ускорение") || icon("hourglass"), "Ускорения исследований"];
  if (c === "g") return [tImg("Дары Войны") || icon("heal"), "Дары Войны"];
  if (c[0] === "i") return [gimg("item", c.slice(1)) || icon("gem"), stockName(c.slice(1))];
  const k = c.slice(1), L = SQ.D().shard[k];
  return [gimg("item", L[L.length - 1][0]) || icon("star"), k === "charm" ? "Опыт Оберегов" : `Опыт: ${STOCK_KIND[k]}`];
}
function stockPct(v) { return v < .05 ? "меньше 0,1%" : `+${sqNum(v)}%`; }
function stockChip(c, n, pre) {
  const [img, name] = stockCur(c);
  return `<span class="sq-co" title="${esc(name)}">${img}${pre || ""}${c === "t" ? fmtHuman(n) : fmtShort(n)}</span>`;
}

function stockView(body) {
  if (!DATA.squad || !DATA.squad.shard) { body.innerHTML = `<p class="hint">Нет данных о прокачке — обновите страницу.</p>`; return; }
  const st = store("stock") || {}, D = SQ.D(), cur = store("squad");
  const S = SQ.norm(cur || SQP.first());
  const marks = ["", "1★", "2★", "3★", "4★", "5★"];
  const cell = (k, img, name, mark) => `<label class="st-i" title="${esc(name)}"><span class="st-im">${img}${mark ? `<i>${mark}</i>` : ""}</span><input type="number" inputmode="numeric" min="0" step="1" data-st="${k}" value="${esc(st[k] || "")}" placeholder="0" aria-label="${esc(name)}"></label>`;
  const item = (id, mark) => cell(id, gimg("item", id) || icon("gem"), stockName(id), mark);
  const ups = kind => [312400, 312600, 312700].map((b, i) => item(b + STOCK_UP[kind], ["", "ред.", "точ."][i])).join("");
  const colors = [...new Set(S.hero.filter(Boolean).map(h => ((DATA.grow.talent.heroes.find(x => x[0] === h.id) || [0, 0])[1])).filter(Boolean))].sort();
  const sect = [
    ...Object.keys(STOCK_KIND).map(k => ({ id: "k" + k, n: STOCK_KIND[k], img: sqCellImg({ 1: "gear", 4: "gem1", 5: "ultra", 10: "cry1", 14: "rune1" }[k], 0, 7),
      ids: [...D.shard[k].map(x => x[0]), ...[312400, 312600, 312700].map(b => b + STOCK_UP[k])], html: D.shard[k].map(([id], i) => item(id, D.shard[k].length > 1 ? marks[i + 1] : "")).join("") + ups(k) })),
    { id: "mod", n: "Модификаторы", img: gimg("item", 321001) || icon("gem"), ids: [321001, 322001, 323001], html: [321001, 322001, 323001].map(id => item(id)).join("") },
    { id: "ore", n: "Мастерство и Престиж", img: gimg("item", STOCK_ORE) || icon("star"), ids: [STOCK_ORE, STOCK_SIGN], html: item(STOCK_ORE) + item(STOCK_SIGN) },
    { id: "charm", n: "Обереги", img: gimg("item", STOCK_WH[0]) || icon("horseshoe"), ids: [...STOCK_WH, ...D.shard.charm.map(x => x[0])], html: STOCK_WH.map((id, i) => item(id, i ? "ред." : "")).join("") + D.shard.charm.map(([id], i) => item(id, marks[i + 1])).join("") },
    { id: "abil", n: "Способности", img: tImg("Очки Способностей") || icon("crown"), ids: [STOCK_PTS, ...colors.map(c => STOCK_PTS + c)], html: item(STOCK_PTS) + colors.map(c => item(STOCK_PTS + c, "элит.")).join("") },
    { id: "saint", n: "Церковь", img: tImg("Церковь и Святая") || icon("heal"), ids: ["g"], html: cell("g", tImg("Дары Войны") || icon("heal"), "Дары Войны") },
    { id: "acad", n: "Исследования", img: gimg("bld", ACADEMY) || icon("flask"), ids: ["tr", "tu"], html: cell("tr", tImg("Ускоритель Исследования") || icon("hourglass"), "Ускорители исследований, часов", "науки, ч") + cell("tu", tImg("Ускорение") || icon("hourglass"), "Общие ускорители, часов", "общие, ч"),
      note: S.tech ? "" : "Сайт не знает ваших исследований. Укажите их в расчёте «Исследования» и подставьте в «Отряд»." },
  ];
  const filled = s => s.ids.filter(x => +st[x] > 0).length;
  const first = !sect.some(filled);

  body.innerHTML = `<div id="stRoot"><div class="grid2">
    <div class="card stack">
      <h2>${icon("scales")}Что в рюкзаке</h2>
      <div class="sq-cells"><div class="sq-c own">${sqTroopImg(S.t)}<span><b>${esc(cur ? S.n : "Отряд «Старт»")}: ${SQ_T[S.t].toLowerCase()} Т${S.tier}</b><small>${cur ? "прокачку берём со страницы «Отряд»" : "соберите свой — совет станет точным"}</small></span>
        <div class="sq-ctl"><button type="button" class="btn ghost s" data-sta="squad">${cur ? "Изменить" : "Собрать"}</button></div></div></div>
      <div class="st-s">${sect.map((s, i) => `<details class="st-d" ${filled(s) || (first && !i) ? "open" : ""} data-sts="${s.id}"><summary><span class="st-si">${s.img}</span><b>${esc(s.n)}</b><em>${filled(s) || ""}</em></summary>
        <div class="st-g">${s.html}</div>${s.note ? `<p class="hint">${esc(s.note)} <button type="button" class="btn ghost s" data-sta="tech">Исследования</button></p>` : ""}</details>`).join("")}</div>
      ${bagNote()}
      <div class="row"><button type="button" class="btn ghost s" data-sta="clear">Очистить запас</button></div>
    </div>
    <div class="card stack" id="stOut"></div></div></div>`;
  const root = $("#stRoot");
  let res = null, timer = 0;

  const G = SQ.groups(), GEAR = i => SQ_GEAR_N[i];
  const span = a => { const x = Math.min(...a), y = Math.max(...a); return x === y ? `${x}` : `${x}–${y}`; };
  // строка итога по источнику: [картинка, название, что сделать, подробности]
  function lines(r) {
    const out = [], W = r.W, A = r.S;
    const part = (grp, img, n, todo, more) => out.push({ grp, img, n, todo, more });
    for (const gid in G) if (r.used[gid]) {
      const g = G[gid], rows = W.cell[gid].map((b, i) => { const c = SQ.cell(A.eq[gid], i); return { i, a: { s: c.s, l: c.l || SQ.lvMax(g.kind, c.s), m: c.m }, b }; }).filter(x => x.a.s && (x.a.s !== x.b.s || x.a.l !== x.b.l || x.a.m !== x.b.m));
      const nm = i => (gid === "gear" ? GEAR(i) : `№ ${i + 1}`), todo = [];
      const st = {}; rows.filter(x => x.b.s > x.a.s).forEach(x => { (st[x.b.s] = st[x.b.s] || []).push(x.i); });
      Object.keys(st).sort((a, b) => b - a).forEach(s => todo.push(gid === "gear" ? `до ${s}★: ${st[s].map(i => GEAR(i).toLowerCase()).join(", ")}` : `${st[s].length} шт. до ${s}★`));
      const lv = rows.filter(x => x.b.l > x.a.l), md = rows.filter(x => x.b.m > x.a.m);
      if (lv.length) todo.push(`уровни до ${span(lv.map(x => x.b.l))}${lv.length < g.cells.length ? ` (${lv.length} шт.)` : ""}`);
      if (md.length) todo.push(`Модификация до ${span(md.map(x => x.b.m))}${md.length < g.cells.length ? ` (${md.length} шт.)` : ""}`);
      const t = x => `${x.s}★ ур. ${x.l}${x.m ? ` М${x.m}` : ""}`;
      part(gid, sqCellImg(gid, 0, Math.max(...W.cell[gid].map(c => c.s))), g.n, todo.join("; "), rows.map(x => [nm(x.i), t(x.a), t(x.b)]));
    }
    if (r.used.ref) { const x = K().map((k, i) => [k[1].replace("Мастерство ", ""), A.ref[i] || 0, W.ref[i]]).filter(y => y[2] > y[1]); part("ref", gimg("item", STOCK_ORE) || icon("star"), "Мастерство", x.map(y => `${y[0]} до ${y[2]}`).join("; "), x); }
    if (r.used.glory) { const x = D.glory.map(([id, n]) => [n, SQ.lvOf(A.glory, id), W.glory[id]]).filter(y => y[2] > y[1]); part("glory", gimg("item", STOCK_SIGN) || icon("star"), "Престиж", x.map(y => `${y[0]} до ${y[2]}`).join("; "), x); }
    if (r.used.abil) {
      const x = [];
      A.hero.forEach((h, i) => { if (!h) return; const a = h.nd || SQ.nodesTo(h.id, h.dep || 0), hn = talHero(h.id).n; SQ.heroLines(h.id).forEach(l => talNodes(DATA.grow.talent, l).forEach(n => { if ((W.nd[i][n.id] || 0) > (a[n.id] || 0)) x.push([`${hn} · ${n.n}`, a[n.id] || 0, W.nd[i][n.id], hn]); })); });
      part("abil", tImg("Очки Способностей") || icon("crown"), "Способности", [...new Set(x.map(y => y[3]))].map(n => { const c = x.filter(y => y[3] === n).length; return `${n}: ${c} ${plural(c, "ступень", "ступени", "ступеней")}`; }).join("; "), x);
    }
    if (r.used.charm) { const x = [5, 6, 7].map(s => [`${s}★`, +A.charm.n[s] || 0, +r.B.charm.n[s] || 0]).filter(y => y[1] !== y[2]); part("charm", gimg("item", STOCK_WH[0]) || icon("horseshoe"), "Обереги", x.filter(y => y[2] > y[1]).map(y => `${y[0]} станет ${y[2]} шт.`).join("; "), x); }
    if (r.used.saint) { const x = D.saint.map(([id, n]) => [n, SQ.lvOf(A.saint, id), W.saint[id]]).filter(y => y[2] > y[1]); part("saint", tImg("Церковь и Святая") || icon("heal"), "Навыки Святой", x.map(y => `${y[0]} до ${y[2]}`).join("; "), x); }
    if (r.used.acad) { const x = Object.keys(W.tech).filter(id => W.tech[id] > (W.tech0[id] || 0)).map(id => [SQ.techBy(id).n, W.tech0[id] || 0, W.tech[id]]); part("acad", gimg("bld", ACADEMY) || icon("flask"), "Исследования", `${x.length} ${plural(x.length, "технология", "технологии", "технологий")}${x.length < 5 ? `: ${x.map(y => `${y[0]} до ${y[2]}`).join(", ")}` : ""}`, x); }
    // сколько дал каждый источник сам по себе
    const base = SQ.force(SQ.calc(A)).f;
    out.forEach(o => {
      const X = JSON.parse(JSON.stringify(A)), B = r.B;
      if (G[o.grp]) X.eq[o.grp] = B.eq[o.grp]; else if (o.grp === "abil") X.hero = B.hero; else if (o.grp === "acad") X.tech = B.tech; else X[o.grp] = B[o.grp];
      o.gain = A.fix.on ? 0 : (SQ.force(SQ.calc(X)).f / base - 1) * 100;
    });
    return out.sort((a, b) => b.gain - a.gain);
  }
  const K = () => (DATA.grow && DATA.grow.refine ? DATA.grow.refine.kinds : []);

  function draw() {
    const have = STOCK.have(st), out = $("#stOut");
    if (!Object.keys(have).length) { res = null; out.innerHTML = `<h2>Куда вложить</h2><p class="empty">Впишите, что накопили: осколки, Усилители, Руду, Очки Способностей. Сайт разложит запас по самым сильным шагам.</p>`; return; }
    res = STOCK.solve(S, have, TBONUS.calc().speed);
    const L = lines(res), gain = (res.f / res.f0 - 1) * 100, a = SQ.calc(res.S).rows[0].p, b = SQ.calc(res.B).rows[0].p, max = Math.max(...L.map(x => x.gain), 1e-9);
    const rest = Object.entries(res.left).filter(([c, n]) => n > 0 && n >= have[c] * .005), idle = Object.keys(have).filter(c => res.left[c] === have[c]);
    const label = x => (G[x.grp] ? `${G[x.grp].n}${x.grp === "gear" ? `: ${GEAR(x.i).toLowerCase()}` : ""} до ${res.W.cell[x.grp][x.i].s + 1}★` : `Оберег до ${x.i + 1}★`);
    out.innerHTML = `<div class="ohead"><div><h2>Куда вложить</h2></div></div>
      ${L.length ? `<div class="stats st-sum">${stat("Сила отряда", `+${sqNum(gain)}%`, "если сделать всё", "big", "bolt", "c-gold")}${stat("Атака", sqPct(b.a), `было ${sqPct(a.a)}`, "", ...SQ_STAT_IC.a)}${stat("Защита", sqPct(b.d), `было ${sqPct(a.d)}`, "", ...SQ_STAT_IC.d)}${stat("ОЗ", sqPct(b.h), `было ${sqPct(a.h)}`, "", ...SQ_STAT_IC.h)}</div>
      <div class="sq-adv">${L.map((x, i) => `<details class="st-o"><summary><span class="st-si">${x.img}</span><b>${esc(x.n)}</b><em>${x.gain ? stockPct(x.gain) : ""}</em><small>${esc(x.todo)}</small>
        <span class="sq-sb"><i class="ok" style="width:${Math.max(3, x.gain / max * 100).toFixed(0)}%"></i></span><span class="sq-cost">${Object.entries(res.used[x.grp]).map(([c, n]) => stockChip(c, n)).join("")}${x.grp === "acad" ? Object.entries(res.techCost.res).filter(y => y[1]).map(([k, n]) => `<span class="sq-co" title="${esc(resName(k))}">${resIcon(k)}${fmtShort(n)}</span>`).join("") : ""}</span></summary>
        <table class="st-t"><tbody>${x.more.map(([n, p, q]) => `<tr><th>${esc(n)}</th><td>${esc(p)}</td><td>→</td><td><b>${esc(q)}</b></td></tr>`).join("")}</tbody></table></details>`).join("")}</div>
      <button type="button" class="btn" data-sta="apply">${icon("arrow")}Уже сделал — записать в отряд</button>`
    : `<p class="empty">На следующий шаг этого запаса не хватает.</p>`}
      ${res.near.length ? `<h3>${icon("star")}Чуть-чуть не хватило</h3><div class="st-n">${res.near.map(x => `<div><b>${esc(label(x))}</b><em>${stockPct(x.gain)}</em><span class="sq-cost">${Object.entries(x.miss).map(([c, n]) => stockChip(c, n, "ещё ")).join("")}</span></div>`).join("")}</div>` : ""}
      ${rest.length && L.length ? `<h3>${icon("down")}Останется</h3><div class="sq-cost">${rest.map(([c, n]) => stockChip(c, n)).join("")}</div>` : ""}
      ${idle.length && L.length ? `<p class="hint">Не пригодилось: ${esc(idle.map(c => stockCur(c)[1]).join(", "))}. Нет таких вещей в отряде, не открыто условие или не хватает второго материала.</p>` : ""}
      <p class="hint">Прирост — оценка силы отряда, как на странице «Отряд». Условия Мастерства и уровни Престижа учтены. Яшму, Духов и Пробуждение сайт не раскладывает. Уровень Святой и звёзды её реликвий проверьте сами.</p>`;
  }
  root.oninput = e => {
    const k = e.target.dataset.st;
    if (!k) return;
    if (+e.target.value > 0) st[k] = +e.target.value; else delete st[k];
    store("stock", st);
    const d = e.target.closest("[data-sts]"), s = sect.find(x => x.id === d.dataset.sts);
    $("summary em", d).textContent = filled(s) || "";
    clearTimeout(timer); timer = setTimeout(draw, 250);
  };
  root.onclick = e => {
    const a = e.target.closest("[data-sta]");
    if (!a) return;
    const k = a.dataset.sta;
    if (k === "squad") searchGoPage("squad");
    else if (k === "tech") CALC.go("tech");
    else if (k === "clear") { if (BAG.clear()) stockView(body); }
    else if (k === "apply" && DEMO.on) SHARE.toast("Это пример: ваш отряд не меняем");
    else if (k === "apply" && res) {
      SQP.keep("До прокачки", res.S);
      SQP.S = res.B; store("squad", res.B);
      if (PAGES.squad.inited) SQP.draw();
      // в рюкзаке остаётся то, что не потратили: опыт пересчитываем в самые мелкие осколки
      const left = {};
      for (const c in res.left) {
        if (!(res.left[c] > 0)) continue;
        if (c === "t") { const h = res.left.t / 3600, tu = Math.min(h, +st.tu || 0), r1 = v => Math.round(v * 10) / 10; if (r1(tu)) left.tu = r1(tu); if (r1(h - tu)) left.tr = r1(h - tu); }
        else if (c === "g") left.g = Math.round(res.left.g);
        else if (c[0] === "i") left[c.slice(1)] = res.left[c];
        else { let n = res.left[c]; D.shard[c.slice(1)].slice().reverse().forEach(([id, v]) => { const q = Math.min(Math.floor(n / v), +st[id] || 0); if (q) { left[id] = q; n -= q * v; } }); const [id, v] = D.shard[c.slice(1)][0]; if (n >= v) left[id] = (left[id] || 0) + Math.floor(n / v); }
      }
      store("stock", left);
      SHARE.toast("Записано. Прежний отряд — в «Моих отрядах»: «До прокачки»");
      stockView(body);
    }
  };
  draw();
}
CALC_VIEWS.stock = stockView;
