#!/bin/sh
# Junta src/ em:
#   index.html                     (jogo, three.js pela CDN)
#   game/public/index.html         (o mesmo, publicado no Cloudflare)
#   game/public/index-offline.html (three.js embutido: usado pelo .exe e pelo APK, e baixado por eles nas atualizações)
#   game/public/version.json       (número da versão + novidades: o app compara e se atualiza sozinho)
cd "$(dirname "$0")"
V=${GAME_VERSION:-$(date -u +%Y%m%d%H%M)}
NOTES=$(python3 -c "
import json,re,os
def top(fn):
    if not os.path.exists(fn): return None
    t=open(fn,encoding='utf8').read()
    secs=re.split(r'\n## ',t)
    s=secs[1] if len(secs)>1 else ''
    lines=s.strip().splitlines()
    return {'t':lines[0] if lines else '','b':[l[2:] for l in lines[1:] if l.startswith('- ')][:6]}
n=top('CHANGELOG.md')
for l in ('en','es'):
    x=top('CHANGELOG.'+l+'.md')
    if x: n[l]=x
print(json.dumps(n,ensure_ascii=False))")
{
  cat src/head.html
  echo '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
  echo '<script>'
  echo "const GAME_VERSION = $V, GAME_NOTES = $NOTES;"
  echo '(function () {   // todo o jogo fica fechado aqui dentro: nada do motor (Logic, partida, carteira) fica ao alcance do console'
  (cd src && cat i18n.js mapit.js logic.js tower.js towerlogic.js helicopter.js app1.js app1b.js skinbake.js zhand.js gunmdl.js propmdl.js app2.js zhead.js zhair.js zbody.js zanat.js app2b.js italiaview.js towerview.js devmode.js zmix.js zview.js zelite.js zlumber.js $( [ -f sfxdata.js ] && echo sfxdata.js ) app3.js app4.js app4b.js zarmsdata.js znet.js pvpimg.js pvpui.js potdata.js knifedata.js grendata.js zpots.js zsmoke.js app5.js)
  echo '})();'
  echo '</script>'
} > index.html
mkdir -p game/public && cp index.html game/public/index.html
python3 - "$V" <<'PY'
import json,sys
h=open('index.html',encoding='utf8').read()
t=open('vendor/three.min.js',encoding='utf8').read()
tag='<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
off=h.replace(tag,'<script>'+t.replace('</script','<\\/script')+'</script>')
open('game/public/index-offline.html','w',encoding='utf8').write(off)
# Zumbi Developer (APK dos desenvolvedores): o mesmo jogo com o laboratório ligado.
# Fica em build/ (fora do site e do repositório): o app de desenvolvedor nunca é publicado.
dev=off.replace('<script>\nconst GAME_VERSION','<script>window.AZ_DEV = true; document.title = "Zumbi Developer";</script>\n<script>\nconst GAME_VERSION',1)
assert dev!=off
import os; os.makedirs('build',exist_ok=True)
open('build/dev-offline.html','w',encoding='utf8').write(dev)
notes=json.loads(h.split('GAME_NOTES = ',1)[1].split(';\n',1)[0])
json.dump({'v':int(sys.argv[1]),'notes':notes},open('game/public/version.json','w',encoding='utf8'),ensure_ascii=False)
PY
python3 - <<'PY'                                                  # tabela de preços para o anti-trapaça do servidor (online/worker.js)
import re, json
a1 = open('src/app1.js', encoding='utf8').read(); ab = open('src/app4b.js', encoding='utf8').read(); lg = open('src/logic.js', encoding='utf8').read()
upg = re.search(r'const UPG = \[(.*?)\n  \];', ab, re.S).group(1); cons = re.search(r'const CONS = \[(.*?)\n  \];', ab, re.S).group(1)
mel = re.search(r'const MELEE = \{(.*?)\n  \};', ab, re.S).group(1); cam = re.search(r'const CAMOS = \{(.*?)\n  \};', a1, re.S).group(1)
P = {'perks': {m.group(1): json.loads(m.group(2)) for m in re.finditer(r'\{ k: "(\w+)".*?p: (\[[0-9, ]*\])', upg)},
     'cons': {m.group(1): int(m.group(2)) for m in re.finditer(r'\{ k: "(\w+)".*?p: (\d+)', cons)},
     'melee': {m.group(1): int(m.group(2)) for m in re.finditer(r'^    (\w+): \{ n: "[^"]+", d: "[^"]*", price: (\d+)', mel, re.M) if m.group(1) != 'knife'},
     'camo': {m.group(1): (int(m.group(3)) if m.group(3) else None) for m in re.finditer(r'(\w+): \{ n: "[^"]+"[^}]*?prem: 1(?:[^}]*?price: (?P<p>\d+))?()', cam)},
     'guns': json.loads(re.search(r'const WEAPON_ORDER = (\[[^\]]*\])', lg).group(1)),
     'free': ['w_' + w for w in json.loads(re.search(r'const STARTER = (\[[^\]]*\])', ab).group(1)) + ['smg', 'brutus', 'falcao']],
     'ficha': int(re.search(r'FICHA_PRICE = (\d+)', ab).group(1)), 'fichaPts': int(re.search(r'FICHA_PTS = (\d+)', ab).group(1))}
P['camo'] = {m.group(1): (int(m.group('p')) if m.group('p') else None) for m in re.finditer(r'(\w+): \{ n: "[^"]+"[^}]*?prem: 1(?:[^}]*?price: (?P<p>\d+))?', cam)}
assert len(P['perks']) >= 6 and len(P['cons']) >= 3 and len(P['melee']) >= 3 and len(P['camo']) >= 4 and len(P['guns']) >= 10, P
w = open('online/worker.js', encoding='utf8').read()
w2 = re.sub(r'/\*PRICES\*/.*?/\*PRICES\*/', lambda _: '/*PRICES*/' + json.dumps(P, separators=(',', ':')) + '/*PRICES*/', w, count=1, flags=re.S)
if w2 != w: open('online/worker.js', 'w', encoding='utf8').write(w2)
PY
python3 - <<'PY'                                                  # painel do administrador (enviar moedas e armas): lista de armas tirada do código do jogo
import re, json
lg = open('src/logic.js', encoding='utf8').read(); ab = open('src/app4b.js', encoding='utf8').read()
names = {m.group(1): (m.group(2), m.group(3)) for m in re.finditer(r'^    (\w+): \{ id: "\w+", name: "([^"]+)", cls: "([^"]+)"', lg, re.M)}
order = json.loads(re.search(r'const WEAPON_ORDER = (\[[^\]]*\])', lg).group(1))
starter = json.loads(re.search(r'const STARTER = (\[[^\]]*\])', ab).group(1))
mel = re.search(r'const MELEE = \{(.*?)\n  \};', ab, re.S).group(1)
items = [{'k': 'w_' + w, 'n': names[w][0], 'c': names[w][1]} for w in order if w in names and w not in starter]
items += [{'k': 'm_' + m.group(1), 'n': m.group(2), 'c': 'Arma branca'} for m in re.finditer(r'^    (\w+): \{ n: "([^"]+)"', mel, re.M) if m.group(1) != 'knife']
assert len(items) >= 10, items
h = open('src/admin.html', encoding='utf8').read()
h = re.sub(r'/\*ITEMS\*/.*?/\*ITEMS\*/', lambda _: json.dumps(items, ensure_ascii=False), h, count=1, flags=re.S)
open('game/public/admin.html', 'w', encoding='utf8').write(h)
PY
cat > game/public/_headers <<'H'
/version.json
  Access-Control-Allow-Origin: *
  Cache-Control: no-cache
/index-offline.html
  Access-Control-Allow-Origin: *
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/admin.html
  Cache-Control: no-store
  X-Robots-Tag: noindex
H
echo "versão $V"
