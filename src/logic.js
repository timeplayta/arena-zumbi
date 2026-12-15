// ==LOGIC-START==
const Logic = (function () {
  let ARENA = 22;
  const ARENA0 = 22, WALL_H = 3.6, EYE_H = 1.7, STEP = 0.5, HEAD_ROOM = 1.85, CROUCH_DROP = 0.55, PLAYER_R = 0.38, ZOMBIE_R = 0.36;
  const PLAYER_SPEED = 4.6, SPRINT_MULT = 1.65;
  const RUN_SHOOT_MULT = 1.3, RUN_SHOOT_SPREAD = 1.7, RUN_SHOOT_RECOIL = 1.5, RUN_RAISE = 0.14;   // atirando enquanto corre: mais lento que a corrida, arma volta ao centro em 0,14 s, recuo pior
  const ZOMBIE_RESPAWN = 5;                                   // infecção: segundos até o infectado abatido voltar
  // parâmetros da IA dos bots: escolhidos por busca em partidas simuladas de Infecção (11 bots, mapa Itália); treino de 10/12/2026 no PC do dono (ArenaZumbi-Treino): vitórias dos humanos 69% -> 86%, abates 1,7 -> 3,3 (200 partidas de prova)
  const POT = { speed: 13, lift: 3, grav: 12, cd: 0.8, fire: { r: 3, dur: 6, dps: 100, after: 1.5 }, heal: { r: 3.5, dur: 6, hps: 16 }, smoke: { r: 3.4, dur: 18 }, frag: { fuse: 1.6, r: 6, dmg: 100 } };   // frag: granada explosiva (sala personalizada)   // smoke: granada de fumaça (sala personalizada)
  const BOT_AI = { samples: 10, roamR: 47.42, wz: 1.92, wh: 0.14, wHigh: 0.79, roamT: 6.81, boostR: 25, stand: 8.36, flee: 4.31, sprint: 4.51, away: 7.94, range: 40, camp: true, spotMode: "mix", spread: 12, group: 3, gap: 4.66, moveErr: 2.06, fireVar: 0.81, clawR: 1.59, zSprint: 6.13, zStam: 1, zRepath: 1.08, zSense: 40, zMemory: 3.37, fov: 2.1, hear: 2.5, hMemory: 4, scan: 3.5, zShotHear: 22, zCall: 15 };   // treino 02/11: campo de visão de 120° (fov), ouvem só de perto (hear) e tiros (zShotHear); ~50% de vitória para cada lado (48 partidas só de bots)
  const ZOMBIE_SPEED = 1.1;                                    // infecção: infectado anda/corre 10% mais rápido que o humano
  const KNIFE_SPEED = ZOMBIE_SPEED;                            // faca na mão: mesma velocidade do infectado (andando e correndo)
  const CLAW_HITS = 4, CLAW_HITS_VEST = 6, CLAW_HEAVY_W = 1.5;  // infecção: humano sem colete cai com 4 golpes, com colete com 6; o golpe pesado (botão direito) vale 1,5
  const CLAW_CD = 1.0, CLAW_CD_HEAVY = 1.15;                  // golpe normal (botão esquerdo) 1,0 s · golpe pesado (botão direito) 1,15 s                                       // infecção: intervalo entre ataques do infectado (s)
  const ATTACK_RANGE = 1.25, ZOMBIE_SEP = 0.75, RANGE = 90;
  const BODY_R = 0.34, BODY_H = 1.5, HEAD_Z = 1.67, HEAD_R = 0.21, LEG_H = 0.8;
  const MELEE_RANGE = 1.9, MELEE_CD = 0.75, MELEE_DMG = 55, SWITCH_TIME = 0.45;

  // ---------------- armas ----------------
  // range: dano total até 'full' metros; cai linearmente até 'min' (fração) em 'end'; some em 'max'.
  // rec: recuo em GRAUS por tiro — v (vertical), h (horizontal aleatório), bias (puxa p/ a direita), climb (sobe mais em rajada longa),
  //      build (quanto cada tiro "esquenta" o recuo), perm (fração que fica na mira e precisa ser puxada p/ baixo),
  //      rec (velocidade de recuperação da câmera), settle (velocidade com que o recuo acumulado esfria).
  const WEAPONS = {
    p45: { id: "p45", name: "P45 Marshal", cls: "Pistola", kind: "pistol", auto: false, modes: ["semi"],
      desc: "Pistola .45 confiável. Rápida de sacar, boa de reserva.",
      mag: 12, extMag: 18, reserve: 84, maxRes: 144, ammoPick: 24, dmg: 40, pellets: 1, delay: 0.2,
      reload: 1.3, reloadEmpty: 1.6, spread: 0.0035, move: 0.01, shot: 0.035, ads: 0.45,
      head: 3, knock: 0.12, range: { full: 10, end: 38, min: 0.45, max: 55 },
      rec: { v: 2.1, h: 0.45, bias: 0, climb: 0.55, build: 0.4, perm: 0.35, rec: 11, settle: 3.2 }, pierce: 0, fov: 70, speed: 1.0, adsSpeed: 0.8,
      attach: ["sil", "ext", "optic"], gripLabel: null, flash: 0.16, },
    smg: { id: "smg", name: "Vespa SMG-9", cls: "Submetralhadora", kind: "smg", auto: true, modes: ["auto", "semi"],
      desc: "Cadência altíssima e mobilidade. Perde força à distância.",
      mag: 32, extMag: 45, reserve: 160, maxRes: 256, ammoPick: 48, dmg: 21, pellets: 1, delay: 0.068,
      reload: 1.7, reloadEmpty: 2.0, spread: 0.006, move: 0.016, shot: 0.03, ads: 0.5,
      head: 2.5, knock: 0.04, range: { full: 8, end: 34, min: 0.38, max: 50 },
      rec: { v: 0.8, h: 0.6, bias: 0.12, climb: 1.2, build: 0.07, perm: 0.4, rec: 8.5, settle: 1.8 }, pierce: 0, fov: 72, speed: 1.05, adsSpeed: 0.8,
      attach: ["sil", "ext", "optic", "grip"], gripLabel: "Empunhadura vertical", flash: 0.15, },
    ax4: { id: "ax4", name: "Fuzil AX-4", cls: "Fuzil de assalto", kind: "rifle", auto: true, modes: ["auto", "semi", "burst"],
      desc: "Equilibrado em tudo. Boa escolha para quem está começando.",
      mag: 30, extMag: 40, reserve: 150, maxRes: 240, ammoPick: 40, dmg: 34, pellets: 1, delay: 0.095,
      reload: 2.0, reloadEmpty: 2.4, spread: 0.004, move: 0.014, shot: 0.03, ads: 0.4,
      head: 3, knock: 0.08, range: { full: 24, end: 62, min: 0.62, max: 95 },
      rec: { v: 1.15, h: 0.5, bias: 0.08, climb: 1.25, build: 0.06, perm: 0.4, rec: 7, settle: 1.6 }, pierce: 0, fov: 62, speed: 0.95, adsSpeed: 0.65,
      attach: ["sil", "ext", "optic", "grip"], gripLabel: "Empunhadura vertical", flash: 0.2, },
    brutus: { id: "brutus", name: "Brutus 12", cls: "Escopeta", kind: "shotgun", auto: false, modes: ["pump"], shell: true, pump: true,
      desc: "Nove projéteis por tiro. Devastadora de perto, recarga cartucho a cartucho.",
      mag: 6, extMag: 8, reserve: 36, maxRes: 60, ammoPick: 8, dmg: 15, pellets: 9, delay: 0.85,
      reload: 0.5, reloadStart: 0.45, reloadEmpty: 0.5, spread: 0.06, move: 0.008, shot: 0, ads: 0.75,
      head: 2, knock: 0.07, range: { full: 4, end: 17, min: 0.15, max: 32 },
      rec: { v: 6.8, h: 1.2, bias: 0, climb: 0, build: 0.5, perm: 0.25, rec: 4.5, settle: 2 }, pierce: 0, fov: 75, speed: 0.9, adsSpeed: 0.7,
      attach: ["ext", "optic", "grip"], gripLabel: "Choke (agrupa os tiros)", flash: 0.32, },
    falcao: { id: "falcao", name: "Falcão .308", cls: "Rifle de precisão", kind: "sniper", auto: false, modes: ["bolt"], bolt: true, scope: true,
      desc: "Um tiro, uma baixa. Perfura até três alvos. Segure Shift para prender a respiração.",
      mag: 5, extMag: 8, reserve: 30, maxRes: 55, ammoPick: 8, dmg: 150, pellets: 1, delay: 1.15,
      reload: 2.6, reloadEmpty: 2.9, spread: 0.025, move: 0.05, shot: 0, ads: 0.03,
      head: 2.5, knock: 0.5, range: { full: 40, end: 95, min: 0.82, max: 140 },
      rec: { v: 5.6, h: 0.5, bias: 0, climb: 0, build: 0.5, perm: 0.3, rec: 3.6, settle: 2 }, pierce: 2, fov: 14, speed: 0.85, adsSpeed: 0.55,
      attach: ["sil", "ext", "grip"], gripLabel: "Apoio ajustável", flash: 0.3, },
    // ---- armas vendidas na loja ----
    revolver: { id: "revolver", name: "Revólver Trovão .50", cls: "Revólver", kind: "pistol", auto: false, modes: ["semi"], shop: true, cyl: true,
      desc: "Seis tiros de pura força. Uma bala na cabeça derruba qualquer zumbi comum; o coice é brutal.",
      mag: 6, extMag: 8, reserve: 36, maxRes: 60, ammoPick: 12, dmg: 110, pellets: 1, delay: 0.5,
      reload: 2.6, reloadEmpty: 2.6, spread: 0.003, move: 0.012, shot: 0.04, ads: 0.35,
      head: 2.6, knock: 0.35, range: { full: 18, end: 55, min: 0.5, max: 80 },
      rec: { v: 4.4, h: 0.9, bias: 0, climb: 0.3, build: 0.6, perm: 0.3, rec: 6, settle: 2.5 }, pierce: 1, fov: 66, speed: 0.98, adsSpeed: 0.75,
      attach: ["ext", "optic"], gripLabel: null, flash: 0.32, },
    titan: { id: "titan", name: "Titã M-60", cls: "Metralhadora leve", kind: "lmg", auto: true, modes: ["auto"], shop: true,
      desc: "Cinto de 100 balas e fogo de supressão. Pesada e lenta para recarregar, mas ninguém passa.",
      mag: 100, extMag: 150, reserve: 300, maxRes: 500, ammoPick: 80, dmg: 30, pellets: 1, delay: 0.082,
      reload: 5.2, reloadEmpty: 5.6, spread: 0.0055, move: 0.02, shot: 0.028, ads: 0.45,
      head: 2.5, knock: 0.07, range: { full: 22, end: 65, min: 0.58, max: 100 },
      rec: { v: 1.35, h: 0.7, bias: 0.1, climb: 1.3, build: 0.05, perm: 0.45, rec: 5.5, settle: 1.4 }, pierce: 0, fov: 64, speed: 0.82, adsSpeed: 0.55,
      attach: ["sil", "ext", "optic", "grip"], gripLabel: "Bipé rebatível", flash: 0.28, },
    // ---- mais armas da loja (29/11/2026) ----
    ak47: { id: "ak47", name: "Kalash K-47", cls: "Fuzil de assalto", kind: "rifle", auto: true, modes: ["auto", "semi"], shop: true,
      desc: "O clássico de coronha de madeira. Bate forte e atravessa um zumbi, mas o coice sobe rápido.",
      mag: 30, extMag: 40, reserve: 150, maxRes: 240, ammoPick: 40, dmg: 42, pellets: 1, delay: 0.105,
      reload: 2.3, reloadEmpty: 2.7, spread: 0.0048, move: 0.016, shot: 0.034, ads: 0.42,
      head: 3, knock: 0.1, range: { full: 26, end: 66, min: 0.62, max: 100 },
      rec: { v: 1.6, h: 0.75, bias: 0.12, climb: 1.4, build: 0.08, perm: 0.45, rec: 6.5, settle: 1.5 }, pierce: 1, fov: 62, speed: 0.93, adsSpeed: 0.62,
      attach: ["sil", "ext", "optic", "grip"], gripLabel: "Empunhadura vertical", flash: 0.24, },
    k74: { id: "k74", name: "Kalash Curta K-74U", cls: "Carabina compacta", kind: "rifle", auto: true, modes: ["auto", "semi"], shop: true,
      desc: "A AK curta: leve, rápida e boa para corredor apertado. Espalha mais à distância.",
      mag: 30, extMag: 40, reserve: 150, maxRes: 240, ammoPick: 40, dmg: 30, pellets: 1, delay: 0.078,
      reload: 1.9, reloadEmpty: 2.3, spread: 0.0058, move: 0.013, shot: 0.032, ads: 0.45,
      head: 2.8, knock: 0.07, range: { full: 16, end: 48, min: 0.5, max: 75 },
      rec: { v: 1.25, h: 0.7, bias: 0.1, climb: 1.3, build: 0.07, perm: 0.4, rec: 7.5, settle: 1.7 }, pierce: 0, fov: 66, speed: 1.0, adsSpeed: 0.72,
      attach: ["sil", "ext", "optic", "grip"], gripLabel: "Empunhadura vertical", flash: 0.22, },
    bull: { id: "bull", name: "Corvo B-24", cls: "Fuzil bullpup", kind: "rifle", auto: true, modes: ["auto", "semi", "burst"], shop: true,
      desc: "Carregador atrás do gatilho: cano longo num corpo curto. O mais preciso dos fuzis, com pouco recuo.",
      mag: 30, extMag: 42, reserve: 150, maxRes: 240, ammoPick: 40, dmg: 32, pellets: 1, delay: 0.085,
      reload: 2.4, reloadEmpty: 2.8, spread: 0.0032, move: 0.012, shot: 0.026, ads: 0.38,
      head: 3, knock: 0.08, range: { full: 28, end: 70, min: 0.65, max: 100 },
      rec: { v: 0.95, h: 0.4, bias: 0.05, climb: 1.1, build: 0.05, perm: 0.35, rec: 7.5, settle: 1.8 }, pierce: 0, fov: 58, speed: 0.97, adsSpeed: 0.68,
      attach: ["sil", "ext", "optic", "grip"], gripLabel: "Empunhadura vertical", flash: 0.18, },
    pdw: { id: "pdw", name: "Mosca PDW-7", cls: "Submetralhadora compacta", kind: "smg", auto: true, modes: ["auto", "semi"], shop: true,
      desc: "Pequena e furiosa: 40 balas e a maior cadência do arsenal. Quase não sobe, mas cada bala é fraca.",
      mag: 40, extMag: 50, reserve: 200, maxRes: 300, ammoPick: 60, dmg: 17, pellets: 1, delay: 0.052,
      reload: 1.6, reloadEmpty: 1.9, spread: 0.0055, move: 0.014, shot: 0.026, ads: 0.5,
      head: 2.5, knock: 0.03, range: { full: 9, end: 32, min: 0.35, max: 48 },
      rec: { v: 0.6, h: 0.5, bias: 0.08, climb: 1.0, build: 0.05, perm: 0.35, rec: 9, settle: 2 }, pierce: 0, fov: 72, speed: 1.08, adsSpeed: 0.85,
      attach: ["sil", "ext", "optic", "grip"], gripLabel: "Empunhadura vertical", flash: 0.13, },
    g18: { id: "g18", name: "Ferrão G-18", cls: "Pistola automática", kind: "pistol", auto: true, modes: ["auto", "semi"], shop: true,
      desc: "Pistola que dispara em rajada contínua. Esvazia o carregador num piscar de olhos; segure firme.",
      mag: 20, extMag: 33, reserve: 120, maxRes: 200, ammoPick: 40, dmg: 22, pellets: 1, delay: 0.055,
      reload: 1.4, reloadEmpty: 1.7, spread: 0.006, move: 0.012, shot: 0.04, ads: 0.55,
      head: 2.6, knock: 0.05, range: { full: 8, end: 30, min: 0.35, max: 45 },
      rec: { v: 1.0, h: 0.9, bias: 0.15, climb: 1.5, build: 0.09, perm: 0.45, rec: 8, settle: 2 }, pierce: 0, fov: 72, speed: 1.02, adsSpeed: 0.85,
      attach: ["sil", "ext", "optic"], gripLabel: null, flash: 0.15, },
    deagle: { id: "deagle", name: "Águia .50", cls: "Pistola pesada", kind: "pistol", auto: false, modes: ["semi"], shop: true,
      desc: "Sete tiros de .50 numa pistola. Atravessa um zumbi e derruba o que vem atrás; o coice levanta a mão.",
      mag: 7, extMag: 10, reserve: 49, maxRes: 84, ammoPick: 14, dmg: 85, pellets: 1, delay: 0.38,
      reload: 1.8, reloadEmpty: 2.1, spread: 0.0035, move: 0.014, shot: 0.045, ads: 0.4,
      head: 2.7, knock: 0.3, range: { full: 16, end: 50, min: 0.5, max: 75 },
      rec: { v: 4.0, h: 1.0, bias: 0, climb: 0.4, build: 0.6, perm: 0.3, rec: 6, settle: 2.5 }, pierce: 1, fov: 68, speed: 0.98, adsSpeed: 0.78,
      attach: ["sil", "ext", "optic"], gripLabel: null, flash: 0.3, },
  };
  const WEAPON_ORDER = ["p45", "g18", "deagle", "smg", "pdw", "ax4", "k74", "ak47", "bull", "brutus", "falcao", "revolver", "titan"];

  // mix: tipos de zumbi comum por onda · run/brute = [onda inicial, chance base, + por onda, chance máxima (, brutamontes vivos no máximo)]
  // smart: fração dos zumbis que contorna containers e prédios (campo de fluxo) · flank: cercam o jogador por lados diferentes · big: mapa grande
  const DIFF = {
    easy: { name: "Recruta", sub: "Zumbis mais fracos e lentos, munição de sobra.", hp: 0.75, speed: 0.9, dmg: 0.6, ammo: 1.4, count: 0.8, heal: 35, score: 0.8, coin: 0.5, drop: 1,
      giants: { from: 8, every: 4, extra: 99, maxAlive: 1 }, mix: { run: [4, 0.08, 0.02, 0.25], brute: [6, 0.03, 0.01, 0.08, 1] }, smart: 0 },
    normal: { name: "Soldado", sub: "A experiência padrão da arena, com um gigante de vez em quando.", hp: 1, speed: 1, dmg: 1, ammo: 1, count: 1, heal: 25, score: 1, coin: 1, drop: 1,
      giants: { from: 6, every: 4, extra: 99, maxAlive: 1 }, elite: { tank: { from: 10, every: 5, grow: 99, cap: 1, max: 1 } },
      mix: { run: [3, 0.12, 0.03, 0.4], brute: [5, 0.04, 0.02, 0.16, 2] }, smart: 0.3 },
    hard: { name: "Veterano", sub: "Zumbis com 60% mais vida e mais rápidos. Gigantes, o Colosso Blindado e o Mestre da Katana nas ondas avançadas.", hp: 1.6, speed: 1.1, dmg: 1.4, ammo: 0.8, count: 1.25, heal: 15, score: 1.4, coin: 1.5, drop: 1,
      giants: { from: 5, every: 3, extra: 12, maxAlive: 1 }, elite: { tank: { from: 7, every: 4, grow: 99, cap: 1, max: 1 }, samurai: { from: 9, every: 4, grow: 99, cap: 1, max: 1 } },
      mix: { run: [2, 0.18, 0.035, 0.45], brute: [4, 0.06, 0.02, 0.2, 2] }, smart: 0.6 },
    nightmare: { name: "Pesadelo", sub: "Zumbis com 140% mais vida, hordas cheias de corredores e brutamontes, gigantes e chefes desde cedo.", hp: 2.4, speed: 1.2, dmg: 2, ammo: 0.6, count: 1.6, heal: 8, score: 2, coin: 2.2, drop: 0.85,
      giants: { from: 4, every: 2, extra: 8, maxAlive: 2 }, elite: { tank: { from: 4, every: 3, grow: 8, cap: 1, max: 1 }, samurai: { from: 6, every: 3, grow: 8, cap: 1, max: 1 } },
      mix: { run: [1, 0.28, 0.04, 0.55], brute: [2, 0.1, 0.025, 0.26, 3] }, smart: 1 },
    extremo: { name: "Extremo", sub: "Mapa grande com prédios, zumbis que contornam obstáculos e cercam você, Colosso Blindado e Mestre da Katana. Quase impossível.", hp: 3, speed: 1.25, dmg: 2.6, ammo: 0.55, count: 1.75, heal: 5, score: 3, coin: 3.5, drop: 1.7, extreme: 1,
      giants: { from: 3, every: 3, extra: 9, maxAlive: 1 }, elite: { tank: { from: 2, every: 2, grow: 4, cap: 2, max: 1 }, samurai: { from: 3, every: 2, grow: 3, cap: 2, max: 2 } },
      mix: { run: [1, 0.35, 0.04, 0.6], brute: [1, 0.12, 0.025, 0.3, 4] }, smart: 1, flank: 1, big: true },
    apocalipse: { name: "Apocalipse", sub: "O fim. Mapa grande, os zumbis mais espertos e todos os chefes, até o Espectro e o Lenhador, chegando aos poucos.", hp: 3.8, speed: 1.35, dmg: 3.4, ammo: 0.5, count: 2, heal: 0, score: 5, coin: 5, drop: 1.9, extreme: 2,
      giants: { from: 2, every: 2, extra: 6, maxAlive: 2 },
      elite: { tank: { from: 3, every: 2, grow: 3, cap: 2, max: 2 }, samurai: { from: 4, every: 2, grow: 3, cap: 3, max: 2 }, wraith: { from: 6, every: 3, grow: 4, cap: 1, max: 1 }, lumber: { from: 8, every: 4, grow: 99, cap: 1, max: 1 } },
      mix: { run: [1, 0.4, 0.04, 0.65], brute: [1, 0.15, 0.03, 0.32, 5] }, smart: 1, flank: 1.5, big: true },
  };
  const DIFF_ORDER = ["easy", "normal", "hard", "nightmare", "extremo", "apocalipse"];
  // vida base dos zumbis especiais (cresce por onda; o escudo, a esquiva e a invisibilidade compensam)
  const ELITE = {
    tank: { hp: 2400, grow: 170, speed: 0.95, dmg: 1.7, pts: 1500, coins: 40, s: [1.9, 2.0] },
    samurai: { hp: 1300, grow: 110, speed: 2.5, dmg: 1.5, pts: 800, coins: 25, s: [0.97, 1.0] },
    wraith: { hp: 1500, grow: 140, speed: 9.5, dmg: 1, pts: 2000, coins: 60, s: [1.27, 1.29] },
    lumber: { hp: 7000, grow: 450, speed: 1.75, dmg: 1, pts: 4000, coins: 120, s: [3.2, 3.3], min: 7000 },   // Lenhador: o dobro do zumbi comum, machado de duas mãos
  };

  // golpes do Mestre da Katana: preparo, golpe, recuperação (s), alcance e avanço (m), cone de acerto e multiplicador de dano
  const SAM = {
    slash: { wind: 0.38, strike: 0.2, rec: 0.45, reach: 2.7, lunge: 2.4, cone: 0.5, dmg: 1 },
    over: { wind: 0.55, strike: 0.16, rec: 0.55, reach: 2.5, lunge: 1.6, cone: 0.7, dmg: 1.35 },
    thrust: { wind: 0.45, strike: 0.14, rec: 0.65, reach: 3.9, lunge: 4.2, cone: 0.85, dmg: 1.15 },
  };

  // [cx, cy, largura_x, largura_y, altura, tipo]
  const OBSTACLES = [
    // carros abandonados
    [-9.0, -6.0, 4.4, 1.9, 1.5, "car"], [9.5, 7.5, 1.9, 4.4, 1.5, "car"],
    [13.0, -12.0, 4.4, 1.9, 1.5, "car"], [-13.5, 11.0, 1.9, 4.4, 1.5, "car"],
    // contêineres
    [-3.0, 13.5, 6.1, 2.5, 2.6, "container"], [6.0, -9.5, 6.1, 2.5, 2.6, "container"],
    [16.5, 1.5, 2.5, 6.1, 2.6, "container"], [-18.0, -8.0, 2.5, 6.1, 2.6, "container"],
    // caixotes
    [-5.2, -8.4, 1.4, 1.4, 1.2, "crate"], [10.3, 3.2, 1.4, 1.4, 1.3, "crate"],
    [-19.0, 11.0, 2.0, 2.0, 1.6, "crate"], [13.5, -7.0, 2.0, 2.0, 1.6, "crate"],
    // caçambas de lixo
    [18.5, 12.5, 1.2, 2.0, 1.4, "dumpster"], [-20.0, 3.0, 1.2, 2.0, 1.4, "dumpster"],
    // colunas de concreto quebradas
    [0.0, 6.0, 1.3, 1.3, 3.2, "pillar"], [-11.0, -14.0, 1.3, 1.3, 3.2, "pillar"],
    [12.0, 14.0, 1.3, 1.3, 3.2, "pillar"], [-15.0, 2.0, 1.3, 1.3, 3.2, "pillar"],
    // sacos de areia
    [-3.0, -0.5, 3.0, 0.9, 1.0, "sandbag"], [7.5, -2.5, 0.9, 3.0, 1.0, "sandbag"],
    [-8.0, 7.0, 3.0, 0.9, 1.0, "sandbag"],
    // barris
    [4.0, 1.5, 0.8, 0.8, 1.0, "barrel"], [-5.0, 3.0, 0.8, 0.8, 1.0, "barrel"],
    [-4.0, -12.5, 0.8, 0.8, 1.0, "barrel"], [17.0, -5.0, 0.8, 0.8, 1.0, "barrel"],
    [-19.0, 15.5, 0.8, 0.8, 1.0, "barrel"],
  ];
  const LAMPS = [
    [-16, -16, 0.3, 0.3, 4.2, "lamp"], [16, -16, 0.3, 0.3, 4.2, "lamp"],
    [-16, 16, 0.3, 0.3, 4.2, "lamp"], [16, 16, 0.3, 0.3, 4.2, "lamp"],
    [0, -17, 0.3, 0.3, 4.2, "lamp"], [0, 18, 0.3, 0.3, 4.2, "lamp"],
  ];
  function mkBoxes(a, obst, lamps) {
    const t = 1.0;
    const b = [
      [-a - t, a + t, a, a + t, WALL_H], [-a - t, a + t, -a - t, -a, WALL_H],
      [a, a + t, -a, a, WALL_H], [-a - t, -a, -a, a, WALL_H],
    ];
    for (const o of obst.concat(lamps)) b.push([o[0] - o[2] / 2, o[0] + o[2] / 2, o[1] - o[3] / 2, o[1] + o[3] / 2, o[4]]);
    for (const q of b) q[5] = 0;                                         // base no chão
    return b;
  }
  const ARENA_BOXES = mkBoxes(ARENA0, OBSTACLES, LAMPS);

  // ---------- mapa grande (Extremo e Apocalipse): ~3x a área da arena, com prédios no meio ----------
  const BIG = (function () {
    const A = 38, obst = [], lamps = [];
    const free = (x, y, w, d, m, list) => {
      if (Math.abs(x) + w / 2 > A - 1.5 || Math.abs(y) + d / 2 > A - 1.5 || Math.hypot(x, y + 4) < 7) return false;
      for (const o of list || obst) if (Math.abs(o[0] - x) < (o[2] + w) / 2 + m && Math.abs(o[1] - y) < (o[3] + d) / 2 + m) return false;
      return true;
    };
    // prédios: [x, y, largura x, largura y, altura]
    for (const b of [[-22, -21, 11, 9, 15], [23, -20, 9, 12, 18], [-21, 22, 10, 10, 13], [22, 23, 12, 9, 16], [1, 29, 14, 6, 11], [-29, 1, 6, 14, 12], [29, 3, 6, 12, 14], [3, -29, 12, 6, 10]])
      obst.push([b[0], b[1], b[2], b[3], b[4], "building"]);
    // a arena original, espalhada
    for (const o of OBSTACLES) { const x = o[0] * 1.55, y = o[1] * 1.55; if (free(x, y, o[2], o[3], 1.6)) obst.push([x, y, o[2], o[3], o[4], o[5]]); }
    // mais obstáculos sorteados (semente fixa: todos os jogadores veem o mesmo mapa)
    let sd = 4242; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const K = [["container", 6.1, 2.5, 2.6], ["container", 2.5, 6.1, 2.6], ["car", 4.4, 1.9, 1.5], ["car", 1.9, 4.4, 1.5], ["crate", 1.4, 1.4, 1.2], ["crate", 2, 2, 1.6],
      ["sandbag", 3, 0.9, 1], ["sandbag", 0.9, 3, 1], ["barrel", 0.8, 0.8, 1], ["dumpster", 1.2, 2, 1.4], ["pillar", 1.3, 1.3, 3.2]];
    for (let i = 0, n = 0; n < 30 && i < 800; i++) { const k = K[Math.floor(r() * K.length)], x = (r() * 2 - 1) * (A - 3), y = (r() * 2 - 1) * (A - 3); if (free(x, y, k[1], k[2], 2.4)) { obst.push([x, y, k[1], k[2], k[3], k[0]]); n++; } }
    // postes: o mesmo número de luzes da arena (trocar a quantidade de luzes recompila os shaders e trava)
    for (const o of LAMPS) {
      let x = o[0] * 1.8, y = o[1] * 1.8;
      for (let k = 0; k < 12 && !free(x, y, 0.3, 0.3, 1.2); k++) { x += x > 0 ? -1.5 : 1.5; y += k % 2 ? 1.2 : -1.2; }
      lamps.push([x, y, o[2], o[3], o[4], o[5]]);
    }
    return { A, obst, lamps, boxes: mkBoxes(A, obst, lamps) };
  })();

  // ---------- mapa do Porto (salas personalizadas, só jogador contra jogador) ----------
  // 48 x 48 m, simétrico pelo centro: cada lado tem as mesmas coberturas. 8 áreas de nascimento (S, N, O, L e cantos).
  const PVP = (function () {                                          // sala personalizada: 72 x 72 m, simétrico girando meia volta (time 1 em cima à esquerda, time 2 embaixo à direita)
    const A = 36, center = [                                         // no centro
      [0, 0, 7, 7, 5, "building"],                    // prédio do meio: corta a visão na diagonal entre os spawns
      [0, 28, 6.1, 2.5, 2.6, "container"], [0, -28, 6.1, 2.5, 2.6, "container"],
      [0, 15, 2, 2, 1.6, "crate"], [0, -15, 2, 2, 1.6, "crate"],
    ], half = [                                                      // lado esquerdo (x < 0); o outro lado é o mesmo girado meia volta
      // perto do spawn do time 1 (-29, 29), canto superior esquerdo
      [-21.5, 28.5, 2.5, 6.1, 2.6, "container"], [-26, 20.5, 2, 2, 1.6, "crate"], [-31.5, 20, 1.4, 1.4, 1.2, "crate"],
      [-16.5, 33, 3, 0.9, 1, "sandbag"], [-33, 24.5, 0.8, 0.8, 1, "barrel"],
      // corredor de cima até o meio
      [-11, 31, 4.4, 1.9, 1.5, "car"], [-8.5, 23.5, 0.8, 0.8, 1, "barrel"], [-14.5, 21, 1.2, 2, 1.4, "dumpster"], [-7, 17, 3, 0.9, 1, "sandbag"],
      // meio-esquerda
      [-25, 9, 8, 6, 5, "building"], [-12.5, 11.5, 6.1, 2.5, 2.6, "container"], [-6.5, 5, 3, 0.9, 1, "sandbag"],
      [-31.5, -1.5, 0.9, 3, 1, "sandbag"], [-16.5, 3.5, 2, 2, 1.6, "crate"], [-8.5, -1.5, 1.4, 1.4, 1.2, "crate"], [-19.5, -3, 1.3, 1.3, 3.2, "pillar"],
      [-32, 13, 2.5, 6.1, 2.6, "container"], [-12, -8, 4.4, 1.9, 1.5, "car"],
      // baixo-esquerda (canto neutro)
      [-24.5, -13, 2.5, 6.1, 2.6, "container"], [-13.5, -17.5, 6.1, 2.5, 2.6, "container"], [-27.5, -27, 9, 7, 6, "building"],
      [-14.5, -28.5, 1.9, 4.4, 1.5, "car"], [-6.5, -12.5, 2, 2, 1.6, "crate"], [-20, -22.5, 1.4, 1.4, 1.2, "crate"], [-33, -15, 2, 2, 1.6, "crate"],
      [-7, -23, 3, 0.9, 1, "sandbag"], [-18, -7.5, 0.9, 3, 1, "sandbag"], [-26, -4.5, 0.8, 0.8, 1, "barrel"], [-5, -31, 0.8, 0.8, 1, "barrel"],
      [-32.5, -33, 1.2, 2, 1.4, "dumpster"], [-10, -3.5, 1.3, 1.3, 3.2, "pillar"], [-30, -7.5, 2, 2, 1.6, "crate"],
    ];
    const obst = center.slice(); for (const o of half) { obst.push(o); obst.push([-o[0], -o[1], o[2], o[3], o[4], o[5]]); }   // (x, y) -> (-x, -y): os dois times têm o mesmo mapa
    const lamps = [[-18, 18], [18, -18], [-18, -20], [18, 20], [-6, 26], [6, -26], [-33, 5], [33, -5]].map((q) => [q[0], q[1], 0.3, 0.3, 4.2, "lamp"]);
    const zones = [[-29, 29], [29, -29], [-29, -33], [29, 33], [-23, -21], [23, 21], [-16, -33], [16, 33]];   // 0: time 1 (canto superior esquerdo), 1: time 2 (canto inferior direito); o resto: onde os gigantes podem nascer
    return { A, obst, lamps, zones, boxes: mkBoxes(A, obst, lamps) };
  })();

  // mapa do modo Infecção (mapit.js): vila italiana com morros, casas e lojas
  const ITALY_BOXES = ITALIA.boxes.map((b) => [b[0], b[1], b[2], b[3], b[4], b[5] || 0]);   // [x0, x1, y0, y1, topo, base]
  let BOXES = ARENA_BOXES, MAP = "arena", MAPV = 0;
  // Modo Prédio: cada andar é um mapa próprio (custom = { boxes, A }); MAPV muda a cada andar para o campo de fluxo não reaproveitar o andar anterior
  function setMap(m, custom) {
    MAP = m === "italia" ? "italia" : m === "grande" ? "grande" : m === "porto" ? "porto" : m === "predio" && custom ? "predio" : "arena";
    BOXES = MAP === "predio" ? custom.boxes : MAP === "italia" ? ITALY_BOXES : MAP === "grande" ? BIG.boxes : MAP === "porto" ? PVP.boxes : ARENA_BOXES; ARENA = MAP === "predio" ? custom.A : MAP === "italia" ? ITALIA.A : MAP === "grande" ? BIG.A : MAP === "porto" ? PVP.A : ARENA0;
    MAPV++;
    BIDX = MAP === "predio" ? indexBoxes(BOXES, ARENA) : null;
  }
  // índice espacial (células de 2 m) para mapas com muitos blocos (o prédio tem centenas de móveis)
  let BIDX = null;
  function indexBoxes(bx, A) {
    const C = 2, N = Math.ceil((2 * A + 6) / C), o = A + 3, cells = Array.from({ length: N * N }, () => []);
    bx.forEach((b) => {
      const i0 = Math.max(0, Math.floor((b[0] - 1.2 + o) / C)), i1 = Math.min(N - 1, Math.floor((b[1] + 1.2 + o) / C));
      const j0 = Math.max(0, Math.floor((b[2] - 1.2 + o) / C)), j1 = Math.min(N - 1, Math.floor((b[3] + 1.2 + o) / C));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * N + i].push(b);
    });
    return { C, N, o, cells };
  }
  const EMPTY = [];
  function near(x, y) {                                                  // blocos perto de (x, y) (até ~1,2 m de folga)
    if (!BIDX) return BOXES;
    const i = Math.floor((x + BIDX.o) / BIDX.C), j = Math.floor((y + BIDX.o) / BIDX.C);
    return i < 0 || j < 0 || i >= BIDX.N || j >= BIDX.N ? EMPTY : BIDX.cells[j * BIDX.N + i];
  }
  // linha de visão: algum bloco alto (parede, estante, armário) corta o segmento A-B na altura h?
  function segBlocked(x0, y0, x1, y1, h) {
    const dx = x1 - x0, dy = y1 - y0;
    let list = BOXES;
    if (BIDX) { const set = new Set(), n = Math.ceil(Math.hypot(dx, dy) / 1.5) + 1; for (let k = 0; k <= n; k++) for (const b of near(x0 + dx * k / n, y0 + dy * k / n)) set.add(b); list = set; }
    for (const b of list) {
      if (b[4] < h || b[5] > h) continue;
      let t0 = 0, t1 = 1;
      if (Math.abs(dx) < 1e-9) { if (x0 <= b[0] || x0 >= b[1]) continue; } else { let a = (b[0] - x0) / dx, c = (b[1] - x0) / dx; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 >= t1) continue; }
      if (Math.abs(dy) < 1e-9) { if (y0 <= b[2] || y0 >= b[3]) continue; } else { let a = (b[2] - y0) / dy, c = (b[3] - y0) / dy; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 >= t1) continue; }
      return true;
    }
    return false;
  }

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  function wrapAngle(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }

  // chão: maior topo alcançável a partir da altura atual (sobe degraus de até STEP)
  function groundAt(x, y, cur) {
    let g = 0; const lim = (cur || 0) + STEP + 0.01;
    for (const b of near(x, y)) if (x > b[0] && x < b[1] && y > b[2] && y < b[3] && b[4] <= lim && b[4] > g) g = b[4];
    return g;
  }
  function pushOut(x, y, r, gz) {
    gz = gz || 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const bx of near(x, y)) {
        if (bx[4] <= gz + STEP || bx[5] >= gz + HEAD_ROOM) continue;          // degrau baixo ou passa por baixo (verga da porta)
        const x0 = bx[0], x1 = bx[1], y0 = bx[2], y1 = bx[3];
        const nx = x < x0 ? x0 : x > x1 ? x1 : x;
        const ny = y < y0 ? y0 : y > y1 ? y1 : y;
        const dx = x - nx, dy = y - ny, d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          if (d2 > 1e-10) { const d = Math.sqrt(d2), k = (r - d) / d; x += dx * k; y += dy * k; }
          else {
            const l = x - x0, rr = x1 - x, b = y - y0, tp = y1 - y, m = Math.min(l, rr, b, tp);
            if (m === l) x = x0 - r; else if (m === rr) x = x1 + r; else if (m === b) y = y0 - r; else y = y1 + r;
          }
        }
      }
    }
    const lim = ARENA - r;
    return [clamp(x, -lim, lim), clamp(y, -lim, lim)];
  }

  function insideAny(x, y, margin) {
    for (const b of BOXES) if (x > b[0] - margin && x < b[1] + margin && y > b[2] - margin && y < b[3] + margin) return true;
    return false;
  }

  // ---------- campo de fluxo: zumbis "espertos" contornam containers, carros e prédios (arena e mapa grande; a Infecção não usa) ----------
  // grade de 1 m; Dijkstra a partir da célula do alvo; cada zumbi desce o campo e mira no ponto mais distante que ele enxerga
  const Flow = (() => {
    let C = 1; const grids = {};
    function grid(r) {
      C = MAP === "predio" ? 0.5 : 1;                                    // prédio: grade de 0,5 m (portas de 1,4 m)
      const k = MAP + ":" + MAPV + ":" + r; if (grids[k]) return grids[k];
      for (const q in grids) { const p = q.split(":"); if (p[0] === "predio" && +p[1] !== MAPV) delete grids[q]; }
      const A = ARENA, N = Math.ceil((2 * A) / C), blk = new Uint8Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = -A + (i + 0.5) * C, y = -A + (j + 0.5) * C;
        if (Math.abs(x) > A - r || Math.abs(y) > A - r) { blk[j * N + i] = 1; continue; }
        for (const b of near(x, y)) { if (b[4] <= STEP) continue; const nx = clamp(x, b[0], b[1]), ny = clamp(y, b[2], b[3]); if ((x - nx) * (x - nx) + (y - ny) * (y - ny) < r * r) { blk[j * N + i] = 1; break; } }
      }
      return (grids[k] = { N, A, blk, fields: new Map(), heap: new Int32Array(N * N * 10), hk: new Float32Array(N * N * 10) });
    }
    const cell = (g, x, y) => { const i = clamp(Math.floor((x + g.A) / C), 0, g.N - 1), j = clamp(Math.floor((y + g.A) / C), 0, g.N - 1); return j * g.N + i; };
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    function nearestFree(g, c) {
      if (!g.blk[c]) return c; const N = g.N, i0 = c % N, j0 = (c / N) | 0;
      for (let r = 1; r < 6; r++) for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) if (i >= 0 && j >= 0 && i < N && j < N && !g.blk[j * N + i]) return j * N + i;
      return c;
    }
    function field(g, tc, now) {
      let f = g.fields.get(tc); if (f) { f.t = now; return f.d; }
      const N = g.N, d = new Float32Array(N * N).fill(1e9), H = g.heap, K = g.hk; let n = 0;
      const push = (c, v) => { let i = n++; while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= v) break; H[i] = H[p]; K[i] = K[p]; i = p; } H[i] = c; K[i] = v; };
      const pop = () => { const c = H[0], last = H[--n], lv = K[n]; let i = 0; for (;;) { let m = 2 * i + 1; if (m >= n) break; if (m + 1 < n && K[m + 1] < K[m]) m++; if (K[m] >= lv) break; H[i] = H[m]; K[i] = K[m]; i = m; } H[i] = last; K[i] = lv; return c; };
      const s0 = nearestFree(g, tc); d[s0] = 0; push(s0, 0);
      while (n > 0 && n < H.length - 8) {
        const kv = K[0], c = pop(); if (kv > d[c]) continue;
        const i = c % N, j = (c / N) | 0;
        for (const [di, dj, w] of NB) {
          const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue;
          const q = b * N + a; if (g.blk[q]) continue;
          if (di && dj && (g.blk[j * N + a] || g.blk[b * N + i])) continue;          // não corta quina
          const v = d[c] + w; if (v < d[q]) { d[q] = v; push(q, v); }
        }
      }
      g.fields.set(tc, { d, t: now });
      // guarda mais campos: recalcular era o que mais pesava no mapa grande
      if (g.fields.size > 24) { let ok = -1, ot = 1e18; for (const [k, v] of g.fields) if (v.t < ot) { ot = v.t; ok = k; } g.fields.delete(ok); }
      return d;
    }
    function los(g, x0, y0, x1, y1) {
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(L / 0.45);
      for (let k = 1; k < n; k++) { const t = k / n; if (g.blk[cell(g, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)]) return false; }
      return true;
    }
    // direção (unitária) para seguir até (tx,ty), ou null quando o caminho reto está livre
    function steer(x, y, tx, ty, r, now) {
      const g = grid(r);
      if (los(g, x, y, tx, ty)) return null;
      let tc = cell(g, tx, ty);
      { const rx = Math.round(tx / 2) * 2, ry = Math.round(ty / 2) * 2; if (los(g, tx, ty, rx, ry)) tc = cell(g, rx, ry); }   // alvo arredondado a 2 m (vários zumbis reaproveitam o mesmo campo), se não passar parede
      const d = field(g, tc, now), N = g.N;
      let c = nearestFree(g, cell(g, x, y)), aim = -1;
      for (let step = 0; step < 6; step++) {
        const i = c % N, j = (c / N) | 0; let best = -1, bv = d[c];
        for (const [di, dj] of NB) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const q = b * N + a; if (g.blk[q] || d[q] >= bv) continue; if (di && dj && (g.blk[j * N + a] || g.blk[b * N + i])) continue; bv = d[q]; best = q; }
        if (best < 0) break;
        const bx = -g.A + ((best % N) + 0.5) * C, by = -g.A + (((best / N) | 0) + 0.5) * C;
        if (aim >= 0 && !los(g, x, y, bx, by)) break;
        aim = best; c = best;
      }
      if (aim < 0) return null;
      const ax = -g.A + ((aim % N) + 0.5) * C - x, ay = -g.A + (((aim / N) | 0) + 0.5) * C - y, l = Math.hypot(ax, ay) || 1;
      return [ax / l, ay / l];
    }
    return { steer };
  })();

  // ---------- navegação dos bots: grade de 0,5 m com andares (casas, terraços, escadas) + A* ----------
  const Nav = (() => {
    const C = 0.5, R = 0.34, cache = {};
    function build() {
      const A = ARENA, N = Math.round((2 * A) / C), BK = 4, NB = Math.ceil((2 * A + 2) / BK);
      const bucket = Array.from({ length: NB * NB }, () => []);
      const bi = (v) => clamp(Math.floor((v + A + 1) / BK), 0, NB - 1);
      for (const b of BOXES) for (let j = bi(b[2] - 0.5); j <= bi(b[3] + 0.5); j++) for (let i = bi(b[0] - 0.5); i <= bi(b[1] + 0.5); i++) bucket[j * NB + i].push(b);
      const near = (x, y) => bucket[bi(y) * NB + bi(x)];
      const ground = (x, y, cur) => { let g = 0; const lim = cur + STEP + 0.01; for (const b of near(x, y)) if (x > b[0] && x < b[1] && y > b[2] && y < b[3] && b[4] <= lim && b[4] > g) g = b[4]; return g; };
      const free = (x, y, gz) => {
        if (Math.abs(x) > A - R || Math.abs(y) > A - R) return false;
        for (const b of near(x, y)) {
          if (b[4] <= gz + STEP || b[5] >= gz + HEAD_ROOM) continue;
          const nx = x < b[0] ? b[0] : x > b[1] ? b[1] : x, ny = y < b[2] ? b[2] : y > b[3] ? b[3] : y;
          if ((x - nx) * (x - nx) + (y - ny) * (y - ny) < R * R) return false;
        }
        return true;
      };
      const X = [], Y = [], Z = [], key = new Map(), cellLv = new Map();
      const cx = (i) => -A + (i + 0.5) * C;
      const node = (i, j, z) => {
        const k = (j * N + i) * 128 + Math.round(z * 8);
        let id = key.get(k); if (id !== undefined) return id;
        id = X.length; X.push(cx(i)); Y.push(cx(j)); Z.push(z); key.set(k, id);
        const c = j * N + i; let l = cellLv.get(c); if (!l) cellLv.set(c, (l = [])); l.push(id);
        return id;
      };
      const seeds = MAP === "italia" ? ITALIA.zspawns.concat([[0, 8], [8, 0], [-8, 0], [0, -8]]) : [[0, 8], [0, -8], [8, 0], [-8, 0], [15, 15], [-15, -15]];
      const q = [];
      for (const sd of seeds) { const i = clamp(Math.floor((sd[0] + A) / C), 0, N - 1), j = clamp(Math.floor((sd[1] + A) / C), 0, N - 1), z = ground(cx(i), cx(j), 0); if (free(cx(i), cx(j), z)) { const n0 = X.length, id = node(i, j, z); if (id === n0) q.push([i, j, id]); } }
      const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      const adj = [];
      for (let h = 0; h < q.length; h++) {
        const [i, j, id] = q[h], z = Z[id], out = [];
        for (const d of DIR) {
          const ni = i + d[0], nj = j + d[1]; if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
          const x2 = cx(ni), y2 = cx(nj), z2 = ground(x2, y2, z);
          if (!free(x2, y2, z2) || !free((X[id] + x2) / 2, (Y[id] + y2) / 2, Math.max(z, z2))) continue;
          if (d[0] && d[1] && (!free(cx(i + d[0]), cx(j), z) || !free(cx(i), cx(j + d[1]), z))) continue;   // não corta quina
          const n0 = X.length, id2 = node(ni, nj, z2); if (id2 === n0) q.push([ni, nj, id2]);
          out.push(id2, (d[0] && d[1] ? 1.414 : 1) * C + Math.max(0, z2 - z) * 0.6);
        }
        adj[id] = out;
      }
      const n = X.length;
      return { N, A, X, Y, Z, adj, cellLv, n, free, ground, g: new Float32Array(n), par: new Int32Array(n), stamp: new Uint32Array(n), shut: new Uint32Array(n), gen: 0 };
    }
    function get() { const k = MAP; return cache[k] || (cache[k] = build()); }
    function locate(x, y, gz) {                                   // nó mais perto (no mesmo andar)
      const M = get(), i0 = Math.floor((x + M.A) / C), j0 = Math.floor((y + M.A) / C);
      for (let r = 0; r <= 4; r++) {
        let best = -1, bd = 1e9;
        for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
          if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r || i < 0 || j < 0 || i >= M.N || j >= M.N) continue;
          const l = M.cellLv.get(j * M.N + i); if (!l) continue;
          for (const id of l) { const d = Math.hypot(M.X[id] - x, M.Y[id] - y) + Math.abs(M.Z[id] - gz) * 2 + (M.Z[id] > gz + STEP + 0.05 ? 9 : 0); if (d < bd) { bd = d; best = id; } }
        }
        if (best >= 0) return best;
      }
      return -1;
    }
    // A*: devolve lista de pontos [x, y, z] (do começo ao alvo); limite de nós para não pesar no celular
    function path(x0, y0, z0, x1, y1, z1, maxN) {
      const M = get(), s = locate(x0, y0, z0), t = locate(x1, y1, z1); if (s < 0 || t < 0) return null;
      if (s === t) return [[x1, y1, z1]];
      const gen = ++M.gen, H = [], tx = M.X[t], ty = M.Y[t], tz = M.Z[t];
      const h = (id) => { const dx = Math.abs(M.X[id] - tx), dy = Math.abs(M.Y[id] - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy) + Math.abs(M.Z[id] - tz) * 0.5; };
      const push = (id, f) => { H.push([f, id]); let i = H.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
      const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return top; };
      M.stamp[s] = gen; M.g[s] = 0; M.par[s] = -1; push(s, h(s));
      let best = s, bh = h(s), cnt = 0; maxN = maxN || 9000;
      while (H.length) {
        const [, u] = pop(); if (M.shut[u] === gen) continue; M.shut[u] = gen;
        if (u === t) { best = t; break; }
        const hu = h(u); if (hu < bh) { bh = hu; best = u; }
        if (++cnt > maxN) break;
        const e = M.adj[u]; if (!e) continue;
        for (let k = 0; k < e.length; k += 2) {
          const v = e[k], ng = M.g[u] + e[k + 1];
          if (M.stamp[v] !== gen) { M.stamp[v] = gen; M.g[v] = 1e9; }
          if (ng < M.g[v] && M.shut[v] !== gen) { M.g[v] = ng; M.par[v] = u; push(v, ng + h(v)); }
        }
      }
      const out = []; for (let u = best; u >= 0; u = M.par[u]) out.push([M.X[u], M.Y[u], M.Z[u]]);
      out.reverse(); return out;
    }
    function los(ax, ay, az, bx, by) {                           // dá para andar reto de A até B?
      const M = get(), L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / 0.35);
      let z = az;
      for (let k = 1; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n, z2 = M.ground(x, y, z); if (z2 < z - 0.6 || !M.free(x, y, z2)) return false; z = z2; }
      return true;
    }
    function randomNode(rnd) { const M = get(); const id = Math.floor(rnd() * M.n); return [M.X[id], M.Y[id], M.Z[id]]; }
    return { get, locate, path, los, randomNode };
  })();

  function faceNormal(x, y, z) {
    if (z < 0.02) return [0, 0, 1];
    let best = null, bd = 0.06;
    for (const b of BOXES) {
      if (x < b[0] - 0.06 || x > b[1] + 0.06 || y < b[2] - 0.06 || y > b[3] + 0.06 || z > b[4] + 0.06 || z < b[5] - 0.06) continue;
      const c = [[Math.abs(x - b[0]), -1, 0, 0], [Math.abs(x - b[1]), 1, 0, 0], [Math.abs(y - b[2]), 0, -1, 0],
        [Math.abs(y - b[3]), 0, 1, 0], [Math.abs(z - b[4]), 0, 0, 1]];
      for (const k of c) if (k[0] < bd) { bd = k[0]; best = [k[1], k[2], k[3]]; }
    }
    return best || [0, 0, 1];
  }

  function rayAabb(ox, oy, oz, dx, dy, dz, x0, x1, y0, y1, z0, z1) {
    let tmin = 0, tmax = 1e9;
    const sl = [[ox, dx, x0, x1], [oy, dy, y0, y1], [oz, dz, z0, z1]];
    for (const s of sl) {
      const o = s[0], d = s[1], lo = s[2], hi = s[3];
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; }
      else {
        let t1 = (lo - o) / d, t2 = (hi - o) / d;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }
    return tmin > 0 ? tmin : null;
  }
  function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const lx = ox - cx, ly = oy - cy, lz = oz - cz;
    const b = lx * dx + ly * dy + lz * dz, c = lx * lx + ly * ly + lz * lz - r * r, disc = b * b - c;
    if (disc < 0) return null;
    const s = Math.sqrt(disc); let t = -b - s;
    if (t < 0) t = -b + s;
    return t > 0 ? t : null;
  }
  function rayCyl(ox, oy, oz, dx, dy, dz, cx, cy, r, z0, z1) {
    const a = dx * dx + dy * dy;
    if (a < 1e-9) return null;
    const lx = ox - cx, ly = oy - cy, b = lx * dx + ly * dy, c = lx * lx + ly * ly - r * r, disc = b * b - a * c;
    if (disc < 0) return null;
    const s = Math.sqrt(disc);
    for (const t of [(-b - s) / a, (-b + s) / a]) if (t > 0) { const z = oz + dz * t; if (z >= z0 && z <= z1) return t; }
    return null;
  }

  const DEG = Math.PI / 180;
  // fração do dano que sobra a 'd' metros
  function rangeFactor(c, d) {
    const r = c.range;
    if (d <= r.full) return 1;
    if (d >= r.end) return r.min;
    return 1 - ((d - r.full) / (r.end - r.full)) * (1 - r.min);
  }
  // dano de UM projétil a 'd' metros (zone: head | torso | legs)
  function damageAt(c, d, zone) {
    if (d > c.range.max) return 0;
    const zm = zone === "head" ? c.head : zone === "legs" ? 0.65 : 1;
    return c.dmg * (c.dmgMul || 1) * rangeFactor(c, d) * zm;
  }
  // números reais da arma para o menu
  function weaponStats(c) {
    const R = c.rec, k = (c.recoilMul || 1);
    return {
      dmg: c.dmg * (c.dmgMul || 1), pellets: c.pellets, shot: c.dmg * (c.dmgMul || 1) * c.pellets, rof: 1 / c.delay,
      effRange: c.range.full, endRange: c.range.end, maxRange: c.range.max, minFactor: c.range.min,
      recV: R.v * k, recH: R.h * k, recRec: R.rec, climb: R.climb, perm: R.perm,
      spread: (c.spread * (c.spreadMul || 1)) / DEG, spreadAds: (c.spread * (c.spreadMul || 1) * (c.adsMul || 1)) / DEG,
      head: c.head, mag: c.magMax,
      usefulRange: c.range.min >= 0.7 ? c.range.max : c.range.full + ((1 - 0.7) / (1 - c.range.min)) * (c.range.end - c.range.full),
    };
  }
  // onde cada tiro de uma rajada contínua cai em relação ao ponto mirado (graus: [horizontal, vertical])
  function recoilPattern(c, n) {
    let a = 12345;
    const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const R = c.rec, k0 = c.recoilMul || 1;
    let perm = 0, permH = 0, tr = 0, trH = 0, sus = 0;
    const pts = [];
    for (let i = 0; i < n; i++) {
      pts.push([(permH + trH) / DEG, (perm + tr) / DEG]);
      const rk = k0 * (1 + R.climb * sus), rv = R.v * DEG * rk;
      tr += rv * (1 - R.perm); perm += rv * R.perm;
      const ry = ((rnd() * 2 - 1) * R.h + R.bias * (0.4 + sus)) * DEG * rk;
      trH += ry * (1 - R.perm); permH += ry * R.perm;
      sus = Math.min(1, sus + R.build);
      const k = Math.exp(-R.rec * c.delay);
      tr *= k; trH *= k; sus = Math.max(0, sus - R.settle * c.delay * 0.5);
    }
    return pts;
  }

  // transforma a escolha do menu em uma arma pronta (com acessórios aplicados)
  function buildSlot(sel) {
    const w = WEAPONS[sel && sel.id] || WEAPONS.ax4, at = (sel && sel.a) || {};
    const has = (k) => !!at[k] && w.attach.indexOf(k) >= 0;
    const c = Object.assign({}, w);
    c.hasSil = has("sil"); c.hasExt = has("ext"); c.hasOptic = has("optic"); c.hasGrip = has("grip");
    c.magMax = c.hasExt ? w.extMag : w.mag;
    c.dmgMul = c.hasSil ? 0.9 : 1;
    c.rangeMul = c.hasSil ? 0.9 : 1;
    c.range = { full: w.range.full * c.rangeMul, end: w.range.end * c.rangeMul, min: w.range.min, max: w.range.max * c.rangeMul };
    c.recoilMul = (c.hasSil ? 0.92 : 1) * (c.hasGrip && w.id !== "brutus" ? 0.75 : 1);
    c.reloadMul = c.hasExt ? 1.15 : 1;
    c.spreadMul = c.hasGrip && w.id === "brutus" ? 0.65 : 1;
    c.adsMul = w.ads * (c.hasOptic ? 0.75 : 1);
    c.adsFov = c.hasOptic && !w.scope ? w.fov * 0.75 : w.fov;
    return { id: w.id, cfg: c, mag: c.magMax, reserve: 0, modeIdx: 0 };
  }

  let nextZombieId = 1;
  class Zombie {
    constructor(x, y, hp, speed, kind, variant, g, dmgMul) {
      this.id = nextZombieId++;
      this.x = x; this.y = y; this.yaw = 0;
      const E = ELITE[kind];
      this.kind = kind; this.runner = kind === "runner"; this.giant = kind === "giant";
      this.tank = kind === "tank"; this.samurai = kind === "samurai"; this.wraith = kind === "wraith"; this.elite = !!E;
      this.lumber = kind === "lumber"; this.heavy = this.giant || this.tank || this.lumber;
      this.brute = kind === "brute" || this.heavy;
      this.ax = 0; this.ay = 0;           // Lenhador: onde o machado caiu
      this.s = this.giant ? g.uniform(2.05, 2.25) : E ? g.uniform(E.s[0], E.s[1]) : kind === "brute" ? 1.35 : g.uniform(0.95, 1.08);
      this.stepN = 0;
      this.hp = hp; this.maxHp = hp; this.speed = speed; this.dmgMul = dmgMul;
      this.variant = kind === "runner" ? 3 : variant;
      this.tint = g.uniform(0.85, 1.15);
      this.limp = kind === "walker" && g.rnd() < 0.3;
      this.armPose = g.rnd();
      this.state = "walk"; this.phase = g.uniform(0, 6.28);
      this.attackCd = 0.35; this.attackT = 0; this.stagger = 0; this.slowT = 0; this.hitT = 0;
      this.deadT = 0; this.fall = 0; this.headGone = false;
      this.kx = 0; this.ky = 0;
      this.groanT = g.uniform(1.5, 6);
      this.side = 1; this.sideT = 0; this.blocked = 0;
      // ---- especiais (Colosso, Mestre da Katana, Espectro) ----
      this.act = "walk"; this.actT = 0; this.seqT = 0; this.ev = 0; this.cd = g.uniform(2, 4.5);
      this.shield = 1;                    // Colosso: 1 = escudo erguido, 0 = baixado (vulnerável)
      this.untouch = false;               // não pode ser atingido (espectro invisível, esquiva da katana)
      this.vis = 1;                       // 0 invisível .. 1 visível (espectro)
      this.combo = 0; this.atk = "slash"; this.hitDone = false; this.dodgeCd = 1.5; this.dodgeDir = 1; this.lx = 0; this.ly = 0; this.landed = false;
      this.orb = g.uniform(0, 6.28); this.orbDir = g.rnd() < 0.5 ? -1 : 1; this.stalkT = g.uniform(2, 3.2);
      this.ix = 0; this.iy = 0;           // ponto de impacto da espada do espectro
      this.drawn = false;
    }
  }
  // Itens que caem dos zumbis: saltam do corpo, quicam no chão e são puxados (ímã) quando você chega perto.
  const PICK_R = 1.35, MAGNET_R = 4.5, PICK_TTL = 30;
  let nextPickupId = 1;
  class Pickup {
    constructor(kind, x, y, rnd) {
      this.id = nextPickupId++;
      const r = rnd || Math.random, a = r() * 6.2832, v = 1.4 + r() * 1.2;
      this.kind = kind; this.x = x; this.y = y; this.h = 0.9; this.vx = Math.cos(a) * v; this.vy = Math.sin(a) * v; this.vz = 3.2;
      this.landed = false; this.ttl = PICK_TTL; this.age = 0; this.pull = 0; this.fullT = 0;
    }
  }

  class Game {
    constructor(opts) {
      opts = opts || {};
      this.rnd = opts.rnd || Math.random;
      this.diffKey = DIFF[opts.diff] ? opts.diff : "normal";
      this.diff = DIFF[this.diffKey];
      const lo = opts.loadout || [{ id: "ax4", a: {} }, { id: "p45", a: {} }];
      // bônus da loja (melhorias permanentes + itens de uma partida)
      const pk = (this.perks = Object.assign({ hp: 0, armor: 0, ammo: 0, dmg: 0, reload: 0, magnet: 0, stam: 0, vest: 0, ammoPack: 0, revive: 0 }, opts.perks || {}));
      this.maxHp = 100 + pk.hp * 10;
      this.armorMax = 25 * pk.armor + 50 * pk.vest; this.armor = this.armorMax;
      this.revives = pk.revive; this.invulnT = 0; this.kvx = 0; this.kvy = 0;
      this.dmgBoost = 1 + 0.05 * pk.dmg; this.reloadK = 1 - 0.07 * pk.reload; this.magnetK = 1 + 0.25 * pk.magnet; this.stamK = 1 - 0.1 * pk.stam;
      this.mel = Object.assign({ dmg: MELEE_DMG, range: MELEE_RANGE, cd: MELEE_CD, knock: 6 }, opts.melee || {});
      this.slots = [buildSlot(lo[0]), buildSlot(lo[1] || lo[0])];
      for (const s of this.slots) s.reserve = Math.min(s.cfg.maxRes * (1 + pk.ammoPack), Math.round(s.cfg.reserve * this.diff.ammo * (1 + 0.1 * pk.ammo) * (1 + pk.ammoPack)));
      this.cur = 0; this.pending = null; this.switchT = 0;
      this.px = 0; this.py = -4; this.yaw = 0; this.pitch = 0;
      this.recoil = 0; this.recoilYaw = 0; this.sustain = 0; this.kickV = 0; this.heat = 0; this.kick = 0; this.flashT = 0;
      this.hurtT = 0; this.hitmarkT = 0; this.hitmarkHead = false;
      this.bob = 0; this.bobStep = 0; this.moving = false; this.ads = false; this.crouchT = 0; this.sprinting = false; this.runShoot = false; this.runShootT = 0;
      this.stamina = 100; this.exhausted = false; this.breath = 4; this.breathLock = false; this.breathHeld = false;
      this.hp = this.maxHp; this.cool = 0; this.reloadT = 0; this.reloadTotal = 1; this.reloading = false;
      this.meleeT = 0; this.knifeOut = false; this.triggerWas = false; this.burstLeft = 0; this.sched = []; this.hbT = 0;
      this.alive = true; this.time = 0;
      this.score = 0; this.kills = 0; this.headshots = 0; this.shots = 0; this.hits = 0;
      this.zombies = []; this.pickups = []; this.cracks = []; this.crackSlow = 1; this.queue = []; this.queueTotal = 0; this.bonus = 0; this.burnT = 0; this.nextCrack = 1;
      this.wave = 0; this.toSpawn = 0; this.giantsLeft = 0; this.giantTotal = 0; this.shake = 0; this.spawnT = 0; this.between = true; this.pauseT = 3.5;
      this.banner = "PREPARE-SE"; this.bannerSub = ""; this.bannerT = 3;
      this.events = [];
      // ---- co-op online ----
      this.coop = null; this.others = []; this.over = false; this.pout = []; this._tgt = null; this._shooter = null; this.shotQ = [];
      this.gm = ""; this.team = "h"; this.inf = null; this.gz = 0; this.vz = 0; this.boostT = 0; this.boosts = null;
      this.pots = []; this.areas = []; this.potCd = 0; this.nextPot = 1;           // poções arremessáveis (teste, Infecção)
      this.zmap = new Map(); this.pmap = new Map(); this.snapT = 0; this.shotN = 0;
    }
    uniform(a, b) { return a + (b - a) * this.rnd(); }
    randint(n) { return Math.floor(this.rnd() * n); }
    popEvents() { const e = this.events; this.events = []; return e; }
    // moedas ganhas nesta partida (a loja é paga com elas)
    coins() { if (this.gm === "pvp") return 0; return Math.round((this.kills * 3 + Math.max(0, this.wave - 1) * 25 + this.headshots * 2) * (this.diff.coin || 1)) + this.bonus; }
    w() { return this.slots[this.cur]; }
    eyeH() { return (this.gz || 0) + EYE_H - CROUCH_DROP * this.crouchT; }
    look(dyaw, dpitch) { this.yaw = wrapAngle(this.yaw + dyaw); this.pitch = clamp(this.pitch + dpitch, -1.5, 1.5); }
    aliveZombies() { return this.zombies.filter((z) => z.state !== "dead"); }

    spread() {
      const c = this.w().cfg;
      let s = c.spread + this.heat * c.shot + (this.moving ? c.move : 0);
      s *= c.spreadMul * (this.runShoot ? RUN_SHOOT_SPREAD : 1);
      if (this.ads) s *= c.adsMul;
      return s * (1 - 0.3 * this.crouchT);
    }
    aimSway() {
      const c = this.w().cfg;
      if (!c.scope || !this.ads) return [0, 0];
      let a = 0.0032 * (c.hasGrip ? 0.6 : 1);
      if (this.breathHeld) a *= 0.08;
      if (this.moving) a *= 2.5;
      const t = this.time;
      return [Math.sin(t * 1.7) * a + Math.sin(t * 3.1) * a * 0.4, Math.cos(t * 1.3) * a + Math.sin(t * 2.3) * a * 0.4];
    }

    // ---------- armas ----------
    startReload() {
      const s = this.w(), c = s.cfg;
      if (this.reloading || this.switchT > 0 || !this.alive || this.meleeT > 0.4 || this.knifeOut) return;
      if (c.shell) {
        if (s.mag >= c.magMax || s.reserve <= 0) return;
        this.reloading = true; this.reloadTotal = this.reloadT = c.reloadStart * this.reloadK;
        this.events.push(["reload_start", c.id, false]); return;
      }
      const cap = c.magMax + (s.mag > 0 && !c.bolt && !c.cyl ? 1 : 0);
      if (s.mag >= cap || s.reserve <= 0) return;
      this.reloading = true; this.bufShot = false;
      this.reloadTotal = this.reloadT = (s.mag > 0 ? c.reload : c.reloadEmpty) * c.reloadMul * this.reloadK;
      this.events.push(["reload_start", c.id, s.mag === 0]);
    }
    cancelReload() { this.reloading = false; this.reloadT = 0; }
    mode() { const s = this.w(); return s.cfg.modes[s.modeIdx % s.cfg.modes.length]; }
    toggleFireMode() {
      const s = this.w(), n = s.cfg.modes.length;
      if (n < 2 || this.reloading || this.switchT > 0 || !this.alive) return;
      s.modeIdx = (s.modeIdx + 1) % n; this.burstLeft = 0; this.events.push(["mode"]);
    }

    toggleKnife() {                                                  // tecla da faca: pega / guarda a faca
      if (this.team === "z" || !this.alive || this.switchT > 0) return;
      if (this.meleeT > this.mel.cd - 0.25) { this.knifeQ = true; return; }      // no meio do golpe: guarda assim que o golpe sair
      this.knifeQ = false; this.cancelReload(); this.burstLeft = 0; this.ads = false; this.bufShot = false;
      this.knifeOut = !this.knifeOut; this.switchT = SWITCH_TIME * 0.7; this.pending = null;
      this.events.push(["switch"]);
    }
    switchWeapon(i) {
      if (this.knifeOut && i >= 0 && i <= 1 && this.switchT <= 0 && this.alive) {   // com a faca: guarda e volta para a arma escolhida
        this.knifeOut = false; this.pending = i === this.cur ? null : i; this.switchT = SWITCH_TIME; this.events.push(["switch"]); return;
      }
      if (i === this.cur || i < 0 || i > 1 || this.switchT > 0 || !this.alive) return;
      this.cancelReload(); this.burstLeft = 0; this.bufShot = false; this.pending = i; this.switchT = SWITCH_TIME;
      this.events.push(["switch"]);
    }

    requestMelee() {
      if (this.team === "z") return;
      if (this.meleeT > 0 || !this.alive || this.switchT > 0) return;
      this.cancelReload();
      this.meleeT = this.mel.cd; this.cool = Math.max(this.cool, 0.5);
      this.sched.push({ t: 0.16, fn: "melee" });
      this.events.push(["melee_swing"]);
    }
    doMelee() {
      let n = 0;
      const fx = -Math.sin(this.yaw), fy = Math.cos(this.yaw), M = this.mel;
      const list = this.aliveZombies().filter((z) => !z.untouch).map((z) => ({ z, d: Math.hypot(z.x - this.px, z.y - this.py) })).sort((a, b) => a.d - b.d);
      for (const e of list) {
        const z = e.z;
        if (e.d - ZOMBIE_R * z.s > M.range) continue;
        const dx = z.x - this.px, dy = z.y - this.py, d = e.d || 1e-6;
        if ((dx * fx + dy * fy) / d < 0.78) continue;
        const f = this.shotFilter(z, "torso", z.x, z.y, 1.1);
        if (f.dodged) { n++; continue; }
        if (f.blocked) { this.events.push(["block", z.x - dx / d * 0.6, z.y - dy / d * 0.6, 1.2, z.id]); n++; continue; }
        const kn = z.heavy ? 0.05 : z.wraith ? 0 : z.brute ? 0.2 : 1;
        z.kx += (dx / d) * M.knock * kn; z.ky += (dy / d) * M.knock * kn;
        this.damageZombie(z, M.dmg * f.mul, "torso", [z.x, z.y, 1.1], { knock: 0, melee: true });
        z.stagger = Math.max(z.stagger, z.brute ? 0.3 : z.samurai ? 0.2 : 0.8);
        if (++n >= 2) break;
      }
      this.events.push([n ? "melee_hit" : "melee_miss"]);
    }

    cast(ox, oy, oz, dx, dy, dz, exclude, maxT) {
      let best = maxT || RANGE, kind = null, zhit = null, zone = null;
      if (dz < -1e-6) { const t = -oz / dz; if (t > 0 && t < best) { best = t; kind = "world"; } }
      for (const b of BOXES) {
        const t = rayAabb(ox, oy, oz, dx, dy, dz, b[0], b[1], b[2], b[3], b[5], b[4]);
        if (t !== null && t < best) { best = t; kind = "world"; }
      }
      for (const z of this.zombies) {
        if (z.state === "dead" || z.untouch || (exclude && exclude.has(z))) continue;
        const s = z.s, zg = z.gz || 0;
        const th = raySphere(ox, oy, oz, dx, dy, dz, z.x, z.y, zg + HEAD_Z * s, HEAD_R * s);
        const tb = rayCyl(ox, oy, oz, dx, dy, dz, z.x, z.y, BODY_R * s, zg, zg + BODY_H * s);
        if (th !== null && th < best) { best = th; kind = "zombie"; zhit = z; zone = "head"; }
        if (tb !== null && tb < best) { best = tb; kind = "zombie"; zhit = z; zone = oz + dz * tb - zg < LEG_H * s ? "legs" : "torso"; }
      }
      let phit = null;
      if (this.gm === "pvp") for (const q of this.pvTargets()) {        // sala personalizada: os tiros acertam os outros jogadores (menos o próprio time)
        if (exclude && exclude.has(q.p)) continue;
        const zg = q.gz, hz = q.cr ? 1.12 : 1.62, bh = q.cr ? 1.05 : 1.48;
        const th = raySphere(ox, oy, oz, dx, dy, dz, q.x, q.y, zg + hz, 0.19);
        const tb = rayCyl(ox, oy, oz, dx, dy, dz, q.x, q.y, 0.33, zg, zg + bh);
        if (th !== null && th < best) { best = th; kind = "player"; phit = q; zone = "head"; zhit = null; }
        if (tb !== null && tb < best) { best = tb; kind = "player"; phit = q; zhit = null; zone = oz + dz * tb - zg < (q.cr ? 0.5 : 0.78) ? "legs" : "torso"; }
      }
      return { t: best, kind, z: zhit, zone, pl: phit };
    }

    // O que acontece quando um projétil acerta um zumbi especial?
    shotFilter(z, zone, hx, hy, hz) {
      const r = { mul: 1, blocked: false, dodged: false };
      if (z.tank) {
        const fx = -Math.sin(z.yaw), fy = Math.cos(z.yaw), sx = this.px - z.x, sy = this.py - z.y, sd = Math.hypot(sx, sy) || 1, front = (sx * fx + sy * fy) / sd;
        if (front > 0.26) {                                            // o atirador está na frente do escudo
          if (z.shield > 0.5) { if (zone === "head") r.mul = 0.3; else r.blocked = true; }   // capacete aguenta 30%; o resto o escudo para
          else r.mul = zone === "head" ? 1 : 0.8;                       // escudo baixo: só a armadura
        } else r.mul = zone === "head" ? 1.15 : 0.6;                    // lados e costas: armadura (cabeça sem capacete atrás)
      } else if (!(this.coop && this.coop.role === "guest") && z.samurai && z.dodgeCd <= 0 && z.act !== "dodge" && z.state !== "dead" && this.rnd() < 0.5 && z.act !== "strike") {
        this.startDodge(z); r.dodged = true;
      }
      return r;
    }
    startDodge(z) {
      z.act = "dodge"; z.actT = 0; z.untouch = true; z.dodgeCd = 2.6 + this.rnd() * 1.2; z.dodgeDir = this.rnd() < 0.5 ? -1 : 1; z.hitDone = false;
      const dx = this.px - z.x, dy = this.py - z.y, d = Math.hypot(dx, dy) || 1;
      z.lx = (-dy / d) * z.dodgeDir; z.ly = (dx / d) * z.dodgeDir;       // desliza para o lado em relação ao jogador
      this.events.push(["sam_dodge", z.x, z.y, z.id]);
    }

    fireWeapon() {
      const s = this.w(), c = s.cfg;
      s.mag -= 1; this.cool = c.delay; this.shots += 1;
      if (!c.hasSil) this.shotNoise(this.px, this.py, this.coop ? this.coop.id : "");
      this.flashT = c.hasSil ? 0 : 0.05; this.kick = 1;
      const sp = this.spread();
      const baseRec = this.recoil, sway = this.aimSway(), eyeH = this.eyeH();
      this.heat = Math.min(1, this.heat + (c.shot > 0 ? 0.12 : 0));
      const R = c.rec, rk = c.recoilMul * (this.ads ? 0.7 : 1) * (1 - 0.25 * this.crouchT) * (1 + R.climb * this.sustain) * (this.runShoot ? RUN_SHOOT_RECOIL : 1);
      const rv = R.v * DEG * rk;                                  // sobe mais quanto mais tempo você segura o gatilho
      this.recoil += rv * (1 - R.perm); this.pitch = clamp(this.pitch + rv * R.perm, -1.5, 1.5);
      const ry = (this.uniform(-1, 1) * R.h + R.bias * (0.4 + this.sustain)) * DEG * rk;
      this.recoilYaw += ry * (1 - R.perm); this.yaw = wrapAngle(this.yaw + ry * R.perm);
      this.sustain = Math.min(1, this.sustain + R.build);
      this.kickV = rv;
      let first = null, anyHit = false;
      const ox = this.px, oy = this.py, oz = eyeH, dirs = [];
      for (let p = 0; p < c.pellets; p++) {
        const a = this.rnd() * 6.2832, r = sp * Math.sqrt(this.rnd());
        const yaw = this.yaw + this.recoilYaw * 0 + sway[0] + r * Math.cos(a);
        const pitch = this.pitch + baseRec + sway[1] + r * Math.sin(a);
        const cp = Math.cos(pitch);
        const dx = -Math.sin(yaw) * cp, dy = Math.cos(yaw) * cp, dz = Math.sin(pitch);
        dirs.push([Math.round(dx * 1e4) / 1e4, Math.round(dy * 1e4) / 1e4, Math.round(dz * 1e4) / 1e4]);
        const t = this.traceShot(ox, oy, oz, dx, dy, dz, c);
        if (!first) first = t.first;
        if (t.hit) anyHit = true;
      }
      if (this.coop) (this.shotQ || (this.shotQ = [])).push({ s: this.cur, o: [ox, oy, oz], d: dirs, vt: this.snapT !== undefined ? Math.round((this.snapT - 0.06) * 100) / 100 : undefined });   // vt: o momento (relógio do anfitrião) que o convidado via na tela
      if (anyHit) this.hits += 1;
      this.events.push(["shot", c.id, first[0], first[1], first[2], c.hasSil]);
      this.events.push(["eject", c.id]);
      if (c.pump) this.sched.push({ t: c.delay * 0.35, ev: ["pump"] });
      if (c.bolt) this.sched.push({ t: c.delay * 0.45, ev: ["bolt"] });
    }

    // um projétil: segue o raio, fura o que puder e aplica o dano. Devolve o ponto final e se acertou algum zumbi.
    traceShot(ox, oy, oz, dx, dy, dz, c) {
      let first = null, hit = false;
      const exclude = new Set();
      let left = c.pierce, mul = 1;
      for (;;) {
        const h = this.cast(ox, oy, oz, dx, dy, dz, exclude, c.range.max);
        if (h.kind === null) { const fr = Math.min(60, c.range.max); if (!first) first = [ox + dx * fr, oy + dy * fr, oz + dz * fr]; break; }
        const hx = ox + dx * h.t, hy = oy + dy * h.t, hz = oz + dz * h.t;
        if (!first) first = [hx, hy, hz];
        if (h.kind === "world") { const n = faceNormal(hx, hy, hz); this.events.push(["wall", hx, hy, hz, n[0], n[1], n[2]]); break; }
        if (h.kind === "player") {
          this.damagePlayer(h.pl, damageAt(c, h.t, h.zone) * mul, h.zone, [hx, hy, hz]); hit = true;
          if (left > 0) { exclude.add(h.pl.p); left--; mul *= 0.7; continue; }
          break;
        }
        const fz = this.shotFilter(h.z, h.zone, hx, hy, hz);          // escudo do Colosso, armadura e esquiva do Mestre da Katana
        if (fz.dodged) { exclude.add(h.z); continue; }                  // errou: o projétil passa direto
        if (fz.blocked) { this.events.push(["block", hx, hy, hz, h.z.id]); break; }
        this.damageZombie(h.z, damageAt(c, h.t, h.zone) * mul * fz.mul, h.zone, [hx, hy, hz], c);
        hit = true;
        if (left > 0) { exclude.add(h.z); left--; mul *= 0.7; continue; }
        break;
      }
      return { first, hit };
    }

    damageZombie(z, dmg, zone, p, c) {
      if (z.state === "dead") return;
      const head = zone === "head";
      if (this.coop && this.coop.role === "guest") {                  // convidado: o dano de verdade é calculado pelo anfitrião; aqui só o efeito
        z.hitT = 0.12; this.hitmarkT = 0.14; this.hitmarkHead = head;
        this.events.push(["hit", p[0], p[1], p[2], head, z.id]);
        return;
      }
      const sh = this._shooter;
      if (!c.melee) dmg *= this.dmgBoost;
      z.hp -= dmg; z.hitT = 0.12;
      if (!c.fire) z.stagger = Math.max(z.stagger, (0.18 + (c.knock || 0) * 0.8) * (z.heavy ? 0.1 : z.samurai ? 0.5 : z.wraith ? 0 : 1));
      if (zone === "legs" && !z.wraith) z.slowT = 3;
      if (c.knock) {
        const dx = z.x - this.px, dy = z.y - this.py, d = Math.hypot(dx, dy) || 1, kn = z.heavy ? 0.02 : z.wraith ? 0 : z.samurai ? 0.4 : z.brute ? 0.2 : 1;
        z.kx += (dx / d) * c.knock * 14 * kn; z.ky += (dy / d) * c.knock * 14 * kn;
      }
      if (!c.fire) {
        if (!sh) { this.hitmarkT = 0.14; this.hitmarkHead = head; }
        this.events.push(["hit", p[0], p[1], p[2], head, z.id]);
      }
      if (z.hp <= 0) {
        z.state = "dead"; z.deadT = 0; z.headGone = head && z.hp < -20 && !z.wraith && !z.tank && !z.lumber; z.untouch = false;
        const E = ELITE[z.kind], D = this.diff;
        const pts = Math.round((100 + (head ? 50 : 0) + (z.giant ? 900 : z.brute ? 150 : 0) + (E ? E.pts : 0)) * D.score);
        this.score += pts;
        if (sh) { sh.kills += 1; if (head) sh.hs += 1; if (E) sh.bonus += Math.round(E.coins * D.coin); }
        else { this.kills += 1; if (E) this.bonus += Math.round(E.coins * D.coin); if (head) this.headshots += 1; }
        this.events.push(["kill", z.x, z.y, head, pts, z.brute, z.headGone, z.giant, z.kind]);
        if (z.puppet) {                                            // infecção: infectado abatido solta 2 kits médicos e 2 caixas de munição por jogador da sala
          for (const q of this.infPlayers()) if (q.team === "h" && !q.p.bot) for (const k of ["health", "ammo"]) {   // cada abate: 2 kits + 2 caixas por humano (só ele vê); somam; bots não ganham
            for (let i = 0; i < 2; i++) { const pk = new Pickup(k, z.x, z.y, this.rnd); pk.gz = z.gz || 0; pk.own = q.id; this.pickups.push(pk); }
          }
        }
        else if (z.giant || E) {                                    // gigantes e especiais soltam um tesouro
          const nh = z.giant ? 2 : z.samurai ? 1 : z.lumber ? 3 : 2, na = z.giant ? 3 : z.samurai ? 2 : z.lumber ? 4 : 3;
          for (let i = 0; i < nh; i++) this.pickups.push(new Pickup("health", z.x, z.y, this.rnd));
          for (let i = 0; i < na; i++) this.pickups.push(new Pickup("ammo", z.x, z.y, this.rnd));
        } else {
          const r = this.rnd(), dk = D.drop || 1;
          if (r < (z.brute ? 0.5 : 0.12) * dk) this.pickups.push(new Pickup("health", z.x, z.y, this.rnd));
          else if (r < (z.brute ? 1 : 0.34 * dk)) this.pickups.push(new Pickup("ammo", z.x, z.y, this.rnd));
        }
      }
    }

    // ---------- ondas ----------
    eliteCount(cfg, w) {
      if (!cfg || w < cfg.from || (w - cfg.from) % cfg.every !== 0) return 0;
      return Math.min(cfg.cap, 1 + Math.floor((w - cfg.from) / cfg.grow));
    }
    startWave() {
      this.wave += 1; this.between = false;
      this.toSpawn = Math.round((5 + 3 * (this.wave - 1) + 2 * Math.floor(this.wave / 4)) * this.diff.count);
      this.spawnT = 0.6;
      const G = this.diff.giants;
      this.giantsLeft = G && this.wave >= G.from && (this.wave - G.from) % G.every === 0 ? 1 + Math.floor((this.wave - G.from) / G.extra) : 0;
      this.giantsLeft = Math.min(this.giantsLeft, 3);
      // zumbis especiais dos níveis extremos: entram na fila e aparecem espalhados durante a onda
      this.queue = [];
      const EL = this.diff.elite;
      if (EL) {
        for (const k of ["samurai", "tank", "wraith", "lumber"]) for (let i = 0, n = this.eliteCount(EL[k], this.wave); i < n; i++) this.queue.push(k);
        for (let i = this.queue.length - 1; i > 0; i--) { const j = this.randint(i + 1); [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]]; }
      }
      this.toSpawn += this.giantsLeft + this.queue.length; this.giantTotal = this.toSpawn; this.queueTotal = this.toSpawn;
      this.banner = "ONDA " + this.wave; this.bannerSub = ""; this.bannerT = 3;
      this.events.push(["wave", this.wave]);
      if (this.coop) this.respawnDead();
    }
    spawnZombie() {
      const w = this.wave, D = this.diff;
      let x = 0, y = 0;
      for (let i = 0; i < 40; i++) {
        if (MAP === "grande") {                                      // mapa grande: nascem num anel de 18 a 30 m de um jogador (não lá no muro, a 70 m)
          const tp = this.randomPlayer(), a = this.rnd() * 6.283, rr = this.uniform(18, 30), lim = ARENA - 2;
          x = clamp(tp.x + Math.cos(a) * rr, -lim, lim); y = clamp(tp.y + Math.sin(a) * rr, -lim, lim);
        } else {
          const side = this.randint(4), u = this.uniform(-ARENA + 2, ARENA - 2), e = ARENA - this.uniform(1.4, 3);
          [x, y] = [[u, e], [u, -e], [e, u], [-e, u]][side];
        }
        if (this.nearAny(x, y, 14) || insideAny(x, y, 0.9)) continue;
        break;
      }
      const brutes = this.zombies.filter((z) => z.brute && !z.heavy && z.state !== "dead").length;
      const giantsUp = this.zombies.filter((z) => z.giant && z.state !== "dead").length;
      const reserve = this.queue.length + this.giantsLeft, forced = reserve > 0 && this.toSpawn <= reserve;   // vagas guardadas para os especiais
      let kind = "walker";
      if (this.queue.length) {
        const nk = this.queue[0], cfg = D.elite[nk], up = this.zombies.filter((z) => z.kind === nk && z.state !== "dead").length;
        const due = forced || (this.toSpawn <= Math.ceil(this.queueTotal * 0.82) && this.rnd() < 0.35);
        if (due && up < cfg.max) { this.queue.shift(); return this.spawnElite(nk, x, y); }
      }
      if (this.giantsLeft > 0 && giantsUp < (D.giants ? D.giants.maxAlive : 0) && (forced || this.toSpawn <= Math.ceil(this.giantTotal * 0.7))) { kind = "giant"; this.giantsLeft -= 1; }
      else if (forced) return false;                                  // só faltam especiais e todos estão no limite: espera abrir vaga
      else {
        const MX = D.mix || DIFF.normal.mix, B = MX.brute, R = MX.run;
        if (w >= B[0] && brutes < B[4] && this.rnd() < Math.min(B[1] + B[2] * (w - B[0]), B[3])) kind = "brute";
        else if (w >= R[0] && this.rnd() < Math.min(R[1] + R[2] * (w - R[0]), R[3])) kind = "runner";
      }
      let hp = (100 + 12 * (w - 1)) * D.hp, speed, dm = 1;
      if (kind === "runner") { hp *= 0.6; speed = this.uniform(3.3, 4.0); dm = 0.8; }
      else if (kind === "brute") { hp *= 3.5; speed = this.uniform(1.0, 1.4); dm = 2.2; }
      else if (kind === "giant") { hp *= 11; speed = this.uniform(1.15, 1.45); dm = 3; }
      else speed = this.uniform(1.2, 2.0) + Math.min(0.07 * w, 0.7);
      const nz = new Zombie(x, y, hp, speed * D.speed, kind, this.randint(3), this, dm);
      nz.smart = kind === "giant" ? (D.smart || 0) > 0 : this.rnd() < (D.smart || 0); nz.flankA = this.rnd() * 6.283; nz.flowT = this.rnd() * 0.3;
      this.zombies.push(nz);
      if (kind === "giant") { this.events.push(["giant"]); this.banner = "UM GIGANTE!"; this.bannerSub = "Mire na cabeça · aguente firme"; this.bannerT = 3; }
      return true;
    }
    spawnElite(kind, x, y) {
      const E = ELITE[kind], D = this.diff, w = this.wave, hpMul = Math.pow(D.hp, 0.6);   // chefes crescem com a dificuldade, mas bem mais devagar que os zumbis comuns
      const hp = Math.max(E.min || 0, (E.hp + E.grow * (w - 1)) * hpMul), speed = E.speed * (kind === "wraith" ? 1 : 1 + 0.04 * (D.extreme || 0));
      if (kind === "wraith") { const a = this.rnd() * 6.28, tp = this.randomPlayer(); x = clamp(tp.x + Math.cos(a) * 16, -ARENA + 2, ARENA - 2); y = clamp(tp.y + Math.sin(a) * 16, -ARENA + 2, ARENA - 2); }
      const z = new Zombie(x, y, hp, speed, kind, this.randint(3), this, E.dmg);
      z.smart = (D.smart || 0) > 0 && kind !== "wraith"; z.flankA = this.rnd() * 6.283; z.flowT = 0;
      this.zombies.push(z);
      if (kind === "wraith") { z.untouch = true; z.vis = 0; z.act = "stalk"; }
      if (kind === "samurai") { z.act = "approach"; z.cd = this.uniform(0.5, 1.5); }
      if (kind === "lumber") { z.combo = 1; z.cd = 1.5; }
      this.events.push(["elite", kind, z.id]);
      const T = { tank: ["COLOSSO BLINDADO", "O escudo bloqueia tiros de frente · ataque pelos lados e costas"], samurai: ["MESTRE DA KATANA", "Rápido, esquiva tiros · cuidado com a investida"], wraith: ["O ESPECTRO", "Invisível e imune · só pode ser ferido quando ataca"], lumber: ["O LENHADOR", "Um golpe mata · desvie e atire quando o machado prender ou voar longe"] }[kind];
      this.banner = T[0]; this.bannerSub = T[1]; this.bannerT = 3.6;
      return true;
    }
    updateWaves(dt) {
      const alive = this.aliveZombies().length;
      if (this.between) { this.pauseT -= dt; if (this.pauseT <= 0) this.startWave(); return; }
      if (this.toSpawn > 0) {
        this.spawnT -= dt;
        if (this.spawnT <= 0 && alive < Math.round((10 + this.wave) * this.diff.count)) {
          if (this.spawnZombie() !== false) this.toSpawn -= 1;
          this.spawnT = Math.max(0.4, 1.4 - 0.05 * this.wave);
        }
      } else if (alive === 0) {
        this.between = true; this.pauseT = 5;
        this.banner = "ONDA " + this.wave + " COMPLETA"; this.bannerSub = "+" + this.diff.heal + " vida · munição"; this.bannerT = 3.5;
        if (this.alive) {
          this.hp = Math.min(this.maxHp, this.hp + this.diff.heal);
          if (this.armorMax) this.armor = Math.min(this.armorMax, this.armor + this.armorMax * 0.3);
          for (const s of this.slots) s.reserve = Math.min(s.cfg.maxRes * (1 + this.perks.ammoPack), s.reserve + Math.round(s.cfg.ammoPick * 1.5 * this.diff.ammo));
        }
        for (const o of this.others) if (o.alive) { o.hp = Math.min(o.maxHp, o.hp + this.diff.heal); if (o.armorMax) o.armor = Math.min(o.armorMax, o.armor + o.armorMax * 0.3); this.fx(o.id, ["clearbonus"]); }
        this.events.push(["clear", this.wave]);
      }
    }

    hurt(amount, z, o) {
      if (this._tgt) return this.hurtRemote(this._tgt, amount, z, o || {});
      if (!this.alive || this.invulnT > 0 || this.god) return;
      o = o || {};
      if (this.armor > 0 && !o.pierce) {                         // o colete absorve 60% do golpe até acabar
        const ab = Math.min(this.armor, amount * 0.6);
        this.armor -= ab; amount -= ab;
        if (!o.soft) this.events.push(["armor", this.armor <= 0]);
      }
      this.hp -= amount; this.hurtT = Math.max(this.hurtT, o.soft ? 0.18 : 0.5);
      const rel = z ? wrapAngle(Math.atan2(-(z.x - this.px), z.y - this.py) - this.yaw) : (o.rel || 0);
      if (!o.soft) this.events.push(["hurt", rel]);
      if (this.hp <= 0) {
        if (this.gm === "infect" && this.team === "h") { this.hp = 1; this.becomeZombie(this.coop.id); return; }
        this.hp = 0; this.alive = false;
        if (this.gm === "pvp" && z && z.hunt) this.events.push(["pkill", "giant", this.coop ? this.coop.id : "p1", 0]);
        if (this.revives > 0 && this.gm !== "infect" && this.gm !== "pvp") { this.reviveWait = true; this.events.push(["revive_wait"]); return; }   // "Segunda chance": o jogador escolhe no mapa onde voltar
        this.events.push(["dead"]);
      }
    }
    // Segunda chance: volta no ponto escolhido no mapa (vida cheia, 4 s invencível, zumbis por perto arremessados)
    reviveAt(x, y) {
      if (!this.reviveWait || this.revives <= 0) return false;
      const lim = ARENA - 1;
      [x, y] = pushOut(clamp(x, -lim, lim), clamp(y, -lim, lim), PLAYER_R + 0.15, 0);
      this.reviveWait = false; this.finBy = null;
      if (this.coop && this.coop.role === "guest") { this.revPending = [x, y]; return true; }       // quem revive é o anfitrião (znet manda o pedido)
      this.revives -= 1; this.px = x; this.py = y; this.gz = groundAt(x, y, 0); this.vz = 0; this.kvx = this.kvy = 0;
      this.alive = true; this.hp = this.maxHp; this.armor = Math.max(this.armor, this.armorMax * 0.5); this.invulnT = 4; this.shake = 1.4; this.over = false;
      this.blastAway(x, y);
      this.events.push(["revive"]); this.banner = "SEGUNDA CHANCE"; this.bannerSub = "Vida cheia e 4 s invencível!"; this.bannerT = 3;
      return true;
    }
    blastAway(x, y) { for (const q of this.zombies) if (q.state !== "dead" && !q.wraith && !q.puppet) { const dx = q.x - x, dy = q.y - y, d = Math.hypot(dx, dy) || 1; if (d < 12) { const k = q.heavy ? 0.15 : 1; q.kx += (dx / d) * 22 * k; q.ky += (dy / d) * 22 * k; q.stagger = Math.max(q.stagger, 2.5 * k); } } }
    declineRevive() { if (!this.reviveWait) return; this.reviveWait = false; this.events.push(["dead"]); }
    // anfitrião: convidado usou a Segunda chance (uma por partida)
    reviveRemote(id, x, y) {
      const o = this.others.find((q) => q.id === id); if (!o || o.alive || o.revUsed || this.gm === "infect") return;
      const lim = ARENA - 1; [x, y] = pushOut(clamp(+x || 0, -lim, lim), clamp(+y || 0, -lim, lim), PLAYER_R + 0.15, 0);
      o.revUsed = true; o.alive = true; o.hp = o.maxHp; o.invulnT = 4; o.x = o.tx = x; o.y = o.ty = y; this.over = false;
      this.blastAway(x, y); this.fx(o.id, ["revived", x, y]);
    }
    push(vx, vy) { if (this._tgt) { this.fx(this._tgt.id, ["push", vx, vy]); return; } this.kvx += vx; this.kvy += vy; }

    // ---------- jogador ----------
    updatePlayer(dt, inp) {
      if (this.pv && this.pv.ph !== "play") inp = { ads: inp.ads, crouch: inp.crouch };   // preparação/fim de rodada: parado e sem atirar
      const s = this.w(), c = s.cfg;
      this.ads = !!inp.ads && !this.knifeOut && this.switchT <= 0 && !(this.reloading && !c.shell) && this.meleeT < 0.4;
      const crouchTarget = inp.crouch ? 1 : 0;
      this.crouchT += (crouchTarget - this.crouchT) * Math.min(1, dt * 10);
      const fwd = inp.fwd || 0, strafe = inp.strafe || 0;
      const fx = -Math.sin(this.yaw), fy = Math.cos(this.yaw), rx = Math.cos(this.yaw), ry = Math.sin(this.yaw);
      let mx = fx * fwd + rx * strafe, my = fy * fwd + ry * strafe;
      const ln = Math.hypot(mx, my);
      this.moving = ln > 0.01;
      if (ln > 1) { mx /= ln; my /= ln; }
      // fôlego e stamina
      const wantRun = !!inp.sprint && fwd > 0 && !this.ads && !this.exhausted && this.stamina > 0 && this.crouchT < 0.4 && this.moving;
      // atirar correndo: a arma volta para o centro (leva um instante), a corrida fica mais lenta e o recuo/dispersão pioram
      this.runShootT = Math.max(0, (this.runShootT || 0) - dt);
      if (inp.fire && wantRun && this.team !== "z" && !this.knifeOut) { if (this.sprinting) { this.cool = Math.max(this.cool, RUN_RAISE); if (!this.triggerWas) this.bufShot = true; } this.runShootT = 0.45; }
      this.runShoot = wantRun && this.runShootT > 0;
      this.sprinting = wantRun && !this.runShoot;
      if (this.team === "z") { this.stamina = 100; this.exhausted = false; }      // infectado: corrida infinita
      if (this.sprinting || this.runShoot) { this.stamina -= 22 * this.stamK * (this.runShoot ? 0.6 : 1) * dt; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; this.events.push(["winded"]); } }
      else { this.stamina = Math.min(100, this.stamina + (this.moving ? 14 : 22) * dt); if (this.exhausted && this.stamina > 25) this.exhausted = false; }
      const wantHold = !!inp.hold && this.ads && c.scope;
      if (wantHold && !this.breathLock && this.breath > 0) { this.breath -= dt; this.breathHeld = true; if (this.breath <= 0) { this.breath = 0; this.breathLock = true; this.breathHeld = false; this.events.push(["winded"]); } }
      else { this.breathHeld = false; this.breath = Math.min(4, this.breath + dt * 0.8); if (this.breathLock && this.breath > 2) this.breathLock = false; }
      let speed = this.team === "z" ? PLAYER_SPEED * ZOMBIE_SPEED : this.knifeOut ? PLAYER_SPEED * KNIFE_SPEED : PLAYER_SPEED * c.speed;
      if (this.pv) speed *= this.pv.spd || 1;   // infectado: 10% mais rápido e sem peso de arma
      if (this.sprinting) speed *= SPRINT_MULT;
      else if (this.runShoot) speed *= RUN_SHOOT_MULT;
      if (this.ads) speed *= c.adsSpeed;
      speed *= 1 - 0.45 * this.crouchT;
      speed *= this.crackSlow;
      if (this.boostT > 0) speed *= 1.4;                                     // booster de velocidade
      if (this.moving) {
        this.px += mx * speed * dt; this.py += my * speed * dt;
        [this.px, this.py] = pushOut(this.px, this.py, PLAYER_R, this.gz);
        this.bob += dt * speed * 1.9;
        const step = Math.floor(this.bob / Math.PI);
        if (step !== this.bobStep) { this.bobStep = step; this.events.push(["step", this.sprinting ? 1 : this.crouchT > 0.5 ? 0.3 : 0.6]); }
      }
      this.cool = Math.max(0, this.cool - dt);
      this.meleeT = Math.max(0, this.meleeT - dt);
      if (this.knifeQ && this.meleeT <= this.mel.cd - 0.25) this.toggleKnife();
      // troca de arma
      if (this.switchT > 0) {
        this.switchT -= dt;
        if (this.pending !== null && this.switchT <= SWITCH_TIME / 2) { this.cur = this.pending; this.pending = null; this.heat = 0; this.cool = Math.max(this.cool, 0.1); }
        if (this.switchT < 0) this.switchT = 0;
      }
      // recarga
      if (this.reloading) {
        if (c.shell && inp.fire && s.mag > 0) { this.cancelReload(); }
        else {
          this.reloadT -= dt;
          if (this.reloadT <= 0) {
            if (c.shell) {
              s.mag += 1; s.reserve -= 1; this.events.push(["shell_in"]);
              if (s.mag < c.magMax && s.reserve > 0) { this.reloadT = c.reload * this.reloadK; this.reloadTotal = this.reloadT; }
              else { this.reloading = false; this.reloadT = 0; this.events.push(["reload_done", c.id]); }
            } else {
              const cap = c.magMax + (s.mag > 0 && !c.bolt && !c.cyl ? 1 : 0), take = Math.min(cap - s.mag, s.reserve);
              s.mag += take; s.reserve -= take; this.reloading = false; this.reloadT = 0;
              this.events.push(["reload_done", c.id]);
            }
          }
        }
      }
      // faca na mão: o clique golpeia (segurar repete no ritmo da faca)
      if (this.knifeOut) { if (inp.fire && this.switchT <= 0) this.requestMelee(); this.triggerWas = !!inp.fire; this.burstLeft = 0; return; }
      // disparo
      const trigger = !!inp.fire, mode = this.mode();
      let want = (trigger && (mode === "auto" || !this.triggerWas)) || !!this.bufShot;
      if (mode === "burst") { if (want && this.burstLeft <= 0) this.burstLeft = 3; want = this.burstLeft > 0; }
      else this.burstLeft = 0;
      const ready = !this.reloading && this.switchT <= 0 && this.cool <= 0 && this.meleeT < 0.4;
      if (want && ready) {
        this.bufShot = false;
        if (s.mag > 0) {
          this.fireWeapon();
          if (mode === "burst") { this.burstLeft -= 1; if (this.burstLeft <= 0) this.cool = Math.max(this.cool, c.delay * 2.6); }
          if (s.mag === 0 && s.reserve > 0 && !c.shell) this.startReload();
        } else { this.burstLeft = 0; if (s.reserve > 0) this.startReload(); else { this.cool = 0.35; this.events.push(["empty"]); } }
      } else if (this.burstLeft > 0 && (this.reloading || s.mag === 0)) this.burstLeft = 0;
      this.triggerWas = trigger;
    }

    // ---------- zumbis ----------
    baseDmg() { return 8 + 0.6 * Math.max(0, this.wave - 1); }
    turnToward(z, tx, ty, rate, dt) {
      const d = wrapAngle(Math.atan2(-(tx - z.x), ty - z.y) - z.yaw);
      z.yaw = wrapAngle(z.yaw + clamp(d, -rate * dt, rate * dt));
      return d;
    }
    // anda em linha reta (empurrado para fora de obstáculos); o espectro atravessa tudo. Devolve quanto andou de verdade.
    stepZ(z, ux, uy, spd, dt, ghost) {
      const ox = z.x, oy = z.y, nx = ox + ux * spd * dt, ny = oy + uy * spd * dt;
      if (ghost) { const lim = ARENA - 0.6; z.x = clamp(nx, -lim, lim); z.y = clamp(ny, -lim, lim); }
      else [z.x, z.y] = pushOut(nx, ny, ZOMBIE_R * z.s);
      return Math.hypot(z.x - ox, z.y - oy);
    }
    // caminhada com desvio de obstáculos
    walkToward(z, dt, dx, dy, dist, spd) {
      if (z.smart && this.gm !== "infect" && MAP !== "italia") {
        const F = this.diff.flank || 0;
        if (F && dist > 5 && !z.elite) {                                   // cercam: cada um mira num lado do jogador
          const k = Math.min(3.5 * F, dist * 0.3); dx += Math.cos(z.flankA) * k; dy += Math.sin(z.flankA) * k; dist = Math.hypot(dx, dy) || 1e-6;
        }
        z.flowT -= dt;
        if (z.flowT <= 0) { z.flowT = 0.22 + this.rnd() * 0.12; z.flowDir = Flow.steer(z.x, z.y, z.x + dx, z.y + dy, z.heavy || z.giant ? Math.min(1.7, ZOMBIE_R * z.s + 0.2) : 0.55, this.time || 0); }
      }
      let ux = dx / dist, uy = dy / dist;
      if (z.smart && z.flowDir) { ux = z.flowDir[0]; uy = z.flowDir[1]; z.sideT = 0; }
      if (z.sideT > 0) {
        z.sideT -= dt;
        const nx = ux - uy * z.side * 1.1, ny = uy + ux * z.side * 1.1, ln = Math.hypot(nx, ny) || 1;
        ux = nx / ln; uy = ny / ln;
      }
      const want = spd * dt, got = this.stepZ(z, ux, uy, spd, dt);
      if (want > 1e-6 && got < want * 0.45 && dist > 1.6) {
        z.blocked += dt;
        if (z.blocked > 0.2 && z.sideT <= 0) { z.side = this.rnd() < 0.5 ? -1 : 1; z.sideT = this.uniform(0.8, 1.6); z.blocked = 0; }
      } else z.blocked = Math.max(0, z.blocked - dt);
      z.phase += dt * (spd * 2.4 + 1);
      if (z.heavy) {
        const n = Math.floor(z.phase / Math.PI);
        if (n !== z.stepN) { z.stepN = n; this.shake = Math.max(this.shake, clamp(1 - dist / (z.lumber ? 30 : 24), 0, 1) * (z.tank ? 0.3 : z.lumber ? 0.85 : 0.55)); this.events.push(["stomp", this.hostDist(z.x, z.y), z.tank ? 1 : z.lumber ? 2 : 0]); }
      }
    }

    // ---- Lenhador: machado de duas mãos. Um golpe mata; errar custa caro (machado preso no chão / arremessado) ----
    //  z.combo = 1 com o machado na mão · z.ax,z.ay = onde o machado caiu · z.dodgeDir = duração do "preso" · z.atk = último golpe
    updateLumber(z, dt, dist, dx, dy) {
      const s = z.s, tg = this._tgt, tgtMax = tg ? tg.maxHp : this.maxHp, alive = () => (tg ? tg.alive : this.alive);
      const fx = -Math.sin(z.yaw), fy = Math.cos(z.yaw);
      const along = dx * fx + dy * fy, side = Math.abs(dx * -fy + dy * fx);          // jogador no referencial do zumbi
      const once = (bit) => { if (z.ev & bit) return false; z.ev |= bit; return true; };
      const go = (act, cd) => { z.act = act; z.seqT = 0; z.ev = 0; if (cd !== undefined) z.cd = cd; };
      const quake = (k, r) => { this.shake = Math.max(this.shake, clamp(1 - dist / (r || 30), 0.15, 1) * k); };
      const finish = (type) => { z.atk = type; go("fin"); this.events.push(["lum_fin", z.id, type, tg ? tg.id : (this.coop ? this.coop.id : 0), r2(this.px), r2(this.py)]); if (tg) this.fx(tg.id, ["lum_fin", z.id, type]); else this.finBy = [z.id, type]; };
      const r2 = (v) => Math.round(v * 100) / 100;
      z.seqT += dt; const t = z.seqT;
      switch (z.act) {
        case "chop": {                                              // 1) machado erguido com as duas mãos e descida brutal
          z.state = "attack";
          if (t < 0.75) this.turnToward(z, this.px, this.py, 1.6, dt);
          if (t >= 0.25 && once(1)) this.events.push(["lum_roar", z.x, z.y, 0]);
          if (t >= 1.05 && once(2)) {
            const ix = z.x + fx * 1.55 * s, iy = z.y + fy * 1.55 * s;
            quake(1.7, 34);
            if (alive() && along > 0.2 && along < 1.85 * s && side < 0.3 * s + 0.3) {
              const was = alive(); this.hurt(tgtMax * 1.3, z);
              if (was && !alive()) return finish("split");
              this.push(fx * 9, fy * 9); this.events.push(["lum_hit", this.px, this.py]); go("recover", 2.2); return;
            }
            z.dodgeDir = r2(this.uniform(5.5, 9)); z.ax = r2(ix); z.ay = r2(iy);
            this.events.push(["lum_stuck", r2(ix), r2(iy), r2(z.yaw)]); go("stuck"); return;
          }
          return;
        }
        case "stuck": {                                             // machado enterrado: três puxões (5 a 10 s vulnerável)
          z.state = "attack"; const T = z.dodgeDir || 6;
          for (let i = 0; i < 3; i++) if (t >= T * (0.22 + 0.3 * i) && once(1 << i)) { quake(i === 2 ? 0.9 : 0.35, 22); this.events.push(["lum_pull", z.ax, z.ay, i]); }
          if (t >= T) go("recover", 1.4);
          return;
        }
        case "spin": {                                              // 2) giro de machado
          z.state = "attack";
          if (t < 0.85) { this.turnToward(z, this.px, this.py, 2.2, dt); return; }
          if (once(1)) this.events.push(["lum_spin", z.x, z.y]);
          if (t < 1.65) {
            z.yaw = wrapAngle(z.yaw + (Math.PI * 2 / 0.8) * dt);
            if (alive() && !z.landed && dist < 1.5 * s + PLAYER_R) {
              z.landed = true; const was = alive(); this.hurt(tgtMax * 1.3, z); quake(1.2);
              if (was && !alive()) return finish("slash");
              const k = dist || 1; this.push((dx / k) * 15, (dy / k) * 15); this.events.push(["lum_hit", this.px, this.py]);
            }
            return;
          }
          if (z.landed) { go("recover", 2.4); return; }
          // errou: o machado escapa e ele cai
          const d = this.uniform(8, 12), lim = ARENA - 1.6;
          const p = pushOut(clamp(z.x + fx * d, -lim, lim), clamp(z.y + fy * d, -lim, lim), 0.6);
          z.ax = r2(p[0]); z.ay = r2(p[1]); z.combo = 0;
          this.events.push(["lum_throw", r2(z.x), r2(z.y), z.ax, z.ay, r2(z.yaw)]); go("down"); return;
        }
        case "down": z.state = "attack"; if (t >= 0.45 && once(1)) { quake(1.5, 32); this.events.push(["lum_fall", z.x, z.y]); } if (t >= 3) go("rise"); return;
        case "rise": z.state = "attack"; if (t >= 3) { z.landed = this.rnd() < 0.5; z.hitDone = false; z.dodgeCd = 2 + this.randint(2); z.orb = 0; go(z.landed ? "walk" : "fetch", 0.4); } return;   // landed: vai de mãos vazias
        case "fetch": {                                             // volta para buscar o machado
          const ax = z.ax - z.x, ay = z.ay - z.y, ad = Math.hypot(ax, ay) || 1e-6;
          z.state = "walk"; this.turnToward(z, z.ax, z.ay, 3, dt);
          if (ad < 0.9 * s) { go("grab"); return; }
          this.walkToward(z, dt, ax, ay, ad, z.speed * 1.25);
          return;
        }
        case "grab": z.state = "attack"; if (t >= 0.9) { z.combo = 1; this.events.push(["lum_grab", z.x, z.y]); go("walk", 0.6); } return;
        case "punch": case "kick": {                                // sem machado: soco (metade da vida) e chute; os dois arremessam
          z.state = "attack"; const kick = z.act === "kick", at = kick ? 0.5 : 0.42;
          if (t < at) this.turnToward(z, this.px, this.py, 2.5, dt);
          if (t >= at && once(1)) {
            quake(0.6);
            if (alive() && along > 0 && along < 1.25 * s && side < 1.0) {
              this.hurt(tgtMax * (kick ? 0.3 : 0.5), z, { pierce: true });
              this.push(fx * (kick ? 22 : 15), fy * (kick ? 22 : 15)); this.shake = Math.max(this.shake, 1.2); this.events.push(["lum_blow", this.px, this.py, kick ? 1 : 0]);
            } else this.events.push(["lum_whiff", z.x, z.y]);
          }
          if (t >= (kick ? 1.15 : 1.0)) { z.dodgeCd -= 1; go(z.dodgeCd <= 0 ? "fetch" : "walk", 0.9); }
          return;
        }
        case "recover": z.state = "walk"; if (t >= 0.9) go("walk"); return;
        case "fin": z.state = "attack"; if (t >= 7) go("walk", 1.5); return;      // finalização (a câmera do jogador morto assiste)
      }
      // andando atrás do alvo
      z.state = "walk"; z.cd -= dt;
      const ang = this.turnToward(z, this.px, this.py, 2.0, dt), armed = z.combo === 1;
      if (!armed) { z.orb += dt; if (z.orb > 9) { go("fetch"); return; } }                 // cansou de correr atrás: volta para o machado
      if (z.cd <= 0 && alive() && Math.abs(ang) < 0.5) {
        if (armed && dist < 1.65 * s) { z.landed = false; z.atk = this.rnd() < 0.5 ? "chop" : "spin"; go(z.atk); return; }
        if (!armed && dist < 1.05 * s) { z.atk = this.rnd() < 0.55 ? "punch" : "kick"; go(z.atk); return; }
      }
      if (dist > (armed ? 1.3 : 0.7) * s) this.walkToward(z, dt, dx, dy, dist, z.speed * (armed ? 1 : 1.75) * (z.slowT > 0 ? 0.85 : 1));
    }

    // ---- Colosso Blindado: escudo, investida e batida no chão (sequência de 5 s) ----
    updateTank(z, dt, dist) {
      const D = this.diff, base = this.baseDmg();
      if (z.act === "seq") {
        z.seqT += dt; const t = z.seqT; z.state = "walk";
        if (t < 1.1) {                                           // 1) ergue o escudo, planta os pés e ruge
          z.shield = 1;
          this.turnToward(z, this.px, this.py, 1.5, dt);
          if (!(z.ev & 1)) { z.ev |= 1; this.events.push(["tank_wind", z.x, z.y, dist]); }
          z.lx = -Math.sin(z.yaw); z.ly = Math.cos(z.yaw);
        } else if (t < 2.2) {                                    // 2) investida em linha reta
          if (!(z.ev & 2)) { z.ev |= 2; this.events.push(["tank_charge", z.x, z.y]); }
          const spd = 8.8, want = spd * dt, got = this.stepZ(z, z.lx, z.ly, spd, dt);
          z.phase += dt * 9;
          const pd = Math.hypot(this.px - z.x, this.py - z.y), reach = ZOMBIE_R * z.s + PLAYER_R + 0.45;
          if (pd < reach) {
            if (!z.landed) { z.landed = true; this.hurt(base * D.dmg * z.dmgMul * 1.35, z); this.push(z.lx * 12, z.ly * 12); this.shake = Math.max(this.shake, 1.3); this.events.push(["tank_ram", z.x, z.y]); }
            z.seqT = 2.2;
          } else if (got < want * 0.4) z.seqT = 2.2;               // bateu em caixa ou parede
        } else if (t < 3.2) {                                    // 3) bate o escudo no chão: onda de choque
          if (!(z.ev & 4)) {
            z.ev |= 4;
            const ix = z.x - Math.sin(z.yaw) * 1.5 * z.s, iy = z.y + Math.cos(z.yaw) * 1.5 * z.s, d = Math.hypot(this.px - ix, this.py - iy);
            this.shake = Math.max(this.shake, clamp(1.6 - dist / 14, 0.5, 1.6));
            if (d < 4.4 && !z.landed) { this.hurt(base * D.dmg * z.dmgMul * 0.8 * (1 - 0.5 * d / 4.4), z); const k = d || 1; this.push(((this.px - ix) / k) * 8, ((this.py - iy) / k) * 8); }
            this.events.push(["tank_slam", ix, iy, dist]);
          }
        } else if (t < 5.0) {                                    // 4) exausto: escudo baixo, vulnerável pela frente
          z.shield = 0;
          this.turnToward(z, this.px, this.py, 0.6, dt);
          if (!(z.ev & 8)) { z.ev |= 8; this.events.push(["tank_tired", z.x, z.y]); }
        } else { z.act = "walk"; z.seqT = 0; z.ev = 0; z.shield = 1; z.cd = this.uniform(5, 8); }
        return;
      }
      const dx = this.px - z.x, dy = this.py - z.y;
      z.cd -= dt; z.shield = 1;
      const ang = this.turnToward(z, this.px, this.py, 1.7, dt);
      if (dist < ATTACK_RANGE * z.s * 1.05) {                      // golpe de escudo
        z.state = "attack"; z.attackT += dt; z.attackCd -= dt;
        if (z.attackCd <= 0) {
          z.attackCd = 1.8; this.hurt(base * D.dmg * z.dmgMul, z);
          this.push(-Math.sin(z.yaw) * 6, Math.cos(z.yaw) * 6); this.shake = Math.max(this.shake, 0.7); this.events.push(["tank_bash", z.x, z.y]);
        }
        return;
      }
      z.state = "walk"; z.attackCd = Math.max(z.attackCd, 0.6);
      if (z.cd <= 0 && dist > 3.5 && dist < 17 && Math.abs(ang) < 0.4) { z.act = "seq"; z.seqT = 0; z.ev = 0; z.landed = false; return; }
      this.walkToward(z, dt, dx, dy, dist, z.speed * (z.slowT > 0 ? 0.85 : 1));
    }

    // ---- Mestre da Katana: saca, circula, golpeia em combo e esquiva ----
    updateSamurai(z, dt, dist, dx, dy) {
      const D = this.diff, base = this.baseDmg(), comboMax = D.extreme === 2 ? 3 : 2;
      z.dodgeCd = Math.max(0, z.dodgeCd - dt); z.cd -= dt; z.actT += dt;
      const A = SAM[z.atk] || SAM.slash, fx = -Math.sin(z.yaw), fy = Math.cos(z.yaw);
      const aim = () => { z.lx = dx / dist; z.ly = dy / dist; };
      z.state = "walk";
      switch (z.act) {
        case "approach":
          this.turnToward(z, this.px, this.py, 6, dt);
          if (dist < 9) { z.act = "draw"; z.actT = 0; this.events.push(["sam_draw", z.x, z.y, dist]); break; }
          this.walkToward(z, dt, dx, dy, dist, z.speed * (z.slowT > 0 ? 0.6 : 1));
          break;
        case "draw":                                               // saca a katana
          this.turnToward(z, this.px, this.py, 6, dt);
          this.walkToward(z, dt, dx, dy, dist, z.speed * 0.35);
          if (z.actT >= 0.75) { z.drawn = true; z.act = "stalk"; z.actT = 0; z.cd = this.uniform(0.3, 0.8); }
          break;
        case "stalk": {                                            // guarda baixa, passos laterais, procurando a abertura
          this.turnToward(z, this.px, this.py, 7, dt);
          const wob = Math.sin(this.time * 2.4 + z.id) * 0.9, ux = dx / dist, uy = dy / dist;
          const mx = ux + -uy * wob * 0.7, my = uy + ux * wob * 0.7, ln = Math.hypot(mx, my) || 1;
          this.stepZ(z, mx / ln, my / ln, z.speed * (dist > 5 ? 1 : 0.7) * (z.slowT > 0 ? 0.6 : 1), dt);
          z.phase += dt * (z.speed * 2.2 + 1);
          if (z.cd <= 0 && dist < 4.6) {
            z.atk = dist > 3.3 ? "thrust" : this.rnd() < 0.5 ? "slash" : "over";
            z.act = "windup"; z.actT = 0; z.combo = 0; z.landed = false; aim();
            this.events.push(["sam_wind", z.id, z.atk, z.x, z.y]);
          } else if (dist < 1.7) { z.atk = "slash"; z.act = "windup"; z.actT = A.wind * 0.45; z.combo = 0; z.landed = false; aim(); this.events.push(["sam_wind", z.id, "slash", z.x, z.y]); }
          break;
        }
        case "windup":
          z.state = "attack";
          this.turnToward(z, this.px, this.py, 9, dt);
          if (z.actT >= A.wind * (z.combo ? 0.7 : 1)) { z.act = "strike"; z.actT = 0; z.hitDone = false; aim(); this.events.push(["sam_slash", z.id, z.atk, z.x, z.y]); }
          break;
        case "strike": {
          z.state = "attack";
          this.stepZ(z, z.lx, z.ly, A.lunge / A.strike, dt);
          if (z.actT >= A.strike * 0.45 && !z.hitDone) {
            z.hitDone = true;
            const pd = Math.hypot(this.px - z.x, this.py - z.y), fxx = -Math.sin(z.yaw), fyy = Math.cos(z.yaw);
            if (pd < A.reach && ((this.px - z.x) * fxx + (this.py - z.y) * fyy) / (pd || 1) > A.cone) {
              z.landed = true; this.hurt(base * D.dmg * z.dmgMul * A.dmg, z); this.push(fxx * 4, fyy * 4); this.events.push(["sam_hit", z.id]);
            }
          }
          if (z.actT >= A.strike) { z.act = "recover"; z.actT = 0; }
          break;
        }
        case "recover":
          z.state = "attack";
          this.turnToward(z, this.px, this.py, 4, dt);
          if (z.actT >= A.rec) {
            if (z.combo + 1 < comboMax && dist < 3.7 && this.rnd() < 0.75) {
              z.combo += 1; z.atk = z.atk === "slash" ? "over" : z.atk === "over" ? "thrust" : "slash"; z.act = "windup"; z.actT = 0; aim();
              this.events.push(["sam_wind", z.id, z.atk, z.x, z.y]);
            } else { z.act = "retreat"; z.actT = 0; }
          }
          break;
        case "retreat": {
          this.turnToward(z, this.px, this.py, 6, dt);
          this.stepZ(z, -dx / dist, -dy / dist, 4, dt);
          if (z.actT >= 0.65) { z.act = z.landed ? "flourish" : "stalk"; z.actT = 0; z.cd = this.uniform(0.8, 1.8); }
          break;
        }
        case "flourish":                                           // sacode o sangue da lâmina
          this.turnToward(z, this.px, this.py, 3, dt);
          if (z.actT >= 0.7) { z.act = "stalk"; z.actT = 0; z.cd = this.uniform(0.3, 1.0); }
          break;
        case "dodge": {
          this.stepZ(z, z.lx, z.ly, 9.5, dt);
          if (z.actT >= 0.4) {
            z.untouch = false;
            if (this.rnd() < 0.5 && dist < 5) { z.atk = "thrust"; z.act = "windup"; z.actT = A.wind * 0.3; z.combo = 0; z.landed = false; aim(); this.events.push(["sam_wind", z.id, "thrust", z.x, z.y]); }
            else { z.act = "stalk"; z.actT = 0; z.cd = this.uniform(0.2, 0.7); }
          }
          break;
        }
        default: z.act = "stalk";
      }
    }

    // ---- O Espectro: invisível e imune; só aparece (e sangra) quando bate com a espada ----
    updateWraith(z, dt, dist) {
      const base = this.baseDmg(), D = this.diff;
      if (z.act === "seq") {
        z.seqT += dt; const t = z.seqT; z.state = "attack";
        z.vis = clamp(t / 0.6, 0, 1) * (t > 5.4 ? clamp((5.9 - t) / 0.5, 0, 1) : 1);
        z.untouch = t < 0.5 || t >= 5.9;
        if (t < 2.0) this.turnToward(z, this.px, this.py, 0.9, dt);
        if (t >= 2.0 && !(z.ev & 1)) { z.ev |= 1; this.events.push(["wraith_hold", z.x, z.y, dist]); }
        if (t >= 2.8 && !(z.ev & 2)) { z.ev |= 2; this.wraithSlam(z, dist); }
        if (t >= 6.0) { z.act = "stalk"; z.seqT = 0; z.ev = 0; z.stalkT = this.uniform(2.2, 3.6); z.vis = 0; z.untouch = true; this.events.push(["wraith_vanish", z.x, z.y]); }
        return;
      }
      z.untouch = true; z.vis = Math.max(0, z.vis - dt * 3); z.state = "walk";
      z.stalkT -= dt; z.orb += z.orbDir * dt * 1.7;
      const R = z.stalkT > 0.8 ? 4.8 + 1.5 * Math.sin(z.orb * 0.7) : 3.4;
      const tx = this.px + Math.cos(z.orb) * R, ty = this.py + Math.sin(z.orb) * R, ex = tx - z.x, ey = ty - z.y, ed = Math.hypot(ex, ey) || 1e-6;
      this.stepZ(z, ex / ed, ey / ed, Math.min(z.speed, ed / dt), dt, true);
      this.turnToward(z, this.px, this.py, 9, dt);
      z.phase += dt * 11;
      z.groanT = 99;
      if (z.stalkT <= 0 && dist < 7.5) { z.act = "seq"; z.seqT = 0; z.ev = 0; z.vis = 0; this.events.push(["wraith_appear", z.x, z.y, dist]); }
      else if (z.stalkT <= 0) z.stalkT = 0;
    }
    wraithSlam(z, dist) {
      const D = this.diff, base = this.baseDmg(), R = 4.8;
      const ix = z.x - Math.sin(z.yaw) * 4.2, iy = z.y + Math.cos(z.yaw) * 4.2;
      z.ix = ix; z.iy = iy;
      this.makeCracks(ix, iy);
      const d = Math.hypot(this.px - ix, this.py - iy);
      if (d < R) {
        const f = 1 - 0.55 * (d / R);
        this.hurt((18 + base * D.dmg * 1.1) * f, null, { rel: wrapAngle(Math.atan2(-(ix - this.px), iy - this.py) - this.yaw) });
        const k = d || 1; this.push(((this.px - ix) / k) * 9, ((this.py - iy) / k) * 9);
      }
      this.shake = Math.max(this.shake, clamp(2.0 - dist / 16, 0.9, 2.0));
      this.sched.push({ t: 0.45, fn: "shake", v: 0.9 }, { t: 1.0, fn: "shake", v: 0.5 });
      this.events.push(["wraith_slam", ix, iy, Math.hypot(this.px - ix, this.py - iy)]);
    }
    // rachaduras no chão: ficam 10 s, queimam e atrasam quem pisa
    makeCracks(x, y) {
      const id = this.nextCrack++, n = 8 + this.randint(3), lines = [], lim = ARENA - 0.25;
      const walk = (x0, y0, a0, len, branch) => {
        const pts = [[x0, y0]];
        let a = a0, px = x0, py = y0, run = 0;
        while (run < len) {
          const sl = this.uniform(0.45, 0.8); a += this.uniform(-0.38, 0.38);
          px = clamp(px + Math.cos(a) * sl, -lim, lim); py = clamp(py + Math.sin(a) * sl, -lim, lim); run += sl;
          pts.push([px, py]);
          if (branch && pts.length > 2 && this.rnd() < 0.3) walk(px, py, a + (this.rnd() < 0.5 ? -1 : 1) * this.uniform(0.7, 1.1), this.uniform(1.0, 2.2), false);
        }
        lines.push(pts);
      };
      for (let i = 0; i < n; i++) walk(x, y, (i / n) * 6.2832 + this.uniform(-0.25, 0.25), this.uniform(3.2, 6.3), true);
      this.cracks.push({ id, x, y, t: 0, ttl: 10, r: 1.35, lines });
      if (this.cracks.length > 4) this.cracks.shift();
      this.events.push(["crack", id]);
    }
    updateCracks(dt) {
      let inside = false;
      for (const c of this.cracks) {
        c.t += dt;
        if (this.alive && c.t < c.ttl - 1.2 && !inside) {
          const px = this.px, py = this.py;
          if (Math.hypot(px - c.x, py - c.y) < c.r) inside = true;
          else for (const ln of c.lines) {
            for (let i = 1; i < ln.length && !inside; i++) {
              const ax = ln[i - 1][0], ay = ln[i - 1][1], bx = ln[i][0], by = ln[i][1], vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1e-9;
              const t = clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1), qx = ax + vx * t - px, qy = ay + vy * t - py;
              if (qx * qx + qy * qy < 0.3 * 0.3) inside = true;
            }
            if (inside) break;
          }
        }
      }
      this.cracks = this.cracks.filter((c) => c.t < c.ttl);
      this.crackSlow = inside ? 0.55 : 1;
      if (inside) {
        this.hurt((5 + this.baseDmg() * this.diff.dmg * 0.3) * dt, null, { soft: true });
        this.burnT -= dt; if (this.burnT <= 0) { this.burnT = 0.5; this.events.push(["burn"]); }
      }
    }

    updateZombies(dt) {
      const base = this.baseDmg();
      for (const z of this.zombies) {
        z.hitT = Math.max(0, z.hitT - dt);
        if ((z.kx || z.ky) && !z.wraith && !z.puppet) {
          [z.x, z.y] = pushOut(z.x + z.kx * dt, z.y + z.ky * dt, ZOMBIE_R * z.s);
          const k = Math.exp(-9 * dt); z.kx *= k; z.ky *= k;
          if (Math.abs(z.kx) + Math.abs(z.ky) < 0.01) z.kx = z.ky = 0;
        }
        if (z.state === "dead") { z.deadT += dt; z.fall = Math.min(1, z.deadT / 0.55); continue; }
        if (z.puppet) continue;                                     // infecção: zumbi controlado por um jogador
        z.stagger = Math.max(0, z.stagger - dt); z.slowT = Math.max(0, z.slowT - dt);
        const hd = Math.hypot(this.px - z.x, this.py - z.y) || 1e-6;
        z.groanT -= dt;
        if (z.groanT <= 0) {
          z.groanT = z.elite ? this.uniform(5, 10) : this.uniform(4, 9);
          const rx = Math.cos(this.yaw), ry = Math.sin(this.yaw);
          this.events.push(["groan", hd, z.kind, clamp(((z.x - this.px) * rx + (z.y - this.py) * ry) / hd, -1, 1)]);
        }
        if (z.hunt) {                                               // sala personalizada: o gigante só caça o time dele
          if (this.gm === "pvp") { z.hp = z.maxHp; z.stagger = 0; }    // vida infinita (só morre quando a rodada é decidida)
          const q = this.huntTarget(z);
          if (!q) { z.state = "walk"; continue; }
          if (z.rest > 0) { z.rest -= dt; z.attackCd -= dt; z.state = "walk"; continue; }   // descansando depois do golpe: fica parado
          if (q.me) this.zombieAI(z, dt, base);
          else { const sx = this.px, sy = this.py, sw = this.yaw; this._hp = [sx, sy]; this._tgt = q.p; this.px = q.x; this.py = q.y; this.yaw = q.p.yaw; this.zombieAI(z, dt, base); this.px = sx; this.py = sy; this.yaw = sw; this._tgt = null; }
          continue;
        }
        const tg = this.others.length ? this.nearestTarget(z.x, z.y) : null;
        if (tg) {                                                    // co-op: o zumbi persegue o jogador mais perto
          const sx = this.px, sy = this.py, sw = this.yaw;
          this._hp = [sx, sy]; this._tgt = tg; this.px = tg.x; this.py = tg.y; this.yaw = tg.yaw;
          this.zombieAI(z, dt, base);
          this.px = sx; this.py = sy; this.yaw = sw; this._tgt = null;
        } else this.zombieAI(z, dt, base);
      }
      const live = this.aliveZombies().filter((z) => !z.wraith && !z.puppet);   // infectado (jogador) não é empurrado: a posição dele vem do jogador, e o empurrão no chão o tirava de escadas e terraços
      for (let i = 0; i < live.length; i++) {
        const a = live[i];
        for (let j = i + 1; j < live.length; j++) {
          const b = live[j], sep = ZOMBIE_SEP * Math.max(a.s, b.s);
          let dx = b.x - a.x, dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < sep * sep) {
            let d = Math.sqrt(d2);
            if (d < 1e-4) { dx = 0.01; dy = 0; d = 0.01; }
            const push = (sep - d) * 0.5;
            a.x -= (dx / d) * push; a.y -= (dy / d) * push; b.x += (dx / d) * push; b.y += (dy / d) * push;
          }
        }
      }
      for (const z of live) [z.x, z.y] = pushOut(z.x, z.y, ZOMBIE_R * z.s);
      if (this.gm !== "dev") this.zombies = this.zombies.filter((z) => !(z.state === "dead" && z.deadT > 6));   // no laboratório o corpo fica (dá para levantar)
    }

    zombieAI(z, dt, base) {
      if (z.dev && this.devAI && this.devAI(z, dt, base)) return;                // Zumbi Developer: zumbi obedecendo um comando
      if (this.gm === "predio" && this.towerAI) { this.towerAI(z, dt, base); return; }
      const dx = this.px - z.x, dy = this.py - z.y, dist = Math.hypot(dx, dy) || 1e-6;
      if (z.tank) { this.updateTank(z, dt, dist); return; }
      if (z.lumber) { this.updateLumber(z, dt, dist, dx, dy); return; }
      if (z.samurai) { this.updateSamurai(z, dt, dist, dx, dy); return; }
      if (z.wraith) { this.updateWraith(z, dt, dist); return; }
      const diff = wrapAngle(Math.atan2(-dx, dy) - z.yaw);
      z.yaw = wrapAngle(z.yaw + clamp(diff, -7 * dt, 7 * dt));
      if (dist < ATTACK_RANGE * z.s * (z.brute ? 1.1 : 1)) {
        z.state = "attack"; z.attackT += dt; z.attackCd -= dt;
        if (z.attackCd <= 0) { z.attackCd = z.pvDmg ? 3.5 : z.giant ? 1.9 : z.brute ? 1.4 : 1; if (z.pvDmg) z.rest = 2.2; this.hurt(z.pvDmg || base * this.diff.dmg * z.dmgMul, z, z.pvDmg ? { pierce: true } : undefined); if (z.giant) this.shake = Math.max(this.shake, 0.9); }   // gigante do PvP: golpe lento e descanso depois
        return;
      }
      z.state = "walk"; z.attackCd = Math.max(z.attackCd, z.pvDmg ? 0.8 : 0.3);   // gigante do PvP: demora para armar o golpe (dá para desviar)
      const spd = z.speed * (z.stagger > 0 ? 0.25 : 1) * (z.slowT > 0 ? (z.giant ? 0.85 : 0.55) : 1) * (z.limp ? 0.8 : 1);
      this.walkToward(z, dt, dx, dy, dist, spd);
    }

    canTake(p) { return p.kind !== "health" || this.hp < this.maxHp; }
    takePickup(p) {
      if (p.kind === "health") {
        const gain = Math.min(30, this.maxHp - this.hp); this.hp = Math.min(this.maxHp, this.hp + 30);
        this.events.push(["pickup", "health", Math.round(gain)]);
      } else {
        let gain = 0;
        this.slots.forEach((s, i) => {
          const before = s.reserve;
          s.reserve = Math.min(s.cfg.maxRes * (1 + this.perks.ammoPack), s.reserve + Math.round(s.cfg.ammoPick * (i === this.cur ? 1 : 0.5)));
          if (i === this.cur) gain = s.reserve - before;
        });
        this.events.push(["pickup", "ammo", gain]);
      }
    }
    updatePickups(dt) {
      const keep = [];
      for (const p of this.pickups) {
        p.age += dt; p.ttl -= dt;
        if (p.ttl <= 0) continue;
        if (!p.landed) {                       // voo: sai do corpo e quica
          p.vz -= 9.8 * dt; p.h += p.vz * dt;
          const q = pushOut(p.x + p.vx * dt, p.y + p.vy * dt, 0.25, p.gz || 0);
          if (Math.abs(q[0] - (p.x + p.vx * dt)) > 1e-6) p.vx *= -0.4;
          if (Math.abs(q[1] - (p.y + p.vy * dt)) > 1e-6) p.vy *= -0.4;
          p.x = q[0]; p.y = q[1];
          if (p.h <= 0) {
            p.h = 0;
            if (p.vz < -2.2) { p.vz *= -0.35; p.vx *= 0.5; p.vy *= 0.5; } else { p.landed = true; p.vx = p.vy = p.vz = 0; }
          }
        }
        const d = Math.hypot(p.x - this.px, p.y - this.py);
        let rb = null, rd = 1e9;                                    // co-op: aliado mais perto que pode pegar o item
        if (this.others.length && p.age > 0.35) for (const o of this.others) if (o.alive && o.team !== "z" && (!p.own || p.own === o.id) && (p.kind !== "health" || o.hp < o.maxHp)) { const dd = Math.hypot(p.x - o.x, p.y - o.y); if (dd < rd) { rd = dd; rb = o; } }
        if (rb && rd < PICK_R) { this.takeRemote(rb, p); continue; }
        if (rb && !(this.alive && this.mine(p) && d <= rd) && rd < MAGNET_R) {     // ímã do aliado
          p.pull = Math.min(1, p.pull + dt * 2.5);
          const sp = (2.5 + 7 * p.pull) * dt, k = Math.min(1, sp / Math.max(rd, 1e-3));
          p.x += (rb.x - p.x) * k; p.y += (rb.y - p.y) * k;
          if (p.landed) p.h = Math.min(0.25, p.h + dt);
        } else if (this.alive && this.team !== "z" && p.age > 0.35 && this.mine(p)) {
          const ok = this.canTake(p);
          if (d < PICK_R && ok) { this.takePickup(p); continue; }
          if (ok && d < MAGNET_R * this.magnetK) {              // ímã: o item desliza até você
            p.pull = Math.min(1, p.pull + dt * 2.5);
            const sp = (2.5 + 7 * p.pull) * dt, k = Math.min(1, sp / Math.max(d, 1e-3));
            p.x += (this.px - p.x) * k; p.y += (this.py - p.y) * k;
            if (p.landed) p.h = Math.min(0.25, p.h + dt);
          } else p.pull = Math.max(0, p.pull - dt * 2);
          if (!ok && d < 1.6) {
            p.fullT -= dt;
            if (p.fullT <= 0) { p.fullT = 3; this.events.push(["pickup_full"]); }
          }
        }
        keep.push(p);
      }
      this.pickups = keep;
    }

    // alvo sob a mira (usado pelo tiro automático no celular)
    aimTarget(maxDist) {
      const sway = this.aimSway(), yaw = this.yaw + sway[0], pitch = this.pitch + this.recoil + sway[1], cp = Math.cos(pitch);
      const h = this.cast(this.px, this.py, this.eyeH(), -Math.sin(yaw) * cp, Math.cos(yaw) * cp, Math.sin(pitch));
      return h.kind === "zombie" && h.t <= (maxDist || 45) ? h.z : null;
    }

    update(dt, inp) {
      this.time += dt;
      this.shake *= Math.exp(-4.5 * dt);
      this.hurtT = Math.max(0, this.hurtT - dt); this.hitmarkT = Math.max(0, this.hitmarkT - dt);
      this.bannerT = Math.max(0, this.bannerT - dt); this.flashT = Math.max(0, this.flashT - dt);
      { const R = this.w().cfg.rec, k = Math.exp(-R.rec * dt); this.recoil *= k; this.recoilYaw *= k; this.sustain = Math.max(0, this.sustain - R.settle * dt * 0.5); }
      this.kick *= Math.exp(-16 * dt); this.heat = Math.max(0, this.heat - 0.9 * dt);
      for (const e of this.sched) e.t -= dt;
      for (const e of this.sched) if (e.t <= 0) { if (e.fn === "melee") this.doMelee(); else if (e.fn === "shake") this.shake = Math.max(this.shake, e.v); else if (e.ev) this.events.push(e.ev); }
      this.sched = this.sched.filter((e) => e.t > 0);
      if (this.alive) {
        if (this.tw && this.tw.hide) { this.moving = false; this.sprinting = false; this.ads = false; }   // escondido no armário: não anda
        else this.updatePlayer(dt, inp);
        if (this.hp < 30) { this.hbT -= dt; if (this.hbT <= 0) { this.hbT = 0.5 + this.hp / 60; this.events.push(["heart"]); } }
      } else { this.moving = false; this.ads = false; }
      this.invulnT = Math.max(0, this.invulnT - dt); this.boostT = Math.max(0, this.boostT - dt);
      for (const q of this.others) if (q.invulnT > 0) q.invulnT = Math.max(0, q.invulnT - dt);   // invencibilidade de quem renasceu (co-op/infecção) também acaba
      {                                                                        // chão: sobe degraus, cai de beiradas
        const g = groundAt(this.px, this.py, this.gz);
        if (g >= this.gz) { this.gz = g; this.vz = 0; }
        else { this.vz -= 22 * dt; this.gz = Math.max(g, this.gz + this.vz * dt); if (this.gz <= g) this.vz = 0; }
      }
      if (this.alive && (this.kvx || this.kvy)) {                               // empurrões (investida, batida de escudo, onda de choque)
        [this.px, this.py] = pushOut(this.px + this.kvx * dt, this.py + this.kvy * dt, PLAYER_R, this.gz);
        const k = Math.exp(-6 * dt); this.kvx *= k; this.kvy *= k;
        if (Math.abs(this.kvx) + Math.abs(this.kvy) < 0.05) this.kvx = this.kvy = 0;
      }
      this.potCd = Math.max(0, this.potCd - dt);
      if (this.pv && !this.pv.ammo) for (const s of this.slots) s.reserve = Math.max(s.reserve, s.cfg.maxRes);   // sala personalizada sem munição finita
      if (this.coop && this.coop.role === "guest") { this.mirrorStep(dt); this.updateCracks(dt); this.potsVisual(dt); return; }   // convidado: o mundo vem pelo anfitrião
      if (this.gm === "infect") { this.updateInfect(dt); this.updateZombies(dt); this.updatePickups(dt); this.updateBoosts(dt); this.updatePots(dt); }
      else if (this.gm === "explore") { this.updateBoosts(dt); }
      else if (this.gm === "predio") { this.updateTower(dt); this.updateZombies(dt); this.updatePickups(dt); }
      else if (this.gm === "dev") { this.updateZombies(dt * (this.zts === undefined ? 1 : this.zts)); this.updatePickups(dt); this.updatePots(dt); }   // Zumbi Developer: sem ondas (+ fumaça e granada de teste)
      else if (this.gm === "pvp") { this.updatePvp(dt); if (this.zombies.length) this.updateZombies(dt); this.updatePots(dt); this.pvHist(); return; }   // + granadas de fumaça     // sala personalizada: sem zumbis, rodadas entre jogadores
      else { this.updateWaves(dt); this.updateZombies(dt); this.updatePickups(dt); this.updateCracks(dt); }
      if (this.coop && !this.alive && !this.reviveWait && !this.over && !this.others.some((o) => o.alive)) this.over = true;   // (a sala personalizada sai antes, em updatePvp)
    }

    // =====================================================================================================
    //  CO-OP ONLINE  (o anfitrião roda o mundo; convidados mandam posição/tiros e recebem o estado)
    // =====================================================================================================
    enableCoop(role, id) { this.coop = { role, id }; this.over = false; this.others = []; this.pout = []; }
    fx(id, ev) { this.pout.push([id, ev]); }                         // mensagem direcionada a um jogador
    popOut() { const o = this.pout; this.pout = []; return o; }
    hostDist(x, y) { const h = this._tgt && this._hp ? this._hp : [this.px, this.py]; return Math.hypot(x - h[0], y - h[1]); }
    // ---- anfitrião ----
    addRemote(id, name, info) {
      info = info || {};
      const pk = Object.assign({ hp: 0, armor: 0, dmg: 0, vest: 0 }, info.perks || {});
      const lo = Array.isArray(info.loadout) && info.loadout.length === 2 ? info.loadout : [{ id: "ax4", a: {} }, { id: "p45", a: {} }];
      let cfgs; try { cfgs = [buildSlot(lo[0]).cfg, buildSlot(lo[1]).cfg]; } catch (e) { cfgs = [buildSlot({ id: "ax4", a: {} }).cfg, buildSlot({ id: "p45", a: {} }).cfg]; }
      const n = this.others.length + 1, maxHp = 100 + 10 * clamp(pk.hp | 0, 0, 10), armorMax = 25 * clamp(pk.armor | 0, 0, 4) + 50 * clamp(pk.vest | 0, 0, 1);
      const a = { id, name: String(name || "Jogador").slice(0, 14), x: -2 + n * 1.6, y: -4, yaw: 0, pitch: 0, hp: maxHp, maxHp, armor: armorMax, armorMax, alive: true,
        wi: lo[0].id, cr: 0, mv: 0, kills: 0, hs: 0, bonus: 0, cfgs, dmgBoost: 1 + 0.05 * clamp(pk.dmg | 0, 0, 10), invulnT: 0, shotT: 0,
        mel: Object.assign({ dmg: MELEE_DMG, range: MELEE_RANGE, cd: MELEE_CD, knock: 6 }, info.melee && info.melee.dmg ? { dmg: clamp(info.melee.dmg, 10, 200), range: clamp(info.melee.range || MELEE_RANGE, 1, 3), cd: clamp(info.melee.cd || MELEE_CD, 0.3, 2), knock: clamp(info.melee.knock || 6, 0, 12) } : {}) };
      this.others = this.others.filter((o) => o.id !== id); this.others.push(a);
      return a;
    }
    removeRemote(id) { this.others = this.others.filter((o) => o.id !== id); }
    remote(id) { return this.others.find((o) => o.id === id) || null; }
    setRemote(id, m) {
      const a = this.remote(id); if (!a) return;
      const gz = clamp(Number(m.z) || 0, 0, 20);
      if (a.alive) {
        let nx = clamp(Number(m.x) || 0, -ARENA, ARENA), ny = clamp(Number(m.y) || 0, -ARENA, ARENA);
        if (this.gm === "pvp" && !(a.tpUntil > this.time)) {            // anti-trapaça (sala personalizada): sem teleporte, velocidade impossível ou atravessar contêiner
          const dt = Math.max(0, this.time - (a.lastS || this.time)), max = PLAYER_SPEED * 1.65 * ((this.pv && this.pv.spd) || 1) * 1.3 * dt + 1.2, d = Math.hypot(nx - a.x, ny - a.y);
          if (d > max) { const k = max / d; nx = a.x + (nx - a.x) * k; ny = a.y + (ny - a.y) * k; a.flags = (a.flags || 0) + 1; }
          for (const b of BOXES) if (nx > b[0] + 0.05 && nx < b[1] - 0.05 && ny > b[2] + 0.05 && ny < b[3] - 0.05 && gz < b[4] - 0.3 && gz + 1.6 > (b[5] || 0)) { nx = a.x; ny = a.y; a.flags = (a.flags || 0) + 1; break; }
        }
        a.lastS = this.time;
        a.mv = Math.hypot(nx - a.x, ny - a.y) > 0.02 ? 1 : 0; a.x = nx; a.y = ny;
      }
      a.yaw = Number(m.yaw) || 0; a.pitch = clamp(Number(m.pitch) || 0, -1.6, 1.6); a.cr = m.cr ? 1 : 0; a.gz = gz;
      if (typeof m.w === "string") a.wi = m.w.slice(0, 12);
    }
    asShooter(a, fn) {
      const sv = { px: this.px, py: this.py, yaw: this.yaw, dmg: this.dmgBoost, mel: this.mel, sh: this._shooter, hp: this._hostPos };
      this._hostPos = sv.hp || [this.px, this.py, this.yaw];            // onde o anfitrião está de verdade (o PvP precisa: ele também é alvo)
      this.px = a.x; this.py = a.y; this.yaw = a.yaw; this.dmgBoost = a.dmgBoost; this.mel = a.mel; this._shooter = a;
      const n0 = this.events.length;
      try { fn(); } finally {
        this.px = sv.px; this.py = sv.py; this.yaw = sv.yaw; this.dmgBoost = sv.dmg; this.mel = sv.mel; this._shooter = sv.sh; this._hostPos = sv.hp;
      }
      for (let i = n0; i < this.events.length; i++) this.events[i].src = a.id;   // de quem foi o efeito (para os convidados)
    }
    remoteShot(id, m) {
      const a = this.remote(id); if (!a || !a.alive || !m || !Array.isArray(m.d) || a.team === "z") return;
      const c = a.cfgs[m.s | 0]; if (!c) return;
      const iv = Math.max(0.04, c.delay || 0.1), now = this.time;       // anti-trapaça: no máximo a cadência da arma (com folga para a internet juntar tiros)
      a.fb = Math.min(3, (a.fb === undefined ? 3 : a.fb) + (now - (a.ft || now)) / (iv * 0.85)); a.ft = now;
      if (a.fb < 1) { a.flags = (a.flags || 0) + 1; return; }
      a.fb -= 1;
      const o = Array.isArray(m.o) ? m.o : [a.x, a.y, 1.6];
      if (Math.hypot(o[0] - a.x, o[1] - a.y) > 3) return;
      const ds = m.d.slice(0, Math.min(14, c.pellets + 1));
      if (!c.hasSil) this.shotNoise(a.x, a.y, id);
      const vt = Number(m.vt);                                         // compensação de atraso (sala personalizada), no máximo 0,35 s para trás
      this._rewindT = this.gm === "pvp" && Number.isFinite(vt) && !this.noLagComp ? this.time - clamp(this.time - vt, 0, this.lagCap || 0.35) : null;
      try { this.asShooter(a, () => {
        let first = null;
        for (const d of ds) {
          const L = Math.hypot(d[0], d[1], d[2]) || 1, dx = d[0] / L, dy = d[1] / L, dz = d[2] / L;
          const t = this.traceShot(o[0], o[1], clamp(o[2], (a.gz || 0) + 0.8, (a.gz || 0) + 2), dx, dy, dz, c);
          if (!first) first = t.first;
        }
        if (first) this.events.push(["rshot", a.id, c.id, o[0] - Math.sin(a.yaw) * 0.7, o[1] + Math.cos(a.yaw) * 0.7, clamp(o[2], (a.gz || 0) + 0.8, (a.gz || 0) + 2) - 0.2, first[0], first[1], first[2], !!c.hasSil]);
      }); } finally { this._rewindT = null; }
    }
    remoteMelee(id) {
      const a = this.remote(id); if (!a || !a.alive || a.team === "z") return;
      if (this.time - (a.mT || -9) < ((a.mel && a.mel.cd) || MELEE_CD) * 0.7) { a.flags = (a.flags || 0) + 1; return; }   // anti-trapaça: golpe antes do tempo
      a.mT = this.time;
      this.asShooter(a, () => this.doMelee());
      for (const e of this.events) if (e.src === a.id && (e[0] === "melee_hit" || e[0] === "melee_miss")) e.drop = true;
    }
    nearestTarget(x, y) {
      let best = null, bd = this.alive ? Math.hypot(this.px - x, this.py - y) : 1e9;
      for (const o of this.others) if (o.alive) { const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = o; } }
      return best;
    }
    nearAny(x, y, r) {
      if (this.alive && Math.hypot(x - this.px, y - this.py) < r) return true;
      for (const o of this.others) if (o.alive && Math.hypot(x - o.x, y - o.y) < r) return true;
      return false;
    }
    randomPlayer() {
      const c = []; if (this.alive) c.push({ x: this.px, y: this.py });
      for (const o of this.others) if (o.alive) c.push({ x: o.x, y: o.y });
      return c.length ? c[this.randint(c.length)] : { x: this.px, y: this.py };
    }
    hurtRemote(t, amount, z, o) {
      if (!t.alive || t.invulnT > 0) return;
      if (t.armor > 0 && !o.pierce) { const ab = Math.min(t.armor, amount * 0.6); t.armor -= ab; amount -= ab; }
      t.hp -= amount;
      const rel = z ? wrapAngle(Math.atan2(-(z.x - t.x), z.y - t.y) - t.yaw) : (o.rel || 0);
      if (!o.soft) this.fx(t.id, ["hurt", rel]);
      if (t.hp <= 0 && this.gm === "infect" && (t.team || "h") === "h") { t.hp = 1; this.becomeZombie(t.id); return; }
      if (t.hp <= 0) { t.hp = 0; t.alive = false; this.fx(t.id, ["down"]); this.events.push(["ally_down", t.id]); if (this.gm === "pvp" && z && z.hunt) this.events.push(["pkill", "giant", t.id, 0]); }
    }
    takeRemote(a, p) {
      if (p.kind === "health") { const gain = Math.min(30, a.maxHp - a.hp); a.hp = Math.min(a.maxHp, a.hp + 30); this.fx(a.id, ["pickup", "health", Math.round(gain)]); }
      else this.fx(a.id, ["pickup", "ammo", 0]);
    }
    teamAlive() { return this.alive || this.others.some((o) => o.alive); }
    respawnDead() {
      this.reviveWait = false;
      const at = (i) => [-2 + i * 1.6, -4];
      if (!this.alive) { this.alive = true; this.hp = this.maxHp; this.armor = this.armorMax; this.invulnT = 3; this.px = 0; this.py = -4; this.kvx = this.kvy = 0; this.events.push(["respawned"]); }
      this.others.forEach((o, i) => { if (!o.alive) { o.alive = true; o.hp = o.maxHp; o.armor = o.armorMax; o.invulnT = 3; const q = at(i + 1); o.x = q[0]; o.y = q[1]; this.fx(o.id, ["respawn", q[0], q[1]]); } });
    }
    // jogador local + aliados -> lista para o pacote
    makeSnapshot(newZ, newP) {
      const r2 = (v) => Math.round(v * 100) / 100;
      const z = [];
      for (const q of this.zombies) z.push([q.id, r2(q.x), r2(q.y), r2(q.yaw), q.state, Math.round(q.hp), r2(q.hitT), r2(q.deadT), r2(q.phase), r2(q.attackT), q.act, r2(q.actT), r2(q.seqT), r2(q.vis), q.atk, q.combo, q.dodgeDir, q.headGone ? 1 : 0, q.untouch ? 1 : 0, r2(q.shield), r2(q.gz || 0), q.ax || 0, q.ay || 0]);
      const p = this.pickups.map((k) => [k.id, r2(k.x), r2(k.y), r2(k.h), k.landed ? 1 : 0, r2(k.pull)]);
      const me = this.coop.id, pl = [[me, r2(this.px), r2(this.py), r2(this.yaw), r2(this.pitch), Math.round(this.hp), this.maxHp, this.alive ? 1 : 0, this.w().cfg.id, this.crouchT > 0.5 ? 1 : 0, this.moving ? 1 : 0, Math.round(this.armor), this.kills, this.headshots, this.bonus, this.team || "h", this.armorMax, r2(this.gz)]];
      for (const o of this.others) pl.push([o.id, r2(o.x), r2(o.y), r2(o.yaw), r2(o.pitch), Math.round(o.hp), o.maxHp, o.alive ? 1 : 0, o.wi, o.cr, o.mv, Math.round(o.armor), o.kills, o.hs, o.bonus, o.team || "h", o.armorMax || 0, r2(o.gz || 0), o.bot ? o.name : ""]);
      return { tm: r2(this.time), w: this.wave, zl: this.aliveZombies().length + this.toSpawn, sc: this.score, bw: this.between ? 1 : 0, pt: r2(this.pauseT), bn: this.banner, bs: this.bannerSub, bT: r2(this.bannerT), z, p, pl, zn: newZ, pn: newP, inf: this.inf ? [this.inf.ph, Math.ceil(this.inf.t), this.inf.hu, this.inf.zo, this.inf.win] : 0, bo: this.boosts ? this.boosts.map((b) => (b.on ? 1 : 0)) : 0,
        po: this.pots.length ? this.pots.map((p) => [p.id, p.k, r2(p.x), r2(p.y), r2(p.z), r2(p.vx), r2(p.vy), r2(p.vz)]) : 0,
        ar: this.areas.length ? this.areas.map((a) => [a.id, a.k, r2(a.x), r2(a.y), r2(a.z), r2(a.r), r2(a.t)]) : 0,
        pv: this.pv ? this.pvState() : 0 };
    }
    // registros estáticos de zumbis e itens novos (enviados uma vez)
    staticZombie(q) { return { id: q.id, x: q.x, y: q.y, hp: q.maxHp, sp: q.speed, k: q.kind, v: q.variant, dm: q.dmgMul, s: q.s, tn: q.tint, lm: q.limp ? 1 : 0, ap: q.armPose, ph: q.phase, pu: q.puppet || "" }; }
    staticPickup(k) { return { id: k.id, k: k.kind, x: k.x, y: k.y, ow: k.own || "" }; }
    mine(p) { return !p.own || !this.coop || p.own === this.coop.id; }          // item pessoal (infecção): só o dono vê
    // ---- MODO INFECÇÃO (anfitrião): um jogador vira zumbi e infecta os outros ----
    // =====================================================================================================
    //  POÇÕES ARREMESSÁVEIS (teste · só humanos no modo Infecção)
    //  fogo: poça de 3 m por 6 s, 100 de dano/s nos zumbis (e queima mais 1,5 s depois de sair)
    //  cura: nuvem de 3,5 m por 6 s, +16 de vida/s para os humanos dentro
    // =====================================================================================================
    throwPotion(id, k, o, d) {                                        // anfitrião: cria a garrafa voando
      const dev = this.gm === "dev", pvp = this.gm === "pvp" || dev;   // Zumbi Developer: fumaça e granada à vontade no laboratório (offline)
      if (pvp ? k !== "smoke" && k !== "frag" : this.gm !== "infect" || (k !== "fire" && k !== "heal")) return false;
      const me = dev || id === this.coop.id, q = me ? { team: this.team || "h", alive: this.alive } : this.remote(id);
      if (!q || !q.alive || (!pvp && (q.team || "h") !== "h")) return false;
      if (pvp && !dev) {                                                      // sala personalizada: 1 fumaça por jogador a cada rodada
        const P = this.pv; if (!P || P.ph !== "play") return false;
        P.sm = P.sm || {}; const key = id + ":" + k; if ((P.sm[key] || 0) >= 1) return false; P.sm[key] = (P.sm[key] || 0) + 1;   // 1 de cada tipo
      }
      const L = Math.hypot(d[0], d[1], d[2]) || 1, V = POT.speed;
      this.pots.push({ id: this.nextPot++, k, own: id, x: o[0], y: o[1], z: o[2], vx: (d[0] / L) * V, vy: (d[1] / L) * V, vz: (d[2] / L) * V + POT.lift, t: 0 });
      this.events.push(["pot_throw", k, o[0], o[1]]);
      return true;
    }
    myThrow(k) {                                                      // jogador local: direção da mira
      if (this.potCd > 0 || !this.alive) return null;
      if (this.gm === "dev" ? k !== "smoke" && k !== "frag" : this.gm === "pvp" ? (k !== "smoke" && k !== "frag") || this.spec || !this.pv || this.pv.ph !== "play" : (this.team || "h") !== "h" || this.gm !== "infect") return null;
      this.potCd = POT.cd;
      const cp = Math.cos(this.pitch), d = [-Math.sin(this.yaw) * cp, Math.cos(this.yaw) * cp, Math.sin(this.pitch)];
      const o = [this.px + d[0] * 0.4, this.py + d[1] * 0.4, (this.gz || 0) + EYE_H - CROUCH_DROP * (this.crouchT || 0) - 0.15];
      return { k, o, d };
    }
    potHit(p) {                                                       // a garrafa bate em algo?
      if (Math.abs(p.x) > ARENA || Math.abs(p.y) > ARENA) return true;
      if (p.z <= groundAt(p.x, p.y, p.z - STEP)) return true;
      for (const b of BOXES) if (p.x > b[0] && p.x < b[1] && p.y > b[2] && p.y < b[3] && p.z > b[5] && p.z < b[4]) return true;
      for (const z of this.zombies) if (z.state !== "dead" && Math.hypot(z.x - p.x, z.y - p.y) < 0.6 && p.z > (z.gz || 0) + 0.1 && p.z < (z.gz || 0) + 2.1) return true;
      return false;
    }
    updatePots(dt) {
      for (let i = this.pots.length - 1; i >= 0; i--) {
        const p = this.pots[i]; let hit = false;
        p.t += dt;
        if (p.k === "frag") { if (this.fragStep(p, dt)) this.pots.splice(i, 1); continue; }   // granada: quica e explode no tempo
        for (let s = 0; s < 3 && !hit; s++) {
          const h = dt / 3, px = p.x, py = p.y, pz = p.z;
          p.vz -= POT.grav * h; p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
          if (this.potHit(p)) { hit = true; p.x = px; p.y = py; p.z = pz; }
        }
        if (!hit && p.t < 5) continue;
        this.pots.splice(i, 1);
        const gz = groundAt(p.x, p.y, p.z + 0.3), A = POT[p.k];
        this.areas.push({ id: this.nextPot++, k: p.k, own: p.own, x: p.x, y: p.y, z: gz, r: A.r, t: A.dur, tick: 0 });
        this.events.push(["pot_break", p.k, p.x, p.y, gz]);
      }
      const ps = this.infPlayers();
      for (let i = this.areas.length - 1; i >= 0; i--) {
        const a = this.areas[i]; a.t -= dt; a.tick -= dt;
        if (a.t <= 0) { this.areas.splice(i, 1); continue; }
        if (a.tick > 0) continue;
        a.tick = 0.25;
        const inside = (x, y, gz) => Math.hypot(x - a.x, y - a.y) < a.r && Math.abs((gz || 0) - a.z) < 1.6;
        if (a.k === "fire") { for (const z of this.zombies) if (z.state !== "dead" && inside(z.x, z.y, z.gz)) { z.burnT = POT.fire.after; z.burnBy = a.own; z.burnIn = true; } }
        else if (a.k === "heal") for (const q of ps) if (q.team === "h" && q.alive && inside(q.x, q.y, q.gz)) {
          const P = q.p; if (P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + POT.heal.hps * 0.25); if (q.me) this.healT = 0.3; }
        }
      }
      this.burnT = (this.burnT || 0) - dt;
      if (this.burnT <= 0) {                                            // queimadura: 4 vezes por segundo
        this.burnT = 0.25;
        for (const z of this.zombies) {
          if (z.state === "dead" || !(z.burnT > 0)) continue;
          const dmg = (z.burnIn ? POT.fire.dps : POT.fire.dps * 0.5) * 0.25; z.burnIn = false; z.burnT -= 0.25;
          this.burnZombie(z, dmg, z.burnBy);
        }
      }
    }
    fragStep(p, dt) {                                                 // granada explosiva: quica nas paredes/chão e explode quando acaba o pavio
      for (let s = 0; s < 3; s++) {
        const h = dt / 3, px = p.x, py = p.y, pz = p.z;
        p.vz -= POT.grav * h; p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
        if (!this.potHit(p)) continue;
        const gz = groundAt(px, py, pz + 0.3);
        if (p.z <= gz + 0.05) { p.x = px; p.y = py; p.z = gz + 0.06; p.vz = Math.abs(p.vz) * 0.32; p.vx *= 0.62; p.vy *= 0.62; if (p.vz < 0.6) p.vz = 0; }   // chão
        else {                                                        // parede: descobre de que lado bateu e rebate
          p.x = px; p.y = py; p.z = pz;
          const tx = { x: px + p.vx * h, y: py, z: pz }, hitX = this.potHit(tx);
          if (hitX) p.vx = -p.vx * 0.45; else p.vy = -p.vy * 0.45;
          if (hitX && this.potHit({ x: px, y: py + p.vy * h, z: pz })) p.vy = -p.vy * 0.45;
        }
      }
      if (p.t < POT.frag.fuse) return false;
      this.fragBoom(p); return true;
    }
    fragBoom(p) {
      const F = POT.frag, gz = groundAt(p.x, p.y, p.z + 0.3), z = Math.max(p.z, gz);
      this.events.push(["frag_boom", p.x, p.y, z]);
      if (this.gm === "dev") {                                        // laboratório: a explosão fere os zumbis invocados (para testar o raio)
        for (const q of this.zombies) {
          if (q.state === "dead") continue;
          const d = Math.hypot(q.x - p.x, q.y - p.y, ((q.gz || 0) + 1) - (z + 0.3));
          if (d >= F.r || segBlocked(p.x, p.y, q.x, q.y, Math.min(z + 0.5, (q.gz || 0) + 1.2))) continue;
          const dmg = F.dmg * Math.pow(1 - d / F.r, 1.3); if (dmg < 2) continue;
          const sv = this._shooter; this._shooter = null; try { this.damageZombie(q, dmg, "body", [q.x, q.y, (q.gz || 0) + 1.1], { melee: true, knock: 0 }); } finally { this._shooter = sv; }
        }
        return;
      }
      if (!this.pv || this.pv.ph !== "play") return;
      const own = p.own, o = own && own !== this.coop.id ? this.remote(own) : null;
      const team = o ? o.team : own === this.coop.id ? this.team : null;
      for (const q of this.pvList()) {
        if (!q.alive || q.team === team) continue;                    // sem fogo amigo (igual aos tiros)
        const d = Math.hypot(q.x - p.x, q.y - p.y, (q.gz + 1) - (z + 0.3));
        if (d >= F.r) continue;
        if (segBlocked(p.x, p.y, q.x, q.y, Math.min(z + 0.5, q.gz + 1.2))) continue;   // atrás de parede/contêiner: protegido
        const dmg = F.dmg * Math.pow(1 - d / F.r, 1.3);
        if (dmg < 2) continue;
        const pt = [q.x, q.y, q.gz + 1.1], hit = () => this.damagePlayer(q, dmg, "torso", pt);
        if (o) this.asShooter(o, hit); else { const sv = this._shooter; this._shooter = null; try { hit(); } finally { this._shooter = sv; } }
      }
    }
    burnZombie(z, dmg, own) {                                         // dano de fogo creditado a quem jogou
      const c = { melee: true, knock: 0, fire: true }, p = [z.x, z.y, (z.gz || 0) + 1.2];
      const o = own && own !== this.coop.id ? this.remote(own) : null;
      if (o) this.asShooter(o, () => this.damageZombie(z, dmg, "body", p, c));
      else { const sv = this._shooter; this._shooter = null; try { this.damageZombie(z, dmg, "body", p, c); } finally { this._shooter = sv; } }
    }
    potsVisual(dt) {                                                  // convidado: a garrafa continua voando entre um estado e outro
      for (const p of this.pots) {
        p.vz -= POT.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.t += dt;
        if (p.k === "frag") { const g = groundAt(p.x, p.y, p.z + 0.3); if (p.z < g + 0.06) { p.z = g + 0.06; p.vz = 0; p.vx *= 0.9; p.vy *= 0.9; } }   // granada parada no chão até o próximo pacote
      }
      for (const a of this.areas) a.t -= dt;
    }
    infectStart() {
      this.gm = "infect"; this.inf = { ph: "prep", t: 10, hu: 0, zo: 0, win: "" }; this.team = "h";
      this.infVest(this);
      for (const o of this.others) { o.team = "h"; this.infVest(o); }
      const sp0 = this.ringSpot(0); this.px = sp0[0]; this.py = sp0[1];
      this.zombies = []; this.pickups = []; this.toSpawn = 0; this.queue = []; this.giantsLeft = 0; this.between = false; this.wave = 1;
      this.pots = []; this.areas = []; this.potLeft = null;              // poções voltam para 2 (+bolsa) a cada partida
    }
    infVest(p) { p.armorMax = Math.max(p.armorMax || 0, 50); p.armor = p.armorMax; }   // infecção: todo humano começa com colete
    infectJoin(id) {                                                  // jogador entrou na sala de infecção
      const o = this.remote(id); if (!o) return;
      if (this.inf.ph === "prep") {
        o.team = "h"; this.infVest(o);
        const sp = this.ringSpot(this.others.indexOf(o) + 1); o.x = sp[0]; o.y = sp[1]; o.gz = 0;
        if (!o.bot) this.fx(id, ["respawn", sp[0], sp[1]]);
      } else this.becomeZombie(id);
    }
    ringSpot(i) { const a = i * 2.39996 + 0.4, r = 7.5 + (i % 3) * 1.6; return [Math.cos(a) * r, Math.sin(a) * r]; }   // em volta do chafariz
    // ---------- bots (anfitrião controla; para os outros parecem jogadores) ----------
    addBot(id, name) {
      const W = ["ax4", "smg", "brutus", "ax4", "p45", "revolver", "smg"], w = W[this.randint(W.length)];
      const o = this.addRemote(id, name, { loadout: [{ id: w, a: {} }, { id: "p45", a: {} }] });
      o.bot = { stam: 100, tired: false, t: 0, wp: null, stuck: 0, detourT: 0, detour: 0, shootT: 0.5 + this.rnd(), aimErr: 0.03 + this.rnd() * 0.05, lastX: o.x, lastY: o.y, lastD: 0 };
      o.gz = 0; o.vz = 0; o.boostT = 0;
      Nav.get();                                                                 // monta a grade de navegação uma vez (antes da partida)
      if (this.gm === "infect") this.infectJoin(id);
      return o;
    }
    shotNoise(x, y, id) {                                                      // tiro faz barulho: infectados por perto ouvem e vão até quem atirou
      if (this.gm !== "infect") return;
      const N = this.noises || (this.noises = []), now = this.botClock || 0;
      N.push({ x, y, id, t: now }); while (N.length && now - N[0].t > 0.6) N.shift(); if (N.length > 40) N.shift();
    }
    inFov(o, x, y, fov) { return Math.abs(wrapAngle(Math.atan2(-(x - o.x), y - o.y) - (o.yaw || 0))) <= fov / 2; }   // está na frente do bot?
    botScan(o, dt) {                                                           // parado: olha em volta aos poucos (não tem olho nas costas)
      const B = o.bot; B.scanT = (B.scanT || 0) - dt;
      if (B.scanT <= 0) { B.scanT = 0.8 + this.rnd() * 1.4; B.scanYaw = (o.yaw || 0) + (this.rnd() - 0.5) * BOT_AI.scan; }
      const dy = wrapAngle((B.scanYaw ?? o.yaw ?? 0) - (o.yaw || 0)); o.yaw = (o.yaw || 0) + Math.sign(dy) * Math.min(Math.abs(dy), 3 * dt);
    }
    botLos(o, x, y, h) {
      const ex = o.x, ey = o.y, ez = (o.gz || 0) + 1.6, dx = x - ex, dy = y - ey, dz = h - ez, L = Math.hypot(dx, dy, dz) || 1;
      const r = this.cast(ex, ey, ez, dx / L, dy / L, dz / L, null, L + 0.5);
      return r.kind === "zombie" || r.t >= L - 0.3;
    }
    botMove(o, ang, spd, dt) {
      const B = o.bot;
      if (B.detourT > 0) { B.detourT -= dt; ang += B.detour; }
      const mx = -Math.sin(ang), my = Math.cos(ang);
      const nx = o.x + mx * spd * dt, ny = o.y + my * spd * dt;
      const q = pushOut(nx, ny, PLAYER_R, o.gz || 0);
      const moved = Math.hypot(q[0] - o.x, q[1] - o.y);
      o.x = q[0]; o.y = q[1]; o.mv = moved > 0.002 ? 1 : 0;
      const g = groundAt(o.x, o.y, o.gz || 0);                                   // escadas e beiradas
      if (g >= (o.gz || 0)) { o.gz = g; o.vz = 0; } else { o.vz = (o.vz || 0) - 22 * dt; o.gz = Math.max(g, o.gz + o.vz * dt); }
      B.stuckWin = Math.max(0, (B.stuckWin || 0) - dt); if (!B.stuckWin) B.stuckN = 0;
      if (moved < spd * dt * 0.35) {
        B.stuck += dt;
        if (B.stuck > 0.5) {
          B.stuck = 0; B.stuckN = (B.stuckN || 0) + 1; B.stuckWin = 4;
          if (B.stuckN >= 3) {                                                   // preso de verdade (quina de escada/terraço): volta para o centro do nó do mapa mais perto
            const id = Nav.locate(o.x, o.y, o.gz || 0), M = Nav.get();
            if (id >= 0) { o.x = M.X[id]; o.y = M.Y[id]; o.gz = M.Z[id]; o.vz = 0; }
            B.stuckN = 0;
          }
          B.detour = (this.rnd() < 0.5 ? -1 : 1) * (0.9 + this.rnd() * 1.2); B.detourT = 0.6 + this.rnd() * 0.8; B.wp = null; B.path = null; B.repath = 0;
        }
      }
      else B.stuck = Math.max(0, B.stuck - dt);
    }
    // IA dos bots ("treinada" em partidas simuladas: tools/tbots.js). BOT_AI guarda os parâmetros escolhidos.
    botFollow(o, dt, spd) {                                                    // anda pelo caminho do A*
      const B = o.bot, P = B.path; if (!P || B.pi >= P.length) return false;
      while (B.pi < P.length - 1 && Math.hypot(P[B.pi][0] - o.x, P[B.pi][1] - o.y) < 0.5) B.pi++;
      const j = Math.min(P.length - 1, B.pi + 4);                                // corta caminho quando dá para ir reto
      if (j > B.pi && Math.abs(P[j][2] - (o.gz || 0)) < 0.3 && Nav.los(o.x, o.y, o.gz || 0, P[j][0], P[j][1])) B.pi = j;
      const w = P[B.pi];
      if (B.pi === P.length - 1 && Math.hypot(w[0] - o.x, w[1] - o.y) < 0.4) { B.path = null; o.mv = 0; return false; }
      const ang = Math.atan2(-(w[0] - o.x), w[1] - o.y);
      this.botMove(o, ang, spd, dt); B.moveAng = ang; return true;
    }
    botGo(o, x, y, z, maxN) { const B = o.bot; B.path = Nav.path(o.x, o.y, o.gz || 0, x, y, z, maxN || 7000); B.pi = 0; B.goal = [x, y, z]; B.repath = 0; }
    botSpots() {                                                               // esconderijos espalhados: lugares altos com vista e cantos dentro de casas
      const AI = BOT_AI, key = MAP + AI.spotMode;
      if (this._spots && this._spots.key === key) return this._spots.list;
      const M = Nav.get(), cand = [];
      for (let id = 0; id < M.n; id += 4) {
        const x = M.X[id], y = M.Y[id], z = M.Z[id]; let closed = 0, view = 0;
        for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283, dx = Math.cos(a), dy = Math.sin(a); let d = 0.5; while (d < 8 && M.free(x + dx * d, y + dy * d, z)) d += 0.5; if (d < 5) closed++; view += d; }
        const high = z > 2.4, house = closed >= 8 && z < 0.5;
        if (AI.spotMode === "high" && !high) continue;
        if (AI.spotMode === "house" && !house) continue;
        if (!high && !house) continue;
        cand.push([(high ? z * 2 + view / 12 : closed) + this.rnd() * 0.5, x, y, z]);
      }
      cand.sort((a, b) => b[0] - a[0]);
      const list = [];
      for (const c of cand) { if (list.every((q) => Math.hypot(q[0] - c[1], q[1] - c[2]) > AI.spread)) list.push([c[1], c[2], c[3]]); if (list.length >= 12) break; }
      this._spots = { key, list }; return list;
    }
    updateBots(dt) {
      const ps = this.infPlayers(), AI = BOT_AI, play = this.inf && this.inf.ph === "play";
      this.botClock = (this.botClock || 0) + dt; const now = this.botClock, calls = this.zCalls || (this.zCalls = []);
      while (calls.length && now - calls[0].t > 0.3) calls.shift();
      const zs = this.zombies.filter((z) => z.state !== "dead");
      for (const o of this.others) {
        const B = o.bot; if (!B || !o.alive) continue;
        o.boostT = Math.max(0, (o.boostT || 0) - dt);
        const sp = PLAYER_SPEED * (o.boostT > 0 ? 1.4 : 1) * ((o.team || "h") === "z" ? ZOMBIE_SPEED : 1), oz = o.gz || 0;
        B.repath = (B.repath || 0) - dt;
        if ((o.team || "h") === "z") {                                           // infectado: caça o humano mais perto pelo caminho
          if (!play) { o.mv = 0; continue; }
          // visão do infectado: só enxerga quem está à frente (campo de visão) e com vista livre; ouve quem está colado nas costas
          B.seeT = (B.seeT || 0) - dt; B.lkT = (B.lkT || 0) - dt;
          if (B.seeT <= 0) {
            B.seeT = 0.15; let best = null, bd = 1e9;
            for (const q of ps) if (q.team === "h" && q.alive) {
              const d = Math.hypot(q.x - o.x, q.y - o.y) + Math.abs(q.gz - oz) * 3; if (d >= bd || d > AI.zSense) continue;
              if (d < AI.hear || (this.inFov(o, q.x, q.y, AI.fov) && Nav.los(o.x, o.y, oz, q.x, q.y))) { bd = d; best = q; }
            }
            if (best) { B.tgId = best.id; B.lkT = AI.zMemory; calls.push({ x: o.x, y: o.y, id: best.id, t: now }); }   // avisa a horda por perto
            else {
              let hd = 1e9, hid = null;
              for (const n of this.noises || []) if (now - n.t < 0.6) { const d = Math.hypot(n.x - o.x, n.y - o.y); if (d < AI.zShotHear && d < hd) { hd = d; hid = n.id; } }   // ouviu tiro
              for (const c of calls) { const d = Math.hypot(c.x - o.x, c.y - o.y); if (d < AI.zCall && d < hd) { hd = d; hid = c.id; } }                              // outro infectado chamou
              if (hid && ps.some((q) => q.id === hid && q.team === "h" && q.alive)) { B.tgId = hid; B.lkT = AI.zMemory; }
            }
          }
          const tg = B.tgId && B.lkT > 0 ? ps.find((q) => q.id === B.tgId && q.team === "h" && q.alive) : null;
          if (!tg) {                                                             // ninguém à vista: procura pelo mapa, olhando para onde anda
            B.tgId = null;
            if (!B.path || B.repath <= 0 || B.hunt !== "roam") { const r = Nav.randomNode(() => this.rnd()); this.botGo(o, r[0], r[1], r[2]); B.hunt = "roam"; B.repath = 4 + this.rnd() * 3; }
            if (!this.botFollow(o, dt, sp)) { B.path = null; o.mv = 0; this.botScan(o, dt); } else o.yaw = B.moveAng;
            B.stam = Math.min(100, B.stam + 14 * dt); if (B.tired && B.stam > 25) B.tired = false;
            continue;
          }
          if (B.hunt === "roam") { B.hunt = ""; B.path = null; }
          const dd = Math.hypot(tg.x - o.x, tg.y - o.y), same = Math.abs(tg.gz - oz) < 1.2, ang = Math.atan2(-(tg.x - o.x), tg.y - o.y);
          // infectado cansa como o jogador: só dispara (corrida) quando a presa está perto e ainda tem fôlego
          const zRun = dd < AI.zSprint && !B.tired, zs2 = zRun ? sp * SPRINT_MULT : sp;
          if (zRun && o.mv) { B.stam -= 22 * AI.zStam * dt; if (B.stam <= 0) { B.stam = 0; B.tired = true; } }
          else { B.stam = Math.min(100, B.stam + 14 * dt); if (B.tired && B.stam > 25) B.tired = false; }
          if (dd < AI.clawR && same) { o.yaw = ang; this.claw(o.id, this.rnd() < 0.3); if (dd > 1.0) this.botMove(o, ang, zs2, dt); else o.mv = 0; continue; }
          if (same && dd < 9 && !(B.stuckN >= 2) && Nav.los(o.x, o.y, oz, tg.x, tg.y)) { o.yaw = ang; this.botMove(o, ang, zs2, dt); B.path = null; continue; }   // reto só se não está empacando
          const moved = B.goal ? Math.hypot(B.goal[0] - tg.x, B.goal[1] - tg.y) : 99;
          if (!B.path || B.repath <= 0 || moved > 2.5) { this.botGo(o, tg.x, tg.y, tg.gz, 8000); B.repath = AI.zRepath + this.rnd() * 0.4; }
          if (!this.botFollow(o, dt, zs2)) {
            B.noPathT = (B.noPathT || 0) + dt;
            if (B.noPathT > 1.2) {                                             // presa onde o caminho não chega: vai para o ponto alcançável mais perto dela (não fica andando parado na parede)
              B.noPathT = 0; let best = null, bd = 1e9;
              for (let k = 0; k < 14; k++) { const r = Nav.randomNode(() => this.rnd()); const d = Math.hypot(r[0] - tg.x, r[1] - tg.y) + Math.abs(r[2] - tg.gz); if (d < bd) { bd = d; best = r; } }
              if (best) { this.botGo(o, best[0], best[1], best[2], 8000); B.repath = 2.5; }
            } else { o.yaw = ang; this.botMove(o, ang, zs2, dt); }
          } else { B.noPathT = 0; o.yaw = B.moveAng; }
          continue;
        }
        // humano: vai para um esconderijo, segura a posição atirando e foge pelo caminho quando o zumbi chega perto
        // visão do humano: só enxerga zumbis à frente (campo de visão) com vista livre; ouve os que estão colados; lembra deles por um tempo
        B.clock = (B.clock || 0) + dt; B.visT = (B.visT || 0) - dt;
        if (!B.kn) B.kn = new Map();
        if (B.visT <= 0) {
          B.visT = 0.15; B.seen = new Set(); let tries = 0;
          const cand = zs.map((z) => [Math.hypot(z.x - o.x, z.y - o.y) + Math.abs((z.gz || 0) - oz) * 1.5, z]).filter((c) => c[0] < AI.range).sort((a, b) => a[0] - b[0]);
          for (const [d, z] of cand) {
            if (d < AI.hear) { B.kn.set(z, B.clock); continue; }
            if (!play || !this.inFov(o, z.x, z.y, AI.fov) || tries >= 4) continue;
            tries++; if (this.botLos(o, z.x, z.y, (z.gz || 0) + 1.2)) { B.kn.set(z, B.clock); B.seen.add(z); }
          }
          for (const [z, t] of B.kn) if (z.state === "dead" || B.clock - t > AI.hMemory) B.kn.delete(z);
        }
        const kz = [...B.kn.keys()];                                            // zumbis que ele sabe onde estão
        let zt = null, zd = 1e9;
        for (const z of kz) { const d = Math.hypot(z.x - o.x, z.y - o.y) + Math.abs((z.gz || 0) - oz) * 1.5; if (d < zd) { zd = d; zt = z; } }
        if (!B.spot && AI.camp) {                                               // duplas/trios no mesmo esconderijo
          const L = this.botSpots(); if (L.length) {
            const i = this.others.filter((q) => q.bot).indexOf(o), k = Math.floor(i / AI.group) % L.length, m = i % AI.group; B.spot = L[k];
            if (m) { const S = L[k], M = Nav.get(), id = Nav.locate(S[0] + Math.cos(m * 2.1) * AI.gap, S[1] + Math.sin(m * 2.1) * AI.gap, S[2]); if (id >= 0 && Math.abs(M.Z[id] - S[2]) < 0.3) B.spot = [M.X[id], M.Y[id], M.Z[id]]; }   // afastados: a garra pega quem está junto
          }
        }
        let spd = sp * 0.85, sprint = false, moving = false;
        B.vis = !!(zt && B.seen && B.seen.has(zt));
        const danger = play && zt && zd < AI.flee;
        if (danger) {
          if (!B.fleeing || B.repath <= 0) {                                   // escolhe para onde fugir: longe dos zumbis, perto de casa
            let best = null, bs = -1e9;
            for (let k = 0; k < 10; k++) {
              const a = (k / 10) * 6.283 + this.rnd() * 0.5, r = 7 + this.rnd() * 9, x = o.x + Math.cos(a) * r, y = o.y + Math.sin(a) * r;
              const id = Nav.locate(x, y, oz); if (id < 0) continue;
              const M = Nav.get(), cx = M.X[id], cy = M.Y[id];
              let dz = 1e9; for (const z of kz) dz = Math.min(dz, Math.hypot(z.x - cx, z.y - cy));
              const toward = zt ? ((cx - o.x) * (zt.x - o.x) + (cy - o.y) * (zt.y - o.y)) / (Math.hypot(cx - o.x, cy - o.y) * zd + 1e-6) : 0;
              const sc = Math.min(dz, 25) - toward * AI.away;
              if (sc > bs) { bs = sc; best = [cx, cy, M.Z[id]]; }
            }
            if (best) this.botGo(o, best[0], best[1], best[2], 3000);
            B.fleeing = true; B.repath = 0.8 + this.rnd() * 0.5;
          }
          sprint = zd < AI.sprint && !B.tired;
          moving = this.botFollow(o, dt, sprint ? sp * SPRINT_MULT : sp);
          if (!moving && zt) { const ang = Math.atan2(-(o.x - zt.x), o.y - zt.y); this.botMove(o, ang, sprint ? sp * SPRINT_MULT : sp, dt); moving = true; }
        } else if (B.vis && zd < AI.stand) {                                      // zumbi à vista e ainda longe: para e mira
          o.mv = 0;
        } else {
          if (B.fleeing) { B.fleeing = false; B.path = null; }
          if (B.spot && AI.camp) {
            const dsp = Math.hypot(B.spot[0] - o.x, B.spot[1] - o.y) + Math.abs(B.spot[2] - oz);
            if (dsp > 1.2) {
              if (!B.path || B.repath <= 0) { this.botGo(o, B.spot[0], B.spot[1], B.spot[2]); B.repath = 3 + this.rnd() * 2; if (!B.path) B.spot = null; }
              sprint = !play && dsp > 12 && !B.tired;
              moving = this.botFollow(o, dt, sprint ? sp * SPRINT_MULT : spd);
            } else { o.mv = 0; B.path = null; }
          } else {
            if (!B.path || B.repath <= 0) {                                    // passeia para longe dos zumbis e dos outros humanos
              let best = null, bs = -1e9;
              for (let k = 0; k < AI.samples; k++) {
                const r = Nav.randomNode(() => this.rnd()), dme = Math.hypot(r[0] - o.x, r[1] - o.y);
                if (dme > AI.roamR) continue;
                let dz = 40, dh = 40;
                for (const z of kz) dz = Math.min(dz, Math.hypot(z.x - r[0], z.y - r[1]));
                for (const q of ps) if (q.p !== o && q.team === "h" && q.alive) dh = Math.min(dh, Math.hypot(q.x - r[0], q.y - r[1]));
                const sc = dz * AI.wz + Math.min(dh, 15) * AI.wh + r[2] * AI.wHigh - dme * 0.1;
                if (sc > bs) { bs = sc; best = r; }
              }
              if (this.boosts) for (const b of this.boosts) {                   // booster perto: vida quando machucado, velocidade sempre
                if (!b.on || Math.hypot(b.x - o.x, b.y - o.y) > AI.boostR || (b.k === "health" && o.hp > o.maxHp * 0.7)) continue;
                let dz = 40; for (const z of kz) dz = Math.min(dz, Math.hypot(z.x - b.x, z.y - b.y));
                if (dz > 12) { best = [b.x, b.y, b.z]; break; }
              }
              if (best) this.botGo(o, best[0], best[1], best[2]); B.repath = AI.roamT + this.rnd() * 4;
            }
            moving = this.botFollow(o, dt, spd);
          }
        }
        if (sprint && moving) { B.stam -= 22 * dt; if (B.stam <= 0) { B.stam = 0; B.tired = true; } }   // humano cansa como o jogador
        else { B.stam = Math.min(100, B.stam + 14 * dt); if (B.tired && B.stam > 25) B.tired = false; }
        if (!moving) o.mv = 0;
        B.shootT -= dt;
        // não corre de costas: fugindo com o zumbi atrás, olha para onde corre e não atira para trás
        const back = zt && moving && B.moveAng !== undefined && Math.abs(wrapAngle(Math.atan2(-(zt.x - o.x), zt.y - o.y) - B.moveAng)) > 1.75;
        if (back) { o.yaw = B.moveAng; o.pitch = 0; }
        else if (zt && zd < AI.range && play && B.vis) {
          const hz = (zt.gz || 0) + 1.2;
          if (B.shootT <= 0 && B.vis) {
            const c = o.cfgs[0], ex = o.x, ey = o.y, ez = oz + 1.6, err = B.aimErr * (moving ? AI.moveErr : 1) * (zd > 15 ? 1.4 : 1);
            const yaw = Math.atan2(-(zt.x - ex), zt.y - ey) + (this.rnd() - 0.5) * err * 2, pit = Math.atan2(hz - ez, Math.hypot(zt.x - ex, zt.y - ey)) + (this.rnd() - 0.5) * err * 2;
            o.yaw = yaw; o.pitch = pit;
            const cp = Math.cos(pit), dirs = [];
            for (let k = 0; k < c.pellets; k++) { const j = c.pellets > 1 ? 0.06 : 0; dirs.push([-Math.sin(yaw + (this.rnd() - 0.5) * j) * cp, Math.cos(yaw + (this.rnd() - 0.5) * j) * cp, Math.sin(pit)]); }
            this.remoteShot(o.id, { s: 0, o: [ex, ey, ez], d: dirs });
            B.shootT = Math.max(c.delay, 0.12) * (1 + this.rnd() * AI.fireVar);
          }
          o.yaw = Math.atan2(-(zt.x - o.x), zt.y - o.y);
        } else if (zt && play && !moving) {                                     // ouviu ou perdeu de vista: vira para onde o zumbi está
          const dy = wrapAngle(Math.atan2(-(zt.x - o.x), zt.y - o.y) - (o.yaw || 0)); o.yaw = (o.yaw || 0) + Math.sign(dy) * Math.min(Math.abs(dy), 6 * dt);
        } else if (moving && B.moveAng !== undefined) o.yaw = B.moveAng;
        else this.botScan(o, dt);
      }
    }
    posOf(id) { if (id === this.coop.id) return [this.px, this.py, this.yaw, this.gz]; const o = this.remote(id); return o ? [o.x, o.y, o.yaw, o.gz || 0] : [0, 0, 0, 0]; }
    infPlayers() {
      const a = [{ id: this.coop.id, me: true, p: this, x: this.px, y: this.py, gz: this.gz, team: this.team || "h", alive: this.alive }];
      for (const o of this.others) a.push({ id: o.id, me: false, p: o, x: o.x, y: o.y, gz: o.gz || 0, team: o.team || "h", alive: o.alive });
      return a;
    }
    pz(id) { return this.zombies.find((z) => z.puppet === id && z.state !== "dead") || null; }
    lifeOf(id, p) {                                                // vida para o HUD: infectado usa a vida do corpo de zumbi (1000)
      if (this.gm !== "infect" || (p.team || "h") !== "z") return [p.hp, p.maxHp || 100];
      const z = this.pz(id); return z ? [Math.max(0, z.hp), z.maxHp || 1000] : [0, 1000];
    }
    spawnPuppet(id, x, y) {
      const z = new Zombie(x, y, 1000, 0, "walker", this.randint(3), this, 1);
      z.puppet = id; z.s = 1.12; z.limp = false; z.clawShow = 0;
      this.zombies.push(z); return z;
    }
    zSpawnPoint() {
      if (MAP === "italia") {                                      // mapa Itália: ponto fixo mais longe dos humanos
        const hs = this.infPlayers().filter((q) => q.team === "h");
        let best = ITALIA.zspawns[0], bd = -1;
        for (const c of ITALIA.zspawns) { const d = hs.length ? Math.min(...hs.map((q) => Math.hypot(q.x - c[0], q.y - c[1]))) : this.rnd(); if (d > bd) { bd = d; best = c; } }
        return best;
      }
      const hs = this.infPlayers().filter((q) => q.team === "h");
      let best = [0, ARENA - 3], bd = -1;
      for (let i = 0; i < 24; i++) {
        const side = this.randint(4), u = this.uniform(-ARENA + 3, ARENA - 3), e = ARENA - 3, c = [[u, e], [u, -e], [e, u], [-e, u]][side];
        if (insideAny(c[0], c[1], 0.9)) continue;
        const d = hs.length ? Math.min(...hs.map((q) => Math.hypot(q.x - c[0], q.y - c[1]))) : 99;
        if (d > bd) { bd = d; best = c; }
      }
      return best;
    }
    becomeZombie(id, first) {
      const q = this.infPlayers().find((k) => k.id === id); if (!q || q.team === "z") return;
      const p = q.p; p.team = "z"; p.zDeadT = 0; p.clawT = 0.6;
      if (q.me) { this.hp = this.maxHp; this.alive = true; this.armor = 0; this.armorMax = 0; this.invulnT = 1; this.knifeOut = false; }
      else { p.hp = p.maxHp; p.alive = true; p.armor = 0; p.armorMax = 0; p.invulnT = 1; }
      this.spawnPuppet(id, q.x, q.y);
      this.events.push(["infected", id, first ? 1 : 0]);
    }
    claw(id, heavy) {
      if (this.gm !== "infect" || !this.inf || this.inf.ph !== "play") return;
      const q = this.infPlayers().find((k) => k.id === id); if (!q || q.team !== "z" || !q.alive) return;
      const z = this.pz(id); if (!z || (q.p.clawT || 0) > 0) return;
      q.p.clawT = this.clawCd || (heavy ? CLAW_CD_HEAVY : CLAW_CD); z.clawShow = heavy ? 0.6 : 0.45; z.attackT = 0;
      const [x, y, yaw, cg] = this.posOf(id), fx = -Math.sin(yaw), fy = Math.cos(yaw);
      this.events.push(["claw", x, y, heavy ? 1 : 0]);
      const reach = heavy ? 2.5 : 2.2;                               // golpe pesado alcança um pouco mais
      for (const h of this.infPlayers()) {
        if (h.team !== "h" || !h.alive) continue;
        const dx = h.x - x, dy = h.y - y, d = Math.hypot(dx, dy);
        if (d > reach || d < 1e-3 || (dx * fx + dy * fy) / d < 0.3 || Math.abs(h.gz - cg) > 1.6) continue;
        // conta golpes, não pontos: sem colete morre com 4 golpes, com colete com 6 (o pesado vale 1,5 golpe)
        const P = h.me ? this : h.p, mh = P.maxHp || 100, vest = (P.armor || 0) > 0, w = heavy ? CLAW_HEAVY_W : 1;
        const dmg = (mh / (vest ? CLAW_HITS_VEST : CLAW_HITS)) * w + 0.01;
        if (vest) { P.armor = Math.max(0, P.armor - ((P.armorMax || 50) / CLAW_HITS_VEST) * w - 0.01); if (h.me) this.events.push(["armor", P.armor <= 0]); }
        if (h.me) this.hurt(dmg, z, { pierce: true }); else this.hurtRemote(h.p, dmg, z, { pierce: true });
      }
    }
    infectEnd(w) {
      const I = this.inf; I.ph = "end"; I.t = 6; I.win = w;
      this.banner = w === "h" ? "HUMANOS VENCERAM" : "ZUMBIS VENCERAM"; this.bannerSub = w === "h" ? "Sobreviveram até o fim" : "Ninguém escapou"; this.bannerT = 6;
      this.events.push(["inf_end", w]);
    }
    updateInfect(dt) {
      this.updateBots(dt);
      const I = this.inf, ps = this.infPlayers();
      for (const q of ps) {
        q.p.clawT = Math.max(0, (q.p.clawT || 0) - dt);
        if (q.team !== "z") continue;
        let z = this.pz(q.id);
        if (!z) {                                                       // zumbi abatido: volta em 5 s longe dos humanos
          q.p.alive = false; q.p.zDeadT = (q.p.zDeadT || 0) + dt;
          if (q.p.zDeadT >= ZOMBIE_RESPAWN) {
            const sp = this.zSpawnPoint(); q.p.zDeadT = 0; q.p.alive = true;
            if (q.me) { this.px = sp[0]; this.py = sp[1]; this.kvx = this.kvy = 0; this.hp = this.maxHp; }
            else { q.p.x = sp[0]; q.p.y = sp[1]; this.fx(q.id, ["respawn", sp[0], sp[1]]); }
            this.spawnPuppet(q.id, sp[0], sp[1]); this.events.push(["zrespawn", q.id]);
          }
          continue;
        }
        const [x, y, yaw, pg] = this.posOf(q.id), mv = Math.hypot(x - z.x, y - z.y);
        let fy = yaw;                                                // andando para trás: o corpo vira para onde anda
        if (mv > 0.02 && mv < 3) { const my = Math.atan2(-(x - z.x), y - z.y); if (Math.abs(wrapAngle(my - yaw)) > 1.75) fy = my; }
        z.x = x; z.y = y; z.yaw = fy; z.gz = pg; z.kx = z.ky = 0; z.stagger = 0;
        if (z.clawShow > 0) { z.clawShow -= dt; z.state = "attack"; z.attackT += dt; } else z.state = "walk";
        z.phase += Math.min(mv, 0.5) * 2.6;
      }
      I.hu = ps.filter((q) => q.team === "h").length; I.zo = ps.length - I.hu;
      if (I.ph === "prep") {
        I.t -= dt; this.banner = "INFECÇÃO EM " + Math.max(1, Math.ceil(I.t)); this.bannerSub = "Corra e se espalhe!"; this.bannerT = 0.4;
        if (I.t <= 0) {
          const c = ps.filter((q) => q.alive), nz = Math.max(1, Math.round(c.length / 6));   // 1 infectado a cada 6 jogadores
          I.ph = "play"; I.t = 180;
          for (let k = 0; k < nz && c.length; k++) { const pick = c.splice(this.randint(c.length), 1)[0]; this.becomeZombie(pick.id, true); }
          this.banner = "A INFECÇÃO COMEÇOU"; this.bannerSub = "Fuja dos zumbis por 3 minutos"; this.bannerT = 3; this.events.push(["wave", 1]);
        }
      } else if (I.ph === "play") {
        I.t -= dt;
        if (I.hu === 0) this.infectEnd("z"); else if (I.t <= 0) this.infectEnd("h");
      } else if (I.ph === "end") {
        I.t -= dt; this.bannerT = Math.max(this.bannerT, 0.4);
        if (I.t <= 0) this.over = true;
      }
    }
    // ---- boosters espalhados pelo mapa (anfitrião decide; convidado só vê) ----
    initBoosts() { this.boosts = ITALIA.boosts.map((b) => ({ x: b.x, y: b.y, z: b.z || 0, k: b.k, on: true, t: 0 })); }
    updateBoosts(dt) {
      if (!this.boosts) this.initBoosts();
      const ps = this.coop ? this.infPlayers() : [{ id: "", me: true, p: this, x: this.px, y: this.py, gz: this.gz, team: this.team || "h", alive: this.alive }];
      for (const b of this.boosts) {
        if (!b.on) { b.t -= dt; if (b.t <= 0) b.on = true; continue; }
        for (const q of ps) {
          if (!q.alive || Math.hypot(q.x - b.x, q.y - b.y) > 1.3 || Math.abs(q.gz - b.z) > 1.2) continue;
          if (b.k === "speed") { if (q.me) { this.boostT = 8; this.events.push(["boost_me", "speed"]); } else if (q.p.bot) q.p.boostT = 8; else this.fx(q.id, ["boost", "speed", 8]); }
          else if (q.team === "z") { const z = this.pz(q.id); if (z) z.hp = Math.min(z.maxHp, z.hp + 400); if (q.me) this.events.push(["boost_me", "health"]); else this.fx(q.id, ["boost", "health", 0]); }
          else { q.p.hp = Math.min(q.p.maxHp, q.p.hp + 50); if (q.me) this.events.push(["boost_me", "health"]); else this.fx(q.id, ["boost", "health", 0]); }
          b.on = false; b.t = 25; this.events.push(["boost", b.k, b.x, b.y]);
          break;
        }
      }
    }
    exploreStart() {                                                  // sozinho: andar pelo mapa sem zumbis
      this.gm = "explore"; this.zombies = []; this.pickups = []; this.toSpawn = 0; this.queue = []; this.giantsLeft = 0; this.between = false; this.wave = 1;
      this.banner = "EXPLORE O MAPA"; this.bannerSub = "Crie uma sala na aba Online para jogar Infecção"; this.bannerT = 4; this.initBoosts();
    }
    // ---- convidado ----
    mirrorAddZombie(r) {
      if (this.zmap.has(r.id)) return;
      const fake = { uniform: (a, b) => (a + b) / 2, rnd: () => 0.5 };
      const q = new Zombie(r.x, r.y, r.hp, r.sp, r.k, r.v, fake, r.dm);
      q.id = r.id; q.s = r.s; q.tint = r.tn; q.puppet = r.pu || ""; q.limp = !!r.lm; q.armPose = r.ap; q.phase = r.ph; q.tx = r.x; q.ty = r.y; q.tyaw = 0; q.phRate = 0; q.psnap = r.ph;
      this.zombies.push(q); this.zmap.set(q.id, q);
      if (r.k === "wraith") { q.untouch = true; q.vis = 0; }
    }
    mirrorAddPickup(r) {
      if (this.pmap.has(r.id)) return;
      const k = new Pickup(r.k, r.x, r.y, () => 0.5); k.id = r.id; k.own = r.ow || ""; k.ttl = 99; k.landed = true; k.h = 0; k.vx = k.vy = k.vz = 0;
      this.pickups.push(k); this.pmap.set(k.id, k);
    }
    applySnapshot(s, dt) {
      if (s.zn) for (const r of s.zn) this.mirrorAddZombie(r);
      if (s.pn) for (const r of s.pn) this.mirrorAddPickup(r);
      const dsn = Math.max(0.02, s.tm - (this.snapT || s.tm - 0.08)); this.snapT = s.tm;
      const seen = new Set();
      for (const a of s.z) {
        const q = this.zmap.get(a[0]); if (!q) continue;
        seen.add(q.id);
        q.tx = a[1]; q.ty = a[2]; q.tyaw = a[3];
        q.state = a[4]; q.hp = a[5]; q.hitT = Math.max(q.hitT, a[6]); q.deadT = a[7];
        const rate = (a[8] - q.psnap) / dsn; q.psnap = a[8]; q.phRate = clamp(rate, 0, 40); q.phase = a[8];
        q.attackT = a[9]; q.act = a[10]; q.actT = a[11]; q.seqT = a[12]; q.vis = a[13]; q.atk = a[14]; q.combo = a[15]; q.dodgeDir = a[16]; q.headGone = !!a[17]; q.untouch = !!a[18]; q.shield = a[19]; q.gz = a[20] || 0; q.ax = a[21] || 0; q.ay = a[22] || 0;
        if (q.state === "dead") { q.x = q.tx; q.y = q.ty; q.yaw = q.tyaw; }
      }
      for (let i = this.zombies.length - 1; i >= 0; i--) { const q = this.zombies[i]; if (!seen.has(q.id)) { this.zombies.splice(i, 1); this.zmap.delete(q.id); } }
      const seenP = new Set();
      for (const a of s.p) { const k = this.pmap.get(a[0]); if (!k) continue; seenP.add(k.id); k.x = a[1]; k.y = a[2]; k.h = a[3]; k.landed = !!a[4]; k.pull = a[5]; }
      for (let i = this.pickups.length - 1; i >= 0; i--) { const k = this.pickups[i]; if (!seenP.has(k.id)) { this.pickups.splice(i, 1); this.pmap.delete(k.id); } }
      this.wave = s.w; this.score = s.sc; this.between = !!s.bw; this.pauseT = s.pt; this.toSpawn = 0; this.zleft = s.zl;
      if (s.bn !== this.banner || s.bs !== this.bannerSub) { this.banner = s.bn; this.bannerSub = s.bs; }
      this.bannerT = Math.max(this.bannerT, s.bT);
      const me = this.coop.id, seenO = new Set();
      for (const a of s.pl) {
        if (a[0] === me) {
          this.hp = a[5]; this.maxHp = a[6]; this.armor = a[11]; this.kills = a[12]; this.headshots = a[13]; this.bonus = a[14]; this.team = a[15] || "h"; if (a[16] !== undefined) this.armorMax = a[16];
          const was = this.alive; this.alive = !!a[7]; if (was && !this.alive) this.moving = false;
          continue;
        }
        seenO.add(a[0]);
        let o = this.others.find((q) => q.id === a[0]);
        if (!o) { o = { id: a[0], name: "", x: a[1], y: a[2], yaw: a[3], pitch: 0, hp: 100, maxHp: 100, alive: true, wi: "ax4", cr: 0, mv: 0, flash: 0, tx: a[1], ty: a[2], tyaw: a[3], hid: !!a[19] }; this.others.push(o); }
        if (a[19]) { o.hid = true; o.hp = a[5]; o.maxHp = a[6]; o.alive = !!a[7]; o.team = a[15] || "h"; continue; }   // anti-wallhack: inimigo fora da vista (sem posição)
        if (o.hid) { o.hid = false; o.x = a[1]; o.y = a[2]; o.yaw = a[3]; }   // voltou a aparecer: no lugar certo, sem deslizar
        o.tx = a[1]; o.ty = a[2]; o.tyaw = a[3]; o.pitch = a[4]; o.hp = a[5]; o.maxHp = a[6]; o.alive = !!a[7]; o.wi = a[8]; o.cr = a[9]; o.mv = a[10]; o.team = a[15] || "h"; o.gz = a[17] || 0; if (a[18]) o.name = a[18];
      }
      this.pots = s.po ? s.po.map((a) => ({ id: a[0], k: a[1], x: a[2], y: a[3], z: a[4], vx: a[5], vy: a[6], vz: a[7], t: 0 })) : [];
      this.areas = s.ar ? s.ar.map((a) => ({ id: a[0], k: a[1], x: a[2], y: a[3], z: a[4], r: a[5], t: a[6] })) : [];
      if (s.bo) { if (!this.boosts) this.initBoosts(); s.bo.forEach((v, i) => { if (this.boosts[i]) this.boosts[i].on = !!v; }); }
      if (s.inf) { this.gm = "infect"; this.inf = { ph: s.inf[0], t: s.inf[1], hu: s.inf[2], zo: s.inf[3], win: s.inf[4] }; }
      if (s.pv) { this.gm = "pvp"; this.pv = s.pv; }
      this.others = this.others.filter((o) => seenO.has(o.id));
    }
    mirrorStep(dt) {
      const k = 1 - Math.exp(-dt * 16);
      for (const q of this.zombies) {
        q.hitT = Math.max(0, q.hitT - dt);
        if (q.state === "dead") { q.deadT += dt; q.fall = Math.min(1, q.deadT / 0.55); continue; }
        q.fall = 0;
        if (Math.hypot(q.tx - q.x, q.ty - q.y) > 6) { q.x = q.tx; q.y = q.ty; q.yaw = q.tyaw; }
        else { q.x += (q.tx - q.x) * k; q.y += (q.ty - q.y) * k; q.yaw = wrapAngle(q.yaw + wrapAngle(q.tyaw - q.yaw) * k); }
        q.phase += q.phRate * dt; q.attackT += dt; q.actT += dt; q.seqT += dt;
        q.groanT -= dt;
        if (q.groanT <= 0) {
          q.groanT = q.elite ? this.uniform(5, 10) : this.uniform(4, 9);
          const d = Math.hypot(this.px - q.x, this.py - q.y) || 1e-6, rx = Math.cos(this.yaw), ry = Math.sin(this.yaw);
          this.events.push(["groan", d, q.kind, clamp(((q.x - this.px) * rx + (q.y - this.py) * ry) / d, -1, 1)]);
        }
      }
      for (const o of this.others) { o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; o.yaw = wrapAngle(o.yaw + wrapAngle(o.tyaw - o.yaw) * k); o.flash = Math.max(0, (o.flash || 0) - dt); }
      for (const p of this.pickups) p.age += dt;
    }
    // mensagens direcionadas ao jogador local (convidado)
    applyFx(ev) {
      switch (ev[0]) {
        case "hurt": this.hurtT = Math.max(this.hurtT, 0.5); this.events.push(["hurt", ev[1]]); break;
        case "push": this.kvx += ev[1]; this.kvy += ev[2]; break;
        case "boost": if (ev[1] === "speed") this.boostT = ev[2]; this.events.push(["boost_me", ev[1]]); break;
        case "pickup":
          if (ev[1] === "health") this.events.push(["pickup", "health", ev[2]]);
          else { let gain = 0; this.slots.forEach((s, i) => { const b = s.reserve; s.reserve = Math.min(s.cfg.maxRes * (1 + this.perks.ammoPack), s.reserve + Math.round(s.cfg.ammoPick * (i === this.cur ? 1 : 0.5))); if (i === this.cur) gain = s.reserve - b; }); this.events.push(["pickup", "ammo", gain]); }
          break;
        case "clearbonus": for (const s of this.slots) s.reserve = Math.min(s.cfg.maxRes * (1 + this.perks.ammoPack), s.reserve + Math.round(s.cfg.ammoPick * 1.5 * this.diff.ammo)); break;
        case "down": if (this.revives > 0 && this.gm !== "infect" && this.gm !== "pvp") { this.reviveWait = true; this.events.push(["revive_wait"]); } else this.events.push(["dead"]); break;                       // aviso no centro da tela (znet: "Você volta na próxima onda")
        case "lum_fin": this.finBy = [ev[1], ev[2]]; break;
        case "pv_round": this.pvReset(ev[1], ev[2], ev[3], ev[4]); break;
        case "pv_hit": this.hitmarkT = 0.14; this.hitmarkHead = !!ev[1]; break;
        case "revived": this.revives = 0; this.reviveWait = false; this.px = ev[1]; this.py = ev[2]; this.kvx = this.kvy = 0; this.invulnT = 4; this.shake = 1.4;
          this.events.push(["revive"]); this.banner = "SEGUNDA CHANCE"; this.bannerSub = "Vida cheia e 4 s invencível!"; this.bannerT = 3; break;
        case "respawn": this.reviveWait = false; this.px = ev[1]; this.py = ev[2]; this.kvx = this.kvy = 0; this.invulnT = 3; this.banner = "DE VOLTA!"; this.bannerSub = "Você renasceu"; this.bannerT = 3;
          for (const s of this.slots) s.reserve = Math.max(s.reserve, Math.round(s.cfg.reserve * this.diff.ammo * 0.5)); break;
      }
    }
  }

  // =====================================================================================================
  //  SALA PERSONALIZADA (só jogador contra jogador, mapa do Porto, rodadas)
  //  cfg = { mode: "solo"|"duo"|"squad", rounds, hp, ammo (munição finita), spd, time (s por rodada) }; teams = { id: "1".."8" }
  //  O anfitrião decide tudo; os convidados recebem o estado (pv) no pacote e "pv_round" quando a rodada recomeça.
  // =====================================================================================================
  const GP = Game.prototype;
  GP.pvpStart = function (cfg, teams) {
    setMap("porto");                                                // o mapa tem de estar valendo antes de calcular os nascimentos (antes nascia preso nos limites do mapa anterior)
    this.gm = "pvp"; this.zombies = []; this.pickups = []; this.toSpawn = 0; this.wave = 0; this.between = false; this.bannerT = 0; this.banner = ""; this.bannerSub = "";
    const need = Math.max(1, Math.min(9, cfg.rounds | 0 || 4)), n = 40;   // vence quem fizer "need" rodadas primeiro (empate não conta; 40 é só uma trava de segurança)
    this.pv = { ph: "prep", t: 5, r: 0, n, need, sc: {}, w: "", m: "", hp: cfg.hp || 100, ammo: cfg.ammo !== false, spd: cfg.spd || 1, rt: 180, mode: cfg.mode || "solo", k: {} };
    this.team = String(teams[this.coop ? this.coop.id : "p1"] || "1");
    for (const o of this.others) o.team = String(teams[o.id] || "2");
    this.pvRound();
  };
  GP.pvList = function () {                                       // jogadores que estão jogando (espectadores ficam de fora)
    const a = [];
    const hp = this._shooter && this._hostPos;                        // durante o tiro de um convidado, this.px é a posição de quem atirou
    if (!this.spec) a.push({ id: this.coop ? this.coop.id : "p1", me: true, p: this, x: hp ? hp[0] : this.px, y: hp ? hp[1] : this.py, gz: this.gz || 0, cr: this.crouchT > 0.5, team: this.team, alive: this.alive });
    for (const o of this.others) a.push({ id: o.id, me: false, p: o, x: o.x, y: o.y, gz: o.gz || 0, cr: !!o.cr, team: o.team, alive: o.alive });
    return a;
  };
  GP.pvTargets = function () {                                    // quem o tiro pode acertar: vivos, de outro time, menos quem atirou
    const sid = this._shooter ? this._shooter.id : this.coop ? this.coop.id : "p1";
    const st = this._shooter ? this._shooter.team : this.team;
    const list = this.pvList().filter((q) => q.alive && q.id !== sid && q.team !== st && !(q.p && q.p.hid));
    if (this._rewindT == null || !this._hist || !this._hist.length) return list;
    const at = this.pvAt(this._rewindT);                               // compensação de atraso: onde cada um estava naquele momento
    for (const q of list) { const r = at[q.id]; if (r) { q.x = r[0]; q.y = r[1]; q.gz = r[2]; q.cr = r[3]; } }
    return list;
  };
  GP.pvHist = function () {                                          // anfitrião: guarda ~0,4 s das posições de todo mundo
    const H = this._hist || (this._hist = []);
    H.push({ t: this.time, p: this.pvList().map((q) => [q.id, q.x, q.y, q.gz, q.cr]) });
    while (H.length > 2 && H[0].t < this.time - (this.lagCap || 0.35) - 0.15) H.shift();
  };
  GP.pvAt = function (t) {                                           // posições no instante t (interpola entre dois quadros guardados)
    const H = this._hist, out = {};
    let i = H.length - 1; while (i > 0 && H[i].t > t) i--;
    const a = H[i], b = H[Math.min(H.length - 1, i + 1)], f = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
    for (const p of a.p) out[p[0]] = [p[1], p[2], p[3], p[4]];
    for (const p of b.p) { const q = out[p[0]]; if (q) { q[0] += (p[1] - q[0]) * f; q[1] += (p[2] - q[1]) * f; q[2] += (p[3] - q[2]) * f; q[3] = f < 0.5 ? q[3] : p[4]; } }
    return out;
  };
  GP.damagePlayer = function (q, dmg, zone, pt) {
    const head = zone === "head";
    this.events.push(["hit", pt[0], pt[1], pt[2], head, ""]);
    if (this.coop && this.coop.role === "guest") { this.hitmarkT = 0.14; this.hitmarkHead = head; return; }   // quem decide o dano é o anfitrião
    if (!this.pv || this.pv.ph !== "play" || !q.alive) return;
    const sh = this._shooter, sid = sh ? sh.id : this.coop.id;
    if (sh) this.fx(sh.id, ["pv_hit", head ? 1 : 0]); else { this.hitmarkT = 0.14; this.hitmarkHead = head; }
    const from = { x: sh ? sh.x : this.px, y: sh ? sh.y : this.py };
    const t = q.p, was = q.me ? this.alive : t.alive;
    if (q.me) {
      const g0 = this.god, iv = this.invulnT, tg = this._tgt, hp = this._shooter && this._hostPos, sv = [this.px, this.py, this.yaw];
      if (hp) { this.px = hp[0]; this.py = hp[1]; this.yaw = hp[2]; }   // o aviso de direção do dano usa a posição real do anfitrião
      this.god = false; this.invulnT = 0; this._tgt = null;
      try { this.hurt(dmg, from, { pierce: true }); } finally { this.god = g0; this._tgt = tg; if (hp) { this.px = sv[0]; this.py = sv[1]; this.yaw = sv[2]; } }
      if (this.alive) this.invulnT = iv;
    }
    else { const tg = this._tgt; this._tgt = null; this.hurtRemote(t, dmg, from, { pierce: true }); this._tgt = tg; }
    const dead = was && !(q.me ? this.alive : t.alive);
    if (dead) {
      if (sh) { sh.kills = (sh.kills || 0) + 1; if (head) sh.hs = (sh.hs || 0) + 1; } else { this.kills++; if (head) this.headshots++; }
      this.events.push(["pkill", sid, q.id, head ? 1 : 0]);
    }
  };
  GP.pvState = function () { const P = this.pv; return { ph: P.ph, t: Math.max(0, Math.ceil(P.t)), r: P.r, n: P.n, need: P.need, sc: P.sc, w: P.w, m: P.m, to: P.to || 0, ot: P.ot || 0, rt: P.rt, ammo: P.ammo, spd: P.spd, mode: P.mode }; };
  GP.pvSpawn = function (team, j, teams) {                        // ponto de nascimento: área do time + lado a lado
    const ti = teams.indexOf(team), nt = teams.length;
    const order = nt <= 2 ? [0, 1] : nt <= 4 ? [0, 1, 2, 3] : [0, 1, 2, 3, 4, 5, 6, 7];
    const z = PVP.zones[order[ti % order.length]], ang = Math.atan2(-z[0], -z[1]);
    const side = (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 1.6, px = Math.cos(ang), py = -Math.sin(ang);
    const p = pushOut(z[0] + px * side, z[1] + py * side, PLAYER_R + 0.1, 0);
    return [p[0], p[1], wrapAngle(Math.atan2(-(0 - p[0]), 0 - p[1]))];       // olhando para o centro
  };
  GP.pvReset = function (x, y, yaw, hp) {                         // começo de rodada (local ou "pv_round" vindo do anfitrião)
    this.px = x; this.py = y; this.yaw = yaw; this.pitch = 0; this.gz = 0; this.vz = 0; this.kvx = this.kvy = 0;
    this.alive = !this.spec; this.hp = this.maxHp = hp; this.armor = 0; this.armorMax = 0; this.invulnT = 0; this.reviveWait = false; this.revives = 0;
    for (const s of this.slots) { s.mag = s.cfg.magMax; s.reserve = s.cfg.maxRes; }
    this.reloading = false; this.reloadT = 0; this.smokeLeft = 1; this.fragLeft = 1; this.pots = []; this.areas = [];   // 1 granada de fumaça por rodada
  };
  GP.pvJoin = function (o) {                                       // jogador chegou (carregou) durante a preparação: já nasce no lugar dele
    const P = this.pv; if (!P || P.ph !== "prep") { o.alive = false; return; }
    const ps = this.pvList(), teams = [...new Set(ps.map((q) => q.team))].sort((a, b) => a - b), j = ps.filter((q) => q.team === o.team && q.p !== o).length;
    const sp = this.pvSpawn(o.team, j, teams);
    o.x = o.tx = sp[0]; o.y = o.ty = sp[1]; o.yaw = sp[2]; o.alive = true; o.hp = o.maxHp = P.hp; o.armor = 0; o.armorMax = 0; o.invulnT = 0; o.tpUntil = this.time + 2;
    if (P.sc[o.team] === undefined) P.sc[o.team] = 0;
    this.fx(o.id, ["pv_round", sp[0], sp[1], sp[2], P.hp]);
  };
  GP.pvRound = function () {
    const P = this.pv; P.r++; P.ph = "prep"; P.t = 5; P.w = ""; P.to = 0; P.ot = 0; P.k = {}; P.sm = {}; this.pots = []; this.areas = []; this.zombies = [];   // fumaças somem a cada rodada
    const ps = this.pvList(), teams = [...new Set(ps.map((q) => q.team))].sort((a, b) => a - b), cnt = {};
    for (const q of ps) {
      const j = cnt[q.team] = (cnt[q.team] || 0) + 1, sp = this.pvSpawn(q.team, j - 1, teams);
      if (q.me) this.pvReset(sp[0], sp[1], sp[2], P.hp);
      else { const o = q.p; o.x = o.tx = sp[0]; o.y = o.ty = sp[1]; o.yaw = sp[2]; o.alive = true; o.hp = o.maxHp = P.hp; o.armor = 0; o.armorMax = 0; o.invulnT = 0; o.tpUntil = this.time + 2; this.fx(o.id, ["pv_round", sp[0], sp[1], sp[2], P.hp]); }
    }
    for (const t of teams) if (P.sc[t] === undefined) P.sc[t] = 0;
    this.events.push(["pv_prep", P.r]);
  };
  // ---------- anti-wallhack (sala personalizada): cada um só recebe a posição do inimigo que dá para ver ----------
  function rayBlocked(x1, y1, z1, x2, y2, z2) {
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1, L = Math.hypot(dx, dy, dz) || 1, ux = dx / L, uy = dy / L, uz = dz / L;
    for (const b of BOXES) { const t = rayAabb(x1, y1, z1, ux, uy, uz, b[0], b[1], b[2], b[3], b[5] || 0, b[4]); if (t !== null && t > 0.05 && t < L - 0.05) return true; }
    return false;
  }
  function canSee(v, e) {                                             // v enxerga e? (olho + espiadas para os lados; cabeça, peito, laterais e pés)
    const dx = e.x - v.x, dy = e.y - v.y, d = Math.hypot(dx, dy) || 1;
    if (d < 3) return true;
    const px = -dy / d, py = dx / d, ez = (v.gz || 0) + (v.cr ? 1.15 : 1.6), tz = e.gz || 0, th = e.cr ? 1.1 : 1.6;
    const eyes = [0, 0.6, -0.6], pts = [[0, th], [0, 1.0], [0.35, 1.0], [-0.35, 1.0], [0, 0.3]];
    for (const o of eyes) { const ex = v.x + px * o, ey = v.y + py * o;
      for (const t of pts) if (!rayBlocked(ex, ey, ez, e.x + px * t[0], e.y + py * t[0], tz + t[1])) return true; }
    return false;
  }
  GP.pvVisMap = function () {                                         // quem (vivo) enxerga quem do outro time
    const ps = this.pvList(), vis = {};
    for (const v of ps) { if (!v.alive) continue; const set = (vis[v.id] = new Set());
      for (const e of ps) if (e.team !== v.team && e.alive && canSee(v, e)) set.add(e.id); }
    return { ps, vis };
  };
  GP.pvFilterPl = function (pl, rid, VM, spec) {                      // pacote do convidado rid: inimigo que ele (ou, morto, o time dele) não vê vai sem posição
    if (spec) return pl;
    const me = VM.ps.find((q) => q.id === rid); if (!me) return pl;
    const viewers = me.alive ? [rid] : VM.ps.filter((q) => q.alive && q.team === me.team).map((q) => q.id);
    const teamOf = {}; for (const q of VM.ps) teamOf[q.id] = q.team;
    return pl.map((a) => {
      if (a[0] === rid || !(a[0] in teamOf) || teamOf[a[0]] === me.team || !a[7]) return a;
      if (viewers.some((v) => VM.vis[v] && VM.vis[v].has(a[0]))) return a;
      const h = a.slice(); h[1] = 0; h[2] = 0; h[3] = 0; h[4] = 0; h[8] = ""; h[9] = 0; h[10] = 0; h[17] = 0; h[19] = 1; return h;   // só vida/vivo (placar)
    });
  };
  GP.huntTarget = function (z) {                                      // o jogador vivo do time caçado mais perto do gigante
    let best = null, bd = 1e9;
    for (const q of this.pvList()) if (q.alive && q.team === z.hunt) { const d = Math.hypot(q.x - z.x, q.y - z.y); if (d < bd) { bd = d; best = q; } }
    return best;
  };
  GP.pvGiants = function (teams) {                                    // um gigante por time, nascendo longe dos jogadores
    const ps = this.pvList().filter((q) => q.alive), used = [];
    for (const t of teams) {
      let best = null, bs = -1;
      for (const zn of PVP.zones) {
        if (used.some((u) => Math.hypot(u[0] - zn[0], u[1] - zn[1]) < 6)) continue;
        const md = Math.min(...ps.map((q) => Math.hypot(q.x - zn[0], q.y - zn[1])));
        if (md > bs) { bs = md; best = zn; }
      }
      best = best || PVP.zones[0]; used.push(best);
      const z = new Zombie(best[0], best[1], 1e6, PLAYER_SPEED * 1.12, "giant", this.randint(3), this, 1);
      z.hunt = t; z.pvDmg = 50; z.smart = true; z.flankA = this.rnd() * 6.283; z.flowT = 0; z.attackCd = 0.6;
      this.zombies.push(z);
    }
  };
  // ---------- bots da sala personalizada offline (Zumbi Developer) ----------
  GP.pvSmokeBlocks = function (x1, y1, x2, y2) {                    // a fumaça tapa a visão do bot (não enxerga através dela)
    const r = POT.smoke.r * 0.85;
    for (const a of this.areas) {
      if (a.k !== "smoke") continue;
      const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1, t = clamp(((a.x - x1) * dx + (a.y - y1) * dy) / L2, 0, 1);
      if (Math.hypot(x1 + dx * t - a.x, y1 + dy * t - a.y) < r) return true;
    }
    return false;
  };
  GP.pvBots = function (dt) {
    const P = this.pv, play = P.ph === "play", ps = this.pvList(), AI = BOT_AI;
    for (const o of this.others) {
      const B = o.bot; if (!B || !o.alive) continue;
      if (!play) { o.mv = 0; o.cr = 0; B.tg = null; B.lk = null; B.path = null; this.botScan(o, dt); continue; }   // preparação: fica no lugar olhando em volta
      const oz = o.gz || 0, sp = PLAYER_SPEED * (P.spd || 1);
      B.repath = (B.repath || 0) - dt; B.visT = (B.visT || 0) - dt; B.shootT -= dt; B.lkT = (B.lkT || 0) - dt;
      if (B.visT <= 0) {                                               // procura inimigo à vista: campo de visão de 120°, ouve a 6 m, fumaça tapa
        B.visT = 0.15; let best = null, bd = 1e9;
        for (const q of ps) {
          if (!q.alive || q.team === o.team || (q.p && q.p.hid)) continue;
          const d = Math.hypot(q.x - o.x, q.y - o.y) + Math.abs(q.gz - oz) * 1.5; if (d > 60 || d >= bd) continue;
          if (d > 6 && !this.inFov(o, q.x, q.y, AI.fov)) continue;
          if (this.pvSmokeBlocks(o.x, o.y, q.x, q.y)) continue;
          if (!this.botLos(o, q.x, q.y, q.gz + (q.cr ? 0.9 : 1.3))) continue;
          bd = d; best = q;
        }
        if (best && best.id !== B.tg) B.shootT = Math.max(B.shootT, 0.22 + this.rnd() * 0.3);   // tempo de reação ao ver alguém novo
        B.tg = best ? best.id : null;
        if (best) { B.lk = [best.x, best.y, best.gz]; B.lkT = 5; B.goalK = ""; }
      }
      const tg = B.tg ? ps.find((q) => q.id === B.tg && q.alive) : null;
      let moving = false;
      if (tg) {                                                        // troca de tiro: anda de lado, às vezes agacha, aproxima se está longe
        const d = Math.hypot(tg.x - o.x, tg.y - o.y), ang = Math.atan2(-(tg.x - o.x), tg.y - o.y);
        B.strT = (B.strT || 0) - dt; B.crT = (B.crT || 0) - dt;
        if (B.strT <= 0) { B.strT = 0.45 + this.rnd() * 0.9; B.strD = this.rnd() < 0.5 ? -1 : 1; if (this.rnd() < 0.22) B.crT = 0.7 + this.rnd() * 0.9; }
        o.cr = B.crT > 0 ? 1 : 0;
        if (!o.cr) { const far = d > 18; this.botMove(o, far ? ang : ang + B.strD * 1.5708, sp * (far ? 0.9 : 0.5), dt); moving = true; B.path = null; }
        if (B.shootT <= 0) {
          const c = o.cfgs[0], ex = o.x, ey = o.y, ez = oz + (o.cr ? 1.15 : 1.6), hz = tg.gz + (tg.cr ? 0.95 : 1.3);
          const err = B.aimErr * 1.15 * (moving ? AI.moveErr * 0.75 : 1) * (d > 20 ? 1.5 : 1) * (o.cr ? 0.7 : 1);
          const yaw = Math.atan2(-(tg.x - ex), tg.y - ey) + (this.rnd() - 0.5) * err * 2, pit = Math.atan2(hz - ez, Math.hypot(tg.x - ex, tg.y - ey)) + (this.rnd() - 0.5) * err * 2;
          o.yaw = yaw; o.pitch = pit;
          const cp = Math.cos(pit), dirs = [];
          for (let k = 0; k < c.pellets; k++) { const j = c.pellets > 1 ? 0.06 : 0; dirs.push([-Math.sin(yaw + (this.rnd() - 0.5) * j) * cp, Math.cos(yaw + (this.rnd() - 0.5) * j) * cp, Math.sin(pit)]); }
          this.remoteShot(o.id, { s: 0, o: [ex, ey, ez], d: dirs });
          B.shootT = Math.max(c.delay, 0.11) * (1 + this.rnd() * AI.fireVar) * (c.auto ? 1 : 1.6);
        }
        o.yaw = ang;
      } else {
        o.cr = 0;
        if (B.lk && B.lkT > 0) {                                       // perdeu de vista: vai até onde viu o inimigo pela última vez
          if (!B.path || B.repath <= 0 || B.goalK !== "lk") { this.botGo(o, B.lk[0], B.lk[1], B.lk[2], 6000); B.goalK = "lk"; B.repath = 1.5; }
          moving = this.botFollow(o, dt, sp * 0.95); if (moving) o.yaw = B.moveAng; else B.lkT = 0;
        } else {                                                       // ninguém à vista: caça pelo mapa na direção (aproximada) de um inimigo
          if (!B.path || B.repath <= 0 || B.goalK !== "hunt") {
            const en = ps.filter((q) => q.alive && q.team !== o.team), e = en.length ? en[this.randint(en.length)] : null;
            let goal = null;
            if (e) { const M = Nav.get(); for (let k = 0; k < 6 && !goal; k++) { const id = Nav.locate(e.x + (this.rnd() - 0.5) * 18, e.y + (this.rnd() - 0.5) * 18, e.gz); if (id >= 0) goal = [M.X[id], M.Y[id], M.Z[id]]; } }
            if (!goal) goal = Nav.randomNode(() => this.rnd());
            this.botGo(o, goal[0], goal[1], goal[2], 7000); B.goalK = "hunt"; B.repath = 5 + this.rnd() * 3;
          }
          moving = this.botFollow(o, dt, sp * 0.95); if (moving) o.yaw = B.moveAng; else { B.path = null; this.botScan(o, dt); }
        }
      }
      if (!moving) o.mv = 0;
    }
  };
  GP.updatePvp = function (dt) {
    const P = this.pv; if (!P) return;
    P.t -= dt;
    if (this.others.some((o) => o.bot)) this.pvBots(dt);
    if (P.ph === "prep") {
      const nt = new Set(this.pvList().map((q) => q.team)).size;
      if (nt < 2) { P.wait = (P.wait || 0) + dt; P.t = Math.max(P.t, 1); if (P.wait > 25) { P.m = "-"; P.ph = "over"; this.over = true; this.events.push(["pv_over", "-"]); } return; }   // esperando os outros carregarem
      if (P.t <= 0) { P.ph = "play"; P.t = P.rt; this.events.push(["pv_go", P.r]); }
      return;
    }
    if (P.ph === "play") {
      const ps = this.pvList(), teams = [...new Set(ps.map((q) => q.team))], live = teams.filter((t) => ps.some((q) => q.team === t && q.alive));
      if (P.t <= 0 && !P.ot && live.length > 1) {                    // 3:00 sem vencedor: solta um gigante para cada time
        P.ot = 1; this.pvGiants(teams); this.events.push(["pv_giants"]);
      }
      if (live.length <= 1) {
        const w = live.length === 1 ? live[0] : "";
        P.to = 0;
        for (const z of this.zombies) if (z.hunt && z.state !== "dead") { z.state = "dead"; z.hp = 0; z.deadT = 0; z.fall = 0; this.events.push(["giant_die", z.x, z.y]); }   // rodada decidida: os gigantes caem
        if (w) P.sc[w] = (P.sc[w] || 0) + 1;
        P.w = w || "-"; P.ph = "end"; P.t = 4;
        const top = Math.max(0, ...Object.values(P.sc));
        if (top >= P.need || P.r >= P.n) { const lead = Object.keys(P.sc).filter((t) => P.sc[t] === top); P.m = lead.length === 1 ? lead[0] : "-"; }
        this.events.push(["pv_end", P.w, P.m]);
      }
      return;
    }
    if (P.ph === "end" && P.t <= 0) {
      if (P.m) { P.ph = "over"; P.t = 0; this.over = true; this.events.push(["pv_over", P.m]); }
      else this.pvRound();
    }
  };

  return {
    Game, Zombie, Pickup, Nav, Flow, BIG, PVP, segBlocked, STEP, HEAD_ROOM, ZOMBIE_R, ATTACK_RANGE, BOT_AI, POT, buildSlot, groundAt, setMap, getMap: () => MAP, rangeFactor, damageAt, weaponStats, recoilPattern, pushOut, insideAny, clamp, wrapAngle, BOXES, OBSTACLES, LAMPS, WEAPONS, WEAPON_ORDER, DIFF, DIFF_ORDER, ELITE, SAM,
    C: { ZOMBIE_RESPAWN, get ARENA() { return ARENA; }, WALL_H, EYE_H, CROUCH_DROP, PLAYER_R, RADAR_RANGE: 18, SWITCH_TIME, MELEE_CD, PICK_TTL },
  };
})();
// ==LOGIC-END==
