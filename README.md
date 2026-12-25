# Xadrez del-Rei

Xadrez 3D no navegador, com peças e tabuleiro de madeira.

- Partida contra o Stockfish em oito níveis ou entre duas pessoas no mesmo aparelho
- Relógio com vários ritmos, dicas e opção de desfazer lances
- Treino com 3.900 exercícios em 13 trilhas, com repetição do que você errou
- Câmera ajustável e sons gravados de peças de xadrez reais

## Rodar no computador

Requer [Node.js](https://nodejs.org) 22 ou mais recente.

```
npm install
npm run dev
```

No Windows, também dá para abrir com dois cliques em `Jogar.bat`.

## Licença e créditos

O código está sob a [GPL v3 ou posterior](LICENSE).

- Engine: [Stockfish](https://stockfishchess.org), na versão [Stockfish.js 19.0.2](https://github.com/nmrugg/stockfish.js), GPL v3. Os arquivos em `public/engine` não foram modificados.
- Exercícios: [banco aberto do Lichess](https://database.lichess.org), CC0
- Sons: [JJTaynos](https://freesound.org/s/733927/), [Amatsuuu](https://freesound.org/s/629181/) e [IENBA](https://freesound.org/s/755250/), no Freesound, CC0
- Figuras do tabuleiro 2D: [Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett), GPL v2 ou posterior
- Cavalo: modelo 3D gerado com [TRELLIS](https://github.com/microsoft/TRELLIS)
- Bibliotecas: [three.js](https://threejs.org) e [three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg) (MIT), [chess.js](https://github.com/jhlywa/chess.js) (BSD-2)
