/* Цена прокачки: что нужно, чтобы из отряда A получился отряд B — предметы, опыт, ресурсы, время.
   Материалы разные, поэтому для сравнения они переведены в одну меру: сколько очков игра даёт за них в событиях
   (data/squad.json → pts, configscorerules). Осколки и Стружка — 10 очков за 1 опыта, ускорения — 15 очков за минуту.
   Чего в таблицах нет (фрагменты героев, Духи, Наследие), попадает в miss: такой шаг по выгоде не сравниваем. */
"use strict";

const SQ_EXP = { 1: ["Снаряжения", 308501], 4: ["Самоцветов", 309501], 5: ["Ультрасамоцветов", 313001], 10: ["Кристаллов", 310501], 14: ["Рун", 311501] };
const SQ_MOD = { gem: 321001, cry: 322001, rune: 323001 };                      // Модификаторы
const SQ_PT_EXP = 10, SQ_PT_MIN = 15;

Object.assign(SQ, {
  // уровни боевых технологий, если изучить всё, что доступно на lv-м уровне Академии (не ниже уже изученного cur)
  techsTo(lv, cur) {
    const o = Object.assign({}, cur);
    for (const id in this.D().techs) {
      const t = this.techBy(id);
      if (!t) continue;
      for (const row of t.lv) if (row[0] > (o[id] || 0) && (row[TCOLS.breq] || []).every(([b, l]) => String(b) !== ACADEMY || l <= lv)) o[id] = row[0];
    }
    return o;
  },
  techBy(id) { this._tb = this._tb || Object.fromEntries(DATA.techs.map(t => [t.id, t])); return this._tb[id]; },
  // все узлы веток героя: [id, нужное Пробуждение, ступеней, цена первой, цена следующих]
  nodes(id) {
    const T = DATA.grow && DATA.grow.talent;
    return !T ? [] : this.heroLines(id).flatMap(l => (T.lines[l] ? T.lines[l].nodes : []).map(n => [n[0], n[4], n[3].length, n[6], n[7]]));
  },
  // уровни узлов, если изучить всё до Пробуждения +dep
  nodesTo(id, dep, cur) {
    const o = Object.assign({}, cur);
    this.nodes(id).forEach(([n, need, max]) => { if (dep >= need) o[n] = max; });
    return o;
  },

  price(A, B) {
    const D = this.D(), G = this.groups(), P = { items: {}, exp: {}, res: {}, time: 0, elite: 0, gifts: 0, jade: 0, miss: [], pts: 0, open: false };
    const item = (id, n) => { if (n > 0) { P.items[id] = (P.items[id] || 0) + n; P.pts += n * (D.pts[id] || 0); } };
    // open: цены целиком нет, по выгоде не сравниваем; иначе посчитано не всё и цена — «от»
    const miss = (t, open) => { if (!P.miss.includes(t)) P.miss.push(t); if (open) P.open = true; };
    const work = (row, cols) => { P.time += row[cols.time]; addCost(P.res, row[cols.cost]); (row[cols.items] || []).forEach(([id, n]) => { P.items[id] = (P.items[id] || 0) + n; }); };

    // вещи: звёзды, уровни, Модификация
    for (const id in G) {
      const g = G[id], U = D.up[g.kind], a = A.eq[id], b = B.eq[id];
      if (b) g.cells.forEach((_, i) => {
        const x = this.cell(a, i), y = this.cell(b, i);
        if (!y.s || y.s < x.s) return;
        if (!x.s) miss("сами вещи");
        const from = x.s || g.stars[0], la = x.s ? x.l || this.lvMax(g.kind, x.s) : 1, lb = y.l || this.lvMax(g.kind, y.s);
        for (let s = from; s < y.s; s++) (U.star[s] || []).forEach(([it, n]) => item(it, n));
        let e = 0;
        for (let l = la; l < lb; l++) e += U.exp[l - 1] || 0;
        if (e) { P.exp[g.kind] = (P.exp[g.kind] || 0) + e; P.pts += e * SQ_PT_EXP; }
        if (g.mod) for (let m = x.m + 1; m <= y.m; m++) item(SQ_MOD[g.mod[0]], D.mods[g.mod[0]][g.mod[1]][m][1]);
      });
    }
    // Мастерство и Престиж
    const K = DATA.grow && DATA.grow.refine ? DATA.grow.refine.kinds : [];
    K.forEach((k, i) => { for (let l = A.ref[i] || 0; l < (B.ref[i] || 0); l++) item(512001, k[3][l][1]); });   // в строке уровня — Руда на следующий
    D.glory.forEach(([id]) => { for (let l = this.lvOf(A.glory, id); l < this.lvOf(B.glory, id); l++) item(513001, (D.signs[id] || [])[l]); });
    // Способности: первая ступень узла — c1, следующие — c2; Элитных Очков в правилах событий нет
    B.hero.forEach((h, i) => {
      const o = A.hero[i];
      if (!h || !o || o.id !== h.id) return;
      const was = o.nd || this.nodesTo(h.id, o.dep || 0), now = h.nd || this.nodesTo(h.id, h.dep || 0);
      this.nodes(h.id).forEach(([n, , , c1, c2]) => {
        for (let l = (was[n] || 0) + 1; l <= (now[n] || 0); l++) { const c = l === 1 ? c1 : c2; item(622000, c[0]); P.elite += c[1]; }
      });
      if (h.f > o.f) miss("фрагменты героев", true);
    });
    if (P.elite) miss("Элитные Очки");
    // Яшма: S 1-го уровня = 60 ценностей, A — 5, B — 1; каждый уровень — три Яшмы прошлого. Очки за неё — из события
    // с другой шкалой, поэтому с остальным не сравниваем
    const jv = x => x[3] * [1, 5, 60][x[1]] * 3 ** (x[2] - 1);
    B.jade.forEach(x => { const o = A.jade.find(y => y[0] === x[0]), v = jv(x) - (o ? jv(o) : 0); if (v > 0) P.jade += v / 60; });
    if (P.jade) P.open = true;
    // Церковь: Дары Войны, в событиях за них очков нет
    D.saint.forEach(([id, , k]) => { if (!k.startsWith("S") && k !== "W") for (let l = this.lvOf(A.saint, id) + 1; l <= this.lvOf(B.saint, id); l++) P.gifts += (D.gifts[id] || [])[l - 1] || 0; });
    if (P.gifts) P.open = true;
    // здания с Сиянием и Академия: время, ресурсы, предметы
    D.honor.forEach(([id, , , first, v]) => {
      const b = DATA.buildings.find(x => x.id === id), to = Math.min(first + v.length - 1, this.lvOf(B.honor, id));
      for (let l = Math.max(35, this.lvOf(A.honor, id)) + 1; l <= to; l++) { const row = b && b.lv.find(r => r[0] === l); if (row) work(row, BCOLS); else miss("уровни выше 65-го", true); }
    });
    if (A.tech || B.tech || A.acad !== B.acad) {
      const was = A.tech || this.techsTo(A.acad || 0), now = B.tech || this.techsTo(B.acad || 0);
      for (const id in now) { const t = this.techBy(id); if (t) for (const row of t.lv) if (row[0] > (was[id] || 0) && row[0] <= now[id]) work(row, TCOLS); }
    }
    // новый тир: обучить марш
    if (B.t === A.t && B.tier > A.tier) { const u = this.army(B.t, B.tier), n = B.cnt || this.calc(B).march; P.time += u.time * n; addCost(P.res, u.c, n); miss("открыть тир в Академии"); }
    P.pts += P.time / 60 * SQ_PT_MIN;
    // обереги: звезда открывается на последнем уровне прошлой, опыт — до последнего уровня новой
    const nA = A.charm.n, nB = B.charm.n, cnt = o => Object.values(o).reduce((s, x) => s + (+x || 0), 0), C = DATA.grow && DATA.grow.charm;
    if (cnt(nB) > cnt(nA)) miss("ковка оберегов", true);
    else if (C) {
      let up = 0;
      for (const s of [7, 6, 5]) {
        up += (+nB[s] || 0) - (+nA[s] || 0);                                       // столько оберегов перешло с s−1★ на s★
        if (up <= 0) continue;
        C.stars[s - 5][2].forEach(([it, n]) => item(it, n * up));
        const e = (C.tot[C.stars[s - 4][0] - 1] - C.tot[C.stars[s - 5][0] - 1]) * up;
        P.exp.charm = (P.exp.charm || 0) + e; P.pts += e * SQ_PT_EXP;
      }
    }
    if (B.beast && A.beast) {
      if (B.beast.id !== A.beast.id) miss("новый Дух", true);
      else if (B.beast.s > A.beast.s) miss("другие Духи и удача", true);
      else if (B.beast.g > A.beast.g) miss("очки генов", true);
    }
    if (Object.keys(B.home).some(h => B.home[h] > (A.home[h] || 0))) miss("фрагменты героев", true);
    if (B.trove > A.trove) miss("реликвии Наследия", true);
    if (B.rows.length < A.rows.length) P.free = true;
    return P;
  },

  // цена плашками: картинка и число, названия — в подсказке
  priceHtml(P) {
    const c = (img, n, t) => `<span class="sq-co" title="${esc(t)}">${img}${fmtShort(n)}</span>`, out = [];
    Object.entries(P.items).sort((a, b) => b[1] * (this.D().pts[b[0]] || 0) - a[1] * (this.D().pts[a[0]] || 0)).forEach(([id, n]) => out.push(c(gimg("item", id) || icon("gem"), n, `${growName(id)}: ${fmt(n)}`)));
    for (const k in P.exp) { const [n, ic] = k === "charm" ? ["Оберегов", 316005] : SQ_EXP[k]; out.push(c(gimg("item", ic) || icon("star"), P.exp[k], `Опыт ${n}: ${fmt(P.exp[k])}`)); }
    if (P.elite) out.push(c(gimg("item", 622005) || icon("star"), P.elite, `Элитные Очки Способностей: ${fmt(P.elite)}`));
    if (P.jade) out.push(c(tImg("Яшма") || icon("gem"), Math.round(P.jade), `Яшма S 1-го уровня: ${fmt(Math.round(P.jade))}`));
    if (P.gifts) out.push(c(tImg("Дары Войны") || icon("heal"), P.gifts, `Дары Войны: ${fmt(P.gifts)}`));
    if (P.time) out.push(`<span class="sq-co" title="Время без бонусов скорости">${icon("hourglass")}${fmtHuman(P.time)}</span>`);
    Object.entries(P.res).filter(x => x[1]).forEach(([k, n]) => out.push(c(resIcon(k), n, `${resName(k)}: ${fmt(n)}`)));
    if (P.free) return `<span class="sq-co">бесплатно</span>`;
    if (P.miss.length) out.push(`<span class="sq-co no">${out.length ? "+ " : ""}${esc(P.miss.join(", "))}</span>`);
    return out.join("");
  },
});
