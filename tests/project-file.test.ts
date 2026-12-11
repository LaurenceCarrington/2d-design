// Checks that failed direct file writes do not commit partial project data.
import { describe, expect, it, vi } from 'vitest';
import {
  requestProjectWrite,
  writeProjectFile,
  type ProjectFileHandle,
} from '../src/io/project-file';

describe('direct project file access', () => {
  it('aborts an unfinished stream when writing fails', async () => {
    const error = new Error('Write failed');
    const writable = {
      write: vi.fn().mockRejectedValue(error),
      close: vi.fn(),
      abort: vi.fn().mockResolvedValue(undefined),
    };
    const handle = {
      createWritable: vi.fn().mockResolvedValue(writable),
    } as unknown as ProjectFileHandle;
    await expect(writeProjectFile(handle, 'project JSON')).rejects.toBe(error);
    expect(writable.abort).toHaveBeenCalledOnce();
    expect(writable.close).not.toHaveBeenCalled();
  });

  it('reports denied write permission without opening a write stream', async () => {
    const handle = {
      requestPermission: vi.fn().mockResolvedValue('denied'),
      createWritable: vi.fn(),
    } as unknown as ProjectFileHandle;
    await expect(requestProjectWrite(handle)).rejects.toThrow('Permission');
    expect(handle.createWritable).not.toHaveBeenCalled();
  });
});
