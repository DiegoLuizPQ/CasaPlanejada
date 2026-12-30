# Visita 3D do CasaPlanejada

## Objetivo e decisão técnica

A planta é o documento. A visita é uma leitura espacial da revisão aberta na aba Terreno. Deve permitir reconhecer a casa, observar as divisas e entrar em cada ambiente com poucos gestos. A primeira entrega é uma maquete de estudo, sem finalidade de cálculo estrutural ou validação legal.

| Caminho | Benefícios | Custo e decisão |
| --- | --- | --- |
| [Three.js](https://threejs.org/docs/pages/WebGLRenderer) (MIT) | Câmeras, OrbitControls, seleção de faces, materiais e glTF. Módulos locais via npm e esbuild. | Boa alternativa quando houver texturas e objetos importados. Exige gerenciar o descarte de recursos e não fornece a lógica da planta. |
| [Babylon.js](https://github.com/BabylonJS/Babylon.js) (Apache 2.0) | Motor completo com controles, colisões, ferramentas e WebGPU. | Mais recursos do que esta visita usa. [Importações seletivas](https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking/) e medição do pacote são essenciais. |
| [WebGL 2](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext) direto | API do navegador, uma malha de faces coloridas, sem dependência de motor. | Adotado nesta fase. Implementamos câmera, profundidade, controles, perda de contexto e descarte. O custo de manutenção aumenta com iluminação e materiais complexos. |
| [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) | API moderna, útil para cenas complexas. | A disponibilidade ainda varia. Evitar um requisito extra no celular. Reavaliar com o backend duplo do Three.js se houver ganho medido. |

Em ordem de grandeza, o Bundlephobia indica 181 kB e 1,8 MB com gzip para os pacotes completos [three](https://bundlephobia.com/package/three) e [@babylonjs/core](https://bundlephobia.com/package/@babylonjs/core). As versões variam e um pacote com seleção de módulos pode ser bem menor. Isso não mede FPS. Não carregar código remoto nem enviar o projeto para renderização.

## Contrato entre planta e vista

1. Usar a projeção de Planning e siteItems da aba Terreno. Obter a implantação pelas funções do editor 2D, incluindo recuos de lotes retangulares antigos. Em polígonos as posições já são absolutas. Não incluir construções não implantadas.
2. Conservar milímetros até gerar as faces. X vai para a direita, Y da planta vira a profundidade e a altura é o eixo vertical. Aplicar primeiro a orientação local do ambiente e do banho, depois o giro da construção sobre o centro dado por parcel.box. Evitar rodar as aberturas duas vezes.
3. Gerar contorno, piso, paredes, cortes das aberturas e cobertura em memória. Reunir intervalos de paredes coincidentes antes de abrir vãos compartilhados. Não inventar posições para cômodos ausentes de uma planta já salva. Identificar o esboço quando ainda não há planta salva.
4. Carregar somente a pedido e descartar ao fechar ou perder a sessão. Sem duplicar dados em tabelas, armazenamento do navegador, URLs, métricas ou arquivos públicos. O fluxo de sessão do Quati, o cofre por projeto e o MariaDB continuam os atuais.

## Etapas e critérios de aceite

1. **Visitar.** Terreno completo ou vazio, seleção de construção, órbita, zoom, vista sem cobertura e visão a partir de um cômodo. Mostrar aberturas simplificadas respeitando a posição e a largura. A câmera de inspeção pode atravessar paredes. Testar celulares nas duas orientações, fechamento, troca de terreno, falha gráfica e ausência de escrita.
2. **Ajustar.** Selecionar parede ou abertura e destacar a mesma entidade no 2D. Arrastar ao longo da parede com cotas em metros, ajuste pela grade, campo numérico e confirmação. Criar ou remover portas, passagens, janelas e portões pelo catálogo atual. Inverter o giro do prédio e a orientação do ambiente antes de converter para lado e deslocamento locais. Validar encaixe, sobreposição e parede compartilhada nas duas faces. Enviar pelo fluxo de layout com a revisão de origem, inclusive ao partir da aba Terreno. Resolver conflitos sem sobrescrever outra aba. Um gesto confirmado produz uma operação no histórico. Testar rotações, duas faces, undo/redo, salvar e reabrir em ambas as vistas.
3. **Construir e revestir.** Acrescentar opções de altura, cobertura (laje, telha, sem cobertura), paredes (maciça, vidro, ausente) e acabamento por face e piso. Propor um objeto opcional versionado dentro do documento cifrado, com IDs estáveis de construção, ambiente e face. Atribuir IDs às aberturas antigas apenas na primeira edição que precisar deles. Compatibilizar validação PHP, serialização, duplicação, histórico e restauração antes de habilitar a escrita. Desabilitar escrita de clientes antigos incompatíveis. Rejeitar referências órfãs ou alterações de parede que invalidem vãos até decisão do usuário. A ausência de campos significa automático. Não migrar toda a base nem salvar valores calculados.
4. **Personalizar.** Selecionar cores, cerâmica, madeira, pedra e grama com prévia e restauração por superfície. Depois, plantas, flores e quadros de catálogo local com licença e níveis de detalhe. Guardar IDs e transformações no projeto, sem URLs arbitrárias. Avaliar Three.js nesta etapa. Móveis ficam fora do escopo.

## Padrões de visualização

Usar as escolhas explícitas, inclusive zero, antes de qualquer sugestão. Para dados verticais ausentes, adotar pé-direito de 2,70 m, portas de 2,10 m, portões de 2,30 m e janelas de 1,10 m a 2,10 m. Basculantes começam a 1,60 m. Laje plana removível na vista, paredes claras, piso neutro e terreno verde. Em plantas sem espessura, uma divisória esquemática ajuda a ler os ambientes sem mudar medidas. Não inferir paredes ou telhados especiais pelo nome. Na etapa de edição, oferecer Automático, escolha individual e redefinição sem apagar outras preferências. Espessura de planta continua no 2D e deve passar pela validação de encaixe.

## Desempenho e revisão

Meta de 30 fps durante interação em celular intermediário, a medir em aparelho real. Desenhar apenas se a cena ou a câmera mudar. Reduzir a resolução em movimento e recuperar a nitidez ao parar. Limitar geometria e pixels, sem texturas de imagem na fase 1. Nas etapas seguintes começar com texturas de 512 px, limite de 1.024 px por mapa e 32 MiB residentes no celular incluindo mipmaps. Medir tempo de quadro, consumo, rotação da tela e repetição de abertura e fechamento em Android e iOS. Ver [práticas do WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices).

## Operação da visita 1.10.0

Em Terreno, use **Ver em 3D** no cartão de um lote com contorno ou lados definidos. A vista começa aberta, sem laje. Escolha uma construção para aproximar. Arraste para girar, use a roda ou a pinça para ampliar e arraste com dois dedos, botão direito ou Shift para deslocar. **Entrar** abre a primeira parada da construção com laje. Escolha outro ambiente pela lista. Arraste para olhar ao redor e use as setas na tela, as do teclado ou WASD para deslocar. A câmera é livre, inclusive para inspecionar espaços sem porta. **Ajustar** recupera o ponto inicial. **Vista aérea** retorna à vista externa. **Voltar** ou Esc fecha a visita.

O pé-direito e as juntas ilustrativas a cada 60 cm são referências visuais. As esquadrias são vãos com molduras simplificadas, sem folhas ou simulação de abertura. Um arco tem corte retangular. Construções vizinhas mantêm contornos independentes. Só uma porta cadastrada dos dois lados de duas construções encostadas abre ambas as paredes. A laje de 18 cm é uma opção de visualização para todas as construções. A visita não cria revestimentos ou coberturas no projeto.

A malha usa até 60 mil triângulos (4,32 MB de vértices em números de 32 bits), um lote de desenho WebGL 2 e nenhuma textura. Acima do limite a visita avisa e permite voltar ao 2D. Limites por quadro em movimento e em repouso, respectivamente, são 0,9 e 2,1 milhões de pixels. Sem aceleração, o modo leve usa Canvas 2D com buffer de profundidade e limites de 155 e 680 mil pixels. Custo de desenho acima de 32 ms reduz a resolução durante a interação. Tempo de envio à GPU não equivale ao tempo total de quadro.

Para reproduzir os testes, execute `npm ci`, `npm run build` e `npm test` em `editor/`. Na raiz, `node tests/publicacao.mjs` simula recursos antigos e revalidação em HTTPS. No navegador, confira a visita em retrato e paisagem, com e sem aceleração. Ao abrir duas vezes, verifique o carregamento único de visita.js e a ausência de gravação de projeto durante a visita. Confira que alterações salvas no editor 2D aparecem ao reabrir.

## Plano e critérios da visita no PC · 1.11.0

- **Entrada.** No clique em Entrar de um PC com apontador preciso, criar uma câmera própria. Guardar a maquete intacta, inclusive foco, rotação, aproximação, deslocamento e cobertura. Pedir captura antes da tela cheia no mesmo gesto, conforme [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestPointerLock). Usar o documento para a tela cheia, pois o diálogo já ocupa a camada modal. Se faltar captura, permitir arrastar. Perda da captura ou da tela cheia, troca de aba e Esc pausam. Continuar é o único gesto de retomada. Sair libera recursos e devolve o foco a Entrar.
- **Geometria.** Reaproveitar os intervalos que já geram as paredes e os recortes. Produzir volumes orientados no mundo, em metros, após os giros. Separar a malha fixa das folhas animadas. Usar as mesmas folhas para desenhar, mirar e bloquear a passagem. Impedir interação através de parede e fechamento sobre a pessoa. Vãos livres permanecem livres, janela fixa permanece fixa. Ao mirar o vão aberto, permitir fechá-lo mesmo que a folha esteja recolhida. Sem gravar na planta.
- **Movimento.** Passos curtos para evitar atravessar paredes, raio corporal de 20 cm, olhos 1,65 m acima do piso, deslocamento diagonal normalizado. Em voo a câmera menor pode passar por um vão de janela aberto e atravessar a cobertura de visualização. Pousar em posição livre dentro do lote ou na passagem de um portão da divisa. Manter a última posição segura se necessário.
- **Compatibilidade.** A planta só cadastra vãos de construção, ambiente ou banho. Não inventar um portão na linha de um terreno nem criar um muro em lote aberto. Gerar uma pequena soleira externa em portões alinhados à borda para poder entrar e sair a pé. Preservar a interação original no toque. Sem novos dados no servidor ou dependências de rede.
- **Aceite.** Exercitar o catálogo, oclusão, colisões, giros, transições de voo, pausa por eventos do navegador, permissões recusadas, restauração exata da câmera e ausência de gravação. Revalidar a experiência anterior em telas de toque e as proteções da publicação.

### Como usar e validar no PC

Na maquete, selecione uma construção e clique em **Entrar**. O navegador pode permitir tela cheia e ocultar o ponteiro. Caso recuse a captura, arraste para olhar. WASD ou setas andam a 1,7 m/s, Shift acelera. A até 2,65 m, mire no vão ou na folha e use **E** ou o botão esquerdo. O contorno âmbar e a legenda identificam o alvo. Passagem, arco e passa-pratos permanecem livres. A janela fixa tem vidro sem folha móvel. A janela genérica usa duas folhas de correr. Janelas com peitoril continuam impedindo passagem a pé. O sentido de giro é automático, pois o cadastro não armazena dobradiça. Esquadrias coincidentes de mesmo tipo entre fachadas encostadas funcionam juntas.

**Esc** pausa. Escolha a construção, o ambiente e a laje ou alterne a gravidade antes de continuar. Em voo, use Espaço para subir e C ou Ctrl para descer. A câmera em voo passa pela laje e cabe em vãos menores, mas respeita paredes e folhas fechadas. Ao reativar a gravidade o pouso dura cerca de 0,8 s. **Sair da primeira pessoa** devolve a maquete original. O estado das folhas termina ao fechar a visita. A simulação é ilustrativa, sem cálculo de interferência mecânica entre folhas, paredes vizinhas e trilhos.

Os testes de geometria estão incluídos em `npm test` de `editor/`. Para testar o diálogo compilado, rode `node tests/visita-pc.cjs` na raiz com Playwright e Chromium disponíveis, indicando o executável pela variável CHROMIUM se necessário. O teste usa dados locais fictícios e não acessa contas. Inclui eventos simulados, permissões recusadas, execução nativa e comparação das imagens antes e depois. Faça também uma prova manual com o mouse físico no navegador de destino.

## 1.11.1 · Aberturas nas divisórias

Cadastre a abertura uma vez. Ao reconstruir a visita, a posição vem da planta atual. A projeção não adiciona aberturas ao cômodo vizinho nem escreve no projeto. Mover, redimensionar ou apagar o cadastro atualiza a passagem na próxima visita. Se já houver um segundo cadastro real, ele continua valendo ao remover o primeiro.

1. Transformar cada parede para os eixos do terreno, incluindo giro e espessura. Separar direções diferentes. A cada início ou fim de parede, reunir apenas as camadas em contato naquele trecho. Preservar corredores, paredes transversais e trechos sem contato.
2. Recortar a alvenaria e a colisão nas mesmas faixas, mantendo peitoril e verga. Gerar uma única moldura e um único mecanismo por abertura. A regra também vale entre fachadas de construções encostadas.
3. Cadastros sobrepostos no mesmo trecho usam uma das aberturas existentes na prévia. Priorizar a base mais baixa, depois a esquadria sobre o vão livre, a maior altura e a maior largura. Desempatar pela posição e pelo tipo. Não combinar as medidas para inventar um vão maior. Vãos que apenas se tocam continuam independentes.

O teste de regressão usa dois cômodos com paredes de 15 cm em contato. A sala começa sem abertura cadastrada. A porta pertence ao quarto. No Chromium, a câmera caminha com W contra a porta fechada, abre com E e avança até alcançar a janela do outro lado do quarto. A suíte de geometria também verifica o caminho inverso, os triângulos da parede, a colisão, espessuras diferentes, contato parcial, rotações, projetos sem espessura e a recomposição da parede após edição.

## 1.12.0 · Paredes e cobertura

Na planta da construção, selecione **Paredes e cobertura**. Escolha o cômodo ou o contorno, depois o lado conforme aparece na planta. A indicação de vizinhos ajuda a conferir a escolha. O azul identifica vidro e o tracejado terracota identifica meia parede. Use **Aplicar** para cada lado. A edição participa do histórico normal da planta.

- **Meia parede** começa com 1,10 m. Aceita de 0,40 a 2 m. A passagem livre é uma abertura comum do catálogo, com início e largura em metros. Se já houver passagem do outro lado, ajuste-a no cômodo em que foi cadastrada. Desmarcar a passagem neste formulário remove a primeira passagem cadastrada no lado escolhido. As demais continuam em Aberturas.
- **Vidro** cria painéis com montantes. Para substituir uma porta, em **Aberturas**, selecione a porta existente e troque seu tipo para **Porta de vidro de correr**. O vidro bloqueia a circulação até abrir a folha.
- **Aberta · só colunas e teto** conserva a planta anterior e omite suas paredes e aberturas na visita. A maquete usa pilares ilustrativos de 20 cm e vãos de até 4 m entre eixos. A laje acompanha o botão de cobertura. O espaçamento é visual e não é dimensionamento estrutural.
- **Muro do terreno** começa marcado em primeira pessoa. Esc permite ocultar o muro de 2,10 m e sair do lote para observá-lo. O cenário externo é limitado. A opção só vale para a visita e preserva paredes, pilares, recuos e portas das construções. As aberturas alinhadas à divisa também recortam o muro.
- **Ampliar uma construção** continua sendo uma edição de medidas em Construções e de posição em Terreno. Com recuo zero, a implantação aceita contato com a divisa. Respeitar o polígono e as construções já posicionadas.

### Geometria, compatibilidade e verificação

A regra abaixo atualiza a de 1.11.1. Pequenas juntas de desenho de até 50 mm entre camadas paralelas são tratadas como uma divisória. Aberturas sobrepostas com a mesma base usam a união dos intervalos na visita, com um único mecanismo. Uma janela não deve unir portas independentes. Nas pontas em T que invadem um vão, a visita recua a ponta transversal até 65 cm para permitir contornar a parede. O corpo da divisória permanece. A simulação não corrige a planta original nem garante circulação em espaços menores que o corpo de 40 cm ou obstruídos por pilares.

O layout cifrado recebe os campos opcionais `skins` e `canopy`. A ausência deles preserva a planta convencional. A posição do acabamento usa o lado anterior ao giro, como as aberturas. O servidor valida o proprietário, a orientação, o tipo e a altura, mantém campos omitidos por clientes antigos e envia a projeção ao terreno. Uma planta aberta pode voltar ao modelo anterior. Nenhuma tabela ou chave precisa mudar.

Execute `npm run build && npm test` em editor e `node tests/visita-pc.cjs` com Chromium e Playwright na raiz. A suíte de integração com MariaDB usa uma base de testes isolada. Os casos incluem travessia dos dois lados, pilares, transparência, giro livre, altura, sobreposições, reabertura de plantas antigas, muro e contato com a divisa.
