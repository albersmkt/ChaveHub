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
  if (result.error) throw Error(result.error)
  return result
}
export function Logo() {
  return (
    <a className="logo" href="/">
      <img src="/logo.svg" alt="" />
      Chave<span>Hub</span>
    </a>
  )
}
