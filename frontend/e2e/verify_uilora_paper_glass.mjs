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
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\screenshots\\uilora_after';
const VIDEO_DIR =
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\recordings\\uilora';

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
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  if (res.scrollWidth > res.clientWidth + 2) {
    throw new Error(
      `Horizontal overflow on ${label}: scrollWidth=${res.scrollWidth} > clientWidth=${res.clientWidth}`,
    );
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
    paperGlassTokens: {},
    login: {},
    diagnostics: {},
    overview: {},
    navigation: {},
    liveSearch: {},
    studioModules: {},
    stickerDrag: {},
    chatWorkspace: {},
    analytics: {},
    explorerIsolation: {},
    darkTheme: {},
    essentialMode: {},
    mobileDrawer: {},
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
      if (res.status() >= 500) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.addInitScript(() => {
      try {
        window.localStorage.removeItem('workshop_auth_token');
        window.localStorage.setItem('workshop_theme_v1', 'light');
      } catch {
        // Ignore
      }
    });

    // 1. Login View Inspection & Paper Glass Verification
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByTestId('login-view').waitFor({ timeout: 12000 });
    await page.waitForTimeout(450);

    audit.fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      const loaded = Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => `${f.family}:${f.weight}`);
      const h1 = document.querySelector('.retro-login-display, h1');
      const sketch = document.querySelector('.font-sketch');
      const card = document.querySelector('.pg-hybrid-card');
      const cardStyle = card ? getComputedStyle(card) : null;
      return {
        loadedUnique: [...new Set(loaded)],
        hasFredoka: loaded.some((f) => /Fredoka/i.test(f)),
        hasGochiHand: loaded.some((f) => /Gochi Hand/i.test(f)),
        bodyFont: getComputedStyle(document.body).fontFamily,
        loginHeadlineFont: h1 ? getComputedStyle(h1).fontFamily : null,
        sketchFont: sketch ? getComputedStyle(sketch).fontFamily : null,
        hybridCardBorder: cardStyle ? `${cardStyle.borderTopWidth} ${cardStyle.borderTopStyle}` : null,
        hybridCardShadow: cardStyle?.boxShadow || null,
        hybridCardBackdrop: cardStyle?.backdropFilter || cardStyle?.webkitBackdropFilter || 'none',
      };
    });

    // Drag Sticker on Login View to verify Framer Motion drag
    const loginSticker = page.getByTestId('paper-glass-sticker').first();
    if ((await loginSticker.count()) > 0 && (await loginSticker.isVisible())) {
      const box = await loginSticker.boundingBox();
      const beforeT = await loginSticker.evaluate((el) => getComputedStyle(el).transform);
      if (box) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2 + 10, { steps: 4 });
        const duringT = await loginSticker.evaluate((el) => getComputedStyle(el).transform);
        await page.mouse.up();
        await page.waitForTimeout(160);
        const afterT = await loginSticker.evaluate((el) => getComputedStyle(el).transform);
        audit.stickerDrag.login = { beforeT, duringT, afterT, dragged: beforeT !== duringT || beforeT !== afterT };
      }
    }

    // Check Login 3D stage interactivity
    const stageBox = await page.getByTestId('login-fibonacci-stage').boundingBox().catch(() => null);
    const beforeTilt = await page.evaluate(
      () => document.querySelector('.retro-login-3d-cards')?.style.transform || '',
    );
    if (stageBox) {
      await page.mouse.move(stageBox.x + 40, stageBox.y + 40);
      await page.mouse.down();
      await page.mouse.move(stageBox.x + stageBox.width - 40, stageBox.y + stageBox.height - 40, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(180);
    }
    const afterTilt = await page.evaluate(
      () => document.querySelector('.retro-login-3d-cards')?.style.transform || '',
    );
    audit.login = {
      beforeTilt,
      afterTilt,
      stageInteractive: beforeTilt !== afterTilt,
    };

    await assertNoOverflow(page, 'login_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '01_login_1366.png') });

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

    // 2. Overview Verification + Dotted Paper Glass Canvas + DoodleButton Navigation
    audit.diagnostics = await page.evaluate(async () => {
      try {
        const res = await fetch('/api/diagnostics');
        return res.ok ? await res.json() : { status: res.status };
      } catch (e) {
        return { error: String(e) };
      }
    });

    // If the default compact model is currently cooling down from an earlier Groq 429 burst,
    // use the app's UI Model Switcher to switch cleanly to verified openai/gpt-oss-120b.
    const recentFail = audit.diagnostics?.last_failure;
    const retryAfterSec = Number(audit.diagnostics?.rate_limit_headers?.['retry-after'] || 0);
    const failAgeSec = recentFail?.timestamp
      ? (Date.now() - Date.parse(recentFail.timestamp)) / 1000
      : 9999;
    if (
      recentFail?.error_type === 'groq_rate_limit' &&
      recentFail?.model === 'openai/gpt-oss-20b' &&
      failAgeSec < Math.max(retryAfterSec, 120)
    ) {
      const modelTrigger = page.getByTitle('Configure Groq model ID').first();
      if (await modelTrigger.isVisible().catch(() => false)) {
        await modelTrigger.click();
        await page.locator('#model-id-input').waitFor({ state: 'visible', timeout: 5000 });
        await page.locator('#model-id-input').fill('openai/gpt-oss-120b');
        await page.locator('.haven-model-popover').getByRole('button', { name: 'Apply' }).click();
        await page.waitForTimeout(200);
      }
    }

    audit.overview = await page.evaluate(() => {
      const env = document.querySelector('[data-testid="paper-glass-environment"]');
      const envStyle = env ? getComputedStyle(env) : null;
      const blueBlob = document.querySelector('.pg-blob--blue');
      const pinkBlob = document.querySelector('.pg-blob--pink');
      const appShell = document.querySelector('.creative-app-shell');
      const statCards = [...document.querySelectorAll('.haven-stat-card')];
      const visibleStatCards = statCards.filter((el) => parseFloat(getComputedStyle(el).opacity) > 0.9).length;
      const hasAssistant = Boolean(
        document.querySelector('[data-testid="overview-ai-assistant"]') ||
          document.body.innerText.includes('Ask AI Assistant'),
      );
      const activeDoodle = document.querySelector('.pg-doodle-btn.is-active, .sidebar-nav-item.active');
      const activeDoodleStyle = activeDoodle ? getComputedStyle(activeDoodle) : null;
      const activeIcon = activeDoodle?.querySelector('svg');
      const activeIconColor = activeIcon ? getComputedStyle(activeIcon).color : null;
      const greetingSubtitle = document.querySelector('.overview-subtitle, .font-sketch');
      const toolbar = document.querySelector('[data-testid="studio-toolbar"]');
      const tbStyle = toolbar ? getComputedStyle(toolbar) : null;

      return {
        environmentMounted: Boolean(env),
        dottedBgImage: envStyle?.backgroundImage?.includes('radial-gradient') || false,
        blobsMounted: Boolean(blueBlob && pinkBlob),
        bodyBg: getComputedStyle(document.body).backgroundColor,
        transparentShell: appShell ? getComputedStyle(appShell).backgroundColor === 'rgba(0, 0, 0, 0)' : false,
        visibleStatCards,
        hasAssistant,
        activeNavBg: activeDoodleStyle?.backgroundColor || null,
        activeNavIconColor: activeIconColor,
        sketchSubtitleFont: greetingSubtitle ? getComputedStyle(greetingSubtitle).fontFamily : null,
        toolbarBackdrop: tbStyle?.backdropFilter || tbStyle?.webkitBackdropFilter || null,
      };
    });

    await assertNoOverflow(page, 'overview_1366');
    await page.screenshot({ path: path.join(SHOTS_DIR, '02_overview_1366.png') });

    // 2B. Live Toolbar Search without sibling jump + Escape + Clear
    const pasteBtnBefore = await page.locator('.topbar-paste-btn').boundingBox();
    const toolbarSearchInput = page.getByTestId('toolbar-search-input');
    await toolbarSearchInput.fill('Quiz');
    await page.getByTestId('toolbar-search-results').waitFor({ timeout: 5000 });
    const pasteBtnAfter = await page.locator('.topbar-paste-btn').boundingBox();
    const clearBtn = page.getByRole('button', { name: 'Clear search' });
    audit.liveSearch = {
      resultsVisible: await page.getByTestId('toolbar-search-results').isVisible(),
      resultsCount: await page.locator('[data-testid="toolbar-search-results"] button[role="option"]').count(),
      siblingJumpPx:
        pasteBtnBefore && pasteBtnAfter ? Math.round(Math.abs(pasteBtnBefore.x - pasteBtnAfter.x)) : 0,
      hasClearButton: (await clearBtn.count()) > 0,
    };
    if ((await clearBtn.count()) > 0) {
      await clearBtn.click();
    } else {
      await page.keyboard.press('Escape');
      await toolbarSearchInput.fill('');
    }
    await page.waitForTimeout(180);

    // 2C. Learning Studio Hub (9 pastel HybridCards)
    await page.getByRole('button', { name: 'Learning Studio' }).click();
    await page.getByRole('menuitem', { name: 'All Learning Studio' }).click();
    await page.getByTestId('learning-studio-hub').waitFor({ timeout: 8000 });
    await page.waitForTimeout(360);
    audit.studioModules.hubCardCount = await page.locator('[data-testid="learning-studio-hub"] .pg-hybrid-card').count();
    await page.screenshot({ path: path.join(SHOTS_DIR, '03_studio_hub_1366.png') });

    // Ensure at least one document is loaded for Studio tools & RAG Q&A
    const tmpDocPath = path.join(SHOTS_DIR, 'temp_uilora_notes.txt');
    fs.writeFileSync(
      tmpDocPath,
      [
        'Operating Systems Unit: Deadlock and Resource Allocation.',
        'Coffman Conditions: Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait.',
        'Database Normalization: 1NF removes repeating groups, 2NF removes partial dependencies, 3NF removes transitive dependencies.',
        'TCP Three-Way Handshake: SYN -> SYN-ACK -> ACK establishes reliable byte streams.',
        'Spaced Repetition SM-2 schedules review intervals using ease factor adjustments per recall rating.',
      ].join('\n\n'),
      'utf8',
    );
    const existingStatus = await page.getByTestId('document-status-pill').innerText();
    if (/No handout loaded/i.test(existingStatus)) {
      const fileInput = page.getByTestId('header-file-input');
      const uploadRespPromise = page.waitForResponse(
        (res) => res.url().includes('/api/upload') && res.status() < 400,
        { timeout: 18000 },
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

    // 3. Flashcards Studio (Hero Banner + Draggable Sticker + Custom Count 3 + 3D Flip)
    await page.getByRole('button', { name: 'Learning Studio' }).click();
    await page.getByRole('menuitem', { name: 'Flashcards' }).click();
    await page.getByTestId('studio-sidebar-nav').waitFor({ timeout: 8000 });
    await page.waitForTimeout(380);

    const bannerMetrics = await page.evaluate(() => {
      const b = document.querySelector('.retro-studio-banner');
      const h1 = document.querySelector('.retro-banner-title');
      const sticker = document.querySelector('.retro-studio-banner [data-testid="paper-glass-sticker"]');
      return {
        height: b ? Math.round(b.getBoundingClientRect().height) : 0,
        titleFont: h1 ? getComputedStyle(h1).fontFamily : null,
        hasSticker: Boolean(sticker),
      };
    });

    // Test dragging Studio Hero Sticker if present
    const studioSticker = page.locator('.retro-studio-banner [data-testid="paper-glass-sticker"]').first();
    if ((await studioSticker.count()) > 0 && (await studioSticker.isVisible())) {
      const sBox = await studioSticker.boundingBox();
      const sBefore = await studioSticker.evaluate((el) => getComputedStyle(el).transform);
      if (sBox) {
        await page.mouse.move(sBox.x + sBox.width / 2, sBox.y + sBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(sBox.x + sBox.width / 2 + 12, sBox.y + sBox.height / 2 - 8, { steps: 4 });
        const sDuring = await studioSticker.evaluate((el) => getComputedStyle(el).transform);
        await page.mouse.up();
        await page.waitForTimeout(160);
        audit.stickerDrag.studio = { before: sBefore, during: sDuring, dragged: sBefore !== sDuring };
      }
    }

    await page.screenshot({ path: path.join(SHOTS_DIR, '04_flashcards_banner_1366.png') });

    const fcSubmitBtn = page.getByRole('button', { name: /Generate Flashcards/i });
    const qtyInput = page.locator('#fc-count');
    if (await qtyInput.isVisible()) {
      await qtyInput.fill('3');
    }
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/flashcards') && r.status() < 400, { timeout: 25000 }).catch(() => null),
      fcSubmitBtn.click(),
    ]);
    await page.getByTestId('flashcard-3d-stage').waitFor({ timeout: 25000 });
    await page.waitForTimeout(550);

    const fcBannerAfter = await page.evaluate(() => {
      const b = document.querySelector('.retro-studio-banner');
      return {
        height: b ? Math.round(b.getBoundingClientRect().height) : 0,
        compact: Boolean(b?.classList.contains('retro-studio-banner--compact')),
      };
    });

    await page.getByTestId('flashcard-3d-stage').click();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(SHOTS_DIR, '04b_flashcards_active_1366.png') });

    audit.studioModules.flashcards = {
      bannerBeforeHeight: bannerMetrics.height,
      bannerAfterHeight: fcBannerAfter.height,
      collapsedSmoothly: fcBannerAfter.compact && fcBannerAfter.height < bannerMetrics.height,
      titleFont: bannerMetrics.titleFont,
    };

    // 4. Mind Maps Studio (>= 5 nodes)
    await page.getByTestId('studio-sidebar-nav').getByRole('button', { name: 'Mind Maps' }).click();
    await page.locator('.retro-banner-title').waitFor({ timeout: 8000 });
    await page.waitForTimeout(350);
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
        Boolean(document.querySelector('.retro-studio-banner')?.classList.contains('retro-studio-banner--compact')),
      ),
    };
    await page.screenshot({ path: path.join(SHOTS_DIR, '05_mindmap_1366.png') });

    // 5. Visual Lessons Studio
    await page.getByTestId('studio-sidebar-nav').getByRole('button', { name: 'Visual Lessons' }).click();
    await page.locator('.retro-banner-title').waitFor({ timeout: 8000 });
    await page.waitForTimeout(350);
    await page.getByRole('button', { name: 'OS Deadlock' }).click();
    await page.getByTestId('lesson-transport-bar').waitFor({ state: 'visible', timeout: 25000 }).catch(() => null);
    await page.waitForTimeout(450);
    audit.studioModules.lessons = {
      transportVisible: await page.getByTestId('lesson-transport-bar').isVisible().catch(() => false),
      bannerCompact: await page.evaluate(() =>
        Boolean(document.querySelector('.retro-studio-banner')?.classList.contains('retro-studio-banner--compact')),
      ),
    };
    await page.screenshot({ path: path.join(SHOTS_DIR, '06_lessons_1366.png') });

    // 6. Quiz Lab Studio + Generate & Submit Two Topic Quizzes (feeds Analytics Bar & Area curves)
    await page.getByTestId('studio-sidebar-nav').getByRole('button', { name: 'Quiz Lab' }).click();
    await page.locator('.retro-banner-title').waitFor({ timeout: 8000 });
    await page.waitForTimeout(420);
    await page.screenshot({ path: path.join(SHOTS_DIR, '07_quiz_1366.png') });

    for (const [qIdx, topicName] of ['OS Deadlock Conditions'].entries()) {
      const topicField = page.locator('#quiz-topic');
      if (await topicField.isVisible().catch(() => false)) {
        await topicField.fill(topicName);
      }
      const quizCountInput = page.locator('#quiz-count');
      if (await quizCountInput.isVisible().catch(() => false)) {
        await quizCountInput.fill('2');
      }
      const genQuizBtn = page.getByRole('button', { name: /Generate Quiz|Build Quiz|Start Quiz/i }).first();
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/quiz/generate') && r.status() < 400, { timeout: 25000 }).catch(() => null),
        genQuizBtn.click(),
      ]);
      await page.locator('.quiz-runner-card').waitFor({ timeout: 25000 }).catch(() => null);
      await page.waitForTimeout(260);
      if (await page.locator('.quiz-runner-card').isVisible().catch(() => false)) {
        const qCards = page.locator('.quiz-q-card');
        const qNum = await qCards.count();
        for (let i = 0; i < qNum; i += 1) {
          const card = qCards.nth(i);
          const firstOpt = card.locator('label.quiz-option-item').first();
          if ((await firstOpt.count()) > 0) {
            await firstOpt.click();
          } else {
            const txtField = card.locator('input[type="text"], textarea').first();
            if ((await txtField.count()) > 0) {
              await txtField.fill('Mutual Exclusion');
            }
          }
        }
        await Promise.all([
          page.waitForResponse((r) => r.url().includes('/api/quiz/submit') && r.status() < 400, { timeout: 20000 }).catch(() => null),
          page.getByRole('button', { name: /Submit Quiz Answers/i }).click(),
        ]);
        await page.locator('.quiz-results-card').waitFor({ timeout: 20000 }).catch(() => null);
        await page.waitForTimeout(300);
        if (qIdx === 0) {
          await page.screenshot({ path: path.join(SHOTS_DIR, '07b_quiz_results_1366.png') });
        }
      }
    }

    // 7. Reconstructed Paper Glass Chatbot + Live RAG Q&A + SourcePanel Citations
    await page.getByRole('button', { name: 'AI Chat' }).click();
    await page.locator('.composer-box').waitFor({ timeout: 8000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, '08_chat_1366.png') });

    // Collapse SourcePanel -> Ask starter question -> Click [1] citation -> Verify auto-open & highlight
    await page.getByTestId('source-panel-collapse').click();
    await page.waitForTimeout(200);
    const collapsedW = await page.evaluate(
      () => document.querySelector('[data-testid="source-panel"]')?.getBoundingClientRect().width || 0,
    );

    const starterChip = page.locator('.followup-pill').first();
    let chatAnswered = false;
    let chatLatencyMs = null;
    if ((await starterChip.count()) > 0) {
      const tStart = Date.now();
      await starterChip.click();
      await page
        .waitForSelector('.msg-row-assistant .msg-assistant:not(.msg-loading-card), [data-testid="groq-error-card"]', {
          timeout: 24000,
        })
        .catch(() => null);
      chatLatencyMs = Date.now() - tStart;
      await page.waitForTimeout(350);
      chatAnswered = (await page.locator('.msg-row-assistant .msg-assistant:not(.msg-loading-card)').count()) > 0;
    }

    // Multi-turn follow-up requesting structured table/bullets
    let multiTurnAnswered = false;
    const composerInput = page.locator('.composer-textarea, textarea[aria-label*="Ask"], .composer-box textarea').first();
    if (chatAnswered && (await composerInput.count()) > 0) {
      const prevCount = await page.locator('.msg-row-assistant .msg-assistant:not(.msg-loading-card)').count();
      await composerInput.fill('Compare 1NF, 2NF, and 3NF in a concise markdown comparison table with cited sources.');
      await composerInput.press('Enter');
      await page
        .waitForFunction(
          (prev) => document.querySelectorAll('.msg-row-assistant .msg-assistant:not(.msg-loading-card)').length > prev,
          prevCount,
          { timeout: 24000 },
        )
        .catch(() => null);
      await page.waitForTimeout(350);
      multiTurnAnswered =
        (await page.locator('.msg-row-assistant .msg-assistant:not(.msg-loading-card)').count()) > prevCount;
    }

    const firstCite = page.locator('.inline-citation-btn').first();
    let citeClickedOpenedSource = false;
    if ((await firstCite.count()) > 0) {
      await firstCite.click();
      await page.waitForTimeout(350);
      const expW = await page.evaluate(
        () => document.querySelector('[data-testid="source-panel"]')?.getBoundingClientRect().width || 0,
      );
      citeClickedOpenedSource = expW >= 280;
    } else {
      await page.getByTestId('source-panel-expand').click();
      await page.waitForTimeout(250);
    }

    const sourceMetrics = await page.evaluate(() => {
      const sp = document.querySelector('[data-testid="source-panel"]');
      const cp = document.querySelector('.chat-panel');
      const spStyle = sp ? getComputedStyle(sp) : null;
      const spRect = sp?.getBoundingClientRect();
      const cpRect = cp?.getBoundingClientRect();
      const passage = document.querySelector('.indexed-passage-item, .source-cited-card');
      const passageBorder = passage ? getComputedStyle(passage).borderTopWidth : null;
      const msgAssist = document.querySelector('.msg-assistant:not(.msg-loading-card)');
      const composer = document.querySelector('.pg-chat-composer, .composer-box');
      return {
        sourcePanelVisible: Boolean(sp),
        expandedWidth: spRect ? Math.round(spRect.width) : 0,
        zeroOverlapWithChat: Boolean(spRect && cp && cpRect.right <= spRect.left + 4),
        sourceBackdrop: spStyle?.backdropFilter || spStyle?.webkitBackdropFilter || null,
        continuousHairlinePassage: passageBorder === '0px',
        assistantFlatReading: msgAssist ? getComputedStyle(msgAssist).borderRadius === '0px' : null,
        composerBorder: composer ? getComputedStyle(composer).borderTopWidth : null,
        citationActive: Boolean(document.querySelector('[data-citation-active="true"]')),
        renderedTables: document.querySelectorAll('.msg-assistant table').length,
      };
    });

    // Tablet 768x1024 compact slide-over check
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(220);
    const collapseBtnCompact = page.getByTestId('source-panel-collapse');
    if (await collapseBtnCompact.isVisible().catch(() => false)) {
      await collapseBtnCompact.click();
      await page.waitForTimeout(180);
    }
    if ((await firstCite.count()) > 0) {
      await firstCite.click();
      await page.waitForTimeout(280);
    }
    const compactSlideOverWidth = await page.evaluate(
      () => Math.round(document.querySelector('[data-testid="source-panel"]')?.getBoundingClientRect().width || 0),
    );
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(240);

    audit.chatWorkspace = {
      collapsedWidth: Math.round(collapsedW),
      chatAnswered,
      multiTurnAnswered,
      chatLatencyMs,
      citeClickedOpenedSource,
      compactSlideOverWidth,
      ...sourceMetrics,
    };
    await page.screenshot({ path: path.join(SHOTS_DIR, '08b_chat_answer_cite_1366.png') });

    // 8. Documents Library
    await page.locator('aside .sidebar-nav-item[aria-label^="Documents"], aside button[aria-label^="Documents"]').first().click();
    await page.locator('.docs-drop-bento').waitFor({ timeout: 8000 });
    await page.waitForTimeout(360);
    await page.screenshot({ path: path.join(SHOTS_DIR, '09_documents_1366.png') });

    // 9. Analytics View (Recharts Bar <-> Area TimeToggle + PieChart Donut + SketchDot)
    await page.getByRole('button', { name: 'Insights' }).click();
    await page.getByRole('menuitem', { name: 'Learning Analytics' }).click();
    await page.locator('.pg-hybrid-card, .chart-card').first().waitFor({ timeout: 8000 });
    await page.waitForTimeout(450);

    const barCountBefore = await page.locator('.recharts-bar-rectangle').count();
    await page.getByRole('button', { name: 'Area', exact: true }).click();
    await page.waitForTimeout(320);
    const areaCountAfter = await page.locator('.recharts-area-area, .recharts-area-curve').count();
    await page.screenshot({ path: path.join(SHOTS_DIR, '10_analytics_1366.png') });
    await page.getByRole('button', { name: 'Bar', exact: true }).click();
    await page.waitForTimeout(260);
    const pieSlices = await page.locator('.recharts-pie-sector').count();
    audit.analytics = {
      barCountBefore,
      areaCountAfter,
      pieSlices,
      rechartsRendered: (await page.locator('.recharts-surface').count()) >= 1,
    };

    // 10. Dark Theme (#0F172A dotted canvas) & Settings Graphics Modes (Essential vs Cinematic MAX)
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(450);
    audit.darkTheme = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      hasDarkClass: document.documentElement.classList.contains('dark'),
      bg: getComputedStyle(document.body).backgroundColor,
    }));

    await page.getByRole('button', { name: 'Overview' }).click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, '11_dark_overview_1366.png') });

    await page.getByRole('button', { name: 'Learning Studio' }).click();
    await page.getByRole('menuitem', { name: 'Flashcards' }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS_DIR, '11b_dark_flashcards_1366.png') });

    await page.getByRole('button', { name: 'AI Chat' }).click();
    await page.locator('.composer-box').waitFor({ timeout: 8000 });
    await page.waitForTimeout(380);
    await page.screenshot({ path: path.join(SHOTS_DIR, '11c_dark_chat_1366.png') });

    await page.getByRole('button', { name: /Switch to light mode/i }).click();
    await page.waitForTimeout(380);

    // Essential Mode check + Settings screenshot
    await page.getByTestId('graphics-mode-trigger').click();
    await page.waitForTimeout(200);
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
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(SHOTS_DIR, '12_settings_1366.png') });
    await page.getByTestId('graphics-mode-immersive').click();
    await page.waitForTimeout(220);

    // 11. 3D Explorer Separate Route Isolation Verification
    await page.getByTestId('nav-explorer-btn').click();
    await page.waitForTimeout(550);
    audit.explorerIsolation = await page.evaluate(() => ({
      hasArchiveActive: document.body.classList.contains('archive-active'),
    }));
    await page.keyboard.press('Escape');
    const exitOverview = page.getByTestId('archive-exit-overview');
    if (await exitOverview.isVisible().catch(() => false)) {
      await exitOverview.click();
    }
    await page.waitForTimeout(400);

    // 12. All 7 Responsive Viewports Zero-Overflow + Mobile Drawer Escape Test
    await page.getByRole('button', { name: 'Learning Studio' }).click();
    await page.getByRole('menuitem', { name: 'Flashcards' }).click();
    await page.waitForTimeout(300);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(240);
      const ov = await assertNoOverflow(page, `flashcards_${vp.name}`);
      audit.viewports.push({ name: vp.name, ...ov });
      if (vp.name === '320x720') {
        await page.screenshot({ path: path.join(SHOTS_DIR, '13_mobile_320x720.png') });
      }
      if (vp.name === '390x844') {
        await page.locator('.mobile-nav-trigger').click();
        await page.locator('.mobile-drawer').waitFor({ timeout: 5000 });
        await page.waitForTimeout(320);
        const drawerBox = await page.locator('.mobile-drawer').boundingBox();
        await page.screenshot({ path: path.join(SHOTS_DIR, '14_mobile_390_drawer.png') });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(220);
        audit.mobileDrawer = {
          visibleInViewport: Boolean(drawerBox && drawerBox.y < 200 && drawerBox.width > 200),
          closedOnEscape: !(await page.locator('.mobile-drawer').isVisible().catch(() => false)),
        };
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
      hybridCardRendered: Boolean(document.querySelector('.pg-hybrid-card')),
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
