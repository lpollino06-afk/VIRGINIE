/**
 * Diffusion d'événements vers les navigateurs ouverts (Server-Sent Events) :
 * nouvel export contrôlé automatiquement, erreur de surveillance du dossier…
 */
import type { ServerEvent } from '@cfs/shared';

type Listener = (e: ServerEvent) => void;

export class EventBus {
  private readonly listeners = new Set<Listener>();

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  emit(e: ServerEvent): void {
    for (const l of this.listeners) {
      try {
        l(e);
      } catch {
        // un navigateur fermé ne doit pas bloquer les autres
      }
    }
  }

  get size(): number {
    return this.listeners.size;
  }
}
