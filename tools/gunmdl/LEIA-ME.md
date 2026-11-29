# Modelos das armas (src/gunmdl.js)

Os modelos vêm do Ultimate Gun Pack da Quaternius (CC0): https://quaternius.itch.io/50-lowpoly-guns

Para trocar o modelo de uma arma ou ajustar o encaixe (Node com `three@0.128` e `playwright`):

1. `node conv.js "<pasta FBX>" all.json <arquivos .fbx>`: converte os FBX (faça o mesmo com os acessórios Bipod, Grip, Silencer_1 e Scope_1 em `acc.json`).
2. `node islands.js all.json acc.json isl.json <modelos>`: separa cada modelo em ilhas (peças soltas) e lista as caixas de cada uma.
3. Edite `cfg.js`: modelo, comprimento, ilha do gatilho, peças móveis (`mag`, `slide`, `bolt`, `pump`, `irons`), pintura e mãos.
4. `node fit.js <pasta>`: desenha cada arma no referencial do jogo com as marcas de mão, gatilho, mira e cano.
5. `node prep.js <pasta> ../../src/gunmdl.js`: gera o arquivo do jogo. Depois rode `sh build.sh`.
