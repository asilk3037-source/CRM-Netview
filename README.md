# CRM Netview

CRM de atendimento integrado ao WhatsApp. Recebe as conversas do WhatsApp da
empresa, transforma cada conversa em um **chamado**, distribui os chamados de
forma equilibrada entre os atendentes (fila) e mostra um painel em tempo real
para o chefe acompanhar tudo.

## Como funciona

- O número de WhatsApp do suporte é conectado uma única vez (via QR Code) e
  fica compartilhado entre os atendentes — não precisa mais ficar logado em
  dois computadores separados.
- Toda mensagem nova de um contato sem chamado aberto cria um **novo
  chamado**, atribuído automaticamente ao atendente com menos chamados
  abertos no momento (fila justa, não só "vez de cada um").
- Quando o atendente encerra o atendimento no app, o chamado é marcado como
  encerrado **e a conversa é arquivada no WhatsApp**.
- Se o mesmo contato enviar uma mensagem nova depois disso, a conversa é
  **desarquivada automaticamente** e um **novo chamado** é aberto (não reabre
  o antigo), entrando de novo na fila.
- O chefe tem um painel com total de chamados abertos, encerrados no dia e a
  distribuição por atendente, atualizado em tempo real.

> **Importante:** a integração usa uma biblioteca não-oficial (Baileys) que
> conecta como o WhatsApp Web. Isso evita custo por mensagem e burocracia de
> aprovação, mas tecnicamente viola os Termos de Uso do WhatsApp — existe um
> risco (baixo, mas real) do número ser suspenso, principalmente em uso de
> alto volume. Se isso se tornar uma operação crítica, considere migrar para
> a API oficial da Meta no futuro.

## Instalação (Docker — recomendado)

Pré-requisitos: [Docker](https://docs.docker.com/get-docker/) instalado na
máquina ou servidor que vai rodar o sistema.

```bash
git clone <url-do-repositorio>
cd CRM-Netview
docker compose up -d --build
```

Isso sobe três serviços: banco de dados (Postgres), API/conector do WhatsApp
e o aplicativo web.

### Primeiro uso

1. Crie os usuários iniciais (chefe + 2 atendentes):
   ```bash
   docker compose exec server npm run seed
   ```
   Isso cria:
   - `chefe@empresa.com` / `troque-esta-senha` (painel do chefe)
   - `atendente1@empresa.com` / `troque-esta-senha`
   - `atendente2@empresa.com` / `troque-esta-senha`

   **Troque essas senhas assim que possível** (peça para adicionarmos uma
   tela de "alterar senha" se for usar em produção).

2. Acesse `http://localhost:8080` (ou o endereço do servidor), faça login com
   qualquer um dos usuários e vá em **Conectar WhatsApp** (`/connect`) para
   escanear o QR Code com o WhatsApp do número do suporte
   (Aparelhos conectados → Conectar um aparelho).

3. Pronto. Mensagens que chegarem nesse número já vão aparecer como chamados
   distribuídos entre os atendentes.

A sessão do WhatsApp fica salva num volume Docker (`whatsapp_auth`), então
não precisa escanear o QR Code de novo a cada reinício.

## Estrutura do projeto

```
server/   API (Express), banco (Prisma/Postgres), conector WhatsApp (Baileys)
web/      Aplicativo web (React) — inbox dos atendentes e painel do chefe
```

## Desenvolvimento local (sem Docker)

```bash
# Banco de dados Postgres precisa estar rodando e configurado em server/.env

cd server
cp .env.example .env   # ajuste DATABASE_URL se necessário
npm install
npx prisma migrate deploy
npm run seed:dev
npm run dev             # API em http://localhost:4000

# em outro terminal
cd web
npm install
npm run dev              # app em http://localhost:5173
```

## Variáveis de ambiente (server/.env)

| Variável             | Descrição                                              |
|----------------------|---------------------------------------------------------|
| `DATABASE_URL`       | Conexão com o Postgres                                  |
| `JWT_SECRET`         | Segredo para os tokens de login — troque em produção    |
| `PORT`               | Porta da API (padrão 4000)                              |
| `WEB_ORIGIN`         | Origem do app web, para CORS                            |
| `WHATSAPP_AUTH_DIR`  | Onde a sessão do WhatsApp é salva                        |
