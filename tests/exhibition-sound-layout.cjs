const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function checkSilentExhibition() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const requestedAudio = [];
    const errors = [];
    page.on('request', request => {
      if (/\.(mp3|wav|ogg|m4a)$/i.test(new URL(request.url()).pathname)) {
        requestedAudio.push(request.url());
      }
    });
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.audioConstructors = 0;
      for (const name of ['AudioContext', 'webkitAudioContext', 'Audio']) {
        const original = window[name];
        if (!original) continue;
        window[name] = new Proxy(original, {
          construct(target, args, newTarget) {
            window.audioConstructors++;
            return Reflect.construct(target, args, newTarget);
          },
        });
      }
    });

    await page.goto(process.env.EXHIBITION_URL || 'http://127.0.0.1:4173/');
    await page.locator('body.exhibition-open').waitFor();
    assert.equal(await page.locator('.hero button, [role=switch]').count(), 0);
    assert.equal(await page.locator('#exhibition').evaluate(el => el.inert), false);
    assert.equal(await page.locator('.neon-on').evaluate(el => getComputedStyle(el).opacity), '1');
    assert.equal(await page.locator('#sound, audio, video').count(), 0);
    assert.equal(await page.evaluate(() => window.audioConstructors), 0);
    assert.deepEqual(requestedAudio, []);
    assert.deepEqual(errors, []);
    console.log('PASS: automatic entry works without a sound control, audio playback or audio downloads');
  } finally {
    await browser.close();
  }
}

checkSilentExhibition().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
