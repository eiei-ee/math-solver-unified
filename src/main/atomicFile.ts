import { closeSync, fsyncSync, openSync, renameSync, rmSync, writeFileSync } from 'fs'
import { dirname } from 'path'

// POSIX requires syncing the parent directory to durably publish a rename.
// Windows does not support opening directories for fsync through this API.
export function syncDirectory(path: string): void {
  if (process.platform === 'win32') return
  const fd = openSync(path, 'r')
  try {
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
}

// All writers run synchronously in the single application main process.
export function writeFileAtomic(path: string, content: string): void {
  const pending = path + '.tmp'
  try {
    const fd = openSync(pending, 'w', 0o600)
    try {
      writeFileSync(fd, content, 'utf8')
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    renameSync(pending, path)
    syncDirectory(dirname(path))
  } finally {
    rmSync(pending, { force: true })
  }
}
