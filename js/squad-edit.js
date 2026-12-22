/* Окна настройки отряда: по плитке на странице «Отряд» открывается своё окно. Каждое поле — data-e="путь" в состоянии
   отряда, каждая кнопка — data-ea="действие:аргумент"; после правки пересчитываются и окно, и страница. */
"use strict";

const SQE = {
  q: "", all: false,

  formOpts(id, sel) { return sqOpts(SQ.D().heroes[id].f.map((x, i) => [i, `${x[0]}★ +${x[1]}`]), sel); },
  f(label, ctl, hint) { return `<label class="sq-f"><span>${label}</span>${ctl}${hint ? `<small>${hint}</small>` : ""}</label>`; },
  sel(path, opts, val, extra) { return `<select data-e="${path}" ${extra || ""}>${sqOpts(opts, val)}</select>`; },
  num(path, val, ph, max) { return `<input type="number" inputmode="decimal" min="0" ${max ? `max="${max}"` : ""} data-e="${path}" value="${val ? esc(String(val)) : ""}" placeholder="${ph || 0}">`; },
  adds(st, t) { const s = sqList(st, t); return s ? `<p class="sq-gain">${icon("spark")}<span>${s}</span></p>` : `<p class="sq-gain off">пока ничего не даёт</p>`; },

  /* ---------- войска и размер марша ---------- */
  army(S) {
    const R = SQP.R, rows = S.rows;
    return { t: "Войска", ic: "helmet", h: `
      <div class="sq-form">${this.f("Род войск", this.sel("t", [1, 2, 3, 4].map(t => [t, SQ_T[t]]), S.t))}
        ${this.f("Тир", this.sel("tier", SQ.tiers(S.t).map(t => [t, `Т${t} ${SQ.army(S.t, t).n}`]), S.tier))}
        ${this.f("Юнитов в марше", this.num("cnt", S.cnt, R.march), "пусто — полный марш")}</div>
      <h4>Другие войска в марше</h4>
      ${rows.map((r, i) => `<div class="sq-form">${this.f("Род", this.sel(`rows.${i}.t`, [1, 2, 3, 4].map(t => [t, SQ_T[t]]), r.t))}
        ${this.f("Тир", this.sel(`rows.${i}.tier`, SQ.tiers(r.t).map(t => [t, "Т" + t]), r.tier))}
        ${this.f("Доля марша", this.sel(`rows.${i}.p`, sqRange(5, 50, v => v + "%", 5), r.p))}
        <button type="button" class="btn ghost s" data-ea="rowDel:${i}">Убрать</button></div>`).join("")}
      ${rows.length < SQ_MAXROWS ? `<button type="button" class="btn ghost s" data-ea="rowAdd">+ Добавить войска</button>` : ""}
      <p class="hint">Бонусы героев и вещей почти все — на один род. Марш из одного рода и тира получает их целиком.</p>` };
  },
  castle(S) {
    const R = SQP.R, rows = R.parts.filter(x => x[2].M).map(x => [x[1], x[2].M]).sort((a, b) => b[1] - a[1]);
    const lv = sqRange(1, 90, l => lvName(CASTLE, l));
    return { t: "Размер марша и рейда", ic: "banner", h: `
      <div class="sq-form">${this.f("Сумеречный Дворец", this.sel("castle", lv, S.castle), `даёт ${fmt(SQ.D().march[S.castle - 1])}`)}
        ${this.f("Зал Войны", this.sel("hall", lv, S.hall), `рейд ${fmt(SQ.D().rally[S.hall - 1])}`)}</div>
      <div class="stats sq-mini">${stat("Марш", fmt(R.march), "", "", "banner", "c-wood")}${stat("Рейд", fmt(R.rally), "", "", "horseshoe", "c-accent")}</div>
      <h4>Из чего складывается марш</h4>
      <ul class="sq-lines"><li><span>Сумеречный Дворец</span><b>${fmt(SQ.D().march[S.castle - 1])}</b></li>${rows.map(([n, v]) => `<li><span>${esc(n)}</span><b>+${fmt(v)}</b></li>`).join("")}</ul>
      <p class="hint">Расширение Марша (+25% и +50%) действует недолго и сюда не входит: прибавку в юнитах впишите в «Реликвии и прочее».</p>` };
  },

  /* ---------- герой марша ---------- */
  hero(S, i) {
    const h = S.hero[i], t = S.t, used = S.hero.map(x => x && x.id);
    const own = SQ.marchHeroes(t), ownIds = new Set(own.map(x => x.id));
    const pool = (this.all ? DATA.heroes.filter(x => SQ.D().heroes[x.id]).map(x => own.find(o => o.id === x.id) || { id: x.id, w: 0 }) : own)
      .map(x => ({ ...x, H: DATA.heroes.find(y => y.id === x.id) }))
      .filter(x => x.H && (!this.q || norm(`${x.H.n} ${x.H.cls} ${x.H.fac}`).includes(norm(this.q))));
    const top = own.length ? own[0].w : 1;
    let head = "";
    if (h) {
      const H = DATA.heroes.find(x => x.id === h.id), lines = SQ.heroLines(h.id);
      const st = SQ.add(SQ.add({}, SQ.heroStats(h.id, h.f, false)), SQ.abilityStats(h.id, h.dep, h.nd));
      const man = (SQ.D().heroes[h.id].man || [])[h.f];
      head = `<div class="sq-cur fac-${FAC_N[H.fac] || 0}">${sqFace(h.id, "big")}<div><b>${esc(H.n)}</b><small>${esc(H.cls)} · ${esc(H.fac)}</small>
          <div class="sq-form">${this.f("Звёзды и Пробуждение", `<select data-e="hero.${i}.f">${this.formOpts(h.id, h.f)}</select>`)}
          ${lines.length ? this.f("Способности", this.sel(`hero.${i}.dep`, [...(h.nd ? [[1, "мои, из калькулятора"]] : []), [0, "не изучены"], [2, "узлы до +2"], [3, "узлы до +3"], [4, "узлы до +4"], [5, "всё дерево"]], h.nd ? 1 : h.dep || 0),
            lines.map(l => (SQ.D().lines[l] || {}).n).filter(Boolean).join(", ")) : ""}</div>
          ${this.adds(st, t)}${man ? `<p class="hint">Тактический Манёвр — ${fmt(man)}% урона.</p>` : ""}
          <div class="sq-act"><button type="button" class="btn ghost s" data-ea="heroAll:${i}">Такое же Пробуждение всем</button><button type="button" class="btn ghost s" data-ea="heroDel:${i}">Убрать</button></div></div></div>`;
    }
    return { t: `Герой ${i + 1} из 5`, ic: "crown", h: `${head}
      <div class="sq-srch"><input type="search" data-eq placeholder="Найти героя" aria-label="Найти героя" value="${esc(this.q)}">
        <select data-eall aria-label="Каких героев показать">${sqOpts([[0, `усиливают: ${SQ_T[t].toLowerCase()}`], [1, "все герои"]], this.all ? 1 : 0)}</select></div>
      <div class="sq-pick">${pool.map(x => `<button type="button" class="sq-p fac-${FAC_N[x.H.fac] || 0}${used.includes(x.id) ? " used" : ""}${h && h.id === x.id ? " on" : ""}" data-ea="heroSet:${i}:${x.id}">
        ${sqFace(x.id)}<b>${esc(x.H.n)}</b><span class="sq-sb"><i style="width:${Math.round(x.w / top * 100)}%"></i></span>${ownIds.has(x.id) ? "" : "<small>не усиливает</small>"}</button>`).join("") || `<p class="hint">Никого не нашлось.</p>`}</div>
      <p class="hint">Полоска — польза для рода войск на максимуме звёзд. Выбор героя, который уже в марше, меняет их местами.</p>` };
  },

  /* ---------- Дух Зверя ---------- */
  beast(S, key = "beast") {
    const b = S[key], help = key === "help", list = SQ.beastsFor(S.t), top = list[0].w, B = b && SQ.beast(b.id);
    const other = (help ? S.beast : S.help) || {};
    const st = help ? SQ.helperStats(b) : SQ.beastStats(b);
    const eff = SQ.beastEffects(S).filter(x => help === x[0].includes("помощник"));
    const head = B ? `<div class="sq-cur">${sqBeastImg(B.n, "big")}<div><b>${esc(B.n)}</b><small>класс ${B.c} · ${B.t ? SQ_T[B.t].toLowerCase() : "все войска"}${B.t2 ? `, особый эффект — ${SQ_T[B.t2].toLowerCase()}` : ""}</small>
        <div class="sq-form">${this.f("Звёзды", this.sel(key + ".s", sqRange(help ? 9 : 1, 11, v => v + "★"), b.s))}
        ${help ? "" : this.f("Уровень", this.sel("beast.lv", sqRange(0, 100, v => (v ? v + " ур." : "нет"), 5), b.lv || 0, b.s < 7 ? "disabled" : ""), b.s < 7 ? "откроется с 7★" : "даёт размер марша")
          + this.f("Гены", this.sel("beast.g", [[0, "нет"], ...B.g.map(([p], i) => [i + 1, `${p} очков`])], b.g || 0, b.s < 7 ? "disabled" : ""), b.s < 7 ? "откроются с 7★" : "выгодная раскладка")}</div>
        ${this.adds(st, S.t)}${eff.map(x => `<p class="hint">${esc(x[1][0].toUpperCase() + x[1].slice(1))} — ${trim(x[2])}%</p>`).join("")}
        <div class="sq-act"><button type="button" class="btn ghost s" data-ea="beastDel:${key}">Убрать</button></div></div></div>` : "";
    return { t: help ? "Дух-помощник" : "Дух Зверя", ic: "moon", h: `${head}${help ? `<p class="hint">Помощник — от 9★. В расчёт идёт только его особый эффект: уровень и гены не действуют.</p>` : ""}
      <div class="sq-pick">${list.map(x => `<button type="button" class="sq-p${b && b.id === x.b.id ? " on" : ""}${other.id === x.b.id ? " used" : ""}" data-ea="beastSet:${key}:${x.b.id}">${sqBeastImg(x.b.n)}
        <b>${esc(x.b.n)}</b><span class="sq-sb"><i style="width:${Math.round(x.w / top * 100)}%"></i></span><small>класс ${x.b.c}${x.b.t2 === S.t ? " · эффект ваш" : ""}</small></button>`).join("")}</div>` };
  },
  help(S) { return this.beast(S, "help"); },

  /* ---------- вещи ---------- */
  cellCtl(gid, path, c) {
    const G = SQ.groups()[gid], n = SQ.lvMax(G.kind, c.s);
    return `${this.sel(path + ".s", [[0, "нет"], ...G.stars.map(s => [s, s + "★"])], c.s, `aria-label="Звёзды"`)}
      ${this.sel(path + ".l", c.s ? sqRange(1, n, v => v + " ур.") : [[0, "—"]], c.s ? Math.min(c.l || n, n) : 0, `aria-label="Уровень" ${c.s ? "" : "disabled"}`)}
      ${G.mod ? this.sel(path + ".m", sqRange(0, 10, v => (v ? "мод. " + v : "без мод.")), c.m, `aria-label="Модификация" ${c.s >= 6 ? "" : "disabled"}`) : ""}`;
  },
  group(S, gid) {
    const G = SQ.groups()[gid], st = S.eq[gid] || { s: 0, l: 0, m: 0 }, own = st.c || {};
    const name = i => (gid === "gear" ? SQ_GEAR_N[G.cells[i][2] - 1] : `${i + 1}-я ячейка`);
    const shared = gid === "gear" || /^rune|ultra/.test(gid);
    return `<section class="sq-g"><header>${sqCellImg(gid, 0, st.s)}<h4>${G.n}</h4><div class="sq-ctl">${this.cellCtl(gid, "eq." + gid, SQ.cell(st, -1))}</div></header>
      ${this.adds(SQ.groupStats(S, gid), shared ? S.t : 0)}
      <details ${Object.keys(own).length ? "open" : ""}><summary>Настроить каждую отдельно</summary>
        <div class="sq-cells">${G.cells.map((cell, i) => { const c = SQ.cell(st, i);
          return `<div class="sq-c${own[i] ? " own" : ""}">${sqCellImg(gid, i, c.s)}<span><b>${name(i)}</b><small>${sqList(SQ.cellStats(G, cell, c)) || "пусто"}</small></span>
          <div class="sq-ctl">${this.cellCtl(gid, `eq.${gid}.c.${i}`, c)}${own[i] ? `<button type="button" class="sq-rst" data-ea="cellRst:${gid}:${i}" title="Как у всей группы" aria-label="Как у всей группы">${icon("back")}</button>` : ""}</div></div>`; }).join("")}</div></details></section>`;
  },
  groupsWin(S, title, ids, hint) { return { t: title, ic: "shield", h: ids.map(id => this.group(S, id)).join("") + `<p class="hint">${hint}</p>` }; },
  modHint: "Списки сверху меняют всю группу разом. Модификация — отдельный уровень 0–10 у вещей от 6★, стоит Модификаторов.",
  own(S) { return S.t === 4 ? 1 : S.t; },
  rest(S) { return [1, 2, 3].filter(x => x !== this.own(S)); },
  gear(S) {
    const o = this.own(S), a = [], d = [];
    SQ.groups().gear.cells.forEach(c => { const n = SQ_GEAR_N[c[2] - 1]; if (c[3].includes("a" + o)) a.push(n); if (c[3].includes("d" + o) || c[3].includes("h" + o)) d.push(n); });
    return this.groupsWin(S, "Снаряжение", ["gear"], `${SQ_T[o]}: Атаку дают ${a.join(", ")}; Защиту и ОЗ — ${d.join(", ")}.`);
  },
  gem(S) { return this.groupsWin(S, "Самоцветы", ["gem" + this.own(S)], this.modHint); },
  gem2(S) { return this.groupsWin(S, "Другие самоцветы", this.rest(S).map(x => "gem" + x), "Чужие самоцветы помогают маршу только Модификацией: часть её бонуса идёт всем юнитам."); },
  ultra(S) { return this.groupsWin(S, "Ультрасамоцветы", ["ultra"], this.modHint); },
  cry(S) { return this.groupsWin(S, "Кристаллы", [this.own(S), ...this.rest(S)].map(x => "cry" + x), this.modHint); },
  rune(S) { return this.groupsWin(S, "Руны", ["rune1", "rune2", "rune3"], "Часть статов Рун — в половину силы. " + this.modHint); },

  /* ---------- Яшма ---------- */
  jadeSlots(S) {
    const n = { 1: 0, 2: 0, 3: 0 };
    SQ.groups().gear.cells.forEach((_, i) => { const s = SQ.cell(S.eq.gear, i).s; n[1] += (s >= 4) + (s >= 6); n[2] += s >= 5 ? 1 : 0; n[3] += s >= 7 ? 1 : 0; });
    return n;
  },
  jade(S) {
    const J = SQ.D().jade, slots = this.jadeSlots(S), used = { 1: 0, 2: 0, 3: 0 }, o = this.own(S);
    S.jade.forEach(x => { used[J[x[0]][1]] += x[3]; });
    const row = i => {
      const [n, , k, v] = J[i], x = S.jade.find(y => y[0] === i) || [i, 2, 1, 0];
      return `<div class="sq-c${x[3] ? " own" : ""}"><span><b>${esc(n)}</b><small>${x[3] ? `${sqKey(k)} ${sqVal(k, v[x[1]][x[2] - 1] * x[3])}` : sqKey(k) || "не вставлена"}</small></span><div class="sq-ctl">
        <select data-ej="${i}:3" aria-label="Сколько">${sqOpts([[0, "нет"], [1, "1 шт."], [2, "2 шт."]], x[3])}</select>
        <select data-ej="${i}:1" aria-label="Класс" ${x[3] ? "" : "disabled"}>${sqOpts([[0, "B"], [1, "A"], [2, "S"]], x[1])}</select>
        <select data-ej="${i}:2" aria-label="Уровень" ${x[3] ? "" : "disabled"}>${sqOpts(sqRange(1, 10, v2 => v2 + " ур."), x[2])}</select></div></div>`;
    };
    const mine = i => { const k = J[i][2]; return k === "M" || k === "R" || k.endsWith("0") || k.endsWith(String(o)) || S.jade.some(x => x[0] === i); };
    const grp = (ty, n, at) => `<h4>${n} <small class="${used[ty] > slots[ty] ? "bad" : ""}">${used[ty]} из ${slots[ty]} · ${at}</small></h4>
      <div class="sq-cells">${J.map((_, i) => i).filter(i => J[i][1] === ty && mine(i)).map(row).join("")}</div>`;
    return { t: "Яшма", ic: "gem", h: `<div class="sq-act"><button type="button" class="btn s" data-ea="jadeBest">${icon("spark")}Лучшая раскладка</button><button type="button" class="btn ghost s" data-ea="jadeClr">Очистить</button></div>
      ${this.adds(SQ.jadeStats(S), S.t)}
      ${grp(1, "Базовая", "слоты на 4★ и 6★ снаряжения")}${grp(2, "Поддержки", "слот на 5★")}${grp(3, "Силы", "слот на 7★")}
      <p class="hint">Одинаковой Яшмы — не больше двух. Слоты считаются по звёздам вашего Снаряжения.</p>` };
  },

  /* ---------- Мастерство ---------- */
  // условие вида «N вещей M★» по вещам отряда: [выполнено, есть, нужно, звезда]
  refOk(S, kind, c) {
    if (!c || c[0] !== 1) return null;
    const ids = { 1: ["gear"], 2: ["gem1", "gem2", "gem3", "ultra"], 3: ["cry1", "cry2", "cry3"], 4: ["rune1", "rune2", "rune3"] }[kind];
    if (!ids) return null;
    const [, n, s] = c;
    let have = 0;
    ids.forEach(id => SQ.groups()[id].cells.forEach((_, i) => { if (SQ.cell(S.eq[id], i).s >= s) have++; }));
    return [have >= n, have, n, s];
  },
  ref(S) {
    const K = DATA.grow.refine.kinds;
    const imgs = [sqCellImg("gear", 0, 6), sqCellImg("gem1", 0, 6), sqCellImg("cry1", 0, 6), sqCellImg("rune1", 0, 6), tImg("Знак Престижа"), tImg("Магическая Руда")];
    return { t: "Мастерство", ic: "star", h: `${this.adds(SQ.refineStats(S), S.t)}<div class="sq-cells">${K.map((k, i) => {
      const lv = S.ref[i] || 0, max = k[3].length - 1, ok = lv ? this.refOk(S, k[0], k[3][lv][2]) : null;
      return `<div class="sq-c${lv ? " own" : ""}">${imgs[i] || icon("star")}<span><b>${esc(k[1])}</b><small>${lv ? `${k[0] === 5 ? "Урон и Снижение урона" : "Атака, Защита, ОЗ"} ${sqPct(k[3][lv][0], 1)}` : "нет"}</small>
        ${ok && !ok[0] ? `<small class="bad">нужно ${ok[2]} ${plural(ok[2], "вещь", "вещи", "вещей")} ${ok[3]}★, в отряде ${ok[1]}</small>` : ""}</span>
        <div class="sq-ctl">${this.sel("ref." + i, sqRange(0, max, v => (v ? v + " ур." : "нет")), lv)}</div></div>`; }).join("")}</div>
      <p class="hint">Сколько стоит каждый уровень — во вкладке «Мастерство» калькулятора.</p>` };
  },

  /* ---------- обереги, герои Развития, связи ---------- */
  charm(S) {
    const D = SQ.D(), list = SQ.charmHeroes(S.t), ex = S.charm.ex, n = Object.values(S.charm.n).reduce((s, x) => s + (+x || 0), 0), max = DATA.heroes.length;
    return { t: "Обереги", ic: "horseshoe", h: `<p class="sq-tip">${icon("bulb")}<span>Обереги работают всегда, даже если их герой не в марше.</span></p>
      ${this.adds(SQ.charmStats(S), S.t)}
      <h4>Сколько надето, по звёздам <small class="${n > max ? "bad" : ""}">${n} шт.</small></h4>
      <div class="sq-form four">${[4, 5, 6, 7].map(s => this.f(`${s}★`, this.num(`charm.n.${s}`, S.charm.n[s], 0, max), `по ${sqPct(D.charmStar[s])}`)).join("")}</div>
      <h4>Специальные Обереги на своих героях <small>${Object.keys(ex).length} · полезных роду ${list.length}</small></h4>
      <div class="sq-act"><button type="button" class="btn ghost s" data-ea="exAll:4:4">Всем A, +4</button><button type="button" class="btn ghost s" data-ea="exAll:5:6">Всем S, +6</button><button type="button" class="btn ghost s" data-ea="exClr">Никому</button></div>
      <div class="sq-cells">${list.map(({ id, st: full }) => {
        const H = DATA.heroes.find(h => h.id === id), x = ex[id] || [0, 0], st = {};
        if (x[0]) for (const [lv, k, v] of D.charms[id].r[x[0]] || []) if (x[1] >= lv) st[k] = (st[k] || 0) + v;
        return `<div class="sq-c${x[0] ? " own" : ""}">${sqFace(id)}<span><b>${esc(H ? H.n : D.charms[id].n)}</b><small>${esc(x[0] ? sqList(st) || "бонус откроет Пробуждение" : "до: " + sqList(full))}</small></span><div class="sq-ctl">
          <select data-ex="${id}:0" aria-label="Класс">${sqOpts([[0, "нет"], ...[1, 2, 3, 4, 5].map(c => [c, "класс " + SQ_CLS[c]])], x[0])}</select>
          <select data-ex="${id}:1" aria-label="Пробуждение Оберега" ${x[0] ? "" : "disabled"}>${sqOpts([[0, "+0"], [2, "+2"], [4, "+4"], [6, "+6"]], x[1])}</select></div></div>`; }).join("")}</div>` };
  },
  home(S) {
    const list = SQ.homeHeroes(S.t);
    return { t: "Герои Развития", ic: "crown", h: `<p class="sq-tip">${icon("bulb")}<span>Их бонусы действуют без марша: в отряд не ставьте, просто пробуждайте.</span></p>
      ${this.adds(SQ.homeStats(S), S.t)}
      <div class="sq-act"><button type="button" class="btn ghost s" data-ea="homeAll:5:5">Всем 5★ +5</button><button type="button" class="btn ghost s" data-ea="homeAll:6:8">Всем 6★ +8</button><button type="button" class="btn ghost s" data-ea="homeClr">Никого</button></div>
      <div class="sq-cells">${list.map(({ id, st }) => {
        const H = DATA.heroes.find(h => h.id === id), f = S.home[id], on = f != null;
        return `<div class="sq-c${on ? " own" : ""}">${sqFace(id)}<span><b>${esc(H.n)}</b><small>${esc((on ? "" : "до: ") + sqList(on ? SQ.heroStats(id, f, true) : st))}</small></span>
          <div class="sq-ctl"><select data-eh="${id}" aria-label="Звёзды и Пробуждение"><option value="">нет</option>${this.formOpts(id, on ? f : -1)}</select></div></div>`; }).join("")}</div>` };
  },
  bond(S) {
    return { t: "Связи героев", ic: "heal", h: `${this.adds(SQ.bondStats(S), S.t)}<div class="sq-cells">${SQ.D().bonds.map((b, i) => {
      const l = S.bond[i] || 0;
      return `<div class="sq-c${l ? " own" : ""}"><span class="sq-faces">${b.h.map(h => sqFace(h)).join("")}</span><span><b>${esc(b.n)}</b><small>${esc((l ? "" : "до: ") + sqList(b.lv[(l || b.lv.length) - 1][2]))}</small></span>
        <div class="sq-ctl">${this.sel("bond." + i, [[0, "нет"], ...b.lv.map((x, j) => [j + 1, `все ${x[0]} ур.${x[1] ? ` +${x[1]}` : ""}`])], l)}</div></div>`; }).join("")}</div>
      <p class="hint">Связь работает, когда все её герои дошли до нужного уровня и Пробуждения.</p>` };
  },

  /* ---------- крепость ---------- */
  acad(S) {
    const A = SQ.D().academy;
    const n = Object.keys(S.tech || {}).length, own = !S.tech && Object.keys(PLAN.techLv()).length;
    return { t: "Академия", ic: "flask", h: `${S.tech ? `<p class="sq-tip">${icon("bulb")}<span>Посчитано точно по вашим исследованиям: ${n} ${plural(n, "боевая технология", "боевые технологии", "боевых технологий")}. Выберете ступень ниже — расчёт пойдёт по ней.</span></p>`
      : own ? `<div class="sq-act"><button type="button" class="btn s" data-ea="techMine">${icon("flask")}Взять мои исследования</button></div>` : ""}
      <div class="sq-form">${this.f("Изучены все боевые технологии", this.sel("acad", [...(S.tech ? [["", "мои исследования"]] : []), [0, "нет"], ...A.map(x => [x[0], `доступные на ${x[0]} ур.`])], S.tech ? "" : S.acad))}</div>
      ${this.adds(SQ.acadStats(S), S.t)}
      <div class="tbl-wrap"><table><thead><tr><th class="l">Академия</th><th>Атака</th><th>Защита</th><th>ОЗ</th><th>Урон</th><th>Марш</th></tr></thead><tbody>${A.filter(x => x[0] >= 25).map(([l, st]) => {
        const v = k => (st[k + 0] || 0) + (st[k + S.t] || 0);
        return `<tr class="${l === S.acad && !S.tech ? "sel" : ""}"><td class="l">${l} ур.</td><td>${sqPct(v("a"))}</td><td>${sqPct(v("d"))}</td><td>${sqPct(v("h"))}</td><td>${sqPct(v("m"))}</td><td>+${fmtShort(st.M || 0)}</td></tr>`; }).join("")}</tbody></table></div>` };
  },
  pct(S, key, t, hint) {
    return { t, ic: "star", h: `<div class="sq-form">${this.f("Изучено от максимума", this.sel(key, sqRange(0, 100, v => (v ? v + "%" : "нет"), 5), S[key] || 0))}</div>
      ${this.adds(SQ.add({}, SQ.D()[key], (S[key] || 0) / 100), S.t)}<p class="hint">Максимум: ${sqList(SQ.D()[key], S.t)}.</p><p class="hint">${hint}</p>` };
  },
  ally(S) { return this.pct(S, "ally", "Технологии Альянса", "Изучает весь альянс взносами."); },
  lord(S) { return this.pct(S, "lord", "Навыки Владыки", "100% — военные навыки прокачаны до конца."); },
  trove(S) { return this.pct(S, "trove", "Наследие Предков", "Долю ставьте на глаз: сравните Атаку и Защиту от Наследия в игре с максимумом."); },

  useful(keys, t) { const o = t === 4 ? 1 : t; return keys.some(k => k === "M" || k === "R" || /^[adhmr]/.test(k) && (k.endsWith("0") || k.endsWith(String(o)))) ? 1 : 0; },
  levels(S, key, t, rows, max, from, hint) {
    const g = S[key], lv = [[0, "нет"], ...sqRange(from, max, v => v + " ур.")];
    return { t, ic: "star", h: `<div class="sq-form">${this.f("Всем сразу", this.sel(key + ".l", lv, g.l || 0))}</div>${this.adds(SQ[key + "Stats"](S), S.t)}
      <div class="sq-cells">${rows.slice().sort((a, b) => b.w - a.w).map(r => {
        const l = SQ.lvOf(g, r.id), mine = g.c[r.id] != null;
        return `<div class="sq-c${r.w ? " own" : ""}">${r.img}<span><b>${esc(r.n)}</b><small>${esc(r.keys.map(sqKey).filter(Boolean).join(", "))}${l >= from ? ` ${sqVal(r.keys[0], r.v(l))}` : ""}</small></span><div class="sq-ctl">
          ${this.sel(`${key}.c.${r.id}`, lv, l)}${mine ? `<button type="button" class="sq-rst" data-ea="lvRst:${key}:${r.id}" title="Как у всех" aria-label="Как у всех">${icon("back")}</button>` : ""}</div></div>`; }).join("")}</div>
      <p class="hint">${hint}</p>` };
  },
  glory(S) {
    return this.levels(S, "glory", "Престиж зданий", SQ.D().glory.map(([id, n, keys, v]) => ({ id, n, keys, v: l => v[l] || 0, w: this.useful(keys, S.t), img: gimg("bld", id) || icon("castle") })), 50, 1,
      "Выделены здания, которые помогают вашему роду войск, — поднимайте сначала их.");
  },
  honor(S) {
    const city = PLAN.cityLevels(), has = SQ.D().honor.some(([id]) => city[id] >= 36);
    const w = this.levels(S, "honor", "Сияние зданий", SQ.D().honor.map(([id, n, k, from, v]) => ({ id, n, keys: [k], v: l => (l >= from ? v[Math.min(v.length - 1, l - from)] : 0), w: this.useful([k], S.t), img: gimg("bld", id) || icon("castle") })), 90, 36,
      "Бонусы зданий выше 35-го уровня.");
    if (has) w.h = `<div class="sq-act"><button type="button" class="btn s" data-ea="honorCity">${icon("castle")}Взять из «Моего города»</button></div>${w.h}`;
    return w;
  },
  saint(S) {
    return this.levels(S, "saint", "Церковь: навыки Святой", SQ.D().saint.filter(x => !x[2].startsWith("S") && x[2] !== "W").map(([id, n, k, v]) => ({ id, n, keys: [k], v: l => v[l - 1] || 0, w: this.useful([k], S.t), img: icon(...(SQ_STAT_IC[k[0]] || ["star"])) })), 32, 1,
      "Выделены навыки, полезные вашему роду войск.");
  },
  skin(S) {
    const f = SQ.force(SQP.R).f || 1, own = S.skin || {}, D = SQ.D().skins || [];
    // на сколько процентов вырастет сила отряда от каждого облика; у полученных — сколько она потеряла бы без него
    const L = D.map(x => { const has = !!own[x[0]], g = SQ.force(SQ.calc(Object.assign({}, S, { skin: Object.assign({}, own, { [x[0]]: has ? 0 : 1 }) }))).f / f; return { x, has, g: (has ? 1 / g - 1 : g - 1) * 100 }; }).sort((a, b) => b.g - a.g);
    const next = L.filter(y => !y.has).slice(0, 3), shared = L.filter(y => !y.has && y.x[5]);
    const cell = ({ x, has, g }) => `<div class="sq-c sk${has ? " own" : ""}">${sqFace(x[1])}<span><b>${esc(x[2])}</b><small>${esc((DATA.heroes.find(h => h.id === x[1]) || {}).n || "")}: ${sqList(x[3], S.t)}</small></span><div class="sq-ctl"><em class="sk-g">+${trim(Math.round(g * 10) / 10)}%</em>${this.sel("skin." + x[0], [[0, "нет"], [1, "есть"]], has ? 1 : 0)}</div></div>`;
    return { t: "Облики героев", ic: "star", h: `<p class="sq-tip">${icon("bulb")}<span>Бонус облика получает всё войско — сразу и навсегда. Надевать облик и брать героя в марш не нужно.</span></p>
      ${this.adds(SQ.skinStats(S), S.t)}
      ${next.length ? `<p class="hint">Полезнее всего сейчас: ${next.map(y => `${esc(y.x[2])} (${esc((DATA.heroes.find(h => h.id === y.x[1]) || {}).n || "")}), +${trim(Math.round(y.g * 10) / 10)}% силы`).join("; ")}.</p>` : ""}
      ${shared.length ? `<h4>За общие фрагменты</h4><p class="hint">«Фрагмент Облика Героя» подходит к любому из них: 500 дают +2% к двум статам, 1000 — +4%. По цене это одно и то же.</p><div class="sq-cells">${shared.map(cell).join("")}</div>` : ""}
      <h4>Все облики по пользе</h4><div class="sq-cells">${L.filter(y => y.has || !y.x[5]).map(cell).join("")}</div>
      <p class="hint">Проценты справа — прирост силы вашего отряда, оценка. Остальные облики открывают свои фрагменты из событий.</p>` };
  },
  man(S) {
    const m = S.man, fx = S.fix, p = SQP.R.rows[0].p;
    return { t: "Реликвии и прочее", ic: "info", h: `<p class="hint">Реликвии Святой, рамки, титулы, временные баффы: сложите их проценты и впишите.</p>
      <div class="sq-form">${[["a", "Атака юнитов, %"], ["d", "Защита юнитов, %"], ["h", "ОЗ юнитов, %"], ["m", "Урон, %"], ["r", "Снижение урона, %"], ["M", "Марш, юнитов"], ["R", "Рейд, юнитов"]].map(([k, n]) => this.f(n, this.num("man." + k, m[k]))).join("")}
        ${this.f("VIP", this.sel("vip", sqRange(0, SQ.D().vip.length - 1, v => (v ? "VIP " + v : "нет")), S.vip || 0), "боевые бонусы с 9-го")}
        ${this.f("Должность", this.sel("office", [[0, "нет"], ...SQ.D().office.map((o, i) => [i + 1, o[0]])], S.office || 0))}</div>
      <h4>Статы из отчёта о бое</h4>
      <div class="sq-form">${this.f("Откуда брать статы", this.sel("fix.on", [[0, "считать по настройкам"], [1, "мои цифры из отчёта"]], fx.on ? 1 : 0))}
        ${fx.on ? [["a", "Атака"], ["d", "Защита"], ["h", "ОЗ"], ["m", "Урон"], ["r", "Снижение урона"]].map(([k, n]) => this.f(`${n}, %`, this.num("fix." + k, fx[k], Math.round(p[k])))).join("") : ""}</div>
      ${fx.on ? `<p class="hint">Впишите сумму «юнитов» и «${SQ_T[S.t].toLowerCase()}». Пустые поля считаются по настройкам. Размер марша — в окне «Войска».</p>` : ""}` };
  },
  /* ---------- из «Моего аккаунта» и по ссылке ---------- */
  acc(S) {
    const A = SQP.account(S), ok = A.filter(x => x.val).length;
    return { t: "Из моего аккаунта", ic: "castle", h: `<div class="sq-act">${ok ? `<button type="button" class="btn s" data-ea="accPut">${icon("down")}Подставить в отряд</button>` : `<p class="hint">В калькуляторах пока ничего не указано. Начните со зданий и исследований.</p>`}</div>
      <div class="sq-cells">${A.map(x => `<div class="sq-c${x.val ? " own" : ""}">${x.img}<span><b>${x.n}</b><small>${x.val ? esc(x.val) : "не указано"}</small></span>
        <div class="sq-ctl"><button type="button" class="btn ghost s" data-ea="go:${x.go}">${x.val ? "Изменить" : "Указать"}</button></div></div>`).join("")}</div>
      <p class="hint">Герои, Дух, вещи и обереги сайт не знает — их выберите плитками на странице. Остальное в отряде не изменится.</p>` };
  },
  guest(S) {
    const G = SHARE.guest;
    if (!G) return { t: "Отряд по ссылке", ic: "banner", h: `<p class="hint">Ссылка уже разобрана.</p>` };
    const R = SQ.calc(G), p = R.rows[0].p, L = SQ.level(R), k = SQ.duel(SQ.calc(S), R).k, x = k < 1 ? 1 / k : k;
    const times = sqTimes(x);
    return { t: "Отряд по ссылке", ic: "banner", h: `<div class="sq-cur">${sqTroopImg(G.t, "big")}<div><b>${esc(G.n)}</b><small>${SQ_T[G.t]} Т${G.tier} · марш ${fmt(R.total)} · развитие ${Math.round(L.pct)} из 100</small>
        <div class="cmp-faces">${G.hero.filter(Boolean).map(h => `<span class="cmp-face">${sqFace(h.id)}</span>`).join("")}${G.beast ? `<span class="cmp-face">${sqBeastImg(SQ.beast(G.beast.id).n)}</span>` : ""}</div>
        <p class="sq-gain">${icon("swords")}<span>Атака ${sqPct(p.a)}, Защита ${sqPct(p.d)}, ОЗ ${sqPct(p.h)}</span></p>
        <p class="hint">${x < 1.05 ? "По силе равен вашему отряду." : k < 1 ? `Сильнее вашего в ${times}.` : `Слабее вашего в ${times}.`}</p></div></div>
      <div class="sq-act"><button type="button" class="btn s" data-ea="guestVs">${icon("scales")}Сравнить с моим</button><button type="button" class="btn ghost s" data-ea="guestOpen">Открыть у себя</button></div>
      <p class="hint">«Сравнить» добавит его в «Мои отряды» и поставит соперником. «Открыть» заменит отряд на странице, ваш сохранится под именем «Мой прежний отряд».</p>` };
  },
  mine() {
    const l = SQP.list();
    return { t: "Мои отряды", ic: "banner", h: l.length ? `<div class="sq-cells">${l.map((x, i) => {
      const S = SQ.norm(JSON.parse(JSON.stringify(x.S))), R = SQ.calc(S), L = SQ.level(R);
      return `<div class="sq-c own">${sqTroopImg(S.t)}<span><b>${esc(x.n)}</b><small>Т${S.tier} · Атака ${sqPct(R.rows[0].p.a)} · марш ${fmtShort(R.total)} · развитие ${Math.round(L.pct)}</small></span><div class="sq-ctl">
        <button type="button" class="btn s" data-ea="mineOpen:${i}">Открыть</button><button type="button" class="btn ghost s" data-ea="mineDel:${i}">Удалить</button></div></div>`; }).join("")}</div>` : `<p class="hint">Сохранённых отрядов пока нет.</p>` };
  },

  /* ---------- действия ---------- */
  act(what, S) {
    const [a, x, y] = what.split(":"), hero = id => SQ.D().heroes[id];
    if (a === "rowAdd") S.rows.push({ t: S.t === 1 ? 3 : 1, tier: Math.min(S.tier, SQ.tiers(1)[0]), p: 20 });
    else if (a === "rowDel") S.rows.splice(+x, 1);
    else if (a === "heroSet") {
      const i = +x, id = +y, j = S.hero.findIndex(h => h && h.id === id), cur = S.hero[i];
      if (j >= 0) { S.hero[i] = S.hero[j]; S.hero[j] = j === i ? S.hero[i] : cur; return; }   // уже в марше — меняем местами
      const like = cur || S.hero.find(Boolean), f = like ? hero(like.id).f[like.f] : [5, 0];
      S.hero[i] = { id, f: SQ.formIdx(id, ...f), dep: like ? like.dep || 0 : 0 };
    } else if (a === "heroDel") S.hero[+x] = null;
    else if (a === "heroAll") {
      const h = S.hero[+x], f = hero(h.id).f[h.f];
      S.hero.forEach(k => { if (k) { k.f = SQ.formIdx(k.id, ...f); if (!h.nd) { k.dep = h.dep || 0; delete k.nd; } } });
    } else if (a === "beastSet") {
      const id = +y, o = x === "help" ? "beast" : "help";
      if (S[o] && S[o].id === id) S[o] = S[x] ? { ...S[o], id: S[x].id } : null;
      S[x] = { ...(S[x] || (x === "help" ? { s: 9 } : { s: 5, lv: 0, g: 0 })), id };
    } else if (a === "beastDel") S[x] = null;
    else if (a === "cellRst") { delete S.eq[x].c[y]; if (!Object.keys(S.eq[x].c).length) delete S.eq[x].c; }
    else if (a === "lvRst") delete S[x].c[y];
    else if (a === "jadeBest") {
      const c = S.jade[0] || [0, 2, 5], left = this.jadeSlots(S);
      S.jade = SQ.bestJade(S.t, c[1], c[2], 4).filter(j => { const t = SQ.D().jade[j[0]][1]; j[3] = Math.min(2, left[t]); left[t] -= j[3]; return j[3] > 0; });
    } else if (a === "jadeClr") S.jade = [];
    else if (a === "exAll") SQ.charmHeroes(S.t).forEach(h => { S.charm.ex[h.id] = [+x, +y]; });
    else if (a === "exClr") S.charm.ex = {};
    else if (a === "homeAll") SQ.homeHeroes(S.t).forEach(h => { S.home[h.id] = SQ.formIdx(h.id, +x, +y); });
    else if (a === "homeClr") S.home = {};
    else if (a === "honorCity") {
      const c = PLAN.cityLevels();
      S.honor = { l: 0, c: {} };
      SQ.D().honor.forEach(([id]) => { if (c[id] >= 36) S.honor.c[id] = c[id]; });
      if (c[CASTLE]) S.castle = c[CASTLE];
    } else if (a === "techMine") SQP.account(S).find(r => r.go === "tech").put(S);
  },
  // действия, которые закрывают окно; true — сделано
  leave(what) {
    const [a, x] = what.split(":"), P = SQP;
    if (a === "go") { P.close(); if (x === "acc") accOpen(); else searchCalc(x); return true; }
    if (a === "accPut") {
      const A = P.account(P.S).filter(r => r.val);
      A.forEach(r => r.put(P.S));
      P.close(); P.edited();
      SHARE.toast(`Подставлено: ${A.map(r => r.n === "VIP" ? "VIP" : r.n.toLowerCase()).join(", ")}`);
      return true;
    }
    if (a !== "guestVs" && a !== "guestOpen") return false;
    const G = SHARE.guest;
    SHARE.guest = null;
    P.close();
    if (!G) return true;
    if (a === "guestOpen") { P.keep("Мой прежний отряд", P.S); P.set(G); return true; }
    let n = G.n;
    if (P.list().some(r => r.n === n) || n === P.S.n) n = `${n.slice(0, 30)} (ссылка)`;
    P.foe = `s${P.keep(n, G)}`;
    store("squadFoe", { foe: P.foe, where: P.where });
    P.draw();
    const c = $(".sq-duel");
    if (c) c.closest(".card").scrollIntoView({ behavior: "smooth", block: "center" });
    return true;
  },
  // запись значения по пути «eq.gear.c.2.s»
  put(S, path, v) {
    const k = path.split("."), last = k[k.length - 1];
    if (k[0] === "eq") {
      const g = (S.eq[k[1]] = S.eq[k[1]] || { s: 0, l: 0, m: 0 });
      if (k[2] === "c") { g.c = g.c || {}; if (!g.c[k[3]]) g.c[k[3]] = SQ.cell(g, -1); }
    }
    let o = S;
    k.slice(0, -1).forEach(x => { o = o[x] = o[x] || {}; });
    o[last] = v;
    if (k[0] === "eq") {
      if (last === "s") { o.l = v ? SQ.lvMax(SQ.groups()[k[1]].kind, v) : 0; if (v < 6) o.m = 0; }   // новая звезда — сразу её последний уровень
      if (k.length === 3) delete S.eq[k[1]].c;                                                        // «всем сразу» сбрасывает отдельные ячейки
    }
    if (last === "l" && ["glory", "honor", "saint"].includes(k[0])) S[k[0]].c = {};
    if (/^hero\.\d\.dep$/.test(path) && v !== 1) delete S.hero[k[1]].nd;
    if (path === "acad") { if (v === "") S.acad = 0; else delete S.tech; }
    if (path === "beast.s" && v < 7) { S.beast.lv = 0; S.beast.g = 0; }
    if (/^rows\.\d+\.t$/.test(path)) { const r = S.rows[k[1]]; if (!SQ.army(r.t, r.tier)) r.tier = SQ.tiers(r.t)[0]; }
    if (path === "fix.on") S.fix.on = !!v;
  },
};

/* ---------- окно ---------- */
Object.assign(SQP, {
  open(id) {
    this.ed = id; SQE.q = ""; SQE.all = false;
    let box = $("#sqEd");
    if (!box) {
      box = document.createElement("div");
      box.id = "sqEd"; box.className = "srch acc sq-ed";
      box.innerHTML = `<div class="srch-panel acc-panel sq-panel" role="dialog" aria-modal="true" aria-label="Настройка отряда"><div class="srch-bar"><span id="sqEdIc"></span><b class="acc-title" id="sqEdT"></b>
        <span class="sq-edv" id="sqEdV"></span><button type="button" class="srch-x" aria-label="Закрыть">✕</button></div><div class="srch-res acc-body" id="sqEdB"></div></div>`;
      document.body.appendChild(box);
      box.addEventListener("click", e => {
        if (e.target === box || e.target.closest(".srch-x")) return this.close();
        const b = e.target.closest("[data-ea]");
        if (!b) return;
        const w = b.dataset.ea;
        if (w.startsWith("mineOpen")) { const x = this.list()[+w.split(":")[1]]; this.close(); return this.set(JSON.parse(JSON.stringify(x.S))); }
        if (w.startsWith("mineDel")) {
          const l = this.list(), i = +w.split(":")[1];
          if (!confirm(`Удалить отряд «${l[i].n}»?`)) return;
          l.splice(i, 1); store("squads", l);
          if (/^s/.test(this.foe)) this.foe = "p2-1";
          this.draw();
          return this.drawEd();
        }
        if (SQE.leave(w)) return;
        SQE.act(w, this.S);
        this.edited(); this.drawEd();
      });
      box.addEventListener("change", e => {
        const t = e.target, d = t.dataset, num = t.value === "" ? "" : Math.max(0, +t.value || 0), S = this.S;
        if (d.eall !== undefined) { SQE.all = t.value === "1"; return this.drawEd(); }
        if (d.ej) {
          const [i, f] = d.ej.split(":").map(Number);
          let x = S.jade.find(y => y[0] === i);
          if (!x) { x = [i, 2, 5, 0]; S.jade.push(x); }
          x[f] = num;
          S.jade = S.jade.filter(y => y[3] > 0);
        } else if (d.ex) {
          const [id, f] = d.ex.split(":").map(Number), x = S.charm.ex[id] || [0, 6];
          x[f] = num;
          if (x[0]) S.charm.ex[id] = x; else delete S.charm.ex[id];
        } else if (d.eh) { if (num === "") delete S.home[d.eh]; else S.home[d.eh] = num; }
        else if (d.e === "t") { this.troop(num); return this.drawEd(); }
        else if (d.e) SQE.put(S, d.e, num);
        else return;
        this.edited(); this.drawEd();
      });
      box.addEventListener("input", e => {
        if (e.target.dataset.eq === undefined) return;
        SQE.q = e.target.value;
        const at = e.target.selectionStart;
        this.drawEd();
        const i = $("[data-eq]", box);
        i.focus();
        try { i.setSelectionRange(at, at); } catch (x) { /* поле без выделения */ }
      });
    }
    box.hidden = false;
    document.body.classList.add("srch-on");
    $("#sqEdB").dataset.id = "";
    $("#sqEdB").scrollTop = 0;
    this.drawEd();
    $(".srch-x", box).focus();
  },
  close() {
    const b = $("#sqEd"), id = this.ed;
    if (b) b.hidden = true;
    this.ed = null;
    document.body.classList.remove("srch-on");
    const back = id && $(`[data-sqo="${id}"]`);
    if (back) back.focus();
  },
  drawEd() {
    const id = this.ed, m = /^hero(\d)$/.exec(id), B = $("#sqEdB"), top = B.scrollTop, same = B.dataset.id === id;
    const act = document.activeElement, key = act && B.contains(act) ? ["e", "ej", "ex", "eh", "ea", "eall"].map(k => [k, act.dataset[k]]).find(x => x[1] !== undefined) : null;
    const opened = $$("details", B).map(d => d.open);
    const w = m ? SQE.hero(this.S, +m[1]) : SQE[id](this.S);
    $("#sqEdIc").innerHTML = icon(w.ic);
    $("#sqEdT").textContent = w.t;
    $("#sqEdV").innerHTML = id === "guest" ? "" : `<span title="Атака всего отряда">${icon("swords")}${sqPct(this.R.rows[0].p.a)}</span><span title="Развитие отряда, из 100">${icon("star")}${Math.round(SQ.level(this.R).pct)}</span>`;
    B.innerHTML = w.h;
    B.dataset.id = id;
    if (!same) return;
    $$("details", B).forEach((d, i) => { if (opened[i]) d.open = true; });
    if (key) { const el = $(`[data-${key[0]}="${key[1]}"]`, B); if (el) el.focus({ preventScroll: true }); }   // после правки фокус остаётся на том же поле
    B.scrollTop = top;
  },
});
document.addEventListener("keydown", e => { const b = $("#sqEd"); if (e.key === "Escape" && b && !b.hidden) SQP.close(); });
