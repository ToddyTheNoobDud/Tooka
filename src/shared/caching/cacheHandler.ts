import { Database } from 'bun:sqlite'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

export class CacheHandler {
  pragmas: Array<string>

  constructor() {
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
  }

  public async createDatabase() {
    const dir = resolve(process.cwd(), 'tooka_cache')
    await mkdir(dir, { recursive: true })

    const file = resolve(dir, 'tooka.sqlite')

    const database = new Database(file)

    return database
  }

  public async startDatabase() {
    const database = await this.createDatabase()

    for (const pragma of this.pragmas) {
      database.run(`PRAGMA ${pragma}`)
    }

    // shh
    database.prepare('PRAGMA optimize = 0x10002').run()
  }

  /**
   * Executes whatever querys you give, if something bad happens, dont get mad at tooka, :mad_face:
   *
   * @returns Statement
   */
  public executeQuery() {}
}

new CacheHandler().startDatabase()
