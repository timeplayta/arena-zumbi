# Modelos 3D de objetos e personagens (src/propmdl.js)

O jogo não abre `.glb`: cada modelo vira dados dentro do HTML, como as armas (`tools/gunmdl`).

1. Ponha os `.glb` numa pasta, com o nome da peça (`armario.glb`, `porta.glb`, `extintor.glb`...).
   Do gerador meu-3d eles já vêm reduzidos ao limite de triângulos; do Blender, exporte como `.glb`.
2. `python3 tools/glbmdl/glb2jogo.py PASTA --verificar`: mostra triângulos, medidas e avisos sem gravar.
3. Se a frente estiver virada ou o tamanho errado, crie `PASTA/ajustes.json`:
   `{"armario": {"girar": 180, "altura": 2.1}}`.
4. `python3 tools/glbmdl/glb2jogo.py PASTA`: grava `src/propmdl.js`. Depois `sh build.sh` e teste no Zumbi Developer.

No jogo: `PROPMDL.has("armario")`, `PROPMDL.mesh("armario", {w, h, d})` (estica para a caixa da colisão).
Se a peça não existir, `mesh` devolve `null` e o jogo usa a peça feita por código: nunca quebra.
Hoje só o armário do Prédio usa (`towerview.js`, `lockerView`). Precisa: Python 3, numpy e Pillow.
