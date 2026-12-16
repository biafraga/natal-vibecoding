# Um presente pra você 🎁

Um presente de Natal interativo feito só de letrinhas, desenhado em Canvas 2D.

- **Puxe o laço** clicando nele: a fita e o laço saem voando.
- **Arraste por cima** pra rasgar o papel (com barulhinho de papel).
- **Toque na caixa** pra abrir a tampa e ver a surpresa: um gatinho, um boneco de neve, um biscoito ou uma estrela com mensagem, todos desenhados com letras, igual ao presente.
- Toque de novo pra outra surpresa, ou **↻** pra embrulhar de novo.
- Seis temas de cor na barrinha de baixo (o tema e o som ficam salvos no navegador).

Visual inspirado em [A Christmas Tree in Text](https://github.com/thedesignely/christmas-tree-in-text), da [@thedesignely](https://www.instagram.com/thedesignely/).

## Atalhos

| Tecla | O que faz |
|---|---|
| Espaço ou Enter | próximo passo |
| R | embrulhar de novo |
| M | liga/desliga o som |
| 1 a 6 | troca o tema |

## Rodar no computador

Precisa do [Node.js](https://nodejs.org) 20 ou mais novo.

```sh
npm install
npm run dev
```

Abre o endereço que aparecer no terminal (normalmente http://localhost:5173).

`npm run build` confere os tipos do TypeScript e gera a versão final na pasta `dist/`.

## Como o código está organizado

```
src/
  main.ts        etapas do presente, mouse/toque, teclado e o loop de animação
  gift.ts        a grade de letras do presente (papel, fita, caixa, laço) e o rasgo
  particles.ts   letrinhas soltas voando (papel, fita, confete)
  surprise.ts    as surpresas (cada desenho é uma função de formas) e a grade de letras delas
  sprites.ts     letras prontas como imagenzinhas, pra copiar rápido
  snow.ts        neve de símbolos no fundo
  sound.ts       sons gerados no navegador (chiado de papel contínuo, fita, sininho)
  theme.ts       os 6 temas e a transição suave de cor
  controls.ts    botões e textos em HTML
  math.ts        funções pequenas de matemática e cor
  style.css      visual da página e da barrinha de controles
```
