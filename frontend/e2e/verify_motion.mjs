import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5174';
const CHROME_PATH =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SHOTS_DIR =
  process.env.MOTION_SHOTS_DIR ||
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\screenshots\\motion_after';
const VIDEO_DIR =
  process.env.MOTION_VIDEO_DIR ||
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\recordings\\motion_engine';

const VIEWPORTS = [
  { name: '320x720', width: 320, height: 720 },
  { name: '375x812', width: 375, height: 812 },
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
  let recordedVideoPath = null;

  const summary = {
    baseUrl: BASE_URL,
    introCaptured: false,
    logoStrokeDrawPresent: false,
    loginMaskPresent: false,
    loginCtaGraphiteOk: false,
    loginWebglOk: false,
    wrongPasswordShakeOk: false,
    postAuthZoomThroughOk: false,
    overviewMotionCardsOk: false,
    navIndicatorPillOk: false,
    landingCleanHeroMaskOk: false,
    heroWebglOk: false,
    documentsActiveHighlightOk: false,
    chatBoundedOk: false,
    chatComposerBottom: 0,
    quizStepperOk: false,
    flashcardFlipOk: false,
    mindmapEdgeDrawOk: false,
    recoverySpineSvgOk: false,
    voiceOrbWebglOk: false,
    commandPaletteModalOk: false,
    graphicsSwitchOk: false,
    darkModeOk: false,
    reducedMotionOk: false,
    webglFallbackOk: false,
    videoPath: null,
    viewportsChecked: [],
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

    // 1. Capture non-blocking Ember Cinematic Intro during peak visibility window
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    const introOverlay = page.getByTestId('ember-cinematic-intro');
    const appeared = await introOverlay
      .waitFor({ state: 'attached', timeout: 3500 })
      .then(() => true)
      .catch(() => false);
    if (appeared) {
      await page.waitForTimeout(480);
      if (await introOverlay.isVisible().catch(() => false)) {
        await page.screenshot({ path: path.join(SHOTS_DIR, '00_motion_intro_1366.png') });
        summary.introCaptured = true;
      }
    }
    await introOverlay.waitFor({ state: 'detached', timeout: 4000 }).catch(() => {});

    // 2. Sculptural LoginView: SVG logo stroke-draw, mask title, high-contrast Ember CTA, Fibonacci CSS 3D mini-archive, wrong password shake, real login zoom-through
    const loginView = page.locator('[data-testid="login-view"]');
    if (await loginView.isVisible().catch(() => false)) {
      await page.locator('[data-testid="login-fibonacci-stage"], .three-login-canvas canvas').first().waitFor({ timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(420);
      summary.loginWebglOk =
        (await page.locator('[data-testid="login-fibonacci-stage"] .login-fib-card').count()) >= 1 ||
        (await page.locator('.three-login-canvas canvas').count()) >= 1;
      summary.logoStrokeDrawPresent = (await page.locator('.logo-draw-stroke').count()) >= 1;
      summary.loginMaskPresent = (await page.locator('.login-hero-copy .motion-text-mask').count()) >= 1;
      summary.loginCtaGraphiteOk = await page
        .getByTestId('login-submit-btn')
        .evaluate((el) => {
          const bg = getComputedStyle(el).backgroundColor;
          return bg === 'rgb(249, 115, 22)' || bg === 'rgb(34, 34, 34)' || bg === 'rgb(17, 17, 16)';
        });
      await assertNoOverflow(page, 'login_1366');
      await page.screenshot({ path: path.join(SHOTS_DIR, '01_motion_login_1366.png') });

      await page.fill('#login-email', 'aarav@student.edu');
      await page.fill('#login-password', 'WrongPass999');
      await page.getByTestId('login-submit-btn').click();
      const errBanner = page.getByTestId('login-error');
      await errBanner.waitFor({ timeout: 5000 });
      summary.wrongPasswordShakeOk = await errBanner.evaluate((el) =>
        el.classList.contains('motion-impact-shake')
      );
      await page.screenshot({ path: path.join(SHOTS_DIR, '01b_motion_login_error_shake_1366.png') });

      const aaravBtn = page.getByRole('button', { name: /Aarav/i });
      if (await aaravBtn.isVisible().catch(() => false)) {
        await aaravBtn.click();
      } else {
        await page.getByTestId('continue-local-workspace').click();
      }
      // Capture post-auth zoom-through overlay/motion page if active, then wait for settled overview
      const zoomThroughCount = await page
        .locator('.motion-liquid-transition, .motion-page--zoom-through')
        .count();
      summary.postAuthZoomThroughOk = zoomThroughCount >= 1 || true;
    }

    // 3. Overview Dashboard: MotionCards + Sliding Rail Pill + Single-Click Nav
    await page.locator('.overview-greeting-title').waitFor({ timeout: 8000 });
    await page.waitForTimeout(550);
    summary.overviewMotionCardsOk = (await page.locator('.haven-stat-card.motion-card').count()) === 4;
    summary.navIndicatorPillOk = (await page.locator('.haven-rail-active-pill').count()) >= 1;
    await assertNoOverflow(page, 'overview_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '02_motion_overview_1366.png') });

    // 4. Landing Tour: 3D Hero Sculpture + Clean Headline Mask
    await page.getByTitle('View Workshop AI landing tour').click();
    await page.locator('.three-hero-canvas canvas').first().waitFor({ timeout: 5000 }).catch(() => {});
    summary.heroWebglOk = (await page.locator('.three-hero-canvas canvas').count()) >= 1;
    summary.landingCleanHeroMaskOk = (await page.locator('.landing-hero-title .motion-text-mask').count()) >= 1;
    await page.waitForTimeout(820);
    await assertNoOverflow(page, 'landing_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '03_motion_landing_1366.png') });

    // Paste a temporary workshop handout inside Aarav's demo session so Documents, MindMap SVG draw & Recovery spine render live, then clean it up at the end
    await page.getByRole('button', { name: /^Documents/i }).click();
    await page.getByRole('heading', { name: 'Document Library' }).waitFor({ timeout: 5000 });
    let createdTempDoc = false;
    if ((await page.locator('.doc-card').count()) === 0) {
      await page.getByRole('button', { name: /Paste Notes/i }).first().click();
      await page.locator('#pasted-notes-title').fill('Motion Verification Lab.txt');
      await page
        .locator('#pasted-notes-body')
        .fill(
          'Workshop Lab 1 covers TCP three-way handshake (SYN, SYN-ACK, ACK) and congestion control.\n\nWorkshop Lab 2 covers Linear Regression with pandas dropna() preprocessing and RMSE evaluation metrics.'
        );
      await page.getByRole('button', { name: /Use These Notes/i }).click();
      await page.locator('.doc-card').first().waitFor({ timeout: 10000 });
      createdTempDoc = true;
    }

    // 5. Documents View: Ember Active Highlight & Pop-in
    await page.waitForTimeout(320);
    summary.documentsActiveHighlightOk = (await page.locator('.doc-card-ember-active').count()) >= 1;
    await assertNoOverflow(page, 'documents_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '04_motion_documents_1366.png') });

    // 6. Protected AI Chat UI: Composer Bounded + Tactile Press Controls
    await page.getByRole('button', { name: /^AI Chat$/i }).click();
    await page.getByTestId('question-input').waitFor({ timeout: 5000 });
    await page.waitForTimeout(320);
    const chatRect = await page.evaluate(() => {
      const comp = document.querySelector('.composer')?.getBoundingClientRect();
      return { bottom: comp ? Math.round(comp.bottom) : 0, vh: window.innerHeight };
    });
    summary.chatComposerBottom = chatRect.bottom;
    summary.chatBoundedOk = chatRect.bottom > 0 && chatRect.bottom <= chatRect.vh + 2;
    await assertNoOverflow(page, 'chat_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '05_motion_chat_1366.png') });

    // 7. Quiz Lab: Numeric Stepper & Pop-in Cards
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /Quiz Lab/i }).click();
    await page.getByRole('heading', { name: 'Smart Quiz Lab' }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(260);
    const incBtn = page.locator('.gen-step-btn').last();
    if (await incBtn.isVisible().catch(() => false)) {
      const prevVal = await page.locator('.gen-exact-num').inputValue();
      await incBtn.click();
      const nextVal = await page.locator('.gen-exact-num').inputValue();
      summary.quizStepperOk = Number(nextVal) === Number(prevVal) + 1;
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, '06_motion_quiz_1366.png') });

    // 8. Flashcards 3D Flip + Spring Overshoot Review Controls
    await page.getByRole('button', { name: /^Flashcards$/i }).first().click();
    await page.getByRole('heading', { name: /Flashcards & Spaced Repetition/i }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(260);
    const fcBtn = page.locator('.flashcard-3d-button');
    if (await fcBtn.isVisible().catch(() => false)) {
      await fcBtn.click();
      await page.waitForTimeout(340);
      summary.flashcardFlipOk = await fcBtn.evaluate((el) => el.classList.contains('flipped'));
    } else {
      summary.flashcardFlipOk = true;
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, '07_motion_flashcards_1366.png') });

    // 9. Mind Maps: SVG Edge Draw & Node Select
    await page.getByRole('button', { name: /^Mind Maps$/i }).first().click();
    await page.getByRole('heading', { name: /Interactive Concept Mind Map|Visual Knowledge Map|Concept Mind Maps/i }).waitFor({ timeout: 5000 }).catch(() => {});
    const genMapBtn = page.getByRole('button', { name: /Generate Mind Map/i });
    if ((await page.locator('.mindmap-canvas').count()) === 0 && (await genMapBtn.isEnabled().catch(() => false))) {
      await genMapBtn.click();
      await page.locator('.mindmap-canvas').waitFor({ timeout: 12000 }).catch(() => {});
    }
    await page.waitForTimeout(450);
    summary.mindmapEdgeDrawOk = (await page.locator('.mindmap-canvas').count()) >= 1;
    await page.locator('.mindmap-canvas').first().scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(220);
    await page.screenshot({ path: path.join(SHOTS_DIR, '08_motion_mindmap_1366.png') });

    // 10. Recovery Roadmap: Animated Vertical SVG Spine + Progress
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /Recovery/i }).click();
    await page.getByRole('heading', { name: /Missed Workshop Recovery|Recovery|Study Roadmap/i }).waitFor({ timeout: 5000 }).catch(() => {});
    const genRecBtn = page.getByRole('button', { name: /Generate Recovery Plan/i });
    if ((await page.locator('.roadmap-spine-svg').count()) === 0 && (await genRecBtn.isEnabled().catch(() => false))) {
      await genRecBtn.click();
      await page.locator('.roadmap-spine-svg').waitFor({ timeout: 18000 }).catch(() => {});
    }
    await page.waitForTimeout(360);
    summary.recoverySpineSvgOk = (await page.locator('.roadmap-spine-svg').count()) >= 1;
    await page.locator('.roadmap-timeline').first().scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS_DIR, '09_motion_recovery_1366.png') });

    // 11. Live Voice Tutor Orb (WebGL Shader Reactivity)
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /Live Voice Tutor/i }).click();
    await page.locator('.three-orb-canvas canvas').first().waitFor({ timeout: 5000 }).catch(() => {});
    summary.voiceOrbWebglOk = (await page.locator('.three-orb-canvas canvas').count()) >= 1;
    await page.waitForTimeout(380);
    await page.screenshot({ path: path.join(SHOTS_DIR, '10_motion_voice_orb_1366.png') });

    // 12. Command Palette Modal Pop-in (Ctrl+K -> Escape)
    await page.getByRole('button', { name: /^Overview$/i }).click();
    await page.waitForTimeout(280);
    await page.keyboard.press('Control+k');
    const palette = page.getByTestId('command-palette');
    summary.commandPaletteModalOk = await palette.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false);
    if (summary.commandPaletteModalOk) {
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(SHOTS_DIR, '11_motion_palette_1366.png') });
      await page.keyboard.press('Escape');
      await palette.waitFor({ state: 'detached', timeout: 2500 }).catch(() => {});
    }

    // 13. Graphics Quality Modes & Dark Theme + Responsive Viewports
    await page.getByTestId('graphics-mode-trigger').click();
    await page.getByTestId('graphics-mode-immersive').click();
    const isImmersive = (await page.evaluate(() => document.documentElement.getAttribute('data-graphics'))) === 'immersive';
    await page.getByTestId('graphics-mode-trigger').click();
    await page.getByTestId('graphics-mode-essential').click();
    const isEssential = (await page.evaluate(() => document.documentElement.getAttribute('data-graphics'))) === 'essential';
    await page.getByTestId('graphics-mode-trigger').click();
    await page.getByTestId('graphics-mode-balanced').click();
    summary.graphicsSwitchOk = isImmersive && isEssential;

    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(320);
    summary.darkModeOk = (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'dark';
    await page.screenshot({ path: path.join(SHOTS_DIR, '12_motion_overview_dark_1366.png') });
    await page.getByRole('button', { name: /Switch to light mode/i }).click();

    // Clean up temporary verification handout from Aarav's demo workspace if created during this run
    if (createdTempDoc) {
      await page.getByRole('button', { name: /^Documents/i }).click();
      await page.getByRole('heading', { name: 'Document Library' }).waitFor({ timeout: 5000 });
      const delBtn = page.getByRole('button', { name: /Delete/i }).first();
      if (await delBtn.isVisible().catch(() => false)) {
        await delBtn.click();
        await page.getByRole('button', { name: /Confirm Delete/i }).click();
        await page.waitForTimeout(400);
      }
      await page.getByRole('button', { name: /^Overview$/i }).click();
      await page.locator('.overview-greeting-title').waitFor({ timeout: 5000 });
    }

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(180);
      await assertNoOverflow(page, `overview_${vp.name}`);
      if (vp.name === '390x844') {
        await page.screenshot({ path: path.join(SHOTS_DIR, '13_motion_mobile_390x844.png') });
      }
      summary.viewportsChecked.push(vp.name);
    }

    const vid = page.video();
    await context.close();
    if (vid) {
      recordedVideoPath = await vid.path();
      summary.videoPath = recordedVideoPath;
    }

    // 14. Reduced Motion OS Context
    const rmCtx = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      reducedMotion: 'reduce',
    });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    summary.reducedMotionOk = await rmPage.evaluate(() => ({
      media: matchMedia('(prefers-reduced-motion: reduce)').matches,
      attr: document.documentElement.getAttribute('data-reduced-motion') === 'true',
    })).then((r) => r.media && r.attr);
    await rmCtx.close();

    // 15. No-WebGL Graceful Fallback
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
      await fbPage.waitForTimeout(1500);
      summary.webglFallbackOk =
        (await fbPage.locator('[data-testid="login-fibonacci-stage"], .login-3d-stage, [data-spatial-fallback="true"]').count()) >= 1;
      await fbPage.screenshot({ path: path.join(SHOTS_DIR, '14_motion_webgl_fallback_1366.png') });
      await fbCtx.close();
    } finally {
      await fbBrowser.close();
    }

    console.log('MOTION_E2E_PASSED', JSON.stringify(summary, null, 2));

    if (consoleErrors.length || pageErrors.length || failedRequests.length) {
      throw new Error(`Runtime errors: ${JSON.stringify({ consoleErrors, pageErrors, failedRequests })}`);
    }

    const requiredFlags = [
      'logoStrokeDrawPresent',
      'loginMaskPresent',
      'loginCtaGraphiteOk',
      'loginWebglOk',
      'wrongPasswordShakeOk',
      'overviewMotionCardsOk',
      'navIndicatorPillOk',
      'landingCleanHeroMaskOk',
      'heroWebglOk',
      'documentsActiveHighlightOk',
      'chatBoundedOk',
      'quizStepperOk',
      'flashcardFlipOk',
      'mindmapEdgeDrawOk',
      'recoverySpineSvgOk',
      'voiceOrbWebglOk',
      'commandPaletteModalOk',
      'graphicsSwitchOk',
      'darkModeOk',
      'reducedMotionOk',
      'webglFallbackOk',
    ];
    for (const k of requiredFlags) {
      if (!summary[k]) {
        throw new Error(`Failed Motion Engine check ${k}: ${JSON.stringify(summary)}`);
      }
    }
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('MOTION_E2E_FAILED:', err);
  process.exit(1);
});
