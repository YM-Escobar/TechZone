import { expect, test, type Page } from '@playwright/test';
import { preparePage, API_URL, hasCredentials, loginByApi } from './helpers';

async function addProduct(page: Page, category: string, search: string) {
  await page.click(`[data-category="${category}"]`);
  await page.fill('#builder-products-search', search);
  await expect(page.locator('[data-add-product]').first()).toBeVisible();
  await page.locator('[data-add-product]').first().click();
}

/** Builder con sesión, un nombre único y una pieza elegida. */
async function startBuild(page: Page, name: string) {
  await preparePage(page);
  await loginByApi(page);
  await page.goto('/builder');
  await expect(page.locator('.builder-page')).toBeVisible();
  await page.fill('#builder-name', name);
  await addProduct(page, 'cpu', 'Ryzen 5 5600');
}

/** Borra las builds creadas por la prueba para no ensuciar la cuenta. */
async function deleteBuild(page: Page, id: number) {
  const token = await page.evaluate(() => localStorage.getItem('tz_access'));
  await page.request.delete(`${API_URL}/api/builds/${id}`, { headers: { Authorization: `Bearer ${token}` } });
}

test.describe('Guardar y compartir en el Builder', () => {
  test.skip(!hasCredentials, 'Define E2E_USER y E2E_PASSWORD para correr estas pruebas');

  test('guardar avisa dónde quedó y la build aparece en Mis configuraciones', async ({ page }) => {
    const name = `E2E guardar ${Date.now()}`;
    await startBuild(page, name);

    await expect(page.locator('#builder-save')).toHaveText('GUARDAR');
    await page.click('#builder-save');

    const toast = page.locator('.toast', { hasText: 'guardada en Mis configuraciones' });
    await expect(toast).toBeVisible();
    const id = Number((await toast.textContent())?.match(/Build #(\d+)/)?.[1]);
    expect(id).toBeGreaterThan(0);

    // Guardar otra vez actualiza la misma build en lugar de crear otra
    await expect(page.locator('#builder-save')).toHaveText('GUARDAR CAMBIOS');
    await expect(page.locator('#builder-save-hint')).toContainText(`build #${id}`);

    await toast.getByRole('link', { name: 'Ver en Mis configuraciones' }).click();
    await page.waitForURL(`**/mis-configuraciones#build-${id}`);
    await expect(page.locator(`#build-${id}`)).toBeVisible();
    await expect(page.locator(`#build-${id}`)).toContainText(name);

    await deleteBuild(page, id);
  });

  test('compartir guarda, explica, hace pública la build y muestra el enlace', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'El permiso de portapapeles solo se concede en Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const name = `E2E compartir ${Date.now()}`;
    await startBuild(page, name);

    await page.click('#builder-share');
    const dialog = page.locator('#builder-share-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Cualquier persona con el enlace podrá ver esta build (sin tus datos personales)');

    await page.click('#builder-share-confirm');
    await expect(page.locator('#builder-share-status')).toHaveText('ENLACE COPIADO');
    const link = await page.inputValue('#builder-share-link');
    expect(link).toMatch(/\/build\/\d+$/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

    const id = Number(link.split('/').pop());
    await page.click('#builder-share-cancel');
    await expect(page.locator('#builder-save-hint')).toContainText('pública');

    await page.goto(`/build/${id}`);
    await expect(page.locator('body')).toContainText(name);

    await deleteBuild(page, id);
  });

  test('la pestaña «¿Dudas?» no tapa Guardar ni Compartir', async ({ page }) => {
    await startBuild(page, `E2E pestaña ${Date.now()}`);
    const tab = page.locator('#tz-chat-fab');
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      await page.evaluate((f) => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), fraction);
      await page.waitForTimeout(150);
      const tabBox = await tab.boundingBox();
      for (const id of ['#builder-save', '#builder-share', '#builder-panel-toggle']) {
        const box = await page.locator(id).boundingBox();
        if (!tabBox || !box) continue;
        const overlap = tabBox.x < box.x + box.width && tabBox.x + tabBox.width > box.x
          && tabBox.y < box.y + box.height && tabBox.y + tabBox.height > box.y;
        expect(overlap, `${id} tapado al ${fraction * 100} % del scroll`).toBe(false);
      }
    }
  });
});
