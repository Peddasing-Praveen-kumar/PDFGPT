import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5174';
const CHROME_PATH =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SHOTS_DIR =
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\screenshots\\reconstruction_after';
const VIDEO_DIR =
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\recordings\\reconstruction';

const VIEWPORTS = [
  { name: '320x720', width: 320, height: 720 },
  { name: '390x844', width: 390, height: 844 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
];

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
    palette: null,
    typography: null,
    overview: null,
    login: null,
    pages: {},
    viewports: [],
    reducedMotionOk: false,
    webglFallbackOk: false,
    videoPath: null,
    consoleErrorCount: 0,
    pageErrorCount: 0,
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

    // 1. Open app & wait for settled LoginView
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    const introOverlay = page.getByTestId('ember-cinematic-intro');
    await introOverlay.waitFor({ state: 'detached', timeout: 4500 }).catch(() => {});

    await page.getByTestId('login-view').waitFor({ timeout: 8000 });
    await page.locator('.three-login-canvas canvas').first().waitFor({ timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(950);

    // Move pointer smoothly across 3D chamber for interactive parallax & film button hover
    const stageBox = await page.locator('.login-3d-stage').boundingBox().catch(() => null);
    if (stageBox) {
      await page.mouse.move(stageBox.x + stageBox.width * 0.35, stageBox.y + stageBox.height * 0.4, { steps: 10 });
      await page.waitForTimeout(160);
      await page.mouse.move(stageBox.x + stageBox.width * 0.65, stageBox.y + stageBox.height * 0.55, { steps: 10 });
      await page.waitForTimeout(160);
    }

    const loginBtn = page.getByTestId('login-submit-btn');
    const restingBtnBg = await loginBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
    await loginBtn.hover();
    await page.waitForTimeout(220);

    const loginMetrics = await page.evaluate((restBg) => {
      const pageEl = document.querySelector('.login-canvas-bg');
      const h1El = document.querySelector('.login-hero-copy h1');
      const stageEl = document.querySelector('.three-login-canvas canvas');
      return {
        pageBg: pageEl ? getComputedStyle(pageEl).backgroundColor : null,
        h1Text: h1El?.textContent?.trim(),
        h1Font: h1El ? getComputedStyle(h1El).fontFamily : null,
        btnBg: restBg,
        hasKicker: document.querySelectorAll('.page-kicker, .login-universe-tag, .bento-eyebrow-pill').length,
        hasCanvas: !!stageEl,
      };
    }, restingBtnBg);
    audit.login = loginMetrics;
    await assertNoOverflow(page, 'login_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '01_after_login_1366.png') });

    // Demo login via button click for real backend authentication & zoom-through video
    const aaravBtn = page.getByRole('button', { name: /Aarav/i });
    await aaravBtn.hover();
    await page.waitForTimeout(140);
    await aaravBtn.click();

    await page.locator('.overview-greeting-title').waitFor({ timeout: 10000 });
    await page.waitForTimeout(700);

    // 2. Comprehensive Overview Audit (Palette, Typography, Zero AI Assistant, Zero WebGL Orb, Grid alignment)
    const overviewAudit = await page.evaluate(async () => {
      await document.fonts.ready;
      const fontsLoaded = Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => `${f.family}:${f.weight}`);
      const outer = document.querySelector('.periwinkle-outer-canvas');
      const shell = document.querySelector('.creative-app-shell');
      const card = document.querySelector('.haven-stat-card');
      const navActive = document.querySelector('.haven-rail-item.active');
      const h1 = document.querySelector('.overview-greeting-title');
      const h2 = document.querySelector('.haven-card-head h2');
      const body = document.body;
      const statVal = document.querySelector('.stat-tile-value');

      // Check empty column gap / zero overlap in Overview lower cards
      const lowerCards = Array.from(document.querySelectorAll('.haven-lower-grid .haven-card')).map((el) => {
        const r = el.getBoundingClientRect();
        return { h: Math.round(r.height), w: Math.round(r.width), bottom: Math.round(r.bottom) };
      });

      return {
        outerBg: outer ? getComputedStyle(outer).backgroundColor : null,
        shellBg: shell ? getComputedStyle(shell).backgroundColor : null,
        cardBg: card ? getComputedStyle(card).backgroundColor : null,
        navActiveBg: navActive ? getComputedStyle(navActive).backgroundColor : null,
        bodyFont: getComputedStyle(body).fontFamily,
        bodyWeight: getComputedStyle(body).fontWeight,
        h1Text: h1?.textContent?.trim(),
        h1Font: h1 ? getComputedStyle(h1).fontFamily : null,
        h1Size: h1 ? getComputedStyle(h1).fontSize : null,
        h2Font: h2 ? getComputedStyle(h2).fontFamily : null,
        statValFont: statVal ? getComputedStyle(statVal).fontFamily : null,
        statValSize: statVal ? getComputedStyle(statVal).fontSize : null,
        statValWeight: statVal ? getComputedStyle(statVal).fontWeight : null,
        hasOverviewAssistant: document.querySelectorAll('.haven-assistant-compact, .ai-orb-card').length,
        hasOverviewQuickAskInput: document.querySelectorAll('.overview-quick-input, [placeholder*="Ask anything"], [placeholder*="Ask your notes"]').length,
        overviewCanvasCount: document.querySelectorAll('.haven-overview-page canvas').length,
        kickerCount: document.querySelectorAll('.page-kicker, .bento-eyebrow-pill, .login-universe-tag').length,
        accentIndigoCount: document.querySelectorAll('.accent-banner-indigo').length,
        statCount: document.querySelectorAll('.haven-stat-card').length,
        lowerCards,
        fontsLoaded: Array.from(new Set(fontsLoaded)),
      };
    });

    audit.palette = {
      outerBg: overviewAudit.outerBg,
      shellBg: overviewAudit.shellBg,
      cardBg: overviewAudit.cardBg,
      navActiveBg: overviewAudit.navActiveBg,
    };
    audit.typography = {
      bodyFont: overviewAudit.bodyFont,
      bodyWeight: overviewAudit.bodyWeight,
      h1Font: overviewAudit.h1Font,
      h1Size: overviewAudit.h1Size,
      h2Font: overviewAudit.h2Font,
      statValFont: overviewAudit.statValFont,
      statValSize: overviewAudit.statValSize,
      statValWeight: overviewAudit.statValWeight,
      fontsLoaded: overviewAudit.fontsLoaded,
    };
    audit.overview = overviewAudit;

    await assertNoOverflow(page, 'overview_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '02_after_overview_light_1366.png') });

    // Also test hover interaction on a KPI stat card & primary button for .webm recording
    const firstStat = page.locator('.haven-stat-card').first();
    await firstStat.hover();
    await page.waitForTimeout(180);

    // 3. Landing Tour (3D Hero Sculpture)
    await page.getByTitle('View Workshop AI landing tour').click();
    await page.locator('.three-hero-canvas canvas').first().waitFor({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(550);
    audit.pages.landing = await page.evaluate(() => ({
      hasCanvas: document.querySelectorAll('.three-hero-canvas canvas').length >= 1,
      hasKicker: document.querySelectorAll('.page-kicker, .bento-eyebrow-pill').length,
      h1Font: document.querySelector('.landing-hero-title')
        ? getComputedStyle(document.querySelector('.landing-hero-title')).fontFamily
        : null,
    }));
    await assertNoOverflow(page, 'landing_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '03_after_landing_3d_1366.png') });

    // 4. Documents View (ensure a temporary handout if demo workspace starts empty, clean up at end)
    await page.getByRole('button', { name: /^Documents/i }).click();
    await page.getByRole('heading', { name: 'Document Library' }).waitFor({ timeout: 5000 });
    let createdTempDoc = false;
    if ((await page.locator('.doc-card').count()) === 0) {
      await page.getByRole('button', { name: /Paste Notes/i }).first().click();
      await page.locator('#pasted-notes-title').fill('Verification Handout.txt');
      await page
        .locator('#pasted-notes-body')
        .fill(
          'TCP establishes reliable ordered streams via SYN, SYN-ACK, and ACK handshake transitions.\n\nLinear regression fits coefficients via ordinary least squares minimization and RMSE evaluation.'
        );
      await page.getByRole('button', { name: /Use These Notes/i }).click();
      await page.locator('.doc-card').first().waitFor({ timeout: 10000 });
      createdTempDoc = true;
    }
    await page.waitForTimeout(320);
    audit.pages.documents = await page.evaluate(() => ({
      cardCount: document.querySelectorAll('.doc-card').length,
      hasKicker: document.querySelectorAll('.page-kicker, .bento-eyebrow-pill').length,
      h1Text: document.querySelector('.haven-page-header h1')?.textContent?.trim(),
    }));
    await assertNoOverflow(page, 'documents_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '04_after_documents_1366.png') });

    // 5. Protected AI Chat UI (flat composer bounded within viewport, zero gradient noise)
    await page.getByRole('button', { name: /^AI Chat$/i }).click();
    await page.getByTestId('question-input').waitFor({ timeout: 5000 });
    await page.waitForTimeout(320);
    const chatRect = await page.evaluate(() => {
      const comp = document.querySelector('.composer')?.getBoundingClientRect();
      return {
        bottom: comp ? Math.round(comp.bottom) : 0,
        vh: window.innerHeight,
        msgFontSize: document.querySelector('.msg-bubble')
          ? getComputedStyle(document.querySelector('.msg-bubble')).fontSize
          : '16px',
      };
    });
    audit.pages.chat = chatRect;
    await assertNoOverflow(page, 'chat_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '05_after_chat_1366.png') });

    // 6. Learning Studio Hub & Tools (Quiz, Flashcards, Mind Map, Recovery, Voice Tutor Orb)
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    const hubMenu = page.getByRole('menuitem', { name: /Studio Hub|Overview|All Tools/i }).first();
    if (await hubMenu.isVisible().catch(() => false)) {
      await hubMenu.click();
    } else {
      await page.getByRole('menuitem', { name: /Quiz Lab/i }).click();
    }
    await page.waitForTimeout(250);

    // Go to Quiz Lab explicitly
    const quizHeading = page.getByRole('heading', { name: 'Smart Quiz Lab' });
    if (!(await quizHeading.isVisible().catch(() => false))) {
      await page.getByRole('button', { name: /Learning Studio/i }).click();
      await page.getByRole('menuitem', { name: /Quiz Lab/i }).click();
      await quizHeading.waitFor({ timeout: 5000 });
    }
    await page.waitForTimeout(260);
    audit.pages.quiz = {
      hasKicker: await page.locator('.page-kicker').count(),
      stepperVisible: await page.locator('.gen-exact-num').isVisible().catch(() => false),
    };
    await assertNoOverflow(page, 'quiz_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '06_after_quiz_1366.png') });

    // Flashcards flip
    await page.getByRole('button', { name: /^Flashcards$/i }).first().click();
    await page.getByRole('heading', { name: /Flashcards & Spaced Repetition/i }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(260);
    const fcBtn = page.locator('.flashcard-3d-button');
    let flippedOk = true;
    if (await fcBtn.isVisible().catch(() => false)) {
      await fcBtn.click();
      await page.waitForTimeout(340);
      flippedOk = await fcBtn.evaluate((el) => el.classList.contains('flipped'));
    }
    audit.pages.flashcards = { flippedOk, hasKicker: await page.locator('.page-kicker').count() };
    await page.screenshot({ path: path.join(SHOTS_DIR, '07_after_flashcards_1366.png') });

    // Mind Maps
    await page.getByRole('button', { name: /^Mind Maps$/i }).first().click();
    await page.getByRole('heading', { name: /Interactive Concept Mind Map/i }).waitFor({ timeout: 5000 }).catch(() => {});
    const genMapBtn = page.getByRole('button', { name: /Generate Mind Map/i });
    if ((await page.locator('.mindmap-canvas').count()) === 0 && (await genMapBtn.isEnabled().catch(() => false))) {
      await genMapBtn.click();
      await page.locator('.mindmap-canvas').waitFor({ timeout: 12000 }).catch(() => {});
    }
    await page.waitForTimeout(420);
    audit.pages.mindmap = {
      canvasPresent: (await page.locator('.mindmap-canvas').count()) >= 1,
      hasKicker: await page.locator('.page-kicker').count(),
    };
    await page.screenshot({ path: path.join(SHOTS_DIR, '08_after_mindmap_1366.png') });

    // Voice Tutor Orb
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /Live Voice Tutor/i }).click();
    await page.locator('.three-orb-canvas canvas').first().waitFor({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(380);
    audit.pages.voiceTutor = {
      orbWebglPresent: (await page.locator('.three-orb-canvas canvas').count()) >= 1,
      hasKicker: await page.locator('.page-kicker').count(),
    };
    await page.screenshot({ path: path.join(SHOTS_DIR, '09_after_voice_orb_1366.png') });

    // 7. Dark Mode + Graphics Mode on Overview
    await page.getByRole('button', { name: /^Overview$/i }).click();
    await page.locator('.overview-greeting-title').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(320);
    const darkBg = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      outerBg: getComputedStyle(document.querySelector('.periwinkle-outer-canvas')).backgroundColor,
      shellBg: getComputedStyle(document.querySelector('.creative-app-shell')).backgroundColor,
    }));
    audit.pages.darkMode = darkBg;
    await page.screenshot({ path: path.join(SHOTS_DIR, '10_after_overview_dark_1366.png') });
    await page.getByRole('button', { name: /Switch to light mode/i }).click();
    await page.waitForTimeout(220);

    // Test Graphics Mode switcher cleanly
    await page.getByTestId('graphics-mode-trigger').click();
    await page.getByTestId('graphics-mode-immersive').click();
    const gImmersive = await page.evaluate(() => document.documentElement.getAttribute('data-graphics'));
    await page.getByTestId('graphics-mode-trigger').click();
    await page.getByTestId('graphics-mode-balanced').click();
    audit.pages.graphicsMode = { immersiveApplied: gImmersive === 'immersive' };

    // Remove temporary verification handout if created so DB stays untouched
    if (createdTempDoc) {
      await page.getByRole('button', { name: /^Documents/i }).click();
      await page.getByRole('heading', { name: 'Document Library' }).waitFor({ timeout: 5000 });
      const delBtn = page.getByRole('button', { name: /Delete/i }).first();
      if (await delBtn.isVisible().catch(() => false)) {
        await delBtn.click();
        await page.getByRole('button', { name: /Confirm Delete/i }).click();
        await page.waitForTimeout(350);
      }
      await page.getByRole('button', { name: /^Overview$/i }).click();
      await page.locator('.overview-greeting-title').waitFor({ timeout: 5000 });
    }

    // 8. Responsive sweep across all 7 required viewports
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      const ov = await assertNoOverflow(page, `overview_${vp.name}`);
      audit.viewports.push({ name: vp.name, scrollW: ov.scrollW, innerW: ov.innerW });
      if (vp.name === '390x844' || vp.name === '1440x900' || vp.name === '1920x1080') {
        await page.screenshot({ path: path.join(SHOTS_DIR, `11_after_vp_${vp.name}.png`) });
      }
    }

    const vid = page.video();
    await context.close();
    if (vid) audit.videoPath = await vid.path();

    // 9. Reduced Motion Context
    const rmCtx = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      reducedMotion: 'reduce',
    });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    audit.reducedMotionOk = await rmPage.evaluate(() => ({
      media: matchMedia('(prefers-reduced-motion: reduce)').matches,
      attr: document.documentElement.getAttribute('data-reduced-motion') === 'true',
    })).then((r) => r.media && r.attr);
    await rmCtx.close();

    // 10. WebGL Disabled Fallback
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
      await fbPage.waitForTimeout(1200);
      audit.webglFallbackOk = (await fbPage.locator('.login-3d-stage, [data-spatial-fallback="true"]').count()) >= 1;
      await fbPage.screenshot({ path: path.join(SHOTS_DIR, '12_after_webgl_fallback_1366.png') });
      await fbCtx.close();
    } finally {
      await fbBrowser.close();
    }

    audit.consoleErrorCount = consoleErrors.length;
    audit.pageErrorCount = pageErrors.length;

    console.log('RECONSTRUCTION_AUDIT_RESULT', JSON.stringify(audit, null, 2));

    if (consoleErrors.length || pageErrors.length || failedRequests.length) {
      throw new Error(`Runtime errors: ${JSON.stringify({ consoleErrors, pageErrors, failedRequests })}`);
    }

    // Strict Assertions matching Section 7/8/9/10/33
    if (overviewAudit.outerBg !== 'rgb(245, 243, 239)') {
      throw new Error(`Expected outer canvas rgb(245, 243, 239), got ${overviewAudit.outerBg}`);
    }
    if (overviewAudit.cardBg !== 'rgb(255, 255, 255)') {
      throw new Error(`Expected card bg rgb(255, 255, 255), got ${overviewAudit.cardBg}`);
    }
    if (overviewAudit.navActiveBg !== 'rgb(249, 115, 22)') {
      throw new Error(`Expected active nav bg rgb(249, 115, 22), got ${overviewAudit.navActiveBg}`);
    }
    if (overviewAudit.hasOverviewAssistant !== 0 || overviewAudit.hasOverviewQuickAskInput !== 0 || overviewAudit.overviewCanvasCount !== 0) {
      throw new Error(`Overview assistant/canvas not completely removed: ${JSON.stringify(overviewAudit)}`);
    }
    if (overviewAudit.kickerCount !== 0 || audit.login.hasKicker !== 0) {
      throw new Error(`Redundant page kicker tags remain on screen!`);
    }
    if (loginMetrics.btnBg !== 'rgb(34, 34, 34)') {
      throw new Error(`Expected login button Graphite rgb(34, 34, 34), got ${loginMetrics.btnBg}`);
    }
    if (!overviewAudit.h1Font?.toLowerCase().startsWith('"space grotesk') && !overviewAudit.h1Font?.toLowerCase().startsWith('space grotesk')) {
      throw new Error(`Expected Space Grotesk primary on Overview H1, got ${overviewAudit.h1Font}`);
    }
    if (!overviewAudit.bodyFont?.toLowerCase().startsWith('"geist') && !overviewAudit.bodyFont?.toLowerCase().startsWith('geist')) {
      throw new Error(`Expected Geist primary on body, got ${overviewAudit.bodyFont}`);
    }
    if (!overviewAudit.h2Font?.toLowerCase().startsWith('"geist') && !overviewAudit.h2Font?.toLowerCase().startsWith('geist')) {
      throw new Error(`Expected Geist primary on H2 section headings, got ${overviewAudit.h2Font}`);
    }
    if (!overviewAudit.statValFont?.toLowerCase().startsWith('"geist') && !overviewAudit.statValFont?.toLowerCase().startsWith('geist')) {
      throw new Error(`Expected Geist tabular numerals on KPI stats, got ${overviewAudit.statValFont}`);
    }
    if (
      overviewAudit.lowerCards.length === 2 &&
      Math.abs(overviewAudit.lowerCards[0].h - overviewAudit.lowerCards[1].h) > 4
    ) {
      throw new Error(`Lower Overview cards unevenly aligned: ${JSON.stringify(overviewAudit.lowerCards)}`);
    }
    if (!chatRect.bottom || chatRect.bottom > chatRect.vh + 2) {
      throw new Error(`Chat composer exceeds viewport: ${JSON.stringify(chatRect)}`);
    }
    if (!audit.reducedMotionOk || !audit.webglFallbackOk) {
      throw new Error(`Accessibility/Fallback check failed: reduced=${audit.reducedMotionOk} fallback=${audit.webglFallbackOk}`);
    }
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('RECONSTRUCTION_AUDIT_FAILED:', err);
  process.exit(1);
});
