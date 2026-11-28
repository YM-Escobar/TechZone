// RN-001: mismas reglas que el backend (app/Schema/user_schema.py → PASSWORD_RULES).
export const PASSWORD_RULES: { test: (value: string) => boolean; label: string }[] = [
  { test: (v) => v.length >= 8, label: '8 caracteres o más' },
  { test: (v) => /[A-Z]/.test(v), label: 'Una mayúscula' },
  { test: (v) => /[a-z]/.test(v), label: 'Una minúscula' },
  { test: (v) => /\d/.test(v), label: 'Un número' },
  { test: (v) => /[^A-Za-z0-9\s]/.test(v), label: 'Un símbolo' },
];

export function passwordIssues(value: string): string[] {
  return PASSWORD_RULES.filter((rule) => !rule.test(value)).map((rule) => rule.label.toLowerCase());
}

/** Lanza un error legible si la contraseña no cumple RN-001 (para validar antes de enviar). */
export function assertStrongPassword(value: string): void {
  const issues = passwordIssues(value);
  if (issues.length) throw new Error(`La contraseña necesita: ${issues.join(', ')}.`);
}

/**
 * Ayuda en vivo bajo el campo: una lista que marca cada requisito al cumplirse.
 * `list` debe ser un <ul> vacío; el input se vincula con aria-describedby.
 */
export function attachPasswordHelp(input: HTMLInputElement, list: HTMLElement): void {
  if (!list.id) list.id = `${input.id}-rules`;
  input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), list.id].filter(Boolean).join(' '));
  list.setAttribute('aria-label', 'Requisitos de la contraseña');
  list.innerHTML = PASSWORD_RULES.map((rule, i) => `
    <li data-rule="${i}" class="flex items-center gap-1.5 text-ink-400">
      <span aria-hidden="true" class="font-mono">○</span><span>${rule.label}</span><span class="sr-only" data-state>: pendiente</span>
    </li>`).join('');

  const update = () => {
    PASSWORD_RULES.forEach((rule, i) => {
      const item = list.querySelector<HTMLElement>(`[data-rule="${i}"]`);
      if (!item) return;
      const ok = rule.test(input.value);
      item.classList.toggle('text-ok', ok);
      item.classList.toggle('text-ink-400', !ok);
      item.querySelector('[aria-hidden]')!.textContent = ok ? '✓' : '○';
      item.querySelector('[data-state]')!.textContent = ok ? ': cumplido' : ': pendiente';
    });
  };
  input.addEventListener('input', update);
  update();
}
