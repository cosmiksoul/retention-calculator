import { useEffect, useState } from 'react'
import { buildShareUrl, encodeState } from '../lib/share.js'
import { checkAnswer, initialAnswer, simulate, validCatalog } from './model.js'
import Visual, { dollars } from './Visual.jsx'
import './lab.css'

const params = new URLSearchParams(location.search)
const route = /^[a-z0-9-]{1,60}$/.test(params.get('path') || '') ? params.get('path') : ''
const taskUrl = id => '?course=analytics-101&task=' + id + (route ? '&path=' + route : '')
const catalogUrl = '/analytics-101/ltv.html'
const savedKey = id => 'a101-ltv-ok-' + id

function Choices({ options, value, onChange, label }) {
  return <fieldset className="lab-choices">
    <legend>{label}</legend>
    {options.map(([key, title, caption]) =>
      <label key={key}>
        <input type="radio" name="choice" value={key} checked={value === key}
          onChange={() => onChange(key)} />
        <span>{title}</span>{caption && <small>{caption}</small>}
      </label>)}
  </fieldset>
}

function Control({ id, s, model, answer, update }) {
  const { last } = model
  if (id === 'cohort') return <Choices value={answer} onChange={update} label="Сумма для сравнения с CAC"
    options={[['subscriber', dollars(last.cumLtvPerAcquired)], ['total', dollars(last.cumRevenue)],
      ['entrant', dollars(last.cumLtvPerCohort)]]} />
  if (id === 'channel') return <Choices value={answer} onChange={update} label="Канал · доля подписчиков · CAC"
    options={s.channels.map((c, i) => [i, c.name, c.conversion + ' % · ' + dollars(c.cac)])} />
  if (id === 'forecast') return <>
    <label className="lab-observation">
      <input type="checkbox" checked={answer.observed} onChange={e => update({ observed: e.target.checked, direction: '' })} />
      Учесть месяц 6 · {s.retention[2]} %
    </label>
    <Choices value={answer.direction} onChange={direction => update({ ...answer, direction })}
      options={[['up', 'Вырос'], ['down', 'Снизился'], ['same', 'Не изменился']]} label="Прогноз на месяц 12" />
  </>
  const [label, min, max] = {
    returns: ['Удержание в М3', s.retention[2], s.retention[0]],
    refunds: ['Доля возвратов', 0, 50],
    payback: ['Месяц окупаемости', 1, 24],
  }[id]
  const suffix = id === 'payback' ? '' : ' %'
  return <div className="lab-slider">
    <label htmlFor="value">{label}</label>
    <div className="stepper">
      <button type="button" disabled={answer <= min} aria-label="Уменьшить" onClick={() => update(answer - 1)}>−</button>
      <output htmlFor="value">{answer}{suffix}</output>
      <button type="button" disabled={answer >= max} aria-label="Увеличить" onClick={() => update(answer + 1)}>+</button>
    </div>
    <input id="value" type="range" min={min} max={max} value={answer}
      style={{ '--pos': (answer - min) / (max - min) * 100 + '%' }}
      onChange={e => update(e.target.valueAsNumber)} />
    <div className="lab-row"><span>{min}{suffix}</span><span>{max}{suffix}</span></div>
  </div>
}

function solved(tasks) {
  try {
    return tasks.filter(t => localStorage.getItem(savedKey(t.id)) === '1').map(t => t.id)
  } catch {
    return []
  }
}

function Exercise({ data, task }) {
  const { scenario: s, tasks, lessons } = data
  const { id } = task
  const lesson = lessons[task.lesson]
  const [answer, setAnswer] = useState(() => initialAnswer(id, s))
  const [result, setResult] = useState(null)
  const [done, setDone] = useState(() => solved(tasks))
  const index = tasks.indexOf(task)
  const next = [...tasks.slice(index + 1), ...tasks.slice(0, index)].find(t => !done.includes(t.id))
  const model = simulate(s, id, answer)
  const shared = buildShareUrl(encodeState(model.state), location.pathname)
  const lessonUrl = '/analytics-101/' + lesson.url + (route ? '?path=' + route : '')
  useEffect(() => {
    document.title = task.title + ' · Калькулятор LTV · Аналитика 101'
    const sync = () => setDone(solved(tasks))
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [tasks, task])
  function update(value) {
    setAnswer(value)
    setResult(null)
  }
  function check() {
    const error = checkAnswer(s, id, answer)
    if (error) return setResult({ error })
    try {
      localStorage.setItem(savedKey(id), '1')
      setDone(solved(tasks))
      setResult({ saved: true })
    } catch {
      setResult({ saved: false })
    }
  }

  return <main className="ltv-lab">
    <div className="lab-top">
      <a href={lessonUrl} className="back-lesson">← Урок {lesson.num} · {lesson.title}</a>
      <nav className="lab-steps" aria-label="Задания">
        <span>Задание {index + 1} из {tasks.length}</span>
        {tasks.map((t, i) => <a key={t.id} href={taskUrl(t.id)}
          aria-label={`${i + 1}. ${t.title}${done.includes(t.id) ? ' · решено' : ''}`}
          title={t.title} aria-current={id === t.id ? 'step' : undefined}
          data-solved={done.includes(t.id)}>{done.includes(t.id) ? '✓' : i + 1}</a>)}
      </nav>
    </div>
    <h1>{task.title}</h1>
    <div className="lab-body">
      <div className="lab-question">
        <p>{task.prompt}</p>
        <Control id={id} s={s} model={model} answer={answer} update={update} />
      </div>
      <Visual id={id} s={s} answer={answer} model={model} />
      <div className="lab-check">
        <details><summary>Подсказка</summary><p>{task.hint}</p></details>
        <div role="status" aria-live="polite">
          {result && <div className={'lab-response ' + (result.error ? 'retry' : 'success')}>
            <strong>{result.error ? 'Попробуйте ещё раз' : 'Верно!'}</strong>
            <p>{result.error || task.success}</p>
            {result.saved === false && <p>Браузер запретил сохранение. Отметка о решении не попадёт в учебник.</p>}
          </div>}
        </div>
        <div className="lab-actions">
          {result && !result.error
            ? <a className="lab-primary" href={next ? taskUrl(next.id) : catalogUrl}>
              {next ? 'Следующее задание →' : 'К списку заданий →'}</a>
            : <button className="lab-primary" type="button" onClick={check}>Проверить ответ</button>}
          <button type="button" className="lab-reset" onClick={() => update(initialAnswer(id, s))}>Сбросить</button>
        </div>
      </div>
    </div>
    <div className="lab-bottom">
      <div><h2>Что ещё проверить</h2>
        <p>{task.experiment}
          {model.costs > 0 && ' В полном калькуляторе LTV считается по выручке до вычета переменных расходов.'}</p>
      </div>
      <a href={shared} className="free-link" target="_blank" rel="noopener">Свободный расчёт ↗</a>
    </div>
  </main>
}

export default function Lab() {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetch('/analytics-101/ltv.json', { signal }).then(res => {
      if (!res.ok) throw new Error()
      return res.json()
    }).then(catalog => {
      if (!validCatalog(catalog)) throw new Error()
      if (!signal.aborted) setData(catalog)
    }).catch(() => { if (!signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [])
  if (!data && !failed) return <p className="ltv-lab" role="status">Загружаем задание…</p>
  const task = data?.tasks.find(t => t.id === params.get('task'))
  if (!task) return <main className="ltv-lab">
    <h1>{failed ? 'Не удалось загрузить задания' : 'Задание не найдено'}</h1>
    <div className="lab-actions">
      <a className="lab-primary" href={catalogUrl}>К списку заданий</a>
      {failed && <button onClick={() => location.reload()}>Повторить</button>}
      <a href={location.pathname}>Свободный расчёт</a>
    </div>
  </main>
  return <Exercise data={data} task={task} />
}
