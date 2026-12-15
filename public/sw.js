self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate')
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response(
            '<meta charset=utf-8><meta name="viewport" content="width=device-width"><h1>ChaveHub</h1>Sem conexão. Nenhuma operação pode ser enviada. Reconecte-se e recarregue a página.',
            { headers: { 'Content-Type': 'text/html' } },
          ),
      ),
    )
})
