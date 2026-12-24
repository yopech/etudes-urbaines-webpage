const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const AxeBuilder = require('@axe-core/playwright').default;
const { works } = require('../catalog.js');
const url = process.env.EXHIBITION_URL || 'http://127.0.0.1:4173/';
const output = path.resolve(__dirname, '../test-results');

async function checkMobileNeon(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    const page = await context.newPage();
    const requested = [];
    page.on('request', request => requested.push(new URL(request.url()).pathname));
    await page.goto(url);
    await page.locator('#neon-stage.is-active').waitFor();
    const stage = page.locator('#neon-stage');
    const readFrames = () => stage.locator('img').evaluateAll(images => images.map(image => {
      const { x, y, width, height } = image.getBoundingClientRect();
      const style = getComputedStyle(image);
      return { src: image.currentSrc, rect: [x, y, width, height], opacity: Number(style.opacity), visibility: style.visibility };
    }));
    const seekIgnition = time => stage.evaluate((stage, time) => {
      for (const animation of stage.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = time;
      }
    }, time);
    await seekIgnition(0);
    const frames = await readFrames();
    assert.deepEqual(frames.map(frame => new URL(frame.src).pathname.split('/').pop()),
      ['neon-off.jpg', 'neon-partial.jpg', 'neon-on.jpg']);
    assert(frames.every(frame => frame.rect.every((n, i) => n === frames[0].rect[i])));
    const bounds = await stage.boundingBox();
    assert(Math.abs(bounds.width / 390 - 0.92) < 0.01);
    assert(Math.abs(bounds.width / bounds.height - 1024 / 405) < 0.01);
    assert(!requested.some(path => path.includes('/neon-mobile/')));
    assert.deepEqual(frames.map(frame => frame.opacity), [1, 0, 0]);
    await page.screenshot({ path: path.join(output, 'mobile-wide-neon-off.png') });

    await seekIgnition(1140);
    const partial = await readFrames();
    assert.equal(partial[1].opacity, 1);
    assert.equal(partial[2].opacity, 0);
    await page.screenshot({ path: path.join(output, 'mobile-wide-neon-partial.png') });
    await seekIgnition(1800);
    const full = await readFrames();
    assert.equal(full[2].visibility, 'visible');
    assert.equal(full[2].opacity, 1);
    assert.deepEqual(full.map(frame => frame.rect), frames.map(frame => frame.rect));
    await page.screenshot({ path: path.join(output, 'mobile-wide-neon-on.png') });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('body.exhibition-open').waitFor();
    assert.equal((await readFrames())[2].opacity, 1);
    const compact = await stage.boundingBox();
    assert(compact.width < bounds.width);
    assert(Math.abs(compact.width / compact.height - bounds.width / bounds.height) < 0.01);
    const photo = await page.locator('.lead-exhibit .photo-window').boundingBox();
    assert(compact.y + compact.height <= photo.y);
  } finally {
    await context.close();
  }
}

(async () => {
  await fs.mkdir(output, { recursive: true });
  for (const [engine, browserType] of [['chromium', chromium]]) {
    const browser = await browserType.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    await page.goto(url);
    await page.locator('#neon-stage').waitFor({ state: 'visible' });
    await page.locator('#neon-stage.is-active').waitFor();
    assert.equal(await page.locator('#exhibition').getAttribute('inert'), '');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflowY), 'hidden');
    await page.screenshot({ path: path.join(output, `exhibition-${engine}-off.png`) });
    const stage = page.locator('#neon-stage');
    const initial = await stage.boundingBox();
    assert.equal(await page.locator('.hero button, .hero [role=switch]').count(), 0);
    await page.waitForFunction(() => {
      const mount = document.querySelector('.neon-mount');
      const photo = document.querySelector('.lead-exhibit .photo-window');
      return mount.getAnimations().length && photo.getBoundingClientRect().top < innerHeight;
    });
    const moving = await stage.boundingBox();
    await page.locator('body.in-hall').waitFor();
    const final = await stage.boundingBox();
    assert(initial.width > moving.width && moving.width > final.width);
    assert(initial.y > moving.y && moving.y > final.y);
    const print = await page.locator('.lead-exhibit .photo-window').boundingBox();
    assert(print.y > final.y + final.height && print.y + print.height < 1000);
    assert.equal(await page.evaluate(() => document.querySelector('#exhibition').inert), false);
    assert.deepEqual(await page.locator('.exhibit-section').evaluateAll(sections => sections.map(section => section.id)),
      ['etude-5', 'etude-6', 'etude-7', 'etude-8', 'etude-11', 'etude-13', 'etude-1', 'etude-10', 'etude-9', 'etude-12', 'etude-4']);
    const links = await page.locator('.hall-navigation a').evaluateAll(items =>
      items.map(item => [item.hash, item.textContent]));
    assert.deepEqual(links, await page.locator('.exhibit-section').evaluateAll(items =>
      items.map((item, index) => ['#' + item.id, String(index + 1).padStart(2, '0')])));
    await page.screenshot({ path: path.join(output, `exhibition-${engine}-hero.png`) });
    assert.equal(await page.locator('.entrance-credit').count(), 0);
    assert.equal(await page.locator('.scroll-cue').count(), 0);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)');
    const hum = await page.locator('.neon-on').evaluate(el => el.getAnimations().map(a => a.animationName));
    assert(hum.includes('voltage-hum'));
    for (const { number: i } of works) {
      const section = page.locator(`#etude-${i}`);
      await section.scrollIntoViewIfNeeded();
      await section.locator('.photo-window').hover();
      await page.waitForTimeout(250);
      const hint = await section.locator('.photo-window').evaluate(photo => {
        const style = getComputedStyle(photo, '::after');
        return [style.content, style.opacity, parseFloat(style.bottom)];
      });
      assert(hint[0].includes('Рассмотреть вблизи') && hint[1] === '1' && hint[2] >= 10);
      if (i === 6) assert((await stage.boundingBox()).y < -final.height);
      assert.equal(await section.locator('.spotlight').count(), 0);
      await page.screenshot({ path: path.join(output, `exhibition-${engine}-work-${i}.png`) });
      assert(await section.locator('.photo-window img').evaluate(el => el.complete && el.naturalWidth > 0));
      const reflection = await section.evaluate(el => getComputedStyle(el, '::before').backgroundImage);
      assert(reflection.includes('radial-gradient'));
    }
    await page.locator('#etude-1 [data-inspect]').first().click();
    assert(await page.locator('#inspection').isVisible());
    await page.locator('#zoom-toggle').click();
    assert.equal(await page.locator('#zoom-toggle').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#inspection').isVisible(), false);
    for (const { number: i, title } of works) {
      await page.locator(`#etude-${i} [data-order]`).click();
      assert((await page.locator('#order-work').innerText()).includes(title));
      await page.locator('#order-size').selectOption('large');
      await page.locator('#order input[value="frame"]').check();
      const href = await page.locator('#telegram-order').getAttribute('href');
      assert(/9\s900/.test(decodeURIComponent(href)));
      assert(decodeURIComponent(href).includes('в кастомной раме'));
      await page.keyboard.press('Escape');
    }
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    assert.deepEqual(axe.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), []);
    for (const width of [320, 375, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
      await page.locator('#etude-1').scrollIntoViewIfNeeded();
      await page.waitForTimeout(350);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `horizontal overflow ${engine} ${width}`);
      for (const { number: i } of works) {
        const rect = await page.locator(`#etude-${i} .museum-placard`).boundingBox();
        assert(rect.x >= 0 && rect.x + rect.width <= width + 1, `placard outside ${width}`);
      }
      if (width < 700) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(output, `exhibition-${engine}-${width}-hero.png`) });
        await page.locator('#etude-1').scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(output, `exhibition-${engine}-${width}.png`) });
        await page.locator('#etude-4').scrollIntoViewIfNeeded();
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(output, `exhibition-${engine}-${width}-work4.png`) });
      }
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    assert.equal(await page.locator('#exhibition').evaluate(el => el.inert), false);
    assert.equal((await stage.boundingBox()).width, final.width);
    assert.deepEqual(errors, []);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(url);
    await page.locator('body.exhibition-open').waitFor();
    await page.evaluate(() => window.ExhibitionScroll.to(620, { immediate: true }));
    await page.waitForFunction(() => window.scrollY === 620);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#neon-stage.is-active').waitFor();
    assert.equal(await page.evaluate(() => window.scrollY), 0);
    assert((await stage.boundingBox()).y >= 0);
    await page.locator('body.exhibition-open').waitFor();
    assert.equal(await page.evaluate(() => window.scrollY), 0);

    await checkMobileNeon(browser);
    console.log(`PASS ${engine}: entry, reload after scrolling, sustained flicker, eleven works, inspection, order drafts, accessibility, 320–1440px, compact sign`);
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
