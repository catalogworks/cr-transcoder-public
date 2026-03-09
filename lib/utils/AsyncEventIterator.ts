export class AsyncEventIterator implements AsyncIterableIterator<string> {
  private queue: string[] = [];
  private resolveQueue: ((value: IteratorResult<string>) => void)[] = [];
  private isDone = false;

  push(data: string) {
    if (this.resolveQueue.length > 0) {
      // biome-ignore lint/style/noNonNullAssertion: <explanation>
      const resolve = this.resolveQueue.shift()!;
      resolve({ value: data, done: false });
    } else {
      this.queue.push(data);
    }
  }

  finish() {
    this.isDone = true;
    for (const resolve of this.resolveQueue) {
      resolve({ value: undefined, done: true });
    }
    this.resolveQueue = [];
  }

  [Symbol.asyncIterator](): AsyncIterableIterator<string> {
    return this;
  }

  async next(): Promise<IteratorResult<string>> {
    if (this.queue.length > 0) {
      // biome-ignore lint/style/noNonNullAssertion: <explanation>
      return { value: this.queue.shift()!, done: false };
    }
    if (this.isDone) {
      return { value: undefined, done: true };
    }
    return new Promise<IteratorResult<string>>((resolve) => {
      this.resolveQueue.push(resolve);
    });
  }
}
