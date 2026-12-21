import { expect, test, vi } from "vitest";
import { boot, reset, run } from "../../src/engine/workerPool";
import { read } from "../../src/engine/editor";
test("hard cancellation replaces the Worker and rejects stale results", () => {
  const workers: TestWorker[] = [];
  class TestWorker {
    onmessage!: (event: { data: unknown }) => void;
    terminate = vi.fn();
    postMessage = vi.fn();
    constructor() {
      workers.push(this);
    }
    reply(data: unknown) {
      this.onmessage({ data });
    }
  }
  vi.stubGlobal("Worker", TestWorker);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  try {
    boot();
    const first = workers[0]!;
    first.reply({ ready: true, boot: 2 });
    const check = first.postMessage.mock.calls[0]![0];
    run();
    expect(read().busy).toBe(true);
    first.reply({ id: check.id, reason: 4 });
    expect(read().reason).toBe(-1);
    reset();
    expect(first.terminate).toHaveBeenCalledOnce();
    const next = workers[1]!;
    next.reply({ ready: true, boot: 2 });
    const id = next.postMessage.mock.calls[0]![0].id;
    next.reply({ id, reason: 0 });
    first.reply({ id, reason: 4 });
    expect(read().ready).toBe(true);
    expect(read().reason).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("in-flight cancellation queues the latest run until the replacement Worker is ready", () => {
  const workers: TestWorker[] = [];
  class TestWorker {
    onmessage!: (event: { data: unknown }) => void;
    terminate = vi.fn();
    postMessage = vi.fn();
    constructor() {
      workers.push(this);
    }
    reply(data: unknown) {
      this.onmessage({ data });
    }
  }
  vi.stubGlobal("Worker", TestWorker);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  try {
    boot();
    const first = workers[0]!;
    first.reply({ ready: true, boot: 1 });
    run("search");
    expect(read().busy).toBe(true);
    // Simulate Learn clicking an experiment while a search is still in flight:
    // state update triggers reset() (rebooting Worker), then Learn calls run().
    reset();
    expect(read().ready).toBe(false);
    run("generate");
    run("search");
    const replacement = workers[1]!;
    expect(replacement.postMessage).not.toHaveBeenCalled();
    replacement.reply({ ready: true, boot: 1 });
    expect(read().ready).toBe(true);
    expect(read().busy).toBe(true);
    // Only the latest intended action ("search") runs once, with no duplicate check.
    expect(replacement.postMessage).toHaveBeenCalledTimes(1);
    expect(replacement.postMessage.mock.calls[0]![0].action).toBe("search");
    // Cancelling while a queued run is waiting prevents it from firing on ready.
    reset();
    run("search");
    reset();
    const third = workers[2]!;
    third.reply({ ready: true, boot: 1 });
    expect(read().busy).toBe(false);
    expect(third.postMessage).toHaveBeenCalledTimes(1);
    expect(third.postMessage.mock.calls[0]![0].action).toBe("check");
  } finally {
    vi.unstubAllGlobals();
  }
});
