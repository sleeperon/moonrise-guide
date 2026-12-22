/* Башня Испытаний: до какого уровня дойдёт отряд и сколько бонусов нужно для следующих.
   Игра выдаёт обеим сторонам одинаковые войска (Т10 всех родов), поэтому решают только бонусы одного источника —
   сравниваем их с бонусами стражей (data/tower.json) той же оценкой силы, что и на странице «Отряд».
   Настройки — gaider.tower: {sel: Испытание, at: {id: пройдено}, goal, my: {id: [Атака, Защита, ОЗ]}}. */
"use strict";

CALC_TABS.push(["tower", "Башня Испытаний", "castle", "До какого уровня дойдёте и чего не хватает", undefined, "Медаль Испытаний"]);

// Испытание → [источники отряда (SQ.parts), картинка, чем усилить: [подпись, куда]]
const TOWER_SRC = {
  1000: [["hero", "abil", "home", "bond"], 501003, "героев и их Способности", "guide:Прокачка героев"],
  10000: [["charm"], 501036, "обереги героев", "guide:Обереги героев"],
  2000: [["glory"], "Знак Престижа", "Престиж зданий", "stock"],
  3000: [["gear", "jade"], "Усилитель Снаряжения", "Снаряжение Владыки", "stock"],
  4000: [["saint"], "Церковь и Святая", "навыки Святой", "grow"],
  5000: [["rune"], "Руна", "Руны", "stock"],
  6000: [["gem", "ultra"], "Самоцвет", "Самоцветы", "stock"],
  11000: [["man"], 319001, "реликвии", "guide:Древний Дворец и реликвии"],
  7000: [["acad"], "Академия", "боевые технологии", "tech"],
  8000: [["cry"], "Кристалл", "Кристаллы", "stock"],
  9000: [null, "Зал Войны", "всё сразу: слабое место — самое низкое Испытание", "page:squad"],
};
const TOWER_DAY = ["", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"];

const TOWER = {
  D() { return DATA.tower; },
  get(id) { return this.D().towers.find(x => x.id === +id); },
  army(n, p) { return { rows: [1, 2, 3, 4].map(t => ({ t, tier: this.D().tier, n, u: SQ.army(t, this.D().tier), p: p(t) })) }; },
  foe(tw, lv) {
    const [own = 0, com = 0, car = 0, mo = 0, mc = 0, ro = 0, rc = 0] = tw.f[lv - 1];
    return this.army(this.D().foe, t => { const x = com + (t < 4 ? own : car); return { a: x, d: x, h: x, m: mc + (t < 4 ? mo : 0), r: rc + (t < 4 ? ro : 0), x: 0, y: 0 }; });
  },
  power(A) { return SQ.force(A).f; },
  foePower(tw, lv) { const c = tw._p || (tw._p = []); return c[lv] || (c[lv] = this.power(this.foe(tw, lv))); },
  // средние Атака/Защита/ОЗ стража: столько же примерно нужно и вам
  need(tw, lv) { const v = tw.f[lv - 1] || [0]; return (v[0] || 0) + (v[1] || 0); },
  // бонусы одного Испытания из отряда игрока
  mine(id, S, parts) {
    const src = TOWER_SRC[id][0], T = {};
    (parts || SQ.parts(S)).forEach(([k, , st]) => { if (!src || src.includes(k)) SQ.add(T, st); });
    const b = (k, t) => (T[k + 0] || 0) + (T[k + t] || 0);
    return this.army(this.D().me, t => ({ a: b("a", t), d: b("d", t), h: b("h", t), m: b("m", t), r: b("r", t), x: 0, y: 0 }));
  },
  hand(v) { return this.army(this.D().me, () => ({ a: +v[0] || 0, d: +v[1] || 0, h: +v[2] || 0, m: 0, r: 0, x: 0, y: 0 })); },
  // последний уровень, где отряд не слабее стражей
  reach(tw, A) {
    const p = this.power(A);
    let lo = 0, hi = tw.f.length;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.foePower(tw, m) <= p) lo = m; else hi = m - 1; }
    return lo;
  },
};

CALC_VIEWS.tower = function towerView(body) {
  if (!DATA.tower || !DATA.squad) { body.innerHTML = `<p class="hint">Данные о Башне не загрузились — обновите страницу.</p>`; return; }
  const L = TOWER.D().towers, st = Object.assign({ sel: L[0].id, at: {}, goal: 10, my: {} }, store("tower") || {}), cur = store("squad");
  for (const k of ["at", "my"]) if (!st[k] || typeof st[k] !== "object") st[k] = {};
  if (!TOWER.get(st.sel)) st.sel = L[0].id;
  const S = cur && SQ.norm(cur), parts = S && SQ.parts(S), est = {};
  // оценка по отряду: нет бонусов нужного вида — нечего и оценивать
  if (S) L.forEach(tw => { const A = TOWER.mine(tw.id, S, parts); if (A.rows.some(r => r.p.a || r.p.d || r.p.h)) est[tw.id] = TOWER.reach(tw, A); });
  const at = tw => Math.max(0, Math.min(tw.f.length, Math.floor(+st.at[tw.id] || 0)));
  const img = (tw, cls) => (typeof TOWER_SRC[tw.id][1] === "number" ? gimg("item", TOWER_SRC[tw.id][1], cls) : tImg(TOWER_SRC[tw.id][1], cls)) || icon("castle");
  const short = tw => tw.n.replace(/^Испытание /, "");
  const week = (tw, n) => n ? tw.d[n - 1] : 0, pct = v => "+" + fmt(Math.round(v)) + "%";

  body.innerHTML = `<div id="twRoot"><div class="grid2">
    <div class="card stack">
      <h2>${icon("castle")}Сколько пройдено</h2>
      <p class="hint">Впишите пройденные уровни — они на вкладках Башни.${S ? " Число справа — оценка по вашему «Отряду»." : ""}</p>
      <div class="tw-l" id="twL"></div>
      <div class="row">${S ? `<button type="button" class="btn ghost s" data-twa="est">Подставить оценку</button>` : `<button type="button" class="btn ghost s" data-twa="squad">Собрать отряд — сайт оценит сам</button>`}</div>
    </div>
    <div class="card stack" id="twOut"></div></div>
    <section class="card" id="twAll"></section></div>`;
  const root = $("#twRoot");
  fold($("#twAll"), "Вся Башня", "Медали и где прибавить легче");

  const list = () => {
    // на виду — сегодняшние, выбранное и уже вписанные; остальные под кнопкой
    const day = new Date().getDay() || 7, near = L.filter(tw => tw.day === day || tw.id === +st.sel || at(tw)), rest = L.filter(tw => !near.includes(tw));
    const row = tw => `<label class="tw-i ${tw.id === +st.sel ? "on" : ""}" data-tws="${tw.id}"><span class="tw-im">${img(tw)}</span><span class="tw-n"><b>${esc(short(tw))}</b><small>${TOWER_DAY[tw.day]}</small></span>
      <input type="number" inputmode="numeric" min="0" max="${tw.f.length}" data-tw="${tw.id}" value="${at(tw) || ""}" placeholder="0" aria-label="${esc(tw.n)}: пройдено"><em>${est[tw.id] !== undefined ? `≈ ${est[tw.id]}` : `из ${tw.f.length}`}</em></label>`;
    $("#twL").innerHTML = near.map(row).join("") + (rest.length ? `<details class="opt" ${st.open ? "open" : ""}><summary>${near.length ? "Остальные Испытания" : "Все Испытания"} <b class="wk-c">${rest.length}</b></summary>${rest.map(row).join("")}</details>` : "");
    const d = $("#twL details");
    if (d) d.ontoggle = () => { st.open = d.open; store("tower", st); };
  };

  function detail() {
    const tw = TOWER.get(st.sel), n = at(tw), max = tw.f.length, [, , what, go] = TOWER_SRC[tw.id], my = st.my[tw.id] || [], hand = my.some(v => +v > 0);
    const reach = hand ? TOWER.reach(tw, TOWER.hand(my)) : est[tw.id], from = n || reach || 0, g = Math.min(max, from + (+st.goal || 10));
    const k = from ? TOWER.foePower(tw, g) / TOWER.foePower(tw, from) : 0, v = tw.f[g - 1], dm = v[4] || 0, dr = v[6] || 0;
    const med = week(tw, g) - week(tw, n), once = tw.c.slice(n, g).reduce((a, b) => a + b, 0);
    const bar = (l, x, top, cls) => `<div class="tw-b"><span>${l}</span><span class="sq-sb"><i class="${cls}" style="width:${Math.max(2, Math.min(100, x / (top || 1) * 100)).toFixed(0)}%"></i></span><em>${pct(x)}</em></div>`;
    const N = TOWER.need(tw, g), F = from ? TOWER.need(tw, from) : 0;
    $("#twOut").innerHTML = `<div class="ohead"><div class="otile">${img(tw)}</div><div><h2>${esc(tw.n)}</h2><div class="olv"><span class="tag">${TOWER_DAY[tw.day]}</span><span class="mutedc">с ${tw.castle}-го Дворца, ${max} ${plural(max, "уровень", "уровня", "уровней")}</span></div></div></div>
      ${n || reach !== undefined ? `<div class="stats">${stat("Пройдено", n ? fmt(n) : "—", n ? `${Math.round(n / max * 100)}% Испытания` : "впишите слева", "", "castle", "c-accent")}${stat(hand ? "Дойдёте до" : "Отряд дойдёт до", reach !== undefined ? `≈ ${fmt(reach)}` : "—", hand ? "по вашим Хар-кам" : reach !== undefined ? "по странице «Отряд»" : S ? "нет данных в «Отряде»" : "соберите отряд", "big", "star", "c-gold")}</div>` : ""}
      ${from >= max ? `<p class="sq-tip">${icon("star")}<span>Испытание пройдено полностью.</span></p>` : `
      <label class="fl">Цель<select data-twg>${sqOpts([1, 5, 10, 20, 30, 50].filter((x, i) => !i || from + x <= max).map(x => [x, `${from + x}-й уровень (+${x})`]).concat([[max, `последний, ${max}-й`]]), +st.goal)}</select></label>
      <div class="tw-c"><h3>Атака, Защита и ОЗ стражей</h3>${from ? bar(`${from}-й`, F, N, "ok") : ""}${bar(`${g}-й`, N, N, "")}
        ${dm || dr ? `<small class="mutedc">Ещё у стражей ${[dm && `+${trim(dm)}% урона`, dr && `−${trim(dr)}% получаемого урона`].filter(Boolean).join(" и ")}.</small>` : ""}</div>
      <p class="sq-tip">${icon("bulb")}<span>Войска у вас и у стражей одинаковые — решают только бонусы. Нужно примерно столько же, сколько у стражей${from && k > 1 ? `: усильте ${esc(what)} <b>в ${sqTimes(k)}</b>` : ""}.</span></p>
      <div class="stats">${stat("Медалей в неделю", `+${fmt(med)}`, `сейчас ${fmt(week(tw, n))}`, "", gimg("item", 602005) || "star")}${stat("За прохождение", fmt(once), "Медалей, один раз", "", "star", "c-ok")}</div>`}
      <div class="row"><button type="button" class="btn s" data-twa="go" data-go="${esc(go)}">${{ stock: "Потратить запас", grow: "Навыки Святой", tech: "Исследования" }[go] || (go.startsWith("page:") ? "Мой отряд" : "Гайд")}</button></div>
      <details class="sh-d" ${hand ? "open" : ""}><summary>${icon("helmet")}Точнее: по кнопке «Мои Хар-ки» в игре</summary>
        <div class="tw-my">${["Атака, %", "Защита, %", "ОЗ, %"].map((l, i) => `<label class="fl">${l}<input type="number" inputmode="decimal" min="0" data-twm="${i}" value="${+my[i] || ""}" placeholder="0"></label>`).join("")}</div>
        <p class="hint">Сложите «Юнитов» и свой род войск. Если у родов разные числа — возьмите среднее.</p></details>`;
  }

  function total() {
    const sum = L.reduce((s, tw) => s + at(tw), 0), med = L.reduce((s, tw) => s + week(tw, at(tw)), 0), all = L.reduce((s, tw) => s + tw.f.length, 0);
    // где легче: на сколько усилить бонусы ради +10 уровней и сколько Медалей это даст
    const easy = L.filter(tw => at(tw) && at(tw) < tw.f.length).map(tw => { const n = at(tw), g = Math.min(tw.f.length, n + 10); return { tw, n, g, k: TOWER.foePower(tw, g) / TOWER.foePower(tw, n), m: week(tw, g) - week(tw, n) }; }).sort((a, b) => a.k - b.k);
    const goods = [], I = DATA.shops ? DATA.shops.items : {};
    if (DATA.shops) DATA.shops.shops.filter(s => /^trial/.test(s.id)).forEach(s => s.goods.forEach(([id, n, p, , , c]) => { const f = ((c || []).find(x => x[0] === 4) || [0, 0])[1]; if (f > sum) goods.push([f, id, n, p]); }));
    goods.sort((a, b) => a[0] - b[0]);
    $("#twAll").innerHTML = `<h2>${icon("star")}Вся Башня</h2>
      <div class="stats">${stat("Пройдено уровней", fmt(sum), `из ${fmt(all)}`, "big", "castle", "c-accent")}${stat("Медалей в неделю", fmt(med), "награда за прогресс", "", gimg("item", 602005) || "star")}${stat("Следующий товар", goods.length ? `${fmt(goods[0][0])}-й` : "—", goods.length ? "уровень в сумме" : "все открыты", "", "gem", "c-gold")}</div>
      <div class="tw-g">${easy.length ? `<div><h3>Где легче прибавить 10 уровней</h3>${easy.slice(0, 6).map(x => `<button type="button" class="tw-e" data-twp="${x.tw.id}">${img(x.tw, "ch")}<b>${esc(short(x.tw))}</b><span>${x.n} → ${x.g}</span><em>${x.k < 1.995 ? `бонусы +${Math.max(1, Math.round((x.k - 1) * 100))}%` : `бонусы ×${trim(Math.round(x.k * 10) / 10)}`}</em><small>+${fmt(x.m)} Мед.</small></button>`).join("")}</div>` : ""}
        ${goods.length ? `<div><h3>Скоро откроется в магазине</h3>${goods.slice(0, 6).map(([f, id, n, p]) => `<div class="tw-e">${gimg("item", id, "ch") || icon("gem")}<b>${esc(I[id][0])}${n > 1 ? ` ×${fmt(n)}` : ""}</b><span>${fmt(f)}-й ур.</span><em>${fmt(p)} Мед.</em></div>`).join("")}<button type="button" class="btn ghost s" data-twa="shop">Что брать первым</button></div>` : ""}</div>
      <p class="hint">Это оценка: формулу боя игра не показывает. Уровни стражей и Медали — из таблиц игры. Какие бонусы Башня считает «героями» или «снаряжением», по таблицам не видно, поэтому оценка по «Отряду» может расходиться с игрой.</p>`;
  }

  function draw(all) { store("tower", st); if (all !== false) list(); detail(); total(); }
  root.onchange = e => {
    const t = e.target;
    if (t.dataset.tw) { st.at[t.dataset.tw] = Math.max(0, Math.min(TOWER.get(t.dataset.tw).f.length, Math.floor(+t.value || 0))); st.sel = +t.dataset.tw; $$(".tw-i", root).forEach(x => x.classList.toggle("on", x.dataset.tws === String(st.sel))); t.value = st.at[t.dataset.tw] || ""; draw(false); }
    else if (t.dataset.twg !== undefined) { st.goal = +t.value; draw(false); }
    else if (t.dataset.twm) { const m = st.my[st.sel] || (st.my[st.sel] = ["", "", ""]); m[+t.dataset.twm] = Math.max(0, +t.value || 0); draw(false); }
  };
  root.onclick = e => {
    const a = e.target.closest("[data-twa]"), s = e.target.closest("[data-tws]"), p = e.target.closest("[data-twp]");
    if (a) {
      const k = a.dataset.twa, go = a.dataset.go || "";
      if (k === "est") { L.forEach(tw => { if (est[tw.id] !== undefined) st.at[tw.id] = est[tw.id]; }); draw(); }
      else if (k === "squad") searchGoPage("squad");
      else if (k === "shop") searchCalc("shop", { shop: { id: "trial1" } });
      else if (go.startsWith("guide:")) gotoGuide(go.slice(6));
      else if (go.startsWith("page:")) searchGoPage(go.slice(5));
      else searchCalc(go);
    } else if (s || p) {
      const id = +(s ? s.dataset.tws : p.dataset.twp);
      if (id !== +st.sel) { st.sel = id; $$(".tw-i", root).forEach(x => x.classList.toggle("on", x.dataset.tws === String(id))); draw(false); }
      if (p) $("#twOut").scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  };
  draw();
};
