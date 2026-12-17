const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.EXHIBITION_URL || 'http://127.0.0.1:4173/';

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.goto(`${base}#etude-5`);
    await page.locator('.museum-placard').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const reflections = new Set(await page.locator('.exhibit-section').evaluateAll(
      sections => sections.map(section => getComputedStyle(section, '::before').backgroundImage),
    ));
    assert.equal(reflections.size, require('../catalog.js').works.length);
    assert.equal(await page.locator('.spotlight, .warm-pool, .edition-choice, [data-price]').count(), 0);

    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
      const result = await page.locator('.museum-placard').evaluateAll(placards => placards.map(label => {
        const style = getComputedStyle(label);
        const title = getComputedStyle(label.querySelector('h2'));
        const author = getComputedStyle(label.querySelector('.placard-author'));
        const art = label.parentElement.querySelector('.framed-artwork').getBoundingClientRect();
        const rect = label.getBoundingClientRect();
        return {
          transparent: style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.backdropFilter === 'none',
          font: style.fontFamily, titleWeight: title.fontWeight, authorWeight: author.fontWeight,
          below: rect.top >= art.bottom,
          labelGap: rect.top - art.bottom,
          fits: art.height <= innerHeight * 0.76 + 1 && art.width <= innerWidth + 1,
          edgeToEdge: Math.abs(art.left) <= 1 && Math.abs(art.right - innerWidth) <= 1,
          landscape: label.closest('.exhibit-section').classList.contains('landscape'),
        };
      }));
      assert(result.every(r => r.transparent && r.font.includes('Tilda Sans VF') && r.titleWeight === '400' && r.authorWeight === '300'));
      assert(result[0].fits && result[0].below);
      assert(result[0].labelGap >= 11 && result[0].labelGap <= 21, JSON.stringify(result[0]));
      if (width <= 700) assert(result.slice(1).filter(r => r.landscape).every(r => r.edgeToEdge && Math.abs(r.labelGap - 24) < 1));
      assert(result.slice(1).every(r => r.below === (width <= 700)));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    const moveTo = async (selector, offset = 0) => {
      await page.locator(selector).evaluate((image, offset) => {
        const rect = image.getBoundingClientRect();
        window.ExhibitionScroll.to(scrollY + rect.top + rect.height / 2 - innerHeight / 2 + offset, { immediate: true });
      }, offset);
    };
    await moveTo('#etude-7 .photo-window');
    await page.locator('#etude-7 .photo-window img').evaluate(img => img.decode());
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#etude-7 .photo-window img')).filter === 'brightness(1)');
    await page.screenshot({ path: 'test-results/placards-desktop.png' });
    await moveTo('#etude-7 .photo-window', 720);
    await page.waitForFunction(() => parseFloat(getComputedStyle(document.querySelector('#etude-7 .photo-window img')).filter.slice(11)) < 0.65);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#etude-7 .photo-window img')).filter === 'brightness(1)');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}#etude-5`);
    await page.locator('#etude-5 [data-order]').waitFor();
    await page.locator('#etude-5 .photo-window img').evaluate(img => img.decode());
    await page.evaluate(() => document.fonts.ready);
    await moveTo('#etude-5 .exhibit-layout');
    await page.screenshot({ path: 'test-results/placards-mobile.png' });
    console.log('PASS: transparent labels, distinct reflections, Tilda Sans, viewport-sized lead, scroll lighting and reduced motion');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
