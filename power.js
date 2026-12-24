(() => {
  "use strict";
  const hero = document.querySelector(".hero");
  const mount = hero.querySelector(".neon-mount");
  const stage = hero.querySelector("#neon-stage");
  const gallery = document.querySelector("#exhibition");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("is-paused", document.hidden);
  });

  async function ignite() {
    const notice = hero.querySelector("#notice");
    const loading = setTimeout(() => {
      notice.textContent = "Загружаем выставку…";
    }, 1200);
    let timeout;
    try {
      await Promise.race([
        Promise.all([...stage.querySelectorAll("img")].map(image => image.decode())),
        new Promise((_, reject) => { timeout = setTimeout(reject, 8000); }),
      ]);
    } finally {
      clearTimeout(timeout);
      clearTimeout(loading);
      notice.textContent = "";
    }
    stage.style.setProperty("--hum-time", `${4.7 + Math.random() * 2.2}s`);
    stage.classList.add("is-active");
    const strike = stage.querySelector(".neon-on").getAnimations()
      .find(animation => animation.animationName === "strike-final");
    await strike?.finished;
  }

  async function reveal() {
    // Animate from the full-size entrance to its final in-flow position.
    // The print travels exactly the height freed up by the sign.
    const start = mount.getBoundingClientRect();
    const startTop = gallery.getBoundingClientRect().top;
    hero.classList.add("is-compact");
    const end = mount.getBoundingClientRect();
    const travel = startTop - gallery.getBoundingClientRect().top;
    const shift = start.top + start.height / 2 - end.top - end.height / 2;
    const timing = { duration: 1900, easing: "cubic-bezier(0.42, 0, 0.24, 1)" };
    const animations = [
      mount.animate([
        { transform: `translateY(${shift}px) scale(${start.width / end.width})` },
        { transform: "none" },
      ], timing),
      gallery.animate([
        { transform: `translateY(${travel}px)` },
        { transform: "none" },
      ], timing),
    ];
    await Promise.all(animations.map(animation => animation.finished));
  }

  globalThis.enterExhibition = async (direct) => {
    try {
      if (!direct && !reduced.matches) {
        await ignite();
        if (!reduced.matches) await reveal();
      }
    } catch {
      // A missing neon layer or cancelled animation must never lock the gallery.
      stage.classList.remove("is-active");
    }
    if (!stage.classList.contains("is-active")) stage.classList.add("is-lit");
    hero.classList.add("is-compact");
    gallery.inert = false;
    gallery.removeAttribute("aria-hidden");
    document.body.classList.add("exhibition-open");

    // Let history remember scroll positions again once the entrance and page load are done.
    const restoreHistoryScrolling = () => {
      requestAnimationFrame(() => { history.scrollRestoration = "auto"; });
    };
    if (document.readyState === "complete") restoreHistoryScrolling();
    else window.addEventListener("load", restoreHistoryScrolling, { once: true });
  };
})();
