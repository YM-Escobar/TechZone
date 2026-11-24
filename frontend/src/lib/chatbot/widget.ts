// Panel del asistente de preguntas frecuentes (sin IA). Se carga al abrirlo por primera vez.
import { api, ApiError, type Product } from '../api';
import { trapFocus } from '../dialog';
import { escapeHtml, price, productImage } from '../format';

interface ChatLink {
  label: string;
  href: string;
}

interface ChatReply {
  tipo: string;
  respuesta: string;
  enlaces: ChatLink[];
  sugerencias: string[];
  productos: Product[];
}

interface HistoryItem {
  from: 'user' | 'bot';
  text: string;
  reply?: ChatReply;
}

const STORAGE_KEY = 'tz_chat_history';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Markdown limitado: **negrita**, `código`, listas con «- » y enlaces internos [texto](/ruta). */
export function renderLimitedMarkdown(source: string): string {
  const inline = (text: string) =>
    escapeHtml(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`(.+?)`/g, '<code class="font-mono text-violet-200">$1</code>')
      .replace(/\[([^\]]+)\]\((\/[^)\s]*|mailto:[^)\s]+)\)/g, '<a href="$2" class="text-violet-300 underline underline-offset-2">$1</a>');
  const blocks = source.trim().split(/\n{2,}/);
  return blocks.map((block) => {
    const lines = block.split('\n');
    if (lines.every((line) => line.trim().startsWith('- '))) {
      return `<ul class="ml-4 list-disc space-y-1 marker:text-violet-400">${lines.map((l) => `<li>${inline(l.trim().slice(2))}</li>`).join('')}</ul>`;
    }
    return lines.map((line) => line.trim().startsWith('- ')
      ? `<p class="pl-3">• ${inline(line.trim().slice(2))}</p>`
      : `<p>${inline(line)}</p>`).join('');
  }).join('');
}

function loadHistory(): HistoryItem[] {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]') as HistoryItem[];
  } catch {
    return [];
  }
}

function saveHistory(items: HistoryItem[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-40)));
  } catch {
    /* sin almacenamiento: el historial dura lo que dure la página */
  }
}

export function createChat(fab: HTMLButtonElement): { open(): void; close(): void } {
  const panel = document.createElement('section');
  panel.className = 'tz-chat';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'tz-chat-title');
  panel.hidden = true;
  panel.innerHTML = `
    <header class="tz-chat__head">
      <img src="/brand/isotipo.svg" alt="" width="32" height="32" />
      <div class="min-w-0 flex-1">
        <h2 id="tz-chat-title" class="font-mono text-xs font-semibold uppercase tracking-[0.12em]">Asistente TechZone <span class="text-violet-300">// FAQ</span></h2>
        <p class="flex items-center gap-1.5 font-mono text-[11px] text-ink-400"><span class="size-1.5 rounded-full bg-ok shadow-[0_0_6px_var(--color-ok)]" aria-hidden="true"></span>En línea · sin IA</p>
      </div>
      <button type="button" data-chat-close class="grid size-11 place-items-center border border-ink-700 text-xl text-ink-200 hover:border-rose-500" aria-label="Cerrar asistente">×</button>
    </header>
    <div class="tz-chat__log" aria-live="polite" aria-relevant="additions"></div>
    <div class="tz-chat__chips" aria-label="Preguntas sugeridas"></div>
    <form class="tz-chat__form">
      <label class="sr-only" for="tz-chat-input">Escribe tu pregunta</label>
      <input id="tz-chat-input" class="field" maxlength="500" autocomplete="off" placeholder="Pregunta algo: ¿qué es el socket?" />
      <button type="submit" class="btn-primary shrink-0 px-3" aria-label="Enviar pregunta">➤</button>
    </form>
    <p class="tz-chat__legal">Respuestas automáticas sin IA · <a href="/privacidad" class="underline">Privacidad</a> · <a href="/terminos" class="underline">Términos</a></p>`;
  document.body.append(panel);

  const log = panel.querySelector<HTMLElement>('.tz-chat__log')!;
  const chips = panel.querySelector<HTMLElement>('.tz-chat__chips')!;
  const form = panel.querySelector<HTMLFormElement>('form')!;
  const input = panel.querySelector<HTMLInputElement>('input')!;
  let history = loadHistory();
  let release: (() => void) | null = null;
  let busy = false;

  function bubble(item: HistoryItem): string {
    if (item.from === 'user') {
      return `<div class="tz-msg tz-msg--user"><p>${escapeHtml(item.text)}</p></div>`;
    }
    const reply = item.reply;
    const products = reply?.productos?.length ? `<div class="mt-2 grid gap-2">${reply.productos.map((p) => `
      <a href="/producto?id=${p.id}" class="flex items-center gap-3 border border-ink-700 bg-ink-950 p-2 hover:border-violet-400">
        <span class="size-12 shrink-0 overflow-hidden bg-ink-900">${productImage(p, 'text-xs')}</span>
        <span class="min-w-0"><span class="block truncate text-xs font-semibold">${escapeHtml(p.name)}</span>
        <span class="font-mono text-xs text-ink-200">${price(p.price)} · ${p.stock > 0 ? 'con stock' : 'sin stock'}</span></span>
      </a>`).join('')}</div>` : '';
    const links = reply?.enlaces?.length ? `<div class="mt-2 flex flex-wrap gap-2">${reply.enlaces.map((l) => `
      <a href="${escapeHtml(l.href)}" class="tz-chip tz-chip--link">${escapeHtml(l.label)} →</a>`).join('')}</div>` : '';
    const suggestions = reply?.sugerencias?.length ? `<div class="mt-2 flex flex-wrap gap-2">${reply.sugerencias.map((s) => `
      <button type="button" class="tz-chip" data-ask="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('')}</div>` : '';
    return `<div class="tz-msg tz-msg--bot">
      <img src="/brand/isotipo.svg" alt="" width="24" height="24" class="mt-1 shrink-0" />
      <div class="min-w-0 flex-1"><div class="tz-msg__body">${renderLimitedMarkdown(item.text)}</div>${products}${links}${suggestions}</div>
    </div>`;
  }

  function render(): void {
    log.innerHTML = history.map(bubble).join('');
    log.scrollTop = log.scrollHeight;
  }

  async function loadChips(): Promise<void> {
    try {
      const items = await api<string[]>('/chatbot/sugerencias', { query: { ruta: location.pathname }, auth: false });
      chips.innerHTML = items.map((s) => `<button type="button" class="tz-chip" data-ask="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('');
    } catch {
      chips.innerHTML = '';
    }
  }

  async function send(text: string): Promise<void> {
    const message = text.trim();
    if (!message || busy) return;
    busy = true;
    history.push({ from: 'user', text: message });
    render();
    const typing = document.createElement('div');
    typing.className = 'tz-msg tz-msg--bot tz-typing';
    typing.innerHTML = '<span class="sr-only">El asistente está escribiendo</span><span aria-hidden="true">escribiendo<span>.</span><span>.</span><span>.</span></span>';
    log.append(typing);
    log.scrollTop = log.scrollHeight;
    const started = performance.now();
    let reply: ChatReply;
    try {
      reply = await api<ChatReply>('/chatbot/ask', { method: 'POST', json: { mensaje: message, contexto_ruta: location.pathname }, auth: false });
    } catch (error) {
      reply = {
        tipo: 'error',
        respuesta: error instanceof ApiError && error.status === 429 ? error.message : 'No pude responder ahora. Intenta de nuevo en un momento.',
        enlaces: [], sugerencias: [], productos: [],
      };
    }
    // Indicador «escribiendo…» de al menos 300 ms
    const wait = 300 - (performance.now() - started);
    if (wait > 0 && !reduced()) await new Promise((resolve) => setTimeout(resolve, wait));
    typing.remove();
    history.push({ from: 'bot', text: reply.respuesta, reply });
    saveHistory(history);
    render();
    busy = false;
  }

  function open(): void {
    if (!history.length) {
      history = [{ from: 'bot', text: '¡Hola! Soy el asistente de TechZone. Respondo preguntas frecuentes sobre el Builder, tu cuenta, asesorías y más. **No uso inteligencia artificial.**' }];
    }
    render();
    void loadChips();
    panel.hidden = false;
    fab.setAttribute('aria-expanded', 'true');
    document.body.classList.add('tz-chat-open');
    release = trapFocus(panel, close);
    input.focus();
  }

  function close(): void {
    panel.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('tz-chat-open');
    release?.();
    release = null;
    fab.focus();
  }

  panel.querySelector('[data-chat-close]')!.addEventListener('click', close);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = input.value;
    input.value = '';
    void send(value);
  });
  panel.addEventListener('click', (event) => {
    const chip = (event.target as Element).closest<HTMLButtonElement>('[data-ask]');
    if (chip) void send(chip.dataset.ask ?? '');
  });

  return { open, close };
}
