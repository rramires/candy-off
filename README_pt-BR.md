# Candy Off

Este README também está disponível em [inglês](README.md).

Extensão para o Google Chrome que reúne, no mesmo painel, o desfoque de campos e elementos da página e o controle de espelhamento no Google Meet. Feita em HTML, CSS e JavaScript puros, sem dependências em tempo de execução.

A interface usa português do Brasil quando o Chrome está em pt-BR. O inglês é o idioma padrão para as demais configurações do navegador.

![Painel da Candy Off em português do Brasil com caixas de seleção e controle de intensidade](docs/images/candy-off-pt-BR.png)

## Instalação

1. Baixe e extraia o ZIP do Chrome em [Releases](https://github.com/rramires/candy-off/releases). Se clonou o repositório, use a pasta `extension/`.
2. No Chrome, abra `chrome://extensions` e ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta que contém o arquivo `manifest.json`.
4. Abra o menu de extensões do Chrome e fixe **Candy Off** na barra de ferramentas para acessar o painel.

## Desfoque para gravações

- Abra o painel na aba que vai gravar. Em **Campos de formulário**, procure os campos pelo nome e marque os que quer desfocar. A lista começa desmarcada em cada página nova. Use **Atualizar lista** se a página carregar campos adicionais.
- Use **Selecionar na página** para desfocar outros elementos, como cards, imagens ou blocos de texto. Passe o mouse para ver o contorno e clique para adicionar um elemento. Use **Alt + ↑** para subir para o elemento pai, ou **Alt + ↓** para voltar. Os elementos selecionados aparecem abaixo de **Selecionar na página**, identificados pelo nome ou ID quando disponível. Marque ou desmarque a caixa para ligar ou desligar o desfoque. Para retirar o item da lista, clique nele novamente com **Selecionar na página**.
- Ajuste a **Intensidade do desfoque** com o controle deslizante. Ele vai de 1 a 14 px, afeta campos e outros elementos selecionados e volta ao máximo quando a página é recarregada.
- Clique em **Concluir configuração** no painel, em **Concluir** na página ou pressione **Esc** na página. Os contornos somem e o desfoque continua aplicado enquanto você digita ou interage. Use **Limpar tudo** para desativar todos os desfoques e manter os elementos selecionados na lista.

O desfoque é visual, na página principal da aba atual. Recarregar ou navegar para outro documento reinicia a seleção. Elementos dentro de iframes, componentes com DOM encapsulado e interfaces nativas do navegador, como as sugestões de preenchimento automático, ficam fora do alcance do desfoque. A extensão não lê nem grava os valores digitados e não envia dados para fora do navegador.

## Espelhamento do Google Meet

Na aba do Meet, marque ou desmarque **Espelhar vídeos**. O controle altera a orientação dos vídeos exibidos na página, inclusive quando a própria aba ou janela do Meet entra na captura. O fluxo da câmera enviado pelo Meet segue como antes. A preferência fica salva localmente.

## Licenças

O código da extensão está sob a [licença MIT](LICENSE).

A marca e o botão de seleção usam ícones do Lucide sob a licença ISC. [Candy Off](https://lucide.dev/icons/candy-off) · [Square Dashed Mouse Pointer](https://lucide.dev/icons/square-dashed-mouse-pointer) · [Licença incluída no pacote](extension/icons/LICENSE.txt).
