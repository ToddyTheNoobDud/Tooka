import { resolve } from 'node:path'
import type pino from 'pino'
import {
  type Endpoint,
  type EndpointContext,
  type HttpMethod,
  isEndpoint
} from '../shared/endpoints/base'
import { importModuleExports } from '../shared/modules'
import type { ConfigProps } from '../types/config/configmanager.types'

type RouteHandler = (request: Request) => Response | Promise<Response>
type Routes = Record<string, Partial<Record<HttpMethod, RouteHandler>>>

const endpointsDirectory = resolve(import.meta.dir, '../endpoints')

/**
 * @description Owns the HTTP endpoints and builds the routes object Bun
 * expects, e.g. v4/info, v4/stats, etc.
 *
 * Endpoints are discovered from `src/endpoints/`, so adding one means
 * exporting an `Endpoint` object from a file in that folder. Each endpoint
 * can be disabled from `config.toml` under `[endpoints]`.
 */
export class EndpointsManager {
  constructor(
    private readonly config: ConfigProps,
    private readonly logger: pino.Logger
  ) {}

  public async buildRoutes(): Promise<Routes> {
    const routes: Routes = {}
    let registeredCount = 0
    
    for (const value of await importModuleExports(endpointsDirectory)) {
      if (!isEndpoint(value)) {
        continue
      }
      
      if (this.config.endpoints[value.name] === false) {
        this.logger.debug(`Endpoint "${value.name}" is disabled.`)
        continue
      }
      
      const handlers = routes[value.path] ?? {}
      if (handlers[value.method] !== undefined) {
        throw new Error(`Duplicate endpoint: ${value.method} ${value.path}`)
      }
      
      handlers[value.method] = (request) => this.handleWithAuth(value, request)
      routes[value.path] = handlers
      registeredCount++
    }
    
    this.logger.debug(`Registered ${registeredCount} endpoint(s).`)
    
    return routes
  }

  private async handleWithAuth(
    endpoint: Endpoint,
    request: Request
  ): Promise<Response> {
    if (
      endpoint.requiresAuth !== false &&
      request.headers.get('Authorization') !== this.config.server.password
    ) {
      return new Response('Unauthorized', { status: 401 })
    }
    
    const context: EndpointContext = {
      config: this.config,
      logger: this.logger
    }
    
    try {
      const handle = await endpoint.handle(request, context)
      handle.headers.set('Iamtooka', 'true')
      
      return handle
    } catch (error) {
      this.logger.error(
        { error, method: endpoint.method, path: endpoint.path },
        'Endpoint handler threw.'
      )
      
      return Response.json({ error: 'Internal Server Error' }, { status: 500 })
    }
  }
}
