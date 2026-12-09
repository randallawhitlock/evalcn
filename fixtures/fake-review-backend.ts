/**
 * A deterministic stand-in for a consumer's save endpoint, for the Review
 * Queue demo and test harness. It waits `delayMs`, then rejects for ids in
 * `failIds` and resolves for every other id. No randomness.
 */
export function createFakeReviewBackend(options: {
  delayMs: number;
  failIds?: ReadonlySet<string>;
}): { save(itemId: string): Promise<void> } {
  return {
    save(itemId) {
      return new Promise<void>((resolve, reject) => {
        setTimeout(() => {
          if (options.failIds?.has(itemId)) {
            reject(new Error(`The fake backend rejected ${itemId}.`));
          } else {
            resolve();
          }
        }, options.delayMs);
      });
    },
  };
}
