/* «Непонятно?» внизу каждой страницы: игрок пишет, что не так, сайт собирает сообщение с названием страницы
   и ссылкой на неё. Ничего никуда не отправляется: текст копируют в чат клана или делятся им с телефона. */
"use strict";

const ASK = {
  WHAT: ["Не понял, что вписывать", "Не понял ответ", "Числа не сходятся с игрой", "Мелко или неудобно"],
  // «Расчёты → План недели», «Гайды → Духи Зверей»
  place() {
    const s = $("main > section:not([hidden])"), h = s && [...s.querySelectorAll("h1")].find(x => x.getClientRects().length);
    const one = h ? h.textContent.replace(/\u00ad/g, "").replace(/\s+/g, " ").trim() : document.title;
    const m = $(".nav a[aria-current]"), top = m ? m.textContent.trim() : "";
    return top && top !== one ? `${top} → ${one}` : one;
  },
  url() { let h = location.hash; try { h = decodeURIComponent(h).replace(/\s/g, "%20"); } catch (e) { /* как есть */ } return location.origin + location.pathname + h; },
  text() {
    const own = $("#askT").value.trim(), pick = $$("#askBox [aria-pressed=true]").map(b => b.textContent);
    return `Гайдер, страница «${this.place()}»: ${[pick.join(", "), own].filter(Boolean).join(". ") || "непонятно"}\n${this.url()}`;
  },
  draw(open) {
    const box = $("#askBox");
    box.innerHTML = open ? `<section class="card ask"><h2>Что непонятно?</h2>
        <p class="hint">Страница «${esc(this.place())}» подставится сама.</p>
        <div class="ask-c">${this.WHAT.map(w => `<button type="button" class="chipb" aria-pressed="false">${w}</button>`).join("")}</div>
        <textarea id="askT" rows="3" maxlength="600" placeholder="Своими словами, если хотите"></textarea>
        <div class="row"><button type="button" class="btn" data-ask="copy">Скопировать для чата</button>
          ${navigator.share ? `<button type="button" class="btn ghost" data-ask="share">Поделиться</button>` : ""}
          <button type="button" class="btn ghost" data-ask="no">Закрыть</button></div>
        <p class="hint">Вставьте сообщение в чат клана — так видно, что на сайте стоит упростить.</p></section>`
      : `<button type="button" class="ask-b" data-ask="open">${icon("bulb")}Непонятно? Напишите</button>`;
  },
  init() {
    const box = $("#askBox");
    if (!box) return;
    this.draw();
    box.onclick = e => {
      const c = e.target.closest(".chipb"), b = e.target.closest("[data-ask]");
      if (c) return c.setAttribute("aria-pressed", c.getAttribute("aria-pressed") !== "true");
      if (!b) return;
      const t = b.dataset.ask, done = () => { this.draw(); SHARE.toast("Скопировано — вставьте в чат клана"); };
      if (t === "open") { this.draw(true); $("#askBox").scrollIntoView({ block: "nearest", behavior: "smooth" }); }
      else if (t === "no") this.draw();
      else if (t === "copy") { const s = this.text(); navigator.clipboard.writeText(s).then(done, () => prompt("Скопируйте сообщение:", s)); }
      else navigator.share({ text: this.text() }).then(() => this.draw(), () => {});
    };
    window.addEventListener("hashchange", () => this.draw());
  },
};
document.addEventListener("DOMContentLoaded", () => ASK.init());
