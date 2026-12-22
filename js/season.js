/* «Пылающий Поход»: Души Предков (сколько стоит прокачка и что она даёт) и технологии похода (путь к нужной за Трансуран).
   Данные — data/season.json. Насколько Душа усиливает отряд, считает та же оценка силы, что и на странице «Отряд».
   Настройки — gaider.season: {t: тип Души, q: класс, lv, to, st, sto, have, goal, glv, tech: {id: ур.}}. */
"use strict";

CALC_TABS.push(["season", "Пылающий Поход", "bolt", "Души Предков и технологии похода", undefined, "Чистая Душа"]);

const SEAS_Q = { 4: "S", 3: "A", 2: "B", 1: "C" };
const SEAS_FOR = { 1: "Пехота", 2: "Наездники", 3: "Стрелки", 0: "любые войска", 4: "ломать плацдарм" };
const SEAS_ORDER = [1, 2, 3, 0, 4];
// вид технологии → [название, иконка или вид войск, что даёт]
const SEAS_TECH = {
  ap: ["Магия: скорость", "bolt", "восстановление Древней Магии"], apmax: ["Магия: запас", "bolt", "лимит Древней Магии"],
  cure: ["Зелья: запас", "heal", "лимит Лечебных Зелий"], curev: ["Зелья: выпуск", "heal", "производство Лечебных Зелий"], cured: ["Зелья: активность", "heal", "Лечебные Зелья за активность"],
  m1: ["Урон Пехоты", 1, "урон Пехоты"], m2: ["Урон Наездников", 2, "урон Наездников"], m3: ["Урон Стрелков", 3, "урон Стрелков"], m0: ["Урон всех", "swords", "урон Юнитов"],
  r1: ["Броня Пехоты", 1, "меньше урона по Пехоте"], r2: ["Броня Наездников", 2, "меньше урона по Наездникам"], r3: ["Броня Стрелков", 3, "меньше урона по Стрелкам"], r0: ["Броня всех", "shield", "меньше урона по Юнитам"],
  build: ["Стройка", "hammer", "скорость строительства"], study: ["Исследования", "flask", "скорость исследований"], train: ["Обучение", "helmet", "скорость обучения"],
};

const SEASON = {
  D() { return DATA.season; },
  soul(t, q) { return this.D().souls.find(s => s.t === t && s.q === q); },
  name(t) { return this.D().names[t]; },
  // Фрагментов Души с уровня a до уровня b
  cost(a, b) { return this.D().cost.slice(a - 1, Math.max(a - 1, b - 1)).reduce((x, y) => x + y, 0); },
  // до какого уровня хватит n фрагментов, если сейчас уровень a
  reach(a, n) { const c = this.D().cost; while (a - 1 < c.length && n >= c[a - 1]) { n -= c[a - 1]; a++; } return a; },
  // бонусы Души: M марш, R рейд, W Разрушение, p — Атака/Защита/ОЗ, m урон, r снижение урона
  stats(s, lv, star) {
    const k = s.k.slice(0, star - 1), sum = x => k.reduce((a, e) => a + (e[x] || 0), 0);
    return { M: s.M[lv - 1], R: s.R[lv - 1], W: s.W[lv - 1] + sum("w"), p: s.s[star - 1], m: sum("m"), r: sum("r") };
  },
  // сколько призывов в среднем на одну такую Душу; для S учтена гарантия на 100-м призыве
  pulls(s) {
    if (s.q < 4) return 100 / s.ch;
    const all = this.D().souls.filter(x => x.q === 4).reduce((a, x) => a + x.ch, 0), p = all / 100;
    return (1 - (1 - p) ** 100) / p / (s.ch / all);
  },
  // во сколько раз Душа усиливает отряд (для Души не своего рода войск — 1)
  boost(S, parts, T, s, lv, star) {
    const b = this.stats(s, lv, star), T2 = Object.assign({}, T), add = (k, v) => { T2[k] = (T2[k] || 0) + v; };
    add("M", b.M);
    if (s.t < 4) { ["a", "d", "h"].forEach(k => add(k + s.t, b.p)); add("m" + s.t, b.m); add("r" + s.t, b.r); }
    const base = SQ.force(SQ.sum(S, parts, T)).f;
    return SQ.force(SQ.sum(S, parts, T2)).f / (base || 1);
  },
  tech(id) { return this.D().tech.find(x => x[0] === +id); },
  // шаги до технологии: [[id, с уровня, до уровня, цена]…], условия — полностью изученные предыдущие
  path(goal, lv, have) {
    const out = [], seen = new Set();
    const go = (id, to) => {
      if (seen.has(id)) return;
      seen.add(id);
      const t = this.tech(id);
      t[6].forEach(x => go(x, 5));
      const from = Math.min(5, have[id] || 0);
      if (from < to) out.push([id, from, to, t[5].slice(from, to).reduce((a, b) => a + b, 0)]);
    };
    go(+goal, lv);
    return out;
  },
};

CALC_VIEWS.season = function seasonView(body) {
  const D = DATA.season;
  if (!D || !DATA.squad) { body.innerHTML = `<p class="hint">Данные сезона не загрузились — обновите страницу.</p>`; return; }
  const cur = store("squad"), S = SQ.norm(cur || SQP.first()), parts = SQ.parts(S), T = {};
  parts.forEach(([, , st]) => SQ.add(T, st));
  const st = Object.assign({ t: S.t < 4 ? S.t : 0, q: 4, lv: 1, to: 20, st: 1, sto: 2, have: "", goal: { 2: 10006, 3: 10007 }[S.t] || 10005, glv: 5, tech: {} }, store("season") || {});
  if (!SEASON.soul(+st.t, +st.q)) { st.t = 1; st.q = 4; }
  if (!SEASON.tech(st.goal)) st.goal = 10005;
  if (!st.tech || typeof st.tech !== "object") st.tech = {};
  const max = D.cost.length + 1, ur = gimg("item", 127001, "ch") || icon("gem");
  const seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const tImgOf = k => (typeof SEAS_TECH[k][1] === "number" ? sqTroopImg(SEAS_TECH[k][1]) : icon(SEAS_TECH[k][1]));
  const tVal = (t, lv) => `+${t[4][lv - 1] >= 1e6 ? fmtShort(t[4][lv - 1]) : trim(t[4][lv - 1])}${t[3]}`;

  body.innerHTML = `<div id="seRoot"><div class="grid2">
    <div class="card stack"><h2>${icon("star")}Душа Предка</h2>
      <label class="fl">Душа<select data-s="t">${sqOpts(SEAS_ORDER.map(t => [t, `${SEASON.name(t)} — ${SEAS_FOR[t]}`]), st.t)}</select></label>
      <label class="fl">Класс<select data-s="q">${sqOpts([4, 3, 2, 1].map(q => [q, `${SEAS_Q[q]}-класс`]), st.q)}</select></label>
      <div class="se-2"><label class="fl">Уровень сейчас<select data-s="lv"></select></label><label class="fl">Нужен<select data-s="to"></select></label></div>
      <div class="se-2"><label class="fl">Звёзды сейчас<select data-s="st"></select></label><label class="fl">Нужно<select data-s="sto"></select></label></div>
      <label class="fl">Фрагментов Души в запасе<input type="number" inputmode="numeric" min="0" data-s="have" value="${esc(st.have)}" placeholder="0"></label>
    </div>
    <div class="card stack" id="seOut"></div></div>
    <section class="card" id="seCmp"></section>
    <section class="card" id="seTech"></section></div>`;
  const root = $("#seRoot");
  fold($("#seCmp"), "Какая Душа сильнее", "сравнить классы и звёзды");

  function soul() {
    const t = +st.t, q = +st.q, s = SEASON.soul(t, q), have = Math.max(0, +st.have || 0);
    st.lv = Math.max(1, Math.min(max, +st.lv || 1)); st.to = Math.max(st.lv, Math.min(max, +st.to || 1));
    st.st = Math.max(1, Math.min(5, +st.st || 1)); st.sto = Math.max(st.st, Math.min(5, +st.sto || 1));
    $("[data-s=lv]", root).innerHTML = sqOpts(seq(1, max).map(n => [n, n]), st.lv);
    $("[data-s=to]", root).innerHTML = sqOpts(seq(st.lv, max).map(n => [n, n]), st.to);
    $("[data-s=st]", root).innerHTML = sqOpts(seq(1, 5).map(n => [n, "★" + n]), st.st);
    $("[data-s=sto]", root).innerHTML = sqOpts(seq(st.st, 5).map(n => [n, "★" + n]), st.sto);
    const A = SEASON.stats(s, st.lv, st.st), B = SEASON.stats(s, st.to, st.sto), need = SEASON.cost(st.lv, st.to), ds = st.sto - st.st, pulls = SEASON.pulls(s);
    const row = (ic, n, a, b, f) => (a || b ? `<div class="se-r"><span>${icon(ic)}${n}</span><b>${f(a)}${a !== b ? ` → <i>${f(b)}</i>` : ""}</b></div>` : "");
    const pct = v => `+${fmt(v)}%`, num = v => `+${fmt(v)}`, one = SEASON.reach(st.lv, have), half = SEASON.reach(st.lv, have / 2), pq = SEASON.soul(4, q), ph = SEASON.reach(1, have / 2), pa = SEASON.reach(1, have);
    $("#seOut").innerHTML = `<div class="ohead"><div class="otile">${gimg("item", s.it) || icon("star")}</div><div><h2>${esc(SEASON.name(t))}</h2><div class="olv"><span class="tag">${SEAS_Q[q]}-класс</span><span class="mutedc">шанс призыва ${trim(s.ch)}%</span></div></div></div>
      <div class="stats">${stat("Фрагментов Души", fmt(Math.max(0, need - have)), have && need ? `всего ${fmt(need)}, есть ${fmt(have)}` : `с ${st.lv}-го до ${st.to}-го уровня`, "big", gimg("item", 618431) || "gem", "c-gold")}${ds ? stat("Фрагментов этой Души", fmt(ds * 100), `${ds} ${plural(ds, "повтор", "повтора", "повторов")}, ≈ ${fmt(Math.round(pulls * ds))} призывов`, "", gimg("item", s.it) || "star") : ""}</div>
      <div class="se-l">${row("helmet", "Размер марша", A.M, B.M, num)}${row("banner", "Размер рейда", A.R, B.R, num)}${t < 4 ? row("swords", "Атака, Защита, ОЗ", A.p, B.p, pct) : ""}${row("bolt", "Урон", A.m, B.m, pct)}${row("shield", "Меньше урона", A.r, B.r, v => `−${v}%`)}${t === 4 ? row("hammer", "Разрушение", A.W, B.W, v => fmt(v)) : ""}</div>
      ${have ? `<div class="tw-c"><h3>На что хватит запаса</h3>
        <div class="se-r"><span>Всё в ${esc(SEASON.name(t).replace("ая Душа", "ую Душу"))}</span><b>${one}-й уровень${t === 4 ? `, Разрушение ${SEASON.stats(s, one, st.st).W}` : `, марш ${num(s.M[one - 1])}`}</b></div>
        ${t < 4 ? `<div class="se-r"><span>Пополам с Чистой Душой</span><b>${half}-й, ${num(s.M[half - 1])} · Чистая ${ph}-й, Разрушение ${pq.W[ph - 1]}</b></div><div class="se-r"><span>Всё в Чистую Душу</span><b>${pa}-й уровень, Разрушение ${pq.W[pa - 1]}</b></div>` : ""}</div>` : ""}
      <p class="sq-tip">${icon("bulb")}<span>${t === 4 ? "Чистую Душу ставьте в марш на Внутренний Город: у остальных Душ Разрушение всего 100." : `Уровень прибавляет только марш и рейд, а Атаку, Защиту и ОЗ дают класс и звёзды.`}</span></p>`;
  }

  function compare() {
    const t = +st.t, qs = [4, 3, 2, 1], stars = [1, 2, 3, 4, 5];
    const cell = (q, k) => { const s = SEASON.soul(t, q); return t === 4 ? SEASON.stats(s, st.to, k).W : SEASON.boost(S, parts, T, s, st.to, k); };
    const V = qs.map(q => stars.map(k => cell(q, k))), top = Math.max(...V.flat()), mine = t === 0 || t === 4 || t === S.t;
    $("#seCmp").innerHTML = `<h2>${icon("scales")}${t === 4 ? "Разрушение Чистой Души" : "Какая Душа сильнее"}</h2>
      ${mine ? `<p class="hint">${t === 4 ? `На ${st.to}-м уровне: сколько Прочности снимает одна победа.` : `Во сколько раз ${esc(SEASON.name(t))} ${st.to}-го уровня усилит ${cur ? "ваш отряд" : "стартовый отряд"} (${SQ_T[S.t].toLowerCase()}).`}</p>
      <div class="tbl-wrap"><table class="tbl se-t"><thead><tr><th>Класс</th>${stars.map(k => `<th>★${k}</th>`).join("")}</tr></thead><tbody>${qs.map((q, i) => `<tr><td><b>${SEAS_Q[q]}</b></td>${V[i].map((v, j) => `<td class="${q === +st.q && stars[j] === st.sto ? "on" : ""}" style="--p:${(v / top * 100).toFixed(0)}%">${t === 4 ? fmt(v) : `×${trim(v < 10 ? Math.round(v * 10) / 10 : Math.round(v))}`}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
      : `<p class="hint">${esc(SEASON.name(t))} усиливает только свой род войск (${SEAS_FOR[t].toLowerCase()}), а ваш отряд — ${SQ_T[S.t].toLowerCase()}.</p>`}
      <p class="hint">${cur ? "" : "Соберите свой отряд на странице «Отряд» — числа станут вашими. "}Это оценка: формулу боя игра не показывает.</p>`;
  }

  function tech() {
    const P = SEASON.path(st.goal, +st.glv, st.tech), on = new Map(P.map(x => [x[0], x])), sum = P.reduce((a, x) => a + x[3], 0), g = SEASON.tech(st.goal), k = SEAS_TECH[g[2]];
    const rows = [...new Set(D.tech.map(t => t[7]))].map(y => D.tech.filter(t => t[7] === y));
    const num = t => { const same = D.tech.filter(x => x[2] === t[2]); return same.length > 1 ? " " + "I".repeat(same.indexOf(t) + 1) : ""; };
    const goals = [10005, 10006, 10007, 10008, 10012, 10014, 10019].map(id => [id, SEASON.path(id, 5, st.tech).reduce((a, x) => a + x[3], 0)]);
    $("#seTech").innerHTML = `<h2>${icon("flask")}Технологии похода</h2>
      <div class="grid2 se-g"><div class="stack">
        <div class="se-2"><label class="fl">Цель<select data-s="goal">${sqOpts(D.tech.map(t => [t[0], SEAS_TECH[t[2]][0] + num(t)]), st.goal)}</select></label><label class="fl">Уровень<select data-s="glv">${sqOpts(seq(1, 5).map(n => [n, `${n} (${tVal(g, n)})`]), st.glv)}</select></label></div>
        <div class="stats">${stat("Нужно Трансурана", fmt(sum), sum ? `${P.length} ${plural(P.length, "технология", "технологии", "технологий")} на пути` : "уже изучено", "big", gimg("item", 127001) || "gem", "c-gold")}${stat("Даст", tVal(g, +st.glv), k[2], "", typeof k[1] === "number" ? "swords" : k[1], "c-ok")}</div>
        <h3>Сколько до главного</h3>
        <div class="tw-g se-go"><div>${goals.map(([id, n]) => { const t = SEASON.tech(id); return `<button type="button" class="tw-e ${id === +st.goal ? "on" : ""}" data-sg="${id}"><span class="tw-im">${tImgOf(t[2])}</span><b>${SEAS_TECH[t[2]][0]} ${tVal(t, 5)}</b><em>${n ? `${ur} ${fmt(n)}` : "готово"}</em></button>`; }).join("")}</div></div>
        <p class="sq-tip">${icon("bulb")}<span>Сначала урон своих войск: он ближе всего. «Магия: запас» требует все три ветки урона. После похода технологии сбрасываются.</span></p>
      </div>
      <div class="se-tree"><p class="hint">Отметьте, что уже изучено. Подсвечен путь к цели.</p>${rows.map(r => `<div class="se-row">${r.map(t => `<label class="se-n ${on.has(t[0]) ? "on" : ""} ${(st.tech[t[0]] || 0) >= 5 ? "done" : ""}"><span class="tw-im">${tImgOf(t[2])}</span><b>${SEAS_TECH[t[2]][0]}${num(t)}</b><select data-st="${t[0]}" aria-label="Уровень">${sqOpts(seq(0, 5).map(n => [n, n ? `ур. ${n}` : "нет"]), st.tech[t[0]] || 0)}</select></label>`).join("")}</div>`).join("")}</div></div>`;
  }

  const draw = what => { store("season", st); if (what !== "tech") { soul(); compare(); } if (what !== "soul") tech(); };
  root.onchange = e => {
    const t = e.target, k = t.dataset.s;
    if (t.dataset.st) {
      const id = +t.dataset.st, v = +t.value;
      if (v) { st.tech[id] = v; SEASON.path(id, v, {}).forEach(([x]) => { if (x !== id) st.tech[x] = 5; }); }   // раз изучена — предыдущие тоже
      else delete st.tech[id];
      draw("tech");
    } else if (k === "goal" || k === "glv") { st[k] = +t.value; draw("tech"); }
    else if (k) { st[k] = k === "have" ? (t.value === "" ? "" : Math.max(0, Math.floor(+t.value || 0))) : +t.value; draw("soul"); }
  };
  root.onclick = e => { const b = e.target.closest("[data-sg]"); if (b) { st.goal = +b.dataset.sg; st.glv = 5; draw("tech"); } };
  draw();
};
