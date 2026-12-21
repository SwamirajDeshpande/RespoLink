/**
 * Binary min-heap keyed by a numeric priority.
 *
 * push / pop are O(log n); peek is O(1). Used by Dijkstra as the min-priority
 * queue. Entries are never decreased in place: Dijkstra pushes a fresh entry
 * and skips stale ones on pop ("lazy deletion"), which keeps the heap simple
 * while preserving the O((V + E) log V) bound.
 */
export class MinHeap<T> {
  private readonly items: { priority: number; seq: number; value: T }[] = [];
  private seq = 0;

  get size(): number {
    return this.items.length;
  }

  isEmpty(): boolean {
    return this.items.length === 0;
  }

  push(value: T, priority: number): void {
    // `seq` gives a stable FIFO order for equal priorities, which makes tie-breaking deterministic.
    this.items.push({ priority, seq: this.seq++, value });
    this.siftUp(this.items.length - 1);
  }

  peek(): { value: T; priority: number } | undefined {
    const top = this.items[0];
    return top ? { value: top.value, priority: top.priority } : undefined;
  }

  pop(): { value: T; priority: number } | undefined {
    const items = this.items;
    if (items.length === 0) return undefined;
    const top = items[0];
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      this.siftDown(0);
    }
    return { value: top.value, priority: top.priority };
  }

  private less(i: number, j: number): boolean {
    const a = this.items[i];
    const b = this.items[j];
    return a.priority < b.priority || (a.priority === b.priority && a.seq < b.seq);
  }

  private swap(i: number, j: number): void {
    const t = this.items[i];
    this.items[i] = this.items[j];
    this.items[j] = t;
  }

  private siftUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  private siftDown(i: number): void {
    const n = this.items.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let smallest = i;
      if (l < n && this.less(l, smallest)) smallest = l;
      if (r < n && this.less(r, smallest)) smallest = r;
      if (smallest === i) break;
      this.swap(i, smallest);
      i = smallest;
    }
  }
}
