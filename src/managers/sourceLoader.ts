import { resolve } from 'node:path'
import { importModuleExports } from '../shared/modules'
import { Source, type SourceContext } from '../shared/sources/base'

type SourceConstructor = new (context: SourceContext) => Source

const sourcesDirectory = resolve(import.meta.dir, '../sources')
const sources: Source[] = []

/**
 * Loads every source found in `src/sources/`.
 *
 * A source is any exported class extending `Source`. Each one is instantiated
 * with the shared context, then given a chance to load itself. A source that
 * throws while loading is disabled instead of taking the process down.
 */
export async function startSources(context: SourceContext): Promise<void> {
  for (const value of await importModuleExports(sourcesDirectory)) {
    if (typeof value === 'function' && value.prototype instanceof Source) {
      sources.push(new (value as SourceConstructor)(context))
    }
  }

  for (const source of sources) {
    try {
      await source.load()
    } catch (error) {
      source.enabled = false
      context.logger.error(
        { error, source: source.name },
        'Source failed to load, disabling it.'
      )
    }
  }
  const enabledCount = sources.filter((source) => source.enabled).length
  context.logger.info(`Loaded ${enabledCount}/${sources.length} source(s).`)
}

export function resolveSource(identifier: string): Source | undefined {
  const prefix = identifier.split(':')[0]
  const byPrefix = sources.find(
    (source) => source.enabled && source.searchPrefix === prefix
  )
  return (
    byPrefix ??
    sources.find((source) => source.enabled && source.matches(identifier))
  )
}
