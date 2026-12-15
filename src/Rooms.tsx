import { useState } from 'react'
import { ChevronDown, KeyRound, Plus } from 'lucide-react'
import { status } from './reports'

export default function Rooms({ d, open }) {
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState('')
  const filter = query.trim().toLowerCase()
  const matches = (row) =>
    Object.values(row).some(
      (v) => typeof v === 'string' && v.toLowerCase().includes(filter),
    )
  const active = new Map(
    d.moves.filter((m) => !m.finished).map((m) => [m.key, m]),
  )
  const groups = d.rooms
    .map((room) => {
      const keys = d.keys
        .filter((k) => k.room === room.code)
        .map((k) => ({
          ...k,
          situation: active.has(k.code)
            ? status(active.get(k.code), d.now)
            : !room.active && k.state === 'Disponível'
              ? 'Indisponível'
              : k.state,
        }))
      return { room, keys }
    })
    .filter(({ room, keys }) => matches(room) || keys.some(matches))
  function history(field, value, title) {
    open({ history: { field, value }, title })
  }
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
            setExpanded('')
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
      {!groups.length && <p>Nenhuma sala encontrada.</p>}
      {groups.map(({ room, keys }) => {
        const visible = expanded === room.code
        return (
          <section key={room.code} className="roomGroup">
            <button
              aria-expanded={visible}
              className="roomSummary"
              onClick={() => setExpanded(visible ? '' : room.code)}
            >
              <span>
                <strong>{room.name}</strong>
                <small>
                  {[
                    'Código ' + room.code,
                    room.kind,
                    room.location,
                    !room.active && 'Inativa',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              <span>
                {keys.length === 0
                  ? 'Sem chave'
                  : keys.length === 1
                    ? '1 chave'
                    : keys.length + ' chaves'}
              </span>
              <ChevronDown />
            </button>
            {visible && (
              <div className="roomContents">
                <div className="tools">
                  <button
                    className="link"
                    onClick={() =>
                      open({ row: room, edit: true, title: 'Editar sala' })
                    }
                  >
                    Editar sala
                  </button>
                  <button
                    className="link"
                    onClick={() => history('room', room.code, room.name)}
                  >
                    Histórico da sala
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
                    Excluir sala
                  </button>
                </div>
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
            )}
          </section>
        )
      })}
    </section>
  )
}
