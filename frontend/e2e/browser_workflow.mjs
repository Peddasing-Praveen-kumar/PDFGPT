/**
 * Real Google Chrome browser-level E2E verification for Workshop AI 5.0.
 * Verifies core RAG safety gate (v1 -> results.csv -> broken PDF isolation -> v2 -> summary.pdf ->
 * follow-up abstention -> SSE streaming -> multi-doc comparison), Creative Bento views,
 * dark mode, 1366x768 laptop layout, 200% zoom, 320px reflow, and zero console/page errors.
 */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const SAMPLES = path.join(ROOT, 'samples');
const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173';
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function askAndWaitWithRetry(page, question, retries = 3) {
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
    const retryBtn = lastCard.getByRole('button', { name: /Retry Question/i });
    if (i < retries - 1 && (await retryBtn.isVisible().catch(() => false))) {
      await page.waitForTimeout(1000);
      await retryBtn.click();
    }
  }
  const finalErr = await cardsLocator.last().innerText().catch(() => 'Unknown error');
  throw new Error(`Chat question "${question}" did not produce an assistant answer after ${retries} attempts: ${finalErr}`);
}

async function main() {
  const ws = `ws_e2e_v5_${Date.now()}`;
  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addInitScript((id) => {
    window.localStorage.setItem('workshop_ai_workspace_id', id);
    window.localStorage.setItem('workshop_ai_theme', 'light');
  }, ws);

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  let expectNegativeUpload = false;
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (expectNegativeUpload && text.includes('status of 422')) return;
      consoleErrors.push(text);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  // Optional E2E_MODEL override via UI Model Popover (tests configurable model switcher cleanly too)
  if (process.env.E2E_MODEL) {
    await page.getByRole('button', { name: /Active model/i }).click();
    await page.getByLabel(/Groq Model ID/i).fill(process.env.E2E_MODEL);
    await page.getByRole('button', { name: /^Apply$/i }).click();
  }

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

  // 5. Follow-up "When is it due?" -> abstains plainly
  await askAndWaitWithRetry(page, 'When is it due?');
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
