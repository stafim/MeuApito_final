# MeuApito / Up

## Overview
MeuApito (interface "Up") é uma aplicação web mobile-first para visualização de replays esportivos no Brasil. Usuários navegam por quadras/campos, filtram replays por data e horário, assistem trechos gravados, salvam favoritos, criam highlights e editam vídeos. Inclui assinaturas pagas via Stripe, sistema de anúncios e painel administrativo completo.

## User Preferences
- Comunicação em português, linguagem simples e direta.
- Convenção de fuso (não alterar): servidor armazena horário local do Brasil em UTC via `Date.UTC(...)`. Como o servidor roda em UTC, `getHours()` devolve dígitos de horário do Brasil. UI envia `${gameDate}T${gameTime}:00.000Z` propositalmente.
- Booleanos como string ("true"/"false") em vários campos (ex.: `isFreeMode`).

## System Architecture

### Frontend
- **Stack**: React 18 + TypeScript, Vite, Wouter para rotas.
- **UI**: Tailwind CSS + shadcn/ui (Radix), tema claro/escuro via ThemeProvider.
- **Estado**: TanStack Query v5 (sempre forma de objeto, ex.: `useQuery({queryKey: [...]})`) para servidor; React state para UI.
- **Páginas** (`client/src/pages/`): Landing, Login, Register, ForgotPassword, Home, Courts, CourtReplays, ReplayPlayer, Library, Profile, CheckoutSuccess/Cancel, SubscriptionSuccess/Cancel, admin/, not-found.
- **Componentes-chave**: VideoTimeline (player vertical estilo Instagram), VideoPlayer/VideoPlayerModal, VideoEditor, CreateHighlightDialog, GroupedReplayCard, FieldDiagram, BottomNav, TimePickerModal.

### Backend
- **Servidor**: Express.js (`server/index.ts`) com middleware de logs e sessão.
- **Autenticação**: `server/auth.ts` — `express-session` com store PostgreSQL (`connect-pg-simple`, tabela `sessions`), senha hash via bcryptjs, cookie httpOnly + sameSite=none + secure. Tokens Bearer mantidos em mapa em memória (`authTokens`) para chamadas que não usam cookie — perdidos ao reiniciar. Há também `server/replitAuth.ts` (legado/OIDC) presente mas não em uso pela auth principal.
- **API**: rotas REST em `server/routes.ts`, validação com Zod (`drizzle-zod`).
- **Camada de dados**: `IStorage` em `server/storage.ts` com `DatabaseStorage` (Drizzle).
- **Vídeo**: FFmpeg via `server/highlightService.ts` (corte, compilação de highlights, marca d'água, thumbs, mix de áudio).
- **Pagamentos**: `server/stripeClient.ts` + `server/webhookHandlers.ts` (chaves live configuradas; init falha de forma não-bloqueante na inicialização).
- **E-mail**: SMTP configurável em runtime pelo painel admin (recuperação de senha, código de 4 dígitos com expiração).

### Banco de Dados
- **PostgreSQL** puro com `pg` + Drizzle ORM. Fluxo `db:push` (sem migrações versionadas — `migrations/meta/_journal.json` tem `entries: []`, é proposital).
- **Schema** (`shared/schema.ts`, 17 tabelas, 18 FKs, 3 unique, 47 índices — todos sincronizados com o banco):
  - sessions, users, courts, fields, cameras, replays, plans, subscriptions, user_plans, saved_replays, saved_courts, settings, password_resets, highlights, edited_videos, advertisements, user_activity_logs.
  - FKs com `CASCADE` exceto `replays.camera_id` que usa `SET NULL` para preservar replays se a câmera for removida.
- Tabelas `stripe.*` (Stripe Data Pipeline) existem no banco mas são externas — ignoradas pelo Drizzle.

### Object Storage
- Google Cloud Storage via `server/objectStorage.ts` para vídeos e imagens.
- **Atenção**: hoje muitos vídeos ainda estão em `uploads/` no disco local (~229 MB). A migração completa para GCS é uma melhoria pendente.

## Recursos Principais
- Cadastro/login com sessão e recuperação de senha por código.
- Navegação por quadras (com favoritos), seleção de campo (chips com emoji do esporte, fallback para Select acima de 6) e filtro por data (Popover + Calendar pt-BR) e horário (TimePickerModal + chips rápidos).
- Player vertical com seek bar (shadcn Slider), skip ±10s, play/pause central, suporte a `100dvh` e `env(safe-area-inset-bottom)` para chrome móvel.
- Replays agrupados por múltiplas câmeras do mesmo lance.
- Highlights e edição de vídeo no app.
- Controle de acesso por plano (datas cobertas pela assinatura ativa).
- Painel admin: usuários, quadras/campos/câmeras, planos, anúncios (posição, duração, status), SMTP, concessão manual de planos, posicionamento virtual de câmeras no campo.

## Configuração de Ambiente
- **Workflow**: `Start application` → `npm run dev` (porta 5000, Express + Vite no mesmo servidor).
- **Variáveis** (gerenciadas via secrets): `DATABASE_URL`, `SESSION_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `VITE_STRIPE_PUBLIC_KEY`, `VIDEO_UPLOAD_TOKEN`, `SMTP_*` (também configurável em runtime).
- **Admin padrão**: admin@replayarena.com / admin123.

## Implantação
- **Replit Deployments**: alvo principal de produção (build `tsx script/build.ts` → `dist/index.cjs`, start `node dist/index.cjs`).
- **Docker Compose** (alternativo, prontinho na raiz):
  - `Dockerfile` multi-stage (Node 20-alpine + ffmpeg) que faz `npm run build` e roda `node dist/index.cjs`.
  - `docker-compose.yml` com 4 serviços: `db` (postgres:16-alpine com healthcheck), `migrate` (`npm run db:push`), `seed-admin` (`npx tsx scripts/seed-admin.ts`) e `app` (porta 5000, volume `app_uploads` para persistir uploads).
  - `scripts/seed-admin.ts`: cria/promove o admin a partir de `ADMIN_EMAIL`/`ADMIN_PASSWORD` (idempotente — só cria se não existir; promove a admin se já existir com outro `userType`).
  - `.dockerignore` exclui `node_modules`, `dist`, `.git`, `uploads`, `attached_assets`, `.local` etc.
  - `.env.example` lista todas as variáveis suportadas.
  - **Subir local**: `cp .env.example .env && docker compose up --build`.

## Higiene do Repositório
- `.gitignore` adicionado (ignora `node_modules`, `dist`, `uploads/`, `.cache`, `.env`, etc.) — impede que novos uploads inflem o repositório.
- Histórico antigo do git (~220 MB em `.git/`) ainda contém uploads commitados antes do `.gitignore`. Reduzir exige `git filter-repo` (operação destrutiva — deve ser feita como tarefa em background separada).
- Tamanho atual do projeto ~914 MB: `node_modules` 413 MB, `uploads/` 229 MB (163 MB vídeos + 62 MB highlights), `.git/` 220 MB, `.local/` 26 MB, `public/audio` 14 MB, `attached_assets/` 11 MB.
- Erros TS pré-existentes em `server/storage.ts`, `server/routes.ts`, `server/seed.ts` — não causados por edições recentes; não corrigir sem solicitação.

## External Dependencies
- **Pagamentos**: Stripe (assinaturas recorrentes + webhooks).
- **Storage**: Google Cloud Storage (`@google-cloud/storage`) via sidecar do Replit Object Storage.
- **DB**: PostgreSQL (Replit DB) com `pg` + Drizzle ORM + drizzle-kit.
- **Auth/Sessão**: `express-session`, `connect-pg-simple`, `bcryptjs`.
- **E-mail**: `nodemailer` (SMTP).
- **Vídeo**: FFmpeg (binário do sistema).
- **Frontend libs**: TanStack Query, Radix UI, shadcn/ui, Wouter, react-hook-form + Zod, date-fns, lucide-react, react-icons.
- **Fontes**: Google Fonts (Inter, DM Sans, Fira Code, Geist Mono).
