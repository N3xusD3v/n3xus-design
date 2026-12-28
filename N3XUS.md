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
- Porta de entrada no login (padrão da porta do Together): cena do estúdio em laço atrás do card e, depois do
  login por senha, a passagem pelo quadro de vidro (`src/components/Porta.tsx`, `src/lib/porta.ts` segura o App
  na tela de login até a passagem acabar). Fotos e vídeos em `public/porta` (Higgsfield; AV1 + H.264). Só a
  foto com "reduzir movimento", Save-Data ou cores forçadas; botão de pausar a cena.
- Trilha da porta (`src/components/Trilha.tsx`, padrão do Together): "Bossa.exe" de TH.ONE (N3XUS Audio) a 30%
  por um ganho do Web Audio (no iPhone o `volume` não muda), começa sozinha ou no primeiro toque, botão de
  pausar e some em 2,5 s na passagem. Arquivos `public/porta/bossa.webm|m4a` e `capa.avif|jpg`.
- Captura de site por link (`server/importer.ts`, `server/website.ts`): página que respondeu mas não para de
  carregar é aproveitada, CSS que o site só entrega ao navegador é reaproveitado ou pulado com aviso, e quando a
  cópia sai bem mais pobre que o site vai junto uma foto da página real. Desafio de robô (Cloudflare) continua
  sendo recusa: o caminho é a extensão `chrome-extension/`, que captura no navegador de quem pediu.

## Atualizar a partir do upstream

```bash
git fetch upstream && git rebase upstream/main   # resolver conflitos nos arquivos acima
```

Testes do upstream que conferem textos em inglês/"Doop" podem falhar neste fork: é esperado.
