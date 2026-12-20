// Releases temporary Paper.js projects and their entries in the global scope registry.
import paper from 'paper';

/** Paper.js exposes remove at runtime but omits it from its PaperScope declarations. */
export function disposePaperScope(scope: paper.PaperScope): void {
  (scope as paper.PaperScope & { remove(): void }).remove();
  paper.activate();
}
