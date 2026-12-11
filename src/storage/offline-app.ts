// Registers the locally built application cache only after recovery is enabled.

/** Installs the production worker and waits until its bundled assets are cached. */
export async function enableOfflineApp(): Promise<void> {
  if (!import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator))
    throw new Error(
      'This browser cannot cache the editor for offline reopening.',
    );
  if (!navigator.onLine) {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing?.active) return;
    throw new Error('The offline editor has not been cached yet.');
  }
  const registration = await navigator.serviceWorker.register(
    new URL('offline-worker.js', document.baseURI),
  );
  const worker =
    registration.installing ?? registration.waiting ?? registration.active;
  if (!worker) throw new Error('The offline editor could not be prepared.');
  if (worker.state === 'activated') return;
  const activeWorker: ServiceWorker = worker;
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(
      () => finish(new Error('The offline editor could not be prepared.')),
      30000,
    );
    /** Removes the worker listener and resolves only after activation. */
    function finish(error?: Error): void {
      clearTimeout(timer);
      activeWorker.removeEventListener('statechange', update);
      if (error) reject(error);
      else resolve();
    }
    /** Detects both a successful cache installation and an install failure. */
    function update(): void {
      if (activeWorker.state === 'activated') finish();
      else if (activeWorker.state === 'redundant')
        finish(new Error('The offline editor could not be prepared.'));
    }
    activeWorker.addEventListener('statechange', update);
    update();
  });
}
