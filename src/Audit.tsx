import { useState } from 'react'
import { date } from './reports'

const labels = {
  name: 'Nome',
  code: 'Código',
  email: 'E-mail',
  active: 'Ativo',
  job: 'Cargo',
  sector: 'Setor',
  role: 'Perfil',
  kind: 'Tipo',
  state: 'Situação',
  slot: 'Posição',
  room: 'Ambiente',
  description: 'Descrição',
  location: 'Localização',
  notes: 'Observações',
  secure: 'Exigir PIN',
  minutes: 'Tempo máximo em minutos',
  deadline: 'Horário limite',
  grace: 'Tolerância em minutos',
}
function changes(before, after) {
  const show = (v) =>
    typeof v === 'boolean'
      ? v
        ? 'Sim'
        : 'Não'
      : String(v ?? '').trim() || 'Em branco'
  return Object.entries(labels).flatMap(([field, label]) => {
    const old = show(before?.[field]),
      value = show(after?.[field])
    if (old === value) return []
    return [
      before
        ? `${label} mudou de “${old}” para “${value}”`
        : `${label} — ${value}`,
    ]
  })
}

export function describeLog(log, people: Map<string, string>) {
  const { action, entity, actor, before_data: old, after_data: data } = log
  const person = (code, name = '') => {
    if (!code) return name || 'Externo'
    const display = name || people.get(code)
    return display ? display + ' (' + code + ')' : code
  }
  const author = person(actor, data?.employee === actor ? data.holder : '')
  const entry = (title, summary, details: string[] = []) => ({
    title,
    summary,
    details,
    author,
  })
  if (action === 'move' || action === 'manual' || action === 'adjust') {
    const key = `${data.place} · Chave ${data.key} (${data.label})`
    const holder = person(data.employee, data.holder)
    const info = [
      `Retirada em ${date(data.started)} · ${data.shift}`,
      `Prazo de devolução — ${date(data.due)}`,
      `Movimentação nº ${data.id}`,
    ]
    if (old && old.due !== data.due)
      return entry(
        'Prazo prorrogado',
        `${key} · ${holder}. Prazo alterado de ${date(old.due)} para ${date(data.due)}.`,
        info,
      )
    if (old && !!old.finished === !!data.finished)
      return entry(
        'Responsável corrigido',
        `${key} · A retirada passou de ${person(old.employee, old.holder)} para ${holder}.`,
        info,
      )
    const assisted = action === 'move' && actor !== data.employee
    if (data.finished) {
      const returned =
        data.returned_name ||
        person(
          data.returned_by,
          data.returned_by === data.employee ? data.holder : '',
        )
      return entry(
        action === 'adjust'
          ? 'Devolução registrada pela gestão'
          : assisted
            ? 'Devolução assistida'
            : 'Devolução',
        `${returned} devolveu a chave ${data.key} (${data.place}).` +
          ((
            data.returned_name
              ? data.returned_name !== data.holder
              : data.returned_by !== data.employee
          )
            ? ' Retirada por ' + holder + '.'
            : ''),
        [...info, 'Devolução registrada em ' + date(data.finished)],
      )
    }
    return entry(
      action === 'manual'
        ? 'Retirada manual'
        : assisted
          ? 'Retirada assistida'
          : 'Retirada',
      `${holder} retirou a chave ${data.key} (${data.place}).`,
      info,
    )
  }
  if (action === 'config') {
    const details = changes(old.cfg, data.newCfg)
    const hours = (s) => s.start_at.slice(0, 5) + ' às ' + s.end_at.slice(0, 5)
    for (const shift of data.shifts) {
      const prior = old.before.find((s) => s.name === shift.name)
      if (prior && hours(prior) !== hours(shift))
        details.push(
          shift.name + ' — de ' + hours(prior) + ' para ' + hours(shift),
        )
    }
    return entry(
      'Configurações atualizadas',
      details.join('. ') || 'Configurações salvas sem alteração.',
    )
  }
  if (action === 'deleteRoom')
    return entry(
      'Ambiente excluído',
      old.room.name +
        ' (' +
        old.room.code +
        ')' +
        (old.keys.length
          ? ' · Chaves removidas — ' + old.keys.map((k) => k.code).join(', ')
          : ''),
      changes(null, old.room),
    )
  if (action === 'resolveIncident')
    return entry(
      'Ocorrência resolvida',
      'Chave ' + entity + ' · ' + data.kind + ' — ' + data.notes,
    )
  if (action === 'incident')
    return entry(
      'Ocorrência registrada',
      (data.place ? data.place + ' · ' : '') +
        'Chave ' +
        entity +
        ' · ' +
        data.kind +
        ' — ' +
        data.notes,
    )
  if (action === 'reset' || action === 'pin')
    return entry(
      action === 'reset' ? 'Código de ativação emitido' : 'PIN atualizado',
      person(entity),
    )
  if (action === 'seed_rooms_1_29' && entity === 'completed')
    return entry(
      'Cadastro inicial concluído',
      'Salas 1 a 29 e respectivas chaves.',
    )
  const type = action === 'import' ? 'employees' : entity.split('/')[0]
  const kind = {
    employees: 'Funcionário',
    rooms: 'Ambiente',
    keys: 'Chave',
    admin_users: 'Usuário administrativo',
  }[type]
  if (!kind)
    return entry('Registro administrativo', 'Alteração registrada no sistema.')
  const title =
    action === 'import'
      ? old
        ? 'Atualização por planilha'
        : 'Cadastro por planilha'
      : old
        ? 'Alteração de cadastro'
        : 'Novo cadastro'
  const details = changes(old, data)
  return entry(
    title,
    kind +
      ' · ' +
      data.name +
      ' (' +
      (data.code || data.email) +
      ')' +
      (type === 'keys' ? ' · Ambiente ' + data.room : ''),
    details,
  )
}

export default function Audit({ d }) {
  const [search, setSearch] = useState('')
  const people = new Map<string, string>()
  for (const x of d.employees) people.set(x.code, x.name)
  for (const x of d.admin_users) people.set(x.email, x.name)
  const rows = d.logs
    .map((log) => ({
      ...describeLog(log, people),
      id: log.id,
      when: date(log.created),
      reason: log.reason,
    }))
    .filter((x) =>
      [x.when, x.author, x.title, x.summary, x.reason, ...x.details]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
  return (
    <section className="box">
      <input
        type="search"
        aria-label="Pesquisar na auditoria"
        placeholder="Buscar por pessoa, sala ou ação"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div>
        {rows.map((x) => (
          <div className="auditEntry" key={x.id}>
            <div>
              <strong>{x.title}</strong>
              <p>{x.summary}</p>
              {x.reason && (
                <p>
                  <b>Justificativa</b> — {x.reason}
                </p>
              )}
              {!!x.details.length && (
                <details>
                  <summary>Ver detalhes</summary>
                  {x.details.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </details>
              )}
            </div>
            <div>
              <time>{x.when}</time>
              <p>Registrado por {x.author}</p>
            </div>
          </div>
        ))}
        {!rows.length && <p>Nenhum registro encontrado.</p>}
      </div>
    </section>
  )
}
