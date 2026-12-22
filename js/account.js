/* «Мой аккаунт»: всё, что сайт помнит об игроке, в одном окне — возраст сервера, VIP, Сумеречный Дворец,
   что указано в калькуляторах, обмен городом, резервная копия всех настроек и сброс. Хранится только в браузере. */
"use strict";

const ACC_PREFIX = "gaider.";

function accKeys() { return Object.keys(localStorage).filter(k => k.startsWith(ACC_PREFIX)); }

// что указано в калькуляторах: [[иконка, подпись, значение, куда вести]]
const ACC_PIC = { bag: "chest", talent: "heroes", squad: "march", castle: "castle", flask: "research", hammer: "build", scales: "scales" };
function accSummary() {
  const city = PLAN.city(), tl = store("techLv") || {}, plan = store("bplan") || [];
  const bb = store("buildBonus"), tb = store("techBonus");
  const tal = store("talent") || {};
  const heroesTal = Object.values(tal.by || {}).filter(x => Object.keys(x.cur || {}).length).length;
  const bonusSet = o => o && ((+o.total || 0) || Object.keys(o.src || {}).length || Object.keys(o.gear || {}).length);
  const bag = BAG.count();
  return [
    ["gem", "Мой запас", bag ? `${bag} ${plural(bag, "вид", "вида", "видов")}` : "не вписан", "bag"],
    ["castle", "Мой город", Object.keys(city).length ? `${Object.keys(city).length} ${plural(Object.keys(city).length, "здание", "здания", "зданий")}` : "не указан", "build"],
    ["flask", "Мои исследования", Object.keys(tl).length ? `${Object.keys(tl).length} ${plural(Object.keys(tl).length, "технология", "технологии", "технологий")}` : "не указаны", "tech"],
    ["hammer", "План стройки", plan.length ? `${plan.length} ${plural(plan.length, "цель", "цели", "целей")}` : "пуст", "build"],
    ["scales", "Бонусы стройки", bonusSet(bb) ? "заданы" : "не заданы", "build"],
    ["scales", "Бонусы исследований", bonusSet(tb) ? "заданы" : "не заданы", "tech"],
    ["crown", "Способности героев", heroesTal ? `${heroesTal} ${plural(heroesTal, "герой", "героя", "героев")}` : "не отмечены", "talent"],
    ["swords", "Мой отряд", store("squad") ? `${esc(store("squad").n || "свой")}${(store("squads") || []).length ? `, сохранено ${(store("squads") || []).length}` : ""}` : "не собран", "squad"],
  ];
}

function accRefresh() {
  // другие разделы читают настройки при отрисовке: перерисовать открытые
  if (PAGES.calc && PAGES.calc.inited) CALC.render();
  if (PAGES.home && PAGES.home.inited) HOME.draw();
  if (PAGES.events && PAGES.events.inited && typeof drawEvents === "function") {
    const i = $("#serverAge");
    if (i) i.value = serverAge(Date.now());
    drawEvents();
  }
}

function accDraw() {
  const body = $("#accBody");
  if (!DATA.meta) { body.innerHTML = `<p class="hint">Загружаю данные…</p>`; return; }
  const castle = Math.max(0, ...(PLAN.city()[CASTLE] || [0]));
  const castleMax = PLAN.maxLv(PLAN.B()[CASTLE]);
  const fixedAge = typeof SERVER !== "undefined" && SERVER.opened;
  body.innerHTML = `
    <div class="acc-fields">
      <label class="acc-f"><span>${icon("calendar")}Возраст сервера, дней</span>
        <input type="number" id="accAge" min="0" max="5000" inputmode="numeric" value="${esc(serverAge(Date.now()))}" ${fixedAge ? "disabled" : ""}>
        <small>От него зависят события и их очки</small></label>
      <label class="acc-f"><span>${icon("crown")}VIP</span>
        <select id="accVip">${vipOptions(vipLv())}</select>
        <small>Бесплатное ускорение стройки и добыча</small></label>
      <label class="acc-f"><span>${gimg("bld", CASTLE, "ch") || icon("castle")}Сумеречный Дворец</span>
        <select id="accCastle"><option value="">не указан</option>${Array.from({ length: castleMax }, (_, i) => i + 1).map(l =>
          `<option value="${l}" ${l === castle ? "selected" : ""}>${esc(lvName(CASTLE, l))}</option>`).join("")}</select>
        <small>Остальные здания — в «Моём городе»</small></label>
    </div>
    <h4 class="acc-h">Что я уже указал</h4>
    <div class="acc-sum">${accSummary().map(([ic, n, v, tab]) => `<button type="button" class="acc-s" data-acc-go="${tab}">
      ${pic(ACC_PIC[tab] || ACC_PIC[ic]) || icon(ic)}<span><b>${esc(n)}</b><small>${esc(v)}</small></span>${icon("arrow")}</button>`).join("")}</div>
    ${typeof PWA !== "undefined" ? `<h4 class="acc-h">Приложение на телефоне</h4>${PWA.html()}` : ""}
    <h4 class="acc-h">Перенести и сохранить</h4>
    <div class="acc-act">
      <button type="button" class="btn ghost s" data-acc="share" title="Ссылка с уровнями зданий, исследованиями, планом, VIP и бонусами — для соклановца или второго устройства">${icon("spark")}Поделиться городом</button>
      <button type="button" class="btn ghost s" data-acc="load">${icon("down")}Загрузить город по ссылке</button>
      <button type="button" class="btn ghost s" data-acc="save" title="Файл со всеми настройками сайта: город, исследования, планы, запасы в калькуляторах">${icon("down")}Скачать копию всех настроек</button>
      <label class="btn ghost s acc-file">${icon("back")}Восстановить из файла<input type="file" accept=".json,application/json" id="accFile" hidden></label>
      <button type="button" class="btn ghost s acc-reset" data-acc="reset">${icon("warn")}Сбросить всё</button>
    </div>
    <p class="hint">Всё хранится только в этом браузере: на сайт и в клан ничего не отправляется. На другом устройстве настройки свои — перенесите их ссылкой или файлом.</p>`;
}

function accOpen() {
  let box = $("#acc");
  if (!box) {
    box = document.createElement("div");
    box.id = "acc";
    box.className = "srch acc";
    box.innerHTML = `<div class="srch-panel acc-panel" role="dialog" aria-label="Мой аккаунт">
      <div class="srch-bar">${icon("castle")}<b class="acc-title">Мой аккаунт</b>
        <button type="button" class="srch-x" id="accX" aria-label="Закрыть">✕</button></div>
      <div class="srch-res acc-body" id="accBody"></div></div>`;
    document.body.appendChild(box);
    const close = () => { box.hidden = true; document.body.classList.remove("srch-on"); };
    box._close = close;
    $("#accX").onclick = close;
    box.addEventListener("click", e => { if (e.target === box) close(); });
    const body = $("#accBody");
    body.addEventListener("change", e => {
      const t = e.target;
      if (t.id === "accAge") { const v = parseInt(t.value, 10); if (!isNaN(v) && v >= 0) store("serverAge", v); }
      else if (t.id === "accVip") store("vip", t.value === "" ? null : +t.value);
      else if (t.id === "accCastle") PLAN.setCity(CASTLE, t.value === "" ? null : +t.value);
      else if (t.id === "accFile" && t.files[0]) { accRestore(t.files[0]); return; }
      else return;
      accRefresh();
      accDraw();
    });
    body.addEventListener("click", async e => {
      const go = e.target.closest("[data-acc-go]");
      if (go) { close(); if (go.dataset.accGo === "squad") searchGoPage("squad"); else searchCalc(go.dataset.accGo); return; }
      const a = e.target.closest("[data-acc]");
      if (!a) return;
      const what = a.dataset.acc;
      if (what === "share" || what === "load") { await SHARE.action(what); accDraw(); }
      else if (what === "save") accBackup();
      else if (what === "install") { await PWA.install(); accDraw(); }
      else if (what === "reset") {
        if (!confirm("Сбросить все настройки сайта в этом браузере: город, исследования, планы, запасы и бонусы?\n\nВернуть их можно только из скачанной копии.")) return;
        accKeys().forEach(k => localStorage.removeItem(k));
        location.reload();
      }
    });
  }
  box.hidden = false;
  document.body.classList.add("srch-on");
  accDraw();
}

// резервная копия: все gaider.* одним JSON-файлом
function accBackup() {
  const o = { site: "gaider-moonrise", v: 1, saved: new Date().toISOString(), data: {} };
  accKeys().forEach(k => { o.data[k.slice(ACC_PREFIX.length)] = localStorage.getItem(k); });
  const url = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `gaider-nastroyki-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  SHARE.toast("Файл с настройками скачан");
}
async function accRestore(file) {
  let o;
  try { o = JSON.parse(await file.text()); } catch (e) { alert("Это не файл настроек сайта."); return; }
  if (!o || o.site !== "gaider-moonrise" || !o.data || typeof o.data !== "object") { alert("Это не файл настроек сайта."); return; }
  const keys = Object.keys(o.data).filter(k => /^[\w.-]+$/.test(k) && typeof o.data[k] === "string");
  if (!confirm(`Восстановить настройки из файла от ${new Date(o.saved).toLocaleDateString("ru-RU")}?\nЗаписей: ${keys.length}. Нынешние настройки заменятся.`)) return;
  accKeys().forEach(k => localStorage.removeItem(k));
  keys.forEach(k => localStorage.setItem(ACC_PREFIX + k, o.data[k]));
  location.reload();
}

document.addEventListener("keydown", e => {
  const box = $("#acc");
  if (e.key === "Escape" && box && !box.hidden) box._close();
});
document.addEventListener("DOMContentLoaded", () => {
  const wrap = $(".top .wrap");
  if (!wrap || $("#accBtn")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.id = "accBtn";
  b.className = "srch-btn acc-btn";
  b.title = "Мой аккаунт: возраст сервера, VIP, Дворец, перенос настроек";
  b.setAttribute("aria-label", "Мой аккаунт");
  b.innerHTML = icon("castle") + "<span>Аккаунт</span>";
  b.onclick = accOpen;
  wrap.appendChild(b);
});
