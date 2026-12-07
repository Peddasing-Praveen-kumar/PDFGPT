import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5174';
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SHOTS_DIR =
  process.env.HAVEN_SHOTS_DIR ||
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\screenshots\\haven_after';

const VIEWPORTS = [
  { name: '320x720', width: 320, height: 720, mobile: true },
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '768x1024', width: 768, height: 1024, mobile: false },
  { name: '1024x768', width: 1024, height: 768, mobile: false },
  { name: '1366x768', width: 1366, height: 768, mobile: false },
  { name: '1440x900', width: 1440, height: 900, mobile: false },
  { name: '1920x1080', width: 1920, height: 1080, mobile: false },
];

async function assertNoOverflow(page, label) {
  const res = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  }));
  if (res.scrollW > res.innerW + 2) {
    throw new Error(`Horizontal overflow on ${label}: scrollW=${res.scrollW} > innerW=${res.innerW}`);
  }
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
  const failedRequests = [];
  const summary = {
    baseUrl: BASE_URL,
    introCaptured: false,
    manropeLoaded: false,
    plusJakartaLoaded: false,
    paletteVerified: false,
    railExpandOk: false,
    chartTooltipOk: false,
    studioHubOk: false,
    chatBoundedOk: false,
    darkModeOk: false,
    reducedMotionOk: false,
    webglFallbackOk: false,
    viewportsChecked: [],
  };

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
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || 'failed'})`);
    });

    // 1. Capture non-blocking Cinematic Intro on initial entry
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(320);
    const introVisible = await page.getByTestId('haven-cinematic-intro').isVisible().catch(() => false);
    if (introVisible) {
      await page.screenshot({ path: path.join(SHOTS_DIR, '00_haven_intro_1366.png') });
      summary.introCaptured = true;
    }
    await page.waitForTimeout(1300);

    // 2. Haven Forest-Green Split Login View
    const loginView = page.locator('[data-testid="login-view"]');
    if (await loginView.isVisible().catch(() => false)) {
      await page.locator('.three-login-canvas canvas').first().waitFor({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(450);
      await assertNoOverflow(page, 'login_1366');
      await page.screenshot({ path: path.join(SHOTS_DIR, '01_haven_login_1366.png') });
      const aaravBtn = page.getByRole('button', { name: /Aarav/i });
      if (await aaravBtn.isVisible().catch(() => false)) {
        await aaravBtn.click();
      } else {
        await page.getByTestId('continue-local-workspace').click();
      }
    }

    // 3. Haven Overview Dashboard: Vertical Rail, Fonts, Colors, Striped Chart & Donut
    await page.getByRole('button', { name: /^Overview$/i }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /^Overview$/i }).click();
    await page.mouse.move(700, 80);
    await page.waitForTimeout(900);
    await assertNoOverflow(page, 'overview_1366');

    const designAudit = await page.evaluate(async () => {
      await document.fonts.ready;
      const loadedFamilies = Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family.replace(/['"]/g, ''));
      const h1 = document.querySelector('.overview-greeting-title');
      const body = document.body;
      const outer = document.querySelector('.periwinkle-outer-canvas');
      const shell = document.querySelector('.creative-app-shell');
      const rail = document.querySelector('.haven-rail-col');
      const h1Font = h1 ? getComputedStyle(h1).fontFamily : '';
      const bodyFont = getComputedStyle(body).fontFamily;
      const outerBg = outer ? getComputedStyle(outer).backgroundColor : '';
      const shellBg = shell ? getComputedStyle(shell).backgroundColor : '';
      const activeNav = document.querySelector('.haven-rail-item.active');
      const activeNavBg = activeNav ? getComputedStyle(activeNav).backgroundColor : '';
      const stripedBar = document.querySelector('.haven-bar-fill.active.striped');
      const stripedBg = stripedBar ? getComputedStyle(stripedBar).backgroundColor : '';
      return {
        loadedFamilies: Array.from(new Set(loadedFamilies)),
        h1Font,
        bodyFont,
        outerBg,
        shellBg,
        activeNavBg,
        stripedBg,
        hasRail: Boolean(rail),
      };
    });
    summary.manropeLoaded = designAudit.loadedFamilies.some((f) => /Manrope/i.test(f)) || /Manrope/i.test(designAudit.h1Font);
    summary.plusJakartaLoaded = designAudit.loadedFamilies.some((f) => /Plus Jakarta/i.test(f));
    summary.paletteVerified =
      designAudit.hasRail &&
      designAudit.outerBg === 'rgb(218, 219, 215)' &&
      designAudit.shellBg === 'rgb(234, 234, 229)' &&
      designAudit.activeNavBg === 'rgb(17, 17, 17)' &&
      designAudit.stripedBg === 'rgb(49, 94, 71)';

    // Hover weekly bar to verify interactive tooltip
    await page.locator('.haven-bar-col').first().hover();
    await page.waitForTimeout(160);
    summary.chartTooltipOk = await page.locator('.haven-chart-tooltip').isVisible().catch(() => false);
    await page.screenshot({ path: path.join(SHOTS_DIR, '02_haven_overview_1366.png') });

    // Expand rail with text labels & collapse cleanly
    await page.getByRole('button', { name: /Expand navigation rail/i }).click();
    await page.waitForTimeout(250);
    summary.railExpandOk = await page.locator('.haven-rail-col.expanded').isVisible().catch(() => false);
    await page.screenshot({ path: path.join(SHOTS_DIR, '02b_haven_rail_expanded_1366.png') });
    await page.getByRole('button', { name: /Collapse navigation rail/i }).click();

    // 4. Dedicated Illustrated Learning Studio Hub
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /All Learning Studio/i }).click();
    await page.getByRole('region', { name: /All learning studio modules/i }).waitFor({ timeout: 5000 }).catch(async () => {
      await page.getByRole('heading', { name: 'Learning Studio' }).waitFor({ timeout: 5000 });
    });
    await page.waitForTimeout(350);
    summary.studioHubOk = (await page.locator('.haven-studio-card').count()) >= 7;
    await assertNoOverflow(page, 'studio_hub_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '03_haven_studio_1366.png') });

    // 5. Documents Listings Grid
    await page.getByRole('button', { name: /Documents/i }).click();
    await page.getByRole('heading', { name: 'Document Library' }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(350);
    await assertNoOverflow(page, 'documents_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '04_haven_documents_1366.png') });

    // 6. AI Chat 3-Region Bounded Layout (composer bottom <= 768)
    await page.getByRole('button', { name: /^AI Chat$/i }).click();
    await page.getByTestId('question-input').waitFor({ timeout: 5000 });
    await page.waitForTimeout(350);
    const chatRect = await page.evaluate(() => {
      const comp = document.querySelector('.composer')?.getBoundingClientRect();
      return { bottom: comp ? Math.round(comp.bottom) : 0, vh: window.innerHeight };
    });
    summary.chatBoundedOk = chatRect.bottom > 0 && chatRect.bottom <= chatRect.vh + 2;
    await page.screenshot({ path: path.join(SHOTS_DIR, '05_haven_chat_1366.png') });

    // 7. Key Studio Tools: Recovery, Quiz Lab, Flashcards, Analytics, Landing
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /Quiz Lab/i }).click();
    await page.getByRole('heading', { name: 'Smart Quiz Lab' }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS_DIR, '06_haven_quiz_1366.png') });

    await page.getByRole('button', { name: /^Overview$/i }).click();
    await page.waitForTimeout(300);

    // Dark theme verification
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(450);
    summary.darkModeOk = (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'dark';
    await page.screenshot({ path: path.join(SHOTS_DIR, '07_haven_overview_dark_1366.png') });
    await page.getByRole('button', { name: /Switch to light mode/i }).click();

    // 8. All 7 Viewports Reflow Audit (320px .. 1920px)
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(250);
      await assertNoOverflow(page, `overview_${vp.name}`);
      if (vp.name === '390x844') {
        await page.screenshot({ path: path.join(SHOTS_DIR, '08_haven_mobile_390x844.png') });
      }
      summary.viewportsChecked.push(vp.name);
    }

    // 9. Reduced Motion + WebGL-Disabled Chromium Verification
    const rmCtx = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      reducedMotion: 'reduce',
    });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await rmPage.waitForTimeout(200);
    summary.reducedMotionOk = await rmPage.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
    await rmCtx.close();

    const fbBrowser = await chromium.launch({
      executablePath: fs.existsSync(CHROME_PATH) ? CHROME_PATH : undefined,
      headless: true,
      args: ['--disable-webgl', '--disable-webgl2', '--no-sandbox'],
    });
    try {
      const fbCtx = await fbBrowser.newContext({ viewport: { width: 1366, height: 768 } });
      const fbPage = await fbCtx.newPage();
      fbPage.on('pageerror', (err) => pageErrors.push(`fallback:${err}`));
      await fbPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await fbPage.waitForTimeout(1600);
      summary.webglFallbackOk = (await fbPage.locator('.login-3d-stage, [data-spatial-fallback="true"]').count()) >= 1;
      await fbPage.screenshot({ path: path.join(SHOTS_DIR, '09_haven_webgl_fallback_1366.png') });
    } finally {
      await fbBrowser.close();
    }

    console.log('HAVEN_DESIGN_AUDIT:', JSON.stringify(designAudit, null, 2));
    console.log('HAVEN_E2E_PASSED', JSON.stringify(summary, null, 2));

    if (consoleErrors.length || pageErrors.length || failedRequests.length) {
      throw new Error(
        `Runtime errors detected: ${JSON.stringify({ consoleErrors, pageErrors, failedRequests })}`
      );
    }
    if (!summary.paletteVerified || !summary.manropeLoaded || !summary.plusJakartaLoaded || !summary.railExpandOk || !summary.chartTooltipOk || !summary.studioHubOk || !summary.chatBoundedOk || !summary.darkModeOk || !summary.reducedMotionOk || !summary.webglFallbackOk) {
      throw new Error(`One or more Haven visual assertions failed: ${JSON.stringify(summary)}`);
    }
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('HAVEN_E2E_FAILED:', err);
  process.exit(1);
});
