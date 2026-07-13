# Changelog

Todas as mudanças notáveis deste projeto são documentadas aqui.
O formato segue livremente o [Keep a Changelog](https://keepachangelog.com/pt-BR/),
e as versões seguem [SemVer](https://semver.org/lang/pt-BR/) (MAJOR.MINOR.PATCH).

## [1.2.2]

### Corrigido
- Autenticação do Google Docs falhava com `Function unsupported` em
  navegadores Chromium que não são o Google Chrome (Edge, Brave, Opera,
  Vivaldi...), porque dependia de `chrome.identity.getAuthToken`. Trocado
  por um fluxo OAuth 2.0 padrão com PKCE (`chrome.identity.launchWebAuthFlow`)
  e refresh token, que funciona em qualquer navegador Chromium. Isso muda
  o tipo de credencial necessário no Google Cloud Console de "Extensão do
  Chrome" para "Aplicativo da Web", e o Client ID/Secret agora são
  configurados no popup da extensão em vez do `manifest.json` — veja o
  README atualizado.

## [1.2.1]

### Adicionado
- Bloco de notas (`scratchpad.html`): forma simples de usar a correção em
  Google Docs, Planilhas, Apresentações ou qualquer editor não suportado
  diretamente, via copiar/colar, sem precisar configurar OAuth/Google
  Cloud. Acessível pelo popup.

## [1.2.0]

### Adicionado
- Suporte ao Google Docs via API oficial (OAuth + Google Docs API), com
  painel lateral próprio (`docs-integration.js`/`.css`), já que o Docs
  renderiza o texto em `<canvas>` e não permite a técnica usada no resto
  da extensão.
- `manifest.json` agora tem uma `key` fixa, garantindo que o ID da
  extensão não mude entre recarregamentos — necessário para a
  autenticação OAuth funcionar de forma estável.
- Documentação passo a passo no README para configurar a credencial OAuth
  no Google Cloud Console.

## [1.1.0]

### Adicionado
- Dicionário pessoal: botão "+ Dicionário" nas sugestões de ortografia, e
  tela de gerenciamento (adicionar/remover palavras) no popup.
- Checagem de novas versões via GitHub Releases, com aviso no ícone da
  extensão e banner no popup.
- `LICENSE` (MIT) e `THIRD-PARTY-NOTICES.md`.

### Corrigido
- O selo indicador de sugestões não fica mais sobreposto ao texto dentro
  do campo — passou a ficar encostado na quina externa do campo.

## [1.0.0]

### Adicionado
- Verificação ortográfica e de estilo em tempo real em `input`, `textarea`
  e campos `contenteditable`.
- Clique direto na palavra sublinhada para corrigir, com balão de
  sugestão que se reposiciona para não sair da tela.
- Botão "Ignorar" por sugestão.
- Melhoria de texto com IA (Anthropic ou OpenAI) para trechos selecionados.
- Popup de configurações.
