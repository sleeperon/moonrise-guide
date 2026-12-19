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

function store(key, val) {
  try {
    if (val === undefined) return JSON.parse(localStorage.getItem("gaider." + key));
    localStorage.setItem("gaider." + key, JSON.stringify(val));
  } catch (e) { return null; }
}

function resName(k) { return DATA.meta.res[k] || k; }
/* Игровая иконка по номеру: data/icons.json → ids (build_icons.py): hero, bld, army, tech, item, res, sp.
   Нет файла или иконки — пустая строка, тогда страница показывает свой значок. */
function gimg(kind, id, cls) {
  const m = DATA.icons && DATA.icons.ids && DATA.icons.ids[kind];
  const v = m && m[id];
  return v ? `<img class="gimg ${cls || ""}" src="img/game/${v}.webp" alt="" loading="lazy" decoding="async">` : "";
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
function stat(k, v, s, cls, ic, icCls) {
  return `<div class="stat ${cls || ""}">${ic ? `<span class="si">${ic[0] === "<" ? ic : icon(ic, icCls)}</span>` : ""}<div class="k">${esc(k)}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ""}</div>`;
}
function resStats(cost, mult) {
  return COST_KEYS.filter(k => cost[k]).map(k =>
    stat(resName(k), fmtShort(cost[k] * (mult || 1)), fmt(cost[k] * (mult || 1)), "res-" + k, gimg("res", k) || k, "c-" + k)).join("");
}
function fact(ic, n, label) {
  return `<span class="fact">${icon(ic)}<b>${n}</b> ${esc(label)}</span>`;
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
  return t ? `<img class="gimg ${cls || ""}${t.hero ? " face" : ""}" src="${t.src}" alt="" loading="lazy" decoding="async">` : "";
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

async function loadData() {
  const names = ["meta", "buildings", "techs", "armies", "heroes", "items", "guides"];
  const got = await Promise.all(names.map(n =>
    fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(n); return r.json(); })));
  names.forEach((n, i) => { DATA[n] = got[i]; });
  // расписание необязательно: без файла раздел просто покажет заглушку
  DATA.events = await fetch("data/events.json").then(r => r.ok ? r.json() : null).catch(() => null);
  // игровые иконки для гайдов (build_icons.py) тоже необязательны
  DATA.icons = await fetch("data/icons.json").then(r => r.ok ? r.json() : null).catch(() => null);
  // бонусы стройки для калькулятора (bonus_data.py); без файла калькулятор берёт простое поле бонуса
  DATA.bonus = await fetch("data/bonus.json").then(r => r.ok ? r.json() : null).catch(() => null);
  // очки событий (score_data.py); без файла вкладка «Очки событий» покажет заглушку
  DATA.score = await fetch("data/score.json").then(r => r.ok ? r.json() : null).catch(() => null);
  // прокачка героев, Оберегов и Святой (grow_data.py)
  DATA.grow = await fetch("data/grow.json").then(r => r.ok ? r.json() : null).catch(() => null);
  // бонусы отряда: снаряжение, герои, Духи, здания (squad_data.py)
  DATA.squad = await fetch("data/squad.json").then(r => r.ok ? r.json() : null).catch(() => null);
  // магазины: товары и их ценность в алмазах (shop_data.py)
  DATA.shops = await fetch("data/shops.json").then(r => r.ok ? r.json() : null).catch(() => null);
  // Башня Испытаний (tower_data.py)
  DATA.tower = await fetch("data/tower.json").then(r => r.ok ? r.json() : null).catch(() => null);
  // сезон «Пылающий Поход» (season_data.py) и Технологии Альянса (ally_data.py)
  DATA.season = await fetch("data/season.json").then(r => r.ok ? r.json() : null).catch(() => null);
  DATA.ally = await fetch("data/ally.json").then(r => r.ok ? r.json() : null).catch(() => null);
  // что нового в обновлении (changes_data.py)
  DATA.changes = await fetch("data/changes.json").then(r => r.ok ? r.json() : null).catch(() => null);
}

function route() {
  const page = (location.hash.replace("#", "") || "home").split("-")[0];
  const name = PAGES[page] ? page : "home";
  $$("main > section").forEach(s => { s.hidden = s.dataset.page !== name; });
  $$(".nav a").forEach(a => {
    if (a.dataset.page === name) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const p = PAGES[name], tab = name === "calc" && location.hash.split("-")[1];   // #calc-hunt — сразу нужный калькулятор
  if (tab && CALC_TABS.some(x => x[0] === tab) && CALC.tab !== tab) {
    CALC.tab = tab;
    store("calcTab", tab);
    if (p.inited) CALC.go(tab);
  }
  if (!p.inited && DATA.meta) { p.inited = true; p.init(); }
}

window.addEventListener("hashchange", route);
document.addEventListener("DOMContentLoaded", async () => {
  if (SITE.clan) $("#clanName").textContent = "клан " + SITE.clan;
  $$("[data-ic]").forEach(el => el.insertAdjacentHTML("afterbegin", icon(el.dataset.ic)));
  // если арт обложки загрузился — нарисованный силуэт не нужен
  $$(".banner .art").forEach(art => {
    const url = (art.style.backgroundImage.match(/url\(["']?([^"')]+)/) || [])[1];
    if (!url) return;
    const img = new Image();
    img.onload = () => art.closest(".banner").classList.add("has-art");
    img.src = url;
  });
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
  $("#dataInfo").textContent = `Данные: ${DATA.meta.version}, сборка ${DATA.meta.built}.`;
  $("#calcFacts").innerHTML = fact("castle", DATA.buildings.length, "зданий")
    + fact("flask", DATA.techs.length, "исследований") + fact("helmet", DATA.armies.length, "видов войск");
  if (DATA.squad) {
    $("#squadFacts").innerHTML = fact("crown", Object.keys(DATA.squad.heroes).length, "героев") + fact("moon", DATA.squad.beasts.length, "Духов") + fact("gem", DATA.squad.cells.length, "ячеек снаряжения");
    $("#setupsFacts").innerHTML = fact("helmet", 4, "рода войск") + fact("star", 4, "ступени прокачки");
  }
  $("#refFacts").innerHTML = fact("crown", DATA.heroes.length, "героев")
    + fact("gem", fmt(DATA.items.length), "предметов") + fact("castle", DATA.buildings.length, "зданий");
  const secs = new Set(DATA.guides.map(g => g.section || "Общее"));
  $("#guideFacts").innerHTML = fact("book", DATA.guides.length, "гайдов") + fact("banner", secs.size, "разделов");
  route();
});
