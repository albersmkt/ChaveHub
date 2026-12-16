import { Access, Counter } from './Presence'
import React, { useState as state, useEffect, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Check,
  ArrowRight,
  ArrowLeft,
  LockKeyhole,
  KeyRound,
  ChevronDown,
  CircleHelp,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownLeft,
  Building2,
} from 'lucide-react'
import { api, Logo, ThemeButton } from './common'
import '@fontsource-variable/inter/index.css'
import './style.css'
const Admin = lazy(() => import('./Admin'))
function Card({ back = false, choose }) {
  return (
    <button
      className={'card ' + (back ? 'orange' : '')}
      onClick={() => choose(back ? 'back' : 'out')}
    >
      <svg
        className="waves"
        viewBox="0 0 400 270"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {Array.from({ length: 24 }, (_, i) => (
          <path
            key={i}
            d={`M${120 + i * 12} 300 Q${345 + i * 5} ${215 - i * 9} 450 ${205 - i * 12}`}
          />
        ))}
      </svg>
      <div className="symbol">
        <KeyRound size={36} />
        {back ? <ArrowDownLeft /> : <ArrowUpRight />}
      </div>
      <strong>{back ? 'Devolver chave' : 'Retirar chave'}</strong>
      <span>
        {back
          ? 'Registre a devolução de uma ou mais chaves.'
          : 'Selecione as chaves que deseja retirar.'}
      </span>
      <i>
        <ArrowRight size={23} />
      </i>
    </button>
  )
}
export function Flow({
  direction,
  exit,
  goBack = exit,
  assisted = false,
  pass = '',
  onExpired = () => {},
}) {
  const [step, set] = state(0),
    [code, C] = state(''),
    [user, U] = state<any>({}),
    [items, I] = state<any[]>([]),
    [error, E] = state(''),
    [busy, B] = state(false),
    [query, Q] = state('')
  const [drafts, setDrafts] = state(new Map<string, string>())
  const rooms = Array.from(
    new Map(items.map((x) => [x.room, x.place])).entries(),
  )
  const reports = rooms
    .filter(([room]) => drafts.has(room))
    .map(([room]) => ({ room, notes: drafts.get(room)!.trim() }))
  function report(room: string, notes?: string) {
    setDrafts((old) => {
      const next = new Map(old)
      if (notes === undefined) next.delete(room)
      else next.set(room, notes)
      return next
    })
  }
  const back = direction === 'back',
    verb = back ? 'Devolução' : 'Retirada'
  async function submit(e) {
    e.preventDefault()
    if (busy || (step > 0 && !items.length)) return
    E('')
    B(true)
    try {
      const data = { direction, code, assisted, items, pass }
      if (!navigator.onLine)
        throw Error(
          'Sem conexão. Movimentação não registrada. Tente novamente quando a conexão voltar.',
        )
      if (!step) {
        U(await api('identify', data))
        set(1)
      } else if (step === 1) set(2)
      else {
        await api('move', back ? { ...data, reports } : data)
        set(3)
      }
    } catch (e: any) {
      if (e.expired) onExpired()
      else E(e.message)
    } finally {
      B(false)
    }
  }
  useEffect(() => {
    if (step) {
      let id = setTimeout(exit, step === 3 ? 8000 : 120000)
      return () => clearTimeout(id)
    }
  }, [step, items, query])
  const picking = step === 1 || step === 2
  const visible =
    step === 2
      ? items
      : (user.options || []).filter((x) =>
          [x.place, x.name, x.code, x.slot]
            .join(' ')
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        )
  const heading = React.useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (step === 1 || step === 2) heading.current?.focus()
  }, [step])
  return (
    <form className={picking ? 'panel keyPanel' : 'panel'} onSubmit={submit}>
      {step === 3 ? (
        <>
          <CheckCircle2 size={52} color="#16a34a" />
          <h2>{verb + ' registrada com sucesso!'}</h2>
          {reports.length > 0 && (
            <p>
              {reports.length === 1
                ? 'Ocorrência enviada ao Patrimônio.'
                : 'Ocorrências enviadas ao Patrimônio.'}
            </p>
          )}
          <button type="button" onClick={exit}>
            Concluir
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => {
              E('')
              if (step) {
                if (step === 1) {
                  I([])
                  setDrafts(new Map())
                  Q('')
                }
                set(step - 1)
              } else goBack()
            }}
          >
            <ArrowLeft /> Voltar
          </button>
          <h2 ref={heading} tabIndex={-1}>
            {back ? 'Devolver chave' : 'Retirar chave'}
          </h2>
          {!step ? (
            <>
              <label>
                Registro funcional
                <input
                  autoFocus
                  required
                  placeholder="00000"
                  value={code}
                  inputMode="numeric"
                  pattern="[0-9]{5}"
                  maxLength={5}
                  autoComplete="off"
                  onChange={(e) => C(e.target.value.replace(/\D/g, ''))}
                />
              </label>
            </>
          ) : (
            <>
              <b>
                {user.name} · {code}
              </b>
              <p>
                {step === 2
                  ? 'Confira antes de confirmar'
                  : back
                    ? 'Chaves em sua posse'
                    : 'Chaves disponíveis'}
              </p>
              {step === 1 && user.options.length > 0 && (
                <input
                  type="search"
                  aria-label="Buscar ambiente ou chave"
                  placeholder="Buscar ambiente ou chave"
                  value={query}
                  onChange={(e) => Q(e.target.value)}
                />
              )}
              {!visible.length && (
                <p role="status">
                  {query
                    ? 'Nenhuma chave corresponde à busca.'
                    : 'Nenhuma chave encontrada.'}
                </p>
              )}
              <div className="keyGrid">
                {visible.map((x) => {
                  const selected = items.includes(x)
                  const details = (
                    <>
                      <strong>{x.place}</strong>
                      <span>
                        {x.name} · {x.code}
                      </span>
                      {x.slot && <span>Posição {x.slot}</span>}
                    </>
                  )
                  return step === 2 ? (
                    <div className="keyTile" key={x.code}>
                      <KeyRound />
                      {details}
                    </div>
                  ) : (
                    <label
                      className={'keyTile' + (selected ? ' chosen' : '')}
                      key={x.code}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(e) => {
                          if (
                            !e.target.checked &&
                            !items.some(
                              (other) => other !== x && other.room === x.room,
                            )
                          )
                            report(x.room)
                          I(
                            e.target.checked
                              ? [...items, x]
                              : items.filter((y) => y !== x),
                          )
                        }}
                      />
                      <KeyRound aria-hidden="true" />
                      <i>{selected && <Check size={14} strokeWidth={3} />}</i>
                      {details}
                    </label>
                  )
                })}
              </div>
              {back &&
                step === 2 &&
                rooms.map(([room, place], index) => (
                  <fieldset key={room} className="roomReport" disabled={busy}>
                    <legend>{place} · Houve alguma ocorrência?</legend>
                    <div>
                      {['Não', 'Sim'].map((label, i) => (
                        <label key={label}>
                          <input
                            type="radio"
                            name={'report' + index}
                            checked={drafts.has(room) === Boolean(i)}
                            onChange={() => report(room, i ? '' : undefined)}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                    {drafts.has(room) && (
                      <label>
                        O que aconteceu?
                        <textarea
                          required
                          maxLength={1000}
                          rows={3}
                          value={drafts.get(room)}
                          onChange={(e) => report(room, e.target.value)}
                          placeholder="Ex. Uma cadeira quebrada e um cabo de rede solto."
                        />
                      </label>
                    )}
                  </fieldset>
                ))}
            </>
          )}
          <div className={picking ? 'keyActions' : 'flowActions'}>
            {error && <p role="alert">{error}</p>}
            {picking && (
              <span role="status">
                {items.length === 0
                  ? 'Selecione uma ou mais chaves'
                  : items.length === 1
                    ? '1 chave selecionada'
                    : items.length + ' chaves selecionadas'}
              </span>
            )}
            <button
              disabled={
                busy ||
                (step > 0 && !items.length) ||
                (step === 2 && reports.some((r) => !r.notes))
              }
            >
              {busy
                ? 'Aguarde…'
                : step === 2
                  ? 'Confirmar ' + verb.toLowerCase()
                  : step === 1
                    ? 'Revisar ' + verb.toLowerCase()
                    : 'Continuar'}
              <ArrowRight />
            </button>
          </div>
        </>
      )}
    </form>
  )
}
function Portal() {
  const [access, allow] = state<{ pass: string; until: number } | null>(null)
  const [notice, tell] = state('')
  const [seconds, remaining] = state(0)
  function finish(message = '') {
    D('')
    allow(null)
    tell(message)
  }
  function expire() {
    finish('Acesso encerrado. Digite o código atual do painel.')
  }
  useEffect(() => {
    if (!access) return
    function tick() {
      const left = Math.ceil((access!.until - Date.now()) / 1000)
      if (left <= 0) expire()
      else remaining(left)
    }
    tick()
    const interval = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('pageshow', tick)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('pageshow', tick)
    }
  }, [access])
  const [dir, D] = state(''),
    [online, O] = state(navigator.onLine)
  useEffect(() => {
    window.ononline = () => O(true)
    window.onoffline = () => O(false)
    api('mode')
      .then(() => O(true))
      .catch(() => O(false))
  }, [dir])
  return (
    <div className="portal">
      <header>
        <Logo />
        <ThemeButton />
        <a className="adminlink" aria-label="Área administrativa" href="/admin">
          <LockKeyhole size={17} />
          <span>Área administrativa</span>
        </a>
      </header>
      {access && (
        <div className="accessTime">
          Acesso válido por {Math.floor(seconds / 60)}min{' '}
          {String(seconds % 60).padStart(2, '0')}s{' '}
          <button
            className="link"
            onClick={() => {
              api('endAccess', { pass: access.pass }).catch(() => {})
              finish()
            }}
          >
            Encerrar
          </button>
        </div>
      )}
      <main>
        {!access ? (
          <Access onAccess={allow} notice={notice} />
        ) : dir ? (
          <Flow
            direction={dir}
            pass={access.pass}
            onExpired={expire}
            goBack={() => D('')}
            exit={() => finish()}
          />
        ) : (
          <section className="home">
            <h1>
              Portal do funcionário<span>.</span>
            </h1>
            <p>Controle de chaves. Gestão inteligente.</p>
            <div className="cards">
              <Card choose={D} />
              <Card choose={D} back />
            </div>
            <details>
              <summary>
                <CircleHelp size={19} />
                Como funciona?
                <ChevronDown size={17} />
              </summary>
              <p>
                Escolha uma operação, informe seu registro de cinco dígitos e
                selecione as chaves. Confira o resumo e aguarde a confirmação.
                Em caso de dúvida, procure o setor de Patrimônio.
              </p>
            </details>
          </section>
        )}
      </main>
      <footer>
        <span>
          <Building2 size={18} />
          Senac <em /> Patrimônio
        </span>
        <div className="initiative">
          <p>
            Uma iniciativa do <strong>Comitê de Inovação</strong>
          </p>
          <img
            src="/inovacao-registro.svg"
            alt="Inovação Registro"
            width="120"
            height="30"
          />
        </div>
        <span>
          <i style={{ background: online ? '#16a34a' : '#dc2626' }} />
          {online ? 'Sistema online' : 'Sem conexão'}
        </span>
      </footer>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  location.pathname === '/codigo' ? (
    <Counter />
  ) : location.pathname.startsWith('/admin') ? (
    <Suspense fallback="Carregando…">
      <Admin />
    </Suspense>
  ) : (
    <Portal />
  ),
)
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js')
