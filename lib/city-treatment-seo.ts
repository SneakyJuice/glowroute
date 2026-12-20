/**
 * Pure helpers for /clinics/{city}/{treatment} pages.
 * No database or framework imports, so they can be unit tested directly.
 */

export const CITY_TREATMENT_MIN_INDEXABLE_CLINICS = 5

type TreatmentClinic = {
  state?: string | null
  services?: readonly string[] | null
  treatments?: readonly string[] | null
}

/** Clinics that actually list the treatment (the page falls back to all city clinics when none match). */
export function clinicsMatchingTreatment<T extends TreatmentClinic>(clinics: readonly T[], treatment: string): T[] {
  return clinics.filter(
    (clinic) => (clinic.services ?? []).includes(treatment) || (clinic.treatments ?? []).includes(treatment),
  )
}

/** Thin-page guard: index only when at least 5 visible clinics in the city list the treatment. */
export function cityTreatmentRobots(matchingClinicCount: number): { index: boolean; follow: true } {
  return { index: matchingClinicCount >= CITY_TREATMENT_MIN_INDEXABLE_CLINICS, follow: true }
}

/** Most common valid two-letter state among the city's clinic records, or null when unknown. */
export function dominantStateAbbr(clinics: readonly TreatmentClinic[]): string | null {
  const counts = new Map<string, number>()
  for (const clinic of clinics) {
    const state = (clinic.state ?? '').trim().toUpperCase()
    if (!/^[A-Z]{2}$/.test(state)) continue
    counts.set(state, (counts.get(state) ?? 0) + 1)
  }
  let best: string | null = null
  let bestCount = 0
  counts.forEach((count, state) => {
    if (count > bestCount || (count === bestCount && best !== null && state < best)) {
      best = state
      bestCount = count
    }
  })
  return best
}

/** "Dallas, TX" when the state is known, otherwise just "Dallas" (never a guessed state). */
export function cityStateLabel(cityName: string, stateAbbr: string | null): string {
  return stateAbbr ? cityName + ', ' + stateAbbr : cityName
}
