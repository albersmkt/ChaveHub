import { useState } from 'react'
import { Sun, Moon } from 'lucide-react'

export function usePreference(key: string) {
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(key) === 'true'
    } catch {
      return false
    }
  })
  return [
    enabled,
    () => {
      setEnabled(!enabled)
      try {
        localStorage.setItem(key, String(!enabled))
      } catch {
        /* Navegação sem armazenamento */
      }
    },
  ] as const
}

export function ThemeButton() {
  const [dark, toggle] = usePreference('chavehub.dark')
  const label = dark ? 'Usar tema claro' : 'Usar tema escuro'
  return (
    <button
      type="button"
      className="themeButton"
      title={label}
      aria-label={label}
      onClick={() => {
        document.documentElement.classList.toggle('dark', !dark)
        toggle()
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  )
}

export async function api(action: string, data: any = {}) {
  let result
  try {
    const res = await fetch('/api/hub', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...data }),
      signal: AbortSignal.timeout(15000),
    })
    result = await res.json()
    if (!res.ok && !result.error) throw Error()
  } catch {
    throw Error(
      'Sem resposta do servidor. Operação não confirmada. Verifique suas chaves antes de tentar novamente.',
    )
  }
  if (result.error)
    throw Object.assign(Error(result.error), { expired: result.expired })
  return result
}
export function Logo() {
  return (
    <a className="logo" href="/">
      <b>SENAC</b>
      Chave<span>Hub</span>
    </a>
  )
}
