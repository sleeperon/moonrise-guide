/* Страница «Сетапы»: лучший отряд на максимуме прокачки для каждого рода войск. Состав подбирает js/squad-core.js
   по данным игры (preset 4), цифры — тем же расчётом, что на странице «Отряд». */
"use strict";

const SET_TXT = {
  1: { plus: ["держит удар дольше всех: больше Защиты и ОЗ", "бьёт стрелков", "лучшая в обороне и подкреплениях"],
    minus: ["бьёт слабее наездников и стрелков", "проигрывает наездникам", "слабее в Осаде Адского Пламени"], use: "Оборона крепости, подкрепления, бой против стрелков" },
  2: { plus: ["самый быстрый марш: скорость 14 против 8–9", "высокая Атака", "бьёт пехоту — главный щит обороны"],
    minus: ["мало ОЗ: затяжной бой не для них", "проигрывает стрелкам", "увозит меньше всех"], use: "Атака крепостей с пехотой, быстрые удары и рейды" },
  3: { plus: ["высокая Атака, стоят позади всех", "бьёт наездников", "увозит добычи как пехота"],
    minus: ["мало ОЗ: затяжной бой не для них", "проигрывает пехоте"], use: "Рейды, Падшие, Осада Адского Пламени, бой против наездников" },
  4: { plus: ["увозит больше всех ресурсов", "дешёвый марш на точки сбора"], minus: ["проигрывает всем боевым родам", "нет своих самоцветов и кристаллов", "самый медленный"], use: "Сбор ресурсов на карте" },
};
const SET_FROM = { 1: ["Старт", "T9, герои первых сезонов"], 2: ["Середина", "T11, снаряжение 6★"], 3: ["Сильный", "T12, Дух 9★"], 4: ["Максимум", "всё до упора"] };

const SET = {
  t: 1,
  init() {
    this.t = +store("setupT") || 1;
    pills($("#setupsTabs"), [1, 2, 3, 4].map(t => [String(t), t === 4 ? "Сбор" : SQ_T[t], "helmet", t === 4 ? "Транспорт" : "", undefined, SQ_T[t]]), String(this.t), id => { this.t = +id; store("setupT", this.t); this.draw(); });
    $("#setupsBody").addEventListener("click", e => {
      const b = e.target.closest("[data-set]");
      if (b) this.openIn(+b.dataset.set);
    });
    this.draw();
  },
  // загрузить сетап в калькулятор «Отряд»
  openIn(level) {
    const S = SQ.preset(level, this.t);
    if (PAGES.squad.inited) SQP.set(S); else store("squad", S);
    searchGoPage("squad");
  },
  face(id, sub, cls) {
    const H = DATA.heroes.find(h => h.id === id);
    return `<div class="sq-h fac-${FAC_N[H.fac] || 0} ${cls || ""}">${sqFace(id)}<b>${esc(H.n)}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  },
  card(ic, t, body) { return `<section class="card"><h2>${icon(ic)}${t}</h2>${body}</section>`; },
  cell(img, n, sub, own) { return `<div class="sq-c${own ? " own" : ""}">${img}<span><b>${esc(n)}</b><small>${esc(sub)}</small></span></div>`; },

  draw() {
    const t = this.t, S = SQ.preset(4, t), R = SQ.calc(S), D = SQ.D(), X = SET_TXT[t], o = t === 4 ? 1 : t, name = SQ_T[t].toLowerCase();
    const mine = store("squad"), my = mine && mine.t === t && SQ.level(SQ.calc(SQ.norm(JSON.parse(JSON.stringify(mine)))));
    const all = SQ.marchHeroes(t), five = all.slice(0, 5), next = all.slice(5, 10);
    const B = SQ.beast(S.beast.id), P = SQ.beast(S.help.id);
    const effect = SQ.beastEffects(S);

    const head = `<div class="card set-head">${sqTroopImg(t, "set-pic")}<div><h2>${t === 4 ? "Сбор ресурсов" : SQ_T[t]}: максимум</h2>
        <p class="set-use">${icon("banner")}${X.use}</p>
        <div class="set-pm"><ul class="ok">${X.plus.map(x => `<li>${x}</li>`).join("")}</ul><ul class="bad">${X.minus.map(x => `<li>${x}</li>`).join("")}</ul></div>
        <div class="sq-act"><button type="button" class="btn primary" data-set="4">${icon("scales")}Открыть в «Отряде»</button>
          ${my ? `<span class="hint">Ваш отряд: развитие ${Math.round(my.pct)} из 100</span>` : ""}</div></div></div>`;

    const march = this.card("crown", "Герои и Дух в марше", `<div class="sq-heroes">${five.map(h => this.face(h.id, "6★ +8")).join("")}
        <div class="sq-h beast">${sqBeastImg(B.n)}<b>${esc(B.n)}</b><small>Дух 11★, 100 ур.</small></div>
        <div class="sq-h beast">${sqBeastImg(P.n)}<b>${esc(P.n)}</b><small>помощник 11★</small></div></div>
      ${next.length ? `<h4>Пока этих нет — по порядку</h4><div class="sq-heroes small">${next.map(h => this.face(h.id, "")).join("")}</div>` : ""}
      ${effect.length ? `<p class="hint">Эффекты Духов: ${effect.map(([n, d, v]) => `${esc(d)} — ${trim(v)}%`).join("; ")}.</p>` : ""}`);

    const gear = this.card("shield", "Снаряжение Владыки", `<div class="sq-cells">${SQ.groups().gear.cells.map((c, i) =>
      this.cell(sqCellImg("gear", i, 9), `${SQ_GEAR_N[c[2] - 1]} 9★`, sqList(SQ.cellStats(SQ.groups().gear, c, { s: 9 }), 0), c[3].some(k => k.endsWith(String(o))) && t !== 4)).join("")}</div>
      <h4>Вставки — всё 9★, уровень 35, Модификация 10</h4>
      <div class="sq-cells">${[["gem" + o, t === 4 ? "Самоцветы всех родов" : `Самоцветы: ${name}`, t === 4 ? 18 : 6, SQ.groupStats(S, "gem" + o)], ["ultra", "Ультрасамоцветы", 6, SQ.groupStats(S, "ultra")],
        ["cry" + o, t === 4 ? "Кристаллы всех родов" : `Кристаллы: ${name}`, t === 4 ? 15 : 5, SQ.groupStats(S, "cry" + o)], ["rune1", "Руны: Завоеватель, Борец, Титан", 12, SQ.add(SQ.add(SQ.groupStats(S, "rune1"), SQ.groupStats(S, "rune2")), SQ.groupStats(S, "rune3"))]]
        .map(([g, n, q, st]) => this.cell(sqCellImg(g, 0, 9), `${n} × ${q}`, sqList(st, t), 1)).join("")}</div>
      ${t !== 4 ? `<p class="hint">Самоцветы и кристаллы других родов тоже нужны: их Модификация усиливает всех юнитов.</p>` : ""}`);

    const jade = this.card("gem", "Яшма — класс S, 10 ур.", `<div class="sq-cells">${S.jade.map(([j, c, l, n]) => { const J = D.jade[j];
      return this.cell(tImg("Яшма") || icon("gem"), `${J[0]} × ${n}`, sqVal(J[2], J[3][c][l - 1] * n), 1); }).join("")}</div>
      <p class="hint">Одинаковой — не больше двух. ${t === 4 ? "Остальные слоты — любая боевая." : "Слоты открывают звёзды Снаряжения: 4★, 5★, 6★ и 7★."}</p>`);

    const ch = SQ.charmHeroes(t).filter(x => !five.some(h => h.id === x.id)).slice(0, 10), home = SQ.homeHeroes(t).slice(0, 12);
    const bonds = D.bonds.map((b, i) => [b, SQ.worth(b.lv[b.lv.length - 1][2], t)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const bench = this.card("horseshoe", "Герои без марша", `<p class="sq-tip">${icon("bulb")}<span>Работают, даже когда сидят дома. Пробуждайте их после пятёрки марша.</span></p>
      <h4>Герои Развития</h4><div class="sq-heroes small">${home.map(h => this.face(h.id, esc(this.short(h.st, t)))).join("")}</div>
      <h4>Специальные Обереги, класс S +6</h4><div class="sq-heroes small">${ch.map(h => this.face(h.id, esc(this.short(h.st, t)))).join("")}</div>
      <h4>Связи героев</h4><div class="sq-cells">${bonds.map(([b]) => `<div class="sq-c"><span class="sq-faces">${b.h.map(x => sqFace(x)).join("")}</span><span><b>${esc(b.n)}</b><small>${esc(sqList(b.lv[b.lv.length - 1][2], t))}</small></span></div>`).join("")}</div>`);

    const top = (rows, keys, val) => rows.filter(r => SQE.useful(keys(r), t)).sort((a, b) => val(b) - val(a)).slice(0, 6);
    const city = this.card("castle", "Здания под этот отряд", `<h4>Престиж до 50 ур.</h4><div class="sq-cells">${top(D.glory, r => r[2], r => r[3][50] * r[2].length).map(([id, n, k, v]) =>
      this.cell(gimg("bld", id) || icon("castle"), n, sqList(Object.fromEntries(k.map(x => [x, v[50]]))), /[1-4]$/.test(k[0]))).join("")}</div>
      <h4>Сияние: уровни выше 35-го</h4><div class="sq-cells">${top(D.honor, r => [r[2]], r => r[4][r[4].length - 1]).map(([id, n, k, , v]) =>
      this.cell(gimg("bld", id) || icon("castle"), n, `${sqKey(k)} до ${sqPct(v[v.length - 1], 1)}`, /[1-4]$/.test(k))).join("")}</div>`);

    if (t === 4) { $("#setupsBody").innerHTML = head + this.gather(S, R); return; }
    $("#setupsBody").innerHTML = head
      + `<div class="sq-cols"><div class="sq-board">${march}${gear}${jade}</div><aside class="sq-res">${SQP.result(S, R)}</aside></div>
      <div class="sq-grid"><div class="sq-col">${bench}${this.first(t)}</div><div class="sq-col">${SQP.versus(R)}${SQP.scenarios(R, true)}${city}</div></div>
      <div class="set-all">${this.steps(t)}</div>
      <p class="hint set-note">Состав подобран по таблицам игры: сравнивается сумма боевых бонусов на максимуме. Особые эффекты и навыки героев в бою в счёт не идут. Сила и «против кого» — оценка: формулы боя в данных игры нет.</p>`;
  },
  // «Сбор»: важны скорость сбора и нагрузка, а не бой
  gather(S, R) {
    const D = SQ.D(), T = R.T, imgs = { 1: "Еда", 2: "Дерево", 3: "Сталь", 4: "Топливо" };
    const speed = this.card("wheel", "Скорость сбора на максимуме", `<div class="stats sq-mini four">${[1, 2, 3, 4].map(i => stat(imgs[i], sqPct((T.S || 0) + (T["S" + i] || 0)), "", "", ["", "food", "wood", "steel", "fuel"][i], ["", "c-food", "c-wood", "c-steel", "c-fuel"][i])).join("")}</div>
      <h4>Откуда берётся</h4><div class="sq-cells">${R.parts.map(([, n, st]) => [n, Object.fromEntries(Object.entries(st).filter(([k]) => k[0] === "S"))]).filter(x => Object.keys(x[1]).length)
        .map(([n, st]) => this.cell(icon("star"), n, sqList(st), 1)).join("")}</div>`);
    const rate = st => (st.S || 0) + ((st.S1 || 0) + (st.S2 || 0) + (st.S3 || 0) + (st.S4 || 0)) / 4 + ((st.l0 || 0) + (st.l4 || 0)) / 10;
    const pick = l => l.map(h => [h, rate(h.st)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(([h]) => h);
    const sub = st => esc(sqList(Object.fromEntries(Object.entries(st).filter(([k]) => k[0] === "S" || k[0] === "l"))).replace("Сбор ресурсов", "Весь сбор"));
    const heroes = this.card("crown", "Герои для сбора", `<p class="sq-tip">${icon("bulb")}<span>Их бонусы работают без марша — пробуждайте и не тратьте на них место в отряде.</span></p>
      <div class="sq-heroes wide">${pick(SQ.homeHeroes(4)).map(h => this.face(h.id, sub(h.st))).join("")}</div>
      <h4>Специальные Обереги, класс S +6</h4><div class="sq-heroes wide">${pick(SQ.charmHeroes(4)).map(h => this.face(h.id, sub(h.st))).join("")}</div>`);
    const load = this.card("wheel", "Сколько увезёт марш", `<div class="sq-cells">${R.parts.map(([, n, st]) => [n, (st.l0 || 0) + (st.l4 || 0)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(([n, v]) => this.cell(icon("wheel"), n, `Нагрузка ${sqPct(v)}`, 1)).join("")}</div>
      <p class="hint">У Транспорта Т${S.tier} нагрузка ${SQ.army(4, S.tier).load} на юнит, у пехоты и стрелков — 30, у наездников — 20. Увезёт больше тот, у кого больше марш.</p>`);
    const church = this.card("heal", "Церковь: навыки сбора", `<div class="sq-cells">${D.saint.filter(x => /^(S|l|W)/.test(x[2])).map(([, n, k, v]) => this.cell(icon(k === "W" ? "horseshoe" : "wheel"), n, `до ${sqPct(v[v.length - 1], 1)} за 32 ур.`, 1)).join("")}</div>`);
    return `<div class="sq-grid"><div class="sq-col">${speed}${load}</div><div class="sq-col">${heroes}${church}</div></div>
      <div class="sq-grid">${SQP.versus(R)}${SQP.scenarios(R, true)}</div>
      <p class="hint set-note">Проценты — суммы из таблиц игры на максимуме. Временные бонусы, облики и бонус за владение землёй сюда не входят.</p>`;
  },
  // короткая подпись: самый полезный бонус
  short(st, t) {
    for (const g of [t, 0]) if (st["a" + g] && st["a" + g] === st["d" + g] && st["a" + g] === st["h" + g]) return `Все статы ${sqPct(st["a" + g])}`;
    const e = Object.entries(st).filter(([k]) => !/[1-4]$/.test(k) || k.endsWith(String(t)) || k[0] === "S").sort((a, b) => SQ.worth({ [b[0]]: b[1] }, t) - SQ.worth({ [a[0]]: a[1] }, t))[0];
    if (!e) return "";
    const n = { a: "Атака", d: "Защита", h: "ОЗ", m: "Урон", r: "Сниж. урона", M: "Марш", R: "Рейд", S: "Сбор", l: "Нагрузка" }[e[0][0]] || "";
    return `${n} ${e[0] === "M" || e[0] === "R" ? "+" + fmtShort(e[1]) : sqPct(e[1])}`;
  },
  // с чего начать: прирост от шагов для отряда средней прокачки
  first(t) {
    const S = SQ.preset(2, t), A = SQ.advice(S, SQ.calc(S)).slice(0, 8), top = A.length ? A[0].gain : 1;
    return this.card("arrow", "Что качать первым", `<div class="sq-adv">${A.map(x => `<div class="sq-a"><b>${esc(x.label)}</b><span class="sq-sb"><i class="ok" style="width:${Math.max(4, x.gain / top * 100).toFixed(0)}%"></i></span><em>+${trim(Math.round(x.gain * 10) / 10)}%</em></div>`).join("")}</div>
      <p class="hint">Прирост силы за один шаг для отряда средней прокачки, без учёта цены.</p>`);
  },
  steps(t) {
    return this.card("star", "Ступени к максимуму", `<div class="set-steps">${[1, 2, 3, 4].map(l => {
      const S = SQ.preset(l, t), R = SQ.calc(S), p = R.rows[0].p, L = SQ.level(R);
      return `<div class="set-s"><header><b>${SET_FROM[l][0]}</b><em>${Math.round(L.pct)}</em></header><div class="cmp-faces">${S.hero.filter(Boolean).map(h => `<span class="cmp-face">${sqFace(h.id)}</span>`).join("")}</div>
        <dl><dt>Войска</dt><dd>Т${S.tier}</dd><dt>Дворец</dt><dd>${S.castle} ур.</dd><dt>Снаряжение</dt><dd>${S.eq.gear.s}★</dd><dt>Дух</dt><dd>${S.beast.s}★</dd><dt>Атака</dt><dd>${sqPct(p.a)}</dd><dt>Марш</dt><dd>${fmtShort(R.march)}</dd></dl>
        <button type="button" class="btn s" data-set="${l}">Открыть</button></div>`; }).join("")}</div>`);
  },
};

PAGES.setups = { init() {
  if (!DATA.squad) { $("#setupsBody").innerHTML = `<div class="card"><p class="hint">Данные сетапов не загрузились — обновите страницу.</p></div>`; return; }
  SET.init();
} };
