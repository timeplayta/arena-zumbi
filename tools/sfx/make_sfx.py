# Recorta os tiros e sons de manuseio dos pacotes comprados e gera src/sfxdata.js (MP3 mono em base64).
import sys, subprocess, numpy as np, base64, json, os
P, F, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
SR = 44100
def load(p):
    raw = subprocess.run(["ffmpeg","-v","error","-i",p,"-ac","1","-ar",str(SR),"-af","highpass=f=35","-f","f32le","-"],capture_output=True,check=True).stdout
    return np.frombuffer(raw, np.float32).copy()
def onsets(x, thr=-14, gap=1.2):
    hop=220; a=np.abs(x[:len(x)//hop*hop]).reshape(-1,hop).max(1); db=20*np.log10(a/a.max()+1e-9); out=[]; last=-1e9
    for i in range(1,len(a)):
        if db[i]>thr and db[i-1]<db[i]-6 and (i-last)*hop/SR>gap: out.append(i*hop/SR); last=i
    return out
def clip(x, t0, dur, fade=0.5):
    i0=max(0,int((t0-0.004)*SR)); y=x[i0:i0+int(dur*SR)].copy()
    # começa exatamente no transiente (sem silêncio na frente)
    k=np.argmax(np.abs(y)>0.08*np.abs(y).max()); y=y[max(0,k-int(0.002*SR)):]
    n=len(y); f=int(n*fade); env=np.ones(n); env[n-f:]=np.linspace(1,0,f)**2; y*=env
    y[:32]*=np.linspace(0,1,32); return y
def norm(y, rms_target=None, peak=0.89):
    if rms_target: w=y[:int(0.25*SR)]; y=y*(rms_target/(np.sqrt((w**2).mean())+1e-9))
    pk=np.abs(y).max(); 
    if pk>peak: y=np.tanh(y/pk*1.2)/np.tanh(1.2)*peak   # limitador suave
    return y
def mp3(y, kbps=96):
    pcm=(np.clip(y,-1,1)*32767).astype('<i2').tobytes()
    r=subprocess.run(["ffmpeg","-v","error","-f","s16le","-ar",str(SR),"-ac","1","-i","-","-c:a","libmp3lame","-b:a",f"{kbps}k","-f","mp3","-"],input=pcm,capture_output=True,check=True)
    return base64.b64encode(r.stdout).decode()
D={}; info=[]
# ---- tiros: arquivo "perto" de cada arma; cada disparo gravado vira uma variação ----
SHOTS = {  # id do jogo: (arquivo, duração do recorte em s)
 "p45":("1911/A_42P.wav",0.9), "g18":("Walther PPQ/X_39P.wav",0.75), "deagle":("1911/A_42P.wav",1.1),
 "revolver":("Smith & Wesson 642/V_27P.wav",1.1), "smg":("Carl Gustav M45/G_31P.wav",0.7), "pdw":("PPSh/P_30P.wav",0.65),
 "ax4":("AR-15/D_32P.wav",0.8), "ak47":("AK-47/C_28P.wav",0.85), "k74":("SKS/U_14P.wav",0.8), "bull":("Savage 10 .300 Blackout/T_27P.wav",0.8),
 "titan":("Mosin Nagant/M_21P.wav",0.85), "brutus":("Nova/O_21P.wav",1.2), "falcao":("Tikka/W_29P.wav",1.6),
}
for gid,(f,dur) in SHOTS.items():
    x=load(os.path.join(P,f)); ts=onsets(x)
    vs=[]
    for t in ts[:5]:
        y=clip(x,t,dur,0.55); y=norm(y,0.22); vs.append(mp3(y,112))
    D["shot_"+gid]=vs; info.append((gid,f,len(vs),[round(t,2) for t in ts[:5]]))
# ---- manuseio (pacote Foley): (nome, arquivo, início, fim, volume rms) ----
FOL = [
 ("empty","35 gun-empty-shoot.wav",[(0.60,0.95),(4.79,5.10),(8.01,8.32)]),
 ("casing","22 foley-bullet-drop.wav",[(0.0,0.9)]), ("casing","19 foley-bullet-drop-loy-01.wav",[(0.10,1.1)]),
 ("casing","56 foley-bullet-drop-muted.wav",[(0.0,0.8)]), ("casing","55 foley-bullet-drop-roll-01.wav",[(0.0,1.0)]),
 ("shell","52 loys-gun-cockbullet-in-clip.wav",[(0.10,0.50)]), ("shell","31 ghost-gun-cockclip.wav",[(0.06,0.50)]),
 ("pump","76 kg-gun-cock-02.wav",[(0.06,0.75)]), ("pump","30 ghost-gun-cock-far.wav",[(0.08,0.60)]),
 ("bolt","46 loys-gun-cock.wav",[(0.03,1.10)]),
 ("switch","51 gun-slide-release-03.wav",[(0.05,0.42)]), ("switch","29 ghost-gun-cock.wav",[(0.0,0.66)]),
 ("mode","32 foley-gun-safety-button.wav",[(0.0,0.30),(1.46,1.76),(3.37,3.67)]),
 ("mag_out","69 loys-gun-release-case.wav",[(0.30,0.80)]), ("mag_out","66 bullet-case-release.wav",[(0.14,0.75)]),
 ("mag_in","61 loys-gun-bullet-case-in.wav",[(0.66,1.20)]), ("mag_in","28 loys-gun-cockbullet-in.wav",[(0.10,0.70)]),
 ("charge_p","47 gun-slide-release-04.wav",[(0.0,0.45)]), ("charge_p","37 gun-slide-release.wav",[(0.02,0.50)]),
 ("charge_r","34 gun-cock-slow.wav",[(0.15,1.05)]), ("charge_r","67 gun-slide-release-slow.wav",[(0.20,1.0)]),
 ("charge_smg","75 kg-gun-cock.wav",[(0.13,0.75)]),
 ("rev_dump","65 bullet-case-released.wav",[(0.48,2.10)]),
 ("rev_close","48 gun-cock-slow-clip.wav",[(0.04,0.45)]), ("rev_close","51 gun-slide-release-03.wav",[(0.80,1.05)]),
 ("ammo","26 foley-bullet-drop-medium.wav",[(0.0,0.95)]), ("ammo","20 foley-bullet-drop-ecu.wav",[(0.37,1.10)]),
]
for name,f,segs in FOL:
    x=load(os.path.join(F," "+f))
    for a,b in segs:
        i0,i1=int(a*SR),int(b*SR); y=x[i0:i1].copy(); n=len(y); fd=int(n*0.25); y[n-fd:]*=np.linspace(1,0,fd)**2; y[:64]*=np.linspace(0,1,64)
        pk=np.abs(y).max(); y=y/(pk+1e-9)*0.8
        D.setdefault(name,[]).append(mp3(y,96))
    info.append((name,f,len(segs),""))
js="// Sons gravados (tiros e manuseio) dos pacotes de áudio comprados pelo dono do jogo. NÃO redistribuir separado do jogo.\n// Gerado por tools/sfx/make_sfx.py. MP3 mono 44,1 kHz em base64; o jogo escolhe uma variação a cada vez.\nconst SFX_DATA = "+json.dumps(D,separators=(",",":"))+";\n"
open(OUT,"w").write(js)
for r in info: print(r)
print("tamanho:", round(len(js)/1024), "KB")
