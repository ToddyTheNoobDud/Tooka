import type pino from 'pino'
import type { ConfigProps } from '../../types/config/configmanager.types'
import type { Track } from '../../types/utils'
import type { CacheHandler } from '../caching/cacheHandler'

export interface SourceContext {
  config: ConfigProps
  logger: pino.Logger
  cache: CacheHandler
}

/**
 * Base contract for track sources.
 *
 * Sources live for the whole process, so they are classes: the context is
 * injected once in the constructor and every method can use `this`.
 *
 * To add a source, create a class extending `Source` in `src/sources/`.
 * `startSources` finds and loads every exported subclass automatically.
 */
export abstract class Source {
  public enabled = true
  public abstract readonly name: string
  public abstract readonly supportsSearch: boolean
  public readonly searchPrefix?: string

  constructor(protected readonly context: SourceContext) {}

  public abstract load(): Promise<void>

  public abstract loadTrack(identifier: string): Promise<LoadResult>

  /** Whether this source handles a plain identifier, such as a URL. */
  public matches(_identifier: string): boolean {
    return false
  }
}

export type LoadResult =
  | { loadType: 'empty' }
  | { loadType: 'error'; message: string }
  | { loadType: 'track'; track: Track }
  | { loadType: 'search'; tracks: Track[] }
