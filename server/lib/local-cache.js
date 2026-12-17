/**
 * Local JSON persistence
 *
 * Provides small file-backed stores for the scanner snapshot and rolling provider request budget.
 * Missing files return null; invalid cache data is reported to the calling service. Writes use a temporary file and atomic rename.
 */

import { readFileSync, writeFileSync, renameSync } from 'node:fs'

export function jsonStore(path) {
  return {
    read() {
      try {
        return JSON.parse(readFileSync(path, 'utf8'))
      } catch (error) {
        if (error.code === 'ENOENT') return null
        throw error
      }
    },
    write(value) {
      const temp = path + '.tmp.local'
      writeFileSync(temp, JSON.stringify(value), { mode: 0o600 })
      renameSync(temp, path)
    },
  }
}
