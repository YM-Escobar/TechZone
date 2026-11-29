// Emisor mínimo de eventos del Builder. No cambia su comportamiento: solo avisa lo que ya pasa,
// para que otros módulos (visor 3D, «Armar por mí») reaccionen sin duplicar estado.
import type { Product } from '../api';
import type { BuilderCategory, CompatibilityResult, SelectedProduct } from './types';

export interface SelectionChange {
  /** Selección completa después del cambio. */
  selection: SelectedProduct[];
  added: Product[];
  removed: Product[];
  /** Pares (anterior, nueva) cuando cambia la pieza de una categoría de unidad única. */
  replaced: { before: Product; after: Product }[];
  /** true cuando el cambio viene de «Armar por mí» o de cargar una build (secuencia de montaje). */
  bulk: boolean;
}

export interface BuilderEvents {
  selection: SelectionChange;
  diagnostic: CompatibilityResult | null;
  category: BuilderCategory;
}

type Handler<T> = (payload: T) => void;

export class BuilderEmitter {
  private handlers = new Map<keyof BuilderEvents, Set<Handler<never>>>();

  on<K extends keyof BuilderEvents>(event: K, handler: Handler<BuilderEvents[K]>): () => void {
    const set = this.handlers.get(event) ?? new Set();
    set.add(handler as Handler<never>);
    this.handlers.set(event, set);
    return () => set.delete(handler as Handler<never>);
  }

  emit<K extends keyof BuilderEvents>(event: K, payload: BuilderEvents[K]): void {
    this.handlers.get(event)?.forEach((handler) => {
      try {
        (handler as Handler<BuilderEvents[K]>)(payload);
      } catch (error) {
        console.error(`Builder: error en el oyente de «${event}»`, error);
      }
    });
  }
}

/** API pública del Builder ya montado (la usan el visor y «Armar por mí»). */
export interface BuilderController {
  events: BuilderEmitter;
  getSelection(): SelectedProduct[];
  getDiagnostic(): CompatibilityResult | null;
  /** Reemplaza toda la selección con la misma lógica que el clic del usuario. */
  applySelection(products: Product[]): void;
  /** Marca la build propia abierta: «Guardar» la actualiza en lugar de crear otra. */
  setSavedBuild(build: { id: number; is_public: boolean }): void;
  /** Muestra un diagnóstico ya calculado (p. ej. el que devuelve el recomendador). */
  showDiagnostic(result: CompatibilityResult): void;
  setActiveCategory(category: BuilderCategory): void;
}
