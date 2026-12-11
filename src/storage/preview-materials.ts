// Removes the obsolete cache of uploaded preview-only materials.

/** Discards textures saved by earlier versions without touching project data. */
export function clearLegacyMaterialCache(onFailure: () => void): void {
  try {
    const request = indexedDB.deleteDatabase('2d-design-preview-materials');
    request.onerror = request.onblocked = onFailure;
  } catch {
    onFailure();
  }
}
