/* Страница «Отряд»: сборка марша (герои, Дух Зверя, вещи, обереги, здания) и вывод — сила, против кого, что усилить.
   Расчёт — js/squad-core.js, данные — data/squad.json. Хранится в браузере: gaider.squad (текущий), gaider.squads (сохранённые). */
"use strict";

const SQ_LV = ["", "Старт", "Середина", "Сильный", "Максимум"];
const SQ_STAT = { a: "Атака", d: "Защита", h: "ОЗ", m: "Урон", r: "Снижение урона", M: "Размер марша" };
const SQ_STAT_IC = { a: ["swords", "c-food"], d: ["shield", "c-steel"], h: ["heal", "c-ok"], m: ["spark", "c-fuel"], r: ["shield", "c-accent"], M: ["banner", "c-wood"] };
const RES_SQ = { 1: "Еда", 2: "Дерево", 3: "Сталь", 4: "Топливо" };
const SQ_CLS = ["", "D", "C", "B", "A", "S"];
const SQ_TGEN = { 0: "Юнитов", 1: "Пехоты", 2: "Наездников", 3: "Стрелков", 4: "Транспорта" };

// «+1 532%»
function sqNum(v) { return trim(Math.round(v * 10) / 10); }
// «в 1,4 раза», «в 7 раз»
function sqTimes(x) { const r = x < 10 ? Math.round(x * 10) / 10 : Math.round(x); return `${trim(r)} ${Number.isInteger(r) ? plural(r, "раз", "раза", "раз") : "раза"}`; }
function sqPct(v, d = 0) { return (v > 0 ? "+" : "") + (Math.round(v * 10 ** d) / 10 ** d).toLocaleString("ru-RU") + "%"; }
// бонусы источника словами: «Атака Пехоты +20%»
function sqKey(k) {
  if (k === "M") return "Размер марша";
  if (k === "R") return "Размер рейда";
  if (k[0] === "S") return k === "S" ? "Сбор ресурсов" : `Сбор: ${RES_SQ[k[1]].toLowerCase()}`;
  if (k === "W") return "Скорость марша";
  const n = { a: "Атака", d: "Защита", h: "ОЗ", m: "Урон", r: "Снижение урона", t: "Урон Манёвра", x: "Атака с преимуществом", y: "Защита с преимуществом",
    pa: "Атака в PvP", pd: "Защита в PvP", ca: "Атака крепости", cd: "Защита при штурме", ga: "Атака в обороне", gd: "Защита в обороне", gh: "ОЗ в обороне",
    va: "Атака по Падшим", ea: "Атака в рейде", l: "Нагрузка" }[k.slice(0, -1)];
  return n ? `${n} ${SQ_TGEN[k.slice(-1)] || ""}`.trim() : "";
}
function sqVal(k, v) { return k === "M" || k === "R" ? "+" + fmt(v) : sqPct(v, 1); }
// одинаковые Атака, Защита и ОЗ одного рода — одной записью: «Атака, Защита, ОЗ Пехоты +200%»
function sqList(st, t) {
  const out = [], seen = {};
  Object.entries(st).filter(([k, v]) => v && sqKey(k) && (!t || !/[1-4]$/.test(k) || k.endsWith(t) || k[0] === "S"))
    .sort((a, b) => "adhmr".indexOf(a[0][0]) - "adhmr".indexOf(b[0][0])).forEach(([k, v]) => {
      const trio = /^[adh][0-4]$/.test(k) && k.slice(1) + ":" + v;
      if (trio && seen[trio]) { seen[trio].n.unshift(SQ_STAT[k[0]]); return; }
      const x = { n: [], last: sqKey(k), k, v };
      if (trio) seen[trio] = x;
      out.push(x);
    });
  return out.map(x => {
    if (!x.n.length) return `${x.last} ${sqVal(x.k, x.v)}`;
    const names = ["a", "d", "h"].map(c => SQ_STAT[c]).filter(n => x.n.includes(n) || n === SQ_STAT[x.k[0]]);
    return `${names.join(", ")} ${SQ_TGEN[x.k.slice(1)]} ${sqVal(x.k, x.v)}`;
  }).join("; ");
}
function sqFace(id, cls) { return gimg("hero", id, "face " + (cls || "")) || icon("crown"); }
function sqBeastImg(n, cls) { return tImg(`Дух Зверя «${n}»`, cls) || icon("moon"); }
function sqTroopImg(t, cls) { return tImg(SQ_T[t], cls) || icon("helmet"); }
function sqCellImg(gid, i, s) {
  const g = SQ.groups()[gid], base = { 1: 301, 4: 304, 5: 305, 10: 306, 14: 307 }[g.kind];
  const part = g.kind === 1 ? g.cells[i][2] : g.kind === 5 ? 1 : g.part;
  return gimg("item", base * 1000 + (s || g.stars[0]) * 100 + part) || tImg({ 1: "Арсенал", 4: "Самоцвет", 5: "Ультрасамоцвет", 10: "Кристалл", 14: "Руна" }[g.kind]) || icon("gem");
}
const SQ_GEAR_N = ["Оружие", "Верхняя Одежда", "Брюки", "Ранец", "Украшение", "Ботинки"];
function sqStar(s) { return s ? `<i class="sq-st">${s}★</i>` : ""; }
// список чисел для select
function sqOpts(list, sel) { return list.map(([v, n]) => `<option value="${v}" ${String(v) === String(sel) ? "selected" : ""}>${esc(n)}</option>`).join(""); }
function sqRange(a, b, f, step = 1) { const o = []; for (let i = a; i <= b; i += step) o.push([i, f ? f(i) : String(i)]); return o; }

const SQP = {
  S: null, R: null, stat: "a", foe: null, where: "",

  init() {
    this.S = SQ.norm(store("squad") || this.first());
    const o = store("squadFoe") || {};
    this.foe = o.foe || `p${Math.max(1, SQ.level(SQ.calc(this.S)).i)}-${SQ_BEATS[this.S.t] || 1}`; this.where = o.where || "";
    const b = $("#squadBody");
    b.addEventListener("click", e => this.click(e));
    b.addEventListener("change", e => this.change(e));
    this.draw();
    if (SHARE.guest) this.open("guest");   // открыли ссылку на чужой отряд
  },
  // первый заход: ступень «Старт» и всё, что уже указано в калькуляторах
  first() {
    const S = SQ.preset(1, 3);
    this.account(S).filter(x => x.val).forEach(x => x.put(S));
    return S;
  },
  /* что сайт уже знает об игроке: {n — источник, img, val — что подставится ("" — не указано), go — где указать, put — запись в отряд} */
  account(S) {
    const city = PLAN.city(), lv = PLAN.cityLevels(), D = SQ.D(), K = DATA.grow ? DATA.grow.refine.kinds : [], out = [];
    const shine = D.honor.filter(([id]) => lv[id] >= 36).length;
    out.push({ n: "Здания", img: gimg("bld", CASTLE) || icon("castle"), go: "build",
      val: Object.keys(city).length ? `Дворец ${lvName(CASTLE, lv[CASTLE] || 1)}, Зал Войны ${lv["407000"] || 0} ур.${shine ? `, Сияние ${shine} ${plural(shine, "здания", "зданий", "зданий")}` : ""}` : "",
      put: s => { s.castle = lv[CASTLE] || s.castle; s.hall = lv["407000"] || s.hall; SQE.act("honorCity", s); } });
    const own = PLAN.techLevels(), tech = Object.fromEntries(Object.keys(D.techs).filter(id => own[id]).map(id => [id, own[id]])), tn = Object.keys(tech).length;
    out.push({ n: "Исследования", img: gimg("bld", ACADEMY) || icon("flask"), go: "tech", val: Object.keys(PLAN.techLv()).length && tn ? `${tn} ${plural(tn, "боевая технология", "боевые технологии", "боевых технологий")}` : "",
      put: s => { s.tech = tech; s.acad = lv[ACADEMY] || s.acad; } });
    const rl = (store("refine") || {}).lv || {}, ref = K.map(k => (rl[k[0]] || [0])[0] || 0);
    out.push({ n: "Мастерство", img: tImg("Магическая Руда") || icon("star"), go: "refine", val: ref.some(Boolean) ? K.map((k, i) => ref[i] && `${k[1].replace("Мастерство ", "").replace("Реликвий Святой", "Реликвий")} ${ref[i]}`).filter(Boolean).join(", ") : "",
      put: s => { s.ref = s.ref.map((x, i) => ref[i] || x); } });
    const by = (store("talent") || {}).by || {}, mine = S.hero.filter(h => h && Object.keys((by[h.id] || {}).cur || {}).length);
    out.push({ n: "Способности героев марша", img: tImg("Очки Способностей") || icon("crown"), go: "talent", val: mine.length ? mine.map(h => DATA.heroes.find(x => x.id === h.id).n).join(", ") : "",
      put: s => s.hero.forEach(h => { if (h && Object.keys((by[h.id] || {}).cur || {}).length) h.nd = Object.assign({}, by[h.id].cur); }) });
    const vip = vipLv();
    out.push({ n: "VIP", img: icon("crown"), go: "acc", val: vip ? `${vip} — ${sqList(D.vip[vip]) || "боевых бонусов ещё нет, они с 9-го"}` : "", put: s => { s.vip = vip; } });
    return out;
  },
  save() { store("squad", this.S); },
  list() { return (store("squads") || []).filter(x => x && x.S); },
  set(S) { this.S = SQ.norm(S); this.save(); this.draw(); if (this.ed) this.drawEd(); },

  /* ---------- страница ---------- */
  draw() {
    const S = this.S, R = (this.R = SQ.calc(S));
    $("#squadBody").innerHTML = `
      <div class="card sq-top">
        <label class="sq-f"><span>Род войск</span><span class="sq-sel">${sqTroopImg(S.t)}<select data-sqp="t">${sqOpts([1, 2, 3, 4].map(t => [t, SQ_T[t]]), S.t)}</select></span></label>
        <label class="sq-f"><span>Войска</span><select data-sqp="tier">${sqOpts(SQ.tiers(S.t).map(t => [t, `Т${t} ${SQ.army(S.t, t).n}`]), S.tier)}</select></label>
        <label class="sq-f"><span>Заполнить готовым</span><select data-sqp="preset">${sqOpts([["", "выбрать…"], [1, "Старт"], [2, "Середина"], [3, "Сильный"], [4, "Максимум"], [0, "Пустой отряд"]], "")}</select></label>
        <label class="sq-f"><span>Мои отряды</span><select data-sqp="load">${sqOpts([["", this.list().length ? "открыть…" : "пока нет"], ...this.list().map((x, i) => [i, x.n])], "")}</select></label>
        <div class="sq-act"><button type="button" class="btn s" data-sqa="acc">${icon("castle")}Из моего аккаунта</button>
          <button type="button" class="btn ghost s" data-sqa="save">${icon("down")}Сохранить</button>
          <button type="button" class="btn ghost s" data-sqa="share">${icon("spark")}Поделиться</button>
          ${this.list().length ? `<button type="button" class="btn ghost s" data-sqa="mine">Управлять</button>` : ""}</div>
      </div>
      <div class="sq-cols"><div class="sq-board">${this.board(S, R)}</div><aside class="sq-res">${this.result(S, R)}</aside></div>
      <div class="sq-grid"><div class="sq-col">${this.versus(R)}${this.scenarios(R)}</div><div class="sq-col">${this.adviceCard(S, R)}</div></div>
      ${this.duelCard(R)}
      ${this.sources(R)}
      <details class="card more sq-how"><summary>Как считаем и чего не знаем</summary>
        <ul>
          <li><b>Бонусы</b> — из таблиц игры: складываются «всем юнитам» и «своему роду», как в отчёте о бое.</li>
          <li><b>Формулы боя в данных игры нет</b>, её считает сервер. Сила здесь — оценка: удар × стойкость. Она честно сравнивает отряды между собой, но не предсказывает точные потери.</li>
          <li><b>Не учтены:</b> особые эффекты Духов (показаны списком), урон Тактического Манёвра, рамки, титулы и Реликвии Святой — их проценты впишите в «Реликвии и прочее».</li>
          <li><b>Цена шагов</b> — из таблиц игры. Для «выгоднее всего» материалы переведены в очки событий: Усилитель — 1 000, Редкий — 5 000, Точный — 10 000, опыт вещей — 10 за единицу, ускорения — 15 за минуту. Цен Пробуждения, Духов и Наследия в таблицах нет; у Яшмы и Даров другая шкала — их сравнивайте сами.</li>
          <li><b>Не сверено с экраном игры:</b> раскладка генов Духа — наша, самая выгодная по Атаке и Защите; Наследие, Технологии Альянса и Навыки Владыки — доля от максимума.</li>
          <li><b>Точнее всего</b> — вписать свои проценты из отчёта о бое: «Реликвии и прочее» → «Статы из отчёта».</li>
        </ul></details>`;
  },

  tile(id, img, name, val, st, cls) {
    const T = this.S.t, g = st ? (st.a0 || 0) + (st["a" + T] || 0) : 0;
    const more = g ? `${icon("swords")}${sqPct(g)}` : st && st.M ? `${icon("banner")}+${fmtShort(st.M)}` : "";
    return `<button type="button" class="sq-t ${cls || ""}${val ? "" : " off"}" data-sqo="${id}"><span class="sq-ti">${img}</span>
      <span class="sq-tb"><b>${esc(name)}</b><small>${val || "не указано"}</small>${more ? `<em>${more}</em>` : ""}</span></button>`;
  },
  part(id) { const p = this.R.parts.find(x => x[0] === id); return p ? p[2] : null; },
  // «6★», «6–8★» и «М3» по группе ячеек
  groupText(ids) {
    const G = SQ.groups(), ss = [], ms = [];
    ids.forEach(id => { const st = this.S.eq[id]; if (st) G[id].cells.forEach((_, i) => { const c = SQ.cell(st, i); if (c.s) { ss.push(c.s); ms.push(c.m); } }); });
    if (!ss.length) return "";
    const a = Math.min(...ss), b = Math.max(...ss), m = Math.max(...ms);
    return `${a === b ? a : `${a}–${b}`}★ × ${ss.length}${m ? ` · мод. ${m}` : ""}`;
  },

  board(S, R) {
    const own = S.t === 4 ? 1 : S.t, D = SQ.D(), others = [1, 2, 3].filter(x => x !== own);
    const heroes = S.hero.map((h, i) => {
      const H = h && DATA.heroes.find(x => x.id === h.id), f = h && D.heroes[h.id].f[h.f];
      return `<button type="button" class="sq-h${h ? ` fac-${FAC_N[H.fac] || 0}` : " off"}" data-sqo="hero${i}">
        ${h ? `${sqFace(h.id)}${sqStar(f[0])}<b>${esc(H.n)}</b><small>+${f[1]}${h.nd ? " · спос. свои" : h.dep ? ` · спос. ${h.dep}` : ""}</small>` : `<span class="sq-plus">+</span><b>Герой</b><small>выбрать</small>`}</button>`;
    }).join("");
    const beast = (b, id, n) => {
      const B = b && SQ.beast(b.id);
      return `<button type="button" class="sq-h beast${B ? "" : " off"}" data-sqo="${id}">${B ? `${sqBeastImg(B.n)}${sqStar(b.s)}<b>${esc(B.n)}</b><small>${n}${b.lv ? ` · ур. ${b.lv}` : ""}</small>` : `<span class="sq-plus">+</span><b>${n}</b><small>выбрать</small>`}</button>`;
    };
    const charmN = Object.values(S.charm.n).reduce((s, x) => s + (+x || 0), 0), exN = Object.keys(S.charm.ex).length;
    const homeN = Object.keys(S.home).length, bondN = Object.values(S.bond).filter(Boolean).length;
    const jadeN = S.jade.reduce((s, x) => s + (x[3] || 0), 0);
    const lvT = g => { const v = [g.l, ...Object.values(g.c)].filter(x => x != null); const a = Math.min(...v), b = Math.max(...v); return b ? (a === b ? `${b} ур.` : `${a}–${b} ур.`) : ""; };
    const refV = S.ref.filter(Boolean);
    const gemSt = SQ.groupStats(S, "gem" + own), gem2 = {}; others.forEach(x => SQ.add(gem2, SQ.groupStats(S, "gem" + x)));
    const skinN = Object.values(S.skin || {}).filter(Boolean).length;
    const manN = Object.values(S.man || {}).filter(x => +x).length, techN = Object.keys(S.tech || {}).length;
    const sec = (ic, n, body, cls) => `<section class="sq-sec"><h3>${pic(ic, "ch") || icon(ic)}${n}</h3><div class="${cls}">${body}</div></section>`;
    return sec("hero", "Герои и Дух в марше", heroes + beast(S.beast, "beast", "Дух Зверя") + beast(S.help, "help", "Помощник"), "sq-heroes")
      + sec("team", "Войска", this.tile("army", sqTroopImg(S.t), `Т${S.tier} ${SQ.army(S.t, S.tier).n}`, `${fmt(R.rows[0].n)}${R.rows.length > 1 ? ` + ${R.rows.slice(1).map(r => `${fmtShort(r.n)} Т${r.tier}`).join(", ")}` : ""}`)
        + this.tile("castle", gimg("bld", CASTLE) || icon("castle"), "Размер марша", `${fmt(R.march)}`), "sq-tiles")
      + sec("gear", "Снаряжение Владыки",
        this.tile("gear", sqCellImg("gear", 0, (S.eq.gear || {}).s), "Снаряжение", this.groupText(["gear"]), this.part("gear"))
        + this.tile("gem", sqCellImg("gem" + own, 0, (S.eq["gem" + own] || {}).s), `Самоцветы: ${SQ_T[own].toLowerCase()}`, this.groupText(["gem" + own]), gemSt)
        + this.tile("ultra", sqCellImg("ultra", 0, (S.eq.ultra || {}).s), "Ультрасамоцветы", this.groupText(["ultra"]), this.part("ultra"))
        + this.tile("cry", sqCellImg("cry" + own, 0, (S.eq["cry" + own] || {}).s), "Кристаллы", this.groupText(["cry1", "cry2", "cry3"]), this.part("cry"))
        + this.tile("rune", sqCellImg("rune1", 0, (S.eq.rune1 || {}).s), "Руны", this.groupText(["rune1", "rune2", "rune3"]), this.part("rune"))
        + this.tile("jade", tImg("Яшма") || icon("gem"), "Яшма", jadeN ? `${jadeN} шт.` : "", this.part("jade"))
        + this.tile("ref", tImg("Магическая Руда") || icon("star"), "Мастерство", refV.length ? `${Math.min(...refV)}–${Math.max(...refV)} ур.` : "", this.part("ref"))
        + this.tile("gem2", sqCellImg("gem" + others[0], 0, (S.eq["gem" + others[0]] || {}).s), "Другие самоцветы", this.groupText(others.map(x => "gem" + x)), gem2), "sq-tiles")
      + sec("heroes", "Герои без марша",
        this.tile("charm", gimg("item", 314001) || icon("horseshoe"), "Обереги", charmN || exN ? `${charmN} шт., особых ${exN}` : "", this.part("charm"))
        + this.tile("home", sqFace(506560), "Герои Развития", homeN ? `${homeN} ${plural(homeN, "герой", "героя", "героев")}` : "", this.part("home"))
        + this.tile("bond", pic("team") || icon("heal"), "Связи героев", bondN ? `${bondN} из ${D.bonds.length}` : "", this.part("bond"))
        + this.tile("skin", tImg("Карта выбора Героя (5★)") || icon("star"), "Облики героев", skinN ? `${skinN} ${plural(skinN, "облик", "облика", "обликов")}` : "", this.part("skin")), "sq-tiles")
      + sec("castle", "Крепость и Владыка",
        this.tile("acad", gimg("bld", 403000) || icon("flask"), "Академия", S.tech ? `${techN} ${plural(techN, "технология", "технологии", "технологий")}` : S.acad ? `изучено до ${S.acad} ур.` : "", this.part("acad"))
        + this.tile("trove", tImg("Маска Бездны") || icon("crown"), "Наследие Предков", S.trove ? `${S.trove}%` : "", this.part("trove"))
        + this.tile("glory", tImg("Знак Престижа") || icon("star"), "Престиж", lvT(S.glory), this.part("glory"))
        + this.tile("honor", tImg("Энергилит") || icon("spark"), "Сияние зданий", lvT(S.honor), this.part("honor"))
        + this.tile("saint", tImg("Церковь и Святая") || icon("heal"), "Церковь", lvT(S.saint), this.part("saint"))
        + this.tile("ally", tImg("Подарок Альянса") || icon("banner"), "Технологии Альянса", S.ally ? `${S.ally}%` : "", this.part("ally"))
        + this.tile("lord", tImg("Опыт Владыки") || icon("crown"), "Навыки Владыки", S.lord ? `${S.lord}%` : "", this.part("lord"))
        + this.tile("man", tImg("Древний Дворец") || icon("info"), "Реликвии и прочее", S.fix && S.fix.on ? "статы из отчёта" : [S.vip ? `VIP ${S.vip}` : "", manN || S.office ? "указано" : ""].filter(Boolean).join(" · "), ["man", "office", "vip"].reduce((a, k) => SQ.add(a, this.part(k) || {}), {})), "sq-tiles");
  },

  // роль рода войск и куда ушла прокачка: в урон или в стойкость
  role(R) {
    const r = R.rows[0], q = SQ.hit(r, 0) / r.u.atk / (SQ.hold(r, 0) / (r.u.def + r.u.hp));
    const [ic, n] = { 1: ["shield", "Щит"], 2: ["horseshoe", "Таран"], 3: ["bow", "Урон издали"], 4: ["wheel", "Обоз"] }[r.t];
    return [ic, n, q > 1.35 ? "бонусы — в урон" : q < 0.75 ? "бонусы — в стойкость" : "урон и стойкость в балансе"];
  },
  result(S, R) {
    const r = R.rows[0], p = r.p, T = R.T, L = SQ.level(R), [ic, rn, rd] = this.role(R), fix = S.fix && S.fix.on;
    const row = (k, base) => {
      const v = p[k];
      return `<tr><th>${icon(...SQ_STAT_IC[k])}${k === "r" ? "Снижение урона" : SQ_STAT[k]}${base ? `<small>${fmt(base * (1 + v / 100))} у бойца</small>` : ""}</th><td class="v">${sqPct(v)}</td>
        <td>${fix ? "—" : sqPct(T[k + 0] || 0)}</td><td>${fix ? "—" : sqPct(T[k + r.t] || 0)}</td></tr>`;
    };
    const cost = {}, u = R.rows; let time = 0, heal = 0, pw = 0, load = 0;
    u.forEach(x => { addCost(cost, x.u.c, x.n); time += x.u.time * x.n; heal += x.u.ht * x.n; pw += x.u.pw * x.n; load += x.u.load * x.n * (1 + x.p.l / 100); });
    const eff = SQ.beastEffects(S);
    return `<div class="card sq-sum">
      <div class="sq-lv"><div class="sq-lvh"><b>${esc(SQ_LV[L.i] || "Начало")}</b><span class="sq-role" title="${esc(rd)}">${icon(ic)}${rn}</span></div>
        <div class="sq-gauge"><i style="width:${L.pct.toFixed(1)}%"></i>${(L.marks || []).slice(0, 3).map((m, i) => `<s style="left:${m.toFixed(1)}%" title="${SQ_LV[i + 1]}"></s>`).join("")}</div>
        <small>Развитие ${Math.round(L.pct)} из 100 · ${rd}</small></div>
      <div class="tbl-wrap"><table class="sq-stats"><thead><tr><th></th><th>Итого</th><th>всем</th><th>${esc(SQ_T[r.t].toLowerCase())}</th></tr></thead>
        <tbody>${row("a", r.u.atk)}${row("d", r.u.def)}${row("h", r.u.hp)}${row("m")}${row("r")}</tbody></table></div>
      <div class="stats sq-mini">
        ${stat("Марш", fmt(R.total), R.total !== R.march ? `вмещает ${fmtShort(R.march)}` : "", "", "banner", "c-wood")}
        ${stat("Рейд", fmtShort(R.rally), "", "", "horseshoe", "c-accent")}
        ${stat("Сила войск", fmtShort(pw), "", "", "bolt", "c-gold")}
        ${stat("Увезёт", fmtShort(load), "ресурсов", "", "wheel", "c-food")}
      </div>
      <details class="more"><summary>Обучить и вылечить такой марш</summary>${costChips(cost)}
        <p class="hint">Обучение без бонусов — ${fmtHuman(time)}, лечение всех — ${fmtHuman(heal)}. Со своей скоростью — в расчётах «Обучение войск» и «Лечение».</p></details>
      ${r.t === 4 ? `<details class="more" open><summary>Скорость сбора</summary>${[1, 2, 3, 4].map(i => `<span class="chip">${RES_SQ[i]} ${sqPct((T.S || 0) + (T["S" + i] || 0))}</span>`).join(" ")}</details>` : ""}
      ${eff.length ? `<details class="more" open><summary>Особые эффекты Духов</summary><ul class="sq-eff">${eff.map(([n, d, v]) => `<li><b>${esc(n)}</b> ${esc(d)} — ${trim(v)}%</li>`).join("")}</ul></details>` : ""}
    </div>`;
  },

  // слова к соотношению сил
  verdict(k) {
    if (k >= 1.5) return ["ok", "уверенная победа"];
    if (k >= 1.12) return ["ok", "скорее победа"];
    if (k > 0.9) return ["mid", "на равных"];
    if (k > 0.67) return ["bad", "скорее поражение"];
    return ["bad", "не нападайте"];
  },
  versus(R) {
    const t = R.rows[0].t, p = R.rows[0].p;
    const cards = [1, 2, 3].map(x => {
      const k = SQ.duel(R, SQ.mirror(R, x)).k, v = (k - 1) * 100;
      const [cls] = Math.abs(v) < 2 ? ["mid"] : v > 0 ? ["ok"] : ["bad"];
      const why = SQ.beats(t, x) ? `ваша жертва: урон +${SQ_ADV}%${p.x ? `, атака ещё ${sqPct(p.x)}` : ""}`
        : SQ.beats(x, t) ? `бьёт вас с преимуществом +${SQ_ADV}%` : "без преимущества";
      return `<div class="sq-vs ${cls}">${sqTroopImg(x)}<b>${SQ_T[x]}</b><strong>${Math.abs(v) < 2 ? "равны" : v > 0 ? `сильнее на ${Math.round(v)}%` : `слабее на ${Math.round((1 / k - 1) * 100)}%`}</strong><small>${why}</small></div>`;
    }).join("");
    const best = [1, 2, 3].map(x => [x, SQ.duel(R, SQ.mirror(R, x)).k]).sort((a, b) => b[1] - a[1]);
    return `<section class="card"><h2>${icon("swords")}Против кого лучше</h2>
      <p class="hint">Соперник с такой же прокачкой и размером марша, но другим родом войск.</p>
      <div class="sq-vsr">${cards}</div>
      <p class="sq-tip">${icon("bulb")}<span>${t === 4 ? "Транспорт проигрывает всем боевым родам: берите его для сбора." : `Ищите <b>${SQ_T[best[0][0]].toLowerCase()}</b>, избегайте <b>${{ 1: "пехоты", 2: "наездников", 3: "стрелков" }[best[2][0]]}</b> своего уровня. Разница в прокачке решает больше треугольника.`}</span></p></section>`;
  },

  foes() {
    const o = [];
    for (const t of [1, 2, 3]) for (const l of [1, 2, 3, 4]) o.push([`p${l}-${t}`, `${SQ_T[t]} · ${SQ_LV[l].toLowerCase()}`]);
    return o.concat(this.list().map((x, i) => [`s${i}`, `мой: ${x.n}`]));
  },
  foeState() {
    let m;
    if ((m = /^s(\d+)$/.exec(this.foe)) && this.list()[m[1]]) return SQ.norm(this.list()[m[1]].S);
    m = /^p(\d)-(\d)$/.exec(this.foe) || [0, 2, 1];
    return SQ.preset(+m[1], +m[2]);
  },
  // блок свёрнут; открытые помнит до ухода со страницы, потому что страница перерисовывается целиком
  fold(k, title, note, body) {
    return `<details class="card fold" ontoggle="SQP.opened.${k}=this.open" ${this.opened[k] ? "open" : ""}><summary><b>${title}</b><small>${note}</small></summary><div>${body}</div></details>`;
  },
  opened: {},
  duelCard(R) {
    const F = SQ.calc(this.foeState()), d = SQ.duel(R, F, this.where), [cls, txt] = this.verdict(d.k);
    const a = R.rows[0], b = F.rows[0], share = Math.max(6, Math.min(94, d.k * d.k / (1 + d.k * d.k) * 100));
    const cmp = [["Марш", R.total, F.total, fmtShort], ["Атака", a.p.a, b.p.a, v => sqPct(v)], ["Защита", a.p.d, b.p.d, v => sqPct(v)], ["ОЗ", a.p.h, b.p.h, v => sqPct(v)],
      ["Урон", a.p.m, b.p.m, v => sqPct(v)], ["Снижение урона", a.p.r, b.p.r, v => sqPct(v)], ["Войска", a.tier, b.tier, v => "Т" + v]];
    const x = d.k < 1 ? 1 / d.k : d.k, times = sqTimes(x);
    const need = x < 1.05 ? "Силы почти равны: решат герои, Духи и удача." : d.k < 1 ? `Соперник сильнее в ${times}.` : `Вы сильнее в ${times}.`;
    return this.fold("duel", "Проверить на сопернике", "хватит ли сил против его войск", `
      <div class="sq-fr"><label class="sq-f"><span>Соперник</span><select data-sqp="foe">${sqOpts(this.foes(), this.foe)}</select></label>
        <label class="sq-f"><span>Где бой</span><select data-sqp="where">${sqOpts([["", "в поле"], ["c", "я атакую крепость"], ["g", "я обороняю крепость"]], this.where)}</select></label></div>
      <div class="sq-duel ${cls}"><div class="sq-dh"><span>${sqTroopImg(a.t)}Вы</span><b>${txt}</b><span>Соперник${sqTroopImg(b.t)}</span></div>
        <div class="sq-db"><i style="width:${share.toFixed(0)}%"></i></div>
        <p>${need}${d.k >= 1.12 ? ` ${d.left > .85 ? "Потери будут небольшими." : d.left > .6 ? "Потеряете часть марша." : "Победа дорогой ценой."}` : ""}</p></div>
      <table class="sq-cmp"><tbody>${cmp.map(([n, x, y, f]) => `<tr><td class="${x > y * 1.02 ? "best" : ""}">${f(x)}</td><th>${n}</th><td class="${y > x * 1.02 ? "best" : ""}">${f(y)}</td></tr>`).join("")}</tbody></table>`);
  },

  // занятия отряда: [иконка, название, оценка отряда, совет]
  scen(R) {
    const n = R.total || 1, hit = c => SQ.force(R, null, c).hit, hold = c => SQ.force(R, null, c).hold;
    const load = R.rows.reduce((s, r) => s + r.n * r.u.load * (1 + r.p.l / 100), 0);
    const ea = 1 + (R.T.ea0 || 0) / 100 / (1 + R.rows[0].p.a / 100);
    return { pvp: Math.sqrt(hit("") * hold("")), siege: Math.pow(hit("c"), .6) * Math.pow(hold("c"), .4), def: Math.pow(hit("g"), .35) * Math.pow(hold("g"), .65),
      rally: Math.sqrt(hit("c") * ea / n * hold("c") / n) * (R.rally + R.total), pve: Math.pow(hit("v"), .7) * Math.pow(hold("v"), .3), fire: hit("v"), load };
  },
  scenMax() {
    if (this._sm) return this._sm;
    const lo = {}, hi = {};
    for (const t of [1, 2, 3, 4]) {
      const a = this.scen(SQ.calc(SQ.preset(4, t))), e = SQ.empty(t); e.tier = 1; e.castle = 1; e.hall = 1;
      const b = this.scen(SQ.calc(e));
      for (const k in a) { hi[k] = Math.max(hi[k] || 0, a[k]); lo[k] = Math.min(lo[k] || Infinity, b[k]); }
    }
    return (this._sm = { lo, hi });
  },
  // byTroop — сравнить с лучшим родом войск на максимуме (страница «Сетапы»), иначе — с пустым и лучшим отрядом
  scenarios(R, byTroop) {
    const v = this.scen(R), { lo, hi } = this.scenMax(), t = R.rows[0].t, T = R.T, mix = R.rows.length > 1;
    const pct = k => byTroop ? v[k] / hi[k] * 100 : Math.max(2, Math.min(100, Math.log(v[k] / lo[k]) / Math.log(hi[k] / lo[k]) * 100));
    const rows = [
      ["pvp", tImg("Обсидиановые Войны") || icon("swords"), "Бой с игроком в поле", mix ? "непрофильные войска ослабляют марш" : "решают марш и статы"],
      ["siege", tImg("Битва за Сумеречный Град") || icon("castle"), "Атака крепости", T.ca0 || T["ca" + t] || T.pa0 ? `особый бонус ${sqPct((T.ca0 || 0) + (T["ca" + t] || 0) + (T.pa0 || 0) + (T["pa" + t] || 0))} к Атаке` : "помогут линия «Осада» и Дух 10★"],
      ["def", gimg("bld", 419000) || icon("shield"), "Оборона и подкрепление", t === 1 ? "пехота держит удар дольше всех" : "пехота держится лучше"],
      ["rally", tImg("Зал Войны") || icon("banner"), "Вести рейд", `в рейд войдёт ещё ${fmtShort(R.rally)}`],
      ["pve", tImg("Квилла") || icon("moon"), "Падшие и Квиллы", T.va0 ? `бонус против них ${sqPct(T.va0)}` : "помогут линия «Охота» и Виктор"],
      ["fire", tImg("Осада «Адского Пламени»") || icon("fuel"), "Осада Адского Пламени", t === 1 || t === 4 ? "наездники и стрелки бьют сильнее" : "важна только Атака — подходит"],
      ["load", tImg("Транспорт") || icon("wheel"), "Сбор ресурсов", t === 4 ? `увезёт ${fmtShort(v.load)}` : "транспорт увезёт больше"],
    ];
    return `<section class="card"><h2>${icon("star")}На что способен</h2>
      <div class="sq-sc">${rows.map(([k, img, n, tip]) => { const p = pct(k); return `<div class="sq-s"><span class="sq-si">${img}</span><b>${n}</b><span class="sq-sb"><i class="${p > (byTroop ? 92 : 72) ? "ok" : p > (byTroop ? 75 : 50) ? "mid" : "bad"}" style="width:${p.toFixed(0)}%"></i></span><small>${tip}</small></div>`; }).join("")}</div>
      ${byTroop ? "" : `<div class="sq-act"><button type="button" class="btn ghost s" data-sqa="hunt">${tImg("Квилла", "ch") || icon("moon")}Каких монстров потянет</button><button type="button" class="btn ghost s" data-sqa="ladder">${tImg("Осада «Адского Пламени»", "ch") || icon("fuel")}Лесенка на Пламя</button></div>`}
      <p class="hint">${byTroop ? "Полоса — сравнение с лучшим для этого дела родом войск на той же прокачке." : "Полоса — насколько отряд близок к лучшему возможному для этого дела."}</p></section>`;
  },

  adviceCard(S, R) {
    const rate = store("squadSort") === "rate", all = SQ.advice(S, R), val = x => (x.P.free ? Infinity : x.rate);
    const A = (this.adv = (rate ? all.filter(val).sort((a, b) => val(b) - val(a)) : all).slice(0, 8));
    const key = x => (rate ? Math.min(val(x), 1e9) : x.gain), top = A.length ? Math.max(...A.filter(x => !x.P.free || !rate).map(key), 1e-9) : 1;
    const none = rate ? all.filter(x => !val(x)).slice(0, 4).map(x => `${x.label} (+${sqNum(x.gain)}%)`) : [];
    return `<section class="card"><div class="sq-srch"><h2>${icon("arrow")}Что усилит</h2>
        <select data-sqp="sort" aria-label="Порядок советов">${sqOpts([["gain", "сильнее всего"], ["rate", "выгоднее всего"]], rate ? "rate" : "gain")}</select></div>
      ${A.length ? `<div class="sq-adv">${A.map((x, i) => `<button type="button" class="sq-a" data-sqadv="${i}" title="Применить к отряду"><b>${esc(x.label)}</b>
        <span class="sq-sb"><i class="ok" style="width:${Math.max(4, Math.min(1, key(x) / top) * 100).toFixed(0)}%"></i></span><em>+${sqNum(x.gain)}%</em>
        <span class="sq-cost">${SQ.priceHtml(x.P)}${x.rate ? `<span class="sq-co pt" title="Цена в очках событий">${x.P.miss.length ? "от " : ""}${fmtShort(x.P.pts)} очков</span>` : ""}</span></button>`).join("")}</div>
      <p class="hint">${rate ? "Выгода — прирост силы на одно потраченное очко. Материалы разные, поэтому меряем их очками, которые игра даёт за них в событиях."
        : "Прирост силы отряда за один шаг и его цена."} Время — без бонусов скорости. Нажмите — шаг применится.</p>
      ${none.length ? `<p class="hint">Цены в очках нет: ${esc(none.join("; "))}.</p>` : ""}
      <div class="sq-act"><button type="button" class="btn ghost s" data-sqa="stock">${tImg("Сундук с Материалами", "ch") || icon("scales")}Потратить запас</button></div>`
    : `<p class="hint">${rate && all.length ? "Для оставшихся шагов цены в таблицах нет — смотрите «сильнее всего»." : "Всё на максимуме — усиливать нечего."}</p>`}</section>`;
  },

  sources(R) {
    const k = this.stat, t = R.rows[0].t;
    const rows = R.parts.map(([id, n, st]) => [id, n, k === "M" ? st.M || 0 : (st[k + 0] || 0) + (st[k + t] || 0)]).filter(x => x[2] > 0).sort((a, b) => b[2] - a[2]);
    if (k === "M") { rows.push(["castle", "Сумеречный Дворец", SQ.D().march[this.S.castle - 1]]); rows.sort((a, b) => b[2] - a[2]); }
    const sum = rows.reduce((s, x) => s + x[2], 0) || 1, top = rows.length ? rows[0][2] : 1;
    const open = { gem: "gem", abil: "hero0", hero: "hero0", office: "man", vip: "man" };
    return this.fold("src", "Откуда статы", "что сколько даёт", `<div class="sq-srch">
        <select data-sqp="stat" aria-label="Какой бонус показать">${sqOpts(Object.entries(SQ_STAT), k)}</select></div>
      <div class="sq-src">${rows.map(([id, n, v]) => `<button type="button" class="sq-r" data-sqo="${open[id] || id}"><b>${esc(n)}</b><span class="sq-sb"><i style="width:${(v / top * 100).toFixed(1)}%"></i></span>
        <em>${k === "M" ? fmt(v) : sqPct(v)}</em><small>${Math.round(v / sum * 100)}%</small></button>`).join("") || `<p class="hint">Пока ничего не даёт этого бонуса.</p>`}</div>`);
  },

  /* ---------- события страницы ---------- */
  click(e) {
    const o = e.target.closest("[data-sqo]"), a = e.target.closest("[data-sqa]"), v = e.target.closest("[data-sqadv]");
    if (o) return this.open(o.dataset.sqo);
    if (v) return this.set(this.adv[+v.dataset.sqadv].S);
    if (!a) return;
    if (a.dataset.sqa === "save") {
      const n = prompt("Название отряда:", this.S.n && !SQ_LV.includes(this.S.n) ? this.S.n : `${SQ_T[this.S.t]} Т${this.S.tier}`);
      if (!n || !n.trim()) return;
      const name = n.trim().slice(0, 40);
      this.S.n = name;
      this.keep(name, this.S);
      this.save(); this.draw();
      SHARE.toast(`Отряд «${name}» сохранён`);
    } else if (a.dataset.sqa === "mine") this.open("mine");
    else if (a.dataset.sqa === "acc") this.open("acc");
    else if (a.dataset.sqa === "hunt" || a.dataset.sqa === "ladder") searchCalc("hunt", { hunt: { kind: a.dataset.sqa === "hunt" ? "quill" : "fire", who: "" } });
    else if (a.dataset.sqa === "stock") searchCalc("stock");
    else if (a.dataset.sqa === "share") SHARE.squad(this.S);
  },
  // записать отряд в «Мои отряды» (одно имя — одна запись); возвращает его номер в списке
  keep(name, S) {
    let l = this.list();
    const i = l.findIndex(x => x.n === name), rec = { n: name, S: JSON.parse(JSON.stringify(S)) };
    if (i >= 0) l[i] = rec; else l.push(rec);
    l = l.slice(-20);
    store("squads", l);
    return l.findIndex(x => x.n === name);
  },
  change(e) {
    const k = e.target.dataset.sqp, v = e.target.value;
    if (!k) return;
    const S = this.S;
    if (k === "t") return this.troop(+v);
    if (k === "tier") { S.tier = +v; return this.edited(); }
    if (k === "preset" && v !== "") return this.set(+v ? SQ.preset(+v, S.t) : SQ.empty(S.t));
    if (k === "load" && v !== "") return this.set(JSON.parse(JSON.stringify(this.list()[+v].S)));
    if (k === "sort") store("squadSort", v);
    if (k === "stat") this.stat = v;
    if (k === "foe") this.foe = v;
    if (k === "where") this.where = v;
    store("squadFoe", { foe: this.foe, where: this.where });
    this.draw();
  },
  // сменили род: готовую ступень пересобираем, у своего отряда меняем местами самоцветы и кристаллы родов
  troop(t) {
    const S = this.S;
    if (S.lvl) return this.set(SQ.preset(S.lvl, t));
    const o = S.t === 4 ? 1 : S.t, n = t === 4 ? 1 : t;
    for (const g of ["gem", "cry"]) { const x = S.eq[g + o]; S.eq[g + o] = S.eq[g + n]; S.eq[g + n] = x; }
    S.t = t;
    this.set(S);
  },
  edited() { delete this.S.lvl; this.S = SQ.norm(this.S); this.save(); this.draw(); },
};

PAGES.squad = { init() {
  if (!DATA.squad) { $("#squadBody").innerHTML = `<div class="card"><p class="hint">Данные отряда не загрузились — обновите страницу.</p></div>`; return; }
  SQP.init();
} };
