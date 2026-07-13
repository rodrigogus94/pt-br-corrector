# Corretor PT-BR — Ortografia, Estilo e Melhoria com IA

Extensão para o Google Chrome que revisa ortografia e gramática, sugere
melhorias de estilo em português do Brasil enquanto você digita em qualquer
site (`<textarea>`, `<input>` de texto e áreas `contenteditable`, como
Gmail, redes sociais, editores online etc.), e permite melhorar qualquer
trecho selecionado com um clique usando IA.

## Como instalar (modo desenvolvedor)

1. Baixe e descompacte esta pasta em qualquer lugar do seu computador.
2. Abra o Chrome e vá em `chrome://extensions`.
3. Ative o **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e selecione a pasta
   `pt-br-corrector`.
5. Pronto — o ícone da extensão aparece na barra de ferramentas.

## Como usar

### Correção ortográfica e de estilo
- Clique em qualquer campo de texto em uma página e comece a digitar.
- Depois de uma pausa curta, um **selo numerado** aparece no canto do
  campo, mostrando quantas sugestões foram encontradas.
- **Clique diretamente na palavra sublinhada** (em campos `contenteditable`)
  ou no ponto do texto dentro de um `input`/`textarea` para abrir na hora
  o balão de sugestão daquele erro específico.
- Clique no selo para abrir o painel completo, com a explicação de cada
  problema e botões de correção — um clique aplica a sugestão.
- Cada sugestão tem também um botão **"Ignorar"**, que remove aquele tipo
  de aviso da página atual.
- Os balões e painéis se reposicionam automaticamente para nunca saírem da
  tela: se não houver espaço embaixo, eles abrem para cima.
- Em campos `contenteditable`, os erros também aparecem sublinhados
  diretamente no texto (vermelho ondulado = ortografia, azul-esverdeado
  ondulado = estilo/gramática).

### Dicionário pessoal
- Em qualquer sugestão de ortografia, clique em **"+ Dicionário"** para que
  aquela palavra específica nunca mais seja sinalizada como erro (em
  nenhum site).
- Gerencie a lista completa — adicionar ou remover palavras manualmente —
  no popup da extensão, em "Meu dicionário".
- O dicionário fica salvo localmente no navegador (`chrome.storage.local`)
  e não sincroniza entre computadores diferentes.

### Google Docs, Planilhas, Apresentações (e qualquer lugar sem suporte direto)

Existem duas formas de usar a extensão com o Google Docs — uma simples
(recomendada) e uma avançada (opcional).

#### Opção simples: bloco de notas (sem nenhuma configuração)

No popup da extensão, clique em **"📝 Abrir bloco de notas"**. É uma
página com um campo de texto grande, com toda a correção normal da
extensão (sublinhado, clique pra corrigir, dicionário, melhoria com IA
etc.) já funcionando nela. O fluxo é:

1. No Google Docs, selecione o texto e copie (`Ctrl+A`/`Ctrl+C`, ou só um
   trecho).
2. Cole no bloco de notas (`Ctrl+V`) e corrija normalmente.
3. Clique em **"Copiar texto corrigido"** e cole de volta (`Ctrl+V`) no
   documento, substituindo o texto selecionado.

Funciona sem nenhuma configuração adicional, para o Docs, Planilhas,
Apresentações ou qualquer outro editor baseado em `canvas` que a extensão
não consiga ler diretamente. A única desvantagem é o passo manual de
copiar e colar de volta.

#### Opção avançada: integração direta via API (opcional)

Se você quiser aplicar as correções direto no documento, sem copiar e
colar, dá pra configurar uma integração mais profunda — só que ela exige
criar uma credencial própria no Google Cloud Console (não é trivial, veja
o aviso abaixo).

O Google Docs desenha o texto num `<canvas>`, então a técnica usada no
resto da extensão (ler o HTML da página) não funciona lá — veja a seção
["Sobre o Google Docs"](#sobre-o-google-docs-planilhas-e-apresentações)
mais abaixo para o motivo técnico completo. Por isso, essa integração usa
uma abordagem diferente: fala diretamente com a **API oficial do Google
Docs**, autenticando com sua conta Google, e mostra um painel lateral (em
vez do sublinhado inline usado no resto da web).

> **Antes de usar, é necessário configurar uma credencial OAuth própria —
> veja ["Configurando o acesso ao Google Docs"](#configurando-o-acesso-ao-google-docs-uma-vez-só).
> Esse processo tem vários passos no Google Cloud Console e é fácil
> errar algum detalhe (ID da extensão, escopo, usuário de teste). Se você
> só quer algo que funcione sem complicação, use o bloco de notas acima
> em vez disso.**

Depois de configurado:
1. Abra qualquer documento em `docs.google.com/document/...`.
2. Clique no botão **"✓ Ativar Corretor PT-BR neste documento"** no canto
   superior direito.
3. Autorize o acesso com sua conta Google (só aparece na primeira vez).
4. Um painel lateral mostra as sugestões encontradas, com botões pra
   aplicar a correção ou ignorar.
5. Use o botão **↻** no topo do painel para verificar novamente depois de
   editar o texto (a verificação não é ao vivo aqui — é sob demanda).

**Limitações desta primeira versão do suporte ao Docs:**
- Só analisa parágrafos do corpo principal do documento — tabelas,
  cabeçalhos, rodapés e notas de rodapé ainda não são lidos.
- Não é em tempo real: verifique com o botão ↻ sempre que quiser
  atualizar a lista.
- Depois de aplicar uma correção, a extensão busca o documento inteiro de
  novo (pra manter os índices de posição corretos) — em documentos muito
  longos isso pode levar alguns segundos.
- Assim como qualquer uso da API do Google, está sujeito aos limites de
  cota do Google Cloud (bem generosos para uso pessoal).

## Configurando o acesso ao Google Docs (uma vez só)

Esse passo só é necessário se você quiser usar o recurso do Google Docs.
O resto da extensão funciona normalmente sem ele.

> A extensão usa o fluxo OAuth 2.0 padrão (`chrome.identity.launchWebAuthFlow`)
> em vez da API `chrome.identity.getAuthToken`, porque esta última só
> funciona no Google Chrome oficial — em qualquer outro navegador baseado
> em Chromium (Edge, Brave, Opera, Vivaldi...) ela falha com o erro
> `Function unsupported`. Por isso o tipo de credencial abaixo é
> **"Aplicativo da Web"**, não "Extensão do Chrome".

1. Acesse o [Google Cloud Console](https://console.cloud.google.com/) e
   crie um novo projeto (gratuito).
2. Em **"APIs e serviços" → "Biblioteca"**, ative a **Google Docs API**.
3. Em **"APIs e serviços" → "Tela de permissão OAuth"**:
   - Tipo de usuário: **Externo**.
   - Preencha nome do app e e-mail de contato (só você vai usar, não
     precisa ser nada elaborado).
   - Em "Escopos", adicione `https://www.googleapis.com/auth/documents`.
   - Em "Usuários de teste", adicione seu próprio e-mail do Google (e de
     quem mais for usar). Mantendo o app em modo **"Teste"**, o Google
     não exige processo de verificação — funciona direto para até 100
     usuários de teste.
4. Em **"APIs e serviços" → "Credenciais" → "Criar credenciais" → "ID do
   cliente OAuth"**:
   - Tipo de aplicativo: **Aplicativo da Web**.
   - Em **"URIs de redirecionamento autorizados"**, adicione a URI que
     aparece no campo "Client ID" das configurações da extensão (popup →
     "Google Docs (OAuth)"). Ela tem o formato
     `https://<ID_DA_EXTENSÃO>.chromiumapp.org/` — o ID é o mesmo definido
     pelo campo `"key"` do `manifest.json` deste projeto, então não muda
     mesmo se você mover a pasta ou recarregar a extensão.
5. Copie o **Client ID** e o **Client Secret** gerados.
6. Abra o popup da extensão → **"Google Docs (OAuth)"** → cole o Client ID
   e o Client Secret nos campos correspondentes. Não é preciso editar o
   `manifest.json`.
7. Pronto — abra um Google Docs e clique em "Ativar Corretor PT-BR". Na
   primeira vez o Google vai pedir autorização; nas próximas, a extensão
   renova o acesso sozinha (usando o refresh token) sem pedir de novo.

Se algum dia quiser trocar de conta Google ou revogar o acesso, use o
botão **"Desconectar conta do Google"** nas mesmas configurações.

### Melhoria de texto com IA
- Selecione um trecho de texto (mínimo ~8 caracteres) em qualquer campo
  editável.
- Um botão **"✨ Melhorar com IA"** aparece perto da seleção.
- Ao clicar, o trecho selecionado é reescrito automaticamente, com mais
  clareza e fluidez, mantendo o significado original.
- Esse recurso é opcional e requer que você configure sua própria chave de
  API (Anthropic ou OpenAI) nas configurações da extensão.

### Configurações
Clique no ícone da extensão na barra do Chrome para:
- Ligar/desligar a correção;
- Trocar entre `pt-BR` e `pt-PT`;
- Configurar a chave de API para a melhoria de texto com IA;
- Ajustar o endpoint de verificação ortográfica (ex.: um servidor próprio).

## Limitações importantes

- A correção ortográfica usa, por padrão, um **serviço de verificação
  gratuito** com limite de requisições por minuto. Para uso intenso ou
  profissional, você pode configurar uma chave de API própria ou apontar
  para um servidor próprio nas configurações avançadas do popup.
- O recurso de melhoria com IA **não funciona sem uma chave de API**
  própria (Anthropic ou OpenAI), configurada no popup da extensão. Essa
  chave fica salva apenas no seu navegador e é usada diretamente nas
  chamadas à API — a extensão não a envia para nenhum outro lugar.
- O sublinhado inline usa a **CSS Custom Highlight API**, disponível no
  Chrome 105+. Em campos `<textarea>`/`<input>` nativos o navegador não
  permite sublinhar trechos específicos, então ali a extensão mostra o
  selo com a contagem e o painel de sugestões (a correção funciona
  normalmente).
- Sites com editores muito customizados (ex.: alguns editores baseados em
  `<canvas>` ou frameworks que reescrevem o DOM agressivamente) podem não
  ser totalmente compatíveis.
- O texto digitado é enviado ao serviço de verificação e, quando usado, ao
  provedor de IA configurado — não use em campos com informações sensíveis
  se preferir manter tudo local.

### Sobre o Google Docs, Planilhas e Apresentações

O **Gmail**, o **Google Keep** e os campos de texto do **Google Forms**
funcionam com a técnica normal da extensão (leitura de HTML), porque usam
elementos padrão (`contenteditable` ou `<textarea>`).

O **Google Docs** já é suportado de duas formas (veja a seção ["Google
Docs, Planilhas, Apresentações"](#google-docs-planilhas-apresentações-e-qualquer-lugar-sem-suporte-direto)
acima): o bloco de notas (copiar/colar, sem configuração) ou, opcionalmente,
a integração via API oficial com painel lateral.

O **Google Planilhas** e o **Google Apresentações** ainda não têm uma
integração dedicada via API — mas já funcionam pelo **bloco de notas**
(copiar o texto, corrigir, colar de volta), do mesmo jeito que o Docs.
tudo dentro de um `<canvas>` (como se fosse um desenho), então não existe
um texto "de verdade" no HTML da página para a extensão ler ou sublinhar
diretamente (é a mesma razão pela qual o corretor ortográfico nativo do
Chrome também não funciona dentro deles). A saída que encontramos para o
Docs foi contornar esse problema completamente: em vez de tentar ler a
tela, a extensão fala direto com a API do Google Docs, que devolve o
texto e permite editar o documento sem nunca precisar entender o que está
desenhado no canvas. O mesmo caminho existe para o Sheets e o Slides
(cada um com sua própria API do Google), mas ainda não foi implementado
aqui.

## Atualizando a extensão

Como esta extensão é carregada em "Modo do desenvolvedor" (não vem da
Chrome Web Store), **não é preciso desinstalar a versão anterior** para
atualizar. Basta:

1. Baixar/copiar os arquivos novos por cima da mesma pasta que você já
   carregou no Chrome (sobrescrevendo os arquivos antigos).
2. Ir em `chrome://extensions`.
3. Clicar no ícone de **recarregar (↻)** no card da extensão.

Pronto — a nova versão entra em vigor na hora, sem perder configurações
(elas ficam salvas por perfil do Chrome, não na pasta de arquivos).

### Aviso de nova versão disponível

A extensão pode checar periodicamente se existe uma versão mais nova
publicada nas *Releases* do seu repositório no GitHub:

1. No popup da extensão, abra "Atualizações" e informe o repositório no
   formato `usuario/repositorio`.
2. A extensão verifica automaticamente a cada ~12 horas (e também ao
   reiniciar o navegador). Você também pode clicar em "Verificar
   atualizações agora" a qualquer momento.
3. Quando houver uma versão mais nova, um pontinho aparece sobre o ícone
   da extensão na barra do Chrome, e o popup mostra um aviso com link
   direto para a Release no GitHub.

Importante: isso é só um **aviso** — o Chrome não atualiza sozinho uma
extensão carregada via "Modo do desenvolvedor". Ao ver o aviso, baixe os
arquivos da nova versão e siga os 3 passos acima ("recarregar"). Uma
atualização de verdade *silenciosa e automática*, sem nenhuma ação sua,
só é possível publicando a extensão na Chrome Web Store (mesmo que como
"não listada"/privada) — nesse caso o Chrome cuida de tudo sozinho. Isso
está fora do escopo deste projeto por enquanto, mas é o caminho natural
se um dia você quiser distribuir a extensão sem depender de "carregar sem
compactação".

## Estrutura do projeto

```
pt-br-corrector/
├── manifest.json           # Configuração da extensão (Manifest V3)
├── background.js           # Service worker: verificação, IA, OAuth e API do Docs
├── content.js               # Detecta campos, sublinhados, balões e IA (web geral)
├── content.css              # Estilos do selo, painéis, balões e sublinhados
├── docs-integration.js       # Painel de correção dentro do Google Docs (via API)
├── docs-integration.css      # Estilos do painel do Google Docs
├── scratchpad.html/.js        # Bloco de notas (copiar/colar, sem configuração)
├── popup.html/.css/.js        # Tela de configurações
├── icons/                    # Ícones da extensão
├── LICENSE                   # Licença MIT
├── THIRD-PARTY-NOTICES.md    # Créditos e avisos sobre serviços de terceiros
├── CHANGELOG.md               # Histórico de versões
└── .gitignore                 # Arquivos ignorados pelo Git
```

## Aviso de não afiliação

Esta extensão pode se comunicar com serviços de terceiros (um serviço
gratuito de verificação ortográfica por padrão, e opcionalmente as APIs da
Anthropic ou da OpenAI, se você configurar uma chave própria). O projeto
**não é afiliado, endossado ou patrocinado** por nenhum desses provedores.
Detalhes completos em [`THIRD-PARTY-NOTICES.md`](./THIRD-PARTY-NOTICES.md).

## Licença

Distribuído sob a licença MIT — veja [`LICENSE`](./LICENSE) para o texto
completo. Isso significa que qualquer pessoa pode usar, copiar, modificar e
redistribuir este código, inclusive para fins comerciais, desde que
mantenha o aviso de copyright original.

## Possíveis melhorias futuras

- Atalho de teclado para abrir o painel ou disparar a melhoria com IA;
- Cache local para reduzir chamadas repetidas em textos já revisados;
- Suporte a dicionário pessoal (palavras a ignorar sempre, mesmo após
  recarregar a página);
- Histórico de melhorias feitas com IA, para desfazer facilmente.
