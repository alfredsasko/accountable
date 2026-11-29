/** Stage names, colors and usual probabilities, and the expected revenue
 *  formula, the same as the backend's. */

export type StageKey = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost'

export type Stage = {
  key: StageKey
  name: string
  probability: number
  /** Bars and the split bar */
  fill: string
  /** Pills: a darker fill where small white text sits on it */
  pill: string
  pillText: string
  /** The pipeline column's tint */
  tint: string
}

export const STAGES: Stage[] = [
  {
    key: 'new',
    name: 'New',
    probability: 10,
    fill: 'var(--sea-green)',
    pill: 'var(--sea-green)',
    pillText: 'var(--midnight)',
    tint: 'var(--tint-new)',
  },
  {
    key: 'qualified',
    name: 'Qualified',
    probability: 25,
    fill: 'var(--marigold)',
    pill: 'var(--marigold)',
    pillText: 'var(--midnight)',
    tint: 'var(--tint-qualified)',
  },
  {
    key: 'proposal',
    name: 'Proposal',
    probability: 50,
    fill: 'var(--coral)',
    pill: 'var(--coral)',
    pillText: 'var(--midnight)',
    tint: 'var(--tint-proposal)',
  },
  {
    key: 'negotiation',
    name: 'Negotiation',
    probability: 75,
    fill: 'var(--cerulean)',
    pill: 'var(--cerulean-fill)',
    pillText: 'var(--white)',
    tint: 'var(--tint-negotiation)',
  },
  {
    key: 'won',
    name: 'Won',
    probability: 100,
    fill: 'var(--won)',
    pill: 'var(--won)',
    pillText: 'var(--won-text)',
    tint: 'var(--tint-won)',
  },
  {
    key: 'lost',
    name: 'Lost',
    probability: 0,
    fill: 'var(--quiet)',
    pill: 'var(--quiet)',
    pillText: 'var(--quiet-text)',
    tint: 'var(--tint-lost)',
  },
]

export const OPEN_STAGES: StageKey[] = ['new', 'qualified', 'proposal', 'negotiation']
export const CLOSED_STAGES: StageKey[] = ['won', 'lost']

const byKey = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<StageKey, Stage>

export function stage(key: StageKey): Stage {
  return byKey[key]
}

export function stageName(key: StageKey): string {
  return byKey[key].name
}

export function usualProbability(key: StageKey): number {
  return byKey[key].probability
}

export function isOpen(key: StageKey): boolean {
  return OPEN_STAGES.includes(key)
}

/** Rounds whole hundredths to whole dollars, half up: (n + 50) // 100 */
function roundHundredths(hundredths: number): number {
  return Math.floor((hundredths + 50) / 100)
}

/** One deal: value x probability / 100, rounded half up. */
export function expectedRevenue(value: number, probability: number): number {
  return roundHundredths(value * probability)
}

/** A total: add up value x probability first, then round once at the end. */
export function totalExpectedRevenue(deals: Array<{ value: number; probability: number }>): number {
  return roundHundredths(deals.reduce((sum, d) => sum + d.value * d.probability, 0))
}

/** The message after a stage change (spec 2.4 and plan 2.1). */
export function stageChangeMessage(
  name: string,
  stage: StageKey,
  effects: { close_date_set: boolean; contact_now_customer: { name: string } | null },
  closeDate: string | null,
): string {
  const parts: string[] = []
  if (stage === 'won') parts.push(`${name} won.`)
  else if (stage === 'lost') parts.push(`${name} lost.`)
  else parts.push(`${name} moved to ${stageName(stage)}.`)
  if (effects.close_date_set && closeDate) parts.push(`Close date set to ${closeDate}.`)
  if (effects.contact_now_customer) parts.push(`${effects.contact_now_customer.name} is now a customer.`)
  return parts.join(' ')
}
