/* Общие утилиты, загрузка данных и переключение разделов. */
"use strict";

// Название клана в шапке — впишите своё (пустая строка = «Myths of Moonrise»).
const SITE = { clan: "" };

const DATA = {};
const RES_KEYS = ["food", "wood", "steel", "fuel"];   // основные ресурсы (на них действуют скидки)
const COST_KEYS = [...RES_KEYS, "ess"];                // + Эссенция (Дух Зверя, Круг Призыва)

/* ---------- форматирование ---------- */
const nf = new Intl.NumberFormat("ru-RU");
function fmt(n) { return nf.format(Math.round(n || 0)); }
function fmtShort(n) {
  n = Math.round(n || 0);
  const a = Math.abs(n);
  if (a >= 1e9) return trim(n / 1e9) + "\u00a0млрд";
  if (a >= 1e6) return trim(n / 1e6) + "\u00a0млн";
  if (a >= 1e4) return trim(n / 1e3) + "\u00a0тыс";
  return fmt(n);
}
function trim(x) { return (Math.round(x * 100) / 100).toLocaleString("ru-RU"); }

// секунды → «2д 03:15:20» и «2 д 3 ч 15 мин»
function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600),
    m = Math.floor(sec % 3600 / 60), s = sec % 60;
  const p = v => String(v).padStart(2, "0");
  return (d ? d + "д " : "") + p(h) + ":" + p(m) + ":" + p(s);
}
function fmtHuman(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  if (sec < 60) return sec + " с";
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
  const out = [];
  if (d) out.push(d + " д");
  if (h) out.push(h + " ч");
  if (m && d < 10) out.push(m + " мин");
  return out.join(" ") || "0 мин";
}
// длительность ускорителя: 60 → «1 мин», 3600 → «1 ч», 86400 → «24 ч»
function fmtSpeedup(sec) {
  if (sec % 3600 === 0) return sec / 3600 + " ч";
  if (sec % 60 === 0) return sec / 60 + " мин";
  return sec + " с";
}

/* ---------- разбор ввода ---------- */
// «1,5м», «200k», «3 млн», «2кк», «1 200 000» → число
function parseAmount(text) {
  let t = String(text || "").trim().toLowerCase().replace(/\s+/g, "").replace(",", ".");
  if (!t) return 0;
  const m = t.match(/^(-?\d+(?:\.\d+)?)(.*)$/);
  if (!m) return NaN;
  const mult = { "": 1, k: 1e3, "к": 1e3, "тыс": 1e3, m: 1e6, "м": 1e6, "кк": 1e6, "млн": 1e6,
    b: 1e9, g: 1e9, "млрд": 1e9, "ккк": 1e9 }[m[2].replace(/\.$/, "")];
  return mult === undefined ? NaN : parseFloat(m[1]) * mult;
}

// «1д 2ч 30м», «2h30m», «1д 02:30:00», «02:30» (чч:мм), «90» (минуты) → секунды
function parseDuration(text) {
  let t = String(text || "").trim().toLowerCase().replace(",", ".");
  if (!t) return NaN;
  const units = { "д": 86400, d: 86400, "ч": 3600, h: 3600, "м": 60, m: 60, "с": 1, s: 1 };
  let total = 0;
  const clock = t.match(/(\d+):(\d{1,2})(?::(\d{1,2}))?/);
  if (clock) {
    total += +clock[1] * 3600 + +clock[2] * 60 + +(clock[3] || 0);
    t = t.replace(clock[0], " ");
  }
  const re = /(\d+(?:\.\d+)?)\s*([а-яёa-z]+)/g;
  let mm;
  while ((mm = re.exec(t))) {
    const u = units[mm[2][0]];
    if (u === undefined) return NaN;
    total += parseFloat(mm[1]) * u;
  }
  const left = t.replace(re, "").trim();
  if (left) {
    if (/^\d+(?:\.\d+)?$/.test(left)) total += parseFloat(left) * 60;
    else return NaN;
  }
  return Math.round(total);
}

// игровая формула скорости: время = базовое / (1 + бонус%)
function withBonus(sec, bonus) { return sec / (1 + (bonus || 0) / 100); }

/* ---------- DOM ---------- */
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }
function html(el, s) { el.innerHTML = s; return el; }
function norm(s) { return String(s || "").toLowerCase().replace(/ё/g, "е"); }

// поля «есть в запасе» у расчётов общие: их подставляет и забирает js/bag.js; во время примера всё живёт в памяти (js/demo.js)
function store(key, val) {
  if (typeof DEMO !== "undefined" && DEMO.on) return DEMO.store(key, val);
  const bag = typeof BAG !== "undefined" ? BAG : null;
  try {
    if (val === undefined) { const v = JSON.parse(localStorage.getItem("gaider." + key)); return bag ? bag.pull(key, v) : v; }
    localStorage.setItem("gaider." + key, JSON.stringify(val));
    if (bag) bag.push(key, val);
  } catch (e) { return null; }
}

function resName(k) { return DATA.meta.res[k] || k; }
/* Игровая иконка по номеру: data/icons.json → ids (build_icons.py): hero, bld, army, tech, item, res, sp.
   Нет файла или иконки — пустая строка, тогда страница показывает свой значок. */
function gimg(kind, id, cls, lazy) {
  const m = DATA.icons && DATA.icons.ids && DATA.icons.ids[kind];
  const v = m && m[id];
  return v ? `<img class="gimg ${cls || ""}" src="img/game/${v}.webp" alt=""${lazy ? ` loading="lazy"` : ""} decoding="async">` : "";
}
function resIcon(k, cls) { return gimg("res", k, cls) || icon(k, "c-" + k); }
function costChips(cost, mult) {
  const keys = COST_KEYS.filter(k => cost[k]);
  if (!keys.length) return '<span class="mutedc">без ресурсов</span>';
  return '<div class="chips">' + keys.map(k =>
    `<span class="chip">${resIcon(k, "ch")} ${esc(resName(k))} <b>${fmtShort(cost[k] * (mult || 1))}</b></span>`).join("") + "</div>";
}
function addCost(a, b, mult) {
  for (const k in b) a[k] = (a[k] || 0) + b[k] * (mult || 1);
  return a;
}
// плитка-показатель: ic — имя иконки (или готовый HTML картинки), icCls — её цвет
// подпись, которая повторяет число («2 000» под «2 000» или «16 400 000» под «16,4 млн»), уходит во всплывающую подсказку
/* Игровые картинки вместо серых значков: имя → [вид, номер] из data/icons.json (build_icons.py) */
const PIC = { time: ["tk", 30], ap: ["tk", 16], energy: ["tk", 15], heroes: ["tk", 2], gear: ["tk", 11], gems: ["tk", 17], cart: ["tk", 28], loot: ["tk", 9],
  scales: ["tk", 36], note: ["tk", 37], beasts: ["tk", 38], research: ["tk", 1], build: ["tk", 3], train: ["tk", 27], soul: ["tk", 39], heal: ["bld", 411000], castle: ["bld", 400000] };
"power atk def cup score cal rally ally list team gift hero march chest vip oracle beast medal".split(" ").forEach(k => { PIC[k] = PIC[k] || ["pic", k]; });
const pic = (n, cls) => (PIC[n] ? gimg(PIC[n][0], String(PIC[n][1]), cls) : "");
// показатель → картинка: одна и та же во всех расчётах
const STAT_PIC = { "Время": "time", "На одного": "time", "Срок": "cal", "Таймеры": "time", "Нужно закрыть": "time", "Потратить": "time", "Весь запас": "chest", "Перебор": "scales",
  "Сила": "power", "Сила войск": "power", "Сила отряда": "power", "Рекомендуемая сила": "power", "Атака": "atk", "Защита": "def", "ОЗ": "heal", "Марш": "march", "Рейд": "rally",
  "Слать каждому": "march", "Соберётся": "rally", "Увезёт": "cart", "Чистый сбор": "cart", "Походов": "march", "Вердикт": "scales", "Хватает": "scales", "Не хватает": "scales",
  "Ступеней наград": "cup", "Ступень наград": "cup", "Очки этапа": "score", "Берите": "list", "Хватит запасов на": "cup", "Вкладов от клана": "ally", "Очков Альянса": "ally",
  "Пройдено": "cup", "Пройдено уровней": "cup", "Дойдёте до": "medal", "Отряд дойдёт до": "medal", "Ценность": "gems", "Награды": "gems", "Нужно опыта": "note", "Даст": "power", "В среднем": "gems",
  "Пробуждение героя": "heroes", "За прохождение": "medal" };
function stat(k, v, s, cls, ic, icCls) {
  if (ic && ic[0] !== "<") ic = pic(STAT_PIC[k] || (/^За \d/.test(k) ? "gems" : /^Слать/.test(k) ? "march" : "")) || ic;
  const raw = /^[+−-]?[\d\s\u00a0\u202f]+$/.test(String(s || "")) ? s : "";
  if (raw) s = "";
  return `<div class="stat ${cls || ""}"${raw ? ` title="${raw}"` : ""}>${ic ? `<span class="si">${ic[0] === "<" ? ic : icon(ic, icCls)}</span>` : ""}<div class="k">${esc(k)}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ""}</div>`;
}
function resStats(cost, mult) {
  return COST_KEYS.filter(k => cost[k]).map(k =>
    stat(resName(k), fmtShort(cost[k] * (mult || 1)), fmt(cost[k] * (mult || 1)), "res-" + k, gimg("res", k) || k, "c-" + k)).join("");
}
/* Второстепенный блок страницы: свёрнут в строку с заголовком и коротким итогом (note). Раскрыть из кода — openFold(el). */
function fold(el, title, note) {
  const d = document.createElement("details");
  d.className = "card fold";
  d.innerHTML = `<summary><b>${esc(title)}</b><small></small></summary>`;
  el.replaceWith(d);
  d.append(el);
  el.classList.remove("card");
  d.note = t => { $("small", d.firstChild).textContent = t || ""; };
  d.note(note);
  return d;
}
function openFold(el) {
  const d = el && el.closest("details");
  if (d) d.open = true;
  if (el) (d || el).scrollIntoView({ behavior: "smooth", block: "start" });
}

/* Поле поиска со списком вариантов. items: [{id, label, note, search}] */
function picker(root, { items, placeholder, onPick, selected, limit = 60 }) {
  root.classList.add("picker");
  root.innerHTML = `<input type="search" placeholder="${esc(placeholder || "Поиск…")}" autocomplete="off">
    <div class="picker-list" role="listbox"></div>`;
  const input = $("input", root), list = $(".picker-list", root);
  let current = selected;
  function draw() {
    const q = norm(input.value).trim();
    const words = q.split(/\s+/).filter(Boolean);
    const found = items.filter(it => words.every(w => it.search.includes(w)));
    list.innerHTML = found.slice(0, limit).map(it =>
      `<button type="button" role="option" data-id="${esc(it.id)}" aria-selected="${String(it.id) === String(current)}">
        <span>${it.ic || ""}${esc(it.label)}</span><small>${esc(it.note || "")}</small></button>`).join("")
      + (found.length > limit ? `<p class="hint" style="padding:8px 11px">Ещё ${found.length - limit} — уточните поиск</p>` : "")
      + (found.length ? "" : `<p class="hint" style="padding:8px 11px">Ничего не найдено</p>`);
  }
  items.forEach(it => { it.search = it.search || norm(it.label + " " + (it.note || "")); });
  input.addEventListener("input", draw);
  list.addEventListener("click", e => {
    const b = e.target.closest("button[data-id]");
    if (!b) return;
    current = b.dataset.id;
    $$("button", list).forEach(x => x.setAttribute("aria-selected", String(x === b)));
    onPick(current);
  });
  draw();
  return { set(id) { current = id; draw(); } };
}

/* Игровая картинка по названию термина из data/icons.json (те же иконки, что в гайдах). */
function tImg(title, cls) {
  const t = DATA.icons && (DATA.icons.terms || []).find(x => x.t === title);
  return t ? `<img class="gimg ${cls || ""}${t.hero ? " face" : ""}" src="${t.src}" alt="" decoding="async">` : "";
}

/* Плитки подразделов. tabs: [[id, title, icon, описание, число?, игровая картинка (название термина)?]] */
function pills(root, tabs, active, onChange) {
  root.innerHTML = tabs.map(([id, title, ic, desc, n, img]) =>
    `<button type="button" class="tile" role="tab" data-id="${id}" aria-selected="${id === active}"${desc ? ` title="${esc(desc)}"` : ""}>
      <span class="badge${img && tImg(img) ? " pic" : ""}">${(img && tImg(img)) || icon(ic || "star")}</span>
      <span class="tb"><span class="t">${esc(title)}</span>
      ${desc ? `<span class="d">${esc(desc)}</span>` : ""}
      ${n !== undefined ? `<span class="n">${esc(n)}</span>` : ""}</span></button>`).join("");
  root.addEventListener("click", e => {
    const b = e.target.closest("button[data-id]");
    if (!b) return;
    $$("button", root).forEach(x => x.setAttribute("aria-selected", String(x === b)));
    onChange(b.dataset.id);
  });
}

/* ---------- загрузка и маршруты ---------- */
const PAGES = {};   // name → {init, inited}

// без этих данных сайт не работает
const DATA_MAIN = ["meta", "buildings", "techs", "armies", "heroes", "items", "guides"];
// без любого из этих раздел просто покажет заглушку: расписание, иконки (build_icons.py), бонусы стройки (bonus_data.py),
// очки событий (score_data.py), прокачка героев и Оберегов (grow_data.py), отряд (squad_data.py), магазины (shop_data.py),
// Башня Испытаний (tower_data.py), Пылающий Поход (season_data.py), Технологии Альянса (ally_data.py),
// что нового (changes_data.py), сбор и Всеобщий Сбор (extra_data.py)
const DATA_MORE = ["events", "icons", "bonus", "score", "grow", "squad", "shops", "tower", "season", "ally", "changes", "extra"];

async function loadData() {
  // все файлы разом: по очереди каждый ждал бы ответа на предыдущий; запросы уже начаты в <head> (index.html)
  const get = n => (window.DATA_EARLY && window.DATA_EARLY[n]) || fetch(`data/${n}.json`);
  await Promise.all([
    ...DATA_MAIN.map(n => get(n).then(r => { if (!r.ok) throw new Error(n); return r.json(); }).then(d => { DATA[n] = d; })),
    ...DATA_MORE.map(n => get(n).then(r => (r.ok ? r.json() : null)).catch(() => null).then(d => { DATA[n] = d; })),
  ]);
}

// подразделы: страница → раздел меню, под которым она живёт
const PAGE_OF = { setups: "squad", ref: "guides" };
const SUBNAV = {
  squad: [["squad", "Мой отряд"], ["setups", "Лучшие отряды"]],
  guides: [["guides", "Гайды"], ["ref-heroes", "Герои"], ["ref-items", "Предметы"], ["ref-buildings", "Здания"], ["ref-armies", "Войска"], ["ref-news", "Что нового"]],
};

/* Прокрутка: новая страница открывается сверху, «Назад» возвращает туда, где были.
   У каждой записи истории свой номер (history.state.k), по нему и помним место. */
const SCROLL = { k: 0, y: {} };
try { SCROLL.y = JSON.parse(sessionStorage.getItem("gaider.scroll")) || {}; } catch (e) { /* без памяти — просто сверху */ }
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.addEventListener("scroll", () => { if (SCROLL.k) SCROLL.y[SCROLL.k] = Math.round(window.scrollY); }, { passive: true });
window.addEventListener("pagehide", () => { try { sessionStorage.setItem("gaider.scroll", JSON.stringify(SCROLL.y)); } catch (e) { /* хранилище закрыто */ } });
function routeScroll() {
  const old = history.state && history.state.k;
  if (!old) history.replaceState({ k: Date.now() }, "");
  SCROLL.k = history.state.k;
  const y = old ? SCROLL.y[old] || 0 : 0;
  window.scrollTo(0, y);
  // расчёт мог дорисоваться позже (свой файл данных): вернуться на место ещё раз
  if (y) setTimeout(() => { if (SCROLL.k === old && window.scrollY < y) window.scrollTo(0, y); }, 250);
}

// картинка вкладки: название термина из data/icons.json
const SUB_PIC = { squad: "Стрелки", setups: "Пехота", guides: "Опыт Владыки", "ref-heroes": "Тотемия", "ref-items": "Сундук с Материалами", "ref-buildings": "Сумеречный Дворец", "ref-armies": "Наездники" };
function subnav() {
  $$(".sub").forEach(n => {
    n.innerHTML = SUBNAV[n.dataset.sub].map(([h, t]) =>
      `<a href="#${h}"><span class="sp">${tImg(SUB_PIC[h] || "") || pic(h === "ref-news" ? "gift" : "") || icon("spark")}</span>${t}</a>`).join("");
  });
}

/* Картинка не загрузилась (слабый интернет) — пробуем ещё три раза, а не оставляем пустое место. */
window.addEventListener("error", e => {
  const i = e.target;
  if (!i || i.tagName !== "IMG") return;
  const n = +(i.dataset.try || 0);
  if (n >= 3) return;
  i.dataset.try = n + 1;
  setTimeout(() => { i.src = i.src.split("?")[0] + "?try=" + (n + 1); }, 800 * (n + 1));
}, true);

function route() {
  if (typeof DEMO !== "undefined" && location.hash !== "#calc-" + DEMO.id) DEMO.stop();   // ушли со страницы — пример закончился
  const [, page, tab] = (location.hash.slice(1) || "home").match(/^([a-z]*)[-/]?(.*)$/i);
  const name = PAGES[page] ? page : "home", p = PAGES[name];
  $$("main > section").forEach(s => { s.hidden = s.dataset.page !== name; });
  $$(".nav a").forEach(a => {
    if (a.dataset.page === (PAGE_OF[name] || name)) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (DATA.meta) {
    if (p.tab) p.tab(tab || "");        // #calc-hunt, #ref-items — сразу нужная вкладка
    if (!p.inited) { p.inited = true; p.init(); }
    routeScroll();
  }
  const here = "#" + (name === "ref" ? "ref-" + (store("refTab") || "heroes") : name);
  $$("main > section:not([hidden]) .sub a").forEach(a => {
    if (a.getAttribute("href") !== here) return a.removeAttribute("aria-current");
    a.setAttribute("aria-current", "page");
    const nav = a.parentElement;        // на телефоне вкладки листаются: открытую держим на виду
    nav.scrollLeft = a.offsetLeft - nav.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2;
  });
}

window.addEventListener("hashchange", route);
document.addEventListener("DOMContentLoaded", async () => {
  if (SITE.clan) $("#clanName").textContent = "клан " + SITE.clan;
  $$("[data-ic]").forEach(el => el.insertAdjacentHTML("afterbegin", icon(el.dataset.ic)));
  subnav();
  route();
  try {
    await loadData();
  } catch (e) {
    const msg = `<div class="card"><h2>Данные не загрузились</h2>
      <p class="hint">Браузер не даёт читать файлы с диска напрямую. Откройте сайт через хостинг
      (GitHub Pages, Netlify) или локальный сервер: в папке сайта выполните <code>python -m http.server</code>
      и зайдите на <code>http://localhost:8000</code>.</p></div>`;
    ["#homeBody", "#calcBody", "#squadBody", "#setupsBody", "#refBody", "#guidesBody", "#eventsBody"].forEach(s => html($(s), msg));
    return;
  }
  // ссылка «поделиться городом» (?city=…): предложить загрузить, пока калькулятор ещё не нарисован
  if (typeof SHARE !== "undefined") await SHARE.fromUrl();
  subnav();                             // теперь известны игровые картинки
  $("#dataInfo").textContent = `Данные игры: ${(DATA.meta.version.match(/\d+\.\d+\.\d+/) || [DATA.meta.version])[0]}, собраны ${DATA.meta.built}.`;
  route();
});
