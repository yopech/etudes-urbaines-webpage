const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.EXHIBITION_URL||'http://127.0.0.1:4173/');
  await page.locator('#neon-stage.is-active').waitFor();
  assert.equal(await page.locator('body').getAttribute('data-scroll-mode'),'native');
  await page.waitForFunction(()=>document.body.dataset.scrollMode==='locomotive');
  await page.setViewportSize({width:1280,height:620});
  await page.locator('.hall-navigation').waitFor();
  assert(await page.locator('.hall-navigation a').evaluateAll(links => links.every(link => {
    const rect = link.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight;
  })));
  await page.setViewportSize({width:1440,height:1000});
  await page.mouse.move(1300,500);await page.mouse.wheel(0,650);
  await page.waitForTimeout(80);const early=await page.evaluate(()=>scrollY);
  await page.waitForTimeout(900);const late=await page.evaluate(()=>scrollY);
  assert(early>0&&late>early+20,`No smooth interpolation: ${early},${late}`);
  await page.evaluate(()=>window.ExhibitionScroll.to('#etude-1',{immediate:true}));
  await page.locator('#etude-1 [data-order]').click();
  await page.waitForFunction(()=>document.documentElement.classList.contains('lenis-stopped'));
  const before=await page.evaluate(()=>scrollY);await page.mouse.move(4,500);await page.mouse.wheel(0,600);await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>scrollY),before);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.documentElement.classList.contains('lenis-stopped'));
  await page.evaluate(()=>window.ExhibitionScroll.to(0,{immediate:true}));
  await page.locator('.hall-navigation a[href="#etude-6"]').click();
  await page.waitForTimeout(1100);assert((await page.url()).includes('#etude-6'));assert(await page.evaluate(()=>scrollY>700));
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.body.dataset.scrollMode==='native');
  assert(!await page.locator('html').evaluate(el=>el.classList.contains('has-smooth-scroll')));
  await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>document.body.dataset.scrollMode==='locomotive');
  await page.locator('#exit-exhibition').click();
  await page.waitForFunction(()=>scrollY===0);
  assert(await page.locator('.hero.is-compact').isVisible());
  assert.equal(await page.evaluate(()=>scrollY),0);assert.deepEqual(errors,[]);
  console.log(`PASS Locomotive: wheel interpolation ${early}→${late}, modal lock/resume, anchors, reduced motion, return to top`);

  const mobileContext = await browser.newContext({
   viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true,
  });
  const mobile = await mobileContext.newPage();
  const base = process.env.EXHIBITION_URL || 'http://127.0.0.1:4173/';
  await mobile.goto(`${base}#etude-5`);
  const navigation = mobile.locator('.hall-navigation');
  await navigation.waitFor();
  const bar = await navigation.boundingBox();
  assert(bar.width === 390 && bar.y + bar.height === 844 && bar.height <= 48);
  const stops = await navigation.locator('a').evaluateAll(links => links.map(link => {
   const rect = link.getBoundingClientRect();
   return {
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2,
    top: scrollY + document.querySelector(link.hash).getBoundingClientRect().top,
   };
  }));
  const client = await mobileContext.newCDPSession(mobile);
  const touch = (type, point) => client.send('Input.dispatchTouchEvent', {
   type, touchPoints: point ? [{x: point.x, y: point.y}] : [],
  });
  const waitForScroll = (top) => mobile.waitForFunction(top => Math.abs(scrollY - top) < 5, top);
  await touch('touchStart', stops[0]);
  for (const i of [1, 3, 5, 7]) {
   const from = stops[i - 1];
   const to = stops[i];
   await touch('touchMove', {x: (from.x + to.x) / 2, y: from.y});
   await waitForScroll((from.top + to.top) / 2);
  }
  await touch('touchMove', stops.at(-1));
  await waitForScroll(stops.at(-1).top);
  await touch('touchEnd');
  await mobile.waitForFunction(() => document.querySelector('.hall-navigation [href="#etude-4"]').getAttribute('aria-current') === 'true');
  assert.equal(new URL(mobile.url()).hash, '#etude-5');
  await touch('touchStart', stops.at(-1));
  await touch('touchMove', stops[1]);
  await waitForScroll(stops[1].top);
  await touch('touchEnd');
  const rescuer = navigation.locator('a[href="#etude-1"]');
  const rescuerIndex = await rescuer.evaluate(link => [...link.parentElement.children].indexOf(link));
  await rescuer.tap();
  await mobile.waitForURL('**/#etude-1');
  await waitForScroll(stops[rescuerIndex].top);
  await mobile.evaluate(() => {
   const footer = document.querySelector('.exhibition-footer').getBoundingClientRect();
   window.ExhibitionScroll.to(scrollY + footer.top - innerHeight / 2, {immediate: true});
  });
  await navigation.waitFor({state: 'hidden'});
  await mobile.evaluate(top => window.ExhibitionScroll.to(top, {immediate: true}), stops.at(-1).top);
  await navigation.waitFor({state: 'visible'});
  console.log('PASS touch index: continuous scroll, tap, hidden before overlapping the footer, visible again on return');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
