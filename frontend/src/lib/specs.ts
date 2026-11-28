// Presentación legible de las especificaciones y sugerencias «Compatible con» para la ficha de producto.
import { api, type Page, type Product } from './api';
import { escapeHtml } from './format';

type Specs = Record<string, unknown>;

const LABELS: Record<string, [string, string]> = {
  socket: ['Socket', 'Compatibilidad'], chipset: ['Chipset', 'Compatibilidad'],
  supported_memory_types: ['Memoria compatible', 'Compatibilidad'], memory_type: ['Tipo de memoria', 'Compatibilidad'],
  supported_cpu_models: ['Procesadores compatibles', 'Compatibilidad'], supported_sockets: ['Sockets compatibles', 'Compatibilidad'],
  form_factor: ['Formato', 'General'], interface: ['Interfaz', 'Conexiones'],
  cores: ['Núcleos', 'Rendimiento'], threads: ['Hilos', 'Rendimiento'],
  base_clock_ghz: ['Frecuencia base (GHz)', 'Rendimiento'], boost_clock_ghz: ['Frecuencia turbo (GHz)', 'Rendimiento'],
  max_memory_gb: ['Memoria máxima (GB)', 'Rendimiento'], max_memory_speed_mhz: ['Velocidad de memoria máx. (MHz)', 'Rendimiento'],
  integrated_graphics: ['Gráficos integrados', 'General'], cooler_included: ['Disipador incluido', 'General'],
  performance_tier: ['Nivel de rendimiento (1-10)', 'Rendimiento'],
  memory_slots: ['Ranuras de memoria', 'Conexiones'], sata_ports: ['Puertos SATA', 'Conexiones'],
  pcie_slots_details: ['Ranuras PCIe', 'Conexiones'], m2_slots_details: ['Ranuras M.2', 'Conexiones'],
  capacity_per_module_gb: ['Capacidad por módulo (GB)', 'General'], total_capacity_gb: ['Capacidad total (GB)', 'General'],
  module_count: ['Módulos', 'General'], frequency_mhz: ['Frecuencia (MHz)', 'Rendimiento'],
  cas_latency_cl: ['Latencia (CL)', 'Rendimiento'], memory_profile: ['Perfiles de memoria', 'Rendimiento'],
  storage_type: ['Tipo', 'General'], capacity_gb: ['Capacidad (GB)', 'General'],
  vram_gb: ['Memoria de video (GB)', 'Rendimiento'], length_mm: ['Largo (mm)', 'General'],
  board_power_w: ['Consumo de la tarjeta (W)', 'Energía'], recommended_psu_w: ['Fuente recomendada (W)', 'Energía'],
  power_connectors_required: ['Conectores de energía', 'Energía'], tdp_w: ['TDP (W)', 'Energía'],
  wattage_w: ['Potencia (W)', 'Energía'], certification: ['Certificación', 'Energía'], power_connectors: ['Conectores', 'Energía'],
  cooling_type: ['Tipo de refrigeración', 'General'], radiator_size_mm: ['Radiador (mm)', 'General'],
  tdp_rating_w: ['Capacidad térmica (W)', 'Energía'],
};
const GROUP_ORDER = ['General', 'Rendimiento', 'Compatibilidad', 'Conexiones', 'Energía', 'Otros'];

function formatObject(value: Record<string, unknown>): string {
  if ('type' in value) return `${value.quantity ?? 1}× ${value.type}${value.native === false ? ' (adaptador)' : ''}`;
  if ('model' in value) return String(value.model);
  if ('physical_size' in value) {
    return `${value.quantity ?? 1}× PCIe ${value.generation ?? ''} ${value.physical_size ?? ''}${value.electrical_lanes ? ` (eléctrico x${value.electrical_lanes})` : ''}`.replace(/\s+/g, ' ');
  }
  return Object.entries(value).filter(([, v]) => v !== null && v !== '').map(([k, v]) =>
    Array.isArray(v) ? v.join('/') : typeof v === 'object' ? formatObject(v as Record<string, unknown>) : `${k === 'quantity' ? `${v}×` : v}`).join(' · ');
}

export function formatSpec(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'object' && v ? formatObject(v as Record<string, unknown>) : String(v))).join(', ');
  if (typeof value === 'object') return formatObject(value as Record<string, unknown>);
  return String(value);
}

/** Tabla de especificaciones agrupada y con nombres en español. */
export function specsTable(specs: Specs): string {
  const groups = new Map<string, [string, string][]>();
  for (const [key, value] of Object.entries(specs)) {
    const [label, group] = LABELS[key] ?? [key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), 'Otros'];
    groups.set(group, [...(groups.get(group) ?? []), [label, formatSpec(value)]]);
  }
  return GROUP_ORDER.filter((g) => groups.has(g)).map((group) => `
    <section class="mt-8">
      <h3 class="label mb-2 text-violet-300">${group}</h3>
      <dl class="divide-y divide-ink-800 border-y border-ink-800 text-sm">
        ${groups.get(group)!.map(([label, value]) => `
          <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-2.5">
            <dt class="text-ink-400">${escapeHtml(label)}</dt>
            <dd class="break-words font-mono text-ink-100">${escapeHtml(value)}</dd>
          </div>`).join('')}
      </dl>
    </section>`).join('');
}

const num = (s: Specs, k: string) => Number(s[k] ?? 0);
const names = (s: Specs, k: string) => ((s[k] as { model?: string }[] | undefined) ?? []).map((m) => m.model);

/** Hasta 3 productos de la misma plataforma (otra categoría) que encajan con este, ordenados por precio parecido. */
export async function compatibleWith(product: Product): Promise<{ title: string; items: Product[] } | null> {
  const s = product.specs as Specs;
  const plan: Record<string, { category: string; title: string; ok: (p: Product) => boolean }> = {
    cpu: { category: 'placa_madre', title: 'Placas madre compatibles', ok: (p) => names(p.specs, 'supported_cpu_models').includes(product.name) },
    placa_madre: { category: 'cpu', title: 'Procesadores compatibles', ok: (p) => names(s, 'supported_cpu_models').includes(p.name) },
    ram: { category: 'placa_madre', title: `Placas madre ${String(s.memory_type ?? '')}`, ok: (p) => p.specs.memory_type === s.memory_type },
    gpu: { category: 'fuente', title: 'Fuentes con potencia suficiente', ok: (p) => num(p.specs, 'wattage_w') >= num(s, 'recommended_psu_w') },
    fuente: { category: 'gpu', title: 'Tarjetas gráficas que puede alimentar', ok: (p) => num(p.specs, 'recommended_psu_w') <= num(s, 'wattage_w') },
    refrigeracion: { category: 'cpu', title: 'Procesadores que puede enfriar', ok: (p) => ((s.supported_sockets as string[]) ?? []).includes(String(p.specs.socket)) && (!s.tdp_rating_w || num(p.specs, 'tdp_w') <= num(s, 'tdp_rating_w')) },
    almacenamiento: { category: 'placa_madre', title: 'Placas madre con conexión libre', ok: (p) => ((p.specs.m2_slots_details as unknown[]) ?? []).length > 0 || num(p.specs, 'sata_ports') > 0 },
  };
  const rule = plan[product.category];
  if (!rule) return null;
  const page = await api<Page<Product>>('/products', { query: { category: rule.category, is_builder_eligible: true, limit: 100 }, auth: false });
  const items = page.items.filter(rule.ok)
    .sort((a, b) => Math.abs(Number(a.price) - Number(product.price)) - Math.abs(Number(b.price) - Number(product.price)) || a.id - b.id)
    .slice(0, 3);
  return items.length ? { title: rule.title, items } : null;
}
