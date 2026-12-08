import type { CacheEntry } from '../shared/caching/cacheHandler'
import { type LoadResult, Source } from '../shared/sources/base'
import { makeRequest } from '../shared/utils'
import { encodeTrack } from '../tracks/encoding'
import type { Track, TrackInfo } from '../types/utils'

const clientIdPattern = /client_id["':=\s]+["']?([A-Za-z0-9]{32})/
const clientIdCacheKey = 'soundcloudClientId'
const clientIdTtlMs = 6 * 60 * 60 * 1000

interface SoundcloudApiTrack {
  kind?: string
  id: number
  title: string
  duration: number
  permalink_url: string
  artwork_url: string | null
  urn: string
  user?: { username?: string } | null
  publisher_metadata?: { isrc?: string } | null
}

export class SoundcloudSource extends Source {
  public readonly name = 'soundcloud'
  public readonly supportsSearch = true
  public override readonly searchPrefix = 'scsearch'

  private cachedClientId?: CacheEntry

  public async load(): Promise<void> {
    this.enabled = this.context.config.sources.soundcloud.enable

    if (!this.enabled) {
      this.context.logger.warn('SoundCloud source is disabled, skipping.')
      return
    }

    const clientId = await this.resolveClientId()
    if (!clientId.trim()) {
      throw new Error('SoundCloud clientId is empty, fix your config.toml.')
    }

    this.context.logger.info('SoundCloud source loaded.')
  }

  public async loadTrack(identifier: string): Promise<LoadResult> {
    if (identifier.startsWith('scsearch:')) {
      return this.searchTracks(identifier.slice('scsearch:'.length))
    }

    return { loadType: 'empty' }
  }

  public override matches(identifier: string): boolean {
    return identifier.includes('soundcloud.com/')
  }

  private async resolveClientId(): Promise<string> {
    const configured = this.context.config.sources.soundcloud.clientId
    if (configured?.trim()) {
      return configured
    }

    const inMemory = this.cachedClientId
    if (inMemory?.expiresAt != null && inMemory.expiresAt > Date.now()) {
      return inMemory.value
    }

    const cached = this.context.cache.getEntry(clientIdCacheKey)
    if (cached?.value && cached.expiresAt !== null) {
      this.cachedClientId = cached
      this.context.logger.info('using cached soundcloud client id')
      return cached.value
    }

    this.context.logger.warn('SoundCloud clientId is not set, scraping one.')
    const clientId = await this.scrapeClientId()
    if (!clientId) {
      return ''
    }

    const expiresAt = this.context.cache.set(
      clientIdCacheKey,
      clientId,
      clientIdTtlMs
    )
    this.cachedClientId = { value: clientId, expiresAt }

    return clientId
  }

  private async scrapeClientId(): Promise<string | undefined> {
    try {
      const page = await (
        await makeRequest(
          'https://soundcloud.com',
          this.context,
          {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:155.0) Gecko/20100101 Firefox/155.00'
            }
          },
        )
      ).text()

      const bundles: string[] = []
      for (const match of page.matchAll(/<script[^>]+src="([^"]+)"/g)) {
        const src = match[1]
        if (src?.includes('a-v2.sndcdn.com')) {
          bundles.push(src)
        }
      }

      const keys = await Promise.all(
        bundles.map((src) => this.scrapeBundle(src))
      )

      return keys.find((key) => key !== undefined)
    } catch (error) {
      this.context.logger.warn(
        { error },
        'Failed to scrape SoundCloud client id.'
      )

      return undefined
    }
  }

  private async scrapeBundle(src: string): Promise<string | undefined> {
    try {
      const bundle = await (
        await makeRequest(
          src,
          this.context
        )
      ).text()

      return bundle.match(clientIdPattern)?.[1]
    } catch {
      return undefined
    }
  }

  private async searchTracks(query: string): Promise<LoadResult> {
    if (!query.trim()) {
      return { loadType: 'empty' }
    }

    const params = new URLSearchParams({
      q: query,
      limit: String(this.context.config.sources.soundcloud.searchLimit) ?? '10',
      offset: '0',
      linked_partitioning: '0',
      client_id: await this.resolveClientId()
    })

    let response: Response
    try {
      response = await makeRequest(
        `https://api-v2.soundcloud.com/search?${params}`,
        this.context
      )
    } catch (error) {
      this.context.logger.warn({ error }, 'SoundCloud search request failed.')

      return { loadType: 'error', message: 'SoundCloud search failed' }
    }

    if (!response.ok) {
      this.context.logger.warn(
        `SoundCloud search failed with status ${response.status}.`
      )

      return { loadType: 'error', message: 'SoundCloud search failed' }
    }

    const data = (await response.json()) as { collection?: unknown }
    if (!Array.isArray(data.collection)) {
      return { loadType: 'empty' }
    }

    const tracks: Track[] = []
    for (const item of data.collection) {
      const track = toTrack(item)
      if (track) {
        tracks.push(track)
      }
    }

    if (tracks.length === 0) {
      return { loadType: 'empty' }
    }

    return { loadType: 'search', tracks }
  }
}

function toTrack(item: unknown): Track | null {
  if (!item || typeof item !== 'object') {
    return null
  }

  const raw = item as Partial<SoundcloudApiTrack>
  if (raw.kind !== undefined && raw.kind !== 'track') {
    return null
  }

  if (
    typeof raw.title !== 'string' ||
    typeof raw.duration !== 'number' ||
    !Number.isFinite(raw.duration) ||
    typeof raw.urn !== 'string'
  ) {
    return null
  }

  const info: TrackInfo = {
    identifier: raw.urn,
    author: raw.user?.username ?? 'Unknown Artist',
    length: raw.duration,
    isStream: false,
    title: raw.title,
    uri: typeof raw.permalink_url === 'string' ? raw.permalink_url : null,
    artworkUrl: typeof raw.artwork_url === 'string' ? raw.artwork_url : null,
    isrc: raw.publisher_metadata?.isrc ?? null,
    sourceName: 'soundcloud',
    position: 0,
    isSeekable: true
  }

  return { encoded: encodeTrack(info), info, pluginInfo: {}, userData: {} }
}
