// Inicio de sesión con Google: botón oficial de Google Identity Services (flujo de ID token).
// Si PUBLIC_GOOGLE_CLIENT_ID no está definido, el bloque «o continuar con Google» se oculta.
import { api, ApiError, type Tokens } from './api';
import { confirmDialog } from './dialog';
import { loginWithTokens } from './session';

interface GoogleId {
  initialize(config: Record<string, unknown>): void;
  renderButton(container: HTMLElement, options: Record<string, unknown>): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

export const GOOGLE_CLIENT_ID: string = import.meta.env.PUBLIC_GOOGLE_CLIENT_ID ?? '';

let loader: Promise<GoogleId> | null = null;

function loadGis(): Promise<GoogleId> {
  loader ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => (window.google ? resolve(window.google.accounts.id) : reject(new Error('Google no respondió')));
    script.onerror = () => {
      loader = null;
      reject(new Error('No se pudo cargar el inicio con Google.'));
    };
    document.head.append(script);
  });
  return loader;
}

async function exchange(credential: string, acceptedTerms = false): Promise<void> {
  try {
    const tokens = await api<Tokens>('/auth/google', {
      method: 'POST',
      json: { credential, accepted_terms: acceptedTerms },
      auth: false,
    });
    await loginWithTokens(tokens);
  } catch (error) {
    // 428: cuenta nueva; se pide el consentimiento y se reintenta con el mismo token
    if (error instanceof ApiError && error.status === 428 && !acceptedTerms) {
      const accepted = await confirmDialog({
        title: 'Crear tu cuenta con Google',
        body: 'Vamos a crear tu cuenta de TechZone con los datos de tu cuenta de Google (correo y nombre).',
        checkboxLabel: 'Acepto los <a href="/terminos" target="_blank" rel="noopener" class="text-rose-400 underline">Términos</a> y la <a href="/privacidad" target="_blank" rel="noopener" class="text-rose-400 underline">Política de tratamiento de datos</a>',
        confirmLabel: 'Crear cuenta',
      });
      if (!accepted) throw new Error('Para crear tu cuenta con Google debes aceptar los Términos.');
      return exchange(credential, true);
    }
    throw error;
  }
}

/**
 * Monta el botón de Google en `container`. `section` es el bloque completo (separador «o» incluido),
 * que se oculta si no hay ID de cliente. `onDone` se llama tras iniciar sesión; `onError` con el mensaje.
 */
export function mountGoogleButton(
  section: HTMLElement | null,
  container: HTMLElement | null,
  onDone: () => void,
  onError: (message: string) => void,
): void {
  if (!section || !container) return;
  if (!GOOGLE_CLIENT_ID) {
    section.hidden = true;
    return;
  }
  loadGis()
    .then((gis) => {
      gis.initialize({
        client_id: GOOGLE_CLIENT_ID,
        ux_mode: 'popup',
        callback: ({ credential }: { credential: string }) => {
          exchange(credential).then(onDone).catch((error: Error) => onError(error.message));
        },
      });
      gis.renderButton(container, {
        type: 'standard',
        theme: 'filled_black',
        shape: 'rectangular',
        size: 'large',
        text: 'continue_with',
        locale: 'es',
        logo_alignment: 'left',
        width: Math.min(container.clientWidth || 360, 400),
      });
    })
    .catch((error: Error) => onError(error.message));
}
