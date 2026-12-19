# Candy Off

Este README também está disponível em [inglês](README.md).

Extensão para o Google Chrome que reúne, no mesmo painel, o desfoque de campos e elementos da página e o controle de espelhamento no Google Meet. Feita em HTML, CSS e JavaScript puros, sem dependências em tempo de execução.

A interface usa português do Brasil quando o Chrome está em pt-BR. O inglês é o idioma padrão para as demais configurações do navegador.

![Painel da Candy Off em português do Brasil com o interruptor geral ligado e a lista Páginas salvas](docs/images/candy-off-pt-BR.png)

## Instalação

1. Baixe e extraia o ZIP do Chrome em [Releases](https://github.com/rramires/candy-off/releases). Se clonou o repositório, use a pasta `extension/`.
2. No Chrome, abra `chrome://extensions` e ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta que contém o arquivo `manifest.json`.
4. Abra o menu de extensões do Chrome e fixe **Candy Off** na barra de ferramentas para acessar o painel.

## Pausar a Candy Off

Use o interruptor à direita do título para pausar o desfoque e o espelhamento do Meet em todas as abas. Ele começa ligado por padrão. Ao religar, os efeitos voltam com as seleções, as páginas salvas, a intensidade e a preferência do Meet preservadas.

## Desfoque para gravações

- Abra o painel na aba que vai gravar. Em **Campos de formulário**, procure os campos pelo nome e marque os que quer desfocar. A lista começa desmarcada em cada página nova. Use **Atualizar lista** se a página carregar campos adicionais.
- Use **Selecionar na página** para desfocar outros elementos, como cards, imagens ou blocos de texto. Passe o mouse para ver o contorno e clique para adicionar um elemento. Use **Alt + ↑** para subir para o elemento pai, ou **Alt + ↓** para voltar. Os elementos selecionados aparecem abaixo de **Selecionar na página**, identificados pelo nome ou ID quando disponível. Marque ou desmarque a caixa para ligar ou desligar o desfoque. Para retirar o item da lista, clique nele novamente com **Selecionar na página**.
- Ajuste a **Intensidade do desfoque** com o controle deslizante. Ele vai de 1 a 10 px e afeta campos e outros elementos selecionados. Uma página sem configuração salva começa com 4 px.
- Clique em **Concluir configuração** no painel, em **Concluir** na página ou pressione **Esc** na página. Os contornos somem e o desfoque continua aplicado enquanto você digita ou interage. Use **Limpar tudo** para desativar todos os desfoques da página atual. Os elementos selecionados ficam na lista enquanto a página estiver aberta.

O desfoque é visual, na página principal da aba atual. Recarregar ou navegar reinicia as seleções que não foram salvas. Elementos dentro de iframes, componentes com DOM encapsulado e interfaces nativas do navegador, como as sugestões de preenchimento automático, ficam fora do alcance do desfoque. A extensão não lê nem grava os valores digitados e não envia dados para fora do navegador.

## Lembrar páginas para a gravação

1. Abra o painel em uma página que vai gravar e clique em **Lembrar esta página**. O Chrome pede acesso ao site na primeira vez.
2. Durante o ensaio, escolha os campos e elementos e ajuste a intensidade. A Candy Off salva as alterações localmente. Ao recarregar ou voltar à mesma URL, o desfoque é reaplicado à medida que os elementos aparecem, com os contornos de edição ocultos.
3. Abra o painel antes de gravar para conferir se algum elemento salvo ficou pendente. **Atualizar lista** atualiza os campos e as seleções pendentes.
4. No final, use **Limpar tudo** para retirar o desfoque e esquecer a página atual. Em **Páginas salvas**, remova URLs individuais ou clique em **Limpar todas as páginas salvas** para esquecer todas e retirar o desfoque das abas abertas.

A Candy Off distingue páginas pela origem, pelo caminho e pela consulta da URL. Fragmentos de rota iniciados por `#/` ou `#!/` também distinguem páginas. A extensão guarda a URL, os seletores e rótulos dos elementos, o estado das caixas e a intensidade no perfil do navegador.

## Espelhamento do Google Meet

Na aba do Meet, marque ou desmarque **Espelhar vídeos**. O controle altera a orientação dos vídeos exibidos na página, inclusive quando a própria aba ou janela do Meet entra na captura. O fluxo da câmera enviado pelo Meet segue como antes. A preferência fica salva localmente.

## Licenças

O código da extensão está sob a [licença MIT](LICENSE).

A marca e o botão de seleção usam ícones do Lucide sob a licença ISC. [Candy Off](https://lucide.dev/icons/candy-off) · [Square Dashed Mouse Pointer](https://lucide.dev/icons/square-dashed-mouse-pointer) · [Licença incluída no pacote](extension/icons/LICENSE.txt).
