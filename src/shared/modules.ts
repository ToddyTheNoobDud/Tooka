import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * Imports every TypeScript module inside `directory` and returns all of their
 * export values.
 *
 * Used by the source and endpoint loaders, which discover their modules by
 * convention instead of a manual list. A broken module fails loudly here.
 */
export async function importModuleExports(
  directory: string
): Promise<unknown[]> {
  const files = await Array.fromAsync(new Bun.Glob('**/*.ts').scan(directory))
  const values: unknown[] = []
  
  for (const file of files.sort()) {
    const module = await import(pathToFileURL(resolve(directory, file)).href)
    values.push(...Object.values(module))
  }
  
  return values
}
