import yaml from 'js-yaml'
import type { Ruleset } from '../engine/types'

// `handle` is kept when the FS Access API is used so we can re-read the file
// at Start time — the user may have edited the rules between picking and
// pressing Start, and the engine should see those edits.
export interface PickedRuleset {
  ruleset: Ruleset
  rawText: string
  filename: string
  handle?: FileSystemFileHandle
}

export async function pickRulesFile(): Promise<PickedRuleset | null> {
  const opened = await openFile()
  if (!opened) return null
  const rawText = await opened.file.text()
  const ruleset = yaml.load(rawText) as Ruleset
  return { ruleset, rawText, filename: opened.file.name, handle: opened.handle }
}

// Re-read the picked rules file from disk so any edits since the pick land in
// the next round. Falls back to the cached content if there's no handle (input-
// fallback path can't reopen).
export async function reloadPickedRuleset(picked: PickedRuleset): Promise<PickedRuleset> {
  if (!picked.handle) return picked
  const file = await picked.handle.getFile()
  const rawText = await file.text()
  const ruleset = yaml.load(rawText) as Ruleset
  return { ...picked, rawText, ruleset, filename: file.name }
}

interface OpenResult {
  file: File
  handle?: FileSystemFileHandle
}

async function openFile(): Promise<OpenResult | null> {
  const w = window as unknown as {
    showOpenFilePicker?: (opts: {
      types?: { description: string; accept: Record<string, string[]> }[]
      multiple?: boolean
    }) => Promise<FileSystemFileHandle[]>
  }
  if (typeof w.showOpenFilePicker === 'function') {
    try {
      const [handle] = await w.showOpenFilePicker({
        multiple: false,
        types: [{ description: 'Rules YAML', accept: { 'text/yaml': ['.yaml', '.yml'] } }],
      })
      return { file: await handle.getFile(), handle }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null
      throw err
    }
  }
  return new Promise<OpenResult | null>((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.yaml,.yml'
    input.onchange = () => {
      const file = input.files?.[0]
      resolve(file ? { file } : null)
    }
    input.click()
  })
}
