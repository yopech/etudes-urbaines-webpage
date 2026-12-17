(() => {
  "use strict";
  const stage = document.querySelector("#neon-stage");
  const button = stage;
  const caption = document.querySelector("#caption");
  const status = document.querySelector("#status");
  const duration = 2.4;
  let active = false;
  stage.style.setProperty("--ignition", `${duration}s`);

  function toggle() {
    active = !active;
    stage.style.setProperty("--hum-time", `${4.7 + Math.random() * 2.2}s`);
    stage.classList.toggle("is-active", active);
    document.body.classList.toggle("room-lit", active);
    document.body.classList.toggle("exhibition-open", active);
    document.querySelector("#exhibition").inert = !active;
    document
      .querySelector("#exhibition")
      .setAttribute("aria-hidden", String(!active));
    if (!active) globalThis.ExhibitionScroll.to(0, { immediate: true });
    window.dispatchEvent(
      new CustomEvent("exhibitionpower", { detail: { active } }),
    );
    button.setAttribute("aria-checked", String(active));
    caption.textContent = active ? "Погасить свет" : "Включить свет";
    status.textContent = active ? "Вывеска включена." : "Свет выключен.";
  }
  button.addEventListener("click", toggle);
  globalThis.ExhibitionPower = {
    open() {
      if (!active) toggle();
    },
  };
  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("is-paused", document.hidden);
  });
  const loading = setTimeout(() => {
    document.querySelector("#notice").textContent = "Загружаем выставку…";
  }, 1200);
  Promise.all(
    [...stage.querySelectorAll("img")].map(
      (image) => image.decode(),
    ),
  )
    .then(() => {
      globalThis.ExhibitionPower.ready = true;
      clearTimeout(loading);
      document.querySelector("#notice").textContent = "";
      button.disabled = false;
      caption.textContent = "Включить свет";
      window.dispatchEvent(new Event("exhibitionready"));
    })
    .catch(() => {
      globalThis.ExhibitionPower.ready = true;
      clearTimeout(loading);
      caption.textContent = "Не удалось загрузить вывеску";
      document.querySelector("#notice").textContent =
        "Не удалось загрузить вход в выставку. Повторите попытку или откройте зал без анимации.";
      document.querySelector("#entry-recovery").hidden = false;
      window.dispatchEvent(new Event("exhibitionready"));
    });
  document
    .querySelector("#retry-entry")
    .addEventListener("click", () => location.reload());
  document.querySelector("#skip-entry").addEventListener("click", () => {
    button.disabled = false;
    globalThis.ExhibitionPower.open();
    document.querySelector("#entry-recovery").hidden = true;
    document.querySelector("#notice").textContent = "";
    globalThis.ExhibitionScroll.to("#etude-1");
  });
})();
