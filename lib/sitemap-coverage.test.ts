import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Script } from 'node:vm'
import ts from 'typescript'
import { collectDirectoryPages } from './clinic-directory.ts'

const site = 'https://glowroute.io'

// Run the real sitemap modules with an in-memory directory and no Next alias resolver.
function loadSitemapModule(file: string, imports: Record<string, unknown>) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  })
  const exports = {}
  new Script(outputText, { filename: file }).runInNewContext({
    exports, require: (name: string) => imports[name], URL,
  })
  return exports
}

type Row = { id: number; slug: string; city: string }

const data = loadSitemapModule('./sitemap-data.ts', {
  '@/data/supabase-clinics': { fetchAllClinicsFromSupabase: async () => snapshot },
})
const { sitemapIndexChunkIds, buildChunkUrls } = loadSitemapModule('./sitemap-build.ts', {
  '@/lib/sitemap-data': data,
  '@/lib/config': { SITE_URL: site },
  '@/data/articles': { ARTICLES: [] },
  '@/lib/indexing-pause': { isExcludedSitemapPath: () => false },
  '@/lib/seo-page-overrides': { SITEMAP0_LOCKED_PATHS: [] },
  '@/lib/treatments': { TREATMENT_SLUGS: [] },
}) as typeof import('./sitemap-build')

let snapshot: Row[]
for (const total of [0, 1, 4999, 5000, 5001, 10000, 13418, 15000]) {
  test(`sitemap covers all ${total} published clinics exactly once`, async () => {
    const rows = Array.from({ length: total }, (_, id) => ({
      id, slug: `clinic-${id}`, city: 'Fort Worth',
    }))
    const expected = rows.map(row => `${site}/clinics/fort-worth/${row.slug}`)
    rows.splice(999, 0, { id: -1, slug: '', city: 'Dallas' })
    rows.splice(4999, 0, { id: -2, slug: 'missing-city', city: '' })

    snapshot = await collectDirectoryPages(async cursor => {
      const start = Number(cursor)
      const end = start + 1000
      return { clinics: rows.slice(start, end), nextCursorKey: String(end), done: end >= rows.length }
    }, 20, () => assert.fail('Directory page cap reached'))

    const ids = await sitemapIndexChunkIds()
    assert.equal(ids.length, Math.max(1, Math.ceil(total / 5000)))
    const actual: string[] = []
    for (const [index, id] of ids.entries()) {
      assert.equal(id, index)
      const urls = (await buildChunkUrls(id)).filter(url => /^\/clinics\/[^/]*\/[^/]*$/.test(new URL(url).pathname))
      assert.equal(urls.length, Math.min(5000, total - index * 5000))
      actual.push(...urls)
    }
    assert.equal(new Set(actual).size, total)
    assert.deepEqual(actual, expected)
  })
}
