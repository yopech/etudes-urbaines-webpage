(() => {
  "use strict";
  const body = document.body;
  const sections = [...document.querySelectorAll(".exhibit-section")];
  const catalog = globalThis.PrintCatalog;
  const works = sections.map((section) => {
    const id = Number(section.dataset.work);
    const item = catalog.works[id - 1];
    return {
      id,
      title: item.title,
      place: item.location,
      section,
      artwork: section.querySelector(".framed-artwork"),
    };
  });
  const hero = document.querySelector(".hero");
  const footer = document.querySelector(".exhibition-footer");
  const hallNavigation = document.querySelector(".hall-navigation");
  const navigation = [...hallNavigation.querySelectorAll("a")];
  const cue = document.querySelector(".scroll-cue");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let open = false;
  let frameId = 0;
  let geometry = [];
  function measure() {
    const scroll = window.scrollY;
    geometry = works.map(({ section, artwork }) => {
      const bounds = section.getBoundingClientRect();
      const art = artwork.querySelector(".photo-window").getBoundingClientRect();
      return {
        sectionCenter: bounds.top + scroll + bounds.height / 2,
        photoCenter: art.top + scroll + art.height / 2,
        photoHeight: art.height,
      };
    });
    schedule();
  }
  function schedule() {
    if (open && !frameId) frameId = requestAnimationFrame(render);
  }
  function render() {
    frameId = 0;
    if (!open) return;
    const scroll = window.scrollY;
    const viewportCenter = scroll + innerHeight / 2;
    const navigationBounds = hallNavigation.getBoundingClientRect();
    const footerBoundary = navigationBounds.width > navigationBounds.height
      ? innerHeight * 0.62
      : navigationBounds.bottom;
    const inHall = scroll > hero.offsetHeight * 0.72 &&
      footer.getBoundingClientRect().top > footerBoundary;

    let closest = -1;
    let distance = Infinity;
    geometry.forEach(({ sectionCenter, photoCenter, photoHeight }, index) => {
      const next = Math.abs(sectionCenter - viewportCenter);
      if (next < distance) {
        distance = next;
        closest = index;
      }
      const fadeStart = Math.max(innerHeight * 0.16, photoHeight * 0.2);
      const fadeRange = innerHeight * 0.6 + photoHeight * 0.18;
      const progress = Math.max(0, Math.min(1,
        (Math.abs(photoCenter - viewportCenter) - fadeStart) / fadeRange,
      ));
      const brightness = reducedMotion.matches
        ? 1
        : 1 - 0.64 * progress * progress * (3 - 2 * progress);
      works[index].artwork.style.setProperty("--art-light", brightness.toFixed(3));
    });
    body.classList.toggle("in-hall", inHall);
    cue.classList.toggle("is-scrolled", scroll > 80);
    cue.tabIndex = scroll > 80 ? -1 : 0;
    navigation.forEach((link, index) => {
      link.setAttribute("aria-current", String(inHall && index === closest));
    });
  }
  window.addEventListener("exhibitionpower", (event) => {
    open = event.detail.active;
    cue.tabIndex = open ? 0 : -1;
    if (!open) body.classList.remove("in-hall");
    measure();
  });
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", measure, { passive: true });
  reducedMotion.addEventListener("change", schedule);
  new ResizeObserver(measure).observe(document.querySelector("#exhibition"));
  document.fonts.ready.then(measure);
  measure();
  document.querySelector("#exit-exhibition").addEventListener("click", () => {
    globalThis.ExhibitionScroll.to(0);
    document.querySelector("#neon-stage").focus({ preventScroll: true });
  });

  const inspection = document.querySelector("#inspection");
  const order = document.querySelector("#order");
  const image = document.querySelector("#inspection-photo");
  const paper = document.querySelector(".inspection-paper");
  const zoom = document.querySelector("#zoom-toggle");
  const size = document.querySelector("#order-size");
  const drafts = new Map();
  const focusOrigins = new WeakMap();
  const inspectionStatus = document.querySelector("#inspection-status");
  const retryPhoto = document.querySelector("#retry-photo");
  let modalHistory = false,
    restoringHistory = false;
  let currentWork = works[0],
    returnFocus = null,
    orderMessage = "";
  function show(dialog, trigger) {
    returnFocus = trigger;
    focusOrigins.set(dialog, trigger);
    const route = `${dialog === inspection ? "view" : "order"}/${currentWork.id}`;
    if (restoringHistory) {
      /* Existing browser history entry owns this route. */
    } else if (modalHistory)
      history.replaceState({ exhibitionDialog: route }, "", `#${route}`);
    else {
      history.pushState({ exhibitionDialog: route }, "", `#${route}`);
      modalHistory = true;
    }
    dialog.showModal();
    body.classList.add("dialog-open");
  }
  function close(dialog) {
    if (modalHistory) history.back();
    else dialog.close();
  }
  for (const dialog of [inspection, order]) {
    dialog
      .querySelector("[data-close]")
      .addEventListener("click", () => close(dialog));
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        const rect = dialog.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          close(dialog);
      }
    });
    dialog.addEventListener("close", () => {
      if (inspection.open || order.open) return;
      body.classList.remove("dialog-open");
      focusOrigins.get(dialog)?.focus({ preventScroll: true });
    });
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      close(dialog);
    });
  }
  window.addEventListener("popstate", () => {
    const route = location.hash.match(/^#(view|order)\/(\d+)$/);
    if (route) {
      modalHistory = true;
      restoringHistory = true;
      const work = works.find((item) => item.id === Number(route[2]));
      if (route[1] === "view") {
        order.close();
        if (!inspection.open) inspect(work, work.artwork);
      } else {
        inspection.close();
        if (!order.open)
          requestOrder(work, work.section.querySelector("[data-order]"));
      }
      restoringHistory = false;
      return;
    }
    modalHistory = false;
    inspection.close();
    order.close();
  });
  function loadInspectionPhoto() {
    image.hidden = true;
    inspectionStatus.hidden = false;
    inspectionStatus.textContent = "Загрузка фотографии…";
    retryPhoto.hidden = true;
    zoom.disabled = true;
    image.src = currentWork.id <= 4
      ? `photo-${currentWork.id}.jpg`
      : catalog.works[currentWork.id - 1].source;
  }
  image.addEventListener("load", () => {
    image.hidden = false;
    inspectionStatus.hidden = true;
    zoom.disabled = false;
  });
  image.addEventListener("error", () => {
    image.hidden = true;
    inspectionStatus.hidden = false;
    inspectionStatus.textContent =
      "Фотография не загрузилась. Проверьте соединение и повторите попытку.";
    retryPhoto.hidden = false;
    zoom.disabled = true;
  });
  retryPhoto.addEventListener("click", loadInspectionPhoto);
  function inspect(work, trigger) {
    currentWork = work;
    document.querySelector("#inspection-title").textContent =
      [work.title, work.place].filter(Boolean).join(", ");
    loadInspectionPhoto();
    image.alt = work.artwork.querySelector(".photo-window img").alt;
    paper.classList.remove("is-zoomed");
    zoom.setAttribute("aria-pressed", "false");
    zoom.textContent = "Увеличить +";
    show(inspection, trigger);
    document.querySelector(".inspection-viewport").scrollTo(0, 0);
  }
  zoom.addEventListener("click", () => {
    const zoomed = paper.classList.toggle("is-zoomed");
    zoom.setAttribute("aria-pressed", String(zoomed));
    zoom.textContent = zoomed ? "Уменьшить −" : "Увеличить +";
  });
  function updateOrder() {
    const framed =
      order.querySelector('input[name="order-edition"]:checked').value ===
      "frame";
    const item = catalog.works[currentWork.id - 1];
    const geometry = catalog.dimensions(item, size.value);
    const dimensions = catalog.formatDimensions(
      geometry.sheetWidth,
      geometry.sheetHeight,
    );
    const price = catalog.formatNumber(catalog.sizes[size.value].price);
    drafts.set(currentWork.id, {
      size: size.value,
      edition: framed ? "frame" : "print",
    });
    const imageDimensions = catalog.formatDimensions(
      geometry.imageWidth,
      geometry.imageHeight,
    );
    document.querySelector("#order-summary").textContent =
      `Лист ${dimensions} см, изображение ≈ ${imageDimensions} см, без обрезки. Отпечаток ${price} ₽. ${framed ? "Рама и сборка рассчитываются отдельно." : "Защитная упаковка и тубус включены."} Доставка отдельно. Срок подтвердит автор.`;
    const frameInfo = document.querySelector("#order-frame-note");
    frameInfo.hidden = !framed;
    frameInfo.textContent = `${(["Тёплое дерево", "Морёный дуб", "Графитовый алюминий", "Кованая сталь"][currentWork.id - 1] || "Графитовый алюминий")} – экспозиционный вариант. Стоимость рамы рассчитывается отдельно.`;
    orderMessage = `Здравствуйте, Игорь! Хочу заказать «${currentWork.title}»${currentWork.place ? ` (${currentWork.place})` : ""}.\nЛист: ${dimensions} см, с сохранением пропорций оригинала.\nFujicolor Crystal Archive DPII Silk.\nКомплектация: ${framed ? "в кастомной раме, прошу рассчитать оформление и сборку" : "только отпечаток, без рамы и паспарту, доставка в тубусе"}.\nЦена отпечатка: ${price} ₽.\nПодскажите итоговую стоимость, срок и доставку.`;
    document.querySelector("#telegram-order").href =
      `https://t.me/yopech?text=${encodeURIComponent(orderMessage)}`;
  }
  function requestOrder(work, trigger) {
    currentWork = work;
    document.querySelector("#order-work").textContent =
      [ `«${work.title}»`, work.place ].filter(Boolean).join(", ");
    const draft = drafts.get(work.id);
    const edition = draft?.edition || "print";
    size.value = draft?.size || "small";
    for (const option of size.options) {
      const d = catalog.dimensions(catalog.works[work.id - 1], option.value);
      option.textContent = `${catalog.formatDimensions(d.sheetWidth, d.sheetHeight)} см – ${catalog.formatPrice(catalog.sizes[option.value].price)}`;
    }
    order.querySelector(`input[value="${edition}"]`).checked = true;
    document.querySelector("#copy-status").textContent = "";
    updateOrder();
    show(order, trigger);
  }
  document
    .querySelectorAll("[data-inspect]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        inspect(works.find((item) => item.id === Number(button.dataset.inspect)), button),
      ),
    );
  document
    .querySelectorAll("[data-order]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        requestOrder(works.find((item) => item.id === Number(button.dataset.order)), button),
      ),
    );
  document.querySelector("#inspect-order").addEventListener("click", () => {
    const trigger = returnFocus;
    inspection.close();
    requestOrder(currentWork, trigger);
  });
  document.querySelector("#order-form").addEventListener("change", updateOrder);
  document
    .querySelector("#order-form")
    .addEventListener("submit", (event) => event.preventDefault());
  document.querySelector("#copy-order").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(orderMessage);
      document.querySelector("#copy-status").textContent = "Запрос скопирован.";
    } catch {
      document.querySelector("#copy-status").textContent =
        "Не удалось скопировать. Откройте запрос в Telegram.";
    }
  });
  const directRoute = location.hash.match(
    /^#(?:etude-(\d+)|(view|order)\/(\d+))$/,
  );
  if (directRoute) {
    const openRoute = () => {
      globalThis.ExhibitionPower.openSilently();
      const work = works.find((item) => item.id === Number(directRoute[1] || directRoute[3]));
      requestAnimationFrame(() => {
        globalThis.ExhibitionScroll.to(work.section, { immediate: true });
        if (directRoute[2]) {
          history.replaceState(null, "", `#etude-${work.id}`);
          if (directRoute[2] === "view") inspect(work, work.artwork);
          else requestOrder(work, work.section.querySelector("[data-order]"));
        }
      });
    };
    if (globalThis.ExhibitionPower.ready) openRoute();
    else window.addEventListener("exhibitionready", openRoute, { once: true });
  }
})();
