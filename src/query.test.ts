import assert from 'node:assert/strict'
import test from 'node:test'

import type { ListQuery } from './query.ts'
import { parseEmbed, parseListQuery } from './query.ts'

const emptyList: ListQuery = {
  where: {},
  sort: undefined,
  page: undefined,
  perPage: undefined,
  embed: [],
}

await test('parseEmbed', async (t) => {
  const cases: [string, string[]][] = [
    ['', []],
    ['title=foo', []],
    ['_embed=comments', ['comments']],
    ['_embed=comments&_embed=author', ['comments', 'author']],
  ]

  for (const [search, expected] of cases) {
    await t.test(search || '(empty)', () => {
      assert.deepEqual(parseEmbed(search), expected)
    })
  }
})

await test('parseListQuery', async (t) => {
  const whereJson = encodeURIComponent(JSON.stringify({ title: { eq: 'foo' } }))

  const cases: [string, ListQuery][] = [
    // Empty query
    ['', emptyList],

    // Filters are turned into a where clause
    ['title=foo', { ...emptyList, where: { title: { eq: 'foo' } } }],
    ['views:gt=100', { ...emptyList, where: { views: { gt: 100 } } }],

    // Pagination and sorting
    ['_sort=views,-id', { ...emptyList, sort: 'views,-id' }],
    ['_page=2&_per_page=5', { ...emptyList, page: 2, perPage: 5 }],

    // Invalid numbers fall back to undefined
    ['_page=abc&_per_page=xyz', emptyList],

    // Reserved keys are excluded from the where clause
    ['_sort=views&title=foo', { ...emptyList, sort: 'views', where: { title: { eq: 'foo' } } }],
    [
      '_embed=comments&title=foo',
      { ...emptyList, embed: ['comments'], where: { title: { eq: 'foo' } } },
    ],

    // _embed can be repeated
    ['_embed=comments&_embed=author', { ...emptyList, embed: ['comments', 'author'] }],

    // _where JSON overrides query-param filters
    [`title:eq=bar&_where=${whereJson}`, { ...emptyList, where: { title: { eq: 'foo' } } }],

    // Invalid _where JSON falls back to query-param filters
    ['title=foo&_where=not-json', { ...emptyList, where: { title: { eq: 'foo' } } }],
  ]

  for (const [search, expected] of cases) {
    await t.test(search || '(empty)', () => {
      assert.deepEqual(parseListQuery(search), expected)
    })
  }
})
