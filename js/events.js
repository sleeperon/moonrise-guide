/* Живое расписание событий: циклические события считаются в браузере по таблицам игры (data/events.json),
   сезонные — по последнему снимку «Центра Событий». Время показывается в часовом поясе посетителя. */
"use strict";

// Возраст сервера влияет на набор событий (часть открывается только на старых/молодых серверах).
// Впишите дату открытия своего сервера «ГГГГ-ММ-ДД» — тогда возраст считается сам.
const SERVER = { opened: "" };
const DAYS_AHEAD = 7;

const evFmtTime = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });
const evFmtDay = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" });
const evFmtDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });
const evFmtWeek = new Intl.DateTimeFormat("ru-RU", { weekday: "long" });
// самое долгое условие по возрасту сервера в таблицах событий: старше — расписание одинаковое
const AGE_MATTERS_DAYS = 120;

function serverAge(now) {
  if (SERVER.opened) {
    const t = Date.parse(SERVER.opened + "T00:00:00Z");
    if (!isNaN(t)) return Math.floor((now - t) / 864e5);
  }
  const saved = parseInt(store("serverAge"), 10);
  return isNaN(saved) ? 365 : saved;
}

function ageOk(cond, age) {
  return (cond || []).every(c => !(c.x === 100 && age < c.y) && !(c.x === 101 && age >= c.y));
}

// События из снимка «Центра Событий». У будущих («Уже Скоро») в снимке есть только начало:
// длительность берём из таблиц, а если события там нет — считаем, что оно идёт сутки.
function snapItems() {
  const D = DATA.events;
  const dur = Object.fromEntries(D.cyclic.map(e => [e.name, e.cycle * 1000]));
  return (D.snapshot.items || []).map(it => {
    const start = it.start ? Date.parse(it.start) : null;
    let end = it.end ? Date.parse(it.end) : null;
    if (end === null && start !== null) end = start + (dur[it.name] || 864e5);
    return { name: it.name, start, end, src: "game" };
  });
}

// [{name, desc, start, end (мс), src}] — идущие сейчас и начинающиеся в ближайшие DAYS_AHEAD дней
function eventList(now, age) {
  const D = DATA.events, out = [], seen = new Set();
  const ts = now / 1000, horizon = ts + DAYS_AHEAD * 86400;
  for (const e of D.cyclic) {
    if (!ageOk(e.cond, age)) continue;
    const period = e.interval + e.cycle;
    const k = Math.floor((ts - e.open) / period);
    for (const s of [e.open + k * period, e.open + (k + 1) * period, e.open + (k + 2) * period]) {
      const end = s + e.cycle;
      if (e.interval === 0 && s <= ts) continue;   // без паузы между циклами известен только следующий старт
      if (end <= ts || s > horizon || seen.has(e.name + s)) continue;
      seen.add(e.name + s);
      out.push({ name: e.name, desc: e.desc, start: s * 1000, end: end * 1000, src: "calc" });
    }
  }
  // снимок из игры точнее прогноза: заменяет одноимённые события
  const snap = snapItems()
    .filter(it => (it.end === null || it.end > now) && (it.start === null || it.start < now + DAYS_AHEAD * 864e5));
  const result = out.filter(f => !snap.some(g => g.name === f.name && (
    f.start <= now ? (g.start === null || g.start <= now) : g.start !== null && Math.abs(g.start - f.start) < 36e5)));
  const descs = Object.fromEntries(D.cyclic.map(e => [e.name, e.desc]));
  snap.forEach(g => result.push({ ...g, desc: descs[g.name] || "" }));
  return result;
}

function evLeft(ms) {
  const sec = Math.max(0, Math.round(ms / 1000));
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
  return d ? `${d} д ${h} ч` : h ? `${h} ч ${m} мин` : `${m} мин`;
}

/* гайд о событии: заголовок гайда или его раздела содержит название события
   («Зачистка IV» → раздел «Зачистка» в «Других событиях») */
let EV_GUIDES = null;
function evGuide(name) {
  if (!DATA.guides) return null;
  const clean = s => norm(s).replace(/["«»“”]/g, "").replace(/\s+/g, " ").trim();
  if (!EV_GUIDES) EV_GUIDES = DATA.guides.map(g => ({ slug: g.slug, title: clean(g.title),
    secs: (g.md.match(/^##+ .+$/gm) || []).map(h => h.replace(/^#+\s*/, "")).map(h => [h, clean(h)]) }));
  const base = clean(name).replace(/\s+[ivx]+$/, "").replace(/\s+-\s+.*$/, "");
  if (base.length < 4) return null;
  for (const g of EV_GUIDES) if (g.title.includes(base)) return { slug: g.slug };
  for (const g of EV_GUIDES) for (const [h, c] of g.secs) if (c.includes(base)) return { slug: g.slug, sec: h };
  return null;
}
function evGuideBtn(e, full) {
  const g = evGuide(e.name);
  return g ? `<button type="button" class="ev-g${full ? " full" : ""}" data-guide="${esc(g.slug)}" data-sec="${esc(g.sec || "")}" title="Открыть гайд">${icon("book")}${full ? "Гайд" : ""}</button>` : "";
}
const evIcon = (e, cls) => gimg("ev", e.name, cls) || `<span class="ev-noic ${cls}">${icon("calendar")}</span>`;

function drawEvents() {
  const now = Date.now(), age = serverAge(now);
  const list = eventList(now, age);
  const running = list.filter(e => e.start === null || e.start <= now)
    .sort((a, b) => (a.end ?? Infinity) - (b.end ?? Infinity));
  const soon = list.filter(e => e.start !== null && e.start > now).sort((a, b) => a.start - b.start);

  const runHtml = running.map(e => {
    const pct = e.start && e.end ? Math.min(100, (now - e.start) / (e.end - e.start) * 100) : null;
    const endD = e.end ? new Date(e.end) : null;
    return `<div class="evc"${e.desc ? ` title="${esc(e.desc)}"` : ""}>
      <div class="evc-h">${evIcon(e, "big")}<div class="evc-t"><b>${esc(e.name)}</b>
        <span>${e.end ? `осталось <em>${evLeft(e.end - now)}</em>` : "идёт"}</span></div></div>
      ${pct !== null ? `<div class="ev-bar"><i style="width:${pct.toFixed(1)}%"></i></div>` : ""}
      <div class="evc-f"><span>${endD ? `до ${evFmtTime.format(endD)}, ${evFmtDate.format(endD)}` : ""}</span>${evGuideBtn(e, true)}</div>
    </div>`;
  }).join("");

  const days = new Map();
  soon.forEach(e => {
    const d = new Date(e.start);
    const key = d.toDateString();
    if (!days.has(key)) days.set(key, { date: d, items: [] });
    days.get(key).items.push(e);
  });
  const today = new Date(now).toDateString(), tomorrow = new Date(now + 864e5).toDateString();
  const soonHtml = Array.from(days.values()).map(({ date, items }) => {
    const ds = date.toDateString();
    const title = ds === today ? "Сегодня" : ds === tomorrow ? "Завтра" : evFmtWeek.format(date);
    return `<div class="card evd"><h3>${esc(title[0].toUpperCase() + title.slice(1))}<small>${esc(evFmtDate.format(date))}</small></h3>
      <ul>${items.map(e => `<li class="evr"${e.desc ? ` title="${esc(e.desc)}"` : ""}>
        <span class="ev-time">${evFmtTime.format(new Date(e.start))}</span>${evIcon(e, "mid")}
        <span class="evr-t"><b>${esc(e.name)}</b><small>${[e.end ? fmtHuman((e.end - e.start) / 1000) : "",
          e.start - now < 864e5 ? `через ${evLeft(e.start - now)}` : ""].filter(Boolean).join(" · ")}</small></span>${evGuideBtn(e)}
      </li>`).join("")}</ul></div>`;
  }).join("");

  html($("#eventsNow"), runHtml || `<p class="hint">Сейчас ничего не идёт.</p>`);
  html($("#eventsSoon"), soonHtml || `<p class="hint">В ближайшие ${DAYS_AHEAD} дней событий не найдено.</p>`);
  $("#eventsNowN").textContent = running.length;
  $("#eventFacts").innerHTML = fact("clock", running.length, "идут сейчас") + fact("calendar", soon.length, "скоро");
}

PAGES.events = {
  init() {
    if (!DATA.events) {
      html($("#eventsBody"), `<div class="card"><h2>Расписания пока нет</h2>
        <p class="hint">Файл data/events.json не найден — соберите его скриптом build_events.py.</p></div>`);
      return;
    }
    const snapAt = DATA.events.snapshot.updated ? new Date(DATA.events.snapshot.updated) : null;
    const snapLive = snapItems().some(it => it.end === null || it.end > Date.now());
    const snapChip = !snapAt || isNaN(snapAt) ? ""
      : snapLive ? `<span class="evi">${icon("star")}Сезонные — снимок игры от ${evFmtDate.format(snapAt)}</span>`
        : `<span class="evi warn" title="Сезонные события из последнего снимка игры уже закончились, новых здесь пока нет">${icon("warn")}Сезонные: снимок от ${evFmtDate.format(snapAt)} устарел</span>`;
    const young = serverAge(Date.now()) < AGE_MATTERS_DAYS;
    html($("#eventsBody"), `
      <div class="ev-info">
        <span class="evi" title="Время показано по часам вашего устройства. Регулярные события посчитаны по таблицам игры.">${icon("clock")}Ваше время</span>
        ${snapChip}
        <details class="ev-age-box" ${young ? "open" : ""}><summary>${icon("info")}Сервер моложе ${AGE_MATTERS_DAYS} дней?</summary>
          <label class="ev-age">Возраст сервера, дней
            <input type="number" id="serverAge" min="0" max="5000" ${SERVER.opened ? "disabled" : ""}></label>
          <p class="hint">На молодых серверах часть событий идёт по-другому.</p>
        </details>
      </div>
      <section class="card ev-now"><h2>${icon("clock")} Идут сейчас <small id="eventsNowN"></small></h2><div class="ev-grid" id="eventsNow"></div></section>
      <h2 class="ev-soon-h">${icon("calendar")} Скоро</h2>
      <div class="ev-days" id="eventsSoon"></div>`);
    const inp = $("#serverAge");
    inp.value = serverAge(Date.now());
    inp.addEventListener("change", () => {
      const v = parseInt(inp.value, 10);
      if (!isNaN(v) && v >= 0) { store("serverAge", v); drawEvents(); }
    });
    $("#eventsBody").addEventListener("click", e => {
      const b = e.target.closest("[data-guide]");
      if (b && typeof gotoGuide === "function") gotoGuide(b.dataset.guide, b.dataset.sec);
    });
    drawEvents();
    setInterval(() => { if (!$("#page-events").hidden) drawEvents(); }, 30000);
  },
};
