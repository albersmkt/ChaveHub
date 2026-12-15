import { useState } from 'react'
import Papa from 'papaparse'
import { api } from './common'
const br = { timeZone: 'America/Sao_Paulo' }
export const date = (v) => (v ? new Date(v).toLocaleString('pt-BR', br) : '—')
export const day = (v) => new Date(v).toLocaleDateString('sv-SE', br)
export const mins = (a, b) =>
  Math.max(0, Math.floor((Date.parse(b) - Date.parse(a)) / 60000))
export const status = (m, now) =>
  m.finished
    ? 'Devolvida'
    : Date.parse(m.due) < Date.parse(now)
      ? 'Atrasada'
      : 'Em uso'
export function download(content, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content]))
  a.download = 'ChaveHub-' + name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
export function csv(rows, name) {
  download(
    '\ufeff' + Papa.unparse(rows, { escapeFormulae: true, delimiter: ';' }),
    name + '.csv',
  )
}
export function Table({ rows, actions = null as any }) {
  if (!rows.length) return <p>Nenhum registro encontrado.</p>
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {Object.keys(rows[0]).map((k) => (
              <th key={k}>{k}</th>
            ))}
            {actions && <th className="hide">Ações</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {Object.values(row).map((v: any, j) => (
                <td key={j}>{String(v ?? '')}</td>
              ))}
              {actions && <td className="hide">{actions(i)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function Import({ refresh }) {
  const [rows, R] = useState<any[]>([]),
    [update, U] = useState(false),
    [result, S] = useState<any>(),
    [err, E] = useState(''),
    [busy, B] = useState(false)
  async function send(preview) {
    B(true)
    E('')
    try {
      S({ ...(await api('import', { rows, update, preview })), preview })
      if (!preview) refresh()
    } catch (e: any) {
      E(e.message)
    } finally {
      B(false)
    }
  }
  return (
    <div className="box">
      <h2>Importar funcionários</h2>
      <button
        className="link"
        onClick={() =>
          download(
            'registro,nome,email,cargo,setor,status\n01234,Funcionario Exemplo,exemplo@senac.br,Docente,Tecnologia,ativo',
            'modelo.csv',
          )
        }
      >
        Baixar modelo CSV
      </button>
      <input
        type="file"
        accept=".csv"
        disabled={busy}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          S(null)
          R([])
          E('')
          const parsed = Papa.parse<any>(await file.text(), {
            header: true,
            skipEmptyLines: 'greedy',
            delimitersToGuess: [',', ';'],
            transformHeader: (x) => x.trim().toLowerCase(),
          })
          if (
            parsed.errors.length ||
            !['registro', 'nome', 'status'].every((k) =>
              parsed.meta.fields?.includes(k),
            ) ||
            parsed.data.length > 1000
          )
            return E(
              'Confira o cabeçalho, separadores e limite de 1.000 linhas.',
            )
          R(
            parsed.data.map((x) => ({
              code: x.registro.trim(),
              name: x.nome.trim(),
              email: x.email?.trim(),
              job: x.cargo,
              sector: x.setor,
              active: x.status.trim().toLowerCase() === 'ativo',
              error: /^(ativo|inativo)$/i.test(x.status.trim())
                ? ''
                : 'Status inválido',
            })),
          )
        }}
      />
      {rows.length > 0 && (
        <>
          <Table
            rows={rows.slice(0, 10).map((x) => ({
              Registro: x.code,
              Nome: x.name,
              Email: x.email,
              Cargo: x.job,
              Setor: x.sector,
              Status: x.error || (x.active ? 'Ativo' : 'Inativo'),
            }))}
          />
          <label className="option">
            <input
              type="checkbox"
              disabled={busy}
              checked={update}
              onChange={(e) => {
                U(e.target.checked)
                S(null)
              }}
            />
            Atualizar existentes (desmarque para ignorar)
          </label>
          {(!result || result.preview) && (
            <button disabled={busy} onClick={() => send(!result)}>
              {result
                ? 'Confirmar importação'
                : 'Validar ' + rows.length + ' registros'}
            </button>
          )}
          {result && (
            <>
              <b>
                {result.count} {result.preview ? 'válidos' : 'importados'} •{' '}
                {result.rejected.length} rejeitados
              </b>
              {!!result.rejected.length && (
                <>
                  <Table rows={result.rejected} />
                  <button onClick={() => csv(result.rejected, 'rejeitados')}>
                    Baixar rejeitados
                  </button>
                </>
              )}
            </>
          )}
        </>
      )}
      {err && <p role="alert">{err}</p>}
    </div>
  )
}
export function Reports({
  d,
  history = null as any,
  adjust = null as any,
  canCorrect = false,
  exportable = true,
}) {
  const [q, Q] = useState(''),
    [start, A] = useState(''),
    [end, B] = useState(''),
    [shift, H] = useState(''),
    [filter, F] = useState('')
  const match = (x) => JSON.stringify(x).toLowerCase().includes(q.toLowerCase())
  const range = (v) => (!start || day(v) >= start) && (!end || day(v) <= end)
  const list = d.moves.filter(
    (m) =>
      (!history ||
        m[history.field] === history.value ||
        (history.field === 'employee' && m.returned_by === history.value)) &&
      match(m) &&
      range(m.started) &&
      (!shift || shift === m.shift) &&
      (!filter ||
        filter === status(m, d.now) ||
        (filter === 'Não devolvidas' && !m.finished) ||
        (filter === 'Atrasos' &&
          Date.parse(m.finished || d.now) > Date.parse(m.due))),
  )
  const losses = filter === 'Extravios'
  const rows = losses
    ? d.incidents
        .filter((x) => x.kind === 'Extraviada' && match(x) && range(x.created))
        .map((x) => ({
          Data: date(x.created),
          Chave: x.key,
          Detalhes: x.notes,
        }))
    : list.map((m) => ({
        Data: date(m.started).split(',')[0],
        Turno: m.shift,
        Ambiente: m.place,
        Chave: m.key,
        Registro: m.employee ?? 'Externo',
        Responsável: m.holder,
        Motivo: m.purpose || '—',
        Retirada: date(m.started).slice(-8),
        Devolução: date(m.finished),
        'Devolvida por': m.returned_by ?? m.returned_name ?? '—',
        Minutos: mins(m.started, m.finished || d.now),
        Status: status(m, d.now),
        'Atraso (min)': mins(m.due, m.finished || d.now),
      }))
  const complete = list.filter((m) => m.finished)
  async function excel() {
    const { default: write } = await import('write-excel-file/browser')
    const header = Object.keys(rows[0])
    await write(
      [
        [
          {
            value: 'ChaveHub — Controle de chaves',
            fontWeight: 'bold',
            color: '#005594',
          },
        ],
        header.map((value) => ({ value, fontWeight: 'bold' })),
        ...rows.map((row) => Object.values(row).map((x) => String(x ?? ''))),
      ],
      { columns: header.map(() => ({ width: 23 })) },
    ).toFile('ChaveHub-relatorio.xlsx')
  }
  return (
    <div className="box report">
      <h2>ChaveHub • Controle de entrega e devolução de chaves</h2>
      <div className="tools hide">
        <input
          placeholder="Funcionário, registro, sala ou chave"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <label>
          De
          <input
            type="date"
            value={start}
            onChange={(e) => A(e.target.value)}
          />
        </label>
        <label>
          Até
          <input type="date" value={end} onChange={(e) => B(e.target.value)} />
        </label>
        <select
          value={shift}
          disabled={losses}
          onChange={(e) => H(e.target.value)}
        >
          <option value="">Todos os turnos</option>
          {['Manhã', 'Tarde', 'Noite', 'Fora de turno'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select value={filter} onChange={(e) => F(e.target.value)}>
          <option value="">Todos os status</option>
          {[
            'Em uso',
            'Atrasada',
            'Devolvida',
            'Não devolvidas',
            'Atrasos',
            ...(history ? [] : ['Extravios']),
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {!losses && (
        <details>
          <summary>
            {list.length} movimentações • Média de uso finalizado{' '}
            {complete.length
              ? Math.round(
                  complete.reduce(
                    (s, m) => s + mins(m.started, m.finished),
                    0,
                  ) / complete.length,
                ) + ' min'
              : '—'}{' '}
            • Frequência por ambiente ▾
          </summary>
          {Object.entries(Object.groupBy(list as any[], (m) => m.place)).map(
            ([k, v]) => (
              <p key={k}>
                {k} — {v?.length}
              </p>
            ),
          )}
        </details>
      )}
      {exportable && !!rows.length && (
        <div className="tools hide">
          <button onClick={() => csv(rows, 'relatorio')}>CSV</button>
          <button onClick={excel}>Excel</button>
          <button onClick={() => window.print()}>Imprimir / PDF</button>
        </div>
      )}
      <Table
        rows={rows}
        actions={
          !losses && adjust
            ? (i) =>
                !list[i].finished || (canCorrect && list[i].employee) ? (
                  <button onClick={() => adjust(list[i])}>Ajustar</button>
                ) : null
            : null
        }
      />
    </div>
  )
}
