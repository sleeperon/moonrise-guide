/* «План недели»: запас игрока раскладывается по дням так, чтобы собрать больше наград за ступени событий.
   Расписание — из js/events.js, цена действий и пороги — data/score.json (gv — ценность наград ступени в алмазах).
   Запас общий с «Очками событий» (gaider.score → inp), настройки вкладки — gaider.week {days, any, open}. */
"use strict";

CALC_TABS.push(["week", "План недели", "calendar", "Что тратить сегодня, а что придержать", undefined, "Книга Жнеца"]);

// сбор ресурсов, потери, убийства, Квиллы, ежедневные задания, звёзды зверей и сила вещей — не запас, в план не идут
const WEEK_SKIP = new Set([34, 35, 38, 56, 57, 1, 19, 67, 32, 68, 10, 11, 47, 48, 49, 30, 54]);
const WEEK_WAR = new Set([34, 35, 38, 56, 57]);        // этапы только за бой: накопить под них нечего
const WEEK_ONE = new Set(["Специализация"]);          // тут игрок выбирает один источник очков
const WEEK_ANY = "any";                               // общие ускорители: пойдут в любой из трёх видов

const WEEK = {
  // окна с очками, начавшиеся или начинающиеся за days дней: [{e, w, start, end, src, gifts, gv, one}]
  windows(now, days) {
    const age = serverAge(now), out = [], end = now + days * 864e5;
    for (const e of eventList(now, age, days)) for (const w of evWindows(e, age)) {
      const s = w.se.stages[w.i];
      if (w.end <= now || w.start >= end || !s.gifts.length || s.src.every(r => WEEK_WAR.has(+r))) continue;
      const src = s.src.filter(r => !WEEK_SKIP.has(+r));
      out.push({ e, w, start: Math.max(now, w.start), end: w.end, src, all: s.src, gifts: s.gifts, gv: s.gv || s.gifts.map(() => 1), one: WEEK_ONE.has(e.name) });
    }
    return out.sort((a, b) => a.start - b.start || a.end - b.end);
  },
  // отрезки времени, на которых набор событий не меняется
  segments(W, now) {
    const cut = [...new Set(W.flatMap(w => [w.start, w.end]))].filter(t => t >= now).sort((a, b) => a - b), out = [];
    for (let i = 0; i + 1 < cut.length; i++) {
      if (cut[i + 1] - cut[i] < 9e5) continue;                                   // короче 15 минут — стык событий
      const on = W.map((w, j) => (w.start <= cut[i] && w.end >= cut[i + 1] ? j : -1)).filter(j => j >= 0);
      if (on.length) out.push({ start: cut[i], end: cut[i + 1], on });
    }
    return out;
  },
  price(row) { return row[2] === "d" ? 1 / row[1] : row[1]; },

  // запас → раскладка по отрезкам; inp — {подпись строки: количество}, any — минуты общих ускорителей
  solve(W, G, inp, any) {
    const R = DATA.score.rules, P = W.map(() => ({})), uses = {};
    W.forEach((w, j) => w.src.forEach(rid => ((R[rid] || {}).rows || []).forEach(row => { (P[j][row[0]] = P[j][row[0]] || []).push([rid, WEEK.price(row)]); })));
    const speed = [...new Set(W.flatMap(w => w.src.flatMap(rid => ((R[rid] || {}).rows || []).filter(r => /^min:/.test(r[3])).map(r => r[0]))))];
    const stock = Object.entries(inp).filter(([k, n]) => +n > 0).map(([k, n]) => ({ k, n: +n, labels: [k] }));
    if (any > 0) stock.push({ k: WEEK_ANY, n: any, labels: speed });
    // куда вообще можно деть: [отрезок, подпись, [[окно, правило, цена]…]]
    stock.forEach(s => { uses[s.k] = G.flatMap((g, i) => s.labels.map(l => ({ g: i, l, to: g.on.flatMap(j => (P[j][l] || []).map(([rid, p]) => [j, rid, p])) })).filter(u => u.to.length)); });
    const pts = W.map(() => ({})), x = {};
    stock.forEach(s => { x[s.k] = uses[s.k].map(() => 0); });
    const total = (j, add) => {
      let sum = 0, best = 0;
      for (const rid of W[j].src) { const v = (pts[j][rid] || 0) + ((add && add[rid]) || 0); sum += v; if (v > best) best = v; }
      return W[j].one ? best : sum;
    };
    // ценность окна; soft — засчитывать и часть пути до следующей ступени (для первого приближения)
    const val = (j, p, soft) => {
      const w = W[j]; let v = 0, prev = 0;
      for (let i = 0; i < w.gifts.length; i++) {
        if (p >= w.gifts[i] - 1e-6) v += w.gv[i];
        else { if (soft) v += w.gv[i] * .6 * (p - prev) / (w.gifts[i] - prev); break; }
        prev = w.gifts[i];
      }
      return v;
    };
    // прибавка от переноса n штук из использования a в b (−1 — «не тратить»)
    const gain = (s, a, b, n, soft) => {
      const add = {}, put = (u, q) => u && u.to.forEach(([j, rid, p]) => { (add[j] = add[j] || {})[rid] = (add[j][rid] || 0) + q * p; });
      put(uses[s.k][a], -n); put(uses[s.k][b], n);
      let d = 0;
      for (const j in add) d += val(+j, total(+j, add[j]), soft) - val(+j, total(+j), soft);
      return d;
    };
    const move = (s, a, b, n) => {
      const put = (i, q) => { if (i < 0) return; x[s.k][i] += q; uses[s.k][i].to.forEach(([j, rid, p]) => { pts[j][rid] = (pts[j][rid] || 0) + q * p; }); };
      put(a, -n); put(b, n);
    };
    const free = s => s.n - x[s.k].reduce((a, b) => a + b, 0);
    for (const soft of [true, false]) for (let pass = 0; pass < 8; pass++) {
      let moved = false;
      for (const s of stock) for (let a = -1; a < uses[s.k].length; a++) {
        const has = a < 0 ? free(s) : x[s.k][a];
        if (has < 1) continue;
        let best = null;
        for (let b = -1; b < uses[s.k].length; b++) {
          if (b === a) continue;
          const tries = new Set([has]);
          for (const [j, , p] of b < 0 ? [] : uses[s.k][b].to) { const t = total(j), nx = W[j].gifts.filter(g => g > t + 1e-6).slice(0, 3); nx.forEach(g => { const q = Math.ceil((g - t) / p - 1e-9); if (q < has) tries.add(q); }); }
          for (const q of tries) { const d = gain(s, a, b, q, soft); if (d > .01 && (!best || d > best.d + 1e-9 || (d > best.d - 1e-9 && q < best.q))) best = { d, b, q }; }
        }
        if (best) { move(s, a, best.b, best.q); moved = true; }
      }
      if (!moved) break;
    }
    // лишнее не тратим: убираем всё, без чего ступени не меняются
    for (const s of stock) x[s.k].forEach((n, i) => {
      if (!(n > 0)) return;
      let cut = n;
      for (const [j, rid, p] of uses[s.k][i].to) {
        const w = W[j], t = total(j), top = [...w.gifts].reverse().find(g => t >= g - 1e-6) || 0;
        if (w.one && (pts[j][rid] || 0) < t - 1e-6) continue;                    // в выбранный источник не входит
        cut = Math.min(cut, Math.floor((t - top) / p + 1e-9));
      }
      if (cut > 0) move(s, i, -1, cut);
    });
    const tiers = W.map((w, j) => { const t = total(j); return { p: t, n: w.gifts.filter(g => t >= g - 1e-6).length, next: w.gifts.find(g => g > t + 1e-6), pick: w.one && w.src.slice().sort((a, b) => (pts[j][b] || 0) - (pts[j][a] || 0))[0] }; });
    const now = [];                                                              // «всё сразу»: сколько было бы, потрать запас сегодня
    stock.forEach(s => { const u = uses[s.k].filter(u => u.g === 0).sort((a, b) => b.to.reduce((t, y) => t + y[2], 0) - a.to.reduce((t, y) => t + y[2], 0))[0]; if (u) u.to.forEach(([j, rid, p]) => { (now[j] = now[j] || {})[rid] = (now[j][rid] || 0) + s.n * p; }); });
    const nowV = W.reduce((sum, w, j) => { const o = Object.values(now[j] || {}); return sum + (o.length ? val(j, w.one ? Math.max(...o) : o.reduce((a, b) => a + b, 0)) : 0); }, 0);
    return { x, uses, stock, tiers, left: Object.fromEntries(stock.map(s => [s.k, free(s)])), value: W.reduce((v, w, j) => v + val(j, tiers[j].p), 0), nowV };
  },
};

// подпись строки запаса без единиц
const WEEK_NAMES = { [WEEK_ANY]: "Общие ускорители", "Потрачено Алмазов": "Алмазы на покупки", "Потрачено Эссенции": "Эссенция Духов", "Потрачено Сумеречных Монет": "Сумеречные Монеты" };
const weekName = k => WEEK_NAMES[k] || k.replace(/^Ускорение /, "Ускорители ").replace(/, (ед|шт|мин|юнитов)\.?$/, "").replace(/ \((Кампания|Охота)\)$/, "");
const WEEK_GROUPS = { "Фрагменты Героев": "Фрагменты героев", "Снаряжения": "Снаряжение", "Самоцветов": "Самоцветы", "Кристаллов": "Кристаллы", "Рун": "Руны", "Обучение": "Обучение войск",
  "Материалы Оберегов": "Материалы Оберегов", "Ковка Оберегов Героев": "Ковка Оберегов", "Реликвии Святой": "Реликвии Святой", "Яшму": "Яшма" };
const weekIsMin = k => k === WEEK_ANY || /, мин$/.test(k);
const weekAmount = (k, n) => weekIsMin(k) ? `${fmt(Math.round(n / 6) / 10)} ч` : fmt(n);

CALC_VIEWS.week = body => {
  if (!DATA.score || !DATA.events) { body.innerHTML = `<div class="card"><h2>План недели</h2><p class="hint">Нет данных о событиях.</p></div>`; return; }
  const st = Object.assign({ days: 7, any: 0, open: {} }, store("week") || {}), sc = Object.assign({ inp: {} }, store("score") || {}), R = DATA.score.rules, now = Date.now();
  sc.inp = sc.inp || {};
  let W, G;
  const prep = () => { W = WEEK.windows(now, +st.days); G = WEEK.segments(W, now); };
  prep();

  body.innerHTML = `<div id="wkRoot"><div class="grid2">
    <div class="card stack" id="wkIn"></div>
    <div class="wk-col"><div class="card stack" id="wkOut"></div><section class="card stack" id="wkDays"></section></div></div></div>`;
  const root = $("#wkRoot");

  function inputs() {
    const rules = [...new Set(W.flatMap(w => w.src))].filter(r => R[r]), seen = new Set(), one = [], many = [];
    const field = row => { const k = row[0], m = weekIsMin(k), v = sc.inp[k]; return `<label class="srow"><span class="sci">${scIcon(row[3])}</span><span class="scn">${esc(weekName(k))}<small>${m ? "часов" : /^Рост Силы/.test(k) ? "сколько прибавите" : /^Обучение/.test(k) ? "юнитов" : "штук"}</small></span>
      <input type="number" inputmode="decimal" min="0" data-k="${esc(k)}" value="${v ? (m ? Math.round(v / 6) / 10 : v) : ""}" placeholder="0"></label>`; };
    rules.forEach(rid => {
      const rows = R[rid].rows.filter(r => !seen.has(r[0]) && !/319001/.test(r[0]) && seen.add(r[0]));
      if (rows.length === 1 && R[rid].rows.length === 1) one.push(rows[0]);
      else if (rows.length) { const n = R[rid].n.replace(/^(Сбор материалов|Получите|Получить) /, ""), t = WEEK_GROUPS[n] || n, g = many.find(m => m.t === t); if (g) g.rows.push(...rows); else many.push({ t, get: (EV_RULE_TIP[rid] || {}).k === "get", rows }); }
    });
    const ord = Object.values(WEEK_GROUPS), at = g => (ord.includes(g.t) ? ord.indexOf(g.t) : 99);
    many.sort((a, b) => at(a) - at(b));
    one.sort((a, b) => /^min:/.test(b[3]) - /^min:/.test(a[3]));
    // на виду — ускорители, Энергия и Очки Действия; остальное копят реже, оно под кнопкой
    const main = one.filter(r => /^(min:|ap$|energy$)/.test(r[3])), etc = one.filter(r => !main.includes(r));
    if (etc.length) many.push({ t: "Прочее", rows: etc });
    const more = many.reduce((s, g) => s + g.rows.filter(r => sc.inp[r[0]] > 0).length, 0);
    $("#wkIn").innerHTML = `<h2>${icon("gem")}Что накопили</h2>
      <label class="fl">План на<select data-wd>${sqOpts([[3, "3 дня"], [7, "неделю"], [14, "две недели"]], +st.days)}</select></label>
      <div class="sgrp"><label class="srow"><span class="sci">${pic("time", "ch") || icon("hourglass")}</span><span class="scn">Общие ускорители<small>часов</small></span>
        <input type="number" inputmode="decimal" min="0" data-any value="${st.any ? Math.round(st.any / 6) / 10 : ""}" placeholder="0"></label>${main.map(field).join("")}</div>
      <details class="opt" data-wo="more" ${st.open.more ? "open" : ""}><summary>Материалы, фрагменты и прочее${more ? ` <b class="wk-c">${more}</b>` : ""}</summary>${many.map(g => { const n = g.rows.filter(r => sc.inp[r[0]] > 0).length; return `<details class="sh-d" data-wo="${esc(g.t)}" ${st.open[g.t] ? "open" : ""}><summary>${scIcon(g.rows[0][3])}${esc(g.t)}${n ? ` <b class="wk-c">${n}</b>` : ""}</summary>
        ${g.get ? `<p class="hint">Только то, что ещё в сундуках и письмах: очки дают за получение.</p>` : ""}<div class="sgrp">${g.rows.map(field).join("")}</div></details>`; }).join("")}</details>
      ${bagNote()}
      <div class="row"><button type="button" class="btn ghost s" data-wclear>${icon("back")}Очистить запас</button></div>
      <p class="hint">Серверу ${fmt(serverAge(now))} дн. — меняется в разделе «События».</p>`;
  }

  const day = new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "long" }), hm = evFmtTime;
  const when = g => { const long = g.end - g.start > 23.5 * 36e5; return g.start <= now + 6e4 ? `Сейчас, до ${day.format(g.end)}, ${hm.format(g.end)}` : `${day.format(g.start)}, ${hm.format(g.start)}${long ? "" : `–${hm.format(g.end)}`}`; };
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const evN = w => w.w.name && w.w.name !== w.e.name ? `${w.e.name}: ${w.w.name}` : w.e.name;

  function draw() {
    store("week", st); store("score", sc);
    const known = new Set(W.flatMap(w => w.src.flatMap(rid => (R[rid] || { rows: [] }).rows.map(r => r[0])))), inp = {};
    for (const k in sc.inp) if (known.has(k)) inp[k] = sc.inp[k];
    const P = WEEK.solve(W, G, inp, +st.any || 0), any = P.stock.length > 0, left = P.stock.map(s => [s.k, P.left[s.k], s.n]).filter(([, n, all]) => n >= 1 && n > all * .05);
    const reached = P.tiers.reduce((s, t) => s + t.n, 0), icoOf = k => { for (const w of W) for (const rid of w.src) { const r = (R[rid] || { rows: [] }).rows.find(r => r[0] === k); if (r) return scIcon(r[3]); } return pic("time", "ch") || icon("hourglass"); };
    // чего чуть-чуть не хватает: ближайшая ступень, которую запас уже начал
    const near = P.tiers.map((t, j) => ({ t, j, f: t.next ? t.p / t.next : 0 })).filter(o => o.f >= .5).sort((a, b) => b.f - a.f).slice(0, 3);
    $("#wkOut").innerHTML = `<div class="ohead"><div class="otile">${pic("cal") || icon("calendar")}</div><div><h2>План на ${{ 3: "3 дня", 7: "неделю", 14: "две недели" }[st.days]}</h2><div class="olv"><span class="mutedc">${W.length} ${plural(W.length, "этап", "этапа", "этапов")} с наградами за очки</span></div></div></div>
      ${any ? `<div class="stats">${stat("Ступеней наград", fmt(reached), "по всем событиям", "big", "star", "c-gold")}${stat("Награды", `≈ ${fmtShort(P.value)}`, "в алмазах", "", gimg("item", 106001) || "gem", "c-accent")}</div>
        ${P.value > P.nowV * 1.05 ? `<p class="sq-tip">${icon("bulb")}<span>${P.nowV > 0 ? `Потратить всё прямо сейчас — вышло бы ≈ ${fmtShort(P.nowV)}. План выгоднее <b>в ${sqTimes(P.value / P.nowV)}</b>.` : "Сейчас тратить рано: в идущих событиях этот запас наград не даст."}</span></p>` : ""}
        ${left.length ? `<div class="tw-c"><h3>Придержите: новой ступени не даст</h3>${left.map(([k, n]) => `<div class="wk-r">${k === WEEK_ANY ? `<span class="sci">${pic("time", "ch") || icon("hourglass")}</span>` : `<span class="sci">${icoOf(k)}</span>`}<b>${esc(weekName(k))}</b><em>${weekAmount(k, n)}</em></div>`).join("")}</div>` : ""}
        ${near.length ? `<div class="tw-c"><h3>Почти дотянулись</h3>${near.map(({ t, j }) => { const row = W[j].src.flatMap(r => (R[r] || { rows: [] }).rows).filter(r => inp[r[0]] || (st.any && /^min:/.test(r[3])))[0]; const miss = t.next - t.p; return `<div class="wk-r"><span class="sci">${gimg("ev", W[j].e.name, "ch") || icon("star")}</span><b>${esc(evN(W[j]))}${row ? `<small>${esc(weekName(row[0]))}</small>` : ""}</b><em>${row ? `ещё ${weekAmount(row[0], Math.ceil(miss / WEEK.price(row)))}` : `ещё ${fmtShort(miss)} очк.`}</em></div>`; }).join("")}</div>` : ""}`
      : `<p class="sq-tip">${icon("bulb")}<span>Впишите запас — сайт покажет, в какой день что тратить, чтобы собрать больше наград. Ниже уже видно, что ценится в каждый день.</span></p>`}
      <p class="hint">Награды — ступени за очки; места в рейтингах не считаются. Ценность в алмазах — оценка по ценам магазинов. Разовые события в план не входят: сверяйтесь с «Центром Событий».</p>`;

    // дни
    const cards = G.map((g, i) => {
      const spend = P.stock.flatMap(s => P.uses[s.k].map((u, n) => ({ s, u, q: P.x[s.k][n] })).filter(o => o.u.g === i && o.q >= 1));
      const evs = g.on.map(j => { const t = P.tiers[j], w = W[j]; return `<span class="wk-e ${t.n ? "on" : ""}">${gimg("ev", w.e.name, "ch") || pic("cal", "ch") || icon("calendar")}<span>${esc(evN(w))}${t.n && w.one ? `<small>источник: ${esc(R[t.pick].n)}</small>` : ""}</span>${t.n ? `<em>${t.n}/${w.gifts.length}</em>` : ""}</span>`; }).join("");
      const tips = [...new Set(g.on.flatMap(j => evTips(W[j].w).map(t => t.now)))].slice(0, 6);
      return `<div class="wk-d ${spend.length ? "on" : ""}"><h3>${pic("cal", "ch") || icon("calendar")}${esc(cap(when(g)))}</h3>
        <div class="wk-es">${evs}</div>
        ${spend.length ? `<div class="wk-s">${spend.map(o => `<div class="wk-r"><span class="sci">${icoOf(o.u.l)}</span><b>${esc(o.s.k === WEEK_ANY ? `Общие ускорители → ${weekName(o.u.l).replace("Ускорители ", "")}` : weekName(o.s.k))}</b><em>${weekAmount(o.s.k, o.q)}</em></div>`).join("")}</div>`
          : `<p class="hint">${any ? "Из запаса ничего. " : ""}${evIconize(evCap(tips.join("; ")))}${tips.length ? "." : ""}</p>`}</div>`;
    });
    $("#wkDays").innerHTML = `<h2>${icon("calendar")}По дням</h2><div class="wk-g">${cards.join("") || `<p class="hint">Событий с наградами за очки на эти дни в таблицах нет.</p>`}</div>`;
  }

  root.oninput = e => {
    const t = e.target, v = Math.max(0, +t.value || 0);
    if (t.dataset.k) { if (v) sc.inp[t.dataset.k] = weekIsMin(t.dataset.k) ? Math.round(v * 60) : Math.floor(v); else delete sc.inp[t.dataset.k]; }
    else if (t.dataset.any !== undefined) st.any = Math.round(v * 60);
    else return;
    clearTimeout(root._t); root._t = setTimeout(draw, 200);
  };
  root.onchange = e => { if (e.target.dataset.wd !== undefined) { st.days = +e.target.value; prep(); inputs(); draw(); } };
  root.onclick = e => { if (e.target.closest("[data-wclear]") && BAG.clear()) { sc.inp = {}; st.any = 0; inputs(); draw(); } };
  root.addEventListener("toggle", e => { const d = e.target.closest("[data-wo]"); if (d) { if (d.open) st.open[d.dataset.wo] = 1; else delete st.open[d.dataset.wo]; store("week", st); } }, true);
  inputs(); draw();
};
