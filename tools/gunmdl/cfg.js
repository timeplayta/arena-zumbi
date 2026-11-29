// encaixe de cada arma do jogo num modelo da Quaternius (CC0).
// L = comprimento total (m); trig = ilha do gatilho, ancorada em 'anchor' (u, v do gatilho no referencial da arma);
// parts = ilhas das peças que se mexem; camo = materiais que recebem a pintura escolhida pelo jogador;
// fist = mão direita [u, v, ângulo, opções]; lh = mão esquerda; optic = u da mira red dot; acc = acessório do encaixe "grip"
module.exports = {
  p45: { model: "Pistol_1", L: 0.24, hip: [0.15, -0.122, -0.38], trig: 16, anchor: [0.024, -0.007], sight: 18, parts: { slide: "y>=42" }, camo: ["DarkMetal"],
    fist: [-0.013, -0.028, 0.31, { wd: 0.033, armX: 1.35, trig: [0.024, -0.007], fw: 0.011 }],
    lh: ["support", -0.004, -0.048, 0.022, { x: -0.022, armX: 0.9 }], lhRot: [0.2, 0, 0.5], optic: 0.02 },
  smg: { model: "SubmachineGun_2", L: 0.62, trig: 10, anchor: [0.017, -0.016], sight: 22, parts: { mag: [13] }, camo: ["DarkMetal"],
    fist: [-0.045, -0.06, 0.24, { wd: 0.034, armX: 1.3, trig: [0.017, -0.016], fw: 0.012 }],
    lh: ["support", 0.19, null, null, { armX: 0.8 }], guard: 3, optic: 0.03, acc: "Grip" },
  ax4: { model: "AssaultRifle2_1", L: 0.84, trig: 6, anchor: [0.004, -0.022], sight: 17, parts: { mag: [10], irons: [4, 17] }, camo: ["Main", "MainLight"],
    fist: [-0.06, -0.066, 0.43, { wd: 0.03, armX: 1.35, trig: [0.004, -0.022], fw: 0.012 }],
    lh: ["support", 0.25, 0.03, 0.03, { armX: 0.8 }], optic: 0.03, acc: "Grip" },
  brutus: { model: "Shotgun_1", L: 0.98, trig: 4, anchor: [-0.005, -0.005], sight: 10, parts: { pump: [8] }, camo: ["LightMetal"],
    fist: [-0.06, -0.012, 0.75, { wd: 0.034, armX: 1.45 }],
    lh: ["support", 0.285, null, null, { armX: 0.8, pump: true }], guard: 8, optic: 0.05, acc: "choke" },
  falcao: { model: "SniperRifle_3", L: 1.2, trig: 3, anchor: [0.006, -0.058], scope: 1, parts: { bolt: [4] }, camo: ["Green"],
    fist: [-0.075, -0.08, 0.1, { wd: 0.036, armX: 1.2, trig: [0.006, -0.058], fw: 0.012 }],
    lh: ["support", 0.22, -0.02, 0.028, { armX: 0.8 }], optic: null, acc: "Bipod" },
  revolver: { model: "Revolver_5", L: 0.31, trig: 7, anchor: [0.004, -0.017], sight: 6, parts: {}, camo: ["LightMetal"],
    fist: [-0.048, -0.038, 0.3, { wd: 0.034, armX: 1.35, trig: [0.004, -0.017], fw: 0.011 }],
    lh: ["support", -0.042, -0.065, 0.022, { x: -0.022, armX: 0.9 }], lhRot: [0.2, 0, 0.5], optic: 0.0 },
  titan: { model: "Bullpup_1", L: 0.9, trig: 15, anchor: [0.03, -0.014], railTop: true, parts: { mag: [3] }, camo: ["Main", "MainLight"],
    fist: [-0.035, -0.074, 0.3, { wd: 0.034, armX: 1.3, trig: [0.03, -0.014], fw: 0.012 }],
    lh: ["vgrip", 30], optic: 0.0, acc: "Bipod", addIrons: [-0.06, 0.33] },
};
