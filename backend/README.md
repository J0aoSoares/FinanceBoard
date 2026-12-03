# FinanceBoard — API

Referência das rotas do backend. Base: `http://localhost:3000`.

## Sumário

- [Setup](#setup)
- [Convenções](#convenções)
- [Autenticação](#autenticação)
- [Usuários](#usuários-users)
- [Empresas](#empresas-companies)
- [Nomes únicos](#nomes-únicos-fornecedores-categorias-e-obras)
- [Clientes](#clientes-clients)
- [Obras](#obras-projects)
- [Fornecedores](#fornecedores-suppliers)
- [Categorias](#categorias-categories)
- [Boletos](#boletos-bills)
- [Contas a Receber](#contas-a-receber-receivables)
- [Faturas emitidas e caução](#faturas-emitidas-e-caução-project-billings-retainage-releases-banks)
- [Formas de pagamento e cartões](#formas-de-pagamento-e-cartões-payment-methods-cards-payments)
- [Relatórios](#relatórios-reports)

---

## Setup

```bash
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # cole em JWT_SECRET
docker compose up -d
npm install
npm run prisma:migrate
npm run prisma:seed      # cria o ADMIN inicial (+ base de exemplo se SEED_SAMPLE_DATA=true)
npm run start:dev
```

A API **não sobe** sem `JWT_SECRET` (mínimo 32 caracteres) e `CORS_ORIGINS`: a validação de ambiente derruba o boot de propósito, para que configuração incompleta falhe cedo em vez de silenciosamente.

O primeiro ADMIN sai do seed, a partir de `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` no `.env`. Não existe senha padrão embutida no código — sem essas três variáveis o seed falha. Ele cria/atualiza o usuário mesmo com o banco já populado; só a base de exemplo é que não é recriada.

### Scripts

| Comando                  | O que faz                                              |
|--------------------------|--------------------------------------------------------|
| `npm run start:dev`      | Sobe a API com hot reload                              |
| `npm run build`          | Compila para `dist/`                                   |
| `npm run lint`           | ESLint + Prettier com `--fix`                          |
| `npm run prisma:migrate` | Cria e aplica migration a partir do `schema.prisma`    |
| `npm run prisma:generate`| Regera o Prisma Client (tipos do banco)                |
| `npm run prisma:studio`  | Abre o navegador de dados do Prisma                    |
| `npm run prisma:seed`    | Cria/atualiza o ADMIN inicial. Se o banco estiver vazio **e** `SEED_SAMPLE_DATA=true`, cria também a base de exemplo (nunca em produção) |
| `npm run prisma:reset`   | **Apaga o banco**, reaplica migrations e roda o seed   |
| `npm test`               | Roda a suíte de testes e2e                             |
| `npm run test:watch`     | Testes e2e em watch mode                               |

> O seed usa CNPJs e razões sociais fictícios. Edite as constantes no topo de `prisma/seed.ts` para refletir as empresas reais antes de usar como base de trabalho.

### Testes

```bash
cp .env.test.example .env.test    # ajuste a senha para a mesma do .env
npm test
```

A suíte é **end-to-end**: sobe a aplicação inteira e bate nas rotas HTTP contra um Postgres real. Nada de mock — as regras que mais importam aqui (cálculo do líquido das NFs de serviço, soma dos boletos da NF, datas usadas por cada regime) vivem em consultas Prisma e aritmética de `Decimal`, e mock nenhum verifica isso.

Os testes rodam num banco **separado** (`financeboard_test`), criado e migrado automaticamente na primeira execução. Cada teste começa com as tabelas truncadas, então o banco de desenvolvimento nunca é tocado. Como a suíte apaga tudo, ela se recusa a rodar se a `DATABASE_URL` do `.env.test` não apontar para um banco com `financeboard_test` no nome.

| Arquivo                     | Cobre                                                        |
|-----------------------------|--------------------------------------------------------------|
| `auth.e2e-spec.ts`          | Login, papéis, rotação e reuso de refresh, logout, expurgo     |
| `user.e2e-spec.ts`          | CRUD de usuários, redefinição e troca de senha, desativação    |
| `company.e2e-spec.ts`       | CNPJ único e formatado, bloqueio de remoção com vínculos      |
| `catalog.e2e-spec.ts`       | Obras, categorias e fornecedores, com nomes únicos normalizados |
| `bill.e2e-spec.ts`          | Boletos, NF com vários boletos, linha digitável, filtros por data |
| `invoice.e2e-spec.ts`       | Módulo de faturas, mantido no backend fora da interface        |
| `receivable.e2e-spec.ts`    | NFs de serviço, retenções sofridas, recebimento, tomador, totais da obra |
| `report.e2e-spec.ts`        | Fluxo de caixa conferido com as telas, retenções sofridas, resultado por obra |

---

## Convenções

**Datas.** Entrada sempre em `aaaa-mm-dd`. Saída em ISO 8601. A formatação `dd/mm/aaaa` é responsabilidade do frontend.

**Valores.** Enviados e recebidos como string decimal (`"1234.56"`), nunca number — evita erro de ponto flutuante em dinheiro. Campos de registro (`grossAmount`, `netAmount`) vêm como o Postgres armazena (`"1000"`); totais calculados (resumo da NF, totais da obra e relatórios) vêm sempre com duas casas (`"1000.00"`).

**Status.** O banco guarda apenas `PENDING` e `PAID`. A API devolve `effectiveStatus` calculado na leitura, que pode ser `PENDING`, `PAID` ou `OVERDUE` — vencida nunca é digitada.

**Erros.** Mensagens em português. `400` validação, `401` não autenticado, `403` papel sem permissão, `404` não encontrado, `409` conflito de regra de negócio.

```json
{ "message": "Já existe uma empresa cadastrada com esse CNPJ", "error": "Conflict", "statusCode": 409 }
```

Erros de validação trazem uma lista:

```json
{ "message": ["Razão social é obrigatória", "CNPJ deve conter exatamente 14 dígitos numéricos, sem pontuação"], "error": "Bad Request", "statusCode": 400 }
```

**Regime.** Onde houver `regime`, os valores são `accrual` (competência, padrão) e `cash` (caixa).

---

## Autenticação

Toda rota é protegida por padrão. Só `POST /auth/login` e `POST /auth/refresh` são públicas — qualquer outra sem `Authorization: Bearer <accessToken>` responde 401.

| Método | Rota            | Descrição                                  |
|--------|-----------------|--------------------------------------------|
| POST   | `/auth/login`   | Autentica e emite o par de tokens (200)    |
| POST   | `/auth/refresh` | Rotaciona o par a partir do refresh token  |
| POST   | `/auth/logout`  | Revoga a família de tokens da sessão (204) |
| GET    | `/auth/me`      | Dados do usuário autenticado               |

```json
POST /auth/login
{ "email": "voce@empresa.com.br", "password": "SenhaSegura123" }
```

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "0Yl8...",
  "user": {
    "id": "clx...", "name": "Maria Silva", "email": "maria@empresa.com.br",
    "role": "ADMIN", "isActive": true,
    "createdAt": "2026-08-28T12:00:00.000Z", "updatedAt": "2026-08-28T12:00:00.000Z"
  }
}
```

O objeto `user` é o mesmo devolvido por `GET /auth/me`. O hash da senha nunca é incluído.

E-mail inexistente, senha errada e usuário inativo devolvem os três o **mesmo** 401 `"E-mail ou senha inválidos"` — não dá para descobrir quais e-mails existem no sistema. O login tem rate limit por IP **e** por e-mail.

### Papéis

| Papel      | Pode                                                     |
|------------|----------------------------------------------------------|
| `ADMIN`    | Tudo, incluindo `/users`                                  |
| `OPERATOR` | Tudo, menos `/users`                                      |
| `VIEWER`   | Só `GET`/`HEAD`/`OPTIONS` — qualquer escrita responde 403  |

A regra do `VIEWER` é aplicada **por verbo HTTP**, não por lista de rotas: controller novo já nasce coberto. O papel e o `isActive` são lidos do banco a cada requisição, não do token — revogar um acesso vale já na requisição seguinte.

### Tokens

O access token é um JWT de vida curta (`JWT_ACCESS_EXPIRES_IN`, padrão `15m`). O refresh token é opaco, guardado no servidor apenas como SHA-256, e vale `REFRESH_TOKEN_EXPIRES_IN_DAYS` (padrão 30).

Cada refresh **rotaciona** o par. Apresentar um refresh token já usado é tratado como vazamento: a família inteira é revogada e a sessão cai.

> Consequência prática para quem escreve cliente: **nunca dispare dois refresh em paralelo.** Duas requisições que tomam 401 ao mesmo tempo precisam esperar a mesma chamada a `/auth/refresh` — senão a segunda apresenta um token já rotacionado e derruba a sessão do usuário.

O raciocínio por trás dessas decisões está em [`src/auth/README.md`](src/auth/README.md).

---

## Usuários (`/users`)

Exclusivo de `ADMIN`, com uma exceção: `POST /users/me/password` vale para qualquer papel, inclusive `VIEWER`.

| Método | Rota                  | Descrição                                       |
|--------|-----------------------|-------------------------------------------------|
| POST   | `/users/me/password`  | Troca a **própria** senha (204) — qualquer papel |
| POST   | `/users`              | Cadastra usuário                                 |
| GET    | `/users`              | Lista usuários, em ordem alfabética              |
| GET    | `/users/:id`          | Detalhe                                          |
| PATCH  | `/users/:id`          | Atualiza nome, e-mail, papel ou situação         |
| DELETE | `/users/:id`          | **Desativa** — não apaga                         |
| POST   | `/users/:id/password` | Redefine a senha de outro usuário                |

```json
POST /users
{ "name": "Maria Silva", "email": "maria@empresa.com.br", "password": "SenhaSegura123", "role": "OPERATOR" }
```

O hash da senha nunca aparece em resposta nenhuma. E-mail é único: repetido retorna 409.

**Senha.** Mínimo de 10 caracteres, com ao menos uma letra e um número. Vale para cadastro, redefinição e troca.

**Desativar não apaga.** `DELETE /users/:id` marca `isActive: false` e devolve o usuário (200, não 204). O histórico de lançamentos continua íntegro e o acesso pode ser devolvido por `PATCH`.

**Mudança sensível encerra as sessões abertas.** Desativar, trocar o papel, redefinir a senha ou trocar a própria senha revogam os refresh tokens do usuário. Quem troca a própria senha é deslogado junto — é esperado.

**O admin não se sabota.** Alterar o próprio papel ou desativar a si mesmo retorna 400.

```json
POST /users/me/password
{ "currentPassword": "SenhaAntiga123", "newPassword": "SenhaNova456" }
```

Senha atual errada retorna 401. Nova senha igual à atual retorna 400.

---

## Empresas (`/companies`)

| Método | Rota              | Descrição            |
|--------|-------------------|----------------------|
| POST   | `/companies`      | Cadastra empresa     |
| GET    | `/companies`      | Lista empresas       |
| GET    | `/companies/:id`  | Detalhe              |
| PATCH  | `/companies/:id`  | Atualiza             |
| DELETE | `/companies/:id`  | Remove (204)         |

```json
POST /companies
{ "legalName": "Empresa de Terraplenagem e Locações LTDA", "cnpj": "11111111000191" }
```

CNPJ com exatamente 14 dígitos, sem pontuação, e único no sistema. Remover empresa com boletos ou contas a receber vinculados retorna 409.

---

## Nomes únicos: fornecedores, categorias e obras

Fornecedor, categoria e obra têm nome **único ignorando maiúsculas, acentos e espaços**. A API grava, ao lado do nome, uma chave normalizada (`nameKey`) com índice único: "Posto Ipiranga", "posto ipiranga " e "Pôsto Ipirangá" são o mesmo nome. Cadastrar ou renomear para um nome equivalente retorna 409, e os espaços nas pontas são removidos antes de gravar.

O frontend usa isso no cadastro na hora: se a API recusar por duplicidade (outra sessão criou o mesmo nome no meio-tempo), ele busca o registro existente e o seleciona, em vez de mostrar erro.

---

## Clientes (`/clients`)

O cliente da obra é um cadastro próprio, com documentos e contatos de referência.

| Método | Rota            | Descrição |
|--------|-----------------|-----------|
| POST   | `/clients`      | Cadastra cliente, com `contacts[]` |
| GET    | `/clients`      | Lista com `projectCount` e `primaryContact`; `?search=` busca em nome, nome fantasia e documento (parcial, só dígitos) |
| GET    | `/clients/:id`  | Ficha com contatos e obras |
| PATCH  | `/clients/:id`  | Atualiza; se vier `contacts[]`, sincroniza: com `id` atualiza, sem `id` cria, ausente remove |
| DELETE | `/clients/:id`  | Remove (204); recusado (409) se houver obras vinculadas |

```json
POST /clients
{
  "personType": "COMPANY",
  "name": "Construtora Vale Verde LTDA",
  "tradeName": "Vale Verde",
  "document": "12.345.678/0001-95",
  "phone": "(11) 3456-7890",
  "contacts": [
    { "name": "Ricardo Alves", "role": "ENGINEER", "phone": "(19) 91234-5678", "isPrimary": true }
  ]
}
```

- só `name` é obrigatório; o nome **não** precisa ser único
- `personType`: `COMPANY` (padrão) ou `INDIVIDUAL`; o documento é CNPJ para pessoa jurídica e CPF para física, validado pelos dígitos verificadores e **único** quando preenchido
- documento, telefone e CEP são gravados só com dígitos; telefone com DDD, fixo (10 dígitos) ou celular (11, começando com 9); `state` é uma sigla de UF
- campos opcionais aceitam `null` no `PATCH` para limpar
- contato: `role` é `ENGINEER`, `FINANCE`, `PURCHASING`, `ADMINISTRATIVE` ou `OTHER`; precisa de telefone **ou** e-mail; no máximo um `isPrimary` por função (também garantido no banco)
- remover um contato que é referência de alguma obra é permitido: a referência da obra fica vazia

---

## Obras (`/projects`)

| Método | Rota             | Descrição                       |
|--------|------------------|---------------------------------|
| POST   | `/projects`      | Cadastra obra                   |
| GET    | `/projects`      | Lista (filtro `?status=`)       |
| GET    | `/projects/:id`  | Detalhe                         |
| PATCH  | `/projects/:id`  | Atualiza / encerra              |
| DELETE | `/projects/:id`  | Remove (204)                    |

```json
POST /projects
{
  "name": "Pavimentação Rua A",
  "client": { "name": "Prefeitura de Itu", "document": "...", "contacts": [ ... ] },
  "newReferenceContact": { "name": "Eng. Paulo", "role": "ENGINEER", "phone": "11912345678" }
}
```

O **cliente é obrigatório**, de um destes jeitos: `clientId` (cliente existente) ou `client` (cliente novo, com os mesmos campos de `POST /clients`), nunca os dois. Com `clientId`, `clientChanges` (campos de `PATCH /clients/:id`) atualiza o cliente junto.

O **contato de referência** é opcional: `referenceContactId` (contato do cliente da obra; de outro cliente retorna 400) ou `newReferenceContact` (criado no cliente da obra). No `PATCH`, trocar o cliente limpa o contato de referência, a menos que venha um contato do cliente novo; `referenceContactId: null` limpa.

Tudo roda **numa transação**: cliente novo, contatos e obra são criados juntos — se a obra falhar (nome repetido, por exemplo), o cliente não fica gravado. `GET /projects` e `GET /projects/:id` devolvem `client` (resumo) e `referenceContact`.

**Dados opcionais da obra:** `contractNumber`, `startDate` e `expectedEndDate` (`aaaa-mm-dd`; o término não pode ser anterior ao início), endereço (`zipCode` com 8 dígitos, gravado só com dígitos, `street`, `streetNumber`, `complement`, `district`, `city`, `state` como sigla de UF) e `details` (texto livre, até 5000 caracteres). No `PATCH`, `null` limpa o campo.

`clientName` (texto) não é mais aceito; a coluna antiga continua no banco até a fase 2 da migração (veja abaixo). `status` aceita `ACTIVE` (padrão) ou `CLOSED`. Para encerrar uma obra: `PATCH /projects/:id` com `{"status": "CLOSED"}`.

Obra com boletos ou contas a receber vinculados **não pode ser removida** (409) — encerre em vez de remover. Apagá-la desvincularia os lançamentos, jogando o custo dela para as despesas administrativas no relatório.

**Filtro:** `GET /projects?status=ACTIVE`

### Migração do cliente em texto para o cadastro de clientes

- **Fase 1 (feita):** `20261015120000_clients` cria clientes e contatos e torna `clientName` opcional; `20261015120100_link_projects_to_clients` cria um cliente por nome distinto — comparando sem acentos, sem espaços nas pontas ou repetidos e sem diferenciar maiúsculas — e liga cada obra a ele. Pode rodar de novo sem duplicar: o id do cliente é derivado do nome normalizado. Coberto por `client.e2e-spec.ts`.
- **Fase 2 (pendente):** ligar obras que ainda estiverem sem cliente, tornar `projects.clientId` obrigatório, remover a coluna `projects.clientName` e o fallback de leitura dela no relatório de resultado por obra.

---

## Fornecedores (`/suppliers`)

| Método | Rota              | Descrição        |
|--------|-------------------|------------------|
| POST   | `/suppliers`      | Cadastra         |
| GET    | `/suppliers`      | Lista            |
| GET    | `/suppliers/:id`  | Detalhe          |
| PATCH  | `/suppliers/:id`  | Atualiza         |
| DELETE | `/suppliers/:id`  | Remove (204)     |

```json
POST /suppliers
{ "name": "Posto Rodoviário Central", "document": "33333333000153" }
```

`document` é opcional e aceita 11 dígitos (CPF) ou 14 (CNPJ), sem pontuação. Remover fornecedor com boletos vinculados retorna 409.

---

## Categorias (`/categories`)

| Método | Rota               | Descrição      |
|--------|--------------------|----------------|
| POST   | `/categories`      | Cadastra       |
| GET    | `/categories`      | Lista          |
| GET    | `/categories/:id`  | Detalhe        |
| PATCH  | `/categories/:id`  | Atualiza       |
| DELETE | `/categories/:id`  | Remove (204)   |

```json
POST /categories
{ "name": "Combustível" }
```

Remover categoria com boletos vinculados retorna 409.

---

## Boletos (`/bills`)

Os boletos que a empresa recebe e precisa pagar. Vários boletos podem pertencer à mesma NF do fornecedor; um boleto avulso é simplesmente uma NF com um boleto só.

| Método | Rota                             | Descrição                                   |
|--------|----------------------------------|---------------------------------------------|
| POST   | `/bills/installments`            | Cadastra uma NF com 1 a 60 boletos          |
| POST   | `/bills`                         | Cadastra um boleto isolado                  |
| GET    | `/bills`                         | Lista com filtros                           |
| GET    | `/bills/:id`                     | Detalhe                                     |
| PATCH  | `/bills/:id`                     | Atualiza um boleto                          |
| DELETE | `/bills/:id`                     | Remove um boleto (204)                      |
| DELETE | `/bills/installments/:groupId`   | Remove a NF inteira (204)                   |
| POST   | `/bills/:id/payment`             | Registra pagamento                          |
| DELETE | `/bills/:id/payment`             | Estorna pagamento                           |
| GET    | `/bills/payment-method-totals`   | Totais por forma, com os filtros da lista   |

### Cadastro da NF com os boletos

```json
POST /bills/installments
{
  "documentNumber": "NF-7788",
  "description": "Rompedor hidráulico para escavadeira",
  "issueDate": "2026-04-20",
  "companyId": "clx...",
  "projectId": "clx...",
  "categoryId": "clx...",
  "supplierId": "clx...",
  "totalAmount": "1000.00",
  "installments": [
    { "label": "A", "dueDate": "2026-05-15", "amount": "333.34", "digitableLine": "03395.55005 ..." },
    { "label": "B", "dueDate": "2026-06-15", "amount": "333.33" },
    { "label": "C", "dueDate": "2026-07-15", "amount": "333.33" }
  ]
}
```

Todos os boletos são criados **numa única transação**: se um falhar, nenhum é gravado. O vínculo entre os boletos da mesma NF é um **identificador de grupo persistido** (`groupId`), nunca inferido pelo número da NF — NFs de fornecedores diferentes podem ter o mesmo número.

Regras validadas:

- `description` é obrigatória; `documentNumber` (número da NF) e `issueDate` (emissão) são **opcionais** — o boleto pode chegar antes da nota
- de 1 a 60 boletos, com rótulos únicos na NF (sem diferenciar maiúsculas)
- nenhum vencimento anterior à emissão da NF (quando informada)
- `totalAmount` é **opcional**: se informado, a soma dos boletos precisa ser igual a ele (conferido em `Decimal`); se omitido, a NF vale a soma dos boletos
- `projectId` é opcional (despesas administrativas não têm obra)
- empresa, obra, categoria ou fornecedor inexistentes retornam 400 com a mensagem específica

Boleto tem um valor só: a API grava `grossAmount = netAmount = amount` e nenhuma retenção. Enviar `grossAmount` ou `withholdings` retorna 400.

`POST /bills` cadastra um boleto isolado, sem grupo, com `description`, `amount`, `dueDate`, `digitableLine` (opcional), `paymentDate` (opcional), `documentNumber` e `issueDate` (opcionais) e as relações.

### Número do documento / linha digitável (`digitableLine`)

Opcional, até 60 caracteres. Guarda o **número do documento** do boleto (texto livre, ex.: `"1909223"`) ou a **linha digitável**. Quando o valor tem o formato de uma linha digitável completa — 47 dígitos (boleto bancário) ou 48 (arrecadação, começando com 8), aceitando colagem com espaços e pontos — ele é gravado só com dígitos e validado pelos **dígitos verificadores** de cada campo e do código de barras; linha inválida retorna 400 com o motivo, por exemplo `"Linha digitável inválida: dígito verificador do 2º campo não confere"`. Qualquer outro valor é gravado como foi digitado (sem espaços nas pontas). Para apagar o campo de um boleto, envie `"digitableLine": null` no `PATCH`.

### Boleto já pago no cadastro

`POST /bills` e cada item de `installments` em `POST /bills/installments` aceitam `paymentDate` (opcional, `aaaa-mm-dd`) junto com os [campos da forma de pagamento](#campos-por-forma). Com eles, o boleto já nasce `PAID`; sem eles, nasce `PENDING`. Forma sem data é recusada.

`plannedPaymentMethodId` (opcional) guarda a **forma prevista** e pré-preenche o pagamento. Com forma prevista diferente de Boleto, `digitableLine` é recusada. No `PATCH` o campo não é aceito — pagamento e estorno continuam em `/bills/:id/payment`.

### Aviso de NF já cadastrada — `GET /bills/duplicates`

`?supplierId=&documentNumber=&excludeBillId=` lista as NFs do **mesmo fornecedor** com o mesmo número, agrupadas por NF: `documentNumber`, `issueDate`, `createdAt`, `companyName`, `billCount` e `totalAmount`. A comparação ignora maiúsculas, acentos, espaços, pontuação, o prefixo `NF`/`NFe`/`NFS`/`NFSe` e zeros à esquerda — `NF-1088`, `nf 1088` e `001088` são a mesma NF. Boletos sem NF não entram. `excludeBillId` tira da busca o próprio boleto e o grupo dele, para a edição não acusar a si mesma.

É um **aviso**, não um bloqueio: fornecedores diferentes podem repetir números, e NF complementar ou lançamento refeito são legítimos. O formulário mostra o aviso enquanto o número é digitado e pede confirmação antes de salvar; os `POST`/`PATCH` de boletos não recusam número repetido.

### Importação de NF-e — `POST /bills/import/nfe`

Lê o XML da NF-e e devolve uma **proposta** de cadastro para conferência. **Não salva nada.** ADMIN e OPERATOR.

- `multipart/form-data` com o campo `file`: um arquivo `.xml` de até 2 MB (acima disso, 413).
- Aceita o `nfeProc` (nota autorizada, com protocolo) e o `NFe` puro (proposta com aviso `NOT_AUTHORIZED`). Com protocolo, só `cStat` 100 ou 150 passa; nota cancelada ou denegada é recusada (422). Uma nota cancelada **depois** da autorização continua com `cStat` 100 no arquivo: o cancelamento vem em evento separado, que só a SEFAZ informa.
- Só modelo 55 (NF-e); NFC-e é recusada. A chave de acesso tem o dígito verificador conferido.
- **Segurança:** XML com `<!DOCTYPE` ou `<!ENTITY` é recusado antes do parsing (bloqueia XXE e expansão de entidades). O parser (`fast-xml-parser`) não acessa arquivos nem rede, não processa entidades e lê todos os valores como texto; os valores monetários são validados por regex e somados em `Decimal`.
- **Empresa:** pelo CNPJ do destinatário; outro destinatário é recusado (422, "Esta nota não foi emitida para nenhuma empresa cadastrada").
- **Fornecedor:** pelo CNPJ/CPF do emitente (`existing`); se não houver, pelo nome normalizado de um fornecedor sem documento (`matchedByName`, o documento é gravado na confirmação); senão `new`, criado na confirmação. Nome igual com outro documento é recusado (409).
- **Boletos:** um por `<dup>` (rótulo = `nDup`, vencimento = `dVenc`, valor = `vDup`). Sem `<cobr>`, um boleto com o total da nota e vencimento vazio.
- **Duplicidade:** a chave de acesso fica em `bill_groups.accessKey` (única). Nota já importada é recusada (409, "Esta NF-e já foi importada em dd/mm/aaaa por Nome"). Boletos do mesmo fornecedor e número lançados à mão aparecem em `possibleDuplicates` (mesma regra de `/bills/duplicates`). Excluir a NF libera a chave.

```jsonc
{
  "accessKey": "3526…", "number": "1201", "series": "1", "issueDate": "2026-11-20",
  "authorized": true, "totalAmount": "15000.00", "description": "Óleo diesel S10 (+1 item)",
  "company": { "id": "…", "legalName": "…", "cnpj": "…" },
  "supplier": { "status": "existing" | "matchedByName" | "new", "id": "…", "name": "…", "document": "…" },
  "installments": [{ "label": "001", "dueDate": "2026-12-20", "amount": "5000.00" }],
  "warnings": [{ "code": "AMOUNT_MISMATCH", "message": "…" }],
  "possibleDuplicates": []
}
```

Avisos: `NEW_SUPPLIER`, `SUPPLIER_DOCUMENT_LINKED`, `AMOUNT_MISMATCH` (soma das duplicatas ≠ total, não impede salvar), `MISSING_DUE_DATE`, `POSSIBLE_DUPLICATE`, `NOT_AUTHORIZED`.

**Confirmação:** `POST /bills/installments` com `accessKey` e, no lugar de `supplierId`, `newSupplier: { name, document }` quando o fornecedor for `new` ou `matchedByName`. Fornecedor, grupo (com a chave e quem importou, `importedById`) e boletos são gravados na mesma transação.

### Edição, pagamento e exclusão

Pagar, estornar e editar são **por boleto**, com uma exceção: `documentNumber` e `issueDate` são dados da NF e, ao editar um boleto de grupo, são gravados em **todos os boletos do grupo** (enviar `null` limpa). Boleto pago só aceita `PATCH` com esses dois campos — é assim que se completa a NF que chegou depois do pagamento; para mudar o resto, estorne antes com `DELETE /bills/:id/payment`.

```json
POST /bills/:id/payment
{ "paymentDate": "2026-06-18", "paymentMethodId": "payment_method_pix", "bankId": "clx..." }
```

O estorno limpa data, forma, banco, cartão, parcelas, número do cheque e observação.

`DELETE /bills/installments/:groupId` remove a NF inteira e é recusado (409) se algum boleto dela estiver pago. Remover o último boleto de uma NF remove também o grupo.

**Boletos antigos com retenções.** Contas lançadas antes do modelo de boletos podem ter retenções e bruto diferente do líquido. Elas continuam no banco como histórico: os demais campos podem ser editados, mas o valor não (409), e o valor do boleto é o líquido.

### Filtros

`GET /bills?companyId=&projectId=&categoryId=&supplierId=&status=&paymentMethodId=&cardId=&month=aaaa-mm&dateBasis=issue|due|payment`

- `paymentMethodId=none` traz os pagos sem forma informada (lançamentos anteriores ao cadastro de formas)

- `status`: `PENDING`, `PAID` ou `OVERDUE`
- `month` + `dateBasis` escolhe a data usada: `issue` (emissão da NF), `due` (vencimento — é o que a tela de Boletos usa) ou `payment` (pagamento)
- sem `dateBasis`, vale o parâmetro antigo `regime` (`accrual` = emissão, `cash` = pagamento); informar os dois retorna 400

### Resposta

Além dos campos do registro e das relações, cada boleto traz `effectiveStatus` e o resumo da NF a que pertence:

```json
"group": { "id": "clx...", "position": 2, "billCount": 3, "paidCount": 1, "totalAmount": "1000.00" }
```

`group` é `null` para boleto isolado. `position` é a ordem do boleto na NF ("boleto B · 2/3") e é recalculada quando um boleto é removido.

---

## Módulo de faturas antigo (removido)

As rotas `/invoices` (contas a pagar agrupadas de fornecedor, que nunca chegaram à interface) foram removidas pela migração `20261116120000_drop_legacy_invoices`, junto com a tabela `invoices` e `bills.invoiceId`. A migração **aborta sem apagar nada** se ainda houver fatura antiga ou boleto ligado a ela. Boletos usam só as próprias datas e status; a resposta não tem mais `effectiveDueDate`. Não confundir com as [faturas emitidas contra obras](#faturas-emitidas-e-caução-project-billings-retainage-releases-banks), que continuam.

---

## Contas a Receber (`/receivables`)

As NFs de serviço que a própria empresa emite para obras e clientes pagarem. É aqui que moram as **retenções sofridas**: quem sofre retenção é a empresa, como prestadora, quando o tomador paga a NF.

| Método | Rota                          | Descrição                                   |
|--------|-------------------------------|---------------------------------------------|
| POST   | `/receivables`                | Cadastra NF de serviço                      |
| GET    | `/receivables`                | Lista com filtros                           |
| GET    | `/receivables/client-names`   | Tomadores já usados (`?companyId=`)         |
| GET    | `/receivables/summary`        | Totais de uma obra (`?projectId=`)          |
| GET    | `/receivables/:id`            | Detalhe                                     |
| PATCH  | `/receivables/:id`            | Atualiza                                    |
| DELETE | `/receivables/:id`            | Remove (204)                                |
| POST   | `/receivables/:id/receipt`    | Registra recebimento                        |
| DELETE | `/receivables/:id/receipt`    | Estorna recebimento                         |

```json
POST /receivables
{
  "number": "NFS-0101",
  "companyId": "clx...",
  "clientName": "Construtora Vale Verde",
  "projectId": "clx...",
  "competence": "2026-05",
  "issueDate": "2026-05-30",
  "description": "Medição 03 - Loteamento Vale Verde",
  "grossAmount": "48000.00",
  "withholdings": [
    { "type": "INSS", "amount": "5280.00" },
    { "type": "ISS", "amount": "2400.00" }
  ],
  "dueDate": "2026-06-30"
}
```

- `number` é único **por empresa emissora** (409 se repetir na mesma empresa; outra empresa pode usar o mesmo número)
- `clientName` é o tomador (quem paga); `projectId` é **opcional** — há NFs emitidas para clientes sem obra
- `competence` no formato `aaaa-mm`
- retenções: `INSS`, `ISS`, `IRRF`, `PIS_COFINS_CSLL`, no máximo uma de cada tipo, cada uma maior que zero, e a soma **menor que o bruto** (400)
- **o líquido é calculado pelo backend**: `netAmount = grossAmount − Σ retenções`; enviar `netAmount` retorna 400
- a resposta traz `withholdings` e `withholdingTotal`

As retenções sofridas ficam em `receivable_withholdings`. As retenções antigas, lançadas em contas a pagar antes deste modelo, continuam em `tax_withholdings` como histórico; as duas tabelas usam o mesmo enum de tipos.

```json
POST /receivables/:id/receipt
{ "receiptDate": "2026-06-28", "paymentMethodId": "payment_method_transfer", "bankId": "clx..." }
```

O valor esperado no recebimento é o **líquido**, e é ele que entra no fluxo de caixa. NF recebida não pode ser editada; estorne antes.

**Filtros:** `?companyId=&projectId=&clientId=&status=&paymentMethodId=&month=aaaa-mm&dateBasis=competence|issue|receipt`. A tela de Contas a Receber usa `dateBasis=competence`. `GET /receivables/payment-method-totals` soma o líquido por forma com os mesmos filtros.

**Totais da obra:** `GET /receivables/summary?projectId=` devolve `invoiceCount`, `receivedCount`, `grossInvoiced`, `withholdingTotal`, `netInvoiced`, `received` (líquido das NFs recebidas) e `outstanding` (líquido das NFs pendentes) — é o que a tela de detalhe da obra mostra.

---

## Faturas emitidas e caução (`/project-billings`, `/retainage-releases`, `/banks`)

Fatura emitida **pela empresa contra uma obra** — um recebível, ao lado das NFs de serviço. Não tem relação com o módulo antigo `/invoices`, já removido. Na interface, a aba se chama **Faturas**.

```json
{
  "number": "FAT-0101",
  "companyId": "clx...",
  "projectId": "clx...",
  "amount": "10000.00",
  "retainagePercent": "5",
  "dueDate": "2026-06-15"
}
```

- `number` é único por empresa emissora; o mesmo número em outra empresa é aceito
- `amount` > 0, string com até 2 casas
- **caução** (opcional): envie `retainagePercent` (menor que 100, até 2 casas) **ou** `retainageAmount`, nunca os dois. Com percentual, o valor é calculado em centavos, arredondando o meio para cima (`10.10 × 5% = 0.51`); o percentual fica guardado só como referência e é reaplicado se o valor da fatura mudar
- caução maior ou igual ao valor é recusada; `netAmount = amount − retainageAmount` é sempre calculado pela API — enviar `netAmount` retorna 400
- `paymentDate` + [campos da forma](#campos-por-forma) (opcionais) lançam uma fatura antiga já paga; forma sem data é recusada e a data não pode ser futura

Caução **não é imposto**: não entra no relatório de retenções. É valor que a obra devolve depois.

**Status** derivado, comparando com hoje em UTC: `PAID` (com data de pagamento), `OVERDUE` (sem pagamento e vencida), `PENDING`.

| Rota | O que faz |
|---|---|
| `GET /project-billings` | lista; filtros `companyId`, `projectId`, `bankId`, `paymentMethodId`, `status`, `month=aaaa-mm` e `dateBasis=due` (padrão) ou `payment` |
| `GET /project-billings/payment-method-totals` | líquido por forma, com os mesmos filtros |
| `GET /project-billings/summary` | totais com **os mesmos filtros**: `invoiced`, `retainage`, `received` (líquido das pagas), `retainageReleased`, `totalReceived` e `receivedByBank` |
| `GET/PATCH/DELETE /project-billings/:id` | detalhe, edição e exclusão |
| `POST /project-billings/:id/payment` | `{ "paymentDate", "paymentMethodId", ... }` — o pagamento corresponde ao **líquido** |
| `DELETE /project-billings/:id/payment` | estorna, limpando data, forma, banco, cheque e observação |

Fatura paga não aceita mudar valor nem caução (os demais campos podem ser editados) e não pode ser excluída — estorne antes. O `PATCH` não mexe em pagamento.

**Total por banco (`receivedByBank`):** soma pagamentos de fatura e devoluções de caução que respeitam os filtros ativos (empresa, obra, banco e mês — a devolução usa a própria data). Com `status=PENDING` ou `OVERDUE` as devoluções ficam de fora. Para bater com o extrato, use `dateBasis=payment`. A tela de Faturas mostra também o [movimento por banco](#movimento-por-banco--get-reportsbank-totals), que considera todas as formas com banco.

### Devolução de caução

A devolução vem por obra, não por fatura, e cai na conta de uma empresa: `POST /retainage-releases` com `{ "projectId", "companyId", "amount", "returnDate" }` e os [campos da forma](#campos-por-forma). O banco deixa de ser obrigatório quando a forma é Dinheiro.

- saldo = cauções das faturas da obra naquela empresa − devoluções; devolução acima do saldo é recusada
- data não pode ser futura
- `DELETE /retainage-releases/:id` estorna e o valor volta ao saldo
- `GET /retainage-releases?projectId=` devolve `withheld`, `released`, `balance`, o saldo por empresa e o histórico

Excluir fatura, reduzir a caução ou trocar a obra/empresa de uma fatura é recusado se a devolução já registrada ficar maior que a caução retida. Essas operações rodam em transação serializável.

### Bancos

`GET /banks` lista os bancos cadastrados (Itaú 341, Banco do Brasil 001, Santander 033). Eles são criados pela migração `20261007120000_project_billings` e mantidos pelo seed; não há tela de cadastro.

---

## Formas de pagamento e cartões (`/payment-methods`, `/cards`, `/payments`)

Todo pagamento ou recebimento (boletos, NFs de serviço, faturas e devoluções de caução) registra **data e forma**. As oito formas são criadas pela migração `20261130120000_payment_methods` (e mantidas pelo seed) com ids fixos: `payment_method_bank_slip`, `_pix`, `_transfer`, `_credit_card`, `_debit_card`, `_cash`, `_auto_debit` e `_check`. O `type` de cada uma define os campos pedidos e não muda.

| Rota | Quem | O que faz |
|---|---|---|
| `GET /payment-methods?activeOnly=true` | todos | lista na ordem; `activeOnly` esconde as inativas |
| `PATCH /payment-methods/:id` | ADMIN | `{ "name", "isActive" }` — não há criação nem exclusão |
| `GET /cards?companyId=&type=&activeOnly=` | todos | lista com `issuerBank`, `company` e `paymentCount` |
| `POST /cards`, `PATCH /cards/:id`, `DELETE /cards/:id` | ADMIN e OPERATOR | cadastro de cartões |
| `POST /payments/assign-method` | ADMIN | atribui forma a lançamentos antigos (abaixo) |

Forma **inativa** é recusada em pagamento novo, mas continua nos lançamentos que já a usam.

### Campos por forma

| Forma | Banco (`bankId`) | Cartão (`cardId`) | Outros |
|---|---|---|---|
| Boleto, PIX, Transferência | obrigatório | — | |
| Cartão de crédito | — | obrigatório, tipo crédito | `cardInstallments` 1 a 24 (padrão 1), só informativo |
| Cartão de débito | obrigatório | obrigatório, tipo débito | |
| Dinheiro | — | — | |
| Débito automático | obrigatório | — | |
| Cheque | opcional | — | `checkNumber` opcional |

`paymentNote` (até 500 caracteres) vale para todas. Campo obrigatório ausente **e** campo que não se aplica à forma são recusados (400), nunca ignorados. O cartão precisa ser **da mesma empresa** do lançamento e estar ativo.

Cartão e débito automático são só para **pagamentos** (boletos): NFs de serviço, faturas e devoluções de caução aceitam Boleto, PIX, Transferência, Dinheiro e Cheque.

### Cartões

`{ "nickname", "brand": "VISA|MASTERCARD|ELO|AMEX|HIPERCARD|OTHER", "lastFourDigits", "type": "CREDIT|DEBIT", "issuerBankId", "companyId", "isActive" }`. Guarda **só os 4 últimos dígitos** (exatamente 4, validado também por `CHECK` no banco); número completo, validade e CVV não existem no modelo e são recusados como campos desconhecidos. Cartão usado em pagamento não pode ser excluído (desative) nem mudar de tipo ou empresa.

### Totais por forma

`GET /bills/payment-method-totals`, `/receivables/payment-method-totals` e `/project-billings/payment-method-totals` aceitam os mesmos filtros da listagem e devolvem `{ total, count, groups: [{ key, label, type, total, count }] }`. Os grupos somam exatamente a listagem: uma linha por forma, `none` ("Não informada", pagos antes do cadastro de formas) e `pending` ("Em aberto").

### Lançamentos antigos

Pagamentos registrados antes desta funcionalidade ficam com forma nula — nada é inventado. O ADMIN pode atribuir em lote:

```json
POST /payments/assign-method
{ "entity": "bill", "ids": ["..."], "paymentMethodId": "payment_method_transfer", "bankId": "clx..." }
```

`entity` é `bill`, `receivable`, `projectBilling` ou `retainageRelease`; até 500 ids. Só aceita lançamentos pagos e ainda sem forma (409 caso contrário); as regras de campos valem para cada empresa envolvida. A data do pagamento não muda.

---

## Relatórios (`/reports`)

As três rotas aceitam os mesmos parâmetros:

| Parâmetro   | Obrigatório | Valores                                    |
|-------------|-------------|--------------------------------------------|
| `from`      | sim         | `aaaa-mm`                                  |
| `to`        | sim         | `aaaa-mm`                                  |
| `regime`    | não         | `accrual` (padrão) ou `cash`               |
| `companyId` | não         | omitir = **visão consolidada**             |
| `projectId` | não         | filtra por obra                            |

Período máximo de 36 meses. `from` posterior a `to` retorna 400. A resposta traz `consolidated: true` quando nenhuma entidade foi filtrada.

### Qual data cada regime usa

| Lançamento       | Competência (`accrual`)           | Caixa (`cash`)            |
|------------------|-----------------------------------|---------------------------|
| NF de serviço    | mês de **competência** da NF      | data de recebimento       |
| Boleto           | data de **emissão** da NF (sem NF: vencimento) | data de pagamento |
| Fatura (obra)    | vencimento (líquido)              | data de pagamento (líquido) |
| Devolução de caução | data da devolução              | data da devolução         |

Os testes de `report.e2e-spec.ts` provam, mês a mês e nos dois regimes, que os totais do fluxo de caixa são iguais à soma das listagens de Boletos (`dateBasis=issue` / `payment`) e de Contas a Receber (`dateBasis=competence` / `receipt`).

### Fluxo de caixa — `GET /reports/cashflow`

```json
{
  "regime": "accrual",
  "from": "2026-05",
  "to": "2026-09",
  "consolidated": true,
  "months": [
    {
      "month": "2026-05",
      "inflow": "40320.00",
      "inflowGross": "48000.00",
      "inflowWithholdings": "7680.00",
      "outflow": "19130.00",
      "balance": "21190.00",
      "accumulatedBalance": "21190.00"
    }
  ],
  "totals": { "inflow": "...", "inflowGross": "...", "inflowWithholdings": "...", "outflow": "...", "balance": "..." }
}
```

`inflow` é o **líquido** das NFs de serviço; `inflowGross` e `inflowWithholdings` mostram o faturado bruto e as retenções sofridas. `outflow` é o valor dos boletos. O **líquido** das faturas e as devoluções de caução também entram em `inflow` (e em `inflowGross`, sem gerar retenção); o detalhamento fica em `projectBillingInflows`, por mês e no total. Meses sem movimento aparecem zerados, e `accumulatedBalance` acumula desde o início do período consultado.

**Agrupamento por forma:** com `regime=cash&groupBy=paymentMethod`, `byPaymentMethod` traz entradas, saídas e saldo de cada forma no período (`none` para pagamentos sem forma). Em competência o agrupamento é recusado (400), porque o que está em aberto ainda não tem forma; sem `groupBy`, `byPaymentMethod` é `null`.

### Gastos por cartão — `GET /reports/card-spending`

`?from=aaaa-mm&to=aaaa-mm&companyId=&cardId=` — boletos pagos com cartão, agrupados por cartão e por **mês da data de pagamento**: `cards: [{ card, total, count, months: [{ month, total, count, entries }] }]`, com `total` e `count` gerais. Serve para conferir com a fatura do cartão; o ciclo de fechamento do cartão não é modelado.

### Movimento por banco — `GET /reports/bank-totals`

`?from=&to=&companyId=&projectId=` (sem período, considera tudo) — por banco, pela data de pagamento: `receivables`, `projectBillings` e `retainageReleases` somam em `inflow`; boletos pagos com banco (qualquer forma que tenha banco) são `outflow`; `balance` é a diferença.

### Retenções sofridas — `GET /reports/withholdings`

As retenções sofridas nas NFs de serviço — o valor que a contabilidade compensa.

```json
{
  "companies": [
    { "companyId": "clx...", "legalName": "...", "cnpj": "...", "invoiceCount": 2, "total": "7680.00", "byType": [{ "type": "INSS", "amount": "5280.00" }] }
  ],
  "projects": [
    { "projectId": "clx...", "name": "...", "invoiceCount": 2, "total": "7680.00", "byType": [ ... ] }
  ],
  "invoices": [
    { "number": "NFS-0101", "legalName": "...", "projectName": "...", "clientName": "...", "competence": "...", "grossAmount": "48000.00", "withholdingTotal": "7680.00", "netAmount": "40320.00", "amountsByType": { "INSS": "5280.00", "ISS": "2400.00", "IRRF": "0.00", "PIS_COFINS_CSLL": "0.00" } }
  ],
  "totals": { "invoiceCount": 2, "total": "...", "grossAmount": "...", "netAmount": "...", "byType": [ ... ] },
  "legacy": { "bills": [ ... ], "totals": { "billCount": 2, "total": "774.00", "byType": [ ... ] } }
}
```

`legacy` traz, em separado, as retenções antigas lançadas em boletos antes deste modelo. Elas **não entram** em `totals` — não são retenções sofridas — e aparecem na tela num bloco recolhido de histórico, com exportação própria.

### Resultado por obra — `GET /reports/project-results`

```json
{
  "projects": [
    {
      "projectId": "clx...",
      "name": "Pavimentação Rodovia Municipal",
      "revenue": { "invoiceCount": 1, "grossAmount": "65000.00", "withholdingTotal": "4225.00", "netAmount": "60775.00" },
      "received": "60775.00",
      "outstanding": "0.00",
      "cost": { "billCount": 2, "total": "27400.00", "byCategory": [ { "name": "Locação de Equipamentos", "billCount": 1, "total": "15400.00" } ] },
      "result": "33375.00"
    }
  ],
  "administrative": { "billCount": 3, "total": "7100.00", "byCategory": [ ... ] },
  "unassignedRevenue": { "revenue": { ... }, "received": "...", "outstanding": "..." },
  "totals": { "revenue": { ... }, "received": "...", "outstanding": "...", "projectCost": "...", "administrativeCost": "...", "cost": "...", "result": "..." }
}
```

- **receita**: NFs de serviço da obra no período (bruto, retenções e líquido) e faturas da obra pelo valor **cheio** — a caução é receita da obra, só recebida depois
- **recebido**: líquido das NFs recebidas e das faturas pagas **dentro do período**, mais as devoluções de caução do período
- **caução**: cada obra traz `retainage` (`withheld` no período, `released` no período e `balance`, o saldo ainda não devolvido até o fim do período) — quanto do resultado ainda não virou dinheiro; o consolidado fica em `retainageTotals`
- **custo**: boletos lançados na obra no período, com quebra por categoria; boletos antigos com retenções entram pelo valor bruto
- **resultado** = recebido − custo
- `administrative` agrupa os boletos sem obra: ficam fora do resultado das obras, mas somam no consolidado; `unassignedRevenue` faz o mesmo com as NFs sem obra
- consolidado: `totals.result` = recebido total − (custo das obras + despesas administrativas)
