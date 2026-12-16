# ChaveHub

Controle de chaves. Gestão inteligente.

Portal do funcionário em `/` e administração em `/admin`. React, TypeScript, Vite, função HTTP Node.js e PostgreSQL. O horário oficial é o de São Paulo. Nenhum dado da ficha em papel é importado.

## Publicar usando GitHub e Vercel

1. Crie um PostgreSQL exclusivo para o projeto, por exemplo no Neon. Copie a URL de conexão com TLS e validação do certificado (`sslmode=verify-full`). Use uma conexão direta com permissão para criar schemas na instalação inicial.
2. Em **Vercel → Add New → Project**, importe `albersmkt/ChaveHub`, branch `main`, raiz do repositório, preset Vite e Node 24. Mantenha o comando definido em `vercel.json`.
3. Em **Environment Variables**, no ambiente **Production**, defina `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (senha única e forte com pelo menos 12 caracteres) e `CHAVEHUB_SETUP=1`. Nunca use prefixo VITE_ para esses valores. Mantenha os previews isolados da produção.
4. Clique em **Deploy**. No build de produção, a opção de instalação executa `schema.sql` e cria o primeiro superadministrador. Repetir a instalação preserva cadastros e senhas existentes. Se preferir, rode `npm run setup` fora da Vercel com as três variáveis correspondentes e omita CHAVEHUB_SETUP.
5. Entre em `/admin`. Remova `CHAVEHUB_SETUP`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` das variáveis da Vercel. Mantenha `DATABASE_URL`. Para reduzir privilégios, crie o usuário de banco `chavehub_app` pelo provedor, aplique `privileges.sql` como proprietário e use a URL desse usuário no runtime. Prefira o pool do provedor. Faça novo deploy e verifique o login. Para futuras migrações, use a conexão do proprietário em ambiente seguro.
6. Cadastre os funcionários individualmente ou pelo modelo CSV, depois os ambientes. Ao salvar uma sala nova, a opção marcada cria a chave principal com o código da sala ou um código personalizado. Para salas sem chave, ative a opção ao editar. Em Salas e chaves, clique em Chaves na linha da sala para adicionar cópias, editar a situação de cada chave ou consultar o histórico. Crie usuários administrativos pessoais com o menor perfil necessário. Configure horários e teste retirada e devolução com uma chave de homologação. Baixe o QR Code no domínio definitivo. O funcionário pode instalar o portal pelo menu do navegador.

## Código do balcão

Em **Área administrativa → Código do balcão**, abra a janela dedicada em um monitor visível no Patrimônio. Operadores, gestores e superadministradores podem abrir `/codigo`. Mantenha o computador sob controle da equipe e renove o login quando a sessão administrativa expirar.

O QR Code abre o portal em `/`. O funcionário digita os seis números do painel, escolhe a operação e informa o registro funcional de cinco dígitos. O código é compartilhado e muda a cada 30 segundos. Cada validação autoriza uma movimentação de uma ou mais chaves por até dois minutos. Concluir, encerrar ou recarregar a página exige nova validação. O atendimento assistido continua disponível no painel administrativo.

O código pode ser repassado durante a validade. Confira a entrega física no balcão. Há um limite de 15 tentativas incorretas de código por IP por minuto. As tabelas de acesso são criadas por `presence.sql` durante a instalação e a atualização. Em instalações com usuário restrito, aplique também `privileges.sql` como proprietário.

As senhas administrativas usam scrypt com salt aleatório. Sessões administrativas expiram em oito horas. O limite compartilhado por IP é de 45 tentativas por minuto. Avalie a capacidade se todos os aparelhos usam a mesma rede.

## Desenvolvimento local

Use Node 24 e npm. Em uma cópia limpa, rode `npm ci`, depois `npm run pg` em um terminal dedicado. Este último cria `.env` com credenciais aleatórias se ausente e mantém um PostgreSQL de desenvolvimento em `.pg`, porta 55432. Em outro terminal:

```sh
npm run setup
npm test
npm run dev
```

Consulte o e-mail e senha locais no arquivo privado `.env`. Para reiniciar, suba o PostgreSQL antes do Vite. O teste cria e descarta apenas um banco temporário no PostgreSQL local. Use `npm run build` para verificar tipos e compilar. O servidor Vite atende a API apenas em desenvolvimento. O diretório dist sozinho não inclui o backend. Não exponha o servidor de desenvolvimento publicamente.

## Operação e limites do MVP

- Funcionários usam cinco dígitos textuais. Na importação (UTF-8, vírgula ou ponto e vírgula, até 1.000 linhas), use coluna de texto para evitar perda de zeros no aplicativo de planilha. A prévia mostra as dez primeiras linhas. A validação cobre o arquivo inteiro. Atualizar existentes substitui os campos cadastrais do modelo.
- Cada retirada guarda os nomes da época. O índice parcial impede duas retiradas abertas da mesma chave. O lote inteiro é atômico. Devolução por terceiros exige ajuste administrativo justificado. Em caso de resposta perdida, consulte as chaves em posse antes de repetir. O horário limite vale para a próxima ocorrência do horário configurado. Fora de turno, a operação recebe essa indicação.
- O dashboard consulta a API a cada cinco segundos enquanto visível. Atrasos produzem indicadores e notificações no acesso ao painel. Não há processamento em segundo plano ou envio externo. PDF é gerado por Imprimir → Salvar como PDF. Os filtros de período usam a data de retirada. A auditoria exibe os 500 eventos mais recentes. O painel carrega o histórico completo. Antes de grandes volumes, adicione paginação no servidor e teste os limites da Vercel.
- O backend aplica permissões de perfil. O banco isola o schema e aceita um usuário de serviço com privilégios limitados. Não há política PostgreSQL por funcionário. Jamais distribua a URL do banco no navegador.
- Antes do uso institucional, defina com a área de privacidade a base legal, prazo de guarda de cadastros, movimentações, auditoria e cópias de segurança. Revise acessos e registros inativos regularmente. Não há expurgo automático de histórico. Ao fim do prazo autorizado, anonimize também snapshots e logs sob supervisão do responsável pelos dados. Restrinja exportações e descarte cópias locais após o uso. Habilite backups e teste a restauração com o provedor.

## Salas 1 a 29

Após a instalação, o build de produção executa `npm run seed`. Para reproduzir no banco local, execute o mesmo comando após `npm run setup`. A carga inicial cria salas numeradas com descrição em branco, preserva cadastros existentes e adiciona uma chave principal aos ambientes ativos que ainda não possuem chaves. A posição física fica em branco para conferência. Um registro de conclusão na auditoria impede que novas publicações repitam a carga.

Gestores e superadministradores podem excluir uma sala e todas as suas chaves em Salas e chaves → Excluir. Movimentações ou ocorrências impedem a exclusão. Nesse caso, use Editar e desmarque Ativo. A exclusão fica na auditoria. Se já usa o papel opcional chavehub_app, reaplique privileges.sql como proprietário para conceder a permissão de exclusão.

## Teste do portal

A carga inicial também cria uma única vez três docentes fictícios ativos. No painel, pesquise por Teste em Funcionários e consulte a coluna Registro. Os números de cinco dígitos são gerados separadamente em cada banco. Após devolver as chaves de teste, edite os três cadastros e desmarque Ativo. Novos deploys preservam a inativação.

## Devolução pendente

Em Monitoramento de chaves, selecione a sala. Se a chave continua com o funcionário, solicite a entrega e mantenha a retirada aberta. Registre uma ocorrência se necessário. Use Prorrogar prazo apenas se houver autorização. Se o Patrimônio já recebeu a chave, gestores e superadministradores podem selecionar Registrar devolução, conferir quem a entregou e justificar o registro. O horário gravado é o do registro no sistema. Inclua na justificativa o horário real se conhecido. Em Auditoria, o superadministrador pode pesquisar o nome, a sala ou a justificativa e consultar os detalhes da operação.

## Retirada manual para serviços

Em Monitoramento de chaves ou no Dashboard, gestores e superadministradores podem selecionar uma chave disponível e clicar em Retirada manual. Selecione um funcionário ativo ou informe o nome do prestador externo, registre o motivo e confirme. O prazo segue as regras do ambiente. A chave permanece em uso até a devolução. Para prestadores externos, abra a mesma chave, escolha Registrar devolução, confira quem entregou a chave e confirme o recebimento físico. O histórico contém o motivo e a auditoria identifica quem registrou a operação.

A migração manual.sql roda automaticamente em setup e seed. Se o usuário da aplicação tiver privilégios reduzidos, o proprietário deve executar manual.sql uma vez no banco antes do deploy.

## Ocorrências nas salas

Na revisão da retirada ou devolução, cada sala começa com **Não** selecionado. Se houver um problema, escolha **Sim** e descreva o que aconteceu em até 1.000 caracteres. A confirmação salva o relato junto com a movimentação. O prazo de dois minutos continua valendo.

Operadores, gestores e superadministradores podem clicar no alerta no topo do painel para ver as pendências. No monitoramento, um triângulo identifica as salas com relatos pendentes. Clique na sala para ler o relato. Após solucionar o problema, use **Marcar como resolvida**. O histórico em **Ocorrências** preserva o relato e registra quem resolveu e quando. A ocorrência por si só mantém a disponibilidade da chave inalterada.

A atualização aplica `incidents.sql` durante a instalação e o build de produção. Para o perfil restrito de banco, reaplique `privileges.sql` após a migração.
