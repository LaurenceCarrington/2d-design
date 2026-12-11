# Storage

Opt-in project recovery stores versioned document snapshots in IndexedDB, retaining at most 10 earlier checkpoints per workspace. The production offline worker caches application assets separately; it does not cache project contents. Browser storage can be cleared or evicted, so users should also save project files.
