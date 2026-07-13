# Avisos de terceiros

Este projeto (código-fonte de `manifest.json`, `background.js`, `content.js`,
`content.css`, `popup.html`, `popup.css`, `popup.js`) foi escrito
integralmente para este repositório e está sob a licença MIT (ver
`LICENSE`).

## Ícones

Os ícones em `icons/` foram gerados programaticamente (não são artes
prontas baixadas de terceiros). O texto neles foi renderizado usando a
fonte **Bricolage Grotesque**, apenas como referência tipográfica para
desenhar o glifo — a fonte em si **não é distribuída** neste repositório,
apenas o resultado (arquivos `.png`).

- Fonte: Bricolage Grotesque
- Copyright: 2022 The Bricolage Grotesque Project Authors
  (https://github.com/ateliertriay/bricolage)
- Licença: SIL Open Font License, Version 1.1 (https://openfontlicense.org)

A OFL permite o uso da fonte para renderizar texto em imagens livremente;
nenhuma atribuição é exigida no produto final, mas ela é dada aqui por
transparência.

## Serviços de terceiros usados em tempo de execução

Esta extensão, por padrão, envia o texto digitado para um serviço gratuito
de verificação ortográfica/gramatical de terceiros (endpoint configurável
em "Configurações avançadas" no popup) para gerar as sugestões de correção.

Opcionalmente, se você configurar uma chave de API própria, o recurso de
"Melhorar com IA" envia o texto selecionado para a API da Anthropic ou da
OpenAI (conforme sua escolha).

Se você configurar o suporte ao Google Docs (opcional, exige criar sua
própria credencial no Google Cloud Console), a extensão passa a se
comunicar diretamente com a **API oficial do Google Docs**, autenticada
via OAuth com a sua conta Google, para ler e editar o conteúdo do
documento ativo quando você clicar em "Ativar Corretor PT-BR". Nenhum
outro documento é acessado além do que está aberto na aba ativa.

Este projeto **não é afiliado, endossado ou patrocinado** por nenhum desses
provedores. As chaves de API, quando configuradas, são fornecidas e geridas
pelo próprio usuário e ficam salvas apenas localmente no navegador
(`chrome.storage.sync`); este repositório não coleta, armazena ou
transmite essas chaves para nenhum servidor próprio.

Cada serviço de terceiro tem seus próprios termos de uso e política de
privacidade, aos quais o uso desta extensão está sujeito — vale revisá-los
antes de um uso intenso ou comercial.
