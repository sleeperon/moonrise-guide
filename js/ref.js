/* Справочник: герои, предметы, здания, войска. */
"use strict";

const REF_TABS = [["heroes", "Герои", "crown", "Кого усиливают, навыки и таланты", undefined, "Тотемия"],
  ["items", "Предметы", "gem", "Поиск по названию и категории", undefined, "Сундук с Материалами"],
  ["buildings", "Здания", "castle", "Сколько времени и ресурсов до максимума", undefined, "Сумеречный Дворец"],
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
      $("#hCount").textContent = `Героев: ${list.length}${list.length < H.length ? ` из ${H.length}` : ""}`;
      $("#hList").innerHTML = list.map(h => {
        const top = h.g[h.g.length - 1];
        return `<article class="card hero fac-${FAC_N[h.fac] || 0}">
          <header>${(p => `<span class="emblem${p ? " face" : ""}">${p || icon(ICON_MAP.heroClass[h.cls] || "star")}</span>`)(gimg("hero", h.id, "", true))}
            <div><div class="nm">${esc(h.n)}</div><div class="sub">${esc(h.cls)} · ${esc(h.fac)}</div>
              <span class="stars" title="Звёзды: старт → максимум">${stars(h.star)}<i>${stars(h.maxStar - h.star)}</i></span></div></header>
          ${h.boost ? `<p class="hero-b" title="По походным талантам: сколько даёт один талант на максимуме">Усиливает ${esc(h.boost)}${h.tp ? ` <b>до ${h.tp}%</b>` : ""}</p>` : ""}
          <details class="more"><summary>Подробнее</summary>
            <p class="hint">${esc(h.full)}${h.fury ? ` · ярость: ${esc(h.fury.toLowerCase())}` : ""}</p>
            <div class="kv" title="Базовые статы на максимуме: ${top[0]}★, ранг ${top[1]}, до ${top[2]} ур.">
              <div><span>Атака</span><b>${fmt(top[3])}</b></div><div><span>Защита</span><b>${fmt(top[4])}</b></div><div><span>Здоровье</span><b>${fmt(top[5])}</b></div></div>
            ${h.sk.length ? `<h4>Навыки</h4><ul class="hsk">${h.sk.map(s => `<li><b>${esc(s[0])}</b>${s[1] ? `<small>${esc(s[1])}</small>` : ""}</li>`).join("")}</ul>` : ""}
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
            ${typeof cmpToggle === "function" ? `<button type="button" class="cmp-tg" data-cmp="${h.id}" aria-pressed="false">${icon("scales")}Сравнить с другим</button>` : ""}
          </details>
        </article>`;
      }).join("") || `<p class="empty">Никого не нашлось. Сбросьте фильтры.</p>`;
      if (typeof cmpBar === "function") { cmpBar(); cmpMarks(); }
    }
    draw();
  },

  // Одинаковые предметы разного размера — одна карточка: «Еда · 10 видов: от 1 000 до 1 000 000»
  itemGroups() {
    if (this._ig) return this._ig;
    const RX = /\d[\d\u00a0.]*\d|\d+/g, m = new Map();
    DATA.items.forEach(it => { if (/платн/i.test(it[1])) return; const k = it[2] + "|" + it[1].replace(RX, "#").replace(/\(# ?(мин|ч|дн|д|дней)\.?\)/g, "(#)");   // минуты, часы и дни — тоже один предмет
      (m.get(k) || m.set(k, []).get(k)).push(it); });
    return (this._ig = [...m].map(([k, L]) => {
      const key = k.slice(k.indexOf("|") + 1), names = [...new Set(L.map(x => x[1]))];
      if (L.length === 1) return { n: L[0][1], L, v: [], q: norm(L[0][1]) };
      const t = names.length === 1 ? key : ITEM_ONE[key] || key.replace(/\s*\([^)]*#[^)]*\)/g, "").replace(/^Ур\. #\s*|\s*#-го Ур\.|\s*[xX]?#★?%?(\s*Ур\.)?/g, " ").replace(/\s+/g, " ").trim();
      // «(7 д.)», «3★», «10 000» — чем виды отличаются
      const v = names.length === 1 ? [] : names.map(n => {
        const nums = n.match(RX) || [], par = (n.match(/\(([^)]*\d[^)]*)\)/) || [])[1];
        return /^#%/.test(key) ? n.match(/^\d+%/)[0] + (par ? `, ${par}` : "") : par && nums.length === 1 ? par : /★/.test(key) ? nums[0] + "★" : /Ур\./.test(key) ? nums[0] + " ур." : nums[0];
      });
      return { n: t.charAt(0).toUpperCase() + t.slice(1), L, v, same: names.length === 1 && /^Яшма/.test(key) ? L.length : 0, q: norm(t + " " + names.join(" ")) };
    }));
  },

  items(body) {
    const types = DATA.meta.itemTypes;
    const st = Object.assign({ q: "", t: "" }, store("refItems") || {});
    const cnt = {};
    const G = this.itemGroups();
    G.forEach(g => { cnt[g.L[0][2]] = 1; });
    let shown = 120;
    body.innerHTML = `<div class="filters"><input type="search" id="iQ" placeholder="Название предмета" value="${esc(st.q)}"></div>
      ${chipbar("iT", [["", "Все"], ...Object.entries(types).filter(([k]) => cnt[k]).map(([k, v]) => [k, v])], st.t)}
      <p class="count" id="iCount"></p>
      <div class="itiles" id="iList"></div>
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn" id="iMore" style="flex:none">Показать ещё</button></div>`;
    $("#iQ").oninput = e => { st.q = e.target.value; shown = 120; draw(); };
    onChip("iT", v => { st.t = v; shown = 120; draw(); });
    $("#iMore").onclick = () => { shown += 240; draw(); };
    function draw() {
      store("refItems", st);
      const words = norm(st.q).split(/\s+/).filter(Boolean);
      const list = G.filter(g => (!st.t || String(g.L[0][2]) === st.t) && words.every(w => g.q.includes(w)));
      $("#iCount").textContent = `Найдено: ${fmt(list.length)}${list.length > shown ? `, показано ${shown}` : ""}`;
      $("#iList").innerHTML = list.slice(0, shown).map(g => {
        // картинка — самого крупного вида: у него она понятнее
        const it = g.L[g.L.length - 1], pic = gimg("item", it[0], "", true) || gimg("item", g.L[0][0], "", true) || icon(ITEM_IC[it[2]] || "star", "c-accent");
        const sub = g.v.length > 3 ? `${g.v.length} ${plural(g.v.length, "вид", "вида", "видов")}: ${esc(g.v[0])} … ${esc(g.v[g.v.length - 1])}` : g.v.length ? esc(g.v.join(" · ")) : g.same ? `${g.same} ${plural(g.same, "уровень", "уровня", "уровней")}` : "";
        const top = `<span class="ii">${pic}</span><span class="in">${esc(g.n)}</span>${sub ? `<span class="iv">${sub}</span>` : ""}`;
        return g.v.length > 3 ? `<details class="itile"><summary>${top}</summary><p>${g.v.map(x => `<span>${esc(x)}</span>`).join("")}</p></details>` : `<div class="itile">${top}</div>`;
      }).join("")
        || `<p class="empty">Ничего не найдено</p>`;
      $("#iMore").hidden = list.length <= shown;
      $("#iList").classList.toggle("one-type", !!st.t);
    }
    draw();
  },

  buildings(body) {
    const st = Object.assign({ q: "" }, store("refBuild") || {});
    body.innerHTML = `<div class="filters"><input type="search" id="bQ" placeholder="Название здания" value="${esc(st.q)}"></div>
      <p class="count">Сколько нужно от 1-го уровня до максимума, без бонусов.</p>
      <div class="rcards" id="bList"></div>`;
    $("#bQ").oninput = e => { st.q = e.target.value; draw(); };
    $("#bList").onclick = e => {
      const b = e.target.closest("[data-id]");
      if (!b) return;
      store("build", Object.assign(store("build") || {}, { id: b.dataset.id, from: 0, to: 1 }));
      CALC.go("build");
    };
    function draw() {
      store("refBuild", st);
      const q = norm(st.q).trim();
      $("#bList").innerHTML = DATA.buildings.filter(b => norm(b.n).includes(q)).map(b => {
        const cost = {}; let time = 0;
        for (const l of b.lv) { addCost(cost, l[2]); time += l[1]; }
        const max = b.lv[b.lv.length - 1][0];
        return `<article class="rcard">
          <header><span class="rpic">${gimg("bld", b.id) || icon("castle", "c-gold")}</span>
            <div><b class="rn">${esc(b.n)}</b><span class="rs">до ${max}-го уровня<br>${fmtHuman(time)}</span></div></header>
          <div class="chips">${RES_KEYS.filter(k => cost[k]).map(k => `<span class="chip">${resIcon(k, "ch")}<b>${fmtShort(cost[k])}</b></span>`).join("")}</div>
          <button type="button" class="lnk" data-id="${b.id}">Посчитать стройку</button>
        </article>`;
      }).join("") || `<p class="empty">Ничего не найдено</p>`;
    }
    draw();
  },

  armies(body) {
    const A = DATA.armies;
    const st = Object.assign({ k: "", t: "" }, store("refArmies") || {});
    const kinds = uniq(A.map(a => a.k));
    body.innerHTML = `${chipbar("aK", [["", "Все", "", undefined], ...kinds.map(k => [k, k, tImg(TROOP_IMG[k], "ch") || icon(ICON_MAP.troop[k] || "banner"), undefined])], st.k)}
      <div class="filters"><select id="aT" aria-label="Тир">${options(uniq(A.map(a => "T" + a.t)), st.t, "Все тиры")}</select></div>
      <p class="count">Базовые значения без бонусов. Время и цена обучения — за одного юнита.</p>
      <div id="aList"></div>`;
    onChip("aK", v => { st.k = v; draw(); });
    $("#aT").oninput = e => { st.t = e.target.value; draw(); };
    const row = a => `<tr><td class="l"><span class="u">${gimg("army", a.id, "sm") || tImg(TROOP_IMG[a.k], "sm") || ""}<span><b>T${a.t}</b> ${esc(a.n)}</span></span></td>
      <td>${a.atk}</td><td>${a.def}</td><td>${a.hp}</td><td class="wide">${a.spd}</td><td>${a.load}</td><td class="wide">${a.pw}</td>
      <td class="wide">${fmtClock(a.time).replace(/^00:/, "")}</td><td class="wide l">${costLine(Object.fromEntries(RES_KEYS.filter(k => a.c[k]).map(k => [k, a.c[k]])))}</td></tr>`;
    function draw() {
      store("refArmies", st);
      const list = A.filter(a => (!st.k || a.k === st.k) && (!st.t || "T" + a.t === st.t));
      const groups = {};
      list.forEach(a => (groups[a.k] = groups[a.k] || []).push(a));
      $("#aList").innerHTML = Object.entries(groups).map(([k, arr]) =>
        `<section class="lgrp"><h2>${esc(k)}</h2>
          <div class="tbl-wrap"><table class="army-t"><thead><tr><th class="l">Юнит</th><th>Атака</th><th>Защита</th><th>ОЗ</th><th class="wide">Скорость</th><th>Груз</th><th class="wide">Сила</th><th class="wide">Обучение</th><th class="wide l">Цена</th></tr></thead>
          <tbody>${arr.map(row).join("")}</tbody></table></div></section>`).join("") || `<p class="empty">Ничего не найдено</p>`;
    }
    draw();
  },
};

/* Что нового в обновлении: data/changes.json (changes_data.py) — сравнение таблиц двух версий игры */
REF_VIEWS.news = function (body) {
  const C = DATA.changes;
  if (!C || !C.from) { body.innerHTML = `<div class="card"><p class="hint">Сравнение версий пока не собрано — нужна прошлая версия таблиц игры.</p></div>`; return; }
  const to = (DATA.meta.version.match(/\d+\.\d+\.\d+/) || [""])[0];
  const row = r => rowPic(r.k) || tImg(`Дух Зверя «${r.n}»`, "nw-img");
  const rowPic = k => {
    if (!k) return "";
    const i = k.indexOf(":"), t = k.slice(0, i), v = k.slice(i + 1);
    return t === "hero" ? gimg("hero", v, "nw-img face") : t === "item" ? gimg("item", v, "nw-img") : t === "ev" ? gimg("ev", v, "nw-img") : "";
  };
  const SEC = { crown: "heroes", sprout: "beasts", shield: "gear", calendar: "cal", gem: "chest" };
  // «Золотая Ночь (1 д.), (3 д.), (7 д.)» — одна строка
  const merge = rows => {
    const m = new Map();
    rows.forEach(r => { const n = r.n.replace(/\s*\((\d+ д\.|вечно)\)$/, ""), o = m.get(n); if (o) { o.c++; } else m.set(n, Object.assign({}, r, { n, c: 1 })); });
    return [...m.values()].map(r => (r.c > 1 ? Object.assign(r, { s: `${r.c} ${plural(r.c, "срок", "срока", "сроков")} действия` }) : r));
  };
  const secHtml = s0 => { const sec = Object.assign({}, s0, { rows: merge(s0.rows) }); return `<section class="card nws"><h2>${pic(SEC[sec.ic], "ch") || icon(sec.ic)}${esc(sec.t)}<small>${sec.rows.length}</small></h2>
      <div class="nwgrid${sec.rows.length > 8 ? " dense" : ""}">${sec.rows.map(r => `<div class="nw">${row(r) || pic(SEC[sec.ic], "nw-img") || `<span class="nw-ic">${icon(sec.ic)}</span>`}
        <div class="nwt"><b>${esc(r.n)}</b>${r.s ? `<small>${esc(r.s)}</small>` : ""}${r.d ? `<span>${esc(r.d)}</span>` : ""}</div></div>`).join("")}</div></section>`; };
  // короткие разделы (1–2 пункта) — рядом в одну строку
  const groups = [];
  for (const sec of C.secs) {
    const small = sec.rows.length <= 2, last = groups[groups.length - 1];
    if (last && last.small === small) last.list.push(sec); else groups.push({ small, list: [sec] });
  }
  body.innerHTML = `<section class="card stack"><div class="bhead"><h2>${icon("spark")}Обновление ${esc(C.from)} → ${esc(to)}</h2>
      <span class="hint">Собрано сравнением таблиц игры двух версий: только то, что видно игроку.</span></div>
    ${C.same && C.same.length ? `<p class="callout ok">${icon("check")}<span>Без изменений: ${esc(C.same.join(", "))} — расчёты прежние.</span></p>` : ""}</section>
    ${groups.map(g => g.small ? `<div class="nwsmall">${g.list.map(secHtml).join("")}</div>` : g.list.map(secHtml).join("")).join("")}`;
};

// карточки предметов, у которых число стоит первым: «# Еды» → «Еда»
const ITEM_ONE = { "# Еды": "Еда", "# Дерева": "Дерево", "# Стали": "Сталь", "# Топлива": "Топливо", "# Микстур": "Микстуры", "# Эссенции": "Эссенция", "# Энергии": "Энергия",
  "# Опыта Владыки": "Опыт Владыки", "# Очков VIP": "Очки VIP", "# Опыта Святой": "Опыт Святой", "# Даров Развития": "Дары Развития", "# Даров Войны": "Дары Войны",
  "#% уск. строительства (#)": "Бонус скорости строительства", "#% уск. исследования (#)": "Бонус скорости исследований", "#% уск. обучения (#)": "Бонус скорости обучения",
  "#% бонус Атаки (#)": "Бонус Атаки", "#% бонус Защиты (#)": "Бонус Защиты", "#% Сокращённые Пайки (#)": "Сокращённые Пайки", "#% ускорение сбора (#)": "Ускорение сбора", "#★ Железная Стружка": "Железная Стружка" };

PAGES.ref = {
  tab(id) {
    const t = REF_TABS.some(x => x[0] === id) ? id : store("refTab") || "heroes", same = t === (store("refTab") || "heroes");
    store("refTab", t);
    if (this.inited && !same) { this.init(); window.scrollTo(0, 0); }
  },
  init() {
    const id = store("refTab") || "heroes";
    const T = REF_TABS.find(t => t[0] === id);
    $("#refTitle").textContent = T[1];
    $("#refLead").textContent = T[3];
    REF_VIEWS[id]($("#refBody"));
  },
};
