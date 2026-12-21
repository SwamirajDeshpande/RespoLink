import { EventEmitter } from 'node:events';

/** In-process domain events (decouples traffic → tracking → requests without import cycles). */
export interface DomainEvents {
  'traffic:changed': { snapshotId: number | null };
  'unit:arrived': { assignmentId: number; requestId: number; unitId: number; phase: 'TO_INCIDENT' | 'TO_DESTINATION' };
  'unit:moving': { assignmentId: number; requestId: number; unitId: number };
}

class TypedEmitter extends EventEmitter {
  emitEvent<K extends keyof DomainEvents>(name: K, payload: DomainEvents[K]): void {
    this.emit(name, payload);
  }
  onEvent<K extends keyof DomainEvents>(name: K, fn: (payload: DomainEvents[K]) => void): void {
    this.on(name, fn);
  }
}

export const domainEvents = new TypedEmitter();
