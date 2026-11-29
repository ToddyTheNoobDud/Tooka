/**
 * Base contract for HTTP endpoints, so code can be reused and stay
 * maintainable as endpoints scale.
 *
 * Example: path `/v4/info`, method `GET`, returns `200 OK`.
 *
 * To add an endpoint, export an object of this shape from `src/endpoints/`.
 * `EndpointsManager` finds it automatically.
 */
import type pino from 'pino'
import type { ConfigProps } from '../../types/config/configmanager.types'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface EndpointContext {
  config: ConfigProps
  logger: pino.Logger
}

export interface Endpoint {
  name: string
  path: string
  method: HttpMethod
  description: string
  /** Defaults to true. Set to false for public routes such as health checks. */
  requiresAuth?: boolean
  handle(
    request: Request,
    context: EndpointContext
  ): Response | Promise<Response>
}

/** Runtime check for endpoint modules discovered by `EndpointsManager`. */
export function isEndpoint(value: unknown): value is Endpoint {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const endpoint = value as Partial<Endpoint>
  return (
    typeof endpoint.name === 'string' &&
    typeof endpoint.path === 'string' &&
    typeof endpoint.method === 'string' &&
    typeof endpoint.handle === 'function'
  )
}
