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
    const light = page.locator('#neon-stage');
    await light.click();
    assert.equal(await light.getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('#exhibition').getAttribute('aria-hidden'), 'false');
    await light.click();
    assert.equal(await light.getAttribute('aria-checked'), 'false');
    assert.equal(await page.locator('#exhibition').getAttribute('aria-hidden'), 'true');
    assert.equal(await page.locator('#sound, audio, video').count(), 0);
    assert.equal(await page.evaluate(() => window.audioConstructors), 0);
    assert.deepEqual(requestedAudio, []);
    assert.deepEqual(errors, []);
    console.log('PASS: light switch works without a sound control, audio playback or audio downloads');
  } finally {
    await browser.close();
  }
}

checkSilentExhibition().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
