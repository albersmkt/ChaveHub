import Rooms, { RoomKeys } from './Rooms'
import Audit from './Audit'
import { useState, useEffect, useRef } from 'react'
import {
  LayoutDashboard,
  QrCode,
  KeyRound,
  ArrowLeftRight,
  Users,
  Building2,
  TriangleAlert,
  ChartColumn,
  UserCog,
  History,
  Settings,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Plus,
} from 'lucide-react'
import { api, Logo, ThemeButton, usePreference } from './common'
import { Flow } from './main'
import { Reports, Table, Import, day, date, mins, status, csv } from './reports'
import './admin.css'
const pages = [
  'Dashboard',
  'Monitoramento de chaves',
  'Movimentações',
  'Funcionários',
  'Salas e chaves',
  'Ocorrências',
  'Relatórios',
  'Usuários e permissões',
  'Auditoria',
  'Configurações',
  'Sair',
]
const icons = [
  LayoutDashboard,
  QrCode,
  KeyRound,
  ArrowLeftRight,
  Users,
  Building2,
  TriangleAlert,
  ChartColumn,
  UserCog,
  History,
  Settings,
  LogOut,
]
const tables = [
  '',
  '',
  '',
  'employees',
  'rooms',
  'incidents',
  '',
  'admin_users',
]
const fields = {
  employees: 'code name email job sector active',
  rooms: 'code name description kind location minutes notes active',
  keys: 'code name room slot kind state notes',
  incidents: 'key kind notes',
  admin_users: 'email name role active password',
}
const labels = {
  code: 'Código',
  name: 'Nome',
  email: 'E-mail',
  job: 'Cargo',
  sector: 'Setor',
  active: 'Ativo',
  description: 'Descrição',
  kind: 'Tipo',
  location: 'Localização',
  minutes: 'Tempo máximo (min)',
  notes: 'Observações',
  room: 'Ambiente',
  slot: 'Posição',
  state: 'Estado',
  key: 'Chave',
  role: 'Perfil',
  password: 'Senha (12+ caracteres)',
  grace: 'Tolerância (min)',
  deadline: 'Limite diário',
}
const states = [
  'Disponível',
  'Indisponível',
  'Manutenção',
  'Extraviada',
  'Inativa',
]
const colors = {
  Disponível: 'var(--status-green)',
  Indisponível: 'var(--status-gray)',
  Inativa: 'var(--status-gray)',
  Manutenção: 'var(--status-blue)',
  Extraviada: 'var(--status-purple)',
  'Em uso': 'var(--status-amber)',
  Atrasada: 'var(--status-red)',
}
function isPending(x) {
  return x.movement != null && !x.resolved_at
}
function Board({ d, open, full, alerts }) {
  const flagged = new Set(alerts.map((x) => x.room))
  const board = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = board.current
    if (!el || full) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const count = d.keys.length
      // Maximize the room label while reserving space for the current holder.
      let best = 0
      let cols = 2
      for (
        let n = 1;
        n <= Math.min(count, Math.floor((width + 12) / 142));
        n++
      ) {
        const rows = Math.ceil(count / n)
        const score = Math.min(
          (width + 12) / n - 12,
          1.45 * ((height + 12) / rows - 12),
        )
        if (score > best) {
          best = score
          cols = n
        }
      }
      el.style.setProperty('--columns', String(cols))
      el.style.setProperty(
        '--room-size',
        Math.max(17, Math.min(38, best * 0.14)) + 'px',
      )
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [full, d.keys.length])
  const active = d.moves.filter((m) => !m.finished),
    today = (v) => v && day(v) === day(d.now)
  const cards = d.keys.map((k) => {
    const m = active.find((m) => m.key === k.code)
    return {
      ...k,
      m,
      s: m
        ? status(m, d.now)
        : !k.active && k.state === 'Disponível'
          ? 'Indisponível'
          : k.state,
    }
  })
  const metrics = {
    'Total de chaves': cards.length,
    ...Object.fromEntries(
      [
        'Disponível',
        'Em uso',
        'Atrasada',
        'Indisponível',
        'Manutenção',
        'Extraviada',
      ].map((s) => [
        s,
        cards.filter(
          (k) =>
            k.s === s ||
            (s === 'Indisponível' && k.s === 'Inativa') ||
            (s === 'Em uso' && k.s === 'Atrasada'),
        ).length,
      ]),
    ),
    'Retiradas hoje': d.moves.filter((m) => today(m.started)).length,
    'Devoluções hoje': d.moves.filter((m) => today(m.finished)).length,
    'Com chaves': new Set(active.map((m) => m.employee ?? m.holder)).size,
  }
  return (
    <>
      {full && (
        <div className="grid">
          {Object.entries(metrics).map(([k, v]) => (
            <div className="metric" key={k}>
              {k}
              <b style={{ color: colors[k] }}>{v}</b>
            </div>
          ))}
        </div>
      )}
      {full && <h2>Claviculário digital</h2>}
      <div ref={board} className="grid rooms">
        {cards.map((k) => (
          <button
            className="metric"
            key={k.code}
            style={{ '--status': colors[k.s] } as React.CSSProperties}
            onClick={() =>
              open({
                history: { field: 'key', value: k.code },
                title:
                  k.place +
                  ' • ' +
                  k.name +
                  ' • ' +
                  k.code +
                  ' • Posição ' +
                  (k.slot || '—'),
              })
            }
          >
            <div className="roomTitle">
              <b>{k.place}</b>
              <span>
                {flagged.has(k.room) ? (
                  <TriangleAlert
                    className="reportFlag"
                    aria-label="Ocorrência pendente"
                  />
                ) : (
                  <KeyRound />
                )}
                {k.code}
              </span>
            </div>
            <strong>{k.s}</strong>
            {k.m && (
              <small>
                {k.m.holder}
                <br />
                {date(k.m.started).slice(-8, -3)} · {mins(k.m.started, d.now)}{' '}
                min{' '}
                {k.s === 'Atrasada' &&
                  ' • Atraso ' + mins(k.m.due, d.now) + ' min'}
              </small>
            )}
          </button>
        ))}
      </div>
      {!cards.length && <p>Nenhuma chave cadastrada.</p>}
    </>
  )
}
function Config({ d, run }) {
  const [r, R] = useState(d.cfg),
    [shifts, S] = useState(d.shifts),
    [qr, Q] = useState('')
  useEffect(() => {
    import('qrcode').then((lib) => lib.toDataURL(location.origin + '/')).then(Q)
  }, [])
  return (
    <form
      className="box"
      onSubmit={(e) => {
        e.preventDefault()
        run('config', { row: r, shifts })
      }}
    >
      {['minutes', 'grace', 'deadline'].map((k) => (
        <label key={k}>
          {labels[k]}
          <input
            required
            type={k === 'deadline' ? 'time' : 'number'}
            value={String(r[k])}
            onChange={(e) =>
              R({
                ...r,
                [k]: e.target.value,
              })
            }
          />
        </label>
      ))}
      {shifts.map((x, i) => (
        <div key={x.name} className="tools">
          {x.name}
          {['start_at', 'end_at'].map((k) => (
            <input
              key={k}
              required
              type="time"
              value={x[k]}
              onChange={(e) =>
                S(
                  shifts.map((v, j) =>
                    j === i ? { ...v, [k]: e.target.value } : v,
                  ),
                )
              }
            />
          ))}
        </div>
      ))}
      <button>Salvar configurações</button>
      {qr && (
        <a download="ChaveHub.png" href={qr}>
          <img src={qr} alt="QR Code do portal" /> Baixar QR Code do portal
        </a>
      )}
    </form>
  )
}
export default function Admin() {
  const [collapsed, toggleMenu] = usePreference('chavehub.collapsed')
  const [d, D] = useState<any>(),
    [p, P] = useState(0),
    [error, E] = useState(''),
    [msg, M] = useState(''),
    [modal, O] = useState<any>(),
    [q, Q] = useState(''),
    [menu, L] = useState(false),
    [busy, B] = useState(false)
  const [pendingOnly, filterPending] = useState(false)
  const lock = useRef(false)
  async function refresh() {
    try {
      const data = await api('dashboard')
      D(data)
    } catch (e: any) {
      if (e.message.includes('Identificação')) D(null)
      else E(e.message)
    }
  }
  useEffect(() => {
    refresh()
    let id = setInterval(() => {
      if (!document.hidden && !lock.current) refresh()
    }, 5000)
    return () => clearInterval(id)
  }, [])
  async function run(action, data = {}) {
    if (lock.current) return
    lock.current = true
    B(true)
    E('')
    M('')
    try {
      await api(action, data)
      if (action === 'logout') {
        location.assign('/')
        return
      }
      O(null)
      if (action !== 'login') M('Operação concluída.')
      await refresh()
    } catch (e: any) {
      E(e.message)
    } finally {
      B(false)
      lock.current = false
    }
  }
  function open(x) {
    E('')
    O(x)
  }
  const warning = error && <p role="alert">{error}</p>
  if (d === undefined && !error)
    return <main className="login">Carregando…</main>
  if (!d)
    return (
      <main className="login">
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            run('login', Object.fromEntries(new FormData(e.currentTarget)))
          }}
        >
          <div className="loginBrand">
            <Logo />
            <ThemeButton />
          </div>
          <h2>Área administrativa</h2>
          <label>
            E-mail
            <input type="email" name="email" required />
          </label>
          <label>
            Senha
            <input type="password" name="password" required />
          </label>
          {warning}
          <button disabled={busy}>Entrar</button>
          <a className="link" href="/">
            Portal do funcionário
          </a>
        </form>
      </main>
    )
  const root = d.u.role === 'Superadministrador',
    manage = root || d.u.role === 'Gestor',
    operate = manage || d.u.role === 'Operador'
  const alerts = d.incidents.filter(isPending)
  const table = modal?.table ?? tables[p],
    found =
      table && p !== 4
        ? d[table].filter(
            (x) =>
              (p !== 5 || !pendingOnly || isPending(x)) &&
              JSON.stringify(x).toLowerCase().includes(q.toLowerCase()),
          )
        : []
  function values(x) {
    const active = x.active ? 'Ativo' : 'Inativo'
    if (p === 3) {
      const m = d.moves
        .filter((m) => m.employee === x.code || m.returned_by === x.code)
        .map((m) => m.finished || m.started)
        .sort()
        .pop()
      return {
        Registro: x.code,
        Nome: x.name,
        Setor: x.sector,
        Cargo: x.job,
        Email: x.email,
        Status: active,
        Cadastro: date(x.created),
        Última: date(m),
      }
    }
    if (p === 5)
      return {
        Data: date(x.created),
        Sala: x.place,
        Chave: x.key,
        Tipo: x.kind,
        Observações: x.notes,
        Autor: x.reporter ? x.reporter + ' (' + x.actor + ')' : x.actor,
        Situação: !x.movement
          ? 'Registrada'
          : isPending(x)
            ? 'Pendente'
            : 'Resolvida por ' + x.resolved_by + ' em ' + date(x.resolved_at),
      }
    return { Email: x.email, Nome: x.name, Perfil: x.role, Status: active }
  }
  const choices = {
    state: states,
    role: ['Superadministrador', 'Gestor', 'Operador', 'Visualizador'],
    room: d.rooms.map((x) => x.code),
    key: d.keys.map((x) => x.code),
  }
  const row = modal?.row,
    m = modal?.move
  const selectedKey =
    modal?.history?.field === 'key' &&
    d.keys.find((k) => k.code === modal.history.value)
  const pending =
    modal?.history?.field === 'key' &&
    d.moves.find((x) => x.key === modal.history.value && !x.finished)
  const adjust = manage
    ? (x, op = x.finished ? 'correct' : 'extend') =>
        open({ move: x, op, title: x.place + ' • Chave ' + x.key })
    : null
  return (
    <div
      className={[
        'admin',
        collapsed ? 'collapsed' : '',
        p === 1 ? 'monitor' : '',
      ].join(' ')}
    >
      <aside className={menu ? 'show' : ''}>
        <Logo />
        {operate && (
          <button
            onClick={() =>
              window.open('/codigo', '_blank', 'noopener,noreferrer')
            }
          >
            <QrCode />
            Código do balcão
          </button>
        )}
        {pages.map((name, i) => {
          if (
            (!root && [7, 8, 9].includes(i)) ||
            (!manage && [3, 4].includes(i)) ||
            (!operate && [2, 5].includes(i)) ||
            (d.u.role === 'Operador' && i === 6)
          )
            return null
          const Icon = icons[i]
          return (
            <button
              key={name}
              className={p === i ? 'selected' : ''}
              onClick={() => {
                L(false)
                if (i === 10) run('logout')
                else {
                  filterPending(false)
                  P(i)
                  Q('')
                  E('')
                  M('')
                }
              }}
            >
              <Icon />
              {name}
            </button>
          )
        })}
      </aside>
      <main>
        <div className="heading">
          <button
            className="desktopMenu"
            aria-label={collapsed ? 'Mostrar menu' : 'Recolher menu'}
            title={collapsed ? 'Mostrar menu' : 'Recolher menu'}
            aria-expanded={!collapsed}
            onClick={toggleMenu}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
          <button
            className="mobile"
            aria-label="Menu"
            aria-expanded={menu}
            onClick={() => L(!menu)}
          >
            <Menu />
          </button>
          <h2>{pages[p]}</h2>
          {alerts.length > 0 && (
            <button
              className="reportAlert"
              onClick={() => {
                P(5)
                Q('')
                filterPending(true)
                M('')
                E('')
              }}
            >
              <TriangleAlert />
              <span role="status">
                {alerts.length === 1
                  ? 'Ocorrência em ' + alerts[0].place
                  : alerts.length +
                    ' ocorrências pendentes · ' +
                    alerts[0].place}
              </span>
            </button>
          )}
          <small>
            {d.u.name} • {d.u.role}
          </small>
          <ThemeButton />
        </div>
        {!modal && warning}
        {msg && (
          <button className="toast" onClick={() => M('')}>
            {msg}
            <X />
          </button>
        )}
        {p < 2 && <Board d={d} open={open} full={!p} alerts={alerts} />}
        {p === 2 && (
          <div className="tools">
            {['out', 'back'].map((v) => (
              <button key={v} onClick={() => open({ flow: v })}>
                {v === 'out' ? 'Retirada' : 'Devolução'} assistida
              </button>
            ))}
          </div>
        )}
        {[0, 2, 6].includes(p) && (
          <Reports
            d={d}
            adjust={adjust}
            canCorrect={root}
            exportable={d.u.role !== 'Operador'}
          />
        )}
        {p === 4 && manage && <Rooms d={d} open={open} />}
        {table && p !== 4 && (
          <div className="box">
            <div className="tools">
              <input
                type="search"
                placeholder="Pesquisar"
                value={q}
                onChange={(e) => Q(e.target.value)}
              />
              {p === 5 && (
                <button
                  className="link"
                  aria-pressed={pendingOnly}
                  onClick={() => filterPending(!pendingOnly)}
                >
                  {pendingOnly
                    ? 'Ver todas'
                    : 'Ver pendentes (' + alerts.length + ')'}
                </button>
              )}
              <button
                onClick={() =>
                  open({ row: { active: true }, title: 'Novo registro' })
                }
              >
                <Plus />
                Cadastrar
              </button>
              {p === 3 && (
                <>
                  <button onClick={() => open({ import: true })}>
                    Importar CSV
                  </button>
                  <button
                    disabled={!found.length}
                    onClick={() =>
                      csv(
                        found.map((x) => ({
                          registro: x.code,
                          nome: x.name,
                          email: x.email,
                          cargo: x.job,
                          setor: x.sector,
                          status: x.active ? 'ativo' : 'inativo',
                        })),
                        'funcionarios',
                      )
                    }
                  >
                    Exportar CSV
                  </button>
                </>
              )}
            </div>
            <Table
              rows={found.map(values)}
              actions={
                p === 5
                  ? (i) =>
                      isPending(found[i]) && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            run('resolveIncident', { id: found[i].id })
                          }
                        >
                          Marcar como resolvida
                        </button>
                      )
                  : (i) => (
                      <>
                        {found[i].email !== d.u.email && (
                          <button
                            onClick={() =>
                              open({
                                row: found[i],
                                edit: true,
                                title: 'Editar cadastro',
                              })
                            }
                          >
                            Editar
                          </button>
                        )}
                        {p === 3 && (
                          <button
                            className="link"
                            onClick={() =>
                              open({
                                history: {
                                  field: 'employee',
                                  value: found[i].code,
                                },
                                title: found[i].name,
                              })
                            }
                          >
                            Histórico
                          </button>
                        )}
                      </>
                    )
              }
            />
          </div>
        )}
        {p === 8 && <Audit d={d} />}
        {p === 9 && <Config d={d} run={run} />}
      </main>
      {modal && (
        <div
          className="shade"
          onClick={(e) => {
            if (!busy && e.target === e.currentTarget) open(null)
          }}
        >
          <article>
            <button className="link" onClick={() => open(null)} disabled={busy}>
              <X />
              Fechar
            </button>
            <h2>{modal.title}</h2>
            {modal.roomCode && (
              <RoomKeys d={d} open={open} code={modal.roomCode} />
            )}
            {warning}
            {modal.remove && (
              <div className="box">
                <strong>
                  {modal.remove.name} · Código {modal.remove.code}
                </strong>
                <p>
                  {modal.keys.length
                    ? 'Também serão excluídas as chaves de código ' +
                      modal.keys.join(', ') +
                      '.'
                    : 'Não há chaves vinculadas.'}
                </p>
                <p>
                  Esta ação é permanente. Salas com histórico só podem ser
                  inativadas.
                </p>
                <button
                  className="deleteRoom"
                  disabled={busy}
                  onClick={() =>
                    run('deleteRoom', {
                      code: modal.remove.code,
                      name: modal.remove.name,
                      keys: modal.keys,
                      confirm: true,
                    })
                  }
                >
                  Excluir definitivamente
                </button>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => open(null)}
                >
                  Cancelar
                </button>
              </div>
            )}
            {modal.flow && (
              <Flow
                assisted
                direction={modal.flow}
                exit={() => {
                  open(null)
                  refresh()
                }}
              />
            )}
            {modal.import && <Import refresh={refresh} />}
            {selectedKey &&
              alerts
                .filter((x) => x.room === selectedKey.room)
                .map((x) => (
                  <section className="box reportDetail" key={x.id}>
                    <h3>Ocorrência pendente</h3>
                    <small>
                      {x.kind} · {date(x.created)} · {x.reporter || x.actor}
                    </small>
                    <p>{x.notes}</p>
                    <button
                      disabled={busy}
                      onClick={() => run('resolveIncident', { id: x.id })}
                    >
                      Marcar como resolvida
                    </button>
                  </section>
                ))}
            {manage &&
              selectedKey?.active &&
              selectedKey.state === 'Disponível' &&
              !pending && (
                <section className="box">
                  {!modal.manual ? (
                    <button onClick={() => open({ ...modal, manual: true })}>
                      <KeyRound /> Retirada manual
                    </button>
                  ) : (
                    <form
                      className="manualForm"
                      onSubmit={(e) => {
                        e.preventDefault()
                        run('manual', {
                          key: selectedKey.code,
                          ...Object.fromEntries(new FormData(e.currentTarget)),
                        })
                      }}
                    >
                      <h3>Retirada manual</h3>
                      <label>
                        Quem vai receber a chave?
                        <select
                          value={modal.staff ? 'staff' : 'external'}
                          onChange={(e) =>
                            O({ ...modal, staff: e.target.value === 'staff' })
                          }
                        >
                          <option value="external">
                            Prestador de serviço ou visitante
                          </option>
                          <option value="staff">Funcionário cadastrado</option>
                        </select>
                      </label>
                      {modal.staff ? (
                        <label>
                          Funcionário
                          <select name="code" required defaultValue="">
                            <option value="">Selecione o funcionário</option>
                            {d.employees
                              .filter((x) => x.active)
                              .map((x) => (
                                <option key={x.code} value={x.code}>
                                  {x.name} ({x.code})
                                </option>
                              ))}
                          </select>
                        </label>
                      ) : (
                        <label>
                          Nome do responsável
                          <input
                            name="holder"
                            required
                            maxLength={120}
                            placeholder="Nome do técnico ou visitante"
                          />
                        </label>
                      )}
                      <label>
                        Motivo da retirada
                        <input
                          name="purpose"
                          required
                          maxLength={300}
                          list="purposes"
                          placeholder="Ex. Manutenção do ar-condicionado"
                        />
                      </label>
                      <datalist id="purposes">
                        {[
                          'Manutenção do ar-condicionado',
                          'Manutenção elétrica',
                          'Limpeza',
                          'Vistoria',
                        ].map((x) => (
                          <option key={x} value={x} />
                        ))}
                      </datalist>
                      <button disabled={busy}>
                        {busy ? 'Registrando…' : 'Confirmar retirada'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="link"
                        onClick={() => open({ ...modal, manual: false })}
                      >
                        Cancelar
                      </button>
                    </form>
                  )}
                </section>
              )}
            {pending && adjust && (
              <section className="box">
                <b>
                  Com {pending.holder} desde {date(pending.started)}
                </b>
                {pending.purpose && <p>Motivo — {pending.purpose}</p>}
                <p>
                  Se a chave ainda está com o responsável, mantenha a retirada
                  aberta e solicite a entrega.
                </p>
                <button onClick={() => adjust(pending, 'close')}>
                  Registrar devolução
                </button>
                <button
                  className="link"
                  onClick={() => adjust(pending, 'extend')}
                >
                  Prorrogar prazo
                </button>
              </section>
            )}
            {modal.history && (
              <Reports
                d={d}
                history={modal.history}
                exportable={d.u.role !== 'Operador'}
              />
            )}
            {row && (
              <form
                className="box"
                onSubmit={(e) => {
                  e.preventDefault()
                  const data: any = Object.fromEntries(
                    new FormData(e.currentTarget),
                  )
                  data.active = !!data.active
                  run(p === 5 ? 'incident' : 'save', {
                    row: data,
                    table,
                    edit: modal.edit,
                    batch: table === 'keys' && !modal.edit,
                  })
                }}
              >
                {fields[table].split(' ').map((k) => {
                  const required =
                    ['code', 'name', 'key', 'room', 'role', 'state'].includes(
                      k,
                    ) ||
                    (p === 7 &&
                      (k === 'email' || (k === 'password' && !modal.edit))) ||
                    (p === 5 && ['kind', 'notes'].includes(k))
                  return (
                    <label key={k}>
                      {p === 3 && k === 'code'
                        ? 'Registro funcional'
                        : labels[k]}
                      {table === 'keys' &&
                        k === 'code' &&
                        !modal.edit &&
                        ' (separe por vírgula para cadastrar em lote)'}
                      {required ? ' *' : ''}
                      {choices[k] ? (
                        <select required name={k} defaultValue={row[k]}>
                          {choices[k].map((v) => (
                            <option key={v} value={v}>
                              {k === 'room'
                                ? v +
                                  ' • ' +
                                  d.rooms.find((x) => x.code === v)?.name
                                : v}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          name={k}
                          required={required}
                          autoComplete="off"
                          readOnly={
                            modal.edit &&
                            (k === 'code' || (p === 7 && k === 'email'))
                          }
                          type={
                            k === 'active'
                              ? 'checkbox'
                              : k === 'minutes'
                                ? 'number'
                                : ['email', 'password'].includes(k)
                                  ? k
                                  : 'text'
                          }
                          defaultChecked={
                            k === 'active' ? row.active : undefined
                          }
                          defaultValue={k === 'active' ? undefined : row[k]}
                          pattern={
                            p === 3 && k === 'code' ? '[0-9]{5}' : undefined
                          }
                          list={
                            table === 'rooms' && k === 'kind'
                              ? 'types'
                              : undefined
                          }
                        />
                      )}
                    </label>
                  )
                })}
                <datalist id="types">
                  {Array.from(
                    new Set([
                      'Sala de aula',
                      'Laboratório de informática',
                      'Laboratório técnico',
                      'Auditório',
                      'Sala administrativa',
                      'Almoxarifado',
                      'Outros',
                      ...d.rooms.map((x) => x.kind),
                    ]),
                  ).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </datalist>
                {table === 'rooms' &&
                  !d.keys.some((k) => k.room === row.code) && (
                    <>
                      <label className="option">
                        <input
                          type="checkbox"
                          name="firstKey"
                          defaultChecked={!modal.edit}
                          onChange={(e) =>
                            O({ ...modal, firstKey: e.target.checked })
                          }
                        />
                        Criar a chave principal ao salvar
                      </label>
                      {(modal.firstKey ?? !modal.edit) && (
                        <>
                          <label>
                            Código da chave (opcional)
                            <input
                              name="keyCode"
                              placeholder="Usar o código da sala"
                            />
                          </label>
                          <label>
                            Posição no claviculário (opcional)
                            <input name="keySlot" />
                          </label>
                        </>
                      )}
                    </>
                  )}
                <button disabled={busy}>Salvar</button>
              </form>
            )}
            {m && (
              <form
                className="box"
                onSubmit={(e) => {
                  e.preventDefault()
                  run('adjust', {
                    id: m.id,
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                  })
                }}
              >
                <p>
                  Retirada por {m.holder} {m.employee && '(' + m.employee + ')'}{' '}
                  em {date(m.started)}
                </p>
                <label>
                  O que deseja fazer?
                  <select
                    name="op"
                    required
                    value={modal.op}
                    onChange={(e) => O({ ...modal, op: e.target.value })}
                  >
                    {!m.finished && (
                      <>
                        <option value="extend">Prorrogar prazo</option>
                        <option value="close">Registrar devolução</option>
                      </>
                    )}
                    {root && m.employee && (
                      <option value="correct">
                        Corrigir funcionário da retirada
                      </option>
                    )}
                  </select>
                </label>
                {modal.op === 'extend' && (
                  <label>
                    Minutos para prorrogar
                    <input
                      name="minutes"
                      type="number"
                      min="1"
                      required
                      defaultValue={30}
                    />
                  </label>
                )}
                {modal.op === 'close' && (
                  <>
                    <label>
                      Quem entregou a chave?
                      {m.employee ? (
                        <select name="code" required defaultValue={m.employee}>
                          <option value={m.employee}>
                            {m.holder} ({m.employee})
                          </option>
                          {d.employees
                            .filter((x) => x.active && x.code !== m.employee)
                            .map((x) => (
                              <option key={x.code} value={x.code}>
                                {x.name} ({x.code})
                              </option>
                            ))}
                        </select>
                      ) : (
                        <input
                          name="delivered"
                          required
                          maxLength={120}
                          defaultValue={m.holder}
                        />
                      )}
                    </label>
                    <p>
                      O sistema usará o horário atual. Se a entrega ocorreu
                      antes, informe o horário na justificativa.
                    </p>
                    <label className="option">
                      <input
                        type="checkbox"
                        required
                        name="received"
                        value="yes"
                      />
                      Confirmo que o Patrimônio recebeu a chave física.
                    </label>
                  </>
                )}
                {modal.op === 'correct' && (
                  <label>
                    Registro de quem retirou a chave
                    <input
                      required
                      name="code"
                      pattern="[0-9]{5}"
                      inputMode="numeric"
                    />
                  </label>
                )}
                <label>
                  Justificativa
                  <input
                    name="reason"
                    required
                    key={modal.op}
                    placeholder={
                      modal.op === 'close'
                        ? 'Ex. Entrega às 14h sem registro no portal'
                        : ''
                    }
                  />
                </label>
                <button disabled={busy}>
                  {modal.op === 'close'
                    ? 'Confirmar devolução'
                    : 'Confirmar ajuste'}
                </button>
              </form>
            )}
          </article>
        </div>
      )}
    </div>
  )
}
