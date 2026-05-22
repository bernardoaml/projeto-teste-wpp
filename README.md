# Disparador WhatsApp com Fluxos Automaticos
(Projeto desenvolvido como teste técnico)

Sistema web simples para importar contatos, criar campanhas de disparo, montar fluxos automaticos e processar envios por uma fila persistida em banco.

## Tecnologias usadas

- Node.js
- TypeScript
- Express
- Prisma
- SQLite
- React com Vite

## Como rodar

1. Instale as dependencias:

```bash
npm install
```

2. Crie o arquivo `.env`:

```bash
cp .env.example .env
```

No Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

3. Gere o client Prisma e rode a migration:

```bash
npm run prisma:generate
npm run prisma:migrate -- --name init
```

Caso o comando de migration falhe por problema local do Prisma engine, use o setup alternativo que aplica o SQL versionado em `prisma/migrations`:

```bash
npm run db:setup
```

4. Rode a API:

```bash
npm run dev:api
```

5. Em outro terminal, rode o worker:

```bash
npm run dev:worker
```

6. Em outro terminal, rode o frontend:

```bash
npm run dev:web
```

Frontend: `http://localhost:5173`

API: `http://localhost:3333`

## Observacao sobre WhatsApp

O projeto possui uma camada de provider em `src/providers`.

Por padrao, o envio usa `MockWhatsAppProvider`, que registra a mensagem no console e permite testar toda a arquitetura sem autenticar uma sessao real do WhatsApp. A estrutura permite trocar essa implementacao por WPPConnect mantendo o worker e a fila iguais.

## Como testar

1. Importe um CSV com o formato:

```csv
nome,telefone
Joao,5531999999999
Maria,5531888888888
```

2. Crie uma campanha simples informando mensagem, delay minimo e delay maximo.
3. Abra a tela de fila e veja os registros `PENDING`.
4. Rode o worker e confirme que os registros mudam para `SENT`.
5. Crie um fluxo com etapas, por exemplo delay `0`, `120` e `300` segundos.
6. Clique em `Adicionar contatos ao fluxo`.
7. Veja que cada contato recebe sua propria execucao e suas mensagens agendadas.

## Validacao tecnica

Antes de apresentar ou alterar o projeto, rode:

```bash
npm run build
```

Esse comando valida TypeScript e gera o build do frontend em `dist-web`.

Para testar a aplicacao completa localmente, mantenha tres terminais abertos:

```bash
npm run dev:api
npm run dev:worker
npm run dev:web
```

Depois acesse `http://localhost:5173` e confirme:

- `GET /health` responde `{"status":"ok"}` em `http://localhost:3333/health`
- CSV de contatos importa sem erro
- campanha criada gera itens na fila
- worker muda mensagens vencidas de `PENDING` para `SENT`
- fluxo com etapas agenda mensagens para cada contato

## Regras e limites atuais

- CSV aceito com colunas `nome,telefone` ou `name,phone`
- upload de CSV limitado a 1 MB
- delays precisam ser numeros inteiros maiores ou iguais a zero
- ordem da etapa precisa ser inteiro positivo
- etapas duplicadas no mesmo fluxo retornam erro de registro duplicado
- por padrao o envio usa provider mock, entao nenhuma mensagem real e enviada

## Arquitetura

Os controllers nao enviam mensagens diretamente.

Fluxo principal:

```txt
Controller recebe requisicao
Salva dados no banco
Cria mensagens PENDING na SendQueue
Worker consulta mensagens vencidas
Worker envia pelo provider
Worker atualiza status, tentativas, erro e data de envio
```

O `setInterval` existe apenas no worker para consultar periodicamente o banco. Os agendamentos reais ficam persistidos na tabela `SendQueue.scheduledAt`, entao a execucao nao depende do navegador aberto.

## Rotas principais

- `POST /contacts/import`
- `GET /contacts`
- `POST /campaigns`
- `GET /campaigns`
- `POST /flows`
- `GET /flows`
- `POST /flows/:flowId/steps`
- `POST /flows/:flowId/start`
- `GET /queue`
