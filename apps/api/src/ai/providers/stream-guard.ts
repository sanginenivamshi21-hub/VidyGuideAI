export const STREAM_IDLE_TIMEOUT_MS = 30_000;

export function withIdleTimeout<T>(
  promise: Promise<T>,
  onIdle: () => void = () => {},
  timeoutMs: number = STREAM_IDLE_TIMEOUT_MS,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const idle = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onIdle();
      const err = new Error('Stream idle timeout');
      (err as any).code = 'TIMEOUT';
      reject(err);
    }, timeoutMs);
  });
  const raced = Promise.race([promise, idle]);
  raced.then(
    () => clearTimeout(timer),
    () => clearTimeout(timer),
  );
  return raced;
}
