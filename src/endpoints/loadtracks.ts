import { resolveSource } from '../managers/sourceLoader'
import type { Endpoint } from '../shared/endpoints/base'

export const loadTracksEndpoint: Endpoint = {
  name: 'loadtracks',
  path: '/v4/loadtracks',
  method: 'GET',
  description: 'Search for tracks',
  handle: async (request) => {
    const identifier = new URL(request.url).searchParams.get('identifier')
    if (!identifier) {
      return Response.json({ message: 'Missing identifier' }, { status: 400 })
    }
    
    const source = resolveSource(identifier)
    if (!source) {
      return Response.json({ loadType: 'empty', data: {} })
    }
    
    const result = await source.loadTrack(identifier)
    switch (result.loadType) {
      case 'empty':
        return Response.json({ loadType: 'empty', data: {} })
      case 'error':
        return Response.json({
          loadType: 'error',
          data: {
            message: result.message,
            severity: 'common',
            cause: 'unknown'
          }
        })
      case 'track':
        return Response.json({ loadType: 'track', data: result.track })
      case 'search':
        return Response.json({ loadType: 'search', data: result.tracks })
    }
  }
}
