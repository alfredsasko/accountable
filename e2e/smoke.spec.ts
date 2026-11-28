import { expect, test } from './fixtures'

test('the app opens on the dashboard', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Accountable')
  await expect(page.getByRole('img', { name: 'Accountable' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByText('THURSDAY 2026-11-19')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Good afternoon' })).toBeVisible()
  await expect(page.getByTestId('revenue-won')).toBeVisible()
})
