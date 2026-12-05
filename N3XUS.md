# N3XUS Design (fork do doop)

Instância da N3XUS do [doop](https://github.com/doop-design/doop) (AGPL-3.0). Este fork existe para
cumprir a AGPL (o código da versão que roda em https://design.n3xus.dev fica aqui) e para guardar a marca.

## O que muda em relação ao upstream (branch `n3xus`)

- Marca: símbolo N3XUS em `src/components/Logo.tsx`, wordmark "N3XUS Design", favicons e `public/og.jpg`.
- `index.html`: pt-BR, título/descrição e prévia de link (Open Graph/Twitter) de design.n3xus.dev.
- Textos da interface (`src/lib/i18n/en` e `pt-BR`): "Doop" vira "N3XUS Design" (e "Agente N3XUS");
  menções a apps externos do upstream (Doop Desktop) ficam como estão.
- Agente padrão chama "N3XUS" (`@doop` continua funcionando como apelido).
- E-mails: pt-BR e HTML no padrão visual N3XUS (`server/n3xMail.ts`, `server/n3xMailLayout.ts`).
- Só convidados: com `SIGNUP_EMAIL_DOMAINS`, um convite de workspace pendente libera o cadastro de
  e-mails de fora do domínio (`assertSignupDomainAllowed` em `server/auth.ts`).

## Atualizar a partir do upstream

```bash
git fetch upstream && git rebase upstream/main   # resolver conflitos nos arquivos acima
```

Testes do upstream que conferem textos em inglês/"Doop" podem falhar neste fork: é esperado.
