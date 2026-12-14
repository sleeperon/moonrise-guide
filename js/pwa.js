/* Сайт как приложение: регистрация sw.js (работа без интернета) и кнопка установки на телефон.
   Установку показывает окно «Мой аккаунт» (js/account.js). */
"use strict";

const PWA = {
  prompt: null,   // событие beforeinstallprompt (Chrome, Android): установка одной кнопкой
  standalone() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; },
  ios() { return /iphone|ipad|ipod/i.test(navigator.userAgent); },
  async install() {
    if (!this.prompt) return false;
    this.prompt.prompt();
    const r = await this.prompt.userChoice.catch(() => null);
    this.prompt = null;
    return !!(r && r.outcome === "accepted");
  },
  // блок для окна «Мой аккаунт»
  html() {
    if (this.standalone()) return `<p class="hint">${icon("check")} Гайдер открыт как приложение. Без интернета работает всё, что вы уже открывали.</p>`;
    const how = this.prompt ? "" : this.ios()
      ? "В Safari: «Поделиться» → «На экран „Домой“»."
      : "В меню браузера: «Добавить на главный экран» или «Установить приложение».";
    return `<div class="acc-act">${this.prompt ? `<button type="button" class="btn s" data-acc="install">${icon("down")}Установить на телефон</button>` : ""}</div>
      <p class="hint">${how ? esc(how) + " " : ""}Значок появится на экране, а калькуляторы, справочник и гайды будут открываться и без интернета.</p>`;
  },
};

addEventListener("beforeinstallprompt", e => { e.preventDefault(); PWA.prompt = e; });
addEventListener("appinstalled", () => { PWA.prompt = null; });

if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => null); });
}
