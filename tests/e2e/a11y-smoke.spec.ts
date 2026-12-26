import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

/**
 * ORCH-010 / Gate G8 — Stage 04 Wave 1 accessibility & responsive smoke checks.
 * Verifies desktop (1440x900) and mobile (390x844) keyboard navigation basics
 * without modifying application state.
 */
test.describe('Stage 04 A11y & Responsive Smoke', () => {
  test('AuthGate renders keyboard-focusable controls at desktop 1440x900', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });

    const bodyText = await page.locator('body').innerText();
    expect(bodyText.trim().length).toBeGreaterThan(0);

    const hasFocusableControl = await page.locator('button, input, a[href]').first().isVisible();
    expect(hasFocusableControl).toBe(true);

    const horizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
    });
    expect(horizontalOverflow).toBe(false);
  });

  test('AuthGate avoids horizontal overflow at mobile 390x844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });

    const horizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
    });
    expect(horizontalOverflow).toBe(false);
  });
});
