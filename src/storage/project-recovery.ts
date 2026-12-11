// Stores independent recovery snapshots locally in IndexedDB.

/** A workspace contains versioned JSON projects and the active document index. */
export interface RecoveryWorkspace {
  readonly id: string;
  readonly updatedAt: number;
  readonly projects: readonly string[];
  readonly activeIndex: number;
  /** Previous complete snapshots, oldest first; missing in older databases. */
  readonly versions?: readonly RecoveryVersion[];
}

/** One immutable workspace checkpoint, retaining its original project JSON. */
export interface RecoveryVersion {
  readonly id: string;
  readonly updatedAt: number;
  readonly projects: readonly string[];
  readonly activeIndex: number;
}

/** Opens the recovery database without replacing existing records. */
export function openRecoveryStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('2d-design-project-recovery', 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore('workspaces', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Browser storage is unavailable.'));
    request.onblocked = () =>
      reject(new Error('Browser storage is blocked by another tab.'));
  });
}

/** Reads snapshots so a reopened browser can recover the most recent workspace. */
export function readRecoveryWorkspaces(
  db: IDBDatabase,
): Promise<RecoveryWorkspace[]> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('workspaces', 'readonly');
    const request = transaction.objectStore('workspaces').getAll();
    request.onsuccess = () => resolve(request.result as RecoveryWorkspace[]);
    request.onerror = () =>
      reject(request.error ?? new Error('Could not read local recovery.'));
  });
}

/** Atomically replaces one tab's snapshot only after the transaction commits. */
export function writeRecoveryWorkspace(
  db: IDBDatabase,
  workspace: RecoveryWorkspace,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('workspaces', 'readwrite');
    transaction.objectStore('workspaces').put(workspace);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('Could not save local recovery.'));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('Local recovery was interrupted.'));
  });
}
