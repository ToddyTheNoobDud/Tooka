import type { SourceContext } from './sources/base'

export async function makeRequest(
  url: string,
  context: SourceContext,
  options?: RequestInit,
): Promise<Response> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(
      context.config.fetching.abortSignalTimeout ?? 15000
    ),
    method: options?.method ?? 'GET',
    ...options
  })

  // just return, let the one who requested handle everything, not here.
  return response
}
