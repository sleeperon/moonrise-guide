/* «Сбор ресурсов»: сколько маршей и часов до нужного запаса, какие плитки брать и сколько войск слать.
   Данные — data/extra.json (плитки, вес ресурсов, исследования). «Есть» и «Нужно» общие с вкладкой «Ресурсы» (gaider.res),
   остальное — gaider.gather. Скорость сбора в единицах нагрузки у всех ресурсов одна: 43 200 в час. */
"use strict";

CALC_TABS.push(["gather", "Сбор ресурсов", "sprout", "Какие плитки брать и сколько войск слать", undefined, "Транспорт"]);

// таланты на сбор работают и без марша: герой просто должен быть пробуждён
const GATHER_HERO = [[0, "нет"], [30, "один, 5★ +5: +30%"], [75, "один, 5★ +8: +75%"], [100, "один, 6★ +8: +100%"], [60, "оба, 5★ +5: +60%"], [150, "оба, 5★ +8: +150%"], [200, "оба, 6★ +8: +200%"]];
const GATHER_HERO3 = [[0, "нет"], [30, "Уильям, Сарита, Мона, Линн: +30%"], [40, "они и Дженни: +40%"]];
const GATHER_RU = { food: "Еды", wood: "Дерева", steel: "Стали", fuel: "Топлива" };

const GATHER = {
  // бонус из «Моих исследований» и Технологий Альянса, %: сбор ресурса k, "load" — нагрузка, "tload" — нагрузка Транспорта
  tech(k) {
    const mine = store("techLv") || {}, T = (DATA.extra.tech || {})[k] || {};
    let v = Object.entries(T).reduce((a, [id, L]) => a + (L[Math.min(+mine[id] || 0, L.length) - 1] || 0), 0);
    const have = (store("ally") || {}).have || {}, pre = k === "load" ? "Нагрузка Юнитов" : GATHER_RU[k] ? "Сбор " + GATHER_RU[k] : "";
    if (pre && DATA.ally) for (const t of DATA.ally.techs) if (t[1].startsWith(pre)) v += t[4][Math.min(+have[t[0]] || 0, t[4].length) - 1] || 0;
    return v;
  },
  // походы за need единиц ресурса: cap — нагрузка марша, sp — бонус скорости, top — старшая плитка на карте
  trip(k, need, cap, sp, top) {
    const E = DATA.extra, w = E.weight[k], perH = E.speed[k] * (1 + sp / 100), tiles = E.tiles[k];
    const full = Math.floor(cap / w), li = tiles.findIndex((a, i) => a >= Math.min(full, need || Infinity) || i === top - 1), lv = li < 0 ? top : li + 1;
    const take = Math.max(1, Math.min(full, tiles[lv - 1])), n = need ? Math.ceil(need / take - 1e-9) : 0;
    return { k, lv, take, n, h: take / perH, sum: need / perH, perH, w };
  },
};

CALC_VIEWS.gather = body => {
  if (!DATA.extra) { body.innerHTML = `<div class="card"><h2>Сбор ресурсов</h2><p class="hint">Данные не загрузились — обновите страницу.</p></div>`; return; }
  const E = DATA.extra, res = Object.assign({ have: {}, need: {} }, store("res") || {});
  const sq = store("squad"), R = sq ? SQ.calc(SQ.norm(sq)) : null;
  const st = Object.assign({ n: 4, size: 0, t: 4, lv: 10, sp: "", ld: "", item: 0, hero: 0, h3: 0, src: sq ? "squad" : "own", top: 8, every: 8, k: "food" }, store("gather") || {});
  const LOADS = t => DATA.armies.filter(a => a.k === SQ_T[t]).sort((a, b) => a.t - b.t);
  if (!R) st.src = "own";
  st.hero = +st.hero || 0;
  // бонусы собранного отряда: всё, что в нём указано, — герои, Обереги, Академия, Церковь, Альянс
  const T = {}; if (R) R.parts.forEach(p => SQ.add(T, p[2]));
  const fromSq = k => (k === "load" ? (T.l0 || 0) + (T["l" + st.t] || 0) : (T.S || 0) + (T["S" + (RES_KEYS.indexOf(k) + 1)] || 0));
  const h = x => fmtHuman(Math.round(x * 3600 / 60) * 60), size = () => +st.size || (R ? R.march : 100000);
  const miss = k => Math.max(0, (parseAmount(res.need[k]) || 0) - (parseAmount(res.have[k]) || 0));

  body.innerHTML = `<div id="gaRoot"><div class="grid2"><div class="card stack" id="gaIn"></div><div class="card stack" id="gaOut"></div></div><section class="card stack" id="gaTile"></section></div>`;
  const root = $("#gaRoot");
  fold($("#gaTile"), "Сколько войск слать на плитку", "таблица по уровням");
  const num = (k, l, ph) => `<label class="fl">${l}<input type="number" inputmode="numeric" min="0" data-g="${k}" value="${st[k] === "" || st[k] === 0 ? "" : +st[k]}" placeholder="${ph}"></label>`;

  function inputs() {
    const L = LOADS(+st.t); if (!L.some(a => a.t === +st.lv)) st.lv = L[L.length - 1].t;
    $("#gaIn").innerHTML = `<h2>${icon("scales")}Чего не хватает</h2>
      ${RES_KEYS.map(k => `<label class="srow"><span class="sci">${resIcon(k, "sm")}</span><span class="scn">${esc(resName(k))}</span><input type="text" inputmode="decimal" data-need="${k}" value="${esc(miss(k) ? fmtShort(miss(k)) : "")}" placeholder="0"></label>`).join("")}
      <h2>${icon("helmet")}Марш на сбор</h2>
      <div class="se-2"><label class="fl">Войска<select data-g="t">${sqOpts([[4, "Транспорт"], [1, "Пехота"], [3, "Стрелки"], [2, "Наездники"]], +st.t)}</select></label><label class="fl">Тир<select data-g="lv">${sqOpts(L.map(a => [a.t, `Т${a.t} — несёт ${a.load}`]), +st.lv)}</select></label></div>
      <div class="se-2">${num("size", "Юнитов в марше", fmt(R ? R.march : 100000))}<label class="fl">Маршей на сборе<select data-g="n">${sqOpts([1, 2, 3, 4, 5, 6].map(n => [n, n]), +st.n)}</select></label></div>
      <details class="opt" ${st.o ? "open" : ""}><summary>Бонусы и плитки</summary><div class="stack">
      ${R ? `<label class="fl">Откуда бонусы<select data-g="src">${sqOpts([["squad", "из «Моего отряда»"], ["own", "указать здесь"]], st.src)}</select></label>` : ""}
      ${st.src === "own" ? `<label class="fl">Сабина и Арчер<select data-g="hero">${sqOpts(GATHER_HERO, st.hero)}</select></label>
      <label class="fl">Герои 3★ +5 на сбор<select data-g="h3">${sqOpts(GATHER_HERO3, +st.h3)}</select></label>` : ""}
      <label class="fl">Ускорение сбора<select data-g="item">${sqOpts([[0, "нет"], [50, "включено: +50%"]], +st.item)}</select></label>
      ${st.src === "own" ? `<div class="se-2">${num("sp", "Исследования, сбор %", trim(GATHER.tech(st.k)))}${num("ld", "Нагрузка, %", trim(GATHER.tech("load") + (+st.t === 4 ? GATHER.tech("tload") : 0)))}</div>` : ""}
      <div class="se-2"><label class="fl">Старшая плитка рядом<select data-g="top">${sqOpts(E.tiles.food.map((_, i) => [i + 1, `${i + 1}-й уровень`]), +st.top)}</select></label><label class="fl">Заходите в игру<select data-g="every">${sqOpts([[2, "каждые 2 часа"], [4, "каждые 4 часа"], [8, "каждые 8 часов"], [12, "дважды в день"], [24, "раз в день"]], +st.every)}</select></label></div>
      <p class="hint">${st.src === "own" ? "Пустые бонусы берутся из «Моих исследований» и Технологий Альянса. Точные — в игре, кнопка «Мои Хар-ки»." : `В отряде: сбор ${RES_KEYS.map(k => `${resName(k)} +${trim(fromSq(k))}%`).join(", ")}; нагрузка +${trim(fromSq("load"))}%.`}</p></div></details>`;
  }

  const speed = k => (+st.item || 0) + (st.src === "squad" ? fromSq(k) : (st.sp === "" ? GATHER.tech(k) : +st.sp || 0) + st.hero + (+st.h3 || 0));
  const unit = () => { const a = LOADS(+st.t).find(x => x.t === +st.lv), ld = st.src === "squad" ? fromSq("load") : st.ld === "" ? GATHER.tech("load") + (+st.t === 4 ? GATHER.tech("tload") : 0) : +st.ld || 0; return a.load * (1 + ld / 100); };

  function out() {
    store("gather", st);
    const per = unit(), cap = size() * per, N = +st.n, L = RES_KEYS.filter(miss).map(k => GATHER.trip(k, miss(k), cap, speed(k), +st.top));
    const trips = L.reduce((a, x) => a + x.n, 0), work = L.reduce((a, x) => a + x.sum, 0);
    // марши заняты по очереди; между заходами в игру новый марш не отправить
    const slot = Math.max(0, ...L.map(x => Math.ceil(x.h / +st.every - 1e-9) * +st.every)), last = Math.max(0, ...L.map(x => Math.min(x.h, x.sum)));
    const wall = Math.max(work / N, Math.max(0, Math.ceil(trips / N) - 1) * slot + last);
    $("#gaOut").innerHTML = `<div class="ohead"><div class="otile">${tImg("Склад") || icon("sprout")}</div><div><h2>${L.length ? `Соберёте за ${h(wall)}` : "Сбор ресурсов"}</h2><div class="olv"><span class="mutedc">марш увозит ${fmtShort(cap)} Еды</span></div></div></div>
      ${L.length ? `<div class="stats">${stat("Походов", fmt(trips), `${N} ${plural(N, "марш", "марша", "маршей")} сразу`, "big", "banner", "c-gold")}${stat("Чистый сбор", h(work / N), "если отправлять без пауз", "", "clock", "c-accent")}</div>
        <div class="tw-c"><h3>Что собирать</h3>${L.map(x => `<div class="wk-r"><span class="sci">${resIcon(x.k, "sm")}</span><b>${x.n} ${plural(x.n, "поход", "похода", "походов")} на плитку ${x.lv}-го уровня<small>шлите ${fmt(Math.ceil(Math.min(x.take, miss(x.k)) * x.w / per))} юнитов — привезут ${fmtShort(Math.min(x.take, miss(x.k)))} за ${h(Math.min(x.h, x.sum))}</small></b><em>${fmtShort(miss(x.k))}</em></div>`).join("")}</div>
        ${slot > work / Math.max(1, trips) * 1.6 && trips > N ? `<p class="sq-tip">${icon("clock")}<span>Марши простаивают до вашего захода. Берите плитки старше или шлите больше войск: один поход должен длиться около ${+st.every} ч.</span></p>` : ""}
        ${!+st.item ? `<p class="sq-tip">${icon("bolt")}<span>Ускорение сбора +50% сократит чистый сбор до <b>${h(L.reduce((a, x) => a + miss(x.k) / (E.speed[x.k] * (1 + (speed(x.k) + 50) / 100)), 0) / N)}</b>. Включайте до отправки марша.</span></p>` : ""}`
        : `<p class="sq-tip">${icon("bulb")}<span>Впишите слева, сколько ресурсов не хватает. Подойдёт запись «1,5м» или «250к».</span></p>`}
      <p class="hint">Дорога до плитки не учтена. Бонусы складываются — это допущение. Вес: 1 Сталь как 5 Еды, 1 Топливо — как 20.</p>
      <div class="row"><button type="button" class="btn ghost s" data-ggo="res">Что есть и что нужно</button></div>`;
    tile();
  }

  function tile() {
    const k = st.k, w = E.weight[k], per = unit(), perH = E.speed[k] * (1 + speed(k) / 100), cap = size() * per;
    const back = +st.every * perH, li = E.tiles[k].findIndex(a => a >= back), lv = li < 0 || li + 1 > +st.top ? +st.top : li + 1, get = Math.min(back, E.tiles[k][lv - 1], cap / w);
    $("#gaTile").innerHTML = `<div class="bhead"><h2>${icon("tower")}Сколько войск слать на плитку</h2><label class="f">Ресурс<select data-g="k">${sqOpts(RES_KEYS.map(x => [x, resName(x)]), k)}</select></label></div>
      <p class="sq-tip">${icon("clock")}<span>Чтобы марш вернулся к вашему заходу через ${+st.every} ч: плитка <b>${lv}-го уровня</b>, <b>${fmt(Math.ceil(get * w / per))}</b> юнитов, привезут ${fmtShort(get)}.</span></p>
      <div class="tbl-wrap"><table><thead><tr><th class="l">Плитка</th><th>Лежит</th><th>Юнитов</th><th>Сбор</th></tr></thead><tbody>${E.tiles[k].map((a, i) => { const u = Math.ceil(a * w / per); return `<tr class="${i + 1 === lv ? "sel" : ""}"><td class="l">${i + 1}-й ур.</td><td>${fmtShort(a)}</td><td>${fmt(u)}${u > size() ? `<small class="mutedc">${Math.ceil(u / size())} марша</small>` : ""}</td><td>${h(a / perH)}</td></tr>`; }).join("")}</tbody></table></div>
      <p class="hint">Для ${esc(SQ_T[+st.t] === "Транспорт" ? "Транспорта" : { 1: "Пехоты", 2: "Наездников", 3: "Стрелков" }[+st.t])} Т${+st.lv}. Шлите на пару юнитов больше: игроки замечали, что автонабор не добирает плитку до конца.</p>`;
  }

  const STR = ["src", "k"], KEEP = ["sp", "ld"];
  root.addEventListener("toggle", e => { if (e.target.matches(".opt")) { st.o = e.target.open ? 1 : 0; store("gather", st); } }, true);
  root.oninput = e => {
    const t = e.target;
    if (t.dataset.need) { const v = parseAmount(t.value); if (isNaN(v)) return; const k = t.dataset.need; res.need[k] = v ? String((parseAmount(res.have[k]) || 0) + v) : ""; store("res", Object.assign(store("res") || {}, { need: res.need, have: res.have })); }
    else if (t.tagName === "INPUT" && t.dataset.g) st[t.dataset.g] = KEEP.includes(t.dataset.g) && t.value === "" ? "" : Math.max(0, +t.value || 0);
    else return;
    clearTimeout(root._t); root._t = setTimeout(out, 150);
  };
  root.onchange = e => { const t = e.target; if (t.tagName !== "SELECT") return; st[t.dataset.g] = STR.includes(t.dataset.g) ? t.value : +t.value; if (["t", "lv", "k", "src"].includes(t.dataset.g)) inputs(); out(); };
  root.onclick = e => { const g = e.target.closest("[data-ggo]"); if (g) searchCalc(g.dataset.ggo); };
  inputs(); out();
};
