/* Поиск по всему сайту: калькуляторы, гайды и их разделы, герои, предметы, здания, исследования, войска, события.
   Кнопка-лупа в шапке и клавиша «/». Индекс строится в браузере из DATA при первом поиске. */
"use strict";

const SEARCH_KINDS = {
  page: "Страницы", calc: "Калькуляторы", guide: "Гайды", sec: "Разделы гайдов", hero: "Герои", ev: "События",
  bld: "Здания", tech: "Исследования", army: "Войска", item: "Предметы",
};
const SEARCH_LIMIT = { item: 8, sec: 6, guide: 6 };
let SEARCH_IX = null;

// текст гайда без разметки: без строк-разделителей таблиц, «|» → «·», без #, >, [!tip]
function searchPlain(md) {
  const lines = md.replace(/\r/g, "").split("\n")
    .filter(l => !/^\s*\|?[\s:|-]+\|?\s*$/.test(l) || !/-{3}/.test(l))
    .map(l => l.replace(/^\s*(#+|>|[-*]|\d+\.)\s*/, "").replace(/\[![a-z]+\]\s*/gi, "")
      .replace(/^\||\|$/g, "").replace(/\s*\|\s*/g, " · "));
  const t = lines.join(" ");
  return typeof plainText === "function" ? plainText(t) : t;
}

/* переходы: калькулятор (с передачей), вкладка Справочника (с фильтром) */
function searchGoPage(page) {
  location.hash = page;
  setTimeout(() => { const s = $("#page-" + page); if (s) s.scrollIntoView({ block: "start" }); }, 40);
}
function searchCalc(id, ho) {
  CALC.tab = id;
  store("calcTab", id);
  if (PAGES.calc.inited) CALC.go(id, ho); else CALC.handoff = ho || null;
  searchGoPage("calc");
}
function searchRef(tab, key, patch) {
  store(key, Object.assign(store(key) || {}, patch));
  store("refTab", tab);
  if (PAGES.ref.inited) {
    $$("#refTabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.id === tab)));
    REF_VIEWS[tab]($("#refBody"));
  }
  searchGoPage("ref");
}

// слова, по которым ищут калькулятор, если их нет в названии
const SEARCH_WORDS = {
  week: "неделя план когда тратить ускорения энергия придержать копить дни события расписание",
  raid: "рейд сбор рейда марш сколько слать войск вместимость зал войны крепость участники джойн",
  gather: "сбор плитка плитки рудник ферма еда дерево сталь топливо нагрузка транспорт сколько войск скорость сбора",
  mobil: "мобилизация задания доска очки альянс фермы лечение обучение сила юнитов",
  boxes: "сундук коробка шанс шансы вероятность выпадет содержимое карта выбора припасы ящик подарок",
};

function searchIndex() {
  if (SEARCH_IX) return SEARCH_IX;
  const ix = [];
  const add = (kind, title, sub, img, go, text) =>
    ix.push({ kind, title, sub: sub || "", img: img || "", go, key: norm(title), text: text || "", body: norm(text || "") });
  const term = t => t ? `<img class="gimg ch" src="${t.src}" alt="" loading="lazy">` : "";

  if (DATA.squad) {
    add("page", "Отряд", "Сборка марша: герои, Дух, снаряжение, обереги — и против кого он лучше", icon("swords"), () => searchGoPage("squad"), "калькулятор отряда сетап марш атака защита статы бой соперник сила облик облики скин скины");
    [1, 2, 3, 4].forEach(t => add("page", `Сетап: ${t === 4 ? "сбор" : SQ_T[t].toLowerCase()}`, "Лучший отряд на максимуме прокачки", tImg(SQ_T[t], "ch") || icon("star"),
      () => { store("setupT", t); if (PAGES.setups.inited) { const b = $(`#setupsTabs [data-id="${t}"]`); if (b) b.click(); } searchGoPage("setups"); }, "сетапы максимум лучшие герои состав"));
  }
  CALC_TABS.forEach(([id, t, ic, d, , imgT]) => add("calc", t, d, (imgT && tImg(imgT, "ch")) || icon(ic || "star"), () => searchCalc(id), SEARCH_WORDS[id] || (id === "hunt" ? "квилла квиллы куры Падшие монстр рейд лесенка баг-отряд Адское Пламя тиры состав марша" : id === "shop" ? "магазин магазины обмен купить алмазы монеты выгодно медали испытаний где взять Обол Стикса" : id === "season" ? "сезон поход пылающий души предков душа трансуран фрагменты разрушение плацдарм" : id === "ally" ? "альянс клан вклад вклады честь технологии навыки альянса расширение" : id === "tower" ? "башня испытание испытания медали этаж уровень стражи финальная битва" : id === "stock" ? "рюкзак запас усилители осколки модификаторы потратить прокачать" : "")));
  (DATA.guides || []).forEach(g => {
    const img = typeof guideIcon === "function" ? term(guideIcon(g)) : "";
    add("guide", g.title, g.section, img || icon("book"), () => gotoGuide(g.slug), searchPlain(g.md));
    (g.md.match(/^##+ .+$/gm) || []).forEach(h => {
      const s = h.replace(/^#+\s*/, "").trim();
      if (s && s !== "Коротко") add("sec", s, g.title, img || icon("book"), () => gotoGuide(g.slug, s));
    });
  });
  (DATA.heroes || []).forEach(h => add("hero", h.n, `${h.full} · ${h.cls} · ${h.maxStar}★`, gimg("hero", h.id, "ch") || icon("crown"),
    () => searchRef("heroes", "refHeroes", { q: h.n, cls: "", fac: "", star: "", boost: "" }),
    h.sk.map(s => s[0]).join(" ") + " " + (h.tal || []).map(t => t[0]).join(" ")));
  // события: из календаря и из калькулятора очков
  const evs = new Map();
  ((DATA.events && DATA.events.cyclic) || []).forEach(e => evs.set(e.name, { desc: e.desc, cal: true }));
  ((DATA.events && DATA.events.snapshot && DATA.events.snapshot.items) || []).forEach(e => evs.set(e.name, Object.assign(evs.get(e.name) || {}, { cal: true })));
  ((DATA.score && DATA.score.events) || []).forEach(e => evs.set(e.n, Object.assign(evs.get(e.n) || {}, { score: e.id })));
  evs.forEach((v, n) => add("ev", n, v.cal ? "Расписание и подсказки" : "Очки события — калькулятор",
    gimg("ev", n, "ch") || icon("calendar"),
    () => v.cal ? searchGoPage("events") : searchCalc("score", { score: { ev: v.score, stage: 0 } }), v.desc));
  (DATA.buildings || []).filter(b => !b.aux).forEach(b => add("bld", b.n, "Стройка: уровни, ресурсы, время", gimg("bld", b.id, "ch") || icon("castle"),
    () => { store("build", Object.assign(store("build") || {}, { id: String(b.id), from: 0, to: 1 })); searchCalc("build"); }));
  const tabs = (DATA.meta && DATA.meta.techTabs) || {};
  (DATA.techs || []).forEach(t => add("tech", t.n, tabs[t.tab] || "Исследование", gimg("tech", t.id, "ch") || icon("flask"),
    () => { store("tech", Object.assign(store("tech") || {}, { mode: "one", id: String(t.id), from: 0, to: 1 })); searchCalc("tech"); }, t.d));
  (DATA.armies || []).forEach(a => add("army", a.n, `${a.k} · T${a.t}`, gimg("army", a.id, "ch") || icon("banner"),
    () => searchRef("armies", "refArmies", { k: a.k, t: "T" + a.t })));
  const types = (DATA.meta && DATA.meta.itemTypes) || {}, seen = new Set();
  (DATA.items || []).forEach(([id, n, t]) => {
    if (seen.has(n)) return;
    seen.add(n);
    add("item", n, types[t] || "Предмет", gimg("item", String(id), "ch") || icon("gem"), () => searchRef("items", "refItems", { q: n, t: "" }));
  });
  return (SEARCH_IX = ix);
}

// [[вид, [{it, score}]]] — группы по лучшему совпадению
function searchRun(q) {
  const words = norm(q).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const phrase = words.join(" "), groups = new Map();
  for (const it of searchIndex()) {
    const inTitle = words.every(w => it.key.includes(w));
    if (!inTitle && !(it.body && words.every(w => it.key.includes(w) || it.body.includes(w)))) continue;
    const score = !inTitle ? 3 : it.key === phrase ? 0 : it.key.startsWith(phrase) ? 1 : 2;
    if (!groups.has(it.kind)) groups.set(it.kind, []);
    groups.get(it.kind).push({ it, score });
  }
  return [...groups.entries()]
    .map(([k, list]) => [k, list.sort((a, b) => a.score - b.score || a.it.title.length - b.it.title.length)])
    .sort((a, b) => a[1][0].score - b[1][0].score || Object.keys(SEARCH_KINDS).indexOf(a[0]) - Object.keys(SEARCH_KINDS).indexOf(b[0]));
}

// кусок текста гайда вокруг первого найденного слова
function searchSnippet(it, words) {
  if (!it.text) return "";
  const i = Math.min(...words.map(w => it.body.indexOf(w)).filter(x => x >= 0));
  if (!isFinite(i)) return "";
  const a = Math.max(0, i - 50), s = it.text.slice(a, i + 90).trim();
  let h = esc(s);
  words.forEach(w => { h = h.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"), "<mark>$1</mark>"); });
  return (a ? "…" : "") + h + "…";
}

function searchOpen() {
  let box = $("#srch");
  if (!box) {
    box = document.createElement("div");
    box.id = "srch";
    box.className = "srch";
    box.innerHTML = `<div class="srch-panel" role="dialog" aria-label="Поиск по сайту">
      <div class="srch-bar">${icon("search")}<input type="search" id="srchQ" placeholder="Гайды, герои, предметы, здания, события…" autocomplete="off">
        <button type="button" class="srch-x" id="srchX" aria-label="Закрыть">✕</button></div>
      <div class="srch-res" id="srchRes"></div></div>`;
    document.body.appendChild(box);
    const q = $("#srchQ"), res = $("#srchRes");
    let shown = [], act = -1;
    const mark = i => {
      act = i;
      $$(".srch-it", res).forEach((x, j) => x.classList.toggle("act", j === i));
      const el = $$(".srch-it", res)[i];
      if (el) el.scrollIntoView({ block: "nearest" });
    };
    const draw = () => {
      if (!DATA.meta) { res.innerHTML = `<p class="hint">Загружаю данные…</p>`; return; }
      const words = norm(q.value).trim().split(/\s+/).filter(Boolean);
      if (!words.length) {
        res.innerHTML = `<p class="hint srch-hint">Например: <button type="button" data-ex="Сидерит">Сидерит</button> <button type="button" data-ex="Канун Похода">Канун Похода</button> <button type="button" data-ex="Седрик">Седрик</button> <button type="button" data-ex="Способности">Способности</button></p>`;
        shown = []; act = -1;
        return;
      }
      const groups = searchRun(q.value);
      shown = [];
      res.innerHTML = groups.length ? groups.map(([k, list]) => {
        const lim = SEARCH_LIMIT[k] || 5;
        return `<div class="srch-g"><h4>${esc(SEARCH_KINDS[k])}<small>${list.length > lim ? `${lim} из ${list.length}` : list.length}</small></h4>
          ${list.slice(0, lim).map(({ it, score }) => {
            const i = shown.push(it) - 1;
            const snip = score === 3 && it.kind === "guide" ? searchSnippet(it, words) : "";
            return `<button type="button" class="srch-it" data-i="${i}"><span class="srch-ic">${it.img}</span>
              <span class="srch-t"><b>${esc(it.title)}</b><small>${snip || esc(it.sub)}</small></span></button>`;
          }).join("")}</div>`;
      }).join("") : `<p class="empty">Ничего не нашлось. Попробуйте часть слова: «точил», «ускор».</p>`;
      mark(shown.length ? 0 : -1);
    };
    const pick = i => { const it = shown[i]; if (!it) return; searchClose(); it.go(); };
    q.oninput = draw;
    q.onkeydown = e => {
      if (e.key === "ArrowDown") { e.preventDefault(); mark(Math.min(shown.length - 1, act + 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); mark(Math.max(0, act - 1)); }
      else if (e.key === "Enter") { e.preventDefault(); pick(act); }
    };
    res.onclick = e => {
      const ex = e.target.closest("[data-ex]");
      if (ex) { q.value = ex.dataset.ex; draw(); q.focus(); return; }
      const b = e.target.closest(".srch-it");
      if (b) pick(+b.dataset.i);
    };
    $("#srchX").onclick = searchClose;
    box.addEventListener("click", e => { if (e.target === box) searchClose(); });
    box._draw = draw;
  }
  box.hidden = false;
  document.body.classList.add("srch-on");
  box._draw();
  const q = $("#srchQ");
  q.focus();
  q.select();
}
function searchClose() {
  const box = $("#srch");
  if (box) box.hidden = true;
  document.body.classList.remove("srch-on");
}

document.addEventListener("keydown", e => {
  const box = $("#srch");
  if (e.key === "Escape" && box && !box.hidden) { searchClose(); return; }
  if (e.key === "/" && !e.ctrlKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
    e.preventDefault();
    searchOpen();
  }
});
document.addEventListener("DOMContentLoaded", () => {
  const wrap = $(".top .wrap");
  if (!wrap || $("#srchBtn")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.id = "srchBtn";
  b.className = "srch-btn";
  b.title = "Поиск по сайту (клавиша /)";
  b.setAttribute("aria-label", "Поиск по сайту");
  b.innerHTML = icon("search") + "<span>Поиск</span>";
  b.onclick = searchOpen;
  wrap.appendChild(b);
});
