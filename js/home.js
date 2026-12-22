/* Главная «С чего начать»: уровень Дворца, род войск и цель → несколько шагов со ссылками на нужный калькулятор,
   гайд или страницу; ниже — что идёт в игре сейчас и быстрый доступ к разделам.
   Дворец хранится в «Моём городе» (PLAN.setCity), остальное — gaider.home. */
"use strict";

const HOME_GOALS = { grow: "Быстро расти", fight: "Сильная армия", hunt: "Квиллы и Падшие", event: "События и награды", safe: "Не терять войска", farm: "Больше ресурсов" };
const HOME_TIER = { 6: 16, 7: 19, 8: 22, 9: 26, 10: 30, 11: 35, 12: 40, 13: 43 };     // тир → уровень лагеря (гайд «Сумеречный Дворец»)

const HOME = {
  st() { const s = Object.assign({ t: 0, goal: "grow" }, store("home") || {}); if (!HOME_GOALS[s.goal]) s.goal = "grow"; if (![1, 2, 3].includes(+s.t)) s.t = 0; return s; },
  castle() { return Math.max(0, ...(PLAN.city()[CASTLE] || [0])); },

  // шаг: {img, t — что сделать, s — зачем, go — куда ведёт}
  castleStep(c) {
    if (!c || c >= PLAN.maxLv(PLAN.B()[CASTLE])) return null;
    const steps = PLAN.buildPlan({ [CASTLE]: c + 1 }).steps, side = steps.filter(x => x.id !== CASTLE), sp = BONUS.calc().speed;
    const time = withBonus(steps.reduce((s, x) => s + x.rows.reduce((a, r) => a + r[BCOLS.time], 0), 0), sp);
    const list = side.slice(0, 3).map(x => `${PLAN.B()[x.id].n} ${lvName(x.id, x.to)}`).join(", ");
    return { img: gimg("bld", CASTLE) || icon("castle"), t: c < 35 ? `Дворец до ${c + 1}` : `Дворец: ${lvName(CASTLE, c + 1)}`, s: `${side.length ? `сначала ${list}${side.length > 3 ? ` и ещё ${side.length - 3}` : ""}` : "всё готово, ставьте в очередь"} · ${fmtHuman(time)}${sp ? "" : " без бонусов"}`,
      go: () => searchCalc("build", { build: { id: CASTLE, from: c, to: c + 1 } }) };
  },
  tierStep(c, t) {
    const a = DATA.armies.find(x => x.k === SQ_T[t]), b = a && DATA.buildings.find(x => x.n === a.camp);
    if (!b || !c) return null;
    // уровень лагеря не указан — считаем, что он вровень с Дворцом
    const own = PLAN.city()[b.id], lv = own ? Math.max(0, ...own) : c, tier = Object.keys(HOME_TIER).map(Number).find(x => HOME_TIER[x] > lv);
    if (!tier || HOME_TIER[tier] > c + 4) return null;
    return { img: gimg("army", (SQ.army(t, tier) || {}).id) || sqTroopImg(t), t: `Открыть Т${tier}`, s: `${b.n} до ${lvName(String(b.id), HOME_TIER[tier])}${own ? `, сейчас ${lv}` : ""}`,
      go: () => searchCalc("build", { build: { id: b.id, from: lv, to: HOME_TIER[tier] } }) };
  },
  steps(c, t, goal) {
    const guide = (slug, img, t, s) => ({ img: tImg(img) || icon("book"), t, s, go: () => gotoGuide(slug), key: slug });
    const calc = (id, img, t, s) => ({ img: tImg(img) || icon("hourglass"), t, s, go: () => searchCalc(id), key: id });
    const page = (id, img, t, s) => ({ img, t, s, go: () => searchGoPage(id), key: id });
    const setup = (x, s) => ({ img: sqTroopImg(x), t: x === 4 ? "Сетап для сбора" : `Лучший сетап: ${SQ_T[x].toLowerCase()}`, s, key: "setup" + x,
      go: () => { store("setupT", x); if (PAGES.setups.inited) { const b = $(`#setupsTabs [data-id="${x}"]`); if (b) b.click(); } searchGoPage("setups"); } });
    const G = {
      research: guide("Приоритеты исследований", "Академия", "Что изучать первым", "сначала скорость, потом армия"),
      speed: guide("Как тратить ускорения", "Ускорение", "Когда тратить ускорения", "в нужный день они дают ещё и очки"),
      daily: guide("Ежедневные задания", "Сундук с Материалами", "Что делать каждый день", "награды и Очки Альянса"),
      week1: guide("Первая неделя", "Опыт Владыки", "План первой недели", "не спешите на 10-й Дворец: снимется купол"),
      troop: guide("Выбор рода войск", "Пехота", "Выбрать род войск", "от него зависят герои, технологии и звери"),
      ally: guide("Альянс", "Подарок Альянса", "Что даёт альянс", "помощь, подарки, магазин"),
      heroes: guide("Рейтинг героев", "Карта выбора Героя (5★)", "Каких героев качать", "рейтинг по данным игры"),
      gear: guide("Снаряжение Владыки", "Усилитель Снаряжения", "Снаряжение Владыки", "что усиливать и чем"),
      jade: guide("Копи кровавой яшмы", "Кровавая Яшма", "Копи кровавой яшмы", "главный источник Стали и Топлива"),
      energy: guide("Энергия и квиллы", "Энергия", "Куда тратить энергию", c >= 30 && c < 40 ? "с квилл падают чертежи для Дворца" : "какие квиллы бить и зачем"),
      beasts: guide("Духи Зверей", "Дух Зверя «Золотой Феникс»", "Дух Зверя в марш", "открываются на 14-м Дворце"),
      abil: calc("talent", "Очки Способностей", "Способности героев", "сколько Очков нужно на ветку"),
      charm: guide("Обереги героев", "Испытание Оберегов", "Обереги героев", "какие оставлять и зачем звёзды"),
      shop: calc("shop", "Алмазы", "Что брать в магазинах", "самое выгодное за каждую валюту"),
      squad: page("squad", tImg("Зал Войны") || icon("swords"), "Собрать свой отряд", "сила, слабые места и что усилить"),
      stock: calc("stock", "Сундук с Материалами", "Потратить запас", "куда вложить то, что накопили"),
      march: guide("Марш, рейд и статы", "Зал Войны", "Как собрать марш", "рейд, статы, частые ошибки"),
      hunt: calc("hunt", "Квилла", "Кого потянет отряд", "уровни квилл и состав марша"),
      tower: calc("tower", "Медаль Испытаний", "Башня Испытаний", "до какого уровня дойдёте"),
      events: page("events", tImg("Славный Владыка") || icon("calendar"), "Календарь событий", "что идёт и что придержать"),
      hacks: guide("Лайфхаки событий", "Славный Владыка", "Лайфхаки событий", "лишние очки без доната"),
      score: calc("score", "Славный Владыка", "Сколько будет очков", "по тому, что вы накопили"),
      guard: guide("Защита от нападений", "Защитный Купол", "Как не дать себя сжечь", "купол, Склад, подкрепление"),
      heal: guide("Лечение и госпиталь", "Госпиталь", "Лечение и Госпиталь", "раненых вернёте, погибших — нет"),
      healc: calc("heal", "Госпиталь", "Сколько стоит вылечить", "ресурсы и время"),
      week: calc("week", "Книга Жнеца", "План недели", "что тратить сегодня, а что придержать"),
      mobil: calc("mobil", "Всеобщий Сбор", "Задания Всеобщего Сбора", "какие брать и какие пропускать"),
      raid: calc("raid", "Битва за Сумеречный Град", "Собрать рейд", "сколько слать каждому"),
      gather: calc("gather", "Транспорт", "Сбор ресурсов", "плитки, марши и сколько войск слать"),
      boxes: calc("boxes", "Карта выбора Героя (5★)", "Что внутри сундуков", "шансы и что выбирать"),
      res: calc("res", "Склад", "Хватит ли ресурсов", "на стройку, науку и войска"),
    };
    const by = { grow: ["tier", G.research, G.speed, G.daily, G.shop], fight: [t ? null : G.troop, G.squad, G.stock, c >= 10 ? G.tower : null, setup(t || 1, "к чему идти"), "tier", c >= 10 || !c ? G.raid : null, G.march], hunt: [G.hunt, G.energy, c >= 14 || !c ? G.beasts : null, G.raid, G.squad],
      event: [G.week, G.events, G.mobil, G.hacks, G.score, G.boxes], safe: [G.guard, G.heal, G.healc], farm: [setup(4, "транспорт, герои и Дух для сбора"), G.gather, c >= 16 ? G.jade : null, G.res, G.shop] }[goal];
    const stage = !c || c < 10 ? [G.week1, t ? G.heroes : G.troop, G.ally] : c < 16 ? [G.research, G.ally, G.heroes] : c < 30 ? [G.gear, G.heroes, G.jade] : c < 36 ? [G.energy, G.gear, G.heroes] : [G.abil, G.charm, G.stock];
    const out = [], seen = new Set();
    const add = x => { if (x === "tier") x = t ? this.tierStep(c, t) : null; if (!x || (x.key && seen.has(x.key)) || (x.key && CALC_TABS.every(y => y[0] !== x.key) && ["shop", "tower"].includes(x.key))) return; seen.add(x.key || x.t); out.push(x); };
    if (c < 10) add(stage[0]);
    if (goal !== "event") add(this.castleStep(c));
    by.forEach(add);
    stage.forEach(x => { if (out.length < 6) add(x); });
    return out.slice(0, 6);
  },

  // что идёт сейчас: события с советом на сегодня, сначала те, что кончатся раньше
  now() {
    if (!DATA.events) return [];
    const now = Date.now(), age = serverAge(now), out = [];
    for (const e of eventList(now, age)) {
      if (e.start !== null && e.start > now) continue;
      const w = evWindows(e, age).find(x => x.start <= now && x.end > now), tips = w ? evTips(w) : [];
      out.push({ e, w, tip: tips.slice(0, 2).map(x => x.now).join("; "), end: w ? w.end : e.end });
    }
    return out.sort((a, b) => (b.tip ? 1 : 0) - (a.tip ? 1 : 0) || (a.end || 9e15) - (b.end || 9e15));
  },

  draw() {
    const st = this.st(), c = this.castle(), max = PLAN.maxLv(PLAN.B()[CASTLE]);
    const steps = (this.list = this.steps(c, +st.t, st.goal)), now = this.now(), shown = now.filter(x => x.tip).slice(0, 4), list = shown.length ? shown : now.slice(0, 4);
    const tiles = [["week", "calc"], ["build", "calc"], ["tech", "calc"], ["squad", "page", tImg("Зал Войны") || icon("swords"), "Отряд", "Сборка марша и его сила"], ["stock", "calc"], ["shop", "calc"], ["raid", "calc"], ["gather", "calc"], ["hunt", "calc"], ["boxes", "calc"], ["guides", "page", tImg("Академия") || icon("book"), "Гайды", `${DATA.guides.length} гайдов клана`], ["events", "page", tImg("Славный Владыка") || icon("calendar"), "События", "Что идёт сейчас"]]
      .map(([id, k, img, n, d]) => { const x = k === "calc" && CALC_TABS.find(y => y[0] === id); return k === "calc" ? x && [k, id, (x[5] && tImg(x[5])) || icon(x[2]), x[1], x[3]] : [k, id, img, n, d]; }).filter(Boolean);
    $("#homeBody").innerHTML = `
      <div class="card hm-f">
        <label class="sq-f"><span>Сумеречный Дворец</span><span class="sq-sel">${gimg("bld", CASTLE) || icon("castle")}<select data-hm="c"><option value="">не указан</option>${Array.from({ length: max }, (_, i) => i + 1).map(l => `<option value="${l}" ${l === c ? "selected" : ""}>${esc(lvName(CASTLE, l))}</option>`).join("")}</select></span></label>
        <label class="sq-f"><span>Мои войска</span><span class="sq-sel">${sqTroopImg(+st.t || 1)}<select data-hm="t">${sqOpts([[0, "ещё не выбрал"], [1, SQ_T[1]], [2, SQ_T[2]], [3, SQ_T[3]]], st.t)}</select></span></label>
        <label class="sq-f"><span>Чего хочу</span><select data-hm="goal">${sqOpts(Object.entries(HOME_GOALS), st.goal)}</select></label>
      </div>
      <section class="hm-s"><h2>${icon("arrow")}Ваши шаги</h2>
        <div class="hm-l">${steps.map((x, i) => `<button type="button" class="hm-i" data-hs="${i}"><i>${i + 1}</i><span class="hm-im">${x.img}</span><span><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span>${icon("arrow")}</button>`).join("")}</div>
        ${c ? "" : `<p class="hint">Укажите уровень Дворца — шаги станут точнее.</p>`}</section>
      ${list.length ? `<section class="card"><div class="sq-srch"><h2>${icon("calendar")}Сейчас в игре</h2><button type="button" class="btn ghost s" data-hp="events">Все события</button></div>
        <div class="hm-e">${list.map(x => `<div class="hm-ev">${evIcon(x.e, "hm-ei")}<span><b>${esc(x.e.name)}</b>${x.tip ? `<small>${x.w.name && x.w.name !== x.e.name ? `«${esc(x.w.name)}»: ` : ""}${esc(x.tip)}</small>` : ""}</span><em>${x.end ? `ещё ${evLeft(x.end - Date.now())}` : ""}</em></div>`).join("")}</div>
        <p class="hint">Расписание посчитано по таблицам игры: сверяйте с «Центром Событий».</p></section>` : ""}
      <section class="hm-s"><h2>${icon("star")}Быстрый доступ</h2><div class="tiles">${tiles.map(([k, id, img, n, d]) => `<button type="button" class="tile" data-hq="${k}:${id}"><span class="badge pic">${img}</span><span class="tb"><span class="t">${esc(n)}</span><span class="d">${esc(d)}</span></span></button>`).join("")}</div></section>`;
  },
};

PAGES.home = { init() {
  const b = $("#homeBody");
  if (!DATA.squad) { b.innerHTML = `<div class="card"><p class="hint">Данные не загрузились — обновите страницу.</p></div>`; return; }
  b.onchange = e => {
    const k = e.target.dataset.hm, v = e.target.value;
    if (!k) return;
    if (k === "c") { PLAN.setCity(CASTLE, v === "" ? null : +v); if (PAGES.calc.inited) CALC.render(); }
    else store("home", Object.assign(HOME.st(), { [k]: k === "t" ? +v : v }));
    HOME.draw();
  };
  b.onclick = e => {
    const s = e.target.closest("[data-hs]"), p = e.target.closest("[data-hp]"), q = e.target.closest("[data-hq]");
    if (s) HOME.list[+s.dataset.hs].go();
    else if (p) searchGoPage(p.dataset.hp);
    else if (q) { const [k, id] = q.dataset.hq.split(":"); if (k === "calc") searchCalc(id); else searchGoPage(id); }
  };
  HOME.draw();
  // вернулись на главную: уровень Дворца и события могли измениться
  window.addEventListener("hashchange", () => { if (["", "#home"].includes(location.hash)) HOME.draw(); });
} };
