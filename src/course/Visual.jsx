import { useLayoutEffect, useRef, useState } from 'react'
import { simulate } from './model.js'

const number = (v, digits = 0) => v.toLocaleString('ru-RU', {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
})
export const dollars = v => number(v, 2) + ' $'
const percent = v => number(100 * v, 1) + ' %'

function Metric({ label, value, primary }) {
  return <div><dt>{label}</dt><dd className={primary ? 'primary-value' : ''}>{value}</dd></div>
}

function People({ model }) {
  const { acquiredAtZero, conversionPct, state, last } = model
  return <>
    <h2>Кто платит за подписку</h2>
    <dl className="lab-metrics">
      <Metric label="Установки" value={number(state.cohortSize)} />
      <Metric label="Подписчики" value={number(acquiredAtZero)} primary />
      <Metric label="Выручка за год" value={dollars(last.cumRevenue)} />
    </dl>
    <div className="people" aria-hidden="true">
      {Array.from({ length: 100 }, (_, i) => <i key={i} className={i < conversionPct ? 'paid' : ''} />)}
    </div>
    <p className="chart-caption">Одна точка — {state.cohortSize / 100} установок. Синим отмечены те, кто оформил подписку, серым — остальные.</p>
  </>
}

function Channels({ s, selected }) {
  const rows = s.channels.map((c, i) => ({ ...c, ...simulate(s, 'channel', i) }))
  const limit = Math.max(...rows.map(r => Math.abs(r.difference)))
  return <>
    <h2>После всех расходов</h2>
    <p className="chart-caption">За 12 месяцев на {number(s.cohortSize)} установок</p>
    <div className="channel-bars">
      {rows.map(({ name, difference }, i) => (
        <div key={name} data-active={selected === i}>
          <div className="lab-row"><strong>{name}</strong><b>{dollars(difference * s.cohortSize)}</b></div>
          <div className="bar-track" aria-hidden="true">
            <i data-loss={difference < 0} style={{ width: Math.abs(difference) / limit * 50 + '%' }} />
          </div>
        </div>
      ))}
    </div>
    <p className="chart-caption">Слева от нуля канал приносит убыток, справа — прибыль. Сумму за год считаем до округления дохода на установку.</p>
  </>
}

function Curve({ model, baseline, retention, payback, editing }) {
  const box = useRef(null)
  const [width, setWidth] = useState(510)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(220, entry.contentRect.width)))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  const { series, state, last } = model
  const ceiling = Math.max(series.at(-1).cumLtvPerCohort, baseline?.last.cumLtvPerCohort ?? 0, state.cacInput)
  const max = retention ? 100 : Math.ceil(ceiling / 4) * 4
  const top = 25, bottom = 212, left = 40, right = width - 18
  const x = t => left + (t - 1) * (right - left) / (series.length - 1)
  const y = v => bottom - v / max * (bottom - top)
  const value = row => retention ? row.retention * 100 : row.contribution
  const line = (rows, key = value) => rows.map(row => x(row.t) + ',' + y(key(row))).join(' ')
  const observed = state.points.at(-1).t
  const marks = series.length === 24 ? [1, 6, 12, 18, 24] : [1, 3, 6, 9, 12]
  const focus = editing ? 3 : state.horizon
  const focusValue = editing ? state.points[1].percent : value(last)
  const comparison = payback ? model : baseline
  const compareValue = payback ? row => row.cumLtvPerCohort : value
  const observedBefore = comparison?.state.points.at(-1).t
  return <>
    <div ref={box} className="curve">
      <svg viewBox={`0 0 ${width} 255`} role="img" aria-label={retention
        ? 'Удержание по месяцам. Прогноз на конец года ' + percent(last.retention)
        : 'Накоплено за выбранный период ' + dollars(last.contribution) + ' на установку при CAC ' + dollars(state.cacInput)}>
        <defs>
          <linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".23" />
            <stop stopColor="currentColor" stopOpacity=".015" offset="1" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map(i => {
          const v = max * i / 4
          return <g key={v}>
            <line x1={left} x2={right} y1={y(v)} y2={y(v)} className="gridline" />
            <text x={left - 8} y={y(v) + 4} textAnchor="end">{number(v)}{retention ? '%' : ' $'}</text>
          </g>
        })}
        {marks.map(t => <text key={t} x={x(t)} y={bottom + 24} textAnchor="middle">М{t}</text>)}
        <polygon points={`${left},${bottom} ${line(series)} ${right},${bottom}`} fill="url(#wash)" />
        {comparison && <>
          <polyline points={line(comparison.series.slice(0, observedBefore), compareValue)} className="curve-extra" />
          <polyline points={line(comparison.series.slice(observedBefore - 1), compareValue)} className="curve-extra projected" />
        </>}
        {!retention && <line x1={left} x2={right} y1={y(state.cacInput)} y2={y(state.cacInput)} className="cac" />}
        <polyline points={line(series.slice(0, observed))} className="curve-main" />
        <polyline points={line(series.slice(observed - 1))} className="curve-main projected" />
        <line x1={x(focus)} x2={x(focus)} y1={y(focusValue)} y2={bottom} className="cursor-line" />
        {retention && state.points.map(p => <g key={p.t}>
          <circle cx={x(p.t)} cy={y(p.percent)} r="5" className="observed" />
          <text x={x(p.t)} y={y(p.percent) - 14} className="observed-label" textAnchor="middle">{p.percent}%</text>
        </g>)}
        <circle cx={x(focus)} cy={y(focusValue)} r="12" fill="currentColor" opacity=".16" />
        <circle cx={x(focus)} cy={y(focusValue)} r="6" className="cursor-dot" />
      </svg>
    </div>
    <div className="legend">
      <span>{retention ? 'Модель' : payback ? 'Маржинальный доход' : 'После возвратов'}</span>
      {retention && <span className="dots">Данные</span>}
      {comparison && <span className="extra">{payback ? 'Выручка' : retention ? 'Прежний прогноз' : 'До возвратов'}</span>}
      {!retention && <span className="target">CAC {dollars(state.cacInput)}</span>}
    </div>
    <p className="chart-caption">Синий пунктир показывает прогноз после {observed}-го месяца.{' '}
      {retention && 'Модель сглаживает наблюдения, поэтому кривая может проходить рядом с точками.'}</p>
  </>
}

export default function Visual({ s, id, answer, model }) {
  const { state, last, difference, costs } = model
  const forecast = id === 'forecast', editing = id === 'returns', payback = id === 'payback'
  const retention = editing || forecast
  const original = forecast ? simulate(s, id, { observed: false })
    : id === 'refunds' && answer > 0 ? simulate(s, id, 0) : null
  return <section className="lab-figure" aria-label="Результаты расчёта">
    {id === 'cohort' ? <People model={model} /> : id === 'channel' ? <>
      <Channels s={s} selected={answer} />
      <dl className="lab-metrics">
        <Metric label="Доход на установку" value={dollars(last.contribution)} />
        <Metric label="Стоимость (CAC)" value={dollars(state.cacInput)} />
        <Metric label="Остаток" value={dollars(difference)} primary />
      </dl>
    </> : <>
      <h2>{retention ? 'Удержание подписчиков' : 'Накоплено на установку'}</h2>
      <dl className="lab-metrics" aria-live="polite">
        {retention ? <>
          {editing ? <Metric label="Месяц 3" value={answer + ' %'} primary />
            : <Metric label="М12 по двум точкам" value={percent(original.last.retention)} />}
          <Metric label={editing ? 'Прогноз на конец года' : 'М12 по трём точкам'} value={forecast && !answer.observed ? '—' : percent(last.retention)} primary={forecast} />
          {forecast && <Metric label="LTV на установку" value={dollars(last.cumLtvPerCohort)} />}
        </> : <>
          <Metric label={payback ? 'Выручка · М' + state.horizon : 'После возвратов'} value={dollars(last.cumLtvPerCohort)} primary={!payback} />
          <Metric label={payback ? 'После расходов' : 'До возвратов'} primary={payback}
            value={dollars(payback ? last.contribution : (original || model).last.cumLtvPerCohort)} />
          <Metric label="За вычетом CAC" value={dollars(difference)} />
        </>}
      </dl>
      <Curve model={model} baseline={forecast && !answer.observed ? null : original}
        retention={retention} editing={editing} payback={payback} />
    </>}
    <details className="model-note">
      <summary>Как устроен расчёт</summary>
      <p>Из {number(state.cohortSize)} новых пользователей {model.conversionPct} % оформили подписку. За каждый месяц активности подписчик приносит {state.arpuPerPeriod} $. Первую выручку учитываем в конце первого месяца. В момент установки платежа нет.</p>
      <p>Данные об удержании{state.points.map(p => ' · М' + p.t + ' — ' + p.percent + ' %')}. По этим точкам калькулятор подбирает степенную кривую. Для каждого месяца умножаем долю активных подписчиков по модели на {number(model.acquiredAtZero)} и на {state.arpuPerPeriod} $.</p>
      <p>Чтобы получить LTV по выручке на установку, складываем месячную выручку после возвратов и делим на {number(state.cohortSize)}.
        {costs > 0 && ' В этом задании из выручки дополнительно вычитаем ' + costs + ' % переменных расходов. В свободном расчёте эта поправка не учитывается.'}</p>
    </details>
  </section>
}
