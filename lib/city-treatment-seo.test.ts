import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  CITY_TREATMENT_MIN_INDEXABLE_CLINICS,
  cityStateLabel,
  cityTreatmentRobots,
  clinicsMatchingTreatment,
  dominantStateAbbr,
} from './city-treatment-seo.ts'

const cityName = (slug: string) => slug.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ')

describe('city + treatment state label', () => {
  it('derives TX for Dallas from its clinic records instead of a hardcoded FL', () => {
    const dallas = [{ state: 'TX' }, { state: 'tx' }, { state: 'TX' }, { state: null }]
    assert.equal(cityStateLabel(cityName('dallas'), dominantStateAbbr(dallas)), 'Dallas, TX')
  })

  it('keeps FL for Florida cities', () => {
    assert.equal(cityStateLabel(cityName('tampa'), dominantStateAbbr([{ state: 'FL' }])), 'Tampa, FL')
  })

  it('uses the majority state and shows no state when none is known', () => {
    assert.equal(dominantStateAbbr([{ state: 'GA' }, { state: 'FL' }, { state: 'GA' }]), 'GA')
    assert.equal(dominantStateAbbr([{ state: '' }, { state: 'Florida' }]), null)
    assert.equal(cityStateLabel('Dallas', null), 'Dallas')
  })

  it('removes the hardcoded ", FL" from the city + treatment page source', () => {
    const page = readFileSync(new URL('../app/clinics/[city]/[slug]/page.tsx', import.meta.url), 'utf8')
    assert.doesNotMatch(page, /join\(' '\),\s*\}, FL/)
    assert.doesNotMatch(page, /\$\{clinic\.city\}, FL/)
    assert.match(page, /dominantStateAbbr\(clinics\)/)
  })
})

describe('city + treatment thin-page indexing guard', () => {
  const rows = (matching: number, other: number) => [
    ...Array.from({ length: matching }, (_, i) => ({ state: 'TX', services: ['laser-hair-removal'], slug: 'm' + i })),
    ...Array.from({ length: other }, (_, i) => ({ state: 'TX', services: ['botox-fillers'], slug: 'o' + i })),
  ]

  it('keeps noindex, follow with 4 matching clinics', () => {
    const count = clinicsMatchingTreatment(rows(4, 20), 'laser-hair-removal').length
    assert.equal(count, 4)
    assert.deepEqual(cityTreatmentRobots(count), { index: false, follow: true })
  })

  it('allows index, follow with 5 matching clinics', () => {
    const count = clinicsMatchingTreatment(rows(5, 0), 'laser-hair-removal').length
    assert.equal(count, 5)
    assert.deepEqual(cityTreatmentRobots(count), { index: true, follow: true })
    assert.equal(CITY_TREATMENT_MIN_INDEXABLE_CLINICS, 5)
  })

  it('does not count fallback city clinics that do not list the treatment', () => {
    assert.equal(clinicsMatchingTreatment(rows(0, 30), 'laser-hair-removal').length, 0)
    assert.deepEqual(cityTreatmentRobots(0), { index: false, follow: true })
  })

  it('replaces the blanket noindex on treatment pages and leaves claim pages noindex', () => {
    const page = readFileSync(new URL('../app/clinics/[city]/[slug]/page.tsx', import.meta.url), 'utf8')
    assert.match(page, /robots: cityTreatmentRobots\(/)
    assert.doesNotMatch(page, /robots: \{ index: false, follow: true \}/)
    const claim = readFileSync(new URL('../app/claim/layout.tsx', import.meta.url), 'utf8')
    assert.match(claim, /robots: NOINDEX_FOLLOW_ROBOTS/)
  })
})
