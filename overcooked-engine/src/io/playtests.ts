import yaml from 'js-yaml'
import type { GameState } from '../engine/types'

let dirHandle: FileSystemDirectoryHandle | null = null

async function getDir(): Promise<FileSystemDirectoryHandle | null> {
  if (dirHandle) return dirHandle
  const w = window as unknown as {
    showDirectoryPicker?: (opts: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>
  }
  if (typeof w.showDirectoryPicker !== 'function') return null
  try {
    dirHandle = await w.showDirectoryPicker({ mode: 'readwrite' })
    return dirHandle
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return null
    throw err
  }
}

export function playtestFilename(state: GameState, when: Date = new Date()): string {
  const pad = (n: number) => n.toString().padStart(2, '0')
  const stamp = `${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}-${pad(when.getHours())}${pad(when.getMinutes())}`
  const baseName = state.rulesetFilename.replace(/\.ya?ml$/i, '')
  const scoreToken = state.endReason === 'aborted' ? 'aborted' : String(state.stats.score)
  return `${stamp}-${baseName}-${scoreToken}.yaml`
}

export interface PlaytestPayload {
  state: GameState
  notes: string
  when?: Date  // used for both the `timestamp:` field and the filename
}

export interface SaveOpts {
  filename?: string  // when re-saving the same playtest, pass the existing name
}

export function serializePlaytest({ state, notes, when }: PlaytestPayload): string {
  const stamp = when ?? new Date()
  const payload = {
    timestamp: stamp.toISOString(),
    rules_file: state.rulesetFilename,
    score: state.endReason === 'aborted' ? 'aborted' : state.stats.score,
    end_reason: state.endReason ?? 'unknown',
    stats: { ...state.stats },
    notes,
    log: state.log,
    ruleset: state.rulesetRawText,
  }
  return yaml.dump(payload, { lineWidth: 100 })
}

// Save a playtest YAML to the granted directory. Pass `opts.filename` when
// updating an already-written playtest (e.g. attaching notes later) so it
// overwrites in place rather than creating a second file with a different
// minute stamp. Falls back to a browser download when FS Access is unavailable.
export async function savePlaytest(
  payload: PlaytestPayload,
  opts: SaveOpts = {},
): Promise<{ written: 'fs' | 'download'; name: string }> {
  const name = opts.filename ?? playtestFilename(payload.state, payload.when)
  const text = serializePlaytest(payload)
  const dir = await getDir()
  if (dir) {
    const fileHandle = await dir.getFileHandle(name, { create: true })
    const writable = await fileHandle.createWritable()
    await writable.write(text)
    await writable.close()
    return { written: 'fs', name }
  }
  const blob = new Blob([text], { type: 'text/yaml' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
  return { written: 'download', name }
}

// Test/devtool hook so the dir grant can be cleared without a page reload.
export function _resetDirHandleForTests(): void {
  dirHandle = null
}
