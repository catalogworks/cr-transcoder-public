import { createScopedClog } from "./logging";

const memoryLogger = createScopedClog("[memoryMonitor]");

export interface MemoryStats {
  heapUsed: number;
  heapTotal: number;
  external: number;
  rss: number;
  heapUsedMB: number;
  heapTotalMB: number;
  externalMB: number;
  rssMB: number;
}

export const getMemoryUsage = (): MemoryStats => {
  const usage = process.memoryUsage();
  return {
    ...usage,
    heapUsedMB: Math.round(usage.heapUsed / 1024 / 1024),
    heapTotalMB: Math.round(usage.heapTotal / 1024 / 1024),
    externalMB: Math.round(usage.external / 1024 / 1024),
    rssMB: Math.round(usage.rss / 1024 / 1024),
  };
};

export const logMemoryUsage = (context: string) => {
  const stats = getMemoryUsage();
  memoryLogger(
    "cyan",
    "observe",
    "info",
    `Memory usage [${context}]: Heap: ${stats.heapUsedMB}MB/${stats.heapTotalMB}MB, RSS: ${stats.rssMB}MB, External: ${stats.externalMB}MB`,
  );
  return stats;
};

export const checkMemoryPressure = (
  context: string,
  maxHeapMB = 1024,
  maxRSSMB = 2048,
): boolean => {
  const stats = getMemoryUsage();
  const isUnderPressure = stats.heapUsedMB > maxHeapMB || stats.rssMB > maxRSSMB;
  
  if (isUnderPressure) {
    memoryLogger(
      "red",
      "observe",
      "warn",
      `High memory usage detected [${context}]: Heap: ${stats.heapUsedMB}MB (max: ${maxHeapMB}MB), RSS: ${stats.rssMB}MB (max: ${maxRSSMB}MB)`,
    );
  }
  
  return isUnderPressure;
};

export const forceGarbageCollection = (context: string) => {
  if (global.gc) {
    memoryLogger("yellow", "observe", "info", `Forcing garbage collection [${context}]`);
    global.gc();
    logMemoryUsage(`${context} - after GC`);
  } else {
    memoryLogger(
      "yellow",
      "observe", 
      "warn",
      `Garbage collection not available [${context}] - run with --expose-gc flag`,
    );
  }
};
