import { expect, test } from '@playwright/test';
import { acceptCookies, fillLogin, hasCredentials, loginByApi } from './helpers';

test.describe('El Builder exige sesión', () => {
  test.skip(!hasCredentials, 'Define E2E_USER y E2E_PASSWORD para correr estas pruebas');

  test.beforeEach(async ({ page }) => {
    await acceptCookies(page);
  });

  test('sin sesión manda al login con mensaje y vuelve al Builder con sus parámetros', async ({ page }) => {
    await page.goto('/builder?items=1,2');

    await expect(page).toHaveURL(/\/login\?next=/);
    expect(new URL(page.url()).searchParams.get('next')).toBe('/builder?items=1,2');
    await expect(page.locator('#login-form [data-alert]')).toHaveText(
      'Inicia sesión para armar tu PC y verificar la compatibilidad.',
    );
    await expect(page.locator('#register-link')).toHaveAttribute('href', /\/registro\?next=%2Fbuilder/);

    await fillLogin(page);

    await page.waitForURL('**/builder?items=1,2');
    await expect(page.locator('.builder-page')).toBeVisible();
    await expect(page.locator('#builder-auth-pending')).toHaveCount(0);
  });

  test('con sesión entra directo sin pasar por el login', async ({ page }) => {
    await loginByApi(page);
    const visited: string[] = [];
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) visited.push(new URL(frame.url()).pathname);
    });

    await page.goto('/builder');

    await expect(page.locator('.builder-page')).toBeVisible();
    expect(visited).not.toContain('/login');
  });

  test('el Builder no se pinta antes de confirmar la sesión', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('tz_access', 'token-vencido'));
    await page.route('**/api/users/me', (route) => route.fulfill({ status: 401, json: { detail: 'No autenticado' } }));
    await page.route('**/api/auth/refresh', (route) => route.fulfill({ status: 401, json: { detail: 'No autenticado' } }));

    await page.goto('/builder');

    await expect(page).toHaveURL(/\/login\?next=%2Fbuilder/);
  });
});
