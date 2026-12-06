# Clareza

Clareza é um app em desenvolvimento para acompanhar gastos, cartões, parcelas e metas no Android e no iPhone.

**[Abrir a demonstração no navegador](https://davidwbs.github.io/clareza/)**. Selecione **Explorar demonstração** para usar os dados fictícios. A prévia guarda alterações apenas no navegador. Use o app nativo com um Supabase configurado para testar conta real e sincronização entre aparelhos.

## Funcionalidades

Você pode criar uma conta com nome de usuário, e-mail e senha. Também pode entrar por código de e-mail ou com o Google. O histórico fica disponível em outros aparelhos depois da sincronização. Depois do primeiro acesso, o app também aceita gastos sem internet e guarda as alterações neste aparelho até poder enviá-las.

O painel inclui períodos diário, semanal, mensal e anual. Toque no gráfico de área para ver o detalhamento em barras e comparar com o período anterior. Toque no gráfico em rosca para consultar valores, porcentagens e lançamentos por categoria. A preferência pelo modo claro ou escuro fica salva no aparelho.

O calendário mostra os lançamentos por dia e a carteira agrupa gastos por cartões ou outros meios de pagamento cadastrados manualmente. A foto de perfil fica no aparelho. O app armazena apenas os dados descritivos dos meios de pagamento exibidos na interface, sem número de cartão, validade ou código de segurança.

O formulário de gasto oferece Pix, transferência, dinheiro, boleto, carteira digital, crédito e débito. Para vincular o gasto a um cartão específico, abra esse cartão na Carteira e use **Registrar gasto neste meio**. Cadastre qualquer cartão pela Carteira. A cor sugerida é editável e se inspira nas referências dos emissores. [Nubank](https://nubank.com.br/ultravioleta/cartao-black) · [Inter](https://blog.inter.co/rastrear-cartao-inter/) · [XP](https://www.xpi.com.br/produtos/cartao-de-credito/) · [Mercado Pago](https://www.mercadopago.com.br/blog/cartoes-mercado-pago) · [Itaú](https://www.itau.com.br/cartoes) · [C6 Bank](https://www.c6bank.com.br/blog/como-escolher-a-cor-do-meu-cartao-do-c6-bank)

Na tela inicial, deslize o próprio cartão de total para alternar entre a visão geral e os cartões cadastrados. O contador abaixo do total indica a posição. Cadastre crédito e débito com o mesmo nome na Carteira para ver as duas modalidades juntas. Os gráficos e o histórico acompanham a seleção.

Abra o menu lateral para acompanhar empréstimos e compras em parcelas. Cada cadastro reúne o progresso, o total, o valor pago, o saldo, as pendências do mês e o próximo vencimento em um cartão. Toque no cartão para abrir o cronograma e marcar ou desmarcar os pagamentos. O cadastro usa o total a pagar, o valor mensal, o número de parcelas e o primeiro vencimento. A última parcela cobre a diferença quando os valores informados não são todos iguais.

Em **Configurações**, escolha o prazo dos lembretes locais de vencimento, consulte a última sincronização ou exporte gastos em CSV por período. Os lembretes dependem da permissão de notificações e são reorganizados neste aparelho à medida que você marca parcelas, sincroniza ou reabre o app. O navegador simula os lembretes na prévia. [Notificações locais no Expo](https://docs.expo.dev/versions/v56.0.0/sdk/notifications/)

Deslize na área principal para alternar entre Início, Calendário, Carteira e Metas. O carrossel mantém seu gesto no próprio cartão. Abra **Calculadora** no menu lateral para operar em reais ou informar um saldo inicial e descontar valores durante a sessão. O saldo é preenchido manualmente.

## Estrutura do projeto

| Local | Conteúdo |
| --- | --- |
| `App.tsx` | Entrada do app, sessão, tema e inicialização do armazenamento |
| `src/` | Painel, telas, regras financeiras e integração com o Supabase |
| `supabase/` | Migrações em ordem de aplicação e template do e-mail de confirmação |
| `tests/` | Testes automatizados de regras, sincronização, banco e proteções |
| `assets/` | Marca, fontes e recursos visuais |
| `preview/` | Código e dependências da demonstração local |
| `docs/` | Página gerada para o GitHub Pages |

Para atualizar a demonstração após alterar o código, execute:

```bash
npm ci --prefix preview --ignore-scripts
npm run build --prefix preview
```

Abra `docs/index.html` para verificar o resultado no navegador.

## Rodar no celular

Você precisa de Node.js 22.18 ou mais recente, npm e um projeto Supabase. Gere uma build de desenvolvimento ou uma build nativa do Expo SDK 56 com o SQLCipher configurado em `app.json`. O Expo Go não inclui esse módulo de criptografia. A prévia HTML continua disponível para conferir os fluxos localmente.

1. Instale as dependências com `npm ci`.
2. No SQL Editor do projeto Supabase, execute em ordem as migrações ainda pendentes em `supabase/migrations`. As migrações `202612050005_validate_financial_payloads.sql` e `202612050006_paginate_finance_snapshot.sql` são obrigatórias para a build atual. Em um projeto vinculado pela CLI, use `supabase db push` primeiro em homologação.
3. Em **Authentication → Email Templates**, copie o HTML de `supabase/templates/code.html` para **Magic Link** e **Confirm signup**. Habilite o provedor de e-mail, a confirmação de cadastro e os códigos de seis dígitos. Para enviar códigos a usuários fora da equipe do projeto, configure um serviço SMTP próprio para o Supabase. [Login por código](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [SMTP no Supabase](https://supabase.com/docs/guides/auth/auth-smtp)
4. Copie `.env.example` para `.env.local`. Preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` com a origem HTTPS do projeto e a chave `sb_publishable_…`. Campos `EXPO_PUBLIC_*` entram no bundle. Mantenha chaves administrativas e segredos OAuth no serviço de autenticação.
5. Para ativar o Google, cadastre no Google Cloud um cliente OAuth do tipo **Web application** com a URL de callback mostrada no provedor Google do Supabase. Informe o ID e o segredo desse cliente no provedor **Google** do Supabase. Em **Authentication → URL Configuration**, adicione `app.clareza.gastos://auth/callback` à lista de URLs de redirecionamento. Gere uma build de desenvolvimento ou uma build nativa com o scheme configurado para testar esse fluxo. [Google no Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [OAuth no Expo](https://docs.expo.dev/guides/authentication/)
6. Gere e instale a build nativa de desenvolvimento. Abra o Metro com `npm start` e conecte o aparelho à build instalada. Entre na mesma conta em outro aparelho para testar a recuperação do histórico.

O arquivo de prévia HTML tem dados fictícios e uma conta de demonstração local. Para criar uma conta interna de teste no app conectado, use **Authentication → Users** no seu projeto Supabase e defina uma senha própria.

## Antes de publicar

- Valide a atualização em Android e iOS com uma cópia de dados legados, incluindo alterações offline ainda pendentes. A migração do cache mantém a cópia anterior até concluir a transação no banco criptografado. Teste o retorno de OAuth, a revogação de sessão e os avisos de permissão em aparelhos reais. [Armazenamento com SQLCipher](https://docs.expo.dev/versions/v56.0.0/sdk/sqlite/)
- Confira os controles do Supabase de produção, incluindo privilégios, confirmação de e-mail, abuso de autenticação, limites de requisição, SMTP e HTTPS. Valide os modos de autenticação quando habilitar proteções adicionais. [Checklist de segurança do Supabase](https://supabase.com/docs/guides/security/production-checklist)
- Valide uma restauração de backup em homologação, acompanhe erros e disponibilidade e teste a capacidade de sincronização com volume representativo. Restrinja o acesso às credenciais de publicação e distribua builds assinadas por canais oficiais. [Backups do Supabase](https://supabase.com/docs/guides/platform/backups) · [Assinatura do app no Expo](https://docs.expo.dev/app-signing/security/)

## Verificar

```bash
npm run typecheck
npm test
npx expo export --platform android --platform ios
```

Os testes cobrem centavos, calendário e comparativos, metas, fila de sincronização e conflitos. A suíte também executa a migração em PostgreSQL via PGlite, com identidades de teste no lugar do serviço de autenticação do Supabase.

Para conferir a integração com o ambiente configurado, entre com o mesmo e-mail em dois aparelhos. Registre um gasto com a rede desligada, feche e reabra o app, religue a rede e confira se o lançamento aparece uma vez no outro aparelho. Edite o mesmo gasto nos dois aparelhos antes de religar a rede e confira a tela de resolução de conflito. Saia da conta em um deles, entre de novo e confira a recuperação do histórico. Por fim, entre com outro e-mail e confirme que o histórico é independente.
