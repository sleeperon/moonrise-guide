/* «Что брать в магазинах»: товары за игровую валюту по выгоде. Ценность товара — сколько он стоит в алмазах со скидкой
   (data/shops.json, shop_data.py), выгода — ценность на одну монету. Второй режим — где продаётся нужный предмет.
   Товаров за реальные деньги здесь нет. Настройки — gaider.shop. */
"use strict";

CALC_TABS.push(["shop", "Магазины", "gem", "Что выгодно брать за монеты и алмазы", undefined, "Алмазы"]);

const SHOP_CUR = { 6: ["Алмазы", "Алмазы"], 14: ["Очки Альянса", "Подарок Альянса"], 15: ["Очки Найма", "Таверна"], 16: ["Кровавая Яшма", "Кровавая Яшма"] };
const SHOP_CAT = { "": "всё подряд", hero: "герои", gear: "снаряжение и камни", grow: "развитие", speed: "ускорения", res: "ресурсы", war: "война и купола" };
const SHOP_GROUP = { mode: "Режимы и альянс", gem: "За алмазы", event: "Магазины событий" };
// без цены в алмазах, но нужны почти всем: показываем выше остальных «без оценки»
const SHOP_PLUS = /Модификатор|Очк\w* Способностей|Способностей|Самоцвет \(|Самоцвет (Пехоты|Стрелка|Наездника)|Ультрасамоцвет \(|Камень Усиления|Наследия|Реликвий|A-класса|S-класса/;

const SHOP = {
  cur(s) { const c = s.cur; return c.r ? { n: SHOP_CUR[c.r][0], img: cls => tImg(SHOP_CUR[c.r][1], cls) || icon("gem") } : { n: c.n, img: cls => gimg("item", c.i, cls) || icon("star") }; },
  // товары магазина с выгодой q, лучшие первыми; повторы одного товара (этажи Башни) остаются отдельными строками
  rows(s, cat) {
    const I = DATA.shops.items;
    return s.goods.map(([id, n, p, lim, ref, cond]) => {
      const [name, c, w] = I[id];
      return { id, n, p, lim, ref, cond: cond || [], name, c, w: w * n, q: w * n / p, low: /^50630\d$|^506310$/.test(String(id)) };
    }).filter(x => !cat || x.c === cat).sort((a, b) => (a.low ? 1 : 0) - (b.low ? 1 : 0) || b.q - a.q);
  },
  // чего не хватает, чтобы товар открылся: уровень Дворца и VIP сравниваем с городом игрока
  lock(x) {
    const castle = Math.max(0, ...(PLAN.city()[CASTLE] || [0])), vip = vipLv();
    for (const [c, v] of x.cond) {
      if (c === 1) return { t: `Дворец ${v}`, no: castle > 0 && castle < v };
      if (c === 5) return { t: `VIP ${v}`, no: vip > 0 && vip < v };
      if (c === 4) return { t: `этаж ${v}`, no: false };
      return { t: "есть условие", no: false };
    }
    return null;
  },
  // что купить на n монет: от самого выгодного, в пределах лимитов
  buy(rows, n) {
    const out = [];
    let left = n;
    for (const x of rows) {
      const l = this.lock(x);
      if (!x.q || x.low || (l && l.no)) continue;
      const k = Math.min(x.lim < 0 ? 1e9 : x.lim, Math.floor(left / x.p));
      if (k > 0) { out.push({ x, k }); left -= k * x.p; }
      if (left <= 0) break;
    }
    return { out, left };
  },
};

const shopLim = x => x.lim < 0 ? "без лимита" : `${fmt(x.lim)} шт.${x.ref === 2 ? " в неделю" : x.ref === 1 ? ", обновляется" : ""}`;

CALC_VIEWS.shop = function shopView(body) {
  if (!DATA.shops) { body.innerHTML = `<p class="hint">Данные о магазинах не загрузились — обновите страницу.</p>`; return; }
  const st = Object.assign({ id: "trial", cat: "", n: {}, mode: "shop", item: "" }, store("shop") || {}), L = DATA.shops.shops, I = DATA.shops.items;
  if (!L.some(s => s.id === st.id)) st.id = "trial";
  if (!st.n || typeof st.n !== "object") st.n = {};
  const ho = CALC.handoff && CALC.handoff.shop;
  if (ho) { Object.assign(st, { mode: "shop" }, ho); }
  const opts = Object.keys(SHOP_GROUP).map(g => `<optgroup label="${SHOP_GROUP[g]}">${sqOpts(L.filter(s => s.g === g).map(s => [s.id, s.n]), st.id)}</optgroup>`).join("");
  // предметы, у которых есть смысл искать место покупки
  const its = Object.entries(I).filter(([, v]) => v[1] !== "look" && v[1] !== "other").map(([id, v]) => [id, v[0], v[1]]).sort((a, b) => a[1].localeCompare(b[1], "ru", { numeric: true }));
  const itOpts = Object.entries(SHOP_CAT).filter(([k]) => k).map(([k, n]) => `<optgroup label="${n}">${sqOpts(its.filter(x => x[2] === k).map(x => [x[0], x[1]]), st.item)}</optgroup>`).join("");

  body.innerHTML = `<div id="shRoot"><div class="grid2">
    <div class="card stack">
      <h2>${icon("gem")}Магазин</h2>
      <label class="fl">Что ищем<select data-sh="mode">${sqOpts([["shop", "что брать в магазине"], ["item", "где купить предмет"]], st.mode)}</select></label>
      <div id="shIn" class="stack"></div>
    </div>
    <div class="card stack" id="shOut"></div></div></div>`;
  const root = $("#shRoot");
  let all = false;

  const verdict = (q, top) => q >= top * .55 ? ["ok", "берите первым"] : q >= top * .2 ? ["mid", "потом"] : ["bad", "невыгодно"];
  const line = (x, cur, right, cls, sub) => `<div class="sh-i ${cls || ""}"><span class="sh-im">${gimg("item", x.id) || icon("gem")}</span>
    <span class="sh-t"><b>${esc(x.name)}${x.n > 1 ? ` ×${fmt(x.n)}` : ""}</b><small>${sub}</small></span>
    <span class="sh-p">${cur.img("ch")}${fmtShort(x.p)}</span>${right}</div>`;
  const subOf = x => { const l = SHOP.lock(x); return `${shopLim(x)}${l ? ` · <span class="${l.no ? "sh-no" : ""}">${l.t}</span>` : ""}`; };

  function shop() {
    const s = L.find(x => x.id === st.id), cur = SHOP.cur(s), rows = SHOP.rows(s, st.cat), gem = s.cur.r === 6;
    const cats = [...new Set(s.goods.map(g => I[g[0]][1]))].filter(c => SHOP_CAT[c]);
    if (st.cat && !cats.includes(st.cat)) { st.cat = ""; return shop(); }
    const n = Math.max(0, Math.floor(+st.n[s.id] || 0));
    $("#shIn").innerHTML = `<label class="fl">Магазин<select data-sh="id">${opts}</select></label>
      ${cats.length > 1 ? `<label class="fl">Что нужно<select data-sh="cat">${sqOpts([["", SHOP_CAT[""]], ...cats.map(c => [c, SHOP_CAT[c]])], st.cat)}</select></label>` : ""}
      <label class="fl"><span class="u">${cur.img("ch")}У меня сейчас: ${esc(cur.n)}</span><input type="number" inputmode="numeric" min="0" data-sh="n" value="${n || ""}" placeholder="0"></label>
      ${BAG.cur(s) ? bagNote() : ""}
      ${s.src ? `<p class="hint ih">${icon("info")}<span>Откуда валюта: ${esc(s.src)}.</span></p>` : ""}
      ${s.guide ? `<div class="row"><button type="button" class="btn ghost s" data-shg="${esc(s.guide)}">${icon("book")}Гайд «${esc(s.guide)}»</button></div>` : ""}`;

    const rated = rows.filter(x => x.q > 0 && !x.low && x.c !== "look"), low = rows.filter(x => x.q > 0 && x.low), free = rows.filter(x => !x.q && x.c !== "look"), look = rows.filter(x => x.c === "look");
    const top = rated.length ? rated[0].q : 1, cap = all ? 999 : 10;
    const right = x => {
      if (gem) {
        const c = DATA.shops.cheap[x.id], here = x.p / x.n, best = c && c[0] < here * .97;
        return `<em class="${best ? "bad" : "ok"}">${best ? `дешевле: ${esc(c[1])}, ${fmtShort(Math.round(c[0] * x.n))}` : DATA.shops.full[x.id] && here < DATA.shops.full[x.id] * .97 ? `−${Math.round((1 - here / DATA.shops.full[x.id]) * 100)}%` : "лучшая цена"}</em>`;
      }
      const [k, w] = verdict(x.q, top);
      return `<em class="${k}">${w}</em>`;
    };
    const bar = x => gem ? "" : `<span class="sq-sb"><i style="width:${Math.max(3, x.q / top * 100).toFixed(0)}%"></i></span>`;
    let h = "";
    if (n) {
      const b = SHOP.buy(gem ? [] : rated, n);
      h += gem ? "" : b.out.length ? `<div class="sh-buy"><h3>${cur.img("ch")}На ${fmt(n)} купите</h3>${b.out.slice(0, 6).map(({ x, k }) => `<div class="sh-b">${gimg("item", x.id) || icon("gem")}<b>${esc(x.name)}${x.n > 1 ? ` ×${fmt(x.n)}` : ""}</b><em>${fmt(k)} шт.</em><small>${fmt(k * x.p)}</small></div>`).join("")}
        <p class="hint">Останется ${fmt(b.left)}. Лимиты учтены${st.cat ? "" : "; нужно что-то одно — выберите выше"}.</p></div>` : `<p class="hint">На ${fmt(n)} здесь ничего не купить.</p>`;
    }
    const listRows = gem ? [...rated].sort((a, b) => { const d = x => { const f = DATA.shops.full[x.id]; return f ? x.p / x.n / f : 1; }; return d(a) - d(b); }) : rated;
    h += listRows.length ? `<div class="sh-l">${listRows.slice(0, cap).map(x => line(x, cur, right(x) + bar(x), "", `${subOf(x)}${gem ? "" : ` · ≈ ${fmtShort(Math.round(x.w))} алм.`}`)).join("")}</div>` : "";
    if (listRows.length > cap) h += `<button type="button" class="btn ghost s" data-sha>Показать ещё ${listRows.length - cap}</button>`;
    if (low.length) h += `<details class="sh-d"><summary>${icon("warn")}Фрагменты героев ★3 — только на старте (${low.length})</summary><div class="sh-l">${low.map(x => line(x, cur, "", "", subOf(x))).join("")}</div></details>`;
    if (free.length) {
      const f = [...free].sort((a, b) => SHOP_PLUS.test(b.name) - SHOP_PLUS.test(a.name) || a.p - b.p), plus = f.filter(x => SHOP_PLUS.test(x.name)).length;
      h += `<details class="sh-d" ${!rated.length || plus ? "open" : ""}><summary>${icon("star")}За алмазы не продаются — берите, если нужны отряду (${f.length})</summary><div class="sh-l">${f.slice(0, all ? 999 : 12).map(x => line(x, cur, "", "", subOf(x))).join("")}</div>${f.length > 12 && !all ? `<button type="button" class="btn ghost s" data-sha>Показать все</button>` : ""}</details>`;
    }
    if (look.length) h += `<p class="hint">Ещё ${look.length} ${plural(look.length, "облик или рамка", "облика и рамки", "обликов и рамок")} — на любителя.</p>`;
    $("#shOut").innerHTML = `<div class="ohead"><div class="otile">${cur.img()}</div><div><h2>${esc(s.n)}</h2><div class="olv"><span class="mutedc">${esc(cur.n)}</span></div></div></div>${h || `<p class="hint">Здесь только облики.</p>`}
      <p class="hint">${gem ? "Сравниваем с ценой того же товара в других магазинах за алмазы." : "Выгода — сколько алмазов стоил бы товар со скидкой на одну монету. Час ускорения считаем за 50 алмазов."} Лимиты и цены — из таблиц игры 1.141.1.</p>`;
  }

  function item() {
    if (!I[st.item]) st.item = (its.find(x => x[1] === "Карта выбора Героя (★5)") || its[0])[0];
    $("#shIn").innerHTML = `<label class="fl">Предмет<span class="sq-sel">${gimg("item", st.item) || icon("gem")}<select data-sh="item">${itOpts}</select></span></label>`;
    const sel = $('#shIn [data-sh="item"]'); sel.value = st.item;
    const [name, , w] = I[st.item], found = [];
    L.forEach(s => s.goods.forEach(g => { if (String(g[0]) === String(st.item)) { const r = SHOP.rows(s, ""), x = r.find(y => y.id === g[0] && y.p === g[2] && y.n === g[1]), rt = r.filter(y => y.q > 0 && !y.low); found.push({ s, x, top: rt.length ? rt[0].q : 0 }); } }));
    // одинаковые строки одного магазина (этажи Башни) складываем
    const merged = [];
    found.forEach(f => { const m = merged.find(y => y.s === f.s && y.x.p === f.x.p && y.x.n === f.x.n); if (m) m.k++; else merged.push(Object.assign({ k: 1 }, f)); });
    const ord = { mode: 0, gem: 1, event: 2 };
    merged.sort((a, b) => ord[a.s.g] - ord[b.s.g] || b.x.q / (b.top || 1) - a.x.q / (a.top || 1));
    $("#shOut").innerHTML = `<div class="ohead"><div class="otile">${gimg("item", st.item) || icon("gem")}</div><div><h2>${esc(name)}</h2><div class="olv"><span class="mutedc">${w ? `≈ ${fmtShort(w < 10 ? +trim(w) : Math.round(w))} алмазов` : "за алмазы не продаётся"}</span></div></div></div>
      ${Object.keys(SHOP_GROUP).map(g => { const m = merged.filter(f => f.s.g === g); return m.length ? `<h3 class="sh-h">${SHOP_GROUP[g]}</h3><div class="sh-l">${m.map(f => { const c = SHOP.cur(f.s), v = f.x.q && f.s.cur.r !== 6 ? verdict(f.x.q, f.top) : null;
        return `<button type="button" class="sh-i" data-shs="${f.s.id}"><span class="sh-im">${c.img()}</span><span class="sh-t"><b>${esc(f.s.n)}</b><small>${f.x.n > 1 ? `${fmt(f.x.n)} шт. · ` : ""}${f.k > 1 ? `${f.k} раз · ` : ""}${subOf(f.x)}</small></span><span class="sh-p">${c.img("ch")}${fmtShort(f.x.p)}</span>${v ? `<em class="${v[0]}">${v[1]}</em>` : "<em></em>"}</button>`; }).join("")}</div>` : ""; }).join("")}`;
  }

  function draw() { store("shop", st); if (st.mode === "item") item(); else shop(); }
  root.onchange = e => {
    const k = e.target.dataset.sh, v = e.target.value;
    if (!k) return;
    if (k === "n") st.n[st.id] = Math.max(0, Math.floor(+v || 0));
    else { st[k] = v; if (k === "id") all = false; }
    draw();
  };
  root.onclick = e => {
    const g = e.target.closest("[data-shg]"), s = e.target.closest("[data-shs]");
    if (e.target.closest("[data-sha]")) { all = true; draw(); }
    else if (g) gotoGuide(g.dataset.shg);
    else if (s) { st.id = s.dataset.shs; st.mode = "shop"; st.cat = ""; all = false; $('[data-sh="mode"]', root).value = "shop"; draw(); }
  };
  draw();
};
