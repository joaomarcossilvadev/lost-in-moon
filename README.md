# Lost in Moon

Jogo de sobrevivência isométrico em 2D. Você é um astronauta preso na Lua: junte materiais, conserte a nave e volte para a Terra antes que o ar acabe.

**[Jogar agora no navegador](https://joaomarcossilvadev.github.io/lost-in-moon/)**, no computador ou no celular.

![Tela inicial do Lost in Moon](docs/titulo.png)

## O jogo

- **Sobrevivência:** cuide do oxigênio, da energia, da comida e da saúde durante o dia e a noite lunar.
- **Nave:** recupere peças e minérios para consertar seis sistemas. Cada minério tem seu lugar: o ferro sai das rochas, silício, titânio e cristal de hélio só existem nas cavernas, o gelo fica no Planalto Gelado e a obsidiana no Campo de Fumarolas.
- **Base:** a Central libera as estruturas, que só se fabricam perto dela, e liga painéis solares, gerador de ar, estufa, abrigo e depósito. Na oficina saem as brocas, a pistola a laser, as melhorias do traje e o carro lunar.
- **Brocas:** cinco níveis, de aço, ferro, silício, titânio e hélio. Cada minério pede um nível mínimo.
- **Plantio:** ache cápsulas de sementes pelo mapa e cultive na estufa plantas que rendem ar, energia, remédio e cristal.
- **Regiões:** o Planalto Gelado, o Campo de Fumarolas e o Mar de Poeira ficam longe uns dos outros e têm perigos, materiais, cenário e clima próprios: neve, cinza e poeira.
- **Carro lunar:** construa o carro e melhore bateria, baú, broca, cabine e motor. Sem carga, encaixe uma bateria nele.
- **Exploração:** três cavernas, os cinco locais da missão Aurora e um sinal estranho para decifrar.
- **Combate:** bandos de aliens saem do chão na superfície, de três tipos: o corredor, o cuspidor e o cascudo. A pistola a laser, feita na oficina, derrota todos.
- **Criaturas:** nas cavernas, rastejadores cegos caçam pelo barulho, e um enxame de luz mostra os cristais. Na superfície, os espreitadores só saem à noite, chegam pelas costas e temem a lanterna.
- **Perigo crescente:** cada conserto deixa os alertas mais fortes, e a decolagem só sai depois de abastecer a nave sob uma chuva de meteoros.
- **Os Construtores:** quem responde às quatro pedras do sinal abre uma câmara com enigmas de luz e som.
- **Rádio:** pedidos com prazo e recompensa, como mandar amostras, medir pontos do mapa e passar a noite fora.
- **Meteoros:** caem no mapa todo e danificam a nave e as construções. A chave inglesa conserta.
- **Atualização:** o jogo entra na versão nova sozinho, no menu, sem interromper a partida.
- **Perigos:** tempestades solares, meteoros, tremores, fendas, poeira e defeitos no traje.
- **Rejogar:** três dificuldades, que mudam o consumo, os alertas e os materiais que a nave pede, seis finais e 26 conquistas.

| Superfície | Base à noite | Caverna |
|---|---|---|
| ![Astronauta ao lado da nave danificada](docs/superficie.png) | ![Base iluminada durante a noite lunar](docs/base.png) | ![Astronauta dentro de uma caverna](docs/caverna.png) |

## Controles

| Ação | Teclado | Controle (Xbox) | Celular |
|---|---|---|---|
| Andar e dirigir | W A S D | Alavanca esquerda | Arrastar no lado esquerdo |
| Olhar em volta e mover a câmera | Mouse | Automático | Automático |
| Interagir e minerar | E ou botão direito do mouse (segure para minerar) | X | Ação |
| Saltar, ou usar a broca do carro | Espaço | A | Saltar ou Broca |
| Atirar com a pistola a laser | Botão esquerdo do mouse, ou F com mira automática | RT | Laser |
| Consertar o traje, a nave e as construções | R (segure) | LB | Consertar |
| Pôr bateria no carro | R, junto dele | LB | Pôr bateria |
| Fabricar | C | Y | Fabricar |
| Pôr uma construção no chão | O mouse guia; botão direito ou E confirma, Esc cancela | X confirma, B cancela | Ação confirma, Cancelar desiste |
| Usar suprimentos | 1 a 4 | Direcional | Tocar no item |
| Acender sinalizador | 5 | Apertar a alavanca direita | Tocar no item |
| Rádio | T | RB | Rádio |
| Mapa | M | View | Tocar no radar |
| Pausar | Esc | Start | Pausar |

Controles de PlayStation e Nintendo também são reconhecidos, com os nomes dos próprios botões. No celular, o jogo roda só com a tela deitada.

O progresso fica salvo no navegador de cada aparelho, em até três partidas. Em **Partidas salvas**, no menu, dá para guardar uma cópia em arquivo e abri-la em outro navegador ou aparelho. A cópia leva também as conquistas.

## Rodar no computador

Não há nada para instalar ou compilar. Abra o `index.html` no navegador ou, com Python, use um servidor local:

```
python -m http.server 8123
```

Depois, abra <http://localhost:8123>.

## Como o projeto é feito

HTML5 Canvas e JavaScript puro, sem bibliotecas. Os desenhos, a música e a maior parte dos efeitos são gerados por código. São sons gravados: passos, furadeira, alarmes, motor do carro, meteoros, terremoto, decolagem, portas, rádio, jatos das fumarolas e coleta.

| Arquivos em `js/` | Conteúdo |
|---|---|
| `data.js` | Balanceamento, itens, receitas e textos |
| `game.js`, `world.js`, `terrain.js` | Regras do jogo, geração do mundo e do terreno |
| `render.js`, `fx.js`, `space.js`, `art*.js` | Desenho, luz e efeitos |
| `lite.js` | Modo leve, para navegador sem placa de vídeo |
| `rover.js`, `base.js`, `caves.js`, `sites.js` | Carro, base, cavernas e missão Aurora |
| `hazards.js`, `mystery.js`, `endings.js` | Perigos, sinal estranho, finais e conquistas |
| `audio.js`, `sounds.js`, `music.js` | Efeitos sonoros, sons gravados e música |
| `ruin.js`, `creatures.js`, `stalker.js`, `combat.js` | Câmara dos Construtores, criaturas das cavernas, aliens da noite, bandos e pistola a laser |
| `ignition.js` | Abastecimento da nave, o último desafio |
| `ui.js`, `guide.js`, `enter.js` | Painéis, tutorial e entrada na nave |
| `regions.js` | Regiões, fumarolas e redemoinhos |
| `scenery.js` | Cenário próprio de cada região e o que cai do céu |
| `moves.js` | Passos, salto, entrada no carro e recarga com bateria |
| `icons.js` | Ícones da tela |
| `farm.js` | Sementes, plantas e tela da estufa |
| `map.js` | Mapa grande, área explorada e marca do jogador |
| `radio.js` | Pedidos pelo rádio, com prazo e recompensa |
| `saves.js`, `cloud.js` | Partidas salvas, cópia em arquivo e conta Google |
| `pad.js`, `touch.js` | Controle de videogame e toque |

Os scripts são carregados em ordem pelo `index.html` e compartilham o mesmo escopo.

## Salvar na conta Google

O jogo guarda as partidas e conquistas na pasta reservada a aplicativos do Google Drive de cada jogador (permissão `drive.appdata`). Ele não vê nenhum outro arquivo, e não há servidor no meio. Sem configurar, os botões do Google não aparecem.

Para ligar, crie um ID de cliente OAuth do tipo "Aplicativo da Web" no Google Cloud, com a API do Google Drive ativada e os endereços do jogo em "Origens JavaScript autorizadas". Depois, coloque o ID em `Cloud.id`, no `js/cloud.js`. Esse ID é público. A chave secreta do cliente não é usada e não deve ir para o repositório.

## Branches

A `main` é a versão publicada. Nenhuma mudança é feita direto nela:

1. Crie uma branch a partir da `main`: `correcao/nome-do-bug` ou `melhoria/nome-da-ideia`.
2. Faça e teste a mudança na branch.
3. Abra um pull request para a `main`.

A cada publicação, aumente o número em `?v=` no `index.html`. Sem isso, o navegador pode continuar com os arquivos antigos por alguns minutos.
4. Depois do merge, o site é atualizado sozinho.
