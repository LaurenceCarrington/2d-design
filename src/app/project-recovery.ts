// Coordinates opt-in recovery copies and keeps each browser tab's workspace separate.
import { parseProject, type ProjectJson } from '../io/project-json';
import {
  openRecoveryStore,
  readWorkspace,
  visitWorkspaces,
  writeRecoveryWorkspace,
  type RecoveryWorkspace,
  type RecoveryVersion,
} from '../storage/project-recovery';
import { enableOfflineApp } from '../storage/offline-app';

const CHOICE_KEY = '2d-design-local-recovery-choice-v1';
const SESSION_KEY = '2d-design-local-recovery-session-v1';
const INTERVAL_KEY = '2d-design-recovery-interval-v1';
export const RECOVERY_INTERVALS = [0, 10_000, 30_000, 60_000, 300_000] as const;
// Bound automatic history so old versions cannot grow indefinitely.
const MAX_VERSIONS = 10;

/** A selectable project from an individual stored workspace version. */
export interface RecoveryVersionEntry {
  readonly key: string;
  readonly index: number;
  readonly name: string;
  readonly updatedAt: number;
  readonly objectCount: number;
}

/** Recovery preference and status shared by onboarding and Settings. */
export interface ProjectRecovery {
  initialize(): Promise<
    { projects: ProjectJson[]; activeIndex: number } | undefined
  >;
  setEnabled(enabled: boolean): Promise<void>;
  isEnabled(): boolean;
  isBackedUp(): boolean;
  hasChoice(): boolean;
  changed(): void;
  subscribe(listener: () => void): () => void;
  protectExisting(): void;
  getProjects(): readonly { readonly name: string; readonly active: boolean }[];
  activateProject(index: number): void;
  renameProject(index: number, name: string): void;
  closeProject(index: number, trigger: HTMLButtonElement): void;
  projectsChanged(): void;
  getInterval(): number;
  setInterval(milliseconds: number): void;
  listVersions(): Promise<RecoveryVersionEntry[]>;
  openVersion(key: string, index: number): Promise<void>;
  dispose(): void;
}

/** Keeps snapshots separate from the document and reports write failures. */
export function createProjectRecovery(
  snapshot: () => { projects: string[]; activeIndex: number },
  report: (message: string) => void,
  getProjects: () => readonly { name: string; active: boolean }[],
  activateProject: (index: number) => void,
  openCopy: (project: ProjectJson) => void,
  closeProject: ProjectRecovery['closeProject'],
  renameProject: ProjectRecovery['renameProject'],
): ProjectRecovery {
  let enabled = false;
  let choice: string | null = null;
  let db: IDBDatabase | undefined;
  let id = '';
  let sourceId = '';
  let writing = false;
  let dirty = false;
  let disposed = false;
  let releaseLock: (() => void) | undefined;
  let preparation: Promise<void> | undefined;
  let previous: RecoveryWorkspace | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let interval = 0;
  const listeners = new Set<() => void>();
  try {
    choice = localStorage.getItem(CHOICE_KEY);
    const savedInterval = Number(localStorage.getItem(INTERVAL_KEY) ?? 0);
    if (RECOVERY_INTERVALS.some((value) => value === savedInterval))
      interval = savedInterval;
  } catch {
    /* A failed preference write is reported when enabling. */
  }
  /** Acquires a tab-specific lock or forks a duplicate tab's recovery key. */
  async function prepareStore(): Promise<void> {
    sourceId = sessionStorage.getItem(SESSION_KEY) ?? '';
    db = await openRecoveryStore();
    db.onversionchange = releaseStore;
    // Reuse an idle workspace on browser restart. Live tabs still fork via Web Locks.
    if (!sourceId && choice === 'enabled' && navigator.locks)
      sourceId = (await readWorkspace(db))?.id ?? '';
    id = sourceId || crypto.randomUUID();
    if (navigator.locks) {
      while (
        !(await new Promise<boolean>((resolve, reject) => {
          void navigator.locks
            .request(
              `2d-design-recovery-${id}`,
              { ifAvailable: true },
              async (lock) => {
                if (!lock) {
                  resolve(false);
                  return;
                }
                sessionStorage.setItem(SESSION_KEY, id);
                resolve(true);
                if (!disposed)
                  await new Promise<void>((done) => {
                    releaseLock = done;
                  });
              },
            )
            .catch(reject);
        }))
      ) {
        // A duplicate of this tab will inherit the new ID too. Lock it before writing.
        id = crypto.randomUUID();
      }
    } else {
      // A fresh key avoids overwriting another tab when Web Locks are unavailable.
      id = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, id);
    }
  }
  /** Force a new lock before any write to the replacement workspace. */
  function releaseStore(): void {
    db?.close();
    db = undefined;
    releaseLock?.();
    releaseLock = undefined;
  }
  /** Shares one database-opening operation across simultaneous controls. */
  function prepare(): Promise<void> {
    if (preparation) return preparation;
    if (db) return Promise.resolve();
    preparation = prepareStore()
      .catch((error) => {
        releaseStore();
        throw error;
      })
      .finally(() => {
        preparation = undefined;
      });
    return preparation;
  }
  /** Writes a completed snapshot and preserves a bounded history of prior versions. */
  async function flush(): Promise<boolean> {
    if (!enabled || !db || writing || !dirty) return !dirty;
    writing = true;
    let failed = false;
    try {
      dirty = false;
      const current = snapshot();
      const versions = [...(previous?.versions ?? [])];
      if (
        previous &&
        (previous.projects.length !== current.projects.length ||
          previous.projects.some(
            (project, index) => project !== current.projects[index],
          ))
      ) {
        versions.push({
          id: crypto.randomUUID(),
          updatedAt: previous.updatedAt,
          projects: previous.projects,
          activeIndex: previous.activeIndex,
        });
      }
      const next: RecoveryWorkspace = {
        id,
        updatedAt: Date.now(),
        ...current,
        versions: versions.slice(-MAX_VERSIONS),
      };
      try {
        await writeRecoveryWorkspace(db, next);
        previous = next;
      } catch (error) {
        // If history exceeds quota, retry the latest copy without the new version.
        if (versions.length === (previous?.versions?.length ?? 0)) throw error;
        const fallback = { ...next, versions: previous?.versions ?? [] };
        await writeRecoveryWorkspace(db, fallback);
        previous = fallback;
        report(
          'The latest project was saved, but a history version could not be stored. Check browser storage.',
        );
      }
      listeners.forEach((listener) => listener());
    } catch {
      failed = true;
      dirty = true;
      report(
        'Local recovery could not save. Save your project file and check browser storage.',
      );
    } finally {
      writing = false;
      if (enabled && dirty && !failed) {
        if (disposed) void flush();
        else schedule();
      }
    }
    return !failed;
  }
  /** Starts a fixed interval at the first unsaved edit rather than postponing on every edit. */
  function schedule(): void {
    if (timer !== undefined || writing || !enabled || disposed) return;
    if (interval === 0) {
      void flush();
      return;
    }
    timer = setTimeout(() => {
      timer = undefined;
      void flush();
    }, interval);
  }
  /** Queues completed edits without writing live pointer previews. */
  function changed(): void {
    if (enabled) {
      dirty = true;
      schedule();
    }
  }
  /** Prepares the offline application independently of local project writes. */
  function prepareOffline(): void {
    void enableOfflineApp().catch(() =>
      report(
        'Local recovery is on, but the editor could not be prepared for offline reopening. Check your connection and try again.',
      ),
    );
  }
  return {
    /** Restores this tab's last workspace or the newest saved workspace. */
    async initialize() {
      if (choice !== 'enabled') return;
      await prepare();
      const saved =
        (sourceId ? await readWorkspace(db!, sourceId) : undefined) ??
        (await readWorkspace(db!));
      if (!saved) {
        enabled = true;
        prepareOffline();
        return;
      }
      try {
        if (
          !saved.projects.length ||
          !Number.isInteger(saved.activeIndex) ||
          saved.activeIndex < 0 ||
          saved.activeIndex >= saved.projects.length
        )
          throw new Error('Invalid workspace.');
        const projects = saved.projects.map((item) => parseProject(item));
        previous = saved;
        enabled = true;
        prepareOffline();
        return { projects, activeIndex: saved.activeIndex };
      } catch {
        releaseStore();
        // A damaged record is retained under its original key for possible recovery.
        id = crypto.randomUUID();
        sessionStorage.setItem(SESSION_KEY, id);
        throw new Error(
          'A saved recovery copy could not be opened. It has been kept in browser storage; open a project file to continue.',
        );
      }
    },
    /** Changes the preference without deleting existing recovery copies. */
    async setEnabled(value) {
      if (value) {
        await prepare();
        if (enabled) {
          dirty = true;
          if (!(await flush()))
            throw new Error(
              'Local recovery could not save. Check browser storage and try again.',
            );
          prepareOffline();
          return;
        }
        const current = snapshot();
        const initial: RecoveryWorkspace = {
          id,
          updatedAt: Date.now(),
          ...current,
        };
        await writeRecoveryWorkspace(db!, initial);
        previous = initial;
        localStorage.setItem(CHOICE_KEY, 'enabled');
        enabled = true;
        choice = 'enabled';
        changed();
        prepareOffline();
        // Persistent storage is best-effort; browsers may decline or ignore the request.
        void navigator.storage?.persist?.().catch(() => {});
      } else {
        localStorage.setItem(CHOICE_KEY, 'disabled');
        enabled = false;
        choice = 'disabled';
        dirty = false;
        if (timer !== undefined) clearTimeout(timer);
        timer = undefined;
        previous = undefined;
        releaseStore();
        // Keep previous copies intact if recovery is later enabled for different work.
        id = crypto.randomUUID();
        sessionStorage.setItem(SESSION_KEY, id);
      }
      listeners.forEach((listener) => listener());
    },
    isEnabled: () => enabled,
    isBackedUp: () => enabled && !!db && !dirty && !writing,
    hasChoice: () => choice === 'enabled' || choice === 'disabled',
    changed,
    /** Subscribes to preference changes for the Settings view. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Ensures a later retry cannot overwrite a recovery record that failed to load. */
    protectExisting() {
      releaseStore();
      id = crypto.randomUUID();
      try {
        sessionStorage.setItem(SESSION_KEY, id);
      } catch {
        /* Enabling will report unavailable storage. */
      }
    },
    getProjects,
    activateProject,
    closeProject,
    renameProject,
    /** Refreshes the accessible list after documents open or switch. */
    projectsChanged() {
      listeners.forEach((listener) => listener());
    },
    getInterval: () => interval,
    /** Persists a supported frequency and reschedules any unsaved edits. */
    setInterval(milliseconds) {
      if (!RECOVERY_INTERVALS.some((value) => value === milliseconds))
        throw new RangeError('Invalid save interval.');
      localStorage.setItem(INTERVAL_KEY, String(milliseconds));
      interval = milliseconds;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      if (dirty) schedule();
      listeners.forEach((listener) => listener());
    },
    /** Lists saved projects across previous workspace copies without modifying them. */
    async listVersions() {
      await prepare();
      const entries: RecoveryVersionEntry[] = [];
      await visitWorkspaces(db!, (record) => {
        const snapshots: RecoveryVersion[] = [
          {
            id: `latest:${record.id}`,
            updatedAt: record.updatedAt,
            projects: record.projects,
            activeIndex: record.activeIndex,
          },
          ...(Array.isArray(record.versions)
            ? [...record.versions].reverse()
            : []),
        ];
        for (const version of snapshots) {
          if (
            !version ||
            typeof version.id !== 'string' ||
            !Array.isArray(version.projects) ||
            !Number.isFinite(version.updatedAt) ||
            Math.abs(version.updatedAt) > 8.64e15
          )
            continue;
          version.projects.forEach((project, index) => {
            try {
              const data = JSON.parse(project) as {
                name?: unknown;
                objects?: unknown;
              };
              if (typeof data.name === 'string' && Array.isArray(data.objects))
                entries.push({
                  key: JSON.stringify([record.id, version.id]),
                  index,
                  name: data.name,
                  updatedAt: version.updatedAt,
                  objectCount: data.objects.length,
                });
            } catch {
              /* Unreadable historical data remains untouched. */
            }
          });
        }
      });
      return entries.sort((a, b) => b.updatedAt - a.updatedAt);
    },
    /** Validates a chosen version and opens it as a separate, unsaved project. */
    async openVersion(key, index) {
      await prepare();
      const [workspaceId, versionId] = JSON.parse(key) as [string, string];
      const record = await readWorkspace(db!, workspaceId);
      const selected =
        versionId === `latest:${workspaceId}`
          ? record
          : record?.versions?.find((version) => version?.id === versionId);
      const contents = selected?.projects[index];
      if (typeof contents !== 'string')
        throw new Error('This recovery version is no longer available.');
      openCopy(parseProject(contents));
    },
    /** Releases the tab lock; in-flight transactions are allowed to finish. */
    dispose() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      if (dirty) void flush();
      disposed = true;
      releaseLock?.();
      listeners.clear();
    },
  };
}
