export class RecoveryUnavailable extends Error {
  constructor() {
    super("Sunucu durumu doğrulanamadı. İstek tekrar gönderilmedi.");
  }
}

/** Retry only status reads. Never wrap a command or a provider request. */
export async function readTurnStatus<T>(
  signal: AbortSignal,
  read: (signal: AbortSignal) => Promise<T>,
  pause: (signal: AbortSignal, ms: number) => Promise<void>,
  onFailure: () => void,
) {
  const delays = [800, 1600, 3200];
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      deadline.throwIfAborted();
      const result = await read(deadline);
      deadline.throwIfAborted();
      return result;
    } catch {
      signal.throwIfAborted();
      if (deadline.aborted || attempt >= delays.length) throw new RecoveryUnavailable();
      onFailure();
      try {
        await pause(deadline, delays[attempt]);
      } catch {
        signal.throwIfAborted();
        throw new RecoveryUnavailable();
      }
    }
  }
}
