import type { SourceContext } from './sources/base'

export async function makeRequest(
  url: string,
  options: RequestInit,
  context: SourceContext
): Promise<Response> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(
      context.config.fetching.abortSignalTimeout ?? 15000
    ),
    method: options.method ?? 'GET',
    ...options
  })

  if (response.status === 429) {
    context.logger.error(`${url} is ratelimited, returned 429.`)
  }

  if (!response.ok) {
    context.logger.error(
      `fetching failed for url: ${url}, status: ${response.status}`
    )
  }

  return response
}
