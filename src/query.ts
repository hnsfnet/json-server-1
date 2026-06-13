import type { JsonObject } from 'type-fest'

import { parseWhere } from './parse-where.ts'

// Query keys that have a special meaning and must not be treated as filters.
const RESERVED_QUERY_KEYS = new Set(['_sort', '_page', '_per_page', '_embed', '_where'])

export type ListQuery = {
  where: JsonObject
  sort: string | undefined
  page: number | undefined
  perPage: number | undefined
  embed: string[]
}

function parseIntParam(raw: string | null): number | undefined {
  if (raw === null) return undefined
  const value = Number.parseInt(raw, 10)
  return Number.isNaN(value) ? undefined : value
}

function parseWhereParam(params: URLSearchParams): JsonObject {
  // Build the where clause from every non-reserved query param.
  const filterParams = new URLSearchParams()
  for (const [key, value] of params.entries()) {
    if (!RESERVED_QUERY_KEYS.has(key)) {
      filterParams.append(key, value)
    }
  }

  let where = parseWhere(filterParams.toString())

  // A raw `_where` JSON payload takes precedence over query-param filters.
  const rawWhere = params.get('_where')
  if (typeof rawWhere === 'string') {
    try {
      const parsed: unknown = JSON.parse(rawWhere)
      if (typeof parsed === 'object' && parsed !== null) {
        where = parsed as JsonObject
      }
    } catch {
      // Ignore invalid JSON and fall back to the query-param filters.
    }
  }

  return where
}

// Extract the (possibly repeated) `_embed` values from a query string.
export function parseEmbed(search: string): string[] {
  return new URLSearchParams(search).getAll('_embed')
}

// Parse the query string of a list request into a normalized shape.
export function parseListQuery(search: string): ListQuery {
  const params = new URLSearchParams(search)

  return {
    where: parseWhereParam(params),
    sort: params.get('_sort') ?? undefined,
    page: parseIntParam(params.get('_page')),
    perPage: parseIntParam(params.get('_per_page')),
    embed: params.getAll('_embed'),
  }
}
