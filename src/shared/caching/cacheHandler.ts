import { Database } from 'bun:sqlite'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Logger } from 'pino'
import type { ConfigProps } from '../../types/config/configmanager.types'

export interface CacheEntry {
  value: string
  expiresAt: number | null
}

export class CacheHandler {
  pragmas: Array<string>
  logger: Logger
  config: ConfigProps
  database: Database | undefined

  constructor(config: ConfigProps, logger: Logger) {
    /*
      Lol.
      - https://github.com/ToddyTheNoobDud/Kenium-Music/blob/main/src/utils/simpleDB.ts#L756
    */
    this.pragmas = [
      'busy_timeout = 1000',
      'auto_vacuum = INCREMENTAL',
      'journal_mode = WAL',
      'synchronous = NORMAL',
      'cache_size = -10000',
      'temp_store = MEMORY',
      'mmap_size = 268435456',
      'foreign_keys = ON',
      'journal_size_limit = 5242880',
      'trusted_schema = OFF'
    ]

    this.database = undefined
    this.logger = logger
    this.config = config
  }

  public async createDatabase() {
    const dir = resolve(process.cwd(), 'tooka_cache')
    await mkdir(dir, { recursive: true })

    const file = resolve(dir, 'tooka.sqlite')

    const database = new Database(file)

    this.logger.info(
      `Database created/opened, size: ${Bun.file(file).size / 1024} kb`
    )

    return database
  }

  public async startDatabase() {
    using cleanup = new DisposableStack()
    const database = cleanup.use(await this.createDatabase())

    for (const pragma of this.pragmas) {
      database.run(`PRAGMA ${pragma}`)
    }

    database
      .transaction(() => {
        database.run(`
        CREATE TABLE IF NOT EXISTS cache (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          expires_at INTEGER
        )
      `)

        const columns = database
          .query<{ name: string }, []>('PRAGMA table_info(cache)')
          .all()
        if (!columns.some((column) => column.name === 'expires_at')) {
          database.run('ALTER TABLE cache ADD COLUMN expires_at INTEGER')
        }
      })
      .immediate()

    // shh
    database.prepare('PRAGMA optimize = 0x10002').run()

    this.database = database
    cleanup.move()
  }

  public get(key: string): string | undefined {
    return this.getEntry(key)?.value
  }

  public getEntry(key: string): CacheEntry | undefined {
    if (!this.database) {
      throw new Error('Cache database has not been started.')
    }

    const entry = this.database
      .query<CacheEntry, [string, number]>(`
        SELECT value, expires_at AS expiresAt FROM cache
        WHERE key = ? AND (expires_at IS NULL OR expires_at > ?)
      `)
      .get(key, Date.now())

    return entry ?? undefined
  }

  public set(key: string, value: string, ttlMs?: number): number | null {
    if (!this.database) {
      throw new Error('Cache database has not been started.')
    }

    const expiresAt = ttlMs === undefined ? null : Date.now() + ttlMs

    this.database
      .query(`
        INSERT INTO cache (key, value, expires_at) VALUES (?, ?, ?)
        ON CONFLICT (key) DO UPDATE SET
          value = excluded.value,
          expires_at = excluded.expires_at
      `)
      .run(key, value, expiresAt)

    return expiresAt
  }
}
