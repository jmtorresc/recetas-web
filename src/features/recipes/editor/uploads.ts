import { onScopeDispose, reactive, type Ref } from 'vue'
import { ApiError } from '@/api/error'
import { upload } from '@/api/http'
import type { Photo } from '@/api/types'
import { useErrorText } from '@/lib/errorText'
import { newPhoto, type PhotoRow } from './form'

export const MAX_PHOTOS = 20
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 25 * 1024 * 1024

interface Upload {
  file: File
  /** Dirección de la copia de este equipo, para verla mientras se sube. */
  preview: string
  /** De 0 a 1. */
  progress: number
  /** Por qué no se ha podido subir; vacío si va bien. */
  error: string
  abort: AbortController
}

/** Lo que no se ha podido añadir y por qué. */
export type Rejected = { reason: 'badType' | 'tooBig'; name: string } | { reason: 'tooMany' }

/**
 * Las fotos que se están subiendo. Cada una tiene su sitio en la receta desde que se elige y se suben de
 * una en una; se guardan con la receta.
 */
export function useUploads(rows: Ref<PhotoRow[]>) {
  const errorText = useErrorText()
  const uploads = reactive(new Map<string, Upload>())
  let queue: Promise<void> = Promise.resolve()

  function add(files: Iterable<File>): Rejected[] {
    const rejected: Rejected[] = []
    const added: PhotoRow[] = []
    for (const file of files) {
      if (!PHOTO_TYPES.includes(file.type)) rejected.push({ reason: 'badType', name: file.name })
      else if (file.size > MAX_BYTES) rejected.push({ reason: 'tooBig', name: file.name })
      else if (rows.value.length + added.length >= MAX_PHOTOS) {
        rejected.push({ reason: 'tooMany' })
        break
      } else {
        const row = newPhoto()
        const preview = URL.createObjectURL(file)
        uploads.set(row.key, { file, preview, progress: 0, error: '', abort: new AbortController() })
        added.push(row)
      }
    }
    rows.value = [...rows.value, ...added]
    for (const { key } of added) start(key)
    return rejected
  }

  function start(key: string): void {
    queue = queue.then(() => send(key))
  }

  async function send(key: string): Promise<void> {
    const item = uploads.get(key)
    if (!item) return
    const { file, abort } = item
    try {
      const { data } = await upload<{ data: Photo }>('/images', file, {
        signal: abort.signal,
        onProgress: (part) => (item.progress = part),
      })
      const row = rows.value.find((candidate) => candidate.key === key)
      if (row) row.image = data
      forget(key)
    } catch (error) {
      if (abort.signal.aborted) return
      item.error = (error instanceof ApiError && error.errors.file?.[0]) || errorText(error)
    }
  }

  function retry(key: string): void {
    const item = uploads.get(key)
    if (!item) return
    Object.assign(item, { progress: 0, error: '' })
    start(key)
  }

  /** Deja de subirla, si aún no estaba. */
  function forget(key: string): void {
    const item = uploads.get(key)
    if (!item) return
    uploads.delete(key)
    item.abort.abort()
    URL.revokeObjectURL(item.preview)
  }

  function forgetAll(): void {
    for (const key of [...uploads.keys()]) forget(key)
  }
  onScopeDispose(forgetAll)

  return { uploads, add, retry, forget, forgetAll, settled: () => queue }
}

export type Uploads = ReturnType<typeof useUploads>
