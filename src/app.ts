import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { App } from '@tinyhttp/app'
import type { NextFunction, Request, Response } from '@tinyhttp/app'
import { cors } from '@tinyhttp/cors'
import { Eta } from 'eta'
import { Low } from 'lowdb'
import { json } from 'milliparsec'
import sirv from 'sirv'

import { parseEmbed, parseListQuery } from './query.ts'
import type { Data, Item } from './service.ts'
import { isItem, Service } from './service.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const isProduction = process.env['NODE_ENV'] === 'production'

export type AppOptions = {
  logger?: boolean
  static?: string[]
}

const eta = new Eta({
  views: join(__dirname, '../views'),
  cache: isProduction,
})

// --- Request helpers ---------------------------------------------------------

function getSearch(req: Request): string {
  return req.url.split('?')[1] ?? ''
}

// --- Body validation ---------------------------------------------------------

// Wrap an action that needs a JSON object body, rejecting anything else with 400.
function withBody(action: (name: string, body: Item) => Promise<unknown>) {
  return async (req: Request, res: Response, next?: NextFunction): Promise<void> => {
    const { name = '' } = req.params
    if (!isItem(req.body)) {
      res.status(400).json({ error: 'Body must be a JSON object' })
      return
    }
    res.locals['data'] = await action(name, req.body)
    next?.()
  }
}

// Same as `withBody`, but also forwards the `:id` route param to the action.
function withIdAndBody(action: (name: string, id: string, body: Item) => Promise<unknown>) {
  return async (req: Request, res: Response, next?: NextFunction): Promise<void> => {
    const { name = '', id = '' } = req.params
    if (!isItem(req.body)) {
      res.status(400).json({ error: 'Body must be a JSON object' })
      return
    }
    res.locals['data'] = await action(name, id, req.body)
    next?.()
  }
}

// --- Response ----------------------------------------------------------------

// Turn whatever an action stored in `res.locals.data` into an HTTP response.
function sendData(req: Request, res: Response): void {
  const data: unknown = res.locals['data']
  if (data === undefined) {
    res.status(404).json({ error: 'Not Found' })
    return
  }
  if (req.method === 'POST') res.status(201)
  res.json(data)
}

export function createApp(db: Low<Data>, options: AppOptions = {}) {
  // Create service
  const service = new Service(db)

  // Create app
  const app = new App()

  // Static files
  app.use(sirv('public', { dev: !isProduction }))
  options.static
    ?.map((path) => (isAbsolute(path) ? path : join(process.cwd(), path)))
    .forEach((dir) => app.use(sirv(dir, { dev: !isProduction })))

  // CORS
  app
    .use((req, res, next) => {
      return cors({
        allowedHeaders: req.headers['access-control-request-headers']
          ?.split(',')
          .map((h) => h.trim()),
      })(req, res, next)
    })
    .options('*', cors())

  // Body parser
  app.use(json())

  // Index
  app.get('/', (_req, res) => res.send(eta.render('index.html', { data: db.data })))

  // Read: list of items (supports _sort, _page, _per_page, _embed, _where, filters)
  app.get('/:name', (req, res, next) => {
    const { name = '' } = req.params
    res.locals['data'] = service.find(name, parseListQuery(getSearch(req)))
    next?.()
  })

  // Read: single item by id (supports _embed)
  app.get('/:name/:id', (req, res, next) => {
    const { name = '', id = '' } = req.params
    res.locals['data'] = service.findById(name, id, { _embed: parseEmbed(getSearch(req)) })
    next?.()
  })

  // Write: create / update / patch (body-validated)
  app.post('/:name', withBody(service.create.bind(service)))
  app.put('/:name', withBody(service.update.bind(service)))
  app.put('/:name/:id', withIdAndBody(service.updateById.bind(service)))
  app.patch('/:name', withBody(service.patch.bind(service)))
  app.patch('/:name/:id', withIdAndBody(service.patchById.bind(service)))

  // Write: delete by id (supports _dependent)
  app.delete('/:name/:id', async (req, res, next) => {
    const { name = '', id = '' } = req.params
    res.locals['data'] = await service.destroyById(name, id, req.query['_dependent'])
    next?.()
  })

  // Result -> response
  app.use('/:name', sendData)

  return app
}
