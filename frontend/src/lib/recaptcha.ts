// reCAPTCHA v2 casilla «No soy un robot», con tema oscuro.
// Si PUBLIC_RECAPTCHA_SITE_KEY no está definido no se muestra nada y getToken() devuelve null
// (el backend debe tener RECAPTCHA_ENABLED=false en ese caso).

interface Grecaptcha {
  ready(cb: () => void): void;
  render(container: HTMLElement, params: Record<string, unknown>): number;
  getResponse(id?: number): string;
  reset(id?: number): void;
}

declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
    __tzRecaptchaLoaded?: () => void;
  }
}

export const RECAPTCHA_SITE_KEY: string = import.meta.env.PUBLIC_RECAPTCHA_SITE_KEY ?? '';

let loader: Promise<Grecaptcha> | null = null;

function loadScript(): Promise<Grecaptcha> {
  loader ??= new Promise((resolve, reject) => {
    window.__tzRecaptchaLoaded = () => resolve(window.grecaptcha!);
    const script = document.createElement('script');
    script.src = 'https://www.google.com/recaptcha/api.js?onload=__tzRecaptchaLoaded&render=explicit&hl=es';
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      loader = null;
      reject(new Error('No se pudo cargar reCAPTCHA. Revisa tu conexión.'));
    };
    document.head.append(script);
  });
  return loader;
}

export interface RecaptchaWidget {
  /** Token de la casilla; lanza un error legible si falta marcarla. */
  token(): string | null;
  reset(): void;
}

/** Monta la casilla en `container`. Siempre devuelve un objeto usable (no hace nada si no hay clave). */
export function mountRecaptcha(container: HTMLElement | null): RecaptchaWidget {
  if (!RECAPTCHA_SITE_KEY || !container) {
    container?.remove();
    return { token: () => null, reset: () => {} };
  }

  let widgetId: number | null = null;
  container.innerHTML = '<p class="text-xs text-ink-500">Cargando verificación…</p>';
  loadScript()
    .then((grecaptcha) => {
      container.innerHTML = '';
      widgetId = grecaptcha.render(container, { sitekey: RECAPTCHA_SITE_KEY, theme: 'dark' });
    })
    .catch((error: Error) => {
      container.innerHTML = `<p class="text-xs text-danger">${error.message}</p>`;
    });

  return {
    token() {
      const value = widgetId === null ? '' : window.grecaptcha?.getResponse(widgetId) ?? '';
      if (!value) throw new Error('Marca la casilla «No soy un robot».');
      return value;
    },
    reset() {
      if (widgetId !== null) window.grecaptcha?.reset(widgetId);
    },
  };
}
