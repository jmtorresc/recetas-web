/** Las cachés del navegador, que jsdom no tiene: lo que usa src/api/saved.ts. */
class FakeCache {
  readonly entries = new Map<string, string>()

  match(key: string | { url: string }): Promise<Response | undefined> {
    const body = this.entries.get(urlOf(key))
    return Promise.resolve(body === undefined ? undefined : new Response(body))
  }
  async put(key: string | { url: string }, response: Response): Promise<void> {
    this.entries.set(urlOf(key), await response.text())
  }
  delete(key: string | { url: string }): Promise<boolean> {
    return Promise.resolve(this.entries.delete(urlOf(key)))
  }
  keys(): Promise<{ url: string }[]> {
    return Promise.resolve([...this.entries.keys()].map((url) => ({ url })))
  }
}

const urlOf = (key: string | { url: string }) => new URL(typeof key === 'string' ? key : key.url, location.href).href

export class FakeCaches {
  readonly all = new Map<string, FakeCache>()

  open(name: string): Promise<FakeCache> {
    const cache = this.all.get(name) ?? new FakeCache()
    this.all.set(name, cache)
    return Promise.resolve(cache)
  }
  has(name: string): Promise<boolean> {
    return Promise.resolve(this.all.has(name))
  }
  delete(name: string): Promise<boolean> {
    return Promise.resolve(this.all.delete(name))
  }
  /** Las rutas de lo que hay guardado. */
  paths(): string[] {
    return [...this.all.values()].flatMap(({ entries }) => [...entries.keys()].map((url) => new URL(url).pathname))
  }
}
