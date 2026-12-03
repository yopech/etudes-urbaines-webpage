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
    await page.waitForFunction(() => !document.querySelector('#breaker').disabled);
    const stage = page.locator('#neon-stage');
    const readFrames = () => stage.locator('img').evaluateAll(images => images.map(image => {
      const { x, y, width, height } = image.getBoundingClientRect();
      const style = getComputedStyle(image);
      return { src: image.currentSrc, rect: [x, y, width, height], opacity: Number(style.opacity), visibility: style.visibility };
    }));
    const frames = await readFrames();
    assert.deepEqual(frames.map(frame => new URL(frame.src).pathname.split('/').pop()),
      ['neon-mobile-off.png', 'neon-mobile-partial.png', 'neon-mobile-on.png']);
    assert(frames.every(frame => frame.rect.every((n, i) => n === frames[0].rect[i])));
    const bounds = await stage.boundingBox();
    assert(Math.abs(bounds.width / 390 - 0.82) < 0.01);
    assert(!requested.some(path => /\/neon-(off|partial|on)\.jpg$/.test(path)));
    assert.deepEqual(frames.map(frame => frame.opacity), [1, 0, 0]);
    await page.screenshot({ path: path.join(output, 'round-neon-off.png') });

    await page.locator('#sound').tap();
    await page.locator('#breaker').tap();
    const seekIgnition = time => stage.evaluate((stage, time) => {
      for (const animation of stage.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = time;
      }
    }, time);
    await seekIgnition(1140);
    const partial = await readFrames();
    assert.equal(partial[1].opacity, 1);
    assert.equal(partial[2].opacity, 0);
    await page.screenshot({ path: path.join(output, 'round-neon-partial.png') });
    await seekIgnition(1800);
    const full = await readFrames();
    assert.deepEqual(full.map(frame => frame.visibility), ['hidden', 'hidden', 'visible']);
    assert.equal(full[2].opacity, 1);
    assert.deepEqual(full.map(frame => frame.rect), frames.map(frame => frame.rect));
    await page.screenshot({ path: path.join(output, 'round-neon-on.png') });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.deepEqual((await readFrames()).map(frame => frame.visibility), ['hidden', 'hidden', 'visible']);
    await page.locator('#breaker').tap();
    assert.deepEqual((await readFrames()).map(frame => frame.opacity), [1, 0, 0]);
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
    await page.locator('#breaker').waitFor({ state: 'visible' });
    await page.waitForFunction(() => !document.querySelector('#breaker').disabled);
    assert.equal(await page.locator('#exhibition').getAttribute('inert'), '');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflowY), 'hidden');
    await page.screenshot({ path: path.join(output, `exhibition-${engine}-off.png`) });
    await page.locator('#sound').click();
    await page.locator('#breaker').press('Space');
    await page.waitForTimeout(2900);
    assert.equal(await page.locator('#breaker').getAttribute('aria-checked'), 'true');
    assert.equal(await page.evaluate(() => document.querySelector('#exhibition').inert), false);
    assert.deepEqual(await page.locator('.exhibit-section').evaluateAll(sections => sections.map(section => section.id)),
      ['etude-5', 'etude-6', 'etude-7', 'etude-8', 'etude-1', 'etude-2', 'etude-3', 'etude-9', 'etude-4']);
    await page.screenshot({ path: path.join(output, `exhibition-${engine}-hero.png`) });
    assert.equal(await page.locator('.entrance-credit').count(), 0);
    assert.equal(await page.locator('.scroll-cue').getAttribute('aria-label'), 'Перейти к первой фотографии');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)');
    const hum = await page.locator('.neon-on').evaluate(el => el.getAnimations().map(a => a.animationName));
    assert(hum.includes('voltage-hum'));
    for (const i of [5, 6, 7, 8, 1, 2, 3, 9, 4]) {
      const section = page.locator(`#etude-${i}`);
      await section.scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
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
    for (let i = 1; i <= works.length; i++) {
      await page.locator(`#etude-${i} [data-order]`).click();
      assert((await page.locator('#order-work').innerText()).includes(works[i - 1].title));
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
      for (let i = 1; i <= works.length; i++) {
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
    await page.locator('#breaker').click();
    assert.equal(await page.locator('#breaker').getAttribute('aria-checked'), 'false');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflowY), 'hidden');
    assert.deepEqual(errors, []);
    await checkMobileNeon(browser);
    console.log(`PASS ${engine}: entry, sustained flicker, nine works, inspection, order drafts, accessibility, 320–1440px, power-off`);
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
