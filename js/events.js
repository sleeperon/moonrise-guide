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

// [{name, desc, start, end (мс), src}] — идущие сейчас и начинающиеся в ближайшие days дней
function eventList(now, age, days = DAYS_AHEAD) {
  const D = DATA.events, out = [], seen = new Set();
  const ts = now / 1000, horizon = ts + days * 86400;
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
    .filter(it => (it.end === null || it.end > now) && (it.start === null || it.start < now + days * 864e5));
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

/* ---------- подсказки «что копить» по правилам очков (data/score.json) ----------
   k: get — очки за получение (до старта не открывать), spend — за трату (копить), plan — заранее рассчитать время;
   prep — что придержать (после «Не открывайте» / «Копите»), now — что делать, пока этап идёт. */
const EV_RULE_TIP = {};
[[[1, 19, 67], "plan", "сбор засчитывается, когда отряд вернётся: рассчитайте время", "собирайте ресурсы"],
 [[32, 68], "plan", "сбор засчитывается, когда отряд вернётся: рассчитайте время", "собирайте Кровавую Яшму"],
 [[3], "spend", "ресурсы на обучение войск", "обучайте войска"],
 [[8, 50, 73], "spend", "Очки Действия", "тратьте Очки Действия"],
 [[9, 74], "spend", "Энергию (её можно накопить больше 120)", "тратьте Энергию на охоту"],
 [[11], "spend", "Энергию (её можно накопить больше 120)", "бейте Квилл"],
 [[10], "spend", "", "выполняйте ежедневные задания"],
 [[12], "spend", "ресурсы на исследования", "запускайте исследования"],
 [[13], "spend", "ресурсы на стройку", "стройте"],
 [[16], "spend", "Ускорения исследований", "тратьте Ускорения исследований"],
 [[17], "spend", "Ускорения строительства", "тратьте Ускорения строительства"],
 // «Канун Похода»: ускорения дороже обычного — цена {p} берётся из правила
 [[70], "spend", "Ускорения исследований — тут {p} очков за минуту", "тратьте Ускорения исследований — {p} очков за минуту"],
 [[71], "spend", "Ускорения строительства — тут {p} очков за минуту", "тратьте Ускорения строительства — {p} очков за минуту"],
 [[72], "spend", "Ускорения обучения — тут {p} очков за минуту", "тратьте Ускорения обучения — {p} очков за минуту"],
 [[86], "spend", "Сумеречные Монеты", "тратьте Сумеречные Монеты"],
 [[101], "get", "сундуки с Наследием", "открывайте сундуки с Наследием"],
 [[18], "spend", "Ускорения обучения", "тратьте Ускорения обучения"],
 [[22, 98], "spend", "Алмазы на крупные покупки", "делайте крупные покупки за Алмазы"],
 [[30, 54], "spend", "материалы для снаряжения", "улучшайте снаряжение"],
 [[45], "spend", "Эссенцию Духов Зверей", "тратьте Эссенцию Духов Зверей"],
 [[47, 48, 49], "spend", "материалы для звёзд Духов Зверей", "повышайте звёзды Духов Зверей"],
 [[59, 76], "spend", "Железные Слитки и Катализаторы", "куйте обереги"],
 [[7, 75], "get", "сундуки с фрагментами героев", "открывайте сундуки с фрагментами героев"],
 [[24, 52, 81, 94], "get", "сундуки с Осколками Кристаллов", "открывайте сундуки с Осколками Кристаллов"],
 [[26, 53, 82, 96], "get", "сундуки с Осколками Рун", "открывайте сундуки с Осколками Рун"],
 [[27, 79, 93], "get", "сундуки с Осколками Снаряжения", "открывайте сундуки с Осколками Снаряжения"],
 [[33, 51, 80, 95], "get", "сундуки с Осколками Самоцветов", "открывайте сундуки с Осколками Самоцветов"],
 [[31, 97], "get", "письма со Знаками Престижа", "забирайте Знаки Престижа из писем"],
 [[44], "get", "сундуки с Магической Рудой", "открывайте сундуки с Магической Рудой"],
 [[60, 77], "get", "сундуки с материалами оберегов и не разбирайте обереги", "открывайте сундуки с материалами оберегов и разбирайте лишние обереги"],
 [[61], "get", "сундуки с Розой №5", "открывайте сундуки с Розой №5"],
 [[64, 83], "get", "сундуки с Яшмой", "открывайте сундуки с Яшмой"],
 [[65, 84], "get", "сундуки с фрагментами реликвий", "открывайте сундуки с фрагментами реликвий"],
 [[66], "get", "Сундуки Очков Способностей", "открывайте Сундуки Очков Способностей"],
].forEach(([ids, k, prep, now]) => ids.forEach(id => { EV_RULE_TIP[id] = { k, prep, now, id }; }));
const EV_TIP_KIND = { get: "Не открывайте", spend: "Копите", plan: "Заранее" };
const EV_PREP_HOURS = 72;   // насколько вперёд собирать «что придержать»

function evScoreOf(name, age) {
  const S = DATA.score;
  if (!S) return null;
  const c = S.events.filter(e => e.n === name);
  return c.find(e => typeof scAgeOk !== "function" || scAgeOk(e.age, age)) || c[0] || null;
}
// окна этапов события: [{se, i, name, start, end}] — этапы идут подряд, длительность из таблиц
function evWindows(e, age) {
  const se = evScoreOf(e.name, age);
  if (!se || e.start === null) return [];
  const total = se.stages.reduce((s, x) => s + (x.dur || 0), 0);
  const span = e.end !== null ? e.end - e.start : total * 36e5;
  let t = e.start;
  return se.stages.map((st, i) => {
    const len = total ? st.dur / total * span : span / se.stages.length;
    const w = { se, i, name: st.n.replace(/\s*\(\d+\/\d+\)\s*$/, ""), start: t, end: t + len };
    t += len;
    return w;
  });
}
// подсказки этапа: [{k, prep, now}] без повторов
function evTips(w) {
  const out = [];
  for (const id of w.se.stages[w.i].src) {
    let t = EV_RULE_TIP[id];
    if (!t) continue;
    if (/\{p\}/.test(t.now + t.prep)) {   // цена из правила (очков за единицу)
      const r = DATA.score.rules[id], p = r && r.rows[0] ? fmt(r.rows[0][1]) : "";
      t = { ...t, prep: t.prep.replace("{p}", p), now: t.now.replace("{p}", p) };
    }
    if (!out.some(x => x.now === t.now)) out.push(t);
  }
  return out;
}
const evIconize = s => typeof iconize === "function" ? iconize(esc(s)) : esc(s);
const evCap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const evStageName = (e, w) => w.name && w.name !== e.name ? `«${esc(w.name)}»: ` : "";
function evScoreBtn(w) {
  return `<button type="button" class="ev-g" data-score="${esc(w.se.id)}" data-stage="${w.i}" title="Посчитать очки в калькуляторе">${icon("star")}</button>`;
}
// подсказка в карточке: идёт — что делать сейчас; скоро — что придержать до старта
function evTipHtml(e, w, now) {
  const t = evTips(w);
  let txt;
  if (w.start <= now) txt = t.map(x => x.now).join("; ");
  else {
    const by = k => [...new Set(t.filter(x => x.k === k && x.prep).map(x => x.prep))];
    txt = [by("get").length && `не открывайте до старта ${by("get").join(", ")}`,
      by("spend").length && `копите ${by("spend").join(", ")}`, ...by("plan")].filter(Boolean).join("; ");
  }
  if (!txt) return "";
  const st = evStageName(e, w);
  return `<div class="ev-tip">${icon("bulb")}<span>${st}${evIconize(st ? txt : evCap(txt))}</span>${evScoreBtn(w)}</div>`;
}
// «Что придержать»: этапы, которые начнутся в ближайшие EV_PREP_HOURS часов
function evPrepHtml(list, now, age) {
  const rows = new Map();
  for (const e of list) {
    for (const w of evWindows(e, age)) {
      if (w.start <= now || w.start > now + EV_PREP_HOURS * 36e5) continue;
      for (const t of evTips(w)) {
        if (!t.prep) continue;
        const r = rows.get(t.prep);
        if (!r || w.start < r.w.start) rows.set(t.prep, { t, e, w });
      }
    }
  }
  if (!rows.size) return "";
  const order = { get: 0, spend: 1, plan: 2 };
  const items = [...rows.values()].sort((a, b) => order[a.t.k] - order[b.t.k] || a.w.start - b.w.start);
  return `<h2>${icon("bulb")} Что придержать <small>${items.length}</small></h2>
    <p class="hint">События ближайших ${EV_PREP_HOURS / 24} дней. Очки за получение дают только в день события, поэтому до старта не открывайте сундуки и письма.</p>
    <ul class="ev-prep-l">${items.map(r => `<li class="${r.t.k}"><span class="ev-pk">${EV_TIP_KIND[r.t.k]}</span>
      <span class="ev-ps"><span>${evIconize(r.t.k === "plan" ? evCap(r.t.prep) : r.t.prep)}</span><small>к «${esc(r.e.name)}»${r.w.name !== r.e.name ? ` · ${esc(r.w.name)}` : ""} · через ${evLeft(r.w.start - now)}</small></span>${evScoreBtn(r.w)}</li>`).join("")}</ul>`;
}

/* ---------- «В календарь»: файл .ics с напоминанием за 15 минут ---------- */
let EV_SOON = [];
const ICS_ALARM_MIN = 15;
function icsText(s) { return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
function icsTime(ms) { return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
// строки длиннее 75 байт переносятся (RFC 5545), кириллица — по 2 байта
function icsFold(line) {
  const enc = new TextEncoder(), out = [];
  let cur = "", n = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; n = 0; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}
function icsBuild(events) {
  const site = location.origin + location.pathname;
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Gaider Moonrise//RU", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const e of events) {
    const tip = (evWindows(e, serverAge(Date.now()))[0] || null);
    const tips = tip ? evTips(tip).map(t => `${EV_TIP_KIND[t.k]}: ${t.prep}`) : [];
    const desc = [e.desc, ...tips, "Гайдер Moonrise: " + site + "#events"].filter(Boolean).join("\n");
    const end = e.end && e.end > e.start ? e.end : e.start + 36e5;
    const uid = [...e.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36) + "-" + e.start;
    L.push("BEGIN:VEVENT", `UID:${uid}@gaider-moonrise`, `DTSTAMP:${icsTime(Date.now())}`,
      `DTSTART:${icsTime(e.start)}`, `DTEND:${icsTime(end)}`, `SUMMARY:${icsText("Moonrise: " + e.name)}`,
      `DESCRIPTION:${icsText(desc.replace(/\*\*/g, ""))}`, `URL:${site}#events`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.name)}`, `TRIGGER:-PT${ICS_ALARM_MIN}M`, "END:VALARM", "END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.map(icsFold).join("\r\n") + "\r\n";
}
function icsDownload(events, name) {
  const url = URL.createObjectURL(new Blob([icsBuild(events)], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const evIcsBtn = (i, title) => `<button type="button" class="ev-g" data-ics="${i}" title="${esc(title || "В календарь телефона: напомнит за " + ICS_ALARM_MIN + " минут")}">${icon("calendar")}</button>`;

function drawEvents() {
  const now = Date.now(), age = serverAge(now);
  const list = eventList(now, age);
  const running = list.filter(e => e.start === null || e.start <= now)
    .sort((a, b) => (a.end ?? Infinity) - (b.end ?? Infinity));
  const soon = list.filter(e => e.start !== null && e.start > now).sort((a, b) => a.start - b.start);
  EV_SOON = soon;

  const runHtml = running.map(e => {
    const pct = e.start && e.end ? Math.min(100, (now - e.start) / (e.end - e.start) * 100) : null;
    const endD = e.end ? new Date(e.end) : null;
    const w = evWindows(e, age).find(x => x.start <= now && now < x.end);
    return `<div class="evc"${e.desc ? ` title="${esc(e.desc)}"` : ""}>
      <div class="evc-h">${evIcon(e, "big")}<div class="evc-t"><b>${esc(e.name)}</b>
        <span>${e.end ? `осталось <em>${evLeft(e.end - now)}</em>` : "идёт"}</span></div></div>
      ${pct !== null ? `<div class="ev-bar"><i style="width:${pct.toFixed(1)}%"></i></div>` : ""}
      ${w ? evTipHtml(e, w, now) : ""}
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
    return `<div class="card evd"><h3>${esc(title[0].toUpperCase() + title.slice(1))}<small>${esc(evFmtDate.format(date))}</small>
      <button type="button" class="ev-g full ev-ics-day" data-ics-day="${items.map(e => soon.indexOf(e)).join(",")}" title="Все события дня в календарь телефона, с напоминанием за ${ICS_ALARM_MIN} минут">${icon("calendar")}В календарь</button></h3>
      <ul>${items.map(e => `<li class="evr"${e.desc ? ` title="${esc(e.desc)}"` : ""}>
        <span class="ev-time">${evFmtTime.format(new Date(e.start))}</span>${evIcon(e, "mid")}
        <span class="evr-t"><b>${esc(e.name)}</b><small>${[e.end ? fmtHuman((e.end - e.start) / 1000) : "",
          e.start - now < 864e5 ? `через ${evLeft(e.start - now)}` : ""].filter(Boolean).join(" · ")}</small>${(w => w ? evTipHtml(e, w, now) : "")(evWindows(e, age)[0])}</span>${evGuideBtn(e)}${evIcsBtn(soon.indexOf(e))}
      </li>`).join("")}</ul></div>`;
  }).join("");

  const prep = evPrepHtml(list, now, age);
  html($("#eventsPrep"), prep);
  $("#eventsPrep").hidden = !prep;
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
      <section class="card ev-prep" id="eventsPrep" hidden></section>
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
      const ic = e.target.closest("[data-ics], [data-ics-day]");
      if (ic) {
        const idx = (ic.dataset.ics ?? ic.dataset.icsDay).split(",").map(Number);
        const evs = idx.map(i => EV_SOON[i]).filter(Boolean);
        if (evs.length) icsDownload(evs, evs.length === 1 ? "moonrise-" + evs[0].name.replace(/[^\wа-яё]+/gi, "-").toLowerCase()
          : "moonrise-" + new Date(evs[0].start).toISOString().slice(0, 10));
        return;
      }
      const sc = e.target.closest("[data-score]");
      if (sc && typeof CALC !== "undefined") {
        // калькулятор «Очки событий» с этим событием и этапом
        const ho = { score: { ev: sc.dataset.score, stage: +sc.dataset.stage || 0 } };
        CALC.tab = "score";
        store("calcTab", "score");
        if (PAGES.calc.inited) CALC.go("score", ho); else CALC.handoff = ho;
        location.hash = "calc";
      }
    });
    drawEvents();
    setInterval(() => { if (!$("#page-events").hidden) drawEvents(); }, 30000);
  },
};
