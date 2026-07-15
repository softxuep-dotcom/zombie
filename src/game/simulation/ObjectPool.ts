export class ObjectPool<T> {
  private readonly available: T[] = []
  private created = 0
  private reused = 0

  acquire(create: () => T): T {
    const value = this.available.pop()
    if (value) {
      this.reused += 1
      return value
    }
    this.created += 1
    return create()
  }

  release(value: T): void {
    this.available.push(value)
  }

  getStats(): { created: number; reused: number; available: number } {
    return { created: this.created, reused: this.reused, available: this.available.length }
  }
}
