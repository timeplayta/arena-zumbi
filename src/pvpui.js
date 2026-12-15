  // =====================================================================================================
  //  SALA PERSONALIZADA (tela): criar sala (só a conta dev1), sala com times e torcida, placar no alto da partida,
  //  aviso de rodada no centro e câmera de quem foi eliminado/assiste. A lógica das rodadas fica em logic.js (pvp*).
  // =====================================================================================================
  const PvpUI = (() => {
    const esc = (t) => String(t == null ? "" : t).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);
    const isDev1 = () => { try { return !!(session && String(session.name).toLowerCase() === "dev1"); } catch (e) { return false; } };
    const CSS = `
#pvpEntry{margin-top:14px;border:1px solid rgba(255,178,74,.45);background:linear-gradient(90deg,rgba(255,178,74,.16),rgba(255,178,74,.03));padding:12px 14px;display:flex;align-items:center;gap:14px;flex-wrap:wrap}
#pvpEntry b{font-family:var(--font-display);font-size:24px;letter-spacing:.06em;color:var(--amber);line-height:1}
#pvpEntry span{color:var(--muted);font-size:14px;flex:1 1 220px}
.pv-ov{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(3,5,9,.72);padding:12px}
.pv-modal{width:min(560px,100%);max-height:100%;overflow:auto;background:linear-gradient(180deg,#24201a,#14120f);border:1px solid #6b5530;box-shadow:0 20px 60px rgba(0,0,0,.6);position:relative}
.pv-modal .pv-x{position:absolute;right:0;top:0;width:44px;height:38px;border:0;background:#c9542a;color:#fff;font-size:22px;cursor:pointer}
.pv-modal h3{margin:0;padding:12px 56px 10px 18px;font-family:var(--font-display);font-size:28px;letter-spacing:.06em;color:#ffd27a;border-bottom:1px solid rgba(255,210,122,.18);font-weight:500}
.pv-form{padding:12px 18px 6px;display:grid;grid-template-columns:150px 1fr;gap:10px 12px;align-items:center}
.pv-form label.k{color:#e4d6bd;font-size:15px}
.pv-form input[type=text],.pv-form input[type=password],.pv-form select{width:100%;box-sizing:border-box;background:#0d0c0a;border:1px solid #5a4a30;color:#fff;font:inherit;font-size:15px;padding:7px 9px}
.pv-form select{max-width:180px}
.pv-radios{display:flex;gap:18px;flex-wrap:wrap}
.pv-radios label{display:flex;align-items:center;gap:7px;cursor:pointer;font-family:var(--font-display);font-size:20px;letter-spacing:.05em;color:#f1e6d2}
.pv-radios input{accent-color:#ffb800;width:16px;height:16px}
.pv-sep{grid-column:1/-1;border-top:1px solid rgba(255,210,122,.15);margin:4px 0 0;padding-top:8px;font-family:var(--font-display);font-size:18px;color:#ffb800;letter-spacing:.06em}
.pv-btns{display:flex;justify-content:center;gap:16px;padding:14px 18px 18px}
.pv-btns button{min-width:150px;padding:9px 18px;font-family:var(--font-display);font-size:23px;letter-spacing:.06em;border:0;cursor:pointer}
.pv-cancel{background:#fff;color:#111}.pv-ok{background:linear-gradient(180deg,#ffc94a,#f39c12);color:#111}
.pv-err{color:#ff7b6e;font-size:14px;text-align:center;min-height:18px;padding:0 18px}
#pvpRoom{position:fixed;inset:0;z-index:55;display:flex;flex-direction:column;background:radial-gradient(120% 90% at 85% 100%,#5a3a1c 0%,#2a2622 38%,#17191d 70%);color:#fff;overflow:auto}
.pr-main{flex:1 0 auto;display:flex;gap:14px;padding:14px}
.pr-left{width:min(360px,42vw);flex:none;background:rgba(20,22,26,.9);border:1px solid #333;display:flex;flex-direction:column}
.pr-head{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid #2c2f35}
.pr-head .bar{width:4px;height:22px;background:#ffb800}
.pr-head b{font-family:var(--font-display);font-size:26px;letter-spacing:.04em;line-height:1}
.pr-head .ic{margin-left:auto;display:flex;gap:6px}
.pr-head .ic button{width:36px;height:32px;background:none;border:1px solid #444;color:#ddd;cursor:pointer;font-size:17px}
.pr-name{padding:6px 12px 0;color:#bbb;font-size:14px}
.pr-map{margin:10px 12px;position:relative;aspect-ratio:16/7;background:#333 center/cover no-repeat;border:1px solid #555}
.pr-map span{position:absolute;left:0;right:0;bottom:0;padding:4px;text-align:center;font-family:var(--font-display);font-size:21px;letter-spacing:.08em;background:linear-gradient(0deg,rgba(0,0,0,.75),transparent)}
.pr-map i{position:absolute;right:0;top:0;width:30px;height:30px;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font-style:normal;font-size:16px}
.pr-info{padding:0 14px;display:grid;grid-template-columns:auto 1fr;gap:3px 12px;font-size:15px}
.pr-info dt{color:#cfcfcf}.pr-info dd{margin:0;font-family:var(--font-display);font-size:19px;letter-spacing:.04em;line-height:1.15}
.pr-comp{margin:12px 0 0;border-top:1px solid #2c2f35;padding:10px 14px 12px}
.pr-comp h4{margin:0 0 8px;font-family:var(--font-display);font-size:20px;letter-spacing:.06em;color:#ffb800;font-weight:500}
.pr-grid{display:grid;grid-template-columns:1fr auto 1fr auto;gap:4px 10px;font-size:14px;background:rgba(255,255,255,.04);padding:8px 10px}
.pr-grid span{color:#cfcfcf}.pr-grid b{font-family:var(--font-display);font-size:18px;font-weight:500;text-align:right}
.pr-right{flex:1;min-width:0;display:flex;flex-direction:column}
.pr-teams{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;align-content:start;overflow:auto;padding-bottom:6px}
.pr-team{display:flex;background:rgba(40,42,46,.85);border:1px solid #3a3d43}
.pr-team .num{width:46px;flex:none;display:flex;align-items:center;justify-content:center;font-family:var(--font-display);font-size:34px;border-right:4px solid var(--tc)}
.pr-team .slots{flex:1;display:flex;flex-direction:column}
.pr-slot{height:34px;border:0;border-bottom:1px solid #2e3136;background:#45484e;color:#fff;text-align:left;padding:0 10px;font-family:var(--font-display);font-size:20px;letter-spacing:.03em;cursor:pointer;display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden}
.pr-slot.empty{background:#34373c;color:#888;font-size:16px}
.pr-slot.me{box-shadow:inset 3px 0 0 #ffb800;background:#545049}
.pr-slot .tag.pr-add{margin-left:auto;background:#2f6f3a;color:#fff;padding:2px 8px;border-radius:3px;font-size:14px;cursor:pointer}.pr-slot .tag.pr-add:hover{background:#3d8f4b}
.pr-slot .tag.pr-rm{margin-left:auto;background:#7a2a2a;color:#fff;padding:2px 8px;border-radius:3px;font-size:14px;cursor:pointer}
#pvpOffEntry{display:flex;flex-direction:column;gap:6px;padding:12px;margin-bottom:12px;border:1px solid #3d8f4b;border-radius:8px;background:rgba(47,111,58,.12)}#pvpOffEntry span{opacity:.85;font-size:13px}
.pr-slot .tag{margin-left:auto;font-size:14px;color:#ffb800}
.pr-specs{margin-top:auto;padding-top:8px}
.pr-spechd{display:flex;align-items:center;gap:8px;background:#2b2d31;border:1px solid #3a3d43;padding:5px 10px;width:max-content;cursor:pointer;font-family:var(--font-display);font-size:19px;letter-spacing:.05em}
.pr-speclist{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.pr-speclist span{background:#2b2d31;padding:3px 9px;font-family:var(--font-display);font-size:18px}.pr-speclist span.me{box-shadow:inset 3px 0 0 #ffb800;background:#545049}.pr-spechd:hover{background:#3a3d43}
.pr-foot{display:flex;align-items:flex-end;gap:12px;padding:0 14px 14px;flex-wrap:wrap}
.pr-foot .sb{background:#e9e6df;color:#222;border:0;padding:8px 14px;font-family:var(--font-display);font-size:19px;letter-spacing:.05em;cursor:pointer}
.pr-foot .sb.dark{background:#2b2d31;color:#eee;border:1px solid #444}
.pr-msg{flex:1;min-width:150px;color:#ffcf8a;font-size:14px;text-align:right}
.pr-go{background:linear-gradient(180deg,#ffbe3d,#e8870c);color:#1b1206;border:3px solid #fff3;padding:10px 34px;font-family:var(--font-display);font-size:34px;letter-spacing:.06em;font-style:italic;cursor:pointer;clip-path:polygon(8% 0,100% 0,100% 100%,0 100%)}
.pr-go[disabled]{filter:grayscale(.7);opacity:.7;cursor:default}
@media (max-height:620px){.pv-modal h3{font-size:22px;padding:8px 52px 7px 14px}.pv-form{padding:8px 14px 2px;gap:5px 10px}.pv-form input[type=text],.pv-form input[type=password],.pv-form select{padding:4px 8px;font-size:14px}.pv-form label.k{font-size:14px}.pv-sep{padding-top:4px;font-size:16px}.pv-btns{padding:8px 14px 10px}.pv-btns button{font-size:20px;padding:6px 14px}.pv-err{min-height:0}.pv-modal .pv-x{height:32px}}
@media (max-height:620px){.pr-main{padding:8px;gap:10px}.pr-map{aspect-ratio:16/5;margin:6px 10px}.pr-info{font-size:13px}.pr-info dd{font-size:16px}.pr-comp{margin-top:6px;padding:6px 12px 8px}.pr-comp h4{font-size:17px;margin-bottom:4px}.pr-grid{gap:2px 8px;padding:5px 8px}.pr-grid b{font-size:16px}.pr-head{padding:6px 10px}.pr-head b{font-size:22px}.pr-slot{height:30px;font-size:18px}.pr-foot{padding:0 8px 8px}.pr-go{font-size:28px;padding:6px 26px}}
@media (max-width:700px){.pr-main{flex-direction:column}.pr-left{width:auto}.pr-teams{grid-template-columns:1fr 1fr}.pr-go{font-size:28px;padding:8px 26px}}
#pvpTop{position:absolute;top:6px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:3px;z-index:6;pointer-events:none;font-family:var(--font-display);filter:drop-shadow(0 1px 3px rgba(0,0,0,.7))}
#pvpTop .hb{display:flex;gap:2px;padding:3px;background:rgba(0,0,0,.45)}
#pvpTop .hb.l{flex-direction:row-reverse}
#pvpTop .hb i{width:24px;height:7px;background:rgba(255,255,255,.14);position:relative;overflow:hidden}
#pvpTop .hb i s{position:absolute;top:0;bottom:0;left:0;background:var(--tc)}
#pvpTop .hb.l i s{left:auto;right:0}
#pvpTop .hb i.x{background:rgba(255,255,255,.06)}
#pvpTop .hb i.me{outline:1px solid #fff}
#pvpTop .sc{min-width:26px;height:26px;padding:0 4px;display:flex;align-items:center;justify-content:center;background:var(--tc);color:#fff;font-size:21px;line-height:1}
#pvpTop .mid{min-width:62px;text-align:center;background:rgba(0,0,0,.5);padding:1px 8px 2px;line-height:1}
#pvpTop .mid b{display:block;font-size:17px;color:#fff;font-weight:500;letter-spacing:.04em}
#pvpTop .mid.ot b{color:#ff5a3c;font-size:15px;animation:pvGi 0.8s ease-in-out infinite alternate}@keyframes pvGi{to{opacity:.55}}#pvpMid .a.gi{color:#ff5a3c}
#pvpTop .mid small{display:block;font-family:var(--font-ui,inherit);font-size:10px;color:#ffd27a;margin-top:1px;white-space:nowrap}
#pvpMid{position:absolute;left:0;right:0;top:30%;text-align:center;z-index:6;pointer-events:none;font-family:var(--font-display);text-shadow:0 3px 10px rgba(0,0,0,.8)}
#pvpMid .a{font-size:min(9vw,64px);letter-spacing:.06em;color:#fff;line-height:1}
#pvpMid .b{font-size:min(16vw,110px);color:#ffb800;line-height:1}
#pvpMid .c{font-size:min(5vw,30px);color:#ddd;letter-spacing:.05em}
#pvpSpec{position:absolute;bottom:18%;left:50%;transform:translateX(-50%);z-index:6;background:rgba(0,0,0,.65);padding:6px 16px;font-family:var(--font-display);font-size:22px;letter-spacing:.05em;pointer-events:none;text-align:center}
#pvpSpec small{display:block;font-size:15px;color:#bbb}
#pvpSpec .hp{color:#6fe08a;font-weight:500;margin-left:6px}
#pots .s{color:#e6e6e2}#pots .s.z{opacity:.45}
#touch .tb.smk{background:rgba(150,155,150,.55)}#touch .tb.frg{background:rgba(95,110,60,.6)}#pots .g{color:#cfe39a}#pots .g.z{opacity:.45}
#hud.pvpmode .wave,#hud.pvpmode .stat,#hud.pvpmode #score,#hud.pvpmode .score{display:none!important}
#stage.pvpspec #touch,#stage.pvpspec #tzone,#stage.pvpspec #hint,#hud.pvpspec .vital,#hud.pvpspec .ammo,#hud.pvpspec .slots,#hud.pvpspec .pots{display:none!important}
#hud.pvpspec .radar-box{visibility:hidden}#hud.pvpspec #netWarn{visibility:visible}   /* assistindo: some o radar, mas o aviso de conexão continua */
`;
    let built = false, open = false, specIdx = 0, cfgEdit = null, mapImg = "";
    const MODES = { solo: [2, 4, 6, 8], duo: [4, 6, 8], squad: [8] };
    const def = () => ({ name: "Sala de " + ((typeof session !== "undefined" && session && session.name) || "dev1"), pw: "", mode: "squad", max: 8, spec: 2, day: true, rounds: 4, hp: 100, ammo: true, spd: 1, time: 90 });   // sempre squad 4x4 e de dia
    function build() {
      if (built) return; built = true;
      const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
      // entrada no painel Online (só aparece para a conta dev1)
      const sec = $("coopOff");
      if (sec) { const d = document.createElement("div"); d.id = "pvpEntry"; d.hidden = true; d.innerHTML = '<b>Sala personalizada</b><span>X1 e campeonatos: só jogadores, sem zumbis, no mapa do Porto. Os outros entram pelo ID da sala.</span><button type="button" class="btn" id="pvpNew">Criar sala personalizada</button>'; sec.appendChild(d); $("pvpNew").addEventListener("click", () => showCreate(null)); }
      const hud = $("hud");
      if (hud) {
        const t = document.createElement("div"); t.id = "pvpTop"; t.hidden = true; hud.appendChild(t);
        const m = document.createElement("div"); m.id = "pvpMid"; m.hidden = true; hud.appendChild(m);
        const s = document.createElement("div"); s.id = "pvpSpec"; s.hidden = true; hud.appendChild(s);
      }
      try { mapImg = typeof PVP_IMG !== "undefined" ? PVP_IMG : ""; } catch (e) {}
      setInterval(() => { const e = $("pvpEntry"); if (e) e.hidden = !isDev1() || Coop.connected(); }, 1000);
      if (window.AZ_DEV && sec) {                                         // Zumbi Developer: a sala personalizada offline, com bots
        const d = document.createElement("div"); d.id = "pvpOffEntry";
        d.innerHTML = '<b>Sala personalizada offline</b><span>A mesma sala do online (rodadas, placar, fumaça e granada), sem internet. Você escolhe quantos bots entram em cada time.</span><button type="button" class="btn" id="pvpOffNew">Criar sala offline</button>';
        sec.insertBefore(d, sec.firstChild);
        d.querySelector("#pvpOffNew").addEventListener("click", () => showCreate(null, true));
        setInterval(() => { d.hidden = Coop.connected(); }, 1000);
      }
    }
    // ---------------- criar / configurar ----------------
    function showCreate(cur, offline) {
      build();
      const edit = !!cur, c = Object.assign(def(), cur || {});
      const ov = document.createElement("div"); ov.className = "pv-ov"; ov.id = "pvpCreate";
      const opts = (arr, v, f) => arr.map((x) => '<option value="' + x + '"' + (String(x) === String(v) ? " selected" : "") + ">" + (f ? f(x) : x) + "</option>").join("");
      ov.innerHTML = '<div class="pv-modal" role="dialog" aria-modal="true"><button type="button" class="pv-x" aria-label="Fechar">✕</button><h3>' + (edit ? "Configurar sala" : "Criar sala personalizada") + '</h3><div class="pv-form">' +
        '<label class="k" for="pvName">Nome da Sala</label><input type="text" id="pvName" maxlength="20" autocomplete="off" value="' + esc(c.name) + '"' + (edit ? " disabled" : "") + ">" +
        '<label class="k" for="pvPw">Senha</label><input type="password" id="pvPw" maxlength="16" autocomplete="off" placeholder="Clique para digitar a senha"' + (edit ? ' disabled placeholder="(não muda depois de criar)"' : "") + ">" +
        '<label class="k" for="pvSpecN">N. Espectadores</label><select id="pvSpecN"></select>' +
        '<div class="pv-sep">Modo competitivo</div>' +
        '<label class="k" for="pvRounds">Rodadas para vencer</label><select id="pvRounds">' + opts([4, 5, 6, 7], c.rounds) + "</select>" +
        '<label class="k" for="pvHp">Vida</label><select id="pvHp">' + opts([100, 150, 200], c.hp) + "</select>" +
        '<label class="k" for="pvAmmo">Munição finita</label><select id="pvAmmo"><option value="1"' + (c.ammo ? " selected" : "") + '>Sim</option><option value="0"' + (!c.ammo ? " selected" : "") + ">Não</option></select>" +
        '<label class="k" for="pvSpd">Veloc. de mov.</label><select id="pvSpd">' + opts([0.8, 1, 1.25], c.spd, (x) => Math.round(x * 100) + "%") + "</select>" +
        '</div><div class="pv-err" id="pvErr"></div><div class="pv-btns"><button type="button" class="pv-cancel" id="pvCancel">Cancelar</button><button type="button" class="pv-ok" id="pvOk">Confirmar</button></div></div>';
      document.body.appendChild(ov);
      const q = (s) => ov.querySelector(s);
      q("#pvSpecN").innerHTML = opts([0, 2, 4], [0, 2, 4].indexOf(c.spec) >= 0 ? c.spec : 0);
      for (const i of ov.querySelectorAll("input")) i.addEventListener("keydown", (e) => e.stopPropagation());
      const close = () => ov.remove();
      q(".pv-x").addEventListener("click", close); q("#pvCancel").addEventListener("click", close);
      q("#pvOk").addEventListener("click", async () => {
        const n = {
          name: q("#pvName").value.trim().slice(0, 20) || c.name, pw: edit ? c.pw : q("#pvPw").value.slice(0, 16), mode: "squad",
          max: 8, spec: Number(q("#pvSpecN").value), day: true,
          rounds: Number(q("#pvRounds").value), hp: Number(q("#pvHp").value), time: 90, ammo: q("#pvAmmo").value === "1", spd: Number(q("#pvSpd").value),
        };
        if (edit) { if (n.max + n.spec > (Coop.st.pvp.max + Coop.st.pvp.spec)) { q("#pvErr").textContent = "A sala já foi aberta com " + (Coop.st.pvp.max + Coop.st.pvp.spec) + " vagas no total. Para mais vagas, crie outra sala."; return; } Coop.pvpConfig(n); close(); return; }
        if (offline) { Coop.pvpOffline(n); close(); return; }                // Zumbi Developer: sem servidor
        if (!isDev1()) { q("#pvErr").textContent = "Só a conta dev1 cria salas personalizadas."; return; }
        q("#pvOk").disabled = true; q("#pvErr").textContent = "Criando a sala...";
        await Coop.pvpCreate(n);
        close();
      });
      setTimeout(() => { const i = q(edit ? "#pvSpecN" : "#pvName"); if (i) i.focus(); }, 30);
    }
    // ---------------- sala ----------------
    const teamName = (t, players) => {                                    // solo: o nome do jogador; times: "Time 1"...
      const st = Coop.st, c = st.pvp;
      const inT = (players || st.players).filter((q) => String(q.team) === String(t) && !q.spec);
      if (c && (c.mode === "solo" || inT.length === 1) && inT[0]) return inT[0].name;          // time de um jogador só (X1): mostra o nome dele
      return "Time " + t;
    };
    const modeText = (c) => c.mode === "solo" ? (c.max === 2 ? "X1" : "Todos contra todos") : c.mode === "duo" ? "Contra dupla" : "Contra squad";
    function room(on) {
      build();
      let el = $("pvpRoom");
      if (!on || state !== "menu") { if (el) el.hidden = true; open = false; return; }
      if (!el) { el = document.createElement("div"); el.id = "pvpRoom"; document.body.appendChild(el); el.addEventListener("click", onRoomClick); }
      el.hidden = false; open = true;
      const st = Coop.st, c = st.pvp || def(), [nt, size] = Coop.pvTeams(), players = st.players || [];
      const seated = players.filter((p) => !p.spec && p.team), specs = players.filter((p) => p.spec);
      const meId = st.id;
      let teams = "";
      for (let t = 1; t <= nt; t++) {
        let rows = "";
        for (let j = 1; j <= size; j++) {
          const p = seated.find((q) => q.team === t && q.slot === j);
          const ed = st.local && st.host && !st.started;                         // sala offline: + bot nos lugares vazios, ✕ tira o bot
          rows += p ? '<button type="button" class="pr-slot' + (p.id === meId ? " me" : "") + '" data-t="' + t + '" data-s="' + j + '"><span translate="no">' + esc(p.name) + "</span>" + (p.id === "p1" ? '<span class="tag">DONO</span>' : p.id === meId ? '<span class="tag">VOCÊ</span>' : "") + (ed && p.bot ? '<span class="tag pr-rm" data-rmbot="' + esc(p.id) + '" title="Tirar bot">✕</span>' : "") + "</button>"
            : '<button type="button" class="pr-slot empty" data-t="' + t + '" data-s="' + j + '">' + (st.started ? "—" : "Entrar aqui") + (ed ? '<span class="tag pr-add" data-bot="' + t + ':' + j + '">+ BOT</span>' : "") + "</button>";
        }
        teams += '<div class="pr-team" style="--tc:' + Coop.teamColor(t) + '"><div class="num">' + t + '</div><div class="slots">' + rows + "</div></div>";
      }
      const img = mapImg ? mapImg.day : "";
      const canGo = st.host && !st.started && Coop.pvpCanStart();
      el.innerHTML = '<div class="pr-main"><div class="pr-left"><div class="pr-head"><span class="bar"></span><b translate="no">ID ' + esc(st.label || st.code) + "</b>" + (c.pw ? "🔒" : "") +
        '<span class="ic">' + (st.host && !st.started ? '<button type="button" data-a="cfg" title="Configurar" aria-label="Configurar">⚙</button>' : "") + '' + (st.local ? "" : '<button type="button" data-a="share" title="Convidar" aria-label="Convidar">⇪</button>') + '</span></div>' +
        '<div class="pr-name" translate="no">' + esc(c.name || "") + "</div>" +
        '<div class="pr-map" style="background-image:url(' + img + ')"><i>☀</i><span>PORTO · DIA</span></div>' +
        '<dl class="pr-info"><dt>Modo da sala:</dt><dd>PERSONALIZADA</dd><dt>Tipo de sala:</dt><dd>' + c.mode.toUpperCase() + " (" + seated.length + "/" + c.max + ")</dd><dt>Modo de jogo:</dt><dd>" + modeText(c).toUpperCase() + "</dd></dl>" +
        '<div class="pr-comp"><h4>MODO COMPETITIVO</h4><div class="pr-grid"><span>Rodadas para vencer</span><b>' + c.rounds + "</b><span>Vida</span><b>" + c.hp + "</b><span>Munição finita</span><b>" + (c.ammo ? "SIM" : "NÃO") + "</b><span>Veloc. de mov.</span><b>" + Math.round(c.spd * 100) + "%</b><span>Tempo da rodada</span><b>3:00</b><span>Gigantes</span><b>APÓS 3:00</b></div></div></div>" +
        '<div class="pr-right"><div class="pr-teams">' + teams + '</div><div class="pr-specs"><div class="pr-spechd" data-a="spec">▲ <span>ASSISTIR (' + specs.length + "/" + c.spec + ")</span></div>" +
        (specs.length ? '<div class="pr-speclist">' + specs.map((p) => '<span translate="no"' + (p.id === meId ? ' class="me"' : "") + ">" + esc(p.name) + "</span>").join("") + "</div>" : "") + "</div></div></div>" +
        '<div class="pr-foot">' + (st.local ? "" : '<button type="button" class="sb" data-a="share">CONVIDAR AMIGOS</button>') + '<button type="button" class="sb dark" data-a="leave">SAIR DA SALA</button><div class="pr-msg" id="prMsg">' +
        esc(st.started ? "Partida em andamento: quem entrar agora assiste." : st.host ? (canGo ? "Quando todos estiverem nos times, toque em Começar." : "Precisa de jogadores em pelo menos 2 times para começar.") : "Aguardando o dono da sala começar.") + "</div>" +
        (st.host ? '<button type="button" class="pr-go" data-a="go"' + (canGo ? "" : " disabled") + ">COMEÇAR</button>" : "") + "</div>";
    }
    function onRoomClick(e) {
      const bb = e.target.closest("[data-bot],[data-rmbot]");
      if (bb) { if (bb.hasAttribute("data-bot")) { const [t, j] = bb.getAttribute("data-bot").split(":").map(Number); Coop.pvpBot(t, j); } else Coop.pvpUnbot(bb.getAttribute("data-rmbot")); return; }
      const b = e.target.closest("[data-a],[data-t]"); if (!b) return;
      const st = Coop.st, a = b.getAttribute("data-a");
      if (b.hasAttribute("data-t")) { Coop.pvpSeat(Number(b.getAttribute("data-t")), Number(b.getAttribute("data-s"))); return; }
      if (a === "cfg") showCreate(st.pvp);
      else if (a === "spec") {                                            // ASSISTIR: sai do time e vai para a torcida
        const c = st.pvp || {}, specs = (st.players || []).filter((p) => p.spec), me = (st.players || []).find((p) => p.id === st.id);
        const m = $("prMsg");
        if (st.started) { if (m) m.textContent = "A partida já começou."; return; }
        if (me && me.spec) return;
        if (!(c.spec > 0) || specs.length >= c.spec) { if (m) m.textContent = !(c.spec > 0) ? "Esta sala não tem vagas para assistir." : "As vagas para assistir estão cheias."; return; }
        Coop.pvpSpec();
      }
      else if (a === "leave") { Coop.onToMenu(); Coop.leave(); }
      else if (a === "go") { if (Coop.pvpCanStart()) startGame(); }
      else if (a === "share") {
        const c = st.pvp || {}, txt = "Arena Zumbi · Sala personalizada " + (c.name || "") + " · ID " + (st.label || st.code) + (c.pw ? " · peça a senha ao dono da sala" : "") + ". Abra o jogo, vá em Online e digite o ID em \"Nome da sala\".";
        const ok = () => { const m = $("prMsg"); if (m) m.textContent = "Convite copiado. Cole para seus amigos."; };
        try { if (navigator.share && IS_TOUCH) navigator.share({ text: txt }).catch(() => {}); else navigator.clipboard.writeText(txt).then(ok, ok); } catch (err) { ok(); }
      }
    }
    // ---------------- partida: placar, avisos, câmera de quem assiste ----------------
    let topKey = "", midKey = "", specKey = "";
    function hud(g) {
      build();
      const on = g.gm === "pvp" && !!g.pv, H = $("hud");
      if (H) H.classList.toggle("pvpmode", on);
      const T = $("pvpTop"), M = $("pvpMid"), Sp = $("pvpSpec");
      if (!T) return;
      if (!on) { if (H) H.classList.remove("pvpspec"); const STG = $("stage"); if (STG) STG.classList.remove("pvpspec"); if (!T.hidden) { T.hidden = true; M.hidden = true; Sp.hidden = true; topKey = midKey = specKey = ""; } return; }
      const P = g.pv, list = g.pvList(), teams = Object.keys(P.sc || {}).sort((a, b) => a - b);
      for (const q of list) if (teams.indexOf(q.team) < 0) teams.push(q.team);
      const t = Math.max(0, Math.ceil(P.ph === "play" ? P.t : P.ph === "prep" ? (P.rt || 90) : 0)), clock = String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
      const meId = g.coop ? g.coop.id : "p1";
      const bars = (tm, side) => {                                        // vida de cada jogador do time (4 vagas)
        const ps = list.filter((q) => q.team === tm); let h = "";
        for (let i = 0; i < 4; i++) {
          const q = ps[i]; if (!q) { h += '<i class="x"></i>'; continue; }
          const hp = q.me ? g.hp : q.p.hp, mx = (q.me ? g.maxHp : q.p.maxHp) || P.hp || 100, f = q.alive ? Math.max(0, Math.min(1, hp / mx)) : 0;
          h += '<i class="' + (q.id === meId ? "me" : "") + '"><s style="width:' + Math.round(f * 100) + '%"></s></i>';
        }
        return '<span class="hb ' + side + '" style="--tc:' + Coop.teamColor(tm) + '">' + h + "</span>";
      };
      const A = teams[0] || "1", B = teams[1] || "2";
      const html = bars(A, "l") + '<span class="sc" style="--tc:' + Coop.teamColor(A) + '">' + (P.sc[A] || 0) + "</span>" +
        '<div class="mid' + (P.ot && P.ph === "play" ? " ot" : "") + '"><b>' + (P.ot && P.ph === "play" ? "GIGANTES" : clock) + "</b><small>Objetivo: " + P.need + "</small></div>" +
        '<span class="sc" style="--tc:' + Coop.teamColor(B) + '">' + (P.sc[B] || 0) + "</span>" + bars(B, "r");
      if (html !== topKey) { topKey = html; T.innerHTML = html; }
      T.hidden = false;
      // centro: contagem da preparação e quem venceu a rodada
      let m = "";
      if (P.ph === "prep") m = list.length && new Set(list.map((q) => q.team)).size < 2 ? '<div class="c">Aguardando os outros jogadores...</div>' : '<div class="a">RODADA ' + P.r + '</div><div class="b">' + Math.max(1, Math.ceil(P.t)) + "</div>";
      else if (P.ph === "play" && P.t > P.rt - 1.2 && P.rt) m = '<div class="b">VAI!</div>';
      else if (P.ph === "play" && P.ot && P.t > -3.5) m = '<div class="a gi">GIGANTES SOLTOS!</div><div class="c">Cada time tem um gigante atrás dele. Fuja e elimine o outro time.</div>';
      else if (P.ph === "end" || P.ph === "over") {
        const w = P.w && P.w !== "-" ? P.w : "";
        m = (P.to ? '<div class="c">TEMPO ESGOTADO</div>' : "") + '<div class="a">' + (w ? (w === g.team ? "VOCÊ VENCEU A RODADA" : esc(teamName(w)).toUpperCase() + " VENCEU A RODADA") : "EMPATE") + '</div><div class="c">' + teams.map((tm) => esc(teamName(tm)) + " " + (P.sc[tm] || 0)).join("  ·  ") + "</div>";
      }
      const endUp = !!$("dead") && !$("dead").hidden;                  // tela final aberta: some o aviso do meio
      if (endUp) m = "";
      if (m !== midKey) { midKey = m; M.innerHTML = m; }
      M.hidden = !m;
      // assistindo
      const watching = (!g.alive || g.spec) && P.ph !== "over";
      if (H) H.classList.toggle("pvpspec", watching); const STG = $("stage"); if (STG) STG.classList.toggle("pvpspec", watching);
      let sk = "";
      if (watching) { const tg = specTarget(g); sk = tg ? "<span>ASSISTINDO</span> <span translate=\"no\">" + esc(tg.name) + "</span> <b class=\"hp\">♥ " + Math.max(0, Math.round(tg.o.hp)) + "</b><small>" + (IS_TOUCH ? "Toque para trocar de jogador" : "Clique para trocar de jogador") + "</small>" : g.spec ? "<span>VOCÊ ESTÁ ASSISTINDO</span>" : "<span>VOCÊ FOI ELIMINADO</span><small>Volta na próxima rodada</small>"; }
      if (sk !== specKey) { specKey = sk; Sp.innerHTML = sk; }
      Sp.hidden = !sk;
    }
    function specList(g) {                                                // quem dá para assistir: primeiro os colegas vivos, depois qualquer vivo
      const all = g.others.filter((o) => o.alive);
      const mate = all.filter((o) => o.team === g.team);
      return g.spec ? all : mate.length ? mate : all;
    }
    function specTarget(g) {
      const l = specList(g); if (!l.length) return null;
      specIdx = ((specIdx % l.length) + l.length) % l.length;
      const o = l[specIdx]; return { o, name: o.name || Coop.nameOf(o.id) };
    }
    let sv = null;                                                        // câmera de quem assiste, suavizada
    function specCam(g, cam, dt) {                                        // assiste pelos olhos de quem está jogando (primeira pessoa)
      const t = specTarget(g); if (!t) { sv = null; return null; }
      const o = t.o, C = L.C, crT = o.cr ? 1 : 0;
      if (!sv || sv.id !== o.id) sv = { id: o.id, x: o.x, y: o.y, yaw: o.yaw, pitch: o.pitch || 0, cr: crT, gz: o.gz || 0 };
      const k = 1 - Math.exp(-18 * (dt || 0.016)), kc = 1 - Math.exp(-10 * (dt || 0.016));
      sv.x += (o.x - sv.x) * k; sv.y += (o.y - sv.y) * k; sv.gz += ((o.gz || 0) - sv.gz) * k;
      sv.yaw = L.wrapAngle(sv.yaw + L.wrapAngle(o.yaw - sv.yaw) * k); sv.pitch += ((o.pitch || 0) - sv.pitch) * k; sv.cr += (crT - sv.cr) * kc;
      cam.position.set(sv.x, sv.gz + C.EYE_H - C.CROUCH_DROP * sv.cr, -sv.y);
      cam.rotation.set(sv.pitch, sv.yaw, 0);
      return o;
    }
    function nextSpec() { specIdx++; }
    function watchedId(g) { if (!g || g.gm !== "pvp" || (g.alive && !g.spec)) return null; const t = specTarget(g); return t ? t.o.id : null; }
    return { room, hud, specCam, nextSpec, watchedId, showCreate, isDev1, teamName, build };
  })();
