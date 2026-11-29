import { expect, type Page } from '@playwright/test';

// Credenciales de una cuenta local de pruebas (por ejemplo, el admin de backend/.env)
export const E2E_USER = process.env.E2E_USER ?? '';
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? '';
export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:8000';
export const hasCredentials = Boolean(E2E_USER && E2E_PASSWORD);

/** Acepta el aviso de cookies y oculta la barra de `astro dev`, que no existe en producción. */
export async function preparePage(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('tz_cookies_ok', '1.0');
    } catch {
      // Sin almacenamiento el aviso solo queda visible
    }
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = 'astro-dev-toolbar { display: none !important; }';
      document.head.append(style);
    });
  });
}

/** Completa el formulario de ingreso, incluida la casilla de reCAPTCHA si está activa. */
export async function fillLogin(page: Page): Promise<void> {
  await page.fill('#identifier', E2E_USER);
  await page.fill('#password', E2E_PASSWORD);
  const captcha = page.frameLocator('[data-recaptcha] iframe[title="reCAPTCHA"]');
  if (await page.locator('[data-recaptcha] iframe[title="reCAPTCHA"]').count()) {
    await captcha.locator('#recaptcha-anchor').click();
    await expect(captcha.locator('#recaptcha-anchor')).toHaveAttribute('aria-checked', 'true', { timeout: 10_000 });
  }
  await page.click('#login-form button[type=submit]');
}

/** Inicia sesión por API y deja los tokens en el navegador (para pruebas que no prueban el login). */
export async function loginByApi(page: Page): Promise<void> {
  const response = await page.request.post(`${API_URL}/api/auth/login`, {
    form: { username: E2E_USER, password: E2E_PASSWORD, recaptcha_token: 'e2e' },
  });
  expect(response.ok()).toBeTruthy();
  const tokens = await response.json();
  await page.addInitScript(([access, refresh]) => {
    localStorage.setItem('tz_access', access);
    localStorage.setItem('tz_refresh', refresh);
  }, [tokens.access_token, tokens.refresh_token]);
}
