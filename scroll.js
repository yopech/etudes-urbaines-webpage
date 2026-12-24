(() => {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const navigation = document.querySelector(".hall-navigation");
  let engine = null;
  let disposed = false;
  function destroy() {
    engine?.destroy();
    engine = null;
    document.documentElement.classList.remove("has-smooth-scroll");
    document.body.dataset.scrollMode = "native";
  }
  function sync() {
    if (disposed) return;
    const open = document.body.classList.contains("exhibition-open");
    if (!open || reduced.matches || !window.LocomotiveScroll) {
      destroy();
      return;
    }
    if (!engine) {
      try {
        engine = new window.LocomotiveScroll({
          autoStart: false,
          lenisOptions: {
            lerp: 0.1,
            smoothWheel: true,
            syncTouch: false,
            anchors: false,
            prevent: (node) =>
              !!node.closest("dialog,select,textarea,[data-lenis-prevent]"),
          },
        });
        document.documentElement.classList.add("has-smooth-scroll");
        document.body.dataset.scrollMode = "locomotive";
      } catch {
        destroy();
        return;
      }
    }
    if (document.hidden || document.querySelector("dialog[open]")) {
      engine.lenisInstance?.stop();
      engine.stop();
    } else {
      engine.lenisInstance?.start();
      engine.start();
      engine.resize();
    }
  }
  function workTop(section) {
    const bounds = section.getBoundingClientRect();
    const centering = Math.max(0, (window.innerHeight - bounds.height) / 2);
    return Math.max(0, window.scrollY + bounds.top - centering);
  }
  function to(target, { immediate = false, offset = 0 } = {}) {
    let destination =
      typeof target === "string" ? document.querySelector(target) : target;
    if (destination == null) return;
    if (destination instanceof Element && destination.matches(".exhibit-section")) {
      destination = workTop(destination);
    }
    if (engine) {
      engine.resize();
      engine.scrollTo(destination, {
        immediate,
        duration: 0.9,
        offset,
        force: true,
      });
    } else {
      const top =
        typeof destination === "number"
          ? destination
          : destination.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: Math.max(0, top + offset),
        behavior: immediate || reduced.matches ? "instant" : "smooth",
      });
    }
  }

  // Map the spaces between numbers to the spaces between their sections.
  let gesture = null;
  let gestureFrame = 0;
  let suppressClick = false;
  const canScrub = () => document.body.classList.contains("in-hall") &&
    !document.querySelector("dialog[open]");

  function scrollUnderFinger() {
    gestureFrame = 0;
    if (!gesture || !canScrub()) return;
    const { position, stops } = gesture;
    const first = stops[0];
    const last = stops[stops.length - 1];
    let top = first.top;
    if (position >= last.position) top = last.top;
    else if (position > first.position) {
      const next = stops.findIndex((stop) => stop.position >= position);
      const from = stops[next - 1];
      const to = stops[next];
      const progress = (position - from.position) / (to.position - from.position);
      top = from.top + progress * (to.top - from.top);
    }
    if (engine) engine.scrollTo(top, { immediate: true, force: true });
    else window.scrollTo({ top, behavior: "instant" });
  }

  navigation?.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || gesture) return;
    suppressClick = false;
    if (event.pointerType === "mouse" || !canScrub()) return;
    const bounds = navigation.getBoundingClientRect();
    const horizontal = bounds.width > bounds.height;
    const stops = [...navigation.querySelectorAll("a[href^='#']")].map((link) => {
      const { left, top, width, height } = link.getBoundingClientRect();
      const section = document.querySelector(link.hash);
      return {
        position: horizontal ? left + width / 2 : top + height / 2,
        top: workTop(section),
      };
    });
    if (stops.length < 2) return;
    const position = horizontal ? event.clientX : event.clientY;
    gesture = { id: event.pointerId, horizontal, start: position, position, stops };
    // Capture on the original link so a stationary touch still activates it.
    (event.target.closest("a") || navigation).setPointerCapture(event.pointerId);
  });

  navigation?.addEventListener("pointermove", (event) => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const position = gesture.horizontal ? event.clientX : event.clientY;
    if (!suppressClick && Math.abs(position - gesture.start) < 6) return;
    suppressClick = true;
    gesture.position = position;
    if (!gestureFrame) gestureFrame = requestAnimationFrame(scrollUnderFinger);
  });

  function endGesture(event) {
    if (!gesture || gesture.id !== event.pointerId) return;
    cancelAnimationFrame(gestureFrame);
    gestureFrame = 0;
    if (suppressClick && event.type === "pointerup") {
      gesture.position = gesture.horizontal ? event.clientX : event.clientY;
      scrollUnderFinger();
    }
    gesture = null;
  }

  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    navigation?.addEventListener(type, endGesture);
  }
  navigation?.addEventListener("click", (event) => {
    if (!suppressClick || !event.detail) return;
    suppressClick = false;
    event.preventDefault();
  }, { capture: true });

  const observer = new MutationObserver(sync);
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
  });
  document
    .querySelectorAll("dialog")
    .forEach((dialog) =>
      observer.observe(dialog, { attributes: true, attributeFilter: ["open"] }),
    );
  document.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const anchor = event.target.closest(
      '.hall-navigation a[href^="#"]',
    );
    if (!anchor) return;
    const target = document.querySelector(anchor.hash);
    if (!target || !document.body.classList.contains("exhibition-open")) return;
    event.preventDefault();
    if (location.hash !== anchor.hash) history.pushState(null, "", anchor.hash);
    to(target);
  });
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) {
      engine?.lenisInstance?.stop();
      engine?.stop();
    } else {
      disposed = true;
      observer.disconnect();
      destroy();
    }
  });
  window.addEventListener("pageshow", sync);
  globalThis.ExhibitionScroll = { to, workTop };
  sync();
})();
