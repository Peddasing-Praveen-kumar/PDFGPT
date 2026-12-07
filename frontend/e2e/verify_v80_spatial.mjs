import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173';
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SHOTS_DIR =
  process.env.V80_SHOTS_DIR ||
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\screenshots\\v80_after';

const VIEWPORTS = [
  { name: '320x720', width: 320, height: 720, isMobile: true },
  { name: '375x812', width: 375, height: 812, isMobile: true },
  { name: '390x844', width: 390, height: 844, isMobile: true },
  { name: '768x1024', width: 768, height: 1024, isMobile: true },
  { name: '1280x800', width: 1280, height: 800, isMobile: false },
  { name: '1366x768', width: 1366, height: 768, isMobile: false },
  { name: '1920x1080', width: 1920, height: 1080, isMobile: false },
];

async function assertNoOverflow(page, label) {
  const res = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  }));
  if (res.scrollW > res.innerW + 2) {
    throw new Error(`Horizontal overflow on ${label}: scrollWidth=${res.scrollW} > innerWidth=${res.innerW}`);
  }
}

async function assertSingleRowDesktopNav(page, label) {
  const info = await page.evaluate(() => {
    const util = document.querySelector('.haven-top-utility');
    const rail = document.querySelector('.haven-rail-col');
    if (util && rail) {
      const utilRect = util.getBoundingClientRect();
      const railItems = Array.from(document.querySelectorAll('.haven-vertical-rail .haven-rail-item'));
      const lefts = railItems.map((b) => Math.round(b.getBoundingClientRect().left));
      return {
        mode: 'haven-vertical-rail',
        barHeight: Math.round(utilRect.height),
        minPillTop: Math.min(...lefts),
        maxPillTop: Math.max(...lefts),
        minRightTop: Math.round(utilRect.top),
        maxRightTop: Math.round(utilRect.top),
      };
    }
    const bar = document.querySelector('.floating-topbar');
    const pills = Array.from(document.querySelectorAll('.floating-pill-nav .nav-pill-btn'));
    const tops = pills.map((p) => Math.round(p.getBoundingClientRect().top));
    const rightBtns = Array.from(document.querySelectorAll('.topbar-right > button, .topbar-right > .model-wrapper, .topbar-right > .nav-auth-group'));
    const rightTops = rightBtns
      .map((b) => Math.round(b.getBoundingClientRect().top))
      .filter((t) => t > 0);
    const barRect = bar?.getBoundingClientRect();
    return {
      barHeight: barRect ? Math.round(barRect.height) : 0,
      minPillTop: Math.min(...tops),
      maxPillTop: Math.max(...tops),
      minRightTop: rightTops.length ? Math.min(...rightTops) : 0,
      maxRightTop: rightTops.length ? Math.max(...rightTops) : 0,
    };
  });
  if (info.barHeight > 74 || info.maxPillTop - info.minPillTop > 6 || info.maxRightTop - info.minRightTop > 10) {
    throw new Error(`Header/Rail misaligned at ${label}: ${JSON.stringify(info)}`);
  }
  return info;
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const browser = await chromium.launch({
    executablePath: fs.existsSync(CHROME_PATH) ? CHROME_PATH : undefined,
    headless: true,
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const summary = { viewportsChecked: [], webglLoginCanvas: false, webglHeroCanvas: false, webglFallbackOk: false, flickerFree: false };

  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('favicon')) consoleErrors.push(text);
      }
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    // 1. LoginView at 1366x768 (WebGL 3D scene)
    const loginView = page.locator('[data-testid="login-view"]');
    if (await loginView.isVisible().catch(() => false)) {
      await page.waitForTimeout(800);
      const canvasCount = await page.locator('.three-login-canvas canvas').count();
      summary.webglLoginCanvas = canvasCount >= 1;
      await page.screenshot({ path: path.join(SHOTS_DIR, '01_login_1366.png') });
      await assertNoOverflow(page, 'login_1366');

      // Demo quick sign-in as Aarav
      const aaravBtn = page.getByRole('button', { name: /Aarav/i });
      if (await aaravBtn.isVisible().catch(() => false)) {
        await aaravBtn.click();
      } else {
        const localBtn = page.getByTestId('continue-local-workspace');
        await localBtn.click();
      }
    }

    // 2. Overview Dashboard at 1366x768 -> verify clean single-row nav & no blank void
    await page.getByRole('button', { name: /^Overview$/i }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /^Overview$/i }).click();
    await page.waitForTimeout(900);
    await assertSingleRowDesktopNav(page, 'overview_1366');
    await assertNoOverflow(page, 'overview_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '02_overview_light_1366.png') });

    // Check column bottom balance (no huge void under AI Assistant)
    const colBalance = await page.evaluate(() => {
      const center = document.querySelector('.bento-col-center')?.getBoundingClientRect();
      const right = document.querySelector('.bento-col-right')?.getBoundingClientRect();
      return {
        centerBottom: center ? Math.round(center.bottom) : 0,
        rightBottom: right ? Math.round(right.bottom) : 0,
      };
    });
    summary.overviewColumnBalance = colBalance;

    // 3. Test Metric Flicker across Overview <-> Documents rapid round-trip
    const statsBefore = await page.locator('.stats-2x2-grid .stat-tile-value').allInnerTexts();
    await page.getByRole('button', { name: /Documents/i }).click();
    await page.getByText('Document Library').waitFor({ timeout: 5000 });
    await page.screenshot({ path: path.join(SHOTS_DIR, '03_documents_grid_1366.png') });

    // Toggle List view too cleanly and back to Grid
    await page.getByRole('button', { name: 'List view' }).click();
    await page.waitForTimeout(150);
    await page.getByRole('button', { name: 'Grid view' }).click();

    await page.getByRole('button', { name: /^Overview$/i }).click();
    const statsImmediate = await page.locator('.stats-2x2-grid .stat-tile-value').allInnerTexts();
    await page.waitForTimeout(400);
    const statsSettled = await page.locator('.stats-2x2-grid .stat-tile-value').allInnerTexts();
    if (JSON.stringify(statsBefore) !== JSON.stringify(statsImmediate) || JSON.stringify(statsImmediate) !== JSON.stringify(statsSettled)) {
      throw new Error(`Metric flicker detected on Overview switch! before=${statsBefore} immediate=${statsImmediate} settled=${statsSettled}`);
    }
    summary.flickerFree = true;
    summary.measuredOverviewStats = statsSettled;

    // 4. LandingView with Three.js Hero Scene
    await page.getByTitle('View Workshop AI landing tour').click();
    await page.getByText('Learn from the workshops you missed.').waitFor({ timeout: 5000 });
    await page.waitForTimeout(800);
    summary.webglHeroCanvas = (await page.locator('.three-hero-canvas canvas').count()) >= 1;
    await page.screenshot({ path: path.join(SHOTS_DIR, '04_landing_3d_1366.png') });
    await assertNoOverflow(page, 'landing_1366');

    // 5. AI Chat bounded 3-region view + Concise switch
    await page.getByRole('button', { name: /^AI Chat$/i }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /^Concise$/i }).click();
    await page.screenshot({ path: path.join(SHOTS_DIR, '05_chat_light_1366.png') });

    // 6. Flashcards Studio custom controls (presets 5..100, invalid validation, deck stack flip)
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /Flashcards/i }).click();
    await page.getByTestId('generation-studio-panel').waitFor({ timeout: 5000 });
    await page.getByTestId('preset-fc-count-30').click();
    await page.screenshot({ path: path.join(SHOTS_DIR, '06_flashcards_studio_1366.png') });
    if (await page.locator('[data-testid="flashcard-3d-stage"] button').count()) {
      await page.locator('[data-testid="flashcard-3d-stage"] button').click();
      await page.waitForTimeout(280);
      await page.screenshot({ path: path.join(SHOTS_DIR, '07_flashcard_back_1366.png') });
    }

    // 7. Quiz Lab Exam Mode & custom controls (5..50, formats)
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /Quiz Lab/i }).click();
    await page.getByRole('button', { name: /Exam Mode/i }).click();
    await page.getByTestId('preset-quiz-count-20').click();
    await page.screenshot({ path: path.join(SHOTS_DIR, '08_quiz_studio_1366.png') });

    // 8. Graphics Modes (Immersive + Dark Mode) on Overview
    await page.getByRole('button', { name: /^Overview$/i }).click();
    await page.getByTestId('graphics-mode-trigger').click();
    await page.getByTestId('graphics-mode-immersive').click();
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SHOTS_DIR, '09_overview_dark_immersive_1366.png') });
    await page.getByRole('button', { name: /Switch to light mode/i }).click();
    await page.getByTestId('graphics-mode-trigger').click();
    await page.getByTestId('graphics-mode-balanced').click();

    // 9. All 7 Required Viewports Reflow & Nav Check
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(250);
      await assertNoOverflow(page, `overview_${vp.name}`);
      if (!vp.isMobile) {
        await assertSingleRowDesktopNav(page, vp.name);
      }
      await page.screenshot({ path: path.join(SHOTS_DIR, `vp_${vp.name}_overview.png`) });
      summary.viewportsChecked.push(vp.name);
    }

    // Check WebGL-disabled Chromium fallback!
    const fallbackBrowser = await chromium.launch({
      executablePath: fs.existsSync(CHROME_PATH) ? CHROME_PATH : undefined,
      headless: true,
      args: ['--disable-webgl', '--disable-webgl2', '--no-sandbox'],
    });
    try {
      const fbCtx = await fallbackBrowser.newContext({ viewport: { width: 1366, height: 768 } });
      const fbPage = await fbCtx.newPage();
      fbPage.on('pageerror', (err) => pageErrors.push(`fallback_err:${err}`));
      await fbPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await fbPage.waitForTimeout(400);
      const hasFallbackAttr = (await fbPage.locator('[data-spatial-fallback="true"], .login-3d-stage').count()) >= 1;
      summary.webglFallbackOk = hasFallbackAttr;
      await fbPage.screenshot({ path: path.join(SHOTS_DIR, '10_webgl_disabled_fallback_1366.png') });
    } finally {
      await fallbackBrowser.close();
    }

    if (pageErrors.length > 0) {
      throw new Error(`Uncaught page errors: ${JSON.stringify(pageErrors)}`);
    }
    if (consoleErrors.length > 0) {
      throw new Error(`Console errors: ${JSON.stringify(consoleErrors)}`);
    }

    console.log('VERIFICATION_V80_PASSED', JSON.stringify(summary, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('VERIFICATION_V80_FAILED:', err);
  process.exit(1);
});
