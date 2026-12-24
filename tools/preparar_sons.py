# Recorta os toques das gravações CC0 do Freesound. Uso: python tools/preparar_sons.py <pasta com ID.mp3>
import subprocess,sys,os,wave,numpy as np
from scipy.signal import butter,sosfilt
R=44100
# (gravação, segundo do toque, duração)
C={'macio':[('733927',24.41,.3),('733927',30.14,.3),('733927',38.45,.3),('733927',40.96,.25),('733932',14.37,.3),('733932',25.09,.25),('733932',30.52,.25)],
'encorpado':[('629181',.75,.38),('629181',2.31,.34),('629181',9.03,.36),('629181',10.96,.36),('629181',12.42,.36),('629181',21.71,.25),('629181',4.79,.3),('629181',13.53,.25),('629181',15.05,.28),('629181',16.1,.22),
  ('629181',3.14,0.3),('629181',11.69,0.34),('629181',18.37,0.3),('629181',19.54,0.28),('629181',20.54,0.32),('629181',22.59,0.23),('629181',23.57,0.2),('629181',24.61,0.21),('629181',24.87,0.34),('629181',25.49,0.19),('629181',25.73,0.34),('629181',27.19,0.34),('629181',29.75,0.3)],
'estalado':[('629182',2.56,.27),('629182',3.73,.18),('629182',14.33,.25),('629182',27.02,.2),('629182',28.74,.25),('629182',30.41,.28)],
'queda':[('755250',1.85,1.15)]}
os.makedirs('public/sons',exist_ok=True);cache={}
for nome,L in C.items():
    for i,(f,t,d) in enumerate(L):
        if f not in cache:
            x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'{sys.argv[1]}/{f}.mp3','-ac','1','-ar',str(R),'-f','f32le','-'],capture_output=True,check=True).stdout,np.float32)
            cache[f]=sosfilt(butter(2,70,'high',fs=R,output='sos'),x)
        x=cache[f];a=int((t-(.2 if nome=='queda' else .05))*R);j=abs(x[a:a+int((.3 if nome=='queda' else .1)*R)])
        ini=a+int(np.argmax(j>j.max()*(.05 if nome=='queda' else .2)))-int(.004*R)
        s=x[ini:ini+int(d*R)].copy();n=int(.002*R);s[:n]*=np.linspace(0,1,n);n=len(s)//3;s[-n:]*=np.cos(np.linspace(0,np.pi/2,n))**2
        k=int(.03*R);forca=np.sqrt(np.convolve(s**2,np.ones(k)/k,'valid').max())
        s*=min(.16/forca,.95/abs(s).max())
        with wave.open(f'public/sons/{nome}{i}.wav','wb') as w: w.setnchannels(1);w.setsampwidth(2);w.setframerate(R);w.writeframes((s*32767).astype('<i2').tobytes())
        k=int(.03*R);print(nome,i,f'pico {abs(s).max():.2f} força {np.sqrt(np.convolve(s**2,np.ones(k)/k,"valid").max()):.3f} ataque {np.argmax(abs(s))/R*1000:.0f}ms fim {abs(s[-200:]).max():.4f}')
