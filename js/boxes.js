/* «Что внутри сундуков»: содержимое, шансы, средняя ценность и что выбирать.
   Данные — data/boxes.json (boxes_data.py), файл грузится, только когда вкладку открыли. Ценность — та же оценка в алмазах,
   что на странице «Что брать в магазинах». Настройки — gaider.boxes: {g: группа, id, n: сколько сундуков}. */
"use strict";

CALC_TABS.push(["boxes", "Сундуки", "gem", "Что внутри и какие шансы", undefined, "Карта выбора Героя (5★)"]);

const BOX_TIP = {
  hero: "Берите фрагменты героя, которого уже качаете: недособранный герой не усиливает.",
  gear: "Берите материал под свой основной род войск и ту часть, что отстаёт.",
  speed: "Ускоритель нужного вида выгоден под своё событие. Не уверены — берите общий.",
  res: "Берите то, чего не хватает на ближайшую стройку. Топливо и Сталь добывать дольше всего.",
};

CALC_VIEWS.boxes = body => {
  if (!DATA.boxes) {
    body.innerHTML = `<div class="card"><h2>Что внутри сундуков</h2><p class="hint">Открываю сундуки…</p></div>`;
    fetch("data/boxes.json").then(r => (r.ok ? r.json() : Promise.reject())).then(d => { DATA.boxes = d; if (CALC.tab === "boxes") CALC_VIEWS.boxes(body); })
      .catch(() => { const h = $(".hint", body); if (h) h.textContent = "Данные не загрузились — обновите страницу."; });
    return;
  }
  const D = DATA.boxes, ho = CALC.handoff && CALC.handoff.boxes, st = Object.assign({ g: "hero", id: 0, n: 10 }, store("boxes") || {}, ho || {});
  const by = new Map(D.boxes.map(b => [b.id, b]));
  if (ho && by.get(+st.id)) st.g = by.get(+st.id).g;
  const V = (i, n) => (D.items[i] ? D.items[i][1] : 0) * n, nm = i => (D.items[i] ? D.items[i][0] : String(i));
  const pic = i => gimg("item", i, "") || icon("gem"), pct = p => (p >= 10 ? `${Math.round(p)}%` : p >= 1 ? `${trim(Math.round(p * 10) / 10)}%` : p >= .01 ? `${trim(p)}%` : "меньше 0,01%");
  const inG = () => D.boxes.filter(b => b.g === st.g);

  body.innerHTML = `<div id="bxRoot"><div class="grid2"><div class="card stack" id="bxIn"></div><div class="card stack" id="bxOut"></div></div><section class="card stack" id="bxAll"></section></div>`;
  const root = $("#bxRoot");
  fold($("#bxAll"), "Сравнить похожие сундуки", "от самых ценных");

  function inputs() {
    const L = inG(); if (!L.some(b => b.id === +st.id)) st.id = (L[0] || {}).id;
    const c = L.filter(b => b.k === "c"), r = L.filter(b => b.k === "r"), o = b => [b.id, b.n], grp = (t, X) => (X.length ? `<optgroup label="${t}">${sqOpts(X.map(o), +st.id)}</optgroup>` : "");
    $("#bxIn").innerHTML = `<h2>${icon("gem")}Сундук</h2>
      <label class="fl">Что внутри<select data-b="g">${sqOpts(D.groups.filter(([k]) => D.boxes.some(b => b.g === k)), st.g)}</select></label>
      <label class="fl">Какой сундук<select data-b="id">${grp("С выбором", c)}${grp("Случайная награда", r)}</select></label>
      <label class="fl">Сколько штук<input type="number" inputmode="numeric" min="1" max="100000" data-b="n" value="${+st.n || 1}"></label>
      <p class="hint">Название — как в рюкзаке. Призов за крупные пополнения и сундуков с украшениями здесь нет.</p>`;
  }
  const row = (i, n, p, extra) => `<div class="wk-r bx-r"><span class="sci">${pic(i)}</span><b>${D.boxes.some(b => b.id === i) ? `<button type="button" class="lnk" data-bx="${i}">${esc(nm(i))}</button>` : esc(nm(i))}${n > 1 ? ` ×${fmt(n)}` : ""}${extra ? `<small>${extra}</small>` : ""}</b><em>${p}</em></div>`;

  function out() {
    store("boxes", { g: st.g, id: st.id, n: st.n });
    const b = by.get(+st.id); if (!b) return;
    const N = Math.max(1, +st.n || 1), val = (i, n) => { const v = V(i, n); return v ? `≈ ${fmt(v < 10 ? Math.round(v * 10) / 10 : Math.round(v))} Алмазов` : ""; };
    let h = `<div class="ohead"><div class="otile">${gimg("item", b.id, "") || tImg("Алмазный Ящик") || icon("gem")}</div><div><h2>${esc(b.n)}</h2><div class="olv"><span class="tag">${b.k === "c" ? "выбираете сами" : "случайная награда"}</span></div></div></div>`;
    if (b.k === "c") {
      const top = V(...b.i[0]), eq = b.i.every(x => Math.abs(V(...x) - top) < top * .05);
      h += `<div class="stats">${stat("Ценность", `≈ ${fmt(Math.round(b.v))}`, "Алмазов за штуку", "big", "gem", "c-gold")}${N > 1 ? stat(`За ${fmt(N)} шт.`, `≈ ${fmtShort(b.v * N)}`, "Алмазов", "", "star", "c-accent") : ""}</div>
        <div class="tw-c"><h3>Что можно выбрать</h3>${b.i.map(([i, n], j) => row(i, n, !eq && j === 0 ? `<span class="okc">дороже всех</span>` : "", val(i, n))).join("")}</div>
        ${BOX_TIP[b.g] ? `<p class="sq-tip">${icon("bulb")}<span>${eq ? "По цене всё одинаково. " : ""}${BOX_TIP[b.g]}</span></p>` : ""}`;
    } else {
      // главный приз — самая ценная строка; шанс увидеть его хотя бы раз за N сундуков
      const all = b.d.flatMap(([t, L]) => L.map(x => [x[0], x[1], x[2], t])), best = all.reduce((a, x) => (V(x[0], x[1]) > V(a[0], a[1]) ? x : a)), top = V(best[0], best[1]);
      // равные по цене призы (фрагменты разных героев) считаем вместе
      const same = b.d.find(([, L]) => L.some(x => x[0] === best[0] && x[1] === best[1] && x[2] === best[2]))[1].filter(x => V(x[0], x[1]) === top), p = Math.min(100, same.reduce((a, x) => a + x[2], 0));
      const any = 1 - (1 - p / 100) ** (N * best[3]), need = p < 100 ? Math.ceil(Math.log(.5) / Math.log(1 - p / 100) / best[3]) : 1;
      h += `<div class="stats">${stat("В среднем", `≈ ${fmt(Math.round(b.v))}`, "Алмазов за сундук", "big", "gem", "c-gold")}${stat(`За ${fmt(N)} шт.`, `≈ ${fmtShort(b.v * N)}`, "Алмазов", "", "star", "c-accent")}</div>
        <p class="sq-tip">${icon("star")}<span>Главный приз — ${esc(nm(best[0]))}${best[1] > 1 ? ` ×${fmt(best[1])}` : ""}${same.length > 1 ? ` или ещё ${same.length - 1} ${plural(same.length - 1, "равный", "равных", "равных")} по цене` : ""}: шанс ${pct(p)}. За ${fmt(N)} ${plural(N, "сундук", "сундука", "сундуков")} хотя бы один выпадет с шансом <b>${pct(any * 100)}</b>${need > 1 ? `, а на 50% нужно ${fmt(need)}` : ""}.</span></p>
        ${b.t ? `<p class="sq-tip">${icon("check")}<span>${esc(b.t)}</span></p>` : ""}
        ${b.i.length ? `<div class="tw-c"><h3>Всегда внутри</h3>${b.i.map(([i, n]) => row(i, n, "", val(i, n))).join("")}</div>` : ""}
        ${b.d.map(([t, L], j) => `<div class="tw-c"><h3>${b.d.length > 1 ? `Награда ${j + 1}` : "Может выпасть"}<small>${t > 1 ? `${t} ${plural(t, "предмет", "предмета", "предметов")} за раз` : "один предмет"}</small></h3>${L.map(([i, n, p]) => row(i, n, pct(p), val(i, n))).join("")}</div>`).join("")}`;
    }
    $("#bxOut").innerHTML = h + `<p class="hint">Содержимое и шансы — из таблиц игры. Ценность — оценка по ценам в магазинах за Алмазы.</p>`;
    const L = inG().slice().sort((a, x) => x.v - a.v), max = L.length ? L[0].v : 1, name = (D.groups.find(g => g[0] === st.g) || [])[1];
    $("#bxAll").innerHTML = `<h2>${icon("scales")}${esc(name)}: что ценнее</h2><div class="al-g">${L.map(x => `<button type="button" class="al-c ${x.id === b.id ? "on" : ""}" data-bx="${x.id}"><span class="tw-im">${gimg("item", x.id, "") || icon("gem")}</span><span class="tw-n"><b>${esc(x.n)}</b><small>≈ ${fmtShort(x.v)} Алмазов${x.k === "r" ? " в среднем" : ""}</small><span class="sq-sb"><i style="width:${Math.max(2, x.v / max * 100).toFixed(0)}%"></i></span></span></button>`).join("")}</div>`;
  }

  root.oninput = e => { if (e.target.dataset.b === "n") { st.n = Math.max(1, Math.min(1e5, +e.target.value || 1)); clearTimeout(root._t); root._t = setTimeout(out, 150); } };
  root.onchange = e => { const t = e.target; if (t.tagName !== "SELECT") return; if (t.dataset.b === "g") { st.g = t.value; st.id = 0; } else st.id = +t.value; inputs(); out(); };
  root.onclick = e => { const x = e.target.closest("[data-bx]"); if (!x) return; st.id = +x.dataset.bx; st.g = by.get(st.id).g; inputs(); out(); $("#bxOut").scrollIntoView({ behavior: "smooth", block: "nearest" }); };
  inputs(); out();
};
