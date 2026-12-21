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
    const request = indexedDB.open('2d-design-project-recovery', 2);
    request.onupgradeneeded = (event) => {
      const store =
        event.oldVersion === 0
          ? request.result.createObjectStore('workspaces', { keyPath: 'id' })
          : request.transaction!.objectStore('workspaces');
      store.createIndex('updatedAt', 'updatedAt');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Browser storage is unavailable.'));
    request.onblocked = () =>
      reject(new Error('Browser storage is blocked by another tab.'));
  });
}

/** Reads one workspace by ID or the newest checkpoint without loading unrelated projects. */
export function readWorkspace(
  db: IDBDatabase,
  id?: string,
): Promise<RecoveryWorkspace | undefined> {
  return new Promise((resolve, reject) => {
    const store = db.transaction('workspaces').objectStore('workspaces');
    if (id) {
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    } else {
      const request = store.index('updatedAt').openCursor(null, 'prev');
      request.onsuccess = () => resolve(request.result?.value);
      request.onerror = () => reject(request.error);
    }
  });
}

/** Streams version metadata one workspace at a time to bound transient memory. */
export function visitWorkspaces(
  db: IDBDatabase,
  visit: (record: RecoveryWorkspace) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('workspaces');
    const request = transaction.objectStore('workspaces').openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      visit(cursor.value);
      cursor.continue();
    };
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error ?? new Error('Could not read recovery history.'),
      );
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
