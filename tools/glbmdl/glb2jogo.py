#!/usr/bin/env python3
"""
.glb (Blender, gerador meu-3d, Meshy) -> src/propmdl.js, o arquivo de dados que o jogo lê.

O jogo não abre .glb (não tem o GLTFLoader e o APK/EXE rodam offline), então cada modelo vira dados
compactos dentro do HTML, como as armas (tools/gunmdl) e os sons (sfxdata.js):
    posições em uint16 dentro da caixa do modelo, índices uint16/uint32,
    cor por vértice em uint8 (sRGB, como o resto do jogo) e/ou UV + textura JPEG de até 512 px.

Uso (só precisa de Python 3 com numpy e Pillow):
    python3 tools/glbmdl/glb2jogo.py PASTA_COM_GLB                # escreve src/propmdl.js
    python3 tools/glbmdl/glb2jogo.py PASTA --saida outro.js --verificar

O nome do arquivo é o nome da peça no jogo (armario.glb -> PROPMDL.has("armario")).
Ajustes por peça (opcional) em PASTA/ajustes.json:
    {"armario": {"altura": 2.1, "girar": 180}, "extintor": {"altura": 0.6, "textura_px": 256}}
    altura: em metros (o modelo é escalado para ela; padrão pela tabela ALTURA abaixo)
    girar:  graus em volta do eixo vertical, para a frente do modelo olhar para +Z (frente do jogo)
    textura_px: lado máximo da textura (padrão 512)
Depois: sh build.sh (o propmdl.js já está na lista).
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import math
import os
import struct
import sys

import numpy as np
from PIL import Image

# Altura padrão em metros por peça (do plano). Os outros ficam do tamanho que vieram.
ALTURA = {
    "armario": 2.1, "porta": 2.1, "zumbi": 1.75, "presenca": 2.3, "chefe_predio": 2.4,
    "cama_ferro": 0.95, "maca": 0.9, "cadeira_rodas": 0.95, "suporte_soro": 1.8,
    "extintor": 0.6, "placa_saida": 0.3, "planta_morta": 1.0, "caixa": 0.5, "cadeira_tombada": 0.8,
    "lenhador": 2.3, "colosso": 3.0, "samurai": 2.0,
}
LIMITE_TRI = {"armario": 2000, "porta": 2000, "zumbi": 15000, "presenca": 10000, "chefe": 30000,
              "lenhador": 30000, "colosso": 30000, "samurai": 30000}
COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def _padrao(tab: dict, nome: str, outro=None):
    for k in sorted(tab, key=len, reverse=True):
        if nome == k or nome.startswith(k + "_") or nome.startswith(k):
            return tab[k]
    return outro


# ------------------------------------------------------------------ leitura do .glb
def ler_glb(caminho: str):
    dados = open(caminho, "rb").read()
    if len(dados) < 20:
        raise ValueError("arquivo vazio ou cortado (baixe o .glb de novo)")
    magic, versao, _ = struct.unpack_from("<4sII", dados, 0)
    if magic != b"glTF" or versao != 2:
        raise ValueError("não é um .glb (glTF 2.0 binário)")
    pos, gltf, binario = 12, None, b""
    while pos < len(dados):
        tam, tipo = struct.unpack_from("<I4s", dados, pos)
        bloco = dados[pos + 8:pos + 8 + tam]
        if tipo == b"JSON":
            gltf = json.loads(bloco.decode("utf-8"))
        elif tipo == b"BIN\x00":
            binario = bloco
        pos += 8 + tam
    if gltf is None:
        raise ValueError("o .glb não tem a parte JSON")
    return gltf, binario


def _vista(gltf, binario, bv_i):
    bv = gltf["bufferViews"][bv_i]
    if bv.get("buffer", 0) != 0:
        raise ValueError("buffer externo não suportado (exporte como .glb, não .gltf)")
    ini = bv.get("byteOffset", 0)
    return binario[ini:ini + bv["byteLength"]], bv.get("byteStride")


def acessor(gltf, binario, i) -> np.ndarray:
    a = gltf["accessors"][i]
    tipo, n, cnt = COMP[a["componentType"]], NCOMP[a["type"]], a["count"]
    if "bufferView" not in a:
        return np.zeros((cnt, n), np.float32)
    bruto, passo = _vista(gltf, binario, a["bufferView"])
    off, tam_el = a.get("byteOffset", 0), np.dtype(tipo).itemsize * n
    if passo and passo != tam_el:
        arr = np.ndarray((cnt, n), tipo, bruto, off, (passo, np.dtype(tipo).itemsize))
    else:
        arr = np.frombuffer(bruto, tipo, cnt * n, off).reshape(cnt, n)
    arr = arr.astype(np.float64) if tipo == np.float32 else arr.astype(np.float64)
    if a.get("normalized"):
        arr = arr / float(np.iinfo(tipo).max)
    return arr


def _matriz_no(no) -> np.ndarray:
    if "matrix" in no:
        return np.array(no["matrix"], np.float64).reshape(4, 4).T
    t = np.array(no.get("translation", [0, 0, 0]), np.float64)
    x, y, z, w = no.get("rotation", [0, 0, 0, 1])
    s = np.array(no.get("scale", [1, 1, 1]), np.float64)
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4)
    m[:3, :3] = r * s
    m[:3, 3] = t
    return m


def _imagem_da_textura(gltf, binario, tex_i) -> Image.Image | None:
    tex = gltf["textures"][tex_i]
    src = tex.get("source")
    for ext in ("EXT_texture_webp", "KHR_texture_basisu"):
        src = tex.get("extensions", {}).get(ext, {}).get("source", src)
    if src is None:
        return None
    img = gltf["images"][src]
    if "bufferView" not in img:
        return None
    bruto, _ = _vista(gltf, binario, img["bufferView"])
    return Image.open(io.BytesIO(bruto)).convert("RGB")


def juntar_malhas(gltf, binario):
    """Junta todas as malhas da cena, já com a posição de cada nó. Devolve pos, idx, cor, uv, textura."""
    P, I, C, U, tex, avisos = [], [], [], [], None, []
    base = 0
    tem_cor = tem_uv = False

    def visitar(ni, pai):
        nonlocal base, tex, tem_cor, tem_uv
        no = gltf["nodes"][ni]
        m = pai @ _matriz_no(no)
        if "skin" in no:
            avisos.append("tem esqueleto: o conversor usa só a pose parada (animação de personagem é outra etapa)")
        if "mesh" in no:
            for prim in gltf["meshes"][no["mesh"]]["primitives"]:
                if prim.get("mode", 4) != 4:
                    continue
                at = prim["attributes"]
                p = acessor(gltf, binario, at["POSITION"])[:, :3]
                p = (np.c_[p, np.ones(len(p))] @ m.T)[:, :3]
                idx = (acessor(gltf, binario, prim["indices"])[:, 0].astype(np.int64)
                       if "indices" in prim else np.arange(len(p)))
                if np.linalg.det(m[:3, :3]) < 0:              # espelhado: inverte o sentido dos triângulos
                    idx = idx.reshape(-1, 3)[:, ::-1].ravel()
                mat = gltf.get("materials", [{}])[prim["material"]] if "material" in prim else {}
                pbr = mat.get("pbrMetallicRoughness", {})
                fator = np.array(pbr.get("baseColorFactor", [1, 1, 1, 1])[:3])
                if "COLOR_0" in at:
                    c = acessor(gltf, binario, at["COLOR_0"])[:, :3] * fator
                    tem_cor = True
                else:
                    c = np.tile(fator, (len(p), 1))
                uv = None
                if "baseColorTexture" in pbr and "TEXCOORD_0" in at:
                    im = _imagem_da_textura(gltf, binario, pbr["baseColorTexture"]["index"])
                    if im is not None:
                        if tex is None:
                            tex = im
                        else:
                            avisos.append("mais de uma textura: usei só a primeira (junte as texturas no Blender)")
                        uv = acessor(gltf, binario, at["TEXCOORD_0"])[:, :2]
                        tem_uv = True
                P.append(p); I.append(idx + base); C.append(c); U.append(uv)
                base += len(p)
        for f in no.get("children", []):
            visitar(f, m)

    cena = gltf["scenes"][gltf.get("scene", 0)] if gltf.get("scenes") else {"nodes": range(len(gltf["nodes"]))}
    for ni in cena["nodes"]:
        visitar(ni, np.eye(4))
    if not P:
        raise ValueError("nenhuma malha de triângulos no arquivo")
    pos, idx, cor = np.vstack(P), np.concatenate(I), np.vstack(C)
    uv = None
    if tem_uv:
        uv = np.vstack([u if u is not None else np.zeros((len(p), 2)) for u, p in zip(U, P)])
    return pos, idx, (cor if tem_cor or not tem_uv else None), uv, tex, avisos


# ------------------------------------------------------------------ conversão
def _b64(arr: np.ndarray) -> str:
    return base64.b64encode(np.ascontiguousarray(arr).tobytes()).decode("ascii")


def linear_para_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def converter(caminho: str, nome: str, ajuste: dict) -> tuple[dict, dict]:
    gltf, binario = ler_glb(caminho)
    pos, idx, cor, uv, tex, avisos = juntar_malhas(gltf, binario)

    girar = math.radians(float(ajuste.get("girar", 0)))
    if girar:
        c, s = math.cos(girar), math.sin(girar)
        pos = pos @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    lo, hi = pos.min(0), pos.max(0)
    altura_alvo = ajuste.get("altura", _padrao(ALTURA, nome))
    escala = float(altura_alvo) / max(hi[1] - lo[1], 1e-6) if altura_alvo else 1.0
    # origem no chão, no centro do pé do modelo (x e z centrados, y mínimo = 0)
    pos = (pos - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])) * escala
    lo, hi = pos.min(0), pos.max(0)
    span = np.maximum(hi - lo, 1e-6)
    q = np.round((pos - lo) / span * 65535).astype(np.uint16)

    nv, nt = len(pos), len(idx) // 3
    d = {"b": [round(float(x), 4) for x in (*lo, *hi)], "p": _b64(q),
         "i": _b64(idx.astype(np.uint16 if nv < 65536 else np.uint32)), "w": 2 if nv < 65536 else 4}
    if cor is not None:
        d["c"] = _b64(np.round(linear_para_srgb(cor) * 255).astype(np.uint8))
    if uv is not None and tex is not None:
        ulo, uhi = uv.min(0), uv.max(0)
        uspan = np.maximum(uhi - ulo, 1e-6)
        d["ub"] = [round(float(x), 5) for x in (*ulo, *uhi)]
        d["u"] = _b64(np.round((uv - ulo) / uspan * 65535).astype(np.uint16))
        lado = int(ajuste.get("textura_px", 512))
        tex.thumbnail((lado, lado), Image.LANCZOS)
        buf = io.BytesIO()
        tex.save(buf, "JPEG", quality=82, optimize=True)
        d["t"] = base64.b64encode(buf.getvalue()).decode("ascii")
    limite = ajuste.get("limite", _padrao(LIMITE_TRI, nome, 3000))
    if nt > limite:
        avisos.append(f"{nt} triângulos, acima do limite sugerido de {limite} (reduza com Decimate no Blender "
                      f"ou gere com o meu-3d já reduzido)")
    tam = sum(len(v) for v in d.values() if isinstance(v, str))
    info = {"vertices": nv, "triangulos": nt, "medidas_m": [round(float(x), 2) for x in span],
            "kb_no_jogo": round(tam / 1024, 1), "cor": "c" in d, "textura": "t" in d, "avisos": avisos}
    return d, info


LOADER = r"""
  const b64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  const geoCache = {}, matCache = {};
  // BufferGeometry do modelo, em metros, com a origem no chão (centro do pé) e a frente para +Z
  function geo(id) {
    if (geoCache[id]) return geoCache[id];
    const d = DATA[id]; if (!d) return null;
    const q = new Uint16Array(b64(d.p)), n = q.length / 3, b = d.b, pos = new Float32Array(q.length);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[3 * i + k] = b[k] + (q[3 * i + k] / 65535) * (b[k + 3] - b[k]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(d.w === 4 ? new Uint32Array(b64(d.i)) : new Uint16Array(b64(d.i)), 1));
    if (d.c) g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(b64(d.c)), 3, true));
    if (d.u) {
      const qu = new Uint16Array(b64(d.u)), ub = d.ub, uv = new Float32Array(qu.length);
      for (let i = 0; i < qu.length; i += 2) { uv[i] = ub[0] + (qu[i] / 65535) * (ub[2] - ub[0]); uv[i + 1] = ub[1] + (qu[i + 1] / 65535) * (ub[3] - ub[1]); }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    }
    g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
    return (geoCache[id] = g);
  }
  // material Lambert (leve no celular); a textura vem embutida como JPEG
  function mat(id) {
    if (matCache[id]) return matCache[id];
    const d = DATA[id]; if (!d) return null;
    const o = { vertexColors: !!d.c };
    if (d.t) { const img = new Image(); const t = new THREE.Texture(img); img.onload = () => { t.needsUpdate = true; }; img.src = "data:image/jpeg;base64," + d.t; t.flipY = false; o.map = t; }
    return (matCache[id] = new THREE.MeshLambertMaterial(o));
  }
  // Mesh pronto. caixa = {w, h, d} em metros: estica para caber nela (mesma caixa da colisão do jogo).
  // Sem caixa, fica no tamanho do arquivo. Sempre devolve null se a peça não existir: o jogo usa o modelo antigo.
  function mesh(id, caixa, material) {
    const g = geo(id); if (!g) return null;
    const m = new THREE.Mesh(g, material || mat(id));
    if (caixa) { const s = new THREE.Vector3(); g.boundingBox.getSize(s); m.scale.set(caixa.w / s.x, caixa.h / s.y, caixa.d / s.z); }
    return m;
  }
  return { has: (id) => !!DATA[id], ids: () => Object.keys(DATA), info: (id) => DATA[id] && { b: DATA[id].b }, geo, mat, mesh };
"""


def main() -> int:
    ap = argparse.ArgumentParser(description="Converte .glb para src/propmdl.js (dados do jogo)")
    ap.add_argument("pasta", help="pasta com os .glb (o nome do arquivo = nome da peça)")
    ap.add_argument("--saida", default=os.path.join(os.path.dirname(__file__), "..", "..", "src", "propmdl.js"))
    ap.add_argument("--verificar", action="store_true", help="só mostra o relatório, não grava")
    a = ap.parse_args()
    ajustes_f = os.path.join(a.pasta, "ajustes.json")
    ajustes = json.load(open(ajustes_f, encoding="utf-8")) if os.path.exists(ajustes_f) else {}
    data, erros = {}, 0
    for f in sorted(os.listdir(a.pasta)):
        if not f.lower().endswith(".glb"):
            continue
        nome = os.path.splitext(f)[0].lower().replace("-", "_").replace(" ", "_")
        try:
            d, info = converter(os.path.join(a.pasta, f), nome, ajustes.get(nome, {}))
        except Exception as e:
            print(f"ERRO {f}: {e}"); erros += 1
            continue
        data[nome] = d
        print(f"{nome}: {info['triangulos']} triângulos, {info['medidas_m']} m, {info['kb_no_jogo']} KB"
              + (", cor" if info["cor"] else "") + (", textura" if info["textura"] else ""))
        for av in info["avisos"]:
            print(f"   aviso: {av}")
    if not data:
        print("Nenhum .glb convertido."); return 1
    if a.verificar:
        return 1 if erros else 0
    js = ("// ==PROPMDL-START==\n"
          "// Modelos 3D de objetos e personagens (gerados por IA e preparados no Blender), convertidos de .glb por\n"
          "// tools/glbmdl/glb2jogo.py. Não edite à mão: rode o conversor de novo.\n"
          "window.PROPMDL = (function () {\n"
          f"  const DATA = {json.dumps(data, separators=(',', ':'))};\n" + LOADER + "})();\n// ==PROPMDL-END==\n")
    open(a.saida, "w", encoding="utf-8").write(js)
    print(f"\nGravado {a.saida} ({len(js) // 1024} KB, {len(data)} peça(s)). Agora: sh build.sh")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.exit(main())
