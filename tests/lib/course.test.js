import { describe, expect, it } from 'vitest'
import { checkAnswer, initialAnswer, simulate, validCatalog } from '../../src/course/model.js'
import { encodeState, decodeState } from '../../src/lib/share.js'

const s = {
  retention: [80, 50, 35], conversion: 10, improved: 15, arpuPerPeriod: 10,
  cohortSize: 1000, cacInput: 6, costPct: 20, horizon: 12,
  channels: [
    { name: 'Search', conversion: 12, cac: 4.5 },
    { name: 'Partners', conversion: 18, cac: 6 },
    { name: 'Ads', conversion: 22, cac: 9 },
  ],
}
const solutions = {
  returns: 50, cohort: 'entrant', forecast: { observed: true, direction: 'down' },
  refunds: 16, payback: 13, channel: 1,
}
const catalog = {
  scenario: s, version: 1,
  lessons: { da: { title: 'Lesson', url: 'da-9-3-retention-cohorts.html', num: '9.3' } },
  tasks: Object.keys(solutions).map(id => ({ id, title: id, lesson: 'da', prompt: id, hint: id, success: id, experiment: id })),
}

describe('Course mode', () => {
  it('only accepts supported exercises, local lesson paths and model parameters', () => {
    expect(validCatalog(catalog)).toBe(true)
    for (const bad of [null, {}, { ...catalog, version: 2 }, { ...catalog, tasks: [null] },
      { ...catalog, scenario: { ...s, retention: [35, 50, 80] } },
      { ...catalog, scenario: { ...s, channels: [null, null, null] } },
      { ...catalog, tasks: catalog.tasks.map(t => ({ ...t, id: 'other' })) },
      { ...catalog, lessons: { da: { ...catalog.lessons.da, url: 'https://example.com' } } }]) {
      expect(validCatalog(bad)).toBe(false)
    }
  })
  for (const [id, answer] of Object.entries(solutions)) {
    it(id + ' rejects the default, accepts the solution, and exports a normal calculator state', () => {
      expect(checkAnswer(s, id, initialAnswer(id, s))).toBeTruthy()
      expect(checkAnswer(s, id, answer)).toBe('')
      const { state } = simulate(s, id, answer)
      // The standalone CAC field is a string so it can also be left blank.
      expect(decodeState(encodeState(state))).toMatchObject({ ...state, cacInput: String(state.cacInput) })
    })
  }
  it('compares revenue per user with the same denominator as CAC', () => {
    const { last, acquiredAtZero } = simulate(s, 'cohort', 'entrant')
    expect(acquiredAtZero).toBe(150)
    expect(last.cumLtvPerCohort).toBeCloseTo(7.197742, 5)
    expect(last.cumLtvPerAcquired).toBeCloseTo(47.984944, 5)
    expect(checkAnswer(s, 'cohort', 'subscriber')).toBeTruthy()
    expect(checkAnswer(s, 'cohort', 'total')).toBeTruthy()
  })
  it('requires an observed M6 and recalculates the forecast', () => {
    expect(checkAnswer(s, 'forecast', { observed: false, direction: 'down' })).toBeTruthy()
    expect(simulate(s, 'forecast', { observed: false }).last.retention).toBeCloseTo(0.27631, 5)
    expect(simulate(s, 'forecast', { observed: true }).last.retention).toBeCloseTo(0.25854, 5)
  })
  it('checks both sides of the revenue threshold, including exact equality', () => {
    expect(checkAnswer(s, 'refunds', 15)).toBeTruthy()
    expect(checkAnswer(s, 'refunds', 17)).toBeTruthy()
    const exact = simulate(s, 'refunds', 18).last.cumLtvPerCohort
    expect(checkAnswer({ ...s, cacInput: exact }, 'refunds', 18)).toBe('')
  })
  it('identifies the first month after service costs, distinct from revenue payback', () => {
    const model = simulate(s, 'payback', 12)
    expect(model.series.find(v => v.cumLtvPerCohort >= s.cacInput).t).toBe(10)
    expect(model.last.contribution).toBeCloseTo(5.76)
    expect(model.breakEven).toBe(13)
    expect(checkAnswer(s, 'payback', 14)).toBeTruthy()
  })
  it('evaluates profit using unrounded per-install amounts and actual channel prices', () => {
    expect(simulate(s, 'channel', 1).difference * s.cohortSize).toBeCloseTo(909.83)
    expect(simulate(s, 'channel', 2).difference).toBeLessThan(0)
    expect(checkAnswer({ ...s, channels: [...s.channels].reverse() }, 'channel', 2)).toBeTruthy()
    expect(checkAnswer({ ...s, channels: [s.channels[1], s.channels[0], s.channels[2]] }, 'channel', 0)).toBe('')
  })
})
