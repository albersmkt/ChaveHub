import { useState } from 'react'
import { KeyRound, Plus } from 'lucide-react'
import { status, Table } from './reports'

function roomKeys(d, room) {
  const active = new Map(
    d.moves.filter((m) => !m.finished).map((m) => [m.key, m]),
  )
  return d.keys
    .filter((k) => k.room === room.code)
    .map((k) => ({
      ...k,
      situation: active.has(k.code)
        ? status(active.get(k.code), d.now)
        : !room.active && k.state === 'Disponível'
          ? 'Indisponível'
          : k.state,
    }))
}
export default function Rooms({ d, open }) {
  const [query, setQuery] = useState('')
  const filter = query.trim().toLowerCase()
  const matches = (row) =>
    Object.values(row).some(
      (v) => typeof v === 'string' && v.toLowerCase().includes(filter),
    )
  const groups = d.rooms
    .map((room) => ({ room, keys: roomKeys(d, room) }))
    .filter(({ room, keys }) => matches(room) || keys.some(matches))
  return (
    <section className="box roomCatalog">
      <div className="tools">
        <input
          type="search"
          placeholder="Buscar sala, chave ou posição"
          aria-label="Buscar sala, chave ou posição"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
          }}
        />
        <button
          onClick={() =>
            open({ row: { active: true }, title: 'Cadastrar sala ou ambiente' })
          }
        >
          <Plus />
          Cadastrar sala
        </button>
      </div>
      <Table
        rows={groups.map(({ room, keys }) => ({
          Código: room.code,
          Nome: room.name,
          Chaves: keys.map((k) => k.code).join(', ') || 'Sem chave',
          Tipo: room.kind,
          Local: room.location,
          Status: room.active ? 'Ativo' : 'Inativo',
        }))}
        actions={(i) => {
          const { room, keys } = groups[i]
          return (
            <div className="roomActions">
              <button
                onClick={() =>
                  open({ row: room, edit: true, title: 'Editar sala' })
                }
              >
                Editar
              </button>
              <button
                className="link deleteRoom"
                onClick={() =>
                  open({
                    remove: room,
                    title: 'Excluir ' + room.name + '?',
                    keys: keys.map((k) => k.code),
                  })
                }
              >
                Excluir
              </button>
              <button
                className="link"
                onClick={() =>
                  open({
                    history: { field: 'room', value: room.code },
                    title: room.name,
                  })
                }
              >
                Histórico
              </button>
              <button
                className="link"
                onClick={() =>
                  open({ roomCode: room.code, title: 'Chaves · ' + room.name })
                }
              >
                Chaves
              </button>
            </div>
          )
        }}
      />
    </section>
  )
}
export function RoomKeys({ d, open, code }) {
  const room = d.rooms.find((r) => r.code === code)
  if (!room) return <p>Sala não encontrada.</p>
  const keys = roomKeys(d, room)
  function history(field, value, title) {
    open({ history: { field, value }, title })
  }
  return (
    <div className="roomContents">
      {!keys.length && <p>Nenhuma chave vinculada.</p>}
      {keys.map((k) => (
        <div className="roomKey" key={k.code}>
          <KeyRound size={19} />
          <span>
            <strong>
              {k.name} · {k.code}
            </strong>
            <small>
              {[k.situation, k.kind, k.slot && 'Posição ' + k.slot]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </span>
          <div className="tools">
            <button
              className="link"
              onClick={() =>
                open({
                  table: 'keys',
                  row: k,
                  edit: true,
                  title: 'Editar chave · ' + room.name,
                })
              }
            >
              Editar chave
            </button>
            <button
              className="link"
              onClick={() =>
                history(
                  'key',
                  k.code,
                  room.name + ' · ' + k.name + ' · ' + k.code,
                )
              }
            >
              Histórico da chave
            </button>
          </div>
        </div>
      ))}
      <button
        onClick={() =>
          open({
            table: 'keys',
            row: { room: room.code, state: 'Disponível' },
            title: 'Adicionar chave · ' + room.name,
          })
        }
      >
        <Plus />
        Adicionar chave
      </button>
    </div>
  )
}
