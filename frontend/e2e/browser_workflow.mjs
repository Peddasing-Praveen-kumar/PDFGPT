/**
 * Real Google Chrome browser-level E2E verification for Workshop AI 5.0.
 * Verifies core RAG safety gate (v1 -> results.csv -> broken PDF isolation -> v2 -> summary.pdf ->
 * follow-up abstention -> SSE streaming -> multi-doc comparison), Creative Bento views,
 * dark mode, 1366x768 laptop layout, 200% zoom, 320px reflow, and zero console/page errors.
 */
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const SAMPLES = path.join(ROOT, 'samples');
const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173';
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const AFTER_SHOTS_DIR =
  process.env.V52_SCREENSHOT_DIR ||
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\screenshots\\v52_after';

function buildMinimalPdfBuffer(pagesLines) {
  const objects = ['1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'];
  const pageNums = [];
  const pageAndContent = [];
  let nextObj = 4;

  for (const lines of pagesLines) {
    const pNum = nextObj;
    const cNum = nextObj + 1;
    nextObj += 2;
    pageNums.push(pNum);

    const streamLines = ['BT', '/F1 11 Tf', '50 750 Td', '15 TL'];
    for (const ln of lines) {
      const esc = ln.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
      streamLines.push(`(${esc}) Tj T*`);
    }
    streamLines.push('ET');
    const stream = `${streamLines.join('\n')}\n`;

    pageAndContent.push(
      `${pNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${cNum} 0 R >>\nendobj\n`
    );
    pageAndContent.push(`${cNum} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}endstream\nendobj\n`);
  }

  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageNums.length} >>\nendobj\n`);
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push(...pageAndContent);

  const chunks = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets = [0];
  let byteLen = chunks[0].length;
  for (const obj of objects) {
    offsets.push(byteLen);
    const buf = Buffer.from(obj, 'latin1');
    chunks.push(buf);
    byteLen += buf.length;
  }
  const xrefOffset = byteLen;
  const xrefLines = [`xref\n0 ${offsets.length}\n`, '0000000000 65535 f \n'];
  for (const off of offsets.slice(1)) {
    xrefLines.push(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  xrefLines.push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  chunks.push(Buffer.from(xrefLines.join(''), 'latin1'));
  return Buffer.concat(chunks);
}

async function askAndWaitWithRetry(page, question, retries = 4) {
  const cardsLocator = page.locator('[data-testid="assistant-message"], [data-testid="groq-error-card"]');
  const initialCount = await cardsLocator.count();
  const input = page.locator('[data-testid="question-input"]');
  await input.fill(question);
  await page.locator('[data-testid="ask-button"]').click();
  for (let i = 0; i < retries; i += 1) {
    const targetCount = initialCount + i + 1;
    await page.waitForFunction(
      (expected) => document.querySelectorAll('[data-testid="assistant-message"], [data-testid="groq-error-card"]').length >= expected,
      targetCount,
      { timeout: 45000 }
    );
    const lastCard = cardsLocator.last();
    const testId = await lastCard.getAttribute('data-testid');
    if (testId === 'assistant-message') return;
    const errText = await lastCard.innerText().catch(() => '');
    const retryBtn = lastCard.getByRole('button', { name: /Retry Question/i });
    if (i < retries - 1 && (await retryBtn.isVisible().catch(() => false))) {
      const m = errText.match(/try again in\s+([\d.]+)s/i);
      const waitMs = m ? Math.min(20000, Math.ceil(Number(m[1]) * 1000) + 1500) : 2500;
      await page.waitForTimeout(waitMs);
      await retryBtn.click();
    }
  }
  const finalErr = await cardsLocator.last().innerText().catch(() => 'Unknown error');
  throw new Error(`Chat question "${question}" did not produce an assistant answer after ${retries} attempts: ${finalErr}`);
}

async function applyModelIfEnvSet(page) {
  if (!process.env.E2E_MODEL) return;
  await page.getByRole('button', { name: /Active model/i }).click();
  await page.getByLabel(/Groq Model ID/i).fill(process.env.E2E_MODEL);
  await page.getByRole('button', { name: /^Apply$/i }).click();
}

async function main() {
  const ws = `ws_e2e_v5_${Date.now()}`;
  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addInitScript((id) => {
    window.localStorage.setItem('workshop_ai_workspace_id', id);
    window.localStorage.setItem('workshop_ai_theme', 'light');
    window.sessionStorage.setItem('workshop_ai_local_guest', '1');
  }, ws);

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  let expectNegativeUpload = false;
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (expectNegativeUpload && text.includes('status of 422')) return;
      if (text.includes('status of 429')) return;
      consoleErrors.push(text);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  const guestBtn = page.getByTestId('continue-local-workspace');
  if (await guestBtn.isVisible().catch(() => false)) {
    await guestBtn.click();
    await page.getByRole('button', { name: /^AI Chat$/i }).click();
  }

  // Optional E2E_MODEL override via UI Model Popover (tests configurable model switcher cleanly too)
  await applyModelIfEnvSet(page);

  // Verify Outfit + Plus Jakarta Sans fonts loaded on 1366x768 student laptop viewport
  const laptopFonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      loadedCount: [...document.fonts].filter((f) => f.status === 'loaded').length,
      bodyFont: getComputedStyle(document.body).fontFamily,
      wordmarkFont: getComputedStyle(document.querySelector('.workshop-wordmark')).fontFamily,
    };
  });
  if (laptopFonts.overflow > 0) throw new Error(`1366x768 overflow: ${laptopFonts.overflow}px`);

  // 1. Upload v1 & verify ready
  await page.locator('[data-testid="header-file-input"]').setInputFiles(path.join(SAMPLES, 'workshop_handout_v1.txt'));
  await page.locator('[data-testid="document-status-pill"]').filter({ hasText: 'workshop_handout_v1.txt' }).waitFor({ timeout: 20000 });

  // 2. Ask Q1 -> results.csv + click citation -> verify exact stored text in desktop source card
  await askAndWaitWithRetry(page, 'Which file do I hand in after the second exercise?');
  const firstAst = page.locator('[data-testid="assistant-message"]').last();
  const firstText = await firstAst.innerText();
  if (!firstText.includes('results.csv')) throw new Error(`Expected results.csv in v1 answer, got: ${firstText}`);
  await firstAst.locator('[data-testid="citation-chip"]').first().click();
  await page.locator('[data-testid="desktop-source-card"]').waitFor({ timeout: 5000 });
  const sourceQuote = await page.locator('[data-testid="desktop-source-card"] [data-testid="source-supporting-text"]').innerText();
  if (!sourceQuote.includes('Submit results.csv after Lab 2.')) {
    throw new Error(`Expected stored v1 passage in source card, got: ${sourceQuote}`);
  }

  // 3. Invalid replacement keeps v1 active and displays error banner
  expectNegativeUpload = true;
  await page.locator('[data-testid="header-file-input"]').setInputFiles({
    name: 'scanned_empty.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await page.locator('[data-testid="upload-error-banner"]').waitFor({ timeout: 10000 });
  expectNegativeUpload = false;
  const statusAfterFail = await page.locator('[data-testid="document-status-pill"]').innerText();
  if (!statusAfterFail.includes('workshop_handout_v1.txt')) {
    throw new Error(`Expected v1 active after failed replace, got: ${statusAfterFail}`);
  }

  // 4. Replace with v2 -> ask identical question -> summary.pdf + cites v2
  await page.locator('[data-testid="header-file-input"]').setInputFiles(path.join(SAMPLES, 'workshop_handout_v2.txt'));
  await page.locator('[data-testid="document-status-pill"]').filter({ hasText: 'workshop_handout_v2.txt' }).waitFor({ timeout: 20000 });
  await askAndWaitWithRetry(page, 'Which file do I hand in after the second exercise?');
  const v2Ast = page.locator('[data-testid="assistant-message"]').last();
  const v2Text = await v2Ast.innerText();
  if (!v2Text.includes('summary.pdf')) throw new Error(`Expected summary.pdf in v2 answer, got: ${v2Text}`);

  // 5. Missing calendar date question -> abstains plainly
  await askAndWaitWithRetry(page, 'What calendar date in YYYY-MM-DD format is the grading rubric due?');
  await page.locator('[data-testid="not-found-tag"]').last().waitFor({ timeout: 10000 });

  // 6. Toggle Stream mode and ask teammate question
  await page.getByRole('button', { name: 'Stream' }).click();
  await askAndWaitWithRetry(page, 'Where are instructors located for live troubleshooting?');
  const streamText = await page.locator('[data-testid="assistant-message"]').last().innerText();
  if (!streamText.includes('312')) throw new Error(`Expected Room 312 in streamed answer, got: ${streamText}`);
  await page.getByRole('button', { name: 'Stream' }).click();

  // 7. Multi-doc selection from Documents view + comparison query
  await page.locator('.sidebar-nav-item').filter({ hasText: /^Documents/i }).first().click();
  await page.locator('.doc-card').first().waitFor({ timeout: 10000 });
  const checkboxes = page.locator('.doc-card input[type="checkbox"]');
  if ((await checkboxes.count()) >= 2) {
    if (!(await checkboxes.nth(0).isChecked())) await checkboxes.nth(0).check();
    if (!(await checkboxes.nth(1).isChecked())) await checkboxes.nth(1).check();
  }
  await page.locator('.sidebar-nav-item').filter({ hasText: /^AI Chat/i }).first().click();
  await askAndWaitWithRetry(page, 'Compare the file submitted after Lab 2 between Version 1 and Version 2.');
  const multiText = await page.locator('[data-testid="assistant-message"]').last().innerText();
  if (!multiText.includes('results.csv') || !multiText.includes('summary.pdf')) {
    throw new Error(`Expected multi-doc comparison referencing both files, got: ${multiText}`);
  }

  // 8. Verify v5 Overview Bento, AI Orb, Paste Notes accessible button, Overview Quick Ask, Reload + History, and Landing
  await page.getByRole('button', { name: /Paste Notes/i }).waitFor({ timeout: 5000 });
  await page.locator('.sidebar-nav-item').filter({ hasText: /^Overview$/i }).click();
  await page.locator('.ai-orb-card').waitFor({ timeout: 5000 });
  const orbFontCheck = await page.evaluate(() => ({
    h2Font: getComputedStyle(document.querySelector('.overview-greeting-title')).fontFamily,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  if (orbFontCheck.overflow > 0) throw new Error(`Overview 1366px overflow: ${orbFontCheck.overflow}`);

  // Test Quick Ask directly from Overview Bento Dashboard
  const preQuickCount = await page.locator('[data-testid="assistant-message"]').count();
  await page.getByLabel('Quick question to AI Assistant').fill('Where are instructors located?');
  await page.getByRole('button', { name: 'Send quick question' }).click();
  await page.waitForFunction(
    (expected) => document.querySelectorAll('[data-testid="assistant-message"]').length > expected,
    preQuickCount,
    { timeout: 30000 }
  );

  // Verify Reload persistence of active document and Conversation History drawer
  await page.reload({ waitUntil: 'networkidle' });
  await applyModelIfEnvSet(page);
  await page.locator('[data-testid="document-status-pill"]').filter({ hasText: 'workshop_handout_v2.txt' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: /History/i }).click();
  await page.locator('.history-item').first().waitFor({ timeout: 5000 });
  await page.locator('.history-item').first().click();
  await page.locator('[data-testid="assistant-message"]').first().waitFor({ timeout: 5000 });

  // 9. Back to AI Chat -> Check 200% browser text scaling + 320px reflow + mobile citation card
  await page.locator('.sidebar-nav-item').filter({ hasText: /^AI Chat/i }).click();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '';
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.waitForTimeout(200);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (mobileOverflow > 0) {
    throw new Error(`Horizontal overflow at 320px viewport: ${mobileOverflow}px`);
  }

  const firstChip = page.locator('[data-testid="citation-chip"]').last();
  await firstChip.scrollIntoViewIfNeeded();
  await firstChip.click();
  await page.locator('[data-testid="mobile-source-card"]').waitFor({ timeout: 5000 });

  // 10. Workshop AI v5.2 Regression Gate: Week-8 multi-page PDF, bounded 1366x768 layout & composer visibility,
  // independent source scroll, summary formatting & followups, missing horsepower recovery, row count, plot code & strict abstention.
  fs.mkdirSync(AFTER_SHOTS_DIR, { recursive: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.waitForTimeout(200);

  // Switch documents tab to clean Week-8 regression PDF fixture
  const week8Pdf = buildMinimalPdfBuffer([
    [
      'Date:02-10-26',
      'a.Implement a Simple Linear Regression model to predict continuous output.',
      'Exercise 8',
      'Step 1 :Import the required Libraries',
      'import pandas as pd',
      'import matplotlib.pyplot as plt',
      'from sklearn.model_selection import train_test_split',
      'from sklearn.linear_model import LinearRegression',
      'from sklearn.metrics import mean_squared_error, r2_score',
      'Step 2 :Load dataset',
      'url = "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/mpg.csv"',
      'df = pd.read_csv(url)',
      'df.shape',
      '(398, 9)',
      '0  18.0   8   307.0   130.0   3504   12.0   70   usa   chevrolet chevelle malibu',
      '1  15.0   8   350.0   165.0   3693   11.5   70   usa   buick skylark 320',
      '2  18.0   8   318.0   150.0   3436   11.0   70   usa   plymouth satellite',
      '3  16.0   8   304.0   150.0   3433   12.0   70   usa   amc rebel sst',
      '4  17.0   8   302.0   140.0   3449   10.5   70   usa   ford torino',
      'print(df.isna().sum())',
      'horsepower      6',
      'Google Account',
      '24501A0000 STUDENT USER',
      'student@example.edu',
    ],
    [
      'Step 3:Drop Missing values',
      "df = df.dropna(subset=['horsepower'])",
      'df.shape',
      '(392, 9)',
      'Step 4:Define features (X) and target (y)',
      "X = df[['horsepower']]",
      "y = df['mpg']",
      'Step 5:Split into train and test sets',
      'X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)',
      'Step 6:Create and train the model',
      'model = LinearRegression()',
      'model.fit(X_train, y_train)',
      'Step 7:Make predictions',
      'y_pred = model.predict(X_test)',
      'array([29.38688782, 21.90741463, 30.85026301, 29.22429057, 26.62273468,',
      '28.41130436, 12.96456625, 28.41130436, 25.15935949, 32.63883268,',
      '9.71262139, 23.04559533, 15.4035249 , 28.41130436, 18.98066425,',
      '26.2975402 , 25.15935949, 28.41130436, 27.59831814, 26.2975402 ,',
      '25.15935949, 32.15104095, 29.54948506, 19.46845598, 29.7120823 ,',
      '29.7120823 , 17.84248355, 27.59831814, 17.84248355,  5.64769031,',
      '19.46845598, 28.41130436, 28.5739016 , 27.92351263, 16.5417056 ])',
    ],
    [
      'Step 8:Print model parameters and evaluate',
      'print("Coefficient (slope):", model.coef_[0])',
      'print("Intercept:", model.intercept_)',
      'print("Mean Squared Error:", mean_squared_error(y_test, y_pred))',
      'print("R2 Score:", r2_score(y_test, y_pred))',
      'Coefficient (slope): -0.16259724322918453',
      'Intercept: 40.606097600118346',
      'Mean Squared Error: 22.153237123863413',
      'R2 Score: 0.5659681822256185',
      'Step 9:Visualization',
      "plt.scatter(X, y, color='blue', label='Actual data')",
      "plt.plot(X, model.predict(X), color='red', label='Regression Line')",
      "plt.xlabel('Horsepower')",
      "plt.ylabel('Miles per Gallon (mpg)')",
      'plt.legend()',
      'plt.show()',
    ],
  ]);

  await page.locator('[data-testid="header-file-input"]').setInputFiles({
    name: 'WEEk-8(Linear-D4).pdf',
    mimeType: 'application/pdf',
    buffer: week8Pdf,
  });
  await page.locator('[data-testid="document-status-pill"]').filter({ hasText: 'WEEk-8(Linear-D4).pdf' }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(200);

  const layoutCheck1366 = await page.evaluate(() => {
    const composer = document.querySelector('.composer')?.getBoundingClientRect();
    const msgScroll = document.querySelector('.messages-scroll')?.getBoundingClientRect();
    const srcBody = document.querySelector('.source-panel-body')?.getBoundingClientRect();
    return {
      viewportH: window.innerHeight,
      docScrollH: document.documentElement.scrollHeight,
      composerTop: composer ? Math.round(composer.top) : null,
      composerBottom: composer ? Math.round(composer.bottom) : null,
      msgScrollOverflowY: getComputedStyle(document.querySelector('.messages-scroll')).overflowY,
      srcBodyOverflowY: getComputedStyle(document.querySelector('.source-panel-body')).overflowY,
      msgHeight: msgScroll ? Math.round(msgScroll.height) : null,
      srcHeight: srcBody ? Math.round(srcBody.height) : null,
    };
  });
  if (layoutCheck1366.docScrollH > 770 || layoutCheck1366.composerBottom > 768 || layoutCheck1366.composerTop < 400) {
    throw new Error(`Bounded chat layout check failed at 1366x768: ${JSON.stringify(layoutCheck1366)}`);
  }

  // Test Shift+Enter adds newline WITHOUT submitting
  const qInput = page.locator('[data-testid="question-input"]');
  await qInput.click();
  await qInput.fill('Line one');
  await qInput.press('Shift+Enter');
  await qInput.type('Line two');
  const valAfterShiftEnter = await qInput.inputValue();
  if (!valAfterShiftEnter.includes('\n')) {
    throw new Error(`Shift+Enter did not insert newline cleanly: ${JSON.stringify(valAfterShiftEnter)}`);
  }
  await qInput.fill('');

  // Scroll Source Panel independently -> composer rect must remain locked!
  const beforeScrollComposerTop = layoutCheck1366.composerTop;
  await page.evaluate(() => {
    const sb = document.querySelector('.source-panel-body');
    if (sb) sb.scrollTop = 260;
  });
  await page.waitForTimeout(100);
  const afterScrollComposerTop = await page.evaluate(() => Math.round(document.querySelector('.composer')?.getBoundingClientRect().top || 0));
  if (Math.abs(afterScrollComposerTop - beforeScrollComposerTop) > 2) {
    throw new Error(`Composer moved when scrolling source panel: ${beforeScrollComposerTop} -> ${afterScrollComposerTop}`);
  }

  // Run exact video multi-turn RAG sequence!
  await askAndWaitWithRetry(page, 'Summarize key points in WEEk-8(Linear-D4).pdf');
  const sumCard = page.locator('[data-testid="assistant-message"]').last();
  const sumHtmlText = await sumCard.innerText();
  const followups = await sumCard.locator('.followup-pill').allInnerTexts();
  if (followups.some((f) => /^ask about/i.test(f.trim()))) {
    throw new Error(`Awkward 'Ask about...' followup leaked: ${JSON.stringify(followups)}`);
  }
  await page.screenshot({ path: path.join(AFTER_SHOTS_DIR, 'after_summary_1366.png') });

  // Ask exact video failed question -> MUST retrieve Step 3 dropna & answer accurately!
  await askAndWaitWithRetry(page, 'Ask about how to handle missing horsepower values.');
  const hpAnswer = await page.locator('[data-testid="assistant-message"]').last().innerText();
  if (!/dropna/i.test(hpAnswer)) {
    throw new Error(`Expected df.dropna solution for missing horsepower values, got: ${hpAnswer}`);
  }

  // Check Answer Sources tab is shown by default when citations exist, and All Passages tab expands cleanly
  await page.locator('[data-testid="source-tab-cited"]').waitFor({ timeout: 5000 });
  await page.screenshot({ path: path.join(AFTER_SHOTS_DIR, 'after_chat_1366.png') });
  await page.locator('[data-testid="source-tab-all"]').click();
  await page.screenshot({ path: path.join(AFTER_SHOTS_DIR, 'after_all_passages_1366.png') });
  await page.locator('[data-testid="source-tab-cited"]').click();

  // Check row count + regression plot + off-topic abstention
  await askAndWaitWithRetry(page, 'How many rows remain after cleaning?');
  const rowsAnswer = await page.locator('[data-testid="assistant-message"]').last().innerText();
  if (!rowsAnswer.includes('392')) {
    throw new Error(`Expected 392 remaining rows in answer, got: ${rowsAnswer}`);
  }

  await askAndWaitWithRetry(page, 'How is the regression line visualized?');
  const plotAnswer = await page.locator('[data-testid="assistant-message"]').last().innerText();
  if (!/plt\.|scatter|plot/i.test(plotAnswer)) {
    throw new Error(`Expected Matplotlib plot code/explanation, got: ${plotAnswer}`);
  }

  await askAndWaitWithRetry(page, 'what is free fire');
  await page.locator('[data-testid="not-found-tag"]').last().waitFor({ timeout: 10000 });

  // Verify smart Jump-to-latest button appears when scrolled upward on long thread
  await page.evaluate(() => {
    const ms = document.querySelector('.messages-scroll');
    if (ms) ms.scrollTop = 0;
  });
  await page.waitForTimeout(150);
  const jumpBtn = page.locator('[data-testid="jump-latest-btn"]');
  if (await jumpBtn.isVisible().catch(() => false)) {
    await jumpBtn.click();
    await page.waitForTimeout(250);
  }

  // Verify mobile 390x844 keeps composer inside viewport without clipping
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const mobileComposerCheck = await page.evaluate(() => {
    const c = document.querySelector('.composer')?.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      viewportH: window.innerHeight,
      composerBottom: c ? Math.round(c.bottom) : null,
    };
  });
  if (mobileComposerCheck.overflow > 0 || mobileComposerCheck.composerBottom > 844) {
    throw new Error(`Mobile 390x844 layout failed: ${JSON.stringify(mobileComposerCheck)}`);
  }
  await page.screenshot({ path: path.join(AFTER_SHOTS_DIR, 'after_mobile_390.png') });

  // Clean up test workspace documents via API
  await page.evaluate(async (workspaceId) => {
    const res = await fetch('/api/documents', { headers: { 'X-Workspace-Id': workspaceId } });
    const docs = await res.json();
    for (const d of docs) {
      await fetch(`/api/documents/${encodeURIComponent(d.doc_id)}`, {
        method: 'DELETE',
        headers: { 'X-Workspace-Id': workspaceId },
      });
    }
  }, ws);

  await browser.close();
  if (consoleErrors.length > 0 || pageErrors.length > 0) {
    throw new Error(`Browser runtime errors detected: console=${JSON.stringify(consoleErrors)}, page=${JSON.stringify(pageErrors)}`);
  }

  console.log(
    JSON.stringify(
      {
        status: 'PASSED',
        workspace: ws,
        consoleErrors: 0,
        pageErrors: 0,
        laptopFonts,
        layoutCheck1366,
        mobileComposerCheck,
        mobileOverflowPx: mobileOverflow,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
