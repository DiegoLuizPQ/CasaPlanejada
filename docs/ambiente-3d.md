# Visita 3D do CasaPlanejada

A visita mostra como as construções se encaixam no terreno e permite experimentar a circulação entre os ambientes. A edição acontece na planta 2D. Para testar uma mudança, salve a planta e abra a visita de novo. A simulação serve para estudar ideias e não dimensiona uma obra.

## Abrir a maquete

Na aba **Terreno**, use **Ver em 3D** em um lote com contorno ou lados definidos. A vista começa sem laje. Selecione uma construção para aproximar e use **Ver laje** para observar a cobertura. **Ajustar** recupera o enquadramento inicial.

| Ação | Mouse | Toque |
| --- | --- | --- |
| Girar a maquete | Arrastar | Arrastar com um dedo |
| Aproximar ou afastar | Roda do mouse | Pinça |
| Deslocar a maquete | Arrastar com o botão direito ou Shift | Arrastar com dois dedos |

No celular, toque em **Entrar**. Arraste para olhar, ande com as setas e toque na folha móvel próxima ou no botão que aparece ao mirar nela. Paredes, vidros e portas fechadas bloqueiam a caminhada. Se preferir, use a lista para ir direto a outro ambiente. **Vista aérea** retorna à maquete.

## Caminhar no PC

Na maquete, selecione uma construção e clique em **Entrar**. O navegador pode permitir tela cheia e ocultar o ponteiro. Caso recuse a captura, arraste para olhar. WASD ou setas andam a 1,7 m/s, Shift acelera. A até 2,65 m, mire no vão ou na folha e use **E** ou o botão esquerdo. O contorno âmbar e a legenda identificam o alvo. Passagem, arco e passa-pratos permanecem livres. A janela fixa tem vidro sem folha móvel. A janela genérica usa duas folhas de correr. Janelas com peitoril continuam impedindo passagem a pé. O sentido de giro é automático, pois o cadastro não armazena dobradiça. Esquadrias coincidentes de mesmo tipo entre fachadas encostadas funcionam juntas.

**Esc** pausa. Escolha a construção, o ambiente e a laje ou alterne a gravidade antes de continuar. Em voo, use Espaço para subir e C ou Ctrl para descer. A câmera em voo passa pela laje e cabe em vãos menores, mas respeita paredes e folhas fechadas. Ao reativar a gravidade o pouso dura cerca de 0,8 s. **Sair da primeira pessoa** devolve a maquete original. O estado das folhas termina ao fechar a visita. A simulação é ilustrativa, sem cálculo de interferência mecânica entre folhas, paredes vizinhas e trilhos.

## O que fica salvo

Na planta da construção, selecione **Paredes e cobertura**. Escolha o cômodo ou o contorno, depois o lado conforme aparece na planta. A indicação de vizinhos ajuda a conferir a escolha. O azul identifica vidro e o tracejado terracota identifica meia parede. Use **Aplicar** para cada lado. A edição participa do histórico normal da planta.

- **Meia parede** começa com 1,10 m. Aceita de 0,40 a 2 m. A passagem livre é uma abertura comum do catálogo, com início e largura em metros. Se já houver passagem do outro lado, ajuste-a no cômodo em que foi cadastrada. Desmarcar a passagem neste formulário remove a primeira passagem cadastrada no lado escolhido. As demais continuam em Aberturas.
- **Vidro** cria painéis com montantes. Para substituir uma porta, em **Aberturas**, selecione a porta existente e troque seu tipo para **Porta de vidro de correr**. O vidro bloqueia a circulação até abrir a folha.
- **Aberta · só colunas e teto** conserva a planta anterior e omite suas paredes e aberturas na visita. A maquete usa pilares ilustrativos de 20 cm e vãos de até 4 m entre eixos. A laje acompanha o botão de cobertura. O espaçamento é visual e não é dimensionamento estrutural.

- **Ampliar uma construção** continua sendo uma edição de medidas em Construções e de posição em Terreno. Com recuo zero, a implantação aceita contato com a divisa. Respeitar o polígono e as construções já posicionadas.

### O que vale apenas durante a visita

- **Muro do terreno** começa marcado em primeira pessoa. Esc permite ocultar o muro de 2,10 m e sair do lote para observá-lo. O cenário externo é limitado. A opção só vale para a visita e preserva paredes, pilares, recuos e portas das construções. As aberturas alinhadas à divisa também recortam o muro.
- **Portas, portões e janelas** voltam à posição inicial quando a visita é encerrada. A câmera, a gravidade e a exibição da laje também são temporárias.

## Passagens em paredes compartilhadas

Cadastre a abertura uma vez. Ao reconstruir a visita, a posição vem da planta atual. A projeção não adiciona aberturas ao cômodo vizinho nem escreve no projeto. Mover, redimensionar ou apagar o cadastro atualiza a passagem na próxima visita. Se já houver um segundo cadastro real, ele continua valendo ao remover o primeiro.

1. Transformar cada parede para os eixos do terreno, incluindo giro e espessura. Separar direções diferentes. A cada início ou fim de parede, reunir apenas as camadas em contato naquele trecho. Preservar corredores, paredes transversais e trechos sem contato.
2. Recortar a alvenaria e a colisão nas mesmas faixas, mantendo peitoril e verga. Gerar uma única moldura e um único mecanismo por abertura. A regra também vale entre fachadas de construções encostadas.
3. Pequenas juntas de desenho de até 50 mm entre camadas paralelas são tratadas como uma divisória. Aberturas sobrepostas com a mesma base usam a união dos intervalos na visita, com um único mecanismo. Uma janela não deve unir portas independentes. Nas pontas em T que invadem um vão, a visita recua a ponta transversal até 65 cm para permitir contornar a parede. O corpo da divisória permanece. A simulação não corrige a planta original nem garante circulação em espaços menores que o corpo de 40 cm ou obstruídos por pilares.

## Da planta à cena

1. Usar a projeção de Planning e siteItems da aba Terreno. Obter a implantação pelas funções do editor 2D, incluindo recuos de lotes retangulares antigos. Em polígonos as posições já são absolutas. Não incluir construções não implantadas.
2. Conservar milímetros até gerar as faces. X vai para a direita, Y da planta vira a profundidade e a altura é o eixo vertical. Aplicar primeiro a orientação local do ambiente e do banho, depois o giro da construção sobre o centro dado por parcel.box. Evitar rodar as aberturas duas vezes.
3. Gerar contorno, piso, paredes, cortes das aberturas e cobertura em memória. Reunir intervalos de paredes coincidentes antes de abrir vãos compartilhados. Não inventar posições para cômodos ausentes de uma planta já salva. Identificar o esboço quando ainda não há planta salva.
4. Carregar somente a pedido e descartar ao fechar ou perder a sessão. Sem duplicar dados em tabelas, armazenamento do navegador, URLs, métricas ou arquivos públicos. O fluxo de sessão do Quati, o cofre por projeto e o MariaDB continuam os atuais.

O layout cifrado recebe os campos opcionais `skins` e `canopy`. A ausência deles preserva a planta convencional. A posição do acabamento usa o lado anterior ao giro, como as aberturas. O servidor valida o proprietário, a orientação, o tipo e a altura, mantém campos omitidos por clientes antigos e envia a projeção ao terreno. Uma planta aberta pode voltar ao modelo anterior. Nenhuma tabela ou chave precisa mudar.

### Padrões visuais

Usar as escolhas explícitas, inclusive zero, antes de qualquer sugestão. Para dados verticais ausentes, adotar pé-direito de 2,70 m, portas de 2,10 m, portões de 2,30 m e janelas de 1,10 m a 2,10 m. Basculantes começam a 1,60 m. Laje plana removível na vista, paredes claras, piso neutro e terreno verde. Em plantas sem espessura, uma divisória esquemática ajuda a ler os ambientes sem mudar medidas. Não inferir paredes ou telhados especiais pelo nome. A laje de 18 cm é ilustrativa. O recorte de um arco é retangular.

### Renderização local

O [renderizador](../editor/projecao.ts) usa WebGL 2 e oferece um modo leve em Canvas 2D com buffer de profundidade. A resolução se adapta ao movimento. Há um limite de 60 mil triângulos. O módulo da visita é distribuído com a aplicação, sem CDN. Na página pública, **Testar em 3D** abre o mesmo diálogo com uma cena fictícia gerada no navegador. O exemplo reutiliza as medidas da demonstração 2D com acabamentos de exemplo, sem ler a implantação de uma conta, enviar alterações ou persistir a visita. Fechar a visita descarta a cena.

| Caminho | Benefícios | Custo e decisão |
| --- | --- | --- |
| [Three.js](https://threejs.org/docs/pages/WebGLRenderer) (MIT) | Câmeras, OrbitControls, seleção de faces, materiais e glTF. Módulos locais via npm e esbuild. | Boa alternativa quando houver texturas e objetos importados. Exige gerenciar o descarte de recursos e não fornece a lógica da planta. |
| [Babylon.js](https://github.com/BabylonJS/Babylon.js) (Apache 2.0) | Motor completo com controles, colisões, ferramentas e WebGPU. | Mais recursos do que esta visita usa. [Importações seletivas](https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking/) e medição do pacote são essenciais. |
| [WebGL 2](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext) direto | API do navegador, uma malha de faces coloridas, sem dependência de motor. | Adotado nesta fase. Implementamos câmera, profundidade, controles, perda de contexto e descarte. O custo de manutenção aumenta com iluminação e materiais complexos. |
| [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) | API moderna, útil para cenas complexas. | A disponibilidade ainda varia. Evitar um requisito extra no celular. Reavaliar com o backend duplo do Three.js se houver ganho medido. |

## Como verificar

Na pasta `editor/`, execute `npm ci`, `npm run build` e `npm test`. Na raiz, `node tests/publicacao.mjs` simula a revalidação de recursos e `node tests/visita-pc.cjs` testa o diálogo compilado com Playwright e Chromium. Se necessário, aponte `CHROMIUM` para o executável. Veja também os [testes de integração](../README.md#execução-local).

O teste de regressão usa dois cômodos com paredes de 15 cm em contato. A sala começa sem abertura cadastrada. A porta pertence ao quarto. No Chromium, a câmera caminha com W contra a porta fechada, abre com E e avança até alcançar a janela do outro lado do quarto. A suíte de geometria também verifica o caminho inverso, os triângulos da parede, a colisão, espessuras diferentes, contato parcial, rotações, projetos sem espessura e a recomposição da parede após edição.

Teste também com o mouse físico e em telas de toque nas duas orientações. Confira a recuperação da maquete após sair da primeira pessoa, o modo sem captura do ponteiro e a ausência de gravações ao visitar o projeto.

## Possibilidades futuras

Edição direta na cena, pintura por face, revestimentos de piso e objetos decorativos ficam para etapas posteriores. O ponto de partida para essas extensões é manter a planta como única fonte de dados e reutilizar as validações e o histórico de edição.

## Itens fixos

Em **Construções → Editar planta → Itens fixos**, selecione o cômodo ou o banho da suíte. No celular, abra **Opções**. Adicione a peça, arraste ou digite as distâncias a partir do canto superior esquerdo do ambiente. **Girar 90°** muda a orientação da peça. **Aplicar** incorpora o conjunto como uma etapa no histórico de desfazer e refazer. Cancelar descarta o rascunho.

- As dimensões iniciais do [catálogo](../app/fixtures.json) são referências para estudo. Confirme as medidas com a ficha do fabricante antes de comprar. A largura e a profundidade das pias incluem a bancada quando presente.
- Adicione a torneira com a pia selecionada para sugerir uma posição sobre ela. No box, adicione a ducha e o ralo. As peças permanecem independentes. Mover uma pia depois não arrasta a torneira.
- **Mostrar itens fixos** controla a visibilidade nas plantas, inclusive em **Ampliar** e no terreno. A opção começa desligada a cada carregamento da página. O editor de peças, a maquete e a visita sempre mostram os itens. O controle não grava nem altera o projeto.
- Para fechar os quatro lados independentemente das paredes, selecione a peça em **Na planta**. Em **Modelo do box**, escolha **Cabine completa · direita** ou **Cabine completa · esquerda** conforme o lado de entrada, olhando de frente. O fundo e as duas laterais são fixos. Na frente há um painel fixo e duas folhas de correr. A cabine é aberta em cima.
- A cabine começa com 90 × 90 cm e 190 cm de altura. Converter mantém as medidas, o giro e a posição. Se o box tiver menos de 70 cm de largura, 50 cm de profundidade ou 100 cm de altura, o editor solicita ajuste antes de converter. Não há conversão automática.
- Selecione o box frontal ou de canto e escolha **Entrada do box → Porta de vidro de correr**. O vidro fixo e as duas folhas ocupam a frente. A seta mostra para onde as folhas recolhem. Deixe a traseira junto da parede. No frontal, as laterais precisam de paredes existentes. No canto, apoie o lado sem painel na segunda parede.
- Novos boxes usam porta quando há espaço. A entrada anterior continua livre sem o campo opcional `slider`. Para instalar a porta, use pelo menos 70 × 45 cm e 100 cm de altura no editor. Dois terços da largura ficam livres ao abrir. São limites de simulação. A visita não dimensiona a instalação real.
- Na primeira pessoa, aproxime-se e use **E**, clique ou toque. Saia do vão antes de fechar. A visita só guarda a posição das folhas enquanto estiver aberta. Os painéis, pias e vasos bloqueiam a caminhada. Ralos e peças aéreas deixam o piso livre.
- Para mudar uma porta existente, selecione-a em **Aberturas** e escolha **Tipo → Porta de correr**. O início e a largura permanecem iguais. Em um vão cadastrado nas duas faces, confira os dois registros para os símbolos coincidirem no 2D. O 3D usa uma única folha e prioriza a de correr nos vãos coincidentes.
- **Pia de cozinha → Pedra preta · inox e bica branca** começa com 180 × 60 cm e 90 cm de altura. A cuba rebaixada e a torneira giram junto com a peça. Posicione a borda traseira sob a janela e confira a folga da bica no 3D. As peças são representações de escala e posição, sem simulação hidráulica.
- Para montar um L, abra **Paredes e cobertura**, escolha a divisa perpendicular à pia e selecione **Meia parede → Balcão de pedra preta**. A altura em metros inclui o tampo de 3 cm. A profundidade em centímetros começa em 40 e aceita de 20 a 100. A parede determina o comprimento. O recorte da passagem interrompe a pedra e a colisão.
- **Alargar passagem em 10 cm** tenta distribuir 5 cm de cada lado e respeita a extremidade da parede. Ajuste o início e a largura manualmente se preciso. Se a passagem pertence ao cômodo vizinho, ajuste a largura em **Aberturas** desse cômodo em vez de criar uma segunda passagem.
- A planta mostra as aberturas cadastradas no ambiente em azul. Avisos de proximidade ajudam a revisar a circulação, mas não verificam todas as interferências, o giro completo das portas ou normas de instalação.
- O campo opcional `layout.fixtures` mantém posição, dimensões em milímetros e giro em quartos de volta, relativos ao cômodo antes do giro. Há até 100 itens por construção e permanece o limite de complexidade da visita. A projeção no terreno só usa os cômodos posicionados. O mesmo documento criptografado guarda a planta e os itens.
