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
