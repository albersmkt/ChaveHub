import { useEffect, useRef, useState } from 'react'
import { KeyRound, Plus, Pencil, Trash2, History } from 'lucide-react'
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
  const catalog = useRef<HTMLElement>(null)
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWide(entry.contentRect.width >= 1240),
    )
    observer.observe(catalog.current!)
    return () => observer.disconnect()
  }, [])
  const filter = query.trim().toLowerCase()
  const matches = (row) =>
    Object.values(row).some(
      (v) => typeof v === 'string' && v.toLowerCase().includes(filter),
    )
  const groups = d.rooms
    .map((room) => ({ room, keys: roomKeys(d, room) }))
    .filter(({ room, keys }) => matches(room) || keys.some(matches))
  const middle = Math.ceil(groups.length / 2)
  const sections =
    wide && groups.length > 1
      ? [groups.slice(0, middle), groups.slice(middle)]
      : [groups]
  return (
    <section ref={catalog} className="box roomCatalog">
      <div className="tools">
        <strong className="roomCount">
          {groups.length} {groups.length === 1 ? 'sala' : 'salas'}
        </strong>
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
      <div className={sections.length > 1 ? 'roomTables paired' : 'roomTables'}>
        {sections.map((section, index) => (
          <Table
            key={index}
            rows={section.map(({ room, keys }) => ({
              Código: room.code,
              Nome: room.name,
              Chaves: keys.map((k) => k.code).join(', ') || 'Sem chave',
              Tipo: room.kind,
              Local: room.location,
              Status: room.active ? 'Ativo' : 'Inativo',
            }))}
            actions={(i) => {
              const { room, keys } = section[i]
              return (
                <div className="roomActions">
                  <button
                    aria-label="Editar"
                    title="Editar"
                    onClick={() =>
                      open({ row: room, edit: true, title: 'Editar sala' })
                    }
                  >
                    <Pencil aria-hidden="true" />
                    <span>Editar</span>
                  </button>
                  <button
                    aria-label="Excluir"
                    title="Excluir"
                    className="link deleteRoom"
                    onClick={() =>
                      open({
                        remove: room,
                        title: 'Excluir ' + room.name + '?',
                        keys: keys.map((k) => k.code),
                      })
                    }
                  >
                    <Trash2 aria-hidden="true" />
                    <span>Excluir</span>
                  </button>
                  <button
                    aria-label="Histórico"
                    title="Histórico"
                    className="link"
                    onClick={() =>
                      open({
                        history: { field: 'room', value: room.code },
                        title: room.name,
                      })
                    }
                  >
                    <History aria-hidden="true" />
                    <span>Histórico</span>
                  </button>
                  <button
                    aria-label="Chaves"
                    title="Chaves"
                    className="link"
                    onClick={() =>
                      open({
                        roomCode: room.code,
                        title: 'Chaves · ' + room.name,
                      })
                    }
                  >
                    <KeyRound aria-hidden="true" />
                    <span>Chaves</span>
                  </button>
                </div>
              )
            }}
          />
        ))}
      </div>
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
