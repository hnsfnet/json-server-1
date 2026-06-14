import assert from 'node:assert/strict'
import test from 'node:test'

import type { JsonObject } from 'type-fest'

import { matchesWhere } from './matches-where.ts'

await test('matchesWhere', async (t) => {
  const obj: JsonObject = { a: 10, b: 20, c: 'x', nested: { a: 10, b: 20 } }
  const cases: [JsonObject, boolean][] = [
    [{ a: { eq: 10 } }, true],
    [{ a: { eq: 11 } }, false],
    [{ c: { ne: 'y' } }, true],
    [{ c: { ne: 'x' } }, false],
    [{ a: { lt: 11 } }, true],
    [{ a: { lt: 10 } }, false],
    [{ a: { lte: 10 } }, true],
    [{ a: { lte: 9 } }, false],
    [{ b: { gt: 19 } }, true],
    [{ b: { gt: 20 } }, false],
    [{ b: { gte: 20 } }, true],
    [{ b: { gte: 21 } }, false],
    [{ a: { gt: 0 }, b: { lt: 30 } }, true],
    [{ a: { gt: 10 }, b: { lt: 30 } }, false],
    [{ or: [{ a: { lt: 0 } }, { b: { gt: 19 } }] }, true],
    [{ or: [{ a: { lt: 0 } }, { b: { gt: 20 } }] }, false],
    [{ nested: { a: { eq: 10 } } }, true],
    [{ nested: { b: { lt: 20 } } }, false],
    [{ a: { in: [10, 11] } }, true],
    [{ a: { in: [1, 2] } }, false],
    [{ c: { in: ['x', 'y'] } }, true],
    [{ c: { in: ['y', 'z'] } }, false],
    [{ a: { in: [10, 11], gt: 9 } }, true],
    [{ a: { in: [10, 11], gt: 10 } }, false],
    [{ a: { foo: 10 } }, false],
    [{ a: { foo: 10, eq: 10 } }, true],
    [{ missing: { foo: 1 } }, false],
    // contains
    [{ c: { contains: 'x' } }, true],
    [{ c: { contains: 'X' } }, true],
    [{ c: { contains: 'z' } }, false],
    [{ a: { contains: '1' } }, false],
    [{ c: { contains: 1 } }, false],
    // startsWith
    [{ c: { startsWith: 'x' } }, true],
    [{ c: { startsWith: 'X' } }, true],
    [{ c: { startsWith: 'z' } }, false],
    [{ a: { startsWith: '1' } }, false],
    [{ c: { startsWith: 1 } }, false],
    // endsWith
    [{ c: { endsWith: 'x' } }, true],
    [{ c: { endsWith: 'X' } }, true],
    [{ c: { endsWith: 'z' } }, false],
    [{ a: { endsWith: '1' } }, false],
    [{ c: { endsWith: 1 } }, false],
  ]

  for (const [query, expected] of cases) {
    await t.test(JSON.stringify(query), () => {
      assert.equal(matchesWhere(obj, query), expected)
    })
  }
})

await test('matchesWhere literal conditions', async (t) => {
  const obj: JsonObject = {
    title: 'Hello',
    views: 100,
    published: true,
    draft: false,
    tags: null,
    author: { name: 'typicode', age: 30 },
  }
  const cases: [JsonObject, boolean][] = [
    // boolean literals
    [{ published: true }, true],
    [{ published: false }, false],
    [{ draft: false }, true],
    [{ draft: true }, false],
    // other scalar literals (number / string / null)
    [{ views: 100 }, true],
    [{ views: 200 }, false],
    [{ title: 'Hello' }, true],
    [{ title: 'World' }, false],
    [{ tags: null }, true],
    [{ missing: true }, false],
    // nested object literals
    [{ author: { name: 'typicode' } }, true],
    [{ author: { name: 'other' } }, false],
    [{ author: { name: 'typicode', age: 30 } }, true],
    [{ author: { age: 31 } }, false],
    // nested literal mixed with operator
    [{ author: { name: 'typicode', age: { gt: 18 } } }, true],
    [{ author: { age: { gt: 30 } } }, false],
    // or with mixed literal + operator sub-conditions
    [{ or: [{ published: true }, { views: { lt: 0 } }] }, true],
    [{ or: [{ published: false }, { views: { gt: 50 } }] }, true],
    [{ or: [{ published: false }, { views: { lt: 0 } }] }, false],
    [{ or: [{ author: { name: 'typicode' } }, { title: 'nope' }] }, true],
    // coexistence with field:operator=value style
    [{ title: { eq: 'Hello' }, published: true }, true],
    [{ title: { eq: 'World' }, published: true }, false],
    [{ title: { eq: 'Hello' }, published: false }, false],
    [{ published: true, views: { gt: 50 } }, true],
    [{ published: true, views: { gt: 200 } }, false],
    [{ title: { contains: 'ell' }, author: { name: 'typicode' } }, true],
    // nested object on a missing / non-object field → must NOT match
    [{ missing: { name: 'x' } }, false],
    [{ title: { nested: { deep: 1 } } }, false],
    [{ tags: { something: 1 } }, false],
  ]

  for (const [query, expected] of cases) {
    await t.test(JSON.stringify(query), () => {
      assert.equal(matchesWhere(obj, query), expected)
    })
  }
})

await test('matchesWhere nested on non-object fields', async (t) => {
  const obj: JsonObject = {
    author: 'someone',
    views: 100,
    tags: ['a', 'b'],
    meta: null,
  }
  const cases: [JsonObject, boolean][] = [
    // field is a string, not an object → nested literal must not match
    [{ author: { name: 'someone' } }, false],
    // field is an array → nested literal must not match
    [{ tags: { length: 2 } }, false],
    // field is null → nested literal must not match
    [{ meta: { anything: 1 } }, false],
    // field is missing entirely → nested literal must not match
    [{ profile: { bio: 'x' } }, false],
    // scalar comparisons still work on these fields
    [{ author: 'someone' }, true],
    [{ author: 'nobody' }, false],
    [{ views: 100 }, true],
    // operators on scalar fields still work
    [{ views: { gt: 50 } }, true],
    [{ views: { lt: 50 } }, false],
    // or: nested object mismatch falls through to next alternative
    [{ or: [{ author: { name: 'x' } }, { views: 100 }] }, true],
    [{ or: [{ author: { name: 'x' } }, { views: 999 }] }, false],
  ]

  for (const [query, expected] of cases) {
    await t.test(JSON.stringify(query), () => {
      assert.equal(matchesWhere(obj, query), expected)
    })
  }
})
