import type { Endpoint } from '../shared/endpoints/base'

export const rootEndpoint: Endpoint = {
  name: 'root',
  path: '/',
  method: 'GET',
  description: 'Health check',
  requiresAuth: false,
  handle: () => new Response('Hi')
}
