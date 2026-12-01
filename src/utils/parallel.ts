/** Führt `fn` für alle Einträge mit höchstens `limit` gleichzeitigen Aufrufen aus (nur für Lesezugriffe). */
export async function parallel<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
  onProgress?: (fertig: number) => void,
): Promise<R[]> {
  const ergebnisse = new Array<R>(items.length)
  let naechster = 0
  let fertig = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (naechster < items.length) {
      const i = naechster++
      ergebnisse[i] = await fn(items[i])
      onProgress?.(++fertig)
    }
  }))
  return ergebnisse
}
