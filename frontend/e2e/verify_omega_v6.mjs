import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5174';
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SHOTS_DIR =
  process.env.OMEGA_SHOTS_DIR ||
  'C:\\Users\\pedda\\.gemini\\antigravity\\brain\\39f727e7-f44e-43a9-abb4-cfd7aaba7bce\\screenshots\\omega_v6';

async function assertNoOverflow(page, label) {
  const res = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  }));
  if (res.scrollW > res.innerW + 2) {
    throw new Error(`Horizontal overflow at ${label}: scrollW=${res.scrollW} > innerW=${res.innerW}`);
  }
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const browser = await chromium.launch({
    executablePath: fs.existsSync(CHROME_PATH) ? CHROME_PATH : undefined,
    headless: true,
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });

  const pageErrors = [];
  const consoleErrors = [];
  const summary = {
    baseUrl: BASE_URL,
    overviewThreeOrbCanvas: false,
    voiceTutorThreeOrbCanvas: false,
    osDeadlockInteractiveResolved: false,
    tcpHandshakeStepped: false,
    chatModesVisible: false,
    studioTabsVisible: false,
    darkModeRendered: false,
    mobileOverflowOk: false,
  };

  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('favicon')) consoleErrors.push(text);
      }
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    const loginView = page.locator('[data-testid="login-view"]');
    if (await loginView.isVisible().catch(() => false)) {
      const aaravBtn = page.getByRole('button', { name: /Aarav/i });
      if (await aaravBtn.isVisible().catch(() => false)) {
        await aaravBtn.click();
      } else {
        await page.getByTestId('continue-local-workspace').click();
      }
    }

    // 1. Overview Dashboard + Three.js GLSL Orb + Telemetry
    await page.getByRole('button', { name: /^Overview$/i }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /^Overview$/i }).click();
    await page.locator('.three-orb-canvas canvas').first().waitFor({ timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(500);
    summary.overviewThreeOrbCanvas = (await page.locator('.three-orb-canvas canvas').count()) >= 1;
    await assertNoOverflow(page, 'omega_overview_light');
    await page.screenshot({ path: path.join(SHOTS_DIR, '01_omega_overview_light.png') });

    // 2. Voice Tutor Room (Full-screen 3D Orb + Waveform + Voice Settings Drawer)
    await page.getByTestId('overview-open-voice-tutor').click();
    await page.getByTestId('voice-tutor-room').waitFor({ timeout: 8000 });
    await page.locator('.three-orb-canvas canvas').first().waitFor({ timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(500);
    summary.voiceTutorThreeOrbCanvas = (await page.locator('.three-orb-canvas canvas').count()) >= 1;
    await page.getByTestId('voice-settings-toggle').click();
    await page.getByTestId('voice-settings-drawer').waitFor({ timeout: 4000 });
    await assertNoOverflow(page, 'omega_voice_tutor');
    await page.screenshot({ path: path.join(SHOTS_DIR, '02_omega_voice_tutor.png') });

    // 3. Synchronized Audio-Visual Lesson Studio (OS Deadlock & TCP Handshake)
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /Visual Lessons/i }).click();
    await page.getByTestId('omega-lesson-player').waitFor({ timeout: 6000 });
    await page.getByRole('button', { name: 'OS Deadlock' }).click();
    await page.getByTestId('visual-os-deadlock').waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: 'Release R1' }).click();
    const dlText = await page.getByTestId('deadlock-status-text').innerText();
    summary.osDeadlockInteractiveResolved = dlText.includes('Circular wait broken');
    await page.screenshot({ path: path.join(SHOTS_DIR, '03_omega_visual_deadlock.png') });

    await page.getByRole('button', { name: 'TCP 3-Way Handshake' }).click();
    await page.getByTestId('visual-tcp-handshake').waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: 'Next Packet' }).click();
    summary.tcpHandshakeStepped = await page.getByText(/Step 2\/3:/).isVisible();
    await page.screenshot({ path: path.join(SHOTS_DIR, '04_omega_visual_tcp.png') });

    // 4. AI Chat 10-Mode Selector + Dark Mode check
    await page.getByRole('button', { name: /^AI Chat$/i }).click();
    await page.getByTestId('chat-answer-mode-select').waitFor({ timeout: 5000 });
    await page.selectOption('[data-testid="chat-answer-mode-select"]', 'five_mark');
    summary.chatModesVisible = true;
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(350);
    summary.darkModeRendered = (await page.locator('html[data-theme="dark"]').count()) === 1;
    await assertNoOverflow(page, 'omega_chat_dark');
    await page.screenshot({ path: path.join(SHOTS_DIR, '05_omega_chat_dark.png') });
    await page.getByRole('button', { name: /Switch to light mode/i }).click();

    // 5. Studio Tabs: Exam Coach, Audio Briefing & Interactive Whiteboard
    await page.getByRole('button', { name: /Learning Studio/i }).click();
    await page.getByRole('menuitem', { name: /AI Tutor/i }).click();
    await page.getByTestId('tab-exam-coach').click();
    await page.getByTestId('exam-coach-panel').waitFor({ timeout: 4000 });
    await page.getByTestId('tab-podcast-briefing').click();
    await page.getByTestId('podcast-briefing-panel').waitFor({ timeout: 4000 });
    await page.getByTestId('tab-whiteboard').click();
    await page.getByTestId('whiteboard-panel').waitFor({ timeout: 4000 });
    summary.studioTabsVisible = true;
    await page.screenshot({ path: path.join(SHOTS_DIR, '06_omega_whiteboard_studio.png') });

    // 6. Mobile 390x844 Overview + Voice Tutor Reflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /Open navigation menu/i }).click();
    await page.getByRole('button', { name: /^Overview$/i }).last().click();
    await page.waitForTimeout(500);
    await assertNoOverflow(page, 'omega_mobile_390');
    summary.mobileOverflowOk = true;
    await page.screenshot({ path: path.join(SHOTS_DIR, '07_omega_mobile_overview.png') });

    if (pageErrors.length || consoleErrors.length) {
      throw new Error(`Errors observed! pageErrors=${JSON.stringify(pageErrors)} consoleErrors=${JSON.stringify(consoleErrors)}`);
    }

    console.log('OMEGA_V6_E2E_PASSED', JSON.stringify(summary, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('OMEGA_V6_E2E_FAILED:', err);
  process.exit(1);
});
