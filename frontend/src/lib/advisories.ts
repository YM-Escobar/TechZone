// Tipos y presentación de asesorías (UI-12 y UI-13).
import type { Build, BuildSummaryUser } from './api';
import { date, escapeHtml, price } from './format';
import { badge, PURPOSE_LABELS } from './ui';

export type AdvisoryStatus = 'pendiente' | 'en_progreso' | 'completada' | 'cancelada';

export interface Advisory {
  id: number;
  title: string;
  purpose: string;
  budget: number;
  preferences: string | null;
  status: AdvisoryStatus;
  user: BuildSummaryUser;
  advisor: BuildSummaryUser | null;
  advisor_notes: string | null;
  recommended_build: Build | null;
  attached_build: Build | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export function advisoryRow(a: Advisory, href: string, showUser = false): string {
  return `
    <a href="${href}" class="panel block p-4 transition-colors hover:border-violet-500/60">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <p class="label">#${a.id} · ${escapeHtml(PURPOSE_LABELS[a.purpose] ?? a.purpose)} · ${price(a.budget)}${showUser ? ` · @${escapeHtml(a.user.username)}` : ''}</p>
          <h3 class="mt-1 truncate font-semibold">${escapeHtml(a.title)}</h3>
        </div>
        ${badge(a.status)}
      </div>
      <p class="mt-2 text-xs text-ink-400">Solicitada el ${date(a.created_at)}${a.advisor ? ` · Asesor: @${escapeHtml(a.advisor.username)}` : ''}</p>
    </a>`;
}

/** Línea de tiempo: solicitada → asignada → respondida / cancelada. */
export function timeline(a: Advisory): string {
  const steps: { label: string; detail: string; done: boolean; tone?: string }[] = [
    { label: 'Solicitada', detail: date(a.created_at), done: true },
    { label: 'Asignada', detail: a.advisor ? `@${a.advisor.username}` : 'Esperando un asesor', done: Boolean(a.advisor) || a.status === 'completada' },
  ];
  if (a.status === 'cancelada') steps.push({ label: 'Cancelada', detail: date(a.updated_at), done: true, tone: 'text-ink-400' });
  else steps.push({ label: 'Respondida', detail: a.completed_at ? date(a.completed_at) : 'Pendiente', done: a.status === 'completada' });
  return `<ol class="grid gap-0" aria-label="Línea de tiempo">
    ${steps.map((s, i) => `
      <li class="relative flex gap-3 pb-5 last:pb-0">
        ${i < steps.length - 1 ? '<span class="absolute left-[7px] top-4 h-full w-px bg-ink-700" aria-hidden="true"></span>' : ''}
        <span class="relative mt-1 size-[15px] shrink-0 rounded-full border-2 ${s.done ? 'border-rose-500 bg-rose-500/30' : 'border-ink-700 bg-ink-900'}" aria-hidden="true"></span>
        <div><p class="text-sm font-semibold ${s.tone ?? (s.done ? 'text-ink-100' : 'text-ink-400')}">${s.label}${s.done ? '<span class="sr-only"> (hecho)</span>' : ''}</p><p class="text-xs text-ink-400">${escapeHtml(s.detail)}</p></div>
      </li>`).join('')}
  </ol>`;
}
