import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('public assistant adapts to the chosen workspace without sign-in', async ({ page }) => {
  await page.goto('/assistant');
  await expect(page.getByText('Review a possible match', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Waiting for handoff', exact: true }).click();
  await expect(page.getByText('Waiting for the other participant', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'New report', exact: true }).click();
  await page.getByRole('textbox', { name: 'Ask Foundly Assistant' }).fill('I found a wallet');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByText('Start a found report', { exact: true })).toBeVisible();
});

test('keyboard navigation and notification focus', async ({ page }) => {
  await page.goto('/');
  const first = page.getByRole('tab', { name: 'Rimowa Classic' });
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Leica Q2' })).toHaveAttribute('aria-selected', 'true');
  await page.goto('/dashboard');
  const bell = page.getByRole('button', { name: /open notifications/i });
  await bell.click();
  await expect(page.getByRole('button', { name: 'Close notifications' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(bell).toBeFocused();
  await page.goto('/auth');
  await expect(page.getByRole('heading', { name: 'Sign in to Foundly' })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
});

test('two guests receive a candidate and confirm recovery without signing in', async ({ browser, baseURL }) => {
  const openGuest = async (entry: string) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(baseURL + entry);
    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('region', { name: 'Foundly Assistant' })).toBeVisible();
    return { context, page };
  };
  const [owner, finder] = await Promise.all([openGuest('/assistant'), openGuest('/dashboard')]);
  try {
    const fixture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAYUlEQVRYhe3WUQ3AAAxCwVlBAxrwb2kmlnQfl1RAQ+DBk/VX95x/EA+VQuOhSFnP8RNgLIXGQ5GynkMoBlopNB6KlBWHCoxTHVGuNT92P81ioJVC46FIWXGowDjVkU+j8AJaLmFMt4GZTgAAAABJRU5ErkJggg==', 'base64');
    const report = async (page: typeof owner.page, type: 'lost' | 'found') => {
      await page.goto(baseURL + '/report?type=' + type);
      await page.getByLabel('Item Title').fill('Leica Q2 camera');
      await page.getByLabel('Brand / Model').fill('Leica Q2');
      await page.getByLabel('Primary Color & Material').fill('Black');
      await page.getByLabel(type === 'lost' ? 'Last Known Location' : 'Location Found').fill('Campus library');
      await page.locator('#item-datetime').fill('2026-12-10T13:00');
      if (type === 'found') {
        await page.getByLabel('Question for the owner').fill('What are the serial suffix digits?');
        await page.getByLabel('Private answer').fill('8419');
      }
      await page.locator('input[type="file"]:not([capture])').setInputFiles({ name: 'camera-test.png', mimeType: 'image/png', buffer: fixture });
      await expect(page.getByRole('img', { name: 'camera-test.png' })).toBeVisible();
      await page.getByRole('button', { name: `Publish ${type} report` }).click();
      await expect(page.getByRole('status')).toContainText('report saved:');
    };
    await report(owner.page, 'lost');
    const finderReports = await finder.context.request.get(baseURL + '/api/reports');
    expect(await finderReports.json()).toEqual({ reports: [] });
    await report(finder.page, 'found');
    await owner.page.goto(baseURL + '/dashboard');
    await owner.page.getByRole('button', { name: 'Check my matches', exact: true }).click();
    await expect(owner.page.getByRole('link', { name: 'Open match and ownership question' })).toBeVisible();
    await owner.page.goto(baseURL + '/dashboard?notifications=open');
    const alert = owner.page.getByRole('button', { name: /possible match found/i });
    await alert.click();
    await owner.page.getByRole('textbox', { name: 'Your answer' }).fill('wrong');
    await owner.page.getByRole('button', { name: 'Verify & Start Recovery' }).click();
    await expect(owner.page.getByText(/did not match the finder/)).toBeVisible();
    await owner.page.getByRole('textbox', { name: 'Your answer' }).fill('8419');
    await owner.page.getByRole('button', { name: 'Verify & Start Recovery' }).click();
    await owner.page.goto(baseURL + '/recovery');
    await finder.page.goto(baseURL + '/recovery');
    await owner.page.getByRole('button', { name: 'Confirm ready for handoff' }).click();
    await expect(owner.page.getByRole('button', { name: 'Waiting for the other participant' })).toBeDisabled();
    await owner.page.goto(baseURL + '/dashboard');
    const guidance = owner.page.getByRole('region', { name: 'Foundly Assistant' });
    await expect(guidance.getByText('Waiting for the other participant')).toBeVisible();
    await guidance.getByRole('link', { name: 'Open recovery case' }).click();
    await expect(owner.page).toHaveURL(/\/recovery\?case=rec_/);
    await finder.page.getByRole('button', { name: 'Confirm ready for handoff' }).click();
    await finder.page.getByRole('button', { name: 'Confirm item changed hands' }).click();
    await owner.page.reload();
    await owner.page.getByRole('button', { name: 'Confirm item changed hands' }).click();
    await expect(owner.page.getByText('Item reunited and case closed.')).toBeVisible();
  } finally {
    await Promise.all([owner.context.close(), finder.context.close()]);
  }
});
