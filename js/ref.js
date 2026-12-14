/* Справочник: герои, предметы, здания, войска. */
"use strict";

const REF_TABS = [["heroes", "Герои", "crown", "Классы, фракции, статы, навыки, таланты", undefined, "Тотемия"],
  ["items", "Предметы", "gem", "Поиск по названию и категории", undefined, "Сундук с Материалами"],
  ["buildings", "Здания", "castle", "Суммы до максимального уровня", undefined, "Сумеречный Дворец"],
  ["armies", "Войска", "banner", "Статы и стоимость юнитов", undefined, "Пехота"],
  ["news", "Что нового", "spark", "Чем обновление отличается от прошлого"]];
// значки родов войск — игровые иконки из гайдов
const TROOP_IMG = { "Пехота": "Пехота", "Наездники": "Наездники", "Стрелки": "Стрелки", "Транспорт": "Транспорт", "Особые": "УФ-прожектор" };
// ряд кнопок-фильтров: [[значение, подпись, иконка-HTML, число]]
function chipbar(id, opts, sel) {
  return `<div class="gfilter" id="${id}" role="tablist">${opts.map(([v, l, ic, n]) =>
    `<button type="button" role="tab" data-v="${esc(v)}" aria-selected="${String(v) === String(sel)}">${ic || ""}${esc(l)}${n !== undefined ? `<small>${esc(n)}</small>` : ""}</button>`).join("")}</div>`;
}
function onChip(id, fn) {
  $("#" + id).onclick = e => {
    const b = e.target.closest("[data-v]");
    if (!b) return;
    $$("#" + id + " button").forEach(x => x.setAttribute("aria-selected", x === b));
    fn(b.dataset.v);
  };
}
const FAC_N = { "Ведьмаки": 1, "Дьяволы": 2, "Вампиры": 3, "Оборотни": 4, "Колдуны": 5 };
const ITEM_IC = { 1: "food", 2: "hourglass", 3: "steel", 4: "bolt", 5: "gem", 6: "star", 7: "gem", 8: "shield" };

function options(values, sel, all) {
  return `<option value="">${esc(all)}</option>` + values.map(v =>
    `<option value="${esc(v)}" ${String(v) === String(sel) ? "selected" : ""}>${esc(v)}</option>`).join("");
}
function uniq(arr) { return [...new Set(arr.filter(Boolean))]; }
function stars(n) { return "★".repeat(n); }
// фильтр «кого усиливают походные таланты»: значение → подпись
const BOOST_OPTS = [["пехоту", "Усиливают пехоту"], ["наездников", "Усиливают наездников"],
  ["стрелков", "Усиливают стрелков"], ["все войска", "Усиливают все войска"], ["без марша", "Действуют без марша"]];

const REF_VIEWS = {
  heroes(body) {
    const H = DATA.heroes;
    const st = Object.assign({ q: "", cls: "", fac: "", star: "", boost: "", sort: "" }, store("refHeroes") || {});
    body.innerHTML = `<div class="filters">
        <input type="search" id="hQ" placeholder="Имя героя или навык" value="${esc(st.q)}">
        <select id="hCls" aria-label="Класс">${options(uniq(H.map(h => h.cls)), st.cls, "Все классы")}</select>
        <select id="hFac" aria-label="Фракция">${options(uniq(H.map(h => h.fac)).sort(), st.fac, "Все фракции")}</select>
        <select id="hStar" aria-label="Стартовые звёзды">${options(uniq(H.map(h => h.star)).sort().reverse().map(String), st.star, "Любые звёзды")}</select>
        <select id="hBoost" aria-label="Кого усиливают таланты"><option value="">Любые таланты</option>${BOOST_OPTS.map(([v, l]) =>
          `<option value="${esc(v)}" ${v === st.boost ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
        <select id="hSort" aria-label="Порядок"><option value="">По звёздам и имени</option>
          <option value="tp" ${st.sort === "tp" ? "selected" : ""}>По силе походных талантов</option></select>
      </div>
      <p class="count" id="hCount"></p>
      <div class="cards" id="hList"></div>
      <div class="cmp-bar" id="cmpBar" hidden></div>`;
    const bind = (id, k) => { $(id).oninput = e => { st[k] = e.target.value; draw(); }; };
    bind("#hQ", "q"); bind("#hCls", "cls"); bind("#hFac", "fac"); bind("#hStar", "star");
    bind("#hBoost", "boost"); bind("#hSort", "sort");
    $("#hList").onclick = e => {
      const t = e.target.closest("[data-tal-hero]");
      if (t && typeof talOpenCalc === "function") talOpenCalc(t.dataset.talHero, t.dataset.talLine);
    };
    function draw() {
      store("refHeroes", st);
      const words = norm(st.q).split(/\s+/).filter(Boolean);
      const list = H.filter(h => (!st.cls || h.cls === st.cls) && (!st.fac || h.fac === st.fac)
        && (!st.star || String(h.star) === st.star) && (!st.boost || (h.bk || []).includes(st.boost))
        && words.every(w => norm(h.n + " " + h.full + " " + h.sk.map(s => s[0]).join(" ") + " "
          + (h.tal || []).map(t => t[0]).join(" ")).includes(w)))
        .sort((a, b) => (st.sort === "tp" ? (b.tp || 0) - (a.tp || 0) : 0)
          || b.star - a.star || a.n.localeCompare(b.n, "ru"));
      $("#hCount").textContent = `Найдено героев: ${list.length} из ${H.length} · статы — на максимуме звёзд и уровня`;
      $("#hList").innerHTML = list.map(h => {
        const top = h.g[h.g.length - 1];
        return `<article class="card hero fac-${FAC_N[h.fac] || 0}">
          <header><div class="who">${(p => p ? `<span class="emblem face">${p}</span>` : `<span class="emblem" title="${esc(h.cls)}">${icon(ICON_MAP.heroClass[h.cls] || "star")}</span>`)(gimg("hero", h.id))}
            <div><div class="nm">${esc(h.n)}</div><div class="sub">${esc(h.full)}</div></div></div>
            <span class="stars" title="Звёзды: старт → максимум">${stars(h.star)}<span class="mutedc">${stars(h.maxStar - h.star)}</span></span></header>
          <div class="chips"><span class="tag a" title="Класс героя${h.fury ? ` · ярость: ${esc(h.fury.toLowerCase())}` : ""}">${esc(h.cls)}</span><span class="tag"><span class="dot"></span>${esc(h.fac)}</span>
            ${h.boost ? `<span class="tag g" title="Кого усиливают походные таланты (по их названиям) и сколько даёт один талант на максимуме">Усиливает ${esc(h.boost)}${h.tp ? ` · до ${h.tp}%` : ""}</span>` : ""}
            ${typeof cmpToggle === "function" ? `<button type="button" class="cmp-tg" data-cmp="${h.id}" aria-pressed="false">${icon("scales")}Сравнить</button>` : ""}</div>
          <div class="kv" title="Базовые статы на максимуме: ${top[0]}★, ранг ${top[1]}, до ${top[2]} ур.">
            <div><span>${icon("swords", "c-food")}Атака</span><b>${fmt(top[3])}</b></div>
            <div><span>${icon("shield", "c-steel")}Защита</span><b>${fmt(top[4])}</b></div>
            <div><span>${icon("heal", "c-ok")}Здоровье</span><b>${fmt(top[5])}</b></div>
          </div>
          ${h.sk.length ? `<details class="more"><summary>Навыки · ${h.sk.length}</summary><div class="skills">${h.sk.map(s => `<span class="chip" title="${esc(s[1])}">${esc(s[0])}</span>`).join("")}</div></details>` : ""}
          ${(h.tal || []).length ? `<details class="more"><summary>Походные таланты</summary>
            <div class="tbl-wrap"><table class="tal"><thead><tr><th class="l">Талант</th>${h.tc.map(c => `<th>${esc(c.replace(" ", "\u00a0"))}</th>`).join("")}</tr></thead>
            <tbody>${h.tal.map(t => `<tr><td class="t l">${esc(t[0])}${t[1] ? ` <span class="mutedc">· без марша</span>` : ""}</td>${t[2].map(v => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
            <p class="hint">Значение одного таланта; «+5», «+8» — пробуждение героя. «Без марша» — действует, даже если герой не в марше.</p>
          </details>` : ""}
          ${typeof talCardHtml === "function" ? talCardHtml(h) : ""}
          <details class="more"><summary>Рост по рангам</summary>
            <div class="tbl-wrap"><table><thead><tr><th>★</th><th>Ранг</th><th>Макс. ур.</th><th>Атака</th><th>Защита</th><th>Здоровье</th></tr></thead>
            <tbody>${h.g.map(g => `<tr><td>${g[0]}</td><td>${g[1]}</td><td>${g[2]}</td><td>${fmt(g[3])}</td><td>${fmt(g[4])}</td><td>${fmt(g[5])}</td></tr>`).join("")}</tbody></table></div>
          </details>
        </article>`;
      }).join("") || `<p class="empty">Никого не нашлось. Сбросьте фильтры.</p>`;
      if (typeof cmpBar === "function") { cmpBar(); cmpMarks(); }
    }
    draw();
  },

  items(body) {
    const types = DATA.meta.itemTypes;
    const st = Object.assign({ q: "", t: "" }, store("refItems") || {});
    const cnt = {};
    DATA.items.forEach(it => { cnt[it[2]] = (cnt[it[2]] || 0) + 1; });
    let shown = 120;
    body.innerHTML = `<div class="filters"><input type="search" id="iQ" placeholder="Название предмета" value="${esc(st.q)}"></div>
      ${chipbar("iT", [["", "Все", icon("gem"), fmt(DATA.items.length)], ...Object.entries(types).map(([k, v]) => [k, v, icon(ITEM_IC[k] || "star"), fmt(cnt[k] || 0)])], st.t)}
      <p class="count" id="iCount"></p>
      <div class="itiles" id="iList"></div>
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn" id="iMore" style="flex:none">Показать ещё</button></div>`;
    $("#iQ").oninput = e => { st.q = e.target.value; shown = 120; draw(); };
    onChip("iT", v => { st.t = v; shown = 120; draw(); });
    $("#iMore").onclick = () => { shown += 240; draw(); };
    function draw() {
      store("refItems", st);
      const words = norm(st.q).split(/\s+/).filter(Boolean);
      const list = DATA.items.filter(it => (!st.t || String(it[2]) === st.t) && words.every(w => norm(it[1]).includes(w)));
      $("#iCount").textContent = `Найдено: ${fmt(list.length)}${list.length > shown ? `, показано ${shown}` : ""}`;
      $("#iList").innerHTML = list.slice(0, shown).map(it =>
        `<div class="itile" title="${esc(it[1])}"><span class="ii">${gimg("item", it[0]) || icon(ITEM_IC[it[2]] || "star", "c-accent")}</span>
          <span class="in">${esc(it[1])}</span><span class="it">${esc(types[it[2]] || "Прочее")}</span></div>`).join("")
        || `<p class="empty">Ничего не найдено</p>`;
      $("#iMore").hidden = list.length <= shown;
      $("#iList").classList.toggle("one-type", !!st.t);
    }
    draw();
  },

  buildings(body) {
    const st = Object.assign({ q: "" }, store("refBuild") || {});
    body.innerHTML = `<div class="filters"><input type="search" id="bQ" placeholder="Название здания" value="${esc(st.q)}"></div>
      <p class="count">${icon("info")} Суммы от 1-го уровня до максимума, без бонусов.</p>
      <div class="rcards" id="bList"></div>`;
    $("#bQ").oninput = e => { st.q = e.target.value; draw(); };
    $("#bList").onclick = e => {
      const b = e.target.closest("[data-id]");
      if (!b) return;
      store("build", Object.assign(store("build") || {}, { id: b.dataset.id, from: 0, to: 1 }));
      location.hash = "#calc";
      CALC.go("build");
    };
    function draw() {
      store("refBuild", st);
      const q = norm(st.q).trim();
      $("#bList").innerHTML = DATA.buildings.filter(b => norm(b.n).includes(q)).map(b => {
        const cost = {}; let time = 0, pw = 0;
        for (const l of b.lv) { addCost(cost, l[2]); time += l[1]; pw = Math.max(pw, l[5]); }
        const max = b.lv[b.lv.length - 1][0], mn = lvName(b.id, max);
        return `<article class="rcard">
          <header><span class="rpic">${gimg("bld", b.id) || icon("castle", "c-gold")}</span>
            <div><b class="rn">${esc(b.n)}</b><span class="rs">макс. ${max}${mn === String(max) ? "" : " · " + esc(mn)}</span></div></header>
          <div class="rkv"><span title="Время до максимума">${icon("clock")}${fmtHuman(time)}</span><span title="Сила">${icon("bolt")}${fmtShort(pw)}</span></div>
          <div class="chips">${RES_KEYS.filter(k => cost[k]).map(k => `<span class="chip">${resIcon(k, "ch")}<b>${fmtShort(cost[k])}</b></span>`).join("")}</div>
          <button class="btn s" data-id="${b.id}">${icon("hammer")}Считать</button>
        </article>`;
      }).join("") || `<p class="empty">Ничего не найдено</p>`;
    }
    draw();
  },

  armies(body) {
    const A = DATA.armies;
    const st = Object.assign({ k: "", t: "" }, store("refArmies") || {});
    const kinds = uniq(A.map(a => a.k));
    body.innerHTML = `${chipbar("aK", [["", "Все", icon("banner"), A.length], ...kinds.map(k => [k, k, tImg(TROOP_IMG[k], "ch") || icon(ICON_MAP.troop[k] || "banner"), A.filter(a => a.k === k).length])], st.k)}
      <div class="filters"><select id="aT" aria-label="Тир">${options(uniq(A.map(a => "T" + a.t)), st.t, "Все тиры")}</select></div>
      <p class="count">${icon("info")} Базовые значения без бонусов, время обучения — за 1 юнит.</p>
      <div id="aList"></div>`;
    onChip("aK", v => { st.k = v; draw(); });
    $("#aT").oninput = e => { st.t = e.target.value; draw(); };
    function card(a) {
      return `<article class="rcard">
        <header><span class="rpic">${gimg("army", a.id) || tImg(TROOP_IMG[a.k]) || icon(ICON_MAP.troop[a.k] || "banner", "c-accent")}</span>
          <div><b class="rn">${esc(a.n)}</b><span class="rs">${esc(a.camp || a.k)}</span></div><span class="tier">T${a.t}</span></header>
        <div class="kv6">
          <div><span>Атака</span><b>${a.atk}</b></div><div><span>Защита</span><b>${a.def}</b></div><div><span>Здоровье</span><b>${a.hp}</b></div>
          <div><span>Скорость</span><b>${a.spd}</b></div><div><span>Груз</span><b>${a.load}</b></div><div><span>Сила</span><b>${a.pw}</b></div>
        </div>
        <div class="chips"><span class="chip" title="Время обучения 1 юнита">${icon("clock")}<b>${fmtClock(a.time)}</b></span>${RES_KEYS.filter(k => a.c[k]).map(k =>
          `<span class="chip">${resIcon(k, "ch")}<b>${fmt(a.c[k])}</b></span>`).join("")}</div>
      </article>`;
    }
    function draw() {
      store("refArmies", st);
      const list = A.filter(a => (!st.k || a.k === st.k) && (!st.t || "T" + a.t === st.t));
      const groups = {};
      list.forEach(a => (groups[a.k] = groups[a.k] || []).push(a));
      $("#aList").innerHTML = Object.entries(groups).map(([k, arr]) =>
        `<section class="gsec"><h2 class="gsec-h"><span class="badge">${tImg(TROOP_IMG[k], "ch") || icon(ICON_MAP.troop[k] || "banner")}</span>${esc(k)}<small>${arr.length}</small></h2>
          <div class="rcards">${arr.map(card).join("")}</div></section>`).join("") || `<p class="empty">Ничего не найдено</p>`;
    }
    draw();
  },
};

/* Что нового в обновлении: data/changes.json (changes_data.py) — сравнение таблиц двух версий игры */
REF_VIEWS.news = function (body) {
  const C = DATA.changes;
  if (!C || !C.from) { body.innerHTML = `<div class="card"><p class="hint">Сравнение версий пока не собрано — нужна прошлая версия таблиц игры.</p></div>`; return; }
  const to = (DATA.meta.version.match(/\d+\.\d+\.\d+/) || [""])[0];
  const pic = k => {
    if (!k) return "";
    const i = k.indexOf(":"), t = k.slice(0, i), v = k.slice(i + 1);
    return t === "hero" ? gimg("hero", v, "nw-img face") : t === "item" ? gimg("item", v, "nw-img") : t === "ev" ? gimg("ev", v, "nw-img") : "";
  };
  const secHtml = sec => `<section class="card nws"><h2>${icon(sec.ic)}${esc(sec.t)}<small>${sec.rows.length}</small></h2>
      <div class="nwgrid${sec.rows.length > 8 ? " dense" : ""}">${sec.rows.map(r => `<div class="nw">${pic(r.k) || `<span class="nw-ic">${icon(sec.ic)}</span>`}
        <div class="nwt"><b>${esc(r.n)}</b>${r.s ? `<small>${esc(r.s)}</small>` : ""}${r.d ? `<span>${esc(r.d)}</span>` : ""}</div></div>`).join("")}</div></section>`;
  // короткие разделы (1–2 пункта) — рядом в одну строку
  const groups = [];
  for (const sec of C.secs) {
    const small = sec.rows.length <= 2, last = groups[groups.length - 1];
    if (last && last.small === small) last.list.push(sec); else groups.push({ small, list: [sec] });
  }
  body.innerHTML = `<section class="card stack"><div class="bhead"><h2>${icon("spark")}Обновление ${esc(C.from)} → ${esc(to)}</h2>
      <span class="hint">Собрано сравнением таблиц игры двух версий: только то, что видно игроку.</span></div>
    ${C.same && C.same.length ? `<p class="callout ok">${icon("check")}<span>Без изменений: ${esc(C.same.join(", "))} — калькуляторы считают как раньше.</span></p>` : ""}</section>
    ${groups.map(g => g.small ? `<div class="nwsmall">${g.list.map(secHtml).join("")}</div>` : g.list.map(secHtml).join("")).join("")}`;
};

PAGES.ref = {
  init() {
    const tab = store("refTab") || "heroes";
    const show = id => { store("refTab", id); REF_VIEWS[id]($("#refBody")); };
    pills($("#refTabs"), REF_TABS, tab, show);
    show(tab);
  },
};
