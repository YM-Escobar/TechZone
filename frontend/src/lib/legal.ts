// Versión vigente de los documentos legales. Debe coincidir con TERMS_VERSION del backend:
// al cambiarla, el registro guarda la nueva versión aceptada.
export const LEGAL_VERSION = '1.0';
export const LEGAL_EFFECTIVE_DATE = '23 de noviembre de 2026';
export const SUPPORT_EMAIL = 'techzone.soporte1@gmail.com';

const COOKIE_NOTICE_KEY = 'tz_cookies_ok';

/** Aviso discreto de cookies y almacenamiento local, solo la primera vez. */
export function mountCookieNotice(): void {
  let seen = false;
  try {
    seen = localStorage.getItem(COOKIE_NOTICE_KEY) === LEGAL_VERSION;
  } catch {
    return;
  }
  if (seen || document.getElementById('cookie-notice')) return;

  const notice = document.createElement('div');
  notice.id = 'cookie-notice';
  notice.setAttribute('role', 'region');
  notice.setAttribute('aria-label', 'Aviso de cookies');
  notice.className =
    'fixed inset-x-3 bottom-3 z-[90] mx-auto flex max-w-xl flex-col gap-3 border border-ink-700 bg-ink-900/95 p-4 text-sm text-ink-200 shadow-2xl shadow-black/50 backdrop-blur sm:flex-row sm:items-center';
  notice.innerHTML = `
    <p class="flex-1 leading-relaxed">
      <span class="label mr-1 text-violet-300">Cookies //</span>
      Guardamos tu sesión en este navegador y usamos servicios de Google (inicio de sesión y reCAPTCHA).
      <a href="/cookies" class="text-violet-300 underline underline-offset-2">Más información sobre cookies</a>.
    </p>
    <button type="button" class="btn-primary shrink-0">Entendido</button>`;
  notice.querySelector('button')!.addEventListener('click', () => {
    try {
      localStorage.setItem(COOKIE_NOTICE_KEY, LEGAL_VERSION);
    } catch {
      /* sin almacenamiento: el aviso vuelve a salir la próxima vez */
    }
    notice.remove();
  });
  document.body.append(notice);
}
