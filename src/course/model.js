import { fitPowerLaw } from '../lib/powerLaw.js'
import { cohortLtv, funnelCascade, payback } from '../lib/calc.js'

// Only these exercises can award progress. Text, lesson links and the
// numerical scenario are published together by the textbook.
const ids = ['returns', 'cohort', 'forecast', 'refunds', 'payback', 'channel']
const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max
const text = value => typeof value === 'string' && value.trim().length > 0

export function validCatalog(data) {
  const s = data?.scenario
  return data?.version === 1 && Array.isArray(data.tasks) && data.tasks.length === ids.length
    && ids.every((id, i) => {
      const t = data.tasks[i]
      const lesson = data.lessons?.[t?.lesson]
      return t?.id === id && [t.title, t.hint, t.prompt, t.success, t.experiment, lesson?.title, lesson?.num].every(text)
        && /^da-[0-9]+-[0-9]+-[a-z0-9-]+\.html$/.test(lesson.url)
    })
    && Number.isInteger(s?.horizon) && s.horizon === 12
    && between(s.cohortSize, 1, 1e7) && between(s.arpuPerPeriod, 1, 1e4)
    && between(s.cacInput, 0.01, 1e4) && between(s.costPct, 0, 99)
    && [s.conversion, s.improved].every(n => between(n, 1, 100))
    && Array.isArray(s.retention) && s.retention.length === 3
    && s.retention.every((n, i) => between(n, 1, 100) && (!i || n < s.retention[i - 1]))
    && Array.isArray(s.channels) && s.channels.length === 3
    && s.channels.every(c => text(c?.name) && between(c.conversion, 1, 100) && between(c.cac, 0.01, 1e4))
}

export function initialAnswer(id, s) {
  switch (id) {
    case 'returns': return s.retention[1] + 12
    case 'forecast': return { observed: false, direction: '' }
    case 'refunds': return 0
    case 'payback': return s.horizon
    case 'channel': return 0
    default: return ''
  }
}

// Keep the standalone calculator's definition of LTV. Variable service
// costs are a separate step, never folded into ARPU or the refund rate.
export function simulate(s, id, answer) {
  const channel = id === 'channel' ? s.channels[answer] : null
  const conversionPct = channel?.conversion ?? (id === 'returns' ? s.conversion : s.improved)
  const costs = id === 'payback' || id === 'channel' ? s.costPct : 0
  const [m1, m3, m6] = s.retention
  const points = [{ t: 1, percent: m1 }, { t: 3, percent: id === 'returns' ? answer : m3 }]
  if (id !== 'forecast' || answer.observed) points.push({ t: 6, percent: m6 })
  const state = {
    period: 'month', points, cohortSize: s.cohortSize, cacInput: channel?.cac ?? s.cacInput,
    funnel: [{ label: 'Paid', conversionPct }], arpuPerPeriod: s.arpuPerPeriod,
    refundRate: id === 'refunds' ? answer : 0, horizon: id === 'payback' ? answer : s.horizon,
  }
  const fit = fitPowerLaw(points.map(({ t, percent }) => ({ t, r: percent / 100 })))
  const { acquiredAtZero, oneTimeRevenue } = funnelCascade(state)
  // Keep the entire payback chart visible as the learner moves the cursor.
  const series = cohortLtv({
    ...state, fit, acquiredAtZero, oneTimeRevenue, refundRate: state.refundRate / 100,
    horizon: id === 'payback' ? 24 : state.horizon,
  }).map(row => ({
    ...row, contribution: row.cumLtvPerCohort * (1 - costs / 100),
  }))
  const last = series[state.horizon - 1]
  const breakEven = payback(series.map(row => ({ t: row.t, cumLtvPerCohort: row.contribution })), state.cacInput)
  return {
    state, series, conversionPct, acquiredAtZero, last, costs, breakEven,
    difference: last.contribution - state.cacInput,
  }
}

export function checkAnswer(s, id, answer) {
  const current = simulate(s, id, answer)
  switch (id) {
    case 'returns':
      if (answer === s.retention[1]) return ''
      return answer > s.retention[1]
        ? 'Вы захватили тех, кто вернулся позже. Сколько человек открыли приложение в самом третьем месяце?'
        : 'Проверьте знаменатель. В начале было ровно 100 подписчиков.'
    case 'cohort':
      if (answer === 'entrant') return ''
      if (answer === 'subscriber') return 'Рекламу оплатили для всех 1 000 пользователей, а подписку оформили только 150. Сравните величины в расчёте на одного привлечённого пользователя.'
      return answer ? 'Это выручка всей когорты. CAC указан за одну установку.' : 'Выберите одну из трёх сумм.'
    case 'forecast': {
      if (!answer.observed) return 'Сначала добавьте наблюдение за шестой месяц.'
      if (!answer.direction) return 'Как изменился прогноз на конец года? Выберите ответ.'
      const before = simulate(s, id, { observed: false }).last.retention
      const after = current.last.retention
      const direction = after < before ? 'down' : after > before ? 'up' : 'same'
      return answer.direction === direction ? '' : 'Сравните прогноз на месяц 12 с прежней оценкой для того же месяца.'
    }
    case 'refunds':
      if (current.difference < 0) return 'После возвратов выручки не хватит на рекламу. Уменьшите долю возвратов.'
      return simulate(s, id, answer + 1).difference >= 0
        ? 'Затраты покрыты, но можно вернуть больше. Найдите последний целый процент до пересечения с CAC.' : ''
    case 'payback':
      if (answer === current.breakEven) return ''
      return current.difference < 0
        ? 'Пока накопленного маржинального дохода не хватает. Сдвиньте месяц вправо.'
        : 'Затраты уже покрыты. Проверьте, не случилось ли это раньше.'
    case 'channel': {
      const best = Math.max(...s.channels.map((_, i) => simulate(s, id, i).difference))
      if (current.difference === best && best >= 0) return ''
      return current.difference < 0
        ? 'Этот канал убыточен. Расходы на рекламу выше маржинального дохода.'
        : 'Этот канал окупается, но другой принесёт больше. Сравните суммы после вычета CAC.'
    }
    default: throw new Error('Unsupported exercise')
  }
}
