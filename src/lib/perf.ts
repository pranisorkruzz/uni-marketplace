import { AsyncLocalStorage } from "node:async_hooks";

type PerfStats = { queries: number; sqlMs: number };

const perfStorage = new AsyncLocalStorage<PerfStats>();

export function recordQueryDuration(ms: number) {
  const stats = perfStorage.getStore();
  if (!stats) return;
  stats.queries += 1;
  stats.sqlMs += ms;
}

export function withPerf<A extends unknown[], R>(
  name: string,
  handler: (...args: A) => R,
): (...args: A) => Promise<Awaited<R>> {
  if (process.env.PERF_LOG !== "1") {
    return handler as (...args: A) => Promise<Awaited<R>>;
  }
  return async (...args: A): Promise<Awaited<R>> => {
    const stats: PerfStats = { queries: 0, sqlMs: 0 };
    return perfStorage.run(stats, async (): Promise<Awaited<R>> => {
      const startedAt = performance.now();
      try {
        const result: Awaited<R> = await (handler(...args) as Promise<Awaited<R>>);
        return result;
      } finally {
        const totalMs = Math.round(performance.now() - startedAt);
        console.info(
          `[perf] ${name} total=${totalMs}ms queries=${stats.queries} sql=${Math.round(stats.sqlMs)}ms`,
        );
      }
    });
  };
}
