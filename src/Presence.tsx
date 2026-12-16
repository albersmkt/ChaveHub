import { useEffect, useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { api, Logo, ThemeButton } from './common'

export function Counter() {
  const [qr, setQr] = useState('')
  const [digits, setDigits] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    import('qrcode')
      .then((lib) =>
        lib.toDataURL(location.origin + '/', { width: 640, margin: 4 }),
      )
      .then(setQr)
      .catch(() => setQr('failed'))
    let stopped = false,
      until = 0,
      busy = false
    async function refresh() {
      const start = Date.now()
      setSeconds(Math.max(0, Math.ceil((until - start) / 1000)))
      if (busy || start < until) return
      setDigits('')
      busy = true
      try {
        const data = await api('counterCode')
        if (stopped) return
        until = start + data.remaining
        setError('')
        if (until > Date.now()) {
          setDigits(data.digits)
          setSeconds(Math.ceil((until - Date.now()) / 1000))
        }
      } catch (e: any) {
        setError(e.message)
        until = Date.now() + 5000
      } finally {
        busy = false
      }
    }
    refresh()
    const timer = setInterval(refresh, 250)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return (
    <div className="portal">
      <header>
        <Logo />
        <ThemeButton />
      </header>
      <main>
        <section className="counter panel">
          <div className="scan">
            {qr && qr !== 'failed' && (
              <img src={qr} alt="QR Code para abrir o portal do funcionário" />
            )}
            <h2>
              {qr === 'failed'
                ? 'Não foi possível exibir o QR Code. Recarregue a página.'
                : 'Escaneie o QR Code para retirar ou devolver chaves.'}
            </h2>
          </div>
          <div className="digits">
            <h1>
              Código do balcão<span>.</span>
            </h1>
            {error ? (
              <>
                <p role="alert">{error}</p>
                <a className="adminlink" href="/admin">
                  Área administrativa
                </a>
              </>
            ) : (
              <>
                <strong>{digits || '••••••'}</strong>
                <progress
                  max={30}
                  value={digits ? seconds : 0}
                  aria-label="Tempo restante"
                />
                <p>
                  {digits
                    ? 'Novo código em ' + seconds + ' s'
                    : 'Atualizando código…'}
                </p>
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

export function Access({ onAccess, notice }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="panel access"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        setBusy(true)
        setError('')
        try {
          const start = Date.now()
          const result = await api('verifyCode', { code })
          onAccess({ pass: result.pass, until: start + result.validMs })
        } catch (e: any) {
          setError(e.message)
          setCode('')
        } finally {
          setBusy(false)
        }
      }}
    >
      <ShieldCheck size={40} />
      <h2>Portal do funcionário</h2>
      <p>
        Para retirar ou devolver chaves, digite os seis números exibidos no
        balcão do Patrimônio.
      </p>
      <label>
        Código do balcão
        <input
          required
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="off"
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        />
      </label>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        notice && !code && <p role="status">{notice}</p>
      )}
      <button disabled={busy || code.length !== 6}>
        {busy ? 'Validando…' : 'Acessar portal'}
        <ArrowRight />
      </button>
      <small>
        O código muda a cada 30 segundos. Você terá 2 minutos para concluir a
        operação.
      </small>
    </form>
  )
}
