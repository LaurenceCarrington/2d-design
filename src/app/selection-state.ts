// Tracks selected object IDs independently of document geometry.

/** Selection exposes all selected IDs and a single ID only when exactly one is selected. */
export interface SelectionState {
  getSelectedId(): string | null;
  getSelectedIds(): readonly string[];
  getPreviewIds(): readonly string[] | null;
  getGroupRotation(): number;
  getArcTransformId(): string | null;
  setGroupRotation(angle: number): void;
  setArcTransformId(id: string | null): void;
  setSelectedId(id: string | null): void;
  setSelectedIds(ids: readonly string[]): void;
  setPreviewIds(ids: readonly string[] | null): void;
  subscribe(listener: () => void): () => void;
}

/** Creates selection state shared by the tools and their views. */
export function createSelectionState(): SelectionState {
  let selectedIds: string[] = [];
  let previewIds: string[] | null = null;
  let groupRotation = 0;
  let arcTransformId: string | null = null;
  const listeners = new Set<() => void>();
  /** Replaces the selection, suppressing notifications for equivalent IDs. */
  function setSelectedIds(ids: readonly string[]): void {
    const next = [...new Set(ids)];
    if (
      next.length === selectedIds.length &&
      next.every((id, index) => id === selectedIds[index])
    )
      return;
    selectedIds = next;
    groupRotation = 0;
    arcTransformId = null;
    listeners.forEach((listener) => listener());
  }
  return {
    /** Returns a single selected ID only when exactly one object is selected. */
    getSelectedId: () => (selectedIds.length === 1 ? selectedIds[0] : null),
    /** Returns a copy of the selected IDs. */
    getSelectedIds: () => [...selectedIds],
    /** Returns transient marquee candidates, or null when no preview is active. */
    getPreviewIds: () => previewIds && [...previewIds],
    /** Returns the selection frame angle in degrees. */
    getGroupRotation: () => groupRotation,
    /** Returns the arc currently using the full transform box. */
    getArcTransformId: () => arcTransformId,
    /** Rotates the selection frame without changing document geometry. */
    setGroupRotation(angle) {
      if (!Number.isFinite(angle) || angle === groupRotation) return;
      groupRotation = angle;
      listeners.forEach((listener) => listener());
    },
    /** Limits arc transform mode to the currently selected individual object. */
    setArcTransformId(id) {
      if (id !== null && (selectedIds.length !== 1 || selectedIds[0] !== id))
        return;
      if (id === arcTransformId) return;
      arcTransformId = id;
      listeners.forEach((listener) => listener());
    },
    /** Selects one object or clears the selection. */
    setSelectedId: (id) => setSelectedIds(id === null ? [] : [id]),
    setSelectedIds,
    /** Publishes marquee feedback without changing the committed selection. */
    setPreviewIds(ids) {
      const next = ids === null ? null : [...new Set(ids)];
      if (next === null && previewIds === null) return;
      if (
        next &&
        previewIds &&
        next.length === previewIds.length &&
        next.every((id, index) => id === previewIds![index])
      )
        return;
      previewIds = next;
      listeners.forEach((listener) => listener());
    },
    /** Observes selection changes and returns an unsubscribe function. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
