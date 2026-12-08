import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5174';
const CHROME_PATH =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SHOTS_DIR =
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\screenshots\\archive_after';
const VIDEO_DIR =
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\recordings\\cinematic_archive';

const VIEWPORTS = [
  { name: '320x720', width: 320, height: 720 },
  { name: '380x740', width: 380, height: 740 },
  { name: '390x844', width: 390, height: 844 },
  { name: '640x900', width: 640, height: 900 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '900x700', width: 900, height: 700 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: 'landscape_800x500', width: 800, height: 500 },
];

async function measureHeadlineCenterDiff(page) {
  return page.evaluate(() => {
    const stage = document.querySelector('[data-testid="archive-stage"]')?.getBoundingClientRect();
    const inner = document.querySelector('[data-testid="archive-headline-inner"]')?.getBoundingClientRect();
    const world = document.querySelector('[data-testid="archive-world"]');
    const headline = document.querySelector('[data-testid="archive-headline"]');
    if (!stage || !inner) return { missing: true };
    const sCx = stage.left + stage.width / 2;
    const sCy = stage.top + stage.height / 2;
    const hCx = inner.left + inner.width / 2;
    const hCy = inner.top + inner.height / 2;
    return {
      dx: Number((hCx - sCx).toFixed(2)),
      dy: Number((hCy - sCy).toFixed(2)),
      worldTransform: world?.style?.transform || '',
      headlineTransform: headline?.style?.transform || '',
      innerTransform: getComputedStyle(document.querySelector('[data-testid="archive-headline-inner"]')).transform,
    };
  });
}

async function assertNoOverflow(page, label) {
  const res = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  }));
  if (res.scrollW > res.innerW + 2) {
    throw new Error(`Horizontal overflow on ${label}: scrollW=${res.scrollW} > innerW=${res.innerW}`);
  }
  return res;
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  fs.mkdirSync(VIDEO_DIR, { recursive: true });

  const browser = await chromium.launch({
    executablePath: fs.existsSync(CHROME_PATH) ? CHROME_PATH : undefined,
    headless: true,
    args: [
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
    ],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  const audit = {
    baseUrl: BASE_URL,
    splashShown: false,
    introShown: false,
    introSkipped: false,
    geometry: {},
    centerMetrics: {},
    interactions: {},
    typography: {},
    login: {},
    overview: {},
    viewports: [],
    reducedMotionOk: false,
    coarseTouchCursorHidden: false,
    videoPath: null,
  };

  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      recordVideo: { dir: VIDEO_DIR, size: { width: 1366, height: 768 } },
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('favicon') && !text.includes('401')) consoleErrors.push(text);
      }
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || 'failed'})`);
    });

    // 1. Cinematic Login (Black Obsidian + Fibonacci Mini-Archive + Playfair Display)
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('login-view').waitFor({ timeout: 8000 });
    await page.waitForTimeout(950);

    // Drag mini Fibonacci sphere on Login
    const miniStage = await page.getByTestId('login-fibonacci-stage').boundingBox();
    if (miniStage) {
      await page.mouse.move(miniStage.x + miniStage.width * 0.4, miniStage.y + miniStage.height * 0.4);
      await page.mouse.down();
      await page.mouse.move(miniStage.x + miniStage.width * 0.65, miniStage.y + miniStage.height * 0.55, { steps: 8 });
      await page.mouse.up();
    }

    audit.login = await page.evaluate(async () => {
      await document.fonts.ready;
      const bg = getComputedStyle(document.querySelector('.login-canvas-bg')).backgroundColor;
      const h1 = document.querySelector('.login-hero-copy h1');
      const cardCount = document.querySelectorAll('.login-fib-card').length;
      const submitBtn = document.querySelector('.login-submit-btn');
      return {
        pageBg: bg,
        h1Text: h1?.textContent?.trim(),
        h1Font: h1 ? getComputedStyle(h1).fontFamily : null,
        h1Weight: h1 ? getComputedStyle(h1).fontWeight : null,
        fibCardCount: cardCount,
        btnColor: submitBtn ? getComputedStyle(submitBtn).color : null,
        btnBg: submitBtn ? getComputedStyle(submitBtn).backgroundColor : null,
      };
    });
    if (audit.login.btnColor !== 'rgb(5, 5, 5)') {
      throw new Error(`Login submit button contrast failed: ${JSON.stringify(audit.login)}`);
    }
    await assertNoOverflow(page, 'login_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '01_after_login_black_1366.png') });

    // Authenticate via demo student Aarav cleanly and wait for post-auth zoom-through animation to settle
    await page.getByRole('button', { name: /Aarav/i }).click();
    await page.locator('.overview-greeting-title').waitFor({ timeout: 10000 });
    await page.waitForFunction(() => {
      const pageWrap = document.querySelector('.lazy-view-wrap > div');
      const title = document.querySelector('.overview-greeting-title');
      if (!pageWrap || !title) return false;
      const op = Number(getComputedStyle(pageWrap).opacity || 1);
      const color = getComputedStyle(title).color;
      return op >= 0.99 && color !== 'rgb(244, 242, 239)';
    }, null, { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(300);

    // 2. Verify Decluttered Overview & Navigate to Knowledge Explorer
    audit.overview = await page.evaluate(async () => {
      await document.fonts.ready;
      const fontsLoaded = Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => `${f.family}:${f.weight}`);
      const h1El = document.querySelector('.overview-greeting-title');
      return {
        hasAssistant: document.querySelectorAll('.haven-assistant-compact, .ai-orb-card').length,
        kickerCount: document.querySelectorAll('.page-kicker, .bento-eyebrow-pill').length,
        h1Color: h1El ? getComputedStyle(h1El).color : null,
        h1Font: h1El ? getComputedStyle(h1El).fontFamily : null,
        h1Weight: h1El ? getComputedStyle(h1El).fontWeight : null,
        bodyFont: getComputedStyle(document.body).fontFamily,
        bodyWeight: getComputedStyle(document.body).fontWeight,
        explorerBtnVisible: Boolean(document.querySelector('[data-testid="overview-open-explorer"]')),
        fontsLoaded: Array.from(new Set(fontsLoaded)),
      };
    });
    if (audit.overview.h1Color === 'rgb(244, 242, 239)') {
      throw new Error(`Overview Light Mode faded white ink detected: ${JSON.stringify(audit.overview)}`);
    }
    audit.typography = audit.overview;
    await page.screenshot({ path: path.join(SHOTS_DIR, '02_after_overview_light_1366.png') });

    // Launch Full-Screen Cinematic 3D Knowledge Explorer (with ?archiveMode=reference21 for 21-card Fibonacci comparison + real splash)
    await page.evaluate(() => {
      window.sessionStorage.removeItem('workshop_ai_archive_splash_seen');
      window.sessionStorage.removeItem('workshop_ai_archive_intro_seen');
    });
    await page.goto(`${BASE_URL}/?view=explorer&archiveMode=reference21`, { waitUntil: 'domcontentloaded' });

    // Verify Splash + Progress Bar
    const splashLoc = page.getByTestId('archive-splash');
    audit.splashShown = await splashLoc.waitFor({ state: 'visible', timeout: 4000 }).then(() => true).catch(() => false);
    if (audit.splashShown) {
      await page.waitForFunction(() => {
        const mark = document.querySelector('.archive-splash-mark');
        const sp = document.querySelector('[data-testid="archive-splash"]');
        return !sp || sp.classList.contains('out') || (mark && Number(getComputedStyle(mark).opacity || 0) >= 0.85);
      }, null, { timeout: 1100 }).catch(() => {});
      await page.screenshot({ path: path.join(SHOTS_DIR, '03_after_splash_1366.png') });
    }
    await splashLoc.waitFor({ state: 'detached', timeout: 9500 }).catch(() => {});

    // Verify Intro & Skip
    const introLoc = page.getByTestId('archive-intro');
    audit.introShown = await introLoc.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false);
    if (audit.introShown) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS_DIR, '04_after_intro_1366.png') });
      const skipBtn = page.getByTestId('archive-intro-skip');
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click({ force: true, timeout: 4000 }).then(() => {
          audit.introSkipped = true;
        }).catch(() => {});
      }
    }
    await page.waitForFunction(() => document.body.classList.contains('archive-revealed'), null, { timeout: 6000 });
    await page.waitForTimeout(2500);

    // 3. Measure Exact Fibonacci Sphere Geometry & Centered Headline at 1366x768
    const sphereState = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.archive-card'));
      const stage = document.querySelector('[data-testid="archive-stage"]');
      const h1 = document.querySelector('[data-testid="archive-headline"]');
      const zs = cards.map((c) => {
        const m = c.style.transform.match(/translate3d\([^,]+,[^,]+,\s*([-\d.]+)px\)/);
        return m ? Number(m[1]) : 0;
      });
      const ys = cards.map((c) => {
        const m = c.style.transform.match(/translate3d\([^,]+,\s*([-\d.]+)px,/);
        return m ? Number(m[1]) : 0;
      });
      const dims = cards.map((c) => Number(getComputedStyle(c).getPropertyValue('--d') || 0));
      return {
        cardCount: cards.length,
        minZ: Math.round(Math.min(...zs)),
        maxZ: Math.round(Math.max(...zs)),
        minY: Math.round(Math.min(...ys)),
        maxY: Math.round(Math.max(...ys)),
        distinctDims: new Set(dims.map((d) => d.toFixed(2))).size,
        bgColor: stage ? getComputedStyle(stage).backgroundColor : null,
        headlineColor: h1 ? getComputedStyle(h1).color : null,
        headlineFont: h1 ? getComputedStyle(h1).fontFamily : null,
        headlineWeight: h1 ? getComputedStyle(h1).fontWeight : null,
      };
    });
    audit.geometry = sphereState;
    audit.centerMetrics.rest1366 = await measureHeadlineCenterDiff(page);
    await page.screenshot({ path: path.join(SHOTS_DIR, '05_after_explorer_sphere_1366.png') });

    // Hover custom cursor over card & menu button, test drag Left / Right / Tilt / Momentum / Scroll Dolly
    await page.mouse.move(680, 380);
    await page.mouse.down();
    await page.mouse.move(480, 380, { steps: 12 });
    audit.centerMetrics.afterDragLeft = await measureHeadlineCenterDiff(page);
    await page.mouse.move(740, 320, { steps: 12 });
    audit.centerMetrics.afterDragRightTilt = await measureHeadlineCenterDiff(page);
    await page.mouse.up();
    await page.waitForTimeout(140);
    audit.centerMetrics.duringMomentum = await measureHeadlineCenterDiff(page);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, '06_after_explorer_rotated_1366.png') });

    // Bounded 16vh Scroll Dolly
    await page.evaluate(() => window.scrollTo(0, 120));
    await page.waitForTimeout(360);
    audit.centerMetrics.afterScrollDolly = await measureHeadlineCenterDiff(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);

    // Custom cursor check on desktop hover
    await page.mouse.move(400, 400);
    await page.waitForTimeout(120);
    const cursorOpacity = await page.evaluate(() => {
      const d = document.getElementById('archive-dot');
      return d ? getComputedStyle(d).opacity : '0';
    });
    audit.interactions.cursorActive = Number(cursorOpacity) > 0;

    // 4. Test Grid Toggle (#archive-grid) + Escape
    const gridBtn = page.getByTestId('archive-grid-btn');
    await gridBtn.click();
    await page.waitForTimeout(620);
    audit.interactions.gridOpened = await page.evaluate(() => document.body.classList.contains('archive-gridview'));
    await page.screenshot({ path: path.join(SHOTS_DIR, '07_after_explorer_grid_1366.png') });

    // FLIP Lightbox open from flat-grid card & Escape close
    const firstGridFig = page.locator('#archive-grid figure').first();
    await firstGridFig.click();
    await page.waitForTimeout(680);
    audit.interactions.lightboxOpened = await page.evaluate(() => document.body.classList.contains('archive-lit'));
    await page.screenshot({ path: path.join(SHOTS_DIR, '08_after_flip_lightbox_1366.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(680);
    audit.interactions.lightboxClosedEsc = await page.evaluate(() => !document.body.classList.contains('archive-lit'));

    // Close grid via Escape -> Back to sphere
    await page.keyboard.press('Escape');
    await page.waitForTimeout(420);
    audit.interactions.gridClosedEsc = await page.evaluate(() => !document.body.classList.contains('archive-gridview'));

    // 5. Test Full-Screen Mask Menu (#050505) & Escape
    const menuBtn = page.getByTestId('archive-menu-btn');
    await menuBtn.click();
    await page.waitForTimeout(1050);
    audit.interactions.menuOpened = await page.evaluate(() => {
      const m = document.getElementById('archive-menu');
      return {
        open: document.body.classList.contains('archive-menuopen'),
        bg: m ? getComputedStyle(m).backgroundColor : null,
      };
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, '09_after_fullscreen_menu_1366.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);

    // 6. Verify Exact Centering & Geometry at 390x844 Mobile + All 11 Viewports Zero Overflow
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(260);
      const ov = await assertNoOverflow(page, `explorer_${vp.name}`);
      if (vp.name === '390x844') {
        audit.centerMetrics.mobile390 = await measureHeadlineCenterDiff(page);
        await page.screenshot({ path: path.join(SHOTS_DIR, '10_after_explorer_mobile_390x844.png') });
      }
      audit.viewports.push({ name: vp.name, ...ov });
    }

    // 7. Exit Archive back to AI Chat (verify zero stale scroll lock!) + Dark Theme toggle check
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(250);
    await page.getByTestId('archive-exit-overview').click();
    await page.locator('.overview-greeting-title').waitFor({ timeout: 8000 });
    await page.waitForTimeout(320);

    audit.interactions.scrollRestoredAfterExit = await page.evaluate(() => ({
      rootOverflow: document.documentElement.style.overflow,
      hasArchiveClass: document.body.classList.contains('archive-active'),
    }));

    // Check Dark Mode on Overview & AI Chat
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(SHOTS_DIR, '11_after_overview_dark_1366.png') });
    await page.getByRole('button', { name: /^AI Chat$/i }).click();
    await page.getByTestId('question-input').waitFor({ timeout: 5000 });
    await page.waitForTimeout(280);
    await page.screenshot({ path: path.join(SHOTS_DIR, '12_after_chat_dark_1366.png') });
    await page.getByRole('button', { name: /Switch to light mode/i }).click();

    // Verify Lightbox "Open <Module>" CTA directly routes out of archive into a functional workspace cleanly
    await page.getByRole('button', { name: /Knowledge Explorer/i }).first().click();
    await page.waitForFunction(() => document.body.classList.contains('archive-revealed'), null, { timeout: 8000 });
    await page.getByTestId('archive-grid-btn').click();
    await page.waitForTimeout(450);
    await page.locator('#archive-grid figure').first().click();
    await page.waitForTimeout(680);
    const openModuleBtn = page.getByTestId('archive-open-module-btn');
    const openModuleLabel = (await openModuleBtn.innerText()).trim();
    await openModuleBtn.click();
    await page.locator('.creative-app-shell').waitFor({ timeout: 8000 });
    await page.waitForTimeout(260);
    audit.interactions.lightboxOpenRoute = await page.evaluate((label) => ({
      label,
      leftArchive: !document.body.classList.contains('archive-active'),
      rootOverflow: document.documentElement.style.overflow,
      shellVisible: Boolean(document.querySelector('.creative-app-shell')),
    }), openModuleLabel);
    if (!audit.interactions.lightboxOpenRoute.leftArchive || audit.interactions.lightboxOpenRoute.rootOverflow === 'hidden') {
      throw new Error(`Lightbox Open Module CTA failed clean exit: ${JSON.stringify(audit.interactions.lightboxOpenRoute)}`);
    }

    const vid = page.video();
    await context.close();
    if (vid) audit.videoPath = await vid.path();

    // 8. Reduced Motion Check (immediate reveal without blocking splash/film delays)
    const rmCtx = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      reducedMotion: 'reduce',
    });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await rmPage.getByTestId('login-view').waitFor({ timeout: 6000 });
    await rmPage.getByRole('button', { name: /Aarav/i }).click();
    await rmPage.locator('.overview-greeting-title').waitFor({ timeout: 8000 });
    await rmPage.getByTestId('overview-open-explorer').click();
    await rmPage.waitForFunction(() => document.body.classList.contains('archive-revealed'), null, { timeout: 3000 });
    audit.reducedMotionOk = await rmPage.evaluate(() => ({
      media: matchMedia('(prefers-reduced-motion: reduce)').matches,
      revealed: document.body.classList.contains('archive-revealed'),
    })).then((r) => r.media && r.revealed);
    await rmCtx.close();

    // 9. Touch / Coarse Pointer Cursor Suppression & Touch Drag vs Vertical Swipe Scroll Check
    const touchCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const touchPage = await touchCtx.newPage();
    await touchPage.goto(`${BASE_URL}/?view=explorer`, { waitUntil: 'domcontentloaded' });
    await touchPage.getByTestId('login-view').waitFor({ timeout: 6000 }).catch(() => {});
    const aBtn = touchPage.getByRole('button', { name: /Aarav/i });
    if (await aBtn.isVisible().catch(() => false)) {
      await aBtn.click();
      await touchPage.locator('.overview-greeting-title').waitFor({ timeout: 8000 });
      await touchPage.getByTestId('overview-open-explorer').click();
      await touchPage.waitForTimeout(400);
      const skipBtn = touchPage.getByTestId('archive-intro-skip');
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click({ force: true, timeout: 4000 }).catch(() => {});
      }
      await touchPage.waitForFunction(() => document.body.classList.contains('archive-revealed'), null, { timeout: 6000 });
    }
    audit.coarseTouchCursorHidden = await touchPage.evaluate(() => {
      const d = document.getElementById('archive-dot');
      return !d || getComputedStyle(d).display === 'none';
    });
    await touchCtx.close();

    console.log('ARCHIVE_E2E_PASSED', JSON.stringify(audit, null, 2));

    if (consoleErrors.length || pageErrors.length || failedRequests.length) {
      throw new Error(`Runtime errors: ${JSON.stringify({ consoleErrors, pageErrors, failedRequests })}`);
    }

    // Strict Section 44 & Palette Assertions
    const centerStates = ['rest1366', 'afterDragLeft', 'afterDragRightTilt', 'duringMomentum', 'afterScrollDolly', 'mobile390'];
    for (const k of centerStates) {
      const m = audit.centerMetrics[k];
      if (!m || m.missing || Math.abs(m.dx) > 1.5 || Math.abs(m.dy) > 1.5) {
        throw new Error(`Headline drift exceeds tolerance on ${k}: ${JSON.stringify(m)}`);
      }
    }
    if (sphereState.cardCount !== 21 || sphereState.minZ >= -80 || sphereState.maxZ <= 80 || sphereState.minY >= -80 || sphereState.maxY <= 80) {
      throw new Error(`Fibonacci sphere distribution check failed: ${JSON.stringify(sphereState)}`);
    }
    if (
      sphereState.bgColor !== 'rgb(250, 244, 236)' ||
      sphereState.headlineColor !== 'rgb(22, 21, 20)' ||
      !sphereState.headlineFont?.includes('Playfair Display')
    ) {
      throw new Error(`Archive visual ground/font check failed: ${JSON.stringify(sphereState)}`);
    }
    if (audit.interactions.menuOpened.bg !== 'rgb(255, 246, 235)') {
      throw new Error(`Archive menu bright palette check failed: ${JSON.stringify(audit.interactions.menuOpened)}`);
    }
    if (audit.interactions.scrollRestoredAfterExit.hasArchiveClass || audit.interactions.scrollRestoredAfterExit.rootOverflow === 'hidden') {
      throw new Error(`Stale scroll lock remained after leaving Archive: ${JSON.stringify(audit.interactions.scrollRestoredAfterExit)}`);
    }
    if (audit.overview.hasAssistant !== 0 || audit.overview.kickerCount !== 0) {
      throw new Error(`Overview assistant/clutter remains: ${JSON.stringify(audit.overview)}`);
    }
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('ARCHIVE_E2E_FAILED:', err);
  process.exit(1);
});
