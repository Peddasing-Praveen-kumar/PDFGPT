import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5174';
const API_URL = process.env.E2E_API_URL || 'http://127.0.0.1:8000';
const CHROME_PATH =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const SHOTS_DIR =
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\screenshots\\lgmax_after';
const VIDEO_DIR =
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\recordings\\lgmax';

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

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  const audit = {
    baseUrl: BASE_URL,
    fonts: {},
    login: {},
    liquidGlass: {},
    uiverseButtons: {},
    studioModules: {},
    explorerIsolation: {},
    darkTheme: {},
    essentialMode: {},
    viewports: [],
    noWebglReducedMotion: {},
    errors: { consoleErrors: 0, pageErrors: 0, failedRequests: 0 },
  };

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

  let createdDocId = null;

  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      recordVideo: { dir: VIDEO_DIR, size: { width: 1366, height: 768 } },
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message || String(err));
    });
    page.on('response', (res) => {
      if (res.status() === 403 || res.status() >= 400) {
        console.warn('[HTTP WARN]', res.status(), res.url());
      }
      if (res.status() >= 500) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    // Clear storage cleanly
    await page.addInitScript(() => {
      try {
        window.localStorage.removeItem('workshop_auth_token');
        window.localStorage.setItem('workshop_theme_v1', 'light');
      } catch {
        // Ignore
      }
    });

    // 1. Login View Inspection & Sign In
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByTestId('login-view').waitFor({ timeout: 12000 });
    await page.waitForTimeout(450);

    // Check webfont readiness
    audit.fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      const loaded = Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => `${f.family}:${f.weight}`);
      const h1 = document.querySelector('.retro-login-display');
      const shellBg = getComputedStyle(document.querySelector('.retro-login-shell')).backgroundColor;
      const paneStyle = getComputedStyle(document.querySelector('.retro-login-form-pane'));
      return {
        loadedUnique: [...new Set(loaded)],
        loginHeadlineFont: h1 ? getComputedStyle(h1).fontFamily : null,
        loginHeadlineSize: h1 ? getComputedStyle(h1).fontSize : null,
        shellBg,
        glassPaneBackdrop: paneStyle.backdropFilter || paneStyle.webkitBackdropFilter || 'none',
      };
    });

    // Pointer drag/move on 3D login sculpture (WebGL Canvas or CSS 3D fallback)
    const stageBox = await page.getByTestId('login-fibonacci-stage').boundingBox();
    const beforeTilt = await page.evaluate(
      () => document.querySelector('.retro-login-3d-cards')?.style.transform || ''
    );
    if (stageBox) {
      await page.mouse.move(stageBox.x + 40, stageBox.y + 40);
      await page.mouse.down();
      await page.mouse.move(stageBox.x + stageBox.width - 40, stageBox.y + stageBox.height - 40, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(180);
    }
    const loginMetrics = await page.evaluate(() => {
      const canvas = document.querySelector('.three-login-canvas canvas');
      const rect = canvas?.getBoundingClientRect();
      return {
        webglRendered: Boolean(canvas && rect && rect.width > 120 && rect.height > 120),
        afterTilt: document.querySelector('.retro-login-3d-cards')?.style.transform || '',
      };
    });
    audit.login = {
      webglRendered: loginMetrics.webglRendered,
      beforeTilt,
      afterTilt: loginMetrics.afterTilt,
      stageInteractive: loginMetrics.webglRendered || beforeTilt !== loginMetrics.afterTilt,
    };

    await assertNoOverflow(page, 'login_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '01_after_login_1366.png') });

    // Sign in via demo student OR local workspace fallback
    const demoBtns = page.locator('.demo-student-btn');
    if ((await demoBtns.count()) > 0) {
      await demoBtns.first().click();
    } else {
      await page.getByTestId('continue-local-workspace').click();
    }

    await page.locator('.overview-greeting-title').waitFor({ timeout: 12000 });
    await page.locator('.haven-stat-card').first().waitFor({ timeout: 8000 });
    await page.waitForTimeout(550);

    // 2. Overview Verification + Liquid Glass StudioToolbar + Live Diagnostics
    audit.diagnostics = await page.evaluate(async () => {
      try {
        const res = await fetch('/api/diagnostics');
        return res.ok ? await res.json() : { status: res.status };
      } catch (e) {
        return { error: String(e) };
      }
    });
    audit.liquidGlass.overview = await page.evaluate(() => {
      const toolbar = document.querySelector('[data-testid="studio-toolbar"]');
      const tbStyle = toolbar ? getComputedStyle(toolbar) : null;
      const appShell = document.querySelector('.creative-app-shell');
      const envEl = document.querySelector('[data-testid="liquid-environment"]');
      const statCards = [...document.querySelectorAll('.haven-stat-card')];
      const visibleStatCards = statCards.filter((el) => parseFloat(getComputedStyle(el).opacity) > 0.9).length;
      const hasAssistant = Boolean(
        document.querySelector('[data-testid="overview-ai-assistant"]') ||
          document.body.innerText.includes('Ask AI Assistant')
      );
      const grads = Array.from(document.querySelectorAll('.lwb-wave-backdrop linearGradient')).map((g) => g.id);
      return {
        liquidEnvironmentMounted: Boolean(envEl),
        transparentAppShell: appShell ? getComputedStyle(appShell).backgroundColor === 'rgba(0, 0, 0, 0)' : false,
        visibleStatCards,
        toolbarBg: tbStyle?.backgroundColor || null,
        toolbarBackdrop: tbStyle?.backdropFilter || tbStyle?.webkitBackdropFilter || null,
        hasAssistant,
        lwbGradientIds: grads,
        lwbGradientIdsUnique: new Set(grads).size === grads.length,
        bodyFont: getComputedStyle(document.body).fontFamily,
      };
    });

    await assertNoOverflow(page, 'overview_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '02_after_overview_1366.png') });

    // 2B. Verify Live Toolbar Search works without sibling layout jump
    const pasteBtnBefore = await page.locator('.topbar-paste-btn').boundingBox();
    const toolbarSearchInput = page.getByTestId('toolbar-search-input');
    await toolbarSearchInput.fill('Quiz');
    await page.getByTestId('toolbar-search-results').waitFor({ timeout: 5000 });
    const pasteBtnAfter = await page.locator('.topbar-paste-btn').boundingBox();
    audit.liquidGlass.liveSearch = {
      resultsVisible: await page.getByTestId('toolbar-search-results').isVisible(),
      resultsCount: await page.locator('[data-testid="toolbar-search-results"] button[role="option"]').count(),
      siblingJumpPx:
        pasteBtnBefore && pasteBtnAfter ? Math.round(Math.abs(pasteBtnBefore.x - pasteBtnAfter.x)) : 0,
    };
    await page.keyboard.press('Escape');
    await toolbarSearchInput.fill('');

    // 2C. Learning Studio Hub (Uniform Liquid Glass 9-module grid)
    await page.getByRole('button', { name: 'Learning Studio' }).click();
    await page.getByRole('menuitem', { name: 'All Learning Studio' }).click();
    await page.getByTestId('learning-studio-hub').waitFor({ timeout: 8000 });
    await page.waitForTimeout(320);
    await page.screenshot({ path: path.join(SHOTS_DIR, '14_after_studio_hub_1366.png') });

    // Upload a real handout via toolbar input so interactive Studio modules work
    const tmpDocPath = path.join(SHOTS_DIR, 'temp_retro_studio_notes.txt');
    fs.writeFileSync(
      tmpDocPath,
      [
        'Operating Systems Unit: Deadlock and Resource Allocation.',
        'Coffman Conditions: Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait.',
        'Database Normalization: 1NF removes repeating groups, 2NF removes partial dependencies, 3NF removes transitive dependencies.',
        'TCP Three-Way Handshake: SYN -> SYN-ACK -> ACK establishes reliable byte streams.',
        'Spaced Repetition SM-2 schedules review intervals using ease factor adjustments per recall rating.',
      ].join('\n\n'),
      'utf8'
    );

    const existingStatus = await page.getByTestId('document-status-pill').innerText();
    if (/No handout loaded/i.test(existingStatus)) {
      const fileInput = page.getByTestId('header-file-input');
      const uploadRespPromise = page.waitForResponse(
        (res) => res.url().includes('/api/upload') && res.status() < 400,
        { timeout: 18000 }
      );
      await fileInput.setInputFiles(tmpDocPath);
      const uploadResp = await uploadRespPromise;
      const upJson = await uploadResp.json().catch(() => ({}));
      createdDocId = upJson.doc_id || null;
      await page.waitForTimeout(450);
    }
    try {
      fs.unlinkSync(tmpDocPath);
    } catch {
      // ignore
    }

    // 3. Navigate to Flashcards Studio & inspect Retro Editorial Banner + Uiverse Wave + Generation + Flip
    await page.getByRole('button', { name: 'Learning Studio' }).click();
    await page.getByRole('menuitem', { name: 'Flashcards' }).click();
    await page.getByTestId('studio-sidebar-nav').waitFor({ timeout: 8000 });
    await page.waitForTimeout(350);

    const fcBannerBefore = await page.evaluate(() => {
      const b = document.querySelector('.retro-studio-banner');
      const h1 = document.querySelector('.retro-banner-title');
      const gradIds = Array.from(document.querySelectorAll('.lwb-wave-backdrop linearGradient')).map((g) => g.id);
      const wavePtr = getComputedStyle(document.querySelector('.lwb-wave-backdrop')).pointerEvents;
      const shellBorder = getComputedStyle(document.querySelector('.creative-app-shell')).backgroundColor;
      return {
        height: b ? b.getBoundingClientRect().height : 0,
        compact: b ? b.classList.contains('retro-studio-banner--compact') : false,
        titleFont: h1 ? getComputedStyle(h1).fontFamily : null,
        gradIds,
        uniqueGradIds: new Set(gradIds).size === gradIds.length,
        wavePointerEvents: wavePtr,
        shellBorder,
      };
    });

    // Capture full Flashcards Hero Banner BEFORE scrolling down, plus hover state on LiquidWaveButton
    await page.screenshot({ path: path.join(SHOTS_DIR, '03_after_flashcards_banner_1366.png') });
    const fcSubmitBtn = page.getByRole('button', { name: /Generate Flashcards/i });
    await fcSubmitBtn.hover();
    await page.waitForTimeout(340);
    await page.screenshot({ path: path.join(SHOTS_DIR, '03b_after_flashcards_button_hover_1366.png') });

    // Generate 3 flashcards to inspect compact collapsed banner + 3D card flip
    const qtyInput = page.locator('#fc-count');
    if (await qtyInput.isVisible()) {
      await qtyInput.fill('3');
    }
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/flashcards') && r.status() < 400, { timeout: 25000 }).catch(() => null),
      fcSubmitBtn.click(),
    ]);
    await page.getByTestId('flashcard-3d-stage').waitFor({ timeout: 25000 });
    await page.waitForTimeout(600);

    const fcBannerAfter = await page.evaluate(() => {
      const b = document.querySelector('.retro-studio-banner');
      return {
        height: b ? b.getBoundingClientRect().height : 0,
        compact: b ? b.classList.contains('retro-studio-banner--compact') : false,
      };
    });

    // Click card to flip
    await page.getByTestId('flashcard-3d-stage').click();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(SHOTS_DIR, '04_after_flashcards_active_1366.png') });

    audit.studioModules.flashcards = {
      bannerBeforeHeight: Math.round(fcBannerBefore.height),
      bannerAfterHeight: Math.round(fcBannerAfter.height),
      collapsedSmoothly: fcBannerAfter.compact && fcBannerAfter.height < fcBannerBefore.height,
      titleFont: fcBannerBefore.titleFont,
    };
    audit.uiverseButtons = {
      gradientIdsCount: fcBannerBefore.gradIds.length,
      uniqueGradIds: fcBannerBefore.uniqueGradIds,
      wavePointerEvents: fcBannerBefore.wavePointerEvents,
    };

    // 4. Navigate to Mind Maps Studio
    await page.getByTestId('studio-sidebar-nav').getByRole('button', { name: 'Mind Maps' }).click();
    await page.locator('.retro-banner-title').waitFor({ timeout: 8000 });
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(SHOTS_DIR, '05_after_mindmap_banner_1366.png') });

    const mmCount = page.locator('#mm-concepts');
    if (await mmCount.isVisible()) {
      await mmCount.fill('8');
    }
    await page.getByRole('button', { name: /Generate Mind Map/i }).click();
    await page.locator('.react-flow__node').first().waitFor({ timeout: 25000 });
    await page.waitForTimeout(450);
    audit.studioModules.mindmap = {
      nodeCount: await page.locator('.react-flow__node').count(),
      bannerCompact: await page.evaluate(() =>
        document.querySelector('.retro-studio-banner')?.classList.contains('retro-studio-banner--compact')
      ),
    };
    await page.screenshot({ path: path.join(SHOTS_DIR, '06_after_mindmap_graph_1366.png') });

    // 5. Navigate to Visual Lesson Studio
    await page.getByTestId('studio-sidebar-nav').getByRole('button', { name: 'Visual Lessons' }).click();
    await page.locator('.retro-banner-title').waitFor({ timeout: 8000 });
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(SHOTS_DIR, '07_after_lessons_banner_1366.png') });

    await page.getByRole('button', { name: 'OS Deadlock' }).click();
    await page.waitForTimeout(250);
    // If preset alone triggers generation, wait for transport bar; otherwise click Build Visual Lesson
    const hasLessonAlready = await page.getByTestId('lesson-transport-bar').isVisible().catch(() => false);
    if (!hasLessonAlready) {
      await Promise.all([
        page
          .waitForResponse((r) => r.url().includes('/api/lessons/generate') && r.status() < 400, {
            timeout: 25000,
          })
          .catch(() => null),
        page.getByTestId('lesson-transport-bar').waitFor({ state: 'visible', timeout: 25000 }).catch(() => null),
      ]);
    }
    await page.waitForTimeout(450);
    audit.studioModules.lessons = {
      transportVisible: await page.getByTestId('lesson-transport-bar').isVisible(),
      bannerCompact: await page.evaluate(() =>
        Boolean(document.querySelector('.retro-studio-banner')?.classList.contains('retro-studio-banner--compact'))
      ),
    };
    await page.screenshot({ path: path.join(SHOTS_DIR, '08_after_lessons_active_1366.png') });

    // 6. Navigate to Quiz Lab
    await page.getByTestId('studio-sidebar-nav').getByRole('button', { name: 'Quiz Lab' }).click();
    await page.locator('.retro-banner-title').waitFor({ timeout: 8000 });
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(SHOTS_DIR, '09_after_quiz_1366.png') });

    // 7. Command Palette & Paste Notes Liquid Glass Modals
    await page.getByTestId('command-palette-trigger').click();
    await page.getByTestId('command-palette').waitFor({ timeout: 5000 });
    await page.waitForTimeout(240);
    audit.liquidGlass.commandPaletteBackdrop = await page.evaluate(() => {
      const el = document.querySelector('.cmd-palette-card');
      const s = el ? getComputedStyle(el) : null;
      return s?.backdropFilter || s?.webkitBackdropFilter || null;
    });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // 8. AI Chat View (Liquid Glass Composer + Real Q&A + SourcePanel Toggle & Citation Auto-Open)
    await page.getByRole('button', { name: 'AI Chat' }).click();
    await page.locator('.composer-box').waitFor({ timeout: 8000 });
    await page.waitForTimeout(320);
    await page.screenshot({ path: path.join(SHOTS_DIR, '10_after_chat_1366.png') });

    // Test Collapse -> Re-open & Real Chatbot Ask + Response Inspection
    await page.getByTestId('source-panel-collapse').click();
    await page.waitForTimeout(180);
    const collapsedW = await page.evaluate(() => document.querySelector('[data-testid="source-panel"]')?.getBoundingClientRect().width || 0);

    const starterChip = page.locator('.followup-pill').first();
    let chatAnswered = false;
    let chatLatencyMs = null;
    if ((await starterChip.count()) > 0) {
      const tStart = Date.now();
      await starterChip.click();
      await page.waitForSelector('.msg-row-assistant .msg-assistant:not(.msg-loading-card), [data-testid="groq-error-card"]', { timeout: 22000 }).catch(() => null);
      chatLatencyMs = Date.now() - tStart;
      await page.waitForTimeout(350);
      chatAnswered = (await page.locator('.msg-row-assistant .msg-assistant:not(.msg-loading-card)').count()) > 0;
    }

    const firstCite = page.locator('.inline-citation-btn').first();
    let citeClickedOpenedSource = false;
    if ((await firstCite.count()) > 0) {
      await firstCite.click();
      await page.waitForTimeout(350);
      const expW = await page.evaluate(() => document.querySelector('[data-testid="source-panel"]')?.getBoundingClientRect().width || 0);
      citeClickedOpenedSource = expW >= 280;
    } else {
      await page.getByTestId('source-panel-expand').click();
      await page.waitForTimeout(250);
    }

    const sourcePanelMetrics = await page.evaluate(() => {
      const sp = document.querySelector('.source-panel');
      const cp = document.querySelector('.chat-panel');
      const spStyle = sp ? getComputedStyle(sp) : null;
      const spRect = sp?.getBoundingClientRect();
      const cpRect = cp?.getBoundingClientRect();
      const firstPassage = document.querySelector('.indexed-passage-item, .source-cited-card');
      const passageBorder = firstPassage ? getComputedStyle(firstPassage).borderTopWidth : null;
      const msgAssist = document.querySelector('.msg-assistant:not(.msg-loading-card)');
      return {
        sourcePanelVisible: Boolean(sp),
        expandedWidth: spRect ? Math.round(spRect.width) : 0,
        zeroOverlapWithChat: Boolean(spRect && cpRect && cpRect.right <= spRect.left + 4),
        sourceBackdrop: spStyle?.backdropFilter || spStyle?.webkitBackdropFilter || null,
        continuousZeroBoxBorder: passageBorder === '0px',
        assistantFlatNoBox: msgAssist ? getComputedStyle(msgAssist).borderRadius === '0px' : null,
      };
    });
    // Multi-turn follow-up + markdown/citation/compact slide-over check
    let multiTurnAnswered = false;
    let compactSlideOverWidth = 0;
    let citationHighlighted = false;
    const composerInput = page.locator('.composer-textarea, textarea[aria-label*="Ask"], .composer-box textarea').first();
    if (chatAnswered && (await composerInput.count()) > 0) {
      const beforeAssistCount = await page.locator('.msg-row-assistant .msg-assistant:not(.msg-loading-card)').count();
      await composerInput.fill('Give a 3-bullet structured breakdown citing exact metrics or stages.');
      await composerInput.press('Enter');
      await page
        .waitForFunction(
          (prev) => document.querySelectorAll('.msg-row-assistant .msg-assistant:not(.msg-loading-card)').length > prev,
          beforeAssistCount,
          { timeout: 22000 },
        )
        .catch(() => null);
      await page.waitForTimeout(300);
      const afterAssistCount = await page.locator('.msg-row-assistant .msg-assistant:not(.msg-loading-card)').count();
      multiTurnAnswered = afterAssistCount > beforeAssistCount;
    }

    // Compact (768x1024) SourcePanel slide-over citation open check
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(200);
    const collapseBtnCompact = page.getByTestId('source-panel-collapse');
    if (await collapseBtnCompact.isVisible().catch(() => false)) {
      await collapseBtnCompact.click();
      await page.waitForTimeout(180);
    }
    if ((await firstCite.count()) > 0) {
      await firstCite.click();
      await page.waitForTimeout(280);
    }
    const compactCheck = await page.evaluate(() => {
      const sp = document.querySelector('[data-testid="source-panel"]');
      const activeCite = document.querySelector('[data-citation-active="true"]');
      return {
        width: sp ? Math.round(sp.getBoundingClientRect().width) : 0,
        activeCite: Boolean(activeCite),
      };
    });
    compactSlideOverWidth = compactCheck.width;
    citationHighlighted = compactCheck.activeCite;
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(240);

    audit.liquidGlass.sourcePanel = {
      ...sourcePanelMetrics,
      collapsedWidth: Math.round(collapsedW),
      chatAnswered,
      multiTurnAnswered,
      chatLatencyMs,
      citeClickedOpenedSource,
      compactSlideOverWidth,
      citationHighlighted,
    };
    await page.screenshot({ path: path.join(SHOTS_DIR, '10b_after_chat_answer_citation_1366.png') });

    // 8B. Document Library & Learning Analytics Optical Inspection
    await page.locator('aside .sidebar-nav-item[aria-label^="Documents"]').click();
    await page.locator('.docs-drop-bento').waitFor({ timeout: 8000 });
    await page.waitForTimeout(360);
    audit.liquidGlass.docsDropZeroOverlap = await page.evaluate(() => {
      const artSvg = document.querySelector('.docs-drop-art svg')?.getBoundingClientRect();
      const copy = document.querySelector('.docs-drop-copy')?.getBoundingClientRect();
      return Boolean(artSvg && copy && artSvg.right <= copy.left + 2);
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, '16_after_documents_1366.png') });

    await page.getByRole('button', { name: 'Insights' }).click();
    await page.getByRole('menuitem', { name: 'Learning Analytics' }).click();
    await page.locator('.chart-card').first().waitFor({ timeout: 8000 });
    await page.waitForTimeout(380);
    await page.screenshot({ path: path.join(SHOTS_DIR, '17_after_analytics_1366.png') });

    // 9. Liquid Theme Sweep + Dark Theme Optical Inspection
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(160);
    const sweepVisibleDuringToggle = await page.getByTestId('liquid-theme-sweep').isVisible().catch(() => false);
    await page.getByRole('button', { name: 'Learning Studio' }).click();
    await page.getByRole('menuitem', { name: 'Flashcards' }).click();
    await page.waitForTimeout(480);
    audit.darkTheme = await page.evaluate(
      (sw) => ({
        theme: document.documentElement.getAttribute('data-theme'),
        bg: getComputedStyle(document.body).backgroundColor,
        sweepVisibleDuringToggle: sw,
      }),
      sweepVisibleDuringToggle,
    );
    await page.screenshot({ path: path.join(SHOTS_DIR, '11_after_dark_flashcards_1366.png') });
    await page.getByRole('button', { name: 'AI Chat' }).click();
    await page.locator('.composer-box').waitFor({ timeout: 8000 });
    await page.waitForTimeout(380);
    await page.screenshot({ path: path.join(SHOTS_DIR, '15_after_dark_chat_1366.png') });
    await page.getByRole('button', { name: /Switch to light mode/i }).click();
    await page.waitForTimeout(420);

    // 10. Graphics Mode Essential & Cinematic MAX Check
    await page.getByTestId('graphics-mode-trigger').click();
    await page.getByTestId('graphics-mode-essential').click();
    await page.waitForTimeout(220);
    audit.essentialMode = await page.evaluate(() => {
      const tb = document.querySelector('[data-testid="studio-toolbar"]');
      return {
        dataGraphics: document.documentElement.getAttribute('data-graphics'),
        toolbarBackdrop: tb ? getComputedStyle(tb).backdropFilter : null,
      };
    });
    await page.getByTestId('graphics-mode-trigger').click();
    await page.waitForTimeout(260);
    audit.liquidGlass.settingsPopover = await page.evaluate(() => {
      const pop = document.querySelector('.haven-settings-popover');
      const footer = document.querySelector('.haven-rail-footer');
      return {
        position: pop ? getComputedStyle(pop).position : null,
        footerWidth: footer ? Math.round(footer.getBoundingClientRect().width) : 0,
        visible: Boolean(pop && pop.getBoundingClientRect().width >= 200),
      };
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, '18_after_settings_1366.png') });
    const maxLabel = await page.getByTestId('graphics-mode-immersive').innerText();
    await page.getByTestId('graphics-mode-immersive').click();
    await page.waitForTimeout(240);
    audit.liquidGlass.cinematicMaxLabel = maxLabel.replace(/\s+/g, ' ').trim();

    // 11. Knowledge Explorer Separate Route Isolation Verification
    await page.getByTestId('nav-explorer-btn').click();
    await page.waitForTimeout(600);
    audit.explorerIsolation = await page.evaluate(() => ({
      hasArchiveActive: document.body.classList.contains('archive-active'),
    }));
    await page.keyboard.press('Escape');
    const exitOverview = page.getByTestId('archive-exit-overview');
    if (await exitOverview.isVisible()) {
      await exitOverview.click();
    }
    await page.waitForTimeout(400);

    // 12. All 7 Responsive Viewports Zero-Overflow Sweep on Studio Flashcards
    await page.getByRole('button', { name: 'Learning Studio' }).click();
    await page.getByRole('menuitem', { name: 'Flashcards' }).click();
    await page.waitForTimeout(300);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(240);
      const ov = await assertNoOverflow(page, `flashcards_${vp.name}`);
      audit.viewports.push({ name: vp.name, ...ov });
      if (vp.name === '390x844') {
        await page.screenshot({ path: path.join(SHOTS_DIR, '12_after_flashcards_mobile_390x844.png') });
      }
      if (vp.name === '320x720') {
        const mobileOverlapCheck = await page.evaluate(() => {
          const trg = document.querySelector('.mobile-nav-trigger')?.getBoundingClientRect();
          const srch = document.querySelector('.retro-live-search-wrap')?.getBoundingClientRect();
          return Boolean(trg && srch && trg.right <= srch.left + 1);
        });
        audit.liquidGlass.mobile320ToolbarNoOverlap = mobileOverlapCheck;
        await page.screenshot({ path: path.join(SHOTS_DIR, '13_after_mobile_320x720.png') });
      }
    }

    const vid = page.video();
    if (createdDocId) {
      await page.evaluate(async (docId) => {
        try {
          const token = window.localStorage.getItem('workshop_auth_token');
          const headers = token ? { Authorization: `Bearer ${token}` } : {};
          await fetch(`/api/documents/${encodeURIComponent(docId)}`, { method: 'DELETE', headers });
        } catch {
          // ignore
        }
      }, createdDocId);
      createdDocId = null;
    }
    await context.close();
    if (vid) {
      audit.videoPath = await vid.path();
    }
  } finally {
    // Cleanup temporary test upload if created
    if (createdDocId) {
      try {
        await fetch(`${API_URL}/api/documents/${encodeURIComponent(createdDocId)}`, {
          method: 'DELETE',
        });
      } catch {
        // best-effort cleanup
      }
    }
    await browser.close();
  }

  // Second Headless Context: Reduced Motion + No-WebGL Fallback Verification
  const fallbackBrowser = await chromium.launch({
    executablePath: fs.existsSync(CHROME_PATH) ? CHROME_PATH : undefined,
    headless: true,
    args: ['--disable-webgl', '--disable-webgl2', '--no-sandbox'],
  });
  try {
    const fbCtx = await fallbackBrowser.newContext({
      viewport: { width: 1366, height: 768 },
      reducedMotion: 'reduce',
    });
    const fbPage = await fbCtx.newPage();
    fbPage.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
    await fbPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await fbPage.getByTestId('login-view').waitFor({ timeout: 10000 });
    audit.noWebglReducedMotion = await fbPage.evaluate(() => ({
      reducedMotionMedia: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      loginStageRendered: Boolean(document.querySelector('[data-testid="login-fibonacci-stage"]')),
      transitionDuration: getComputedStyle(document.querySelector('.lwb-wave-backdrop') || document.body)
        .transitionDuration,
    }));
    await fbCtx.close();
  } finally {
    await fallbackBrowser.close();
  }

  audit.errors = {
    consoleErrors: consoleErrors.length,
    pageErrors: pageErrors.length,
    failedRequests: failedRequests.length,
    details: { consoleErrors, pageErrors, failedRequests },
  };

  console.log(JSON.stringify(audit, null, 2));

  if (consoleErrors.length > 0 || pageErrors.length > 0 || failedRequests.length > 0) {
    throw new Error(`Browser verification detected errors: ${JSON.stringify(audit.errors)}`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
