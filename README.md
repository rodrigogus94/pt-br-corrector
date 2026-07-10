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
- Em erros de ortografia, o botão de descartar chama-se **"Adicionar ao
  dicionário"**: a palavra fica salva (via `chrome.storage.sync`) e nunca
  mais gera aviso, em nenhum site. Em sugestões de estilo/gramática, o botão
  é **"Ignorar"** e vale para aquele tipo de sugestão sempre que aparecer.
  As palavras do dicionário podem ser vistas e removidas no popup da
  extensão, em "Meu dicionário".
- Os balões e painéis se reposicionam automaticamente para nunca saírem da
  tela: se não houver espaço embaixo, eles abrem para cima.
- Em campos `contenteditable`, os erros também aparecem sublinhados
  diretamente no texto (vermelho ondulado = ortografia, azul-esverdeado
  ondulado = estilo/gramática).

### Melhoria de texto com IA
- Selecione um trecho de texto (mínimo ~8 caracteres) em qualquer campo
  editável.
- Um botão **"Melhorar com IA"** aparece perto da seleção.
- Ao clicar, o trecho selecionado é reescrito automaticamente, com mais
  clareza e fluidez, mantendo o significado original.
- Esse recurso é opcional e requer que você configure sua própria chave de
  API (Anthropic ou OpenAI) nas configurações da extensão.

### Configurações
Clique no ícone da extensão na barra do Chrome para:
- Ligar/desligar a correção;
- Trocar entre `pt-BR` e `pt-PT`;
- Ver, remover ou limpar as palavras do seu dicionário pessoal;
- Configurar a chave de API para a melhoria de texto com IA;
- Ajustar o endpoint de verificação ortográfica (ex.: um servidor próprio).

### Aviso de atualização
Como a extensão é instalada em modo desenvolvedor, o Chrome não a atualiza
sozinho. A cada ~12h (e ao abrir o navegador), a extensão compara sua versão
instalada com o `manifest.json` do repositório no GitHub. Se houver uma
versão mais nova, aparece um selo no ícone da extensão e um aviso no popup
com um link para o repositório — a atualização em si continua manual
(`git pull` na pasta + "Recarregar" em `chrome://extensions`).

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

## Estrutura do projeto

```
pt-br-corrector/
├── manifest.json           # Configuração da extensão (Manifest V3)
├── background.js           # Service worker: chamadas de verificação e IA
├── content.js               # Detecta campos, sublinhados, balões e IA
├── content.css              # Estilos do selo, painéis, balões e sublinhados
├── popup.html/.css/.js        # Tela de configurações
├── icons/                    # Ícones da extensão
├── LICENSE                   # Licença MIT
├── THIRD-PARTY-NOTICES.md    # Créditos e avisos sobre serviços de terceiros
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
- Histórico de melhorias feitas com IA, para desfazer facilmente.
- Suporte ao Google Docs/Slides/Sheets não está no roteiro: esses editores
  renderizam o texto em `<canvas>`/SVG em vez de DOM editável comum, o que
  exige uma integração muito mais complexa (via árvore de acessibilidade) e
  frágil a cada atualização do Google.
