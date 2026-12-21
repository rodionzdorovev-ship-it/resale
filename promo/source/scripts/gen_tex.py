import numpy as np
from PIL import Image, ImageDraw, ImageFilter
rng=np.random.default_rng(7)
def lowfreq(h,w,cell,amp):
    g=rng.normal(0,1,(h//cell+3,w//cell+3)).astype(np.float32)
    im=Image.fromarray(((g-g.min())/(g.max()-g.min())*255).astype(np.uint8)).resize((w+cell*2,h+cell*2),Image.BICUBIC)
    a=np.asarray(im,dtype=np.float32)[:h,:w]/255-0.5
    return a*amp
W,H=1240,2200
base=np.zeros((H,W,3),np.float32); base[:]= (201,154,94)
L=lowfreq(H,W,160,26)+lowfreq(H,W,40,10)
base+=L[...,None]
# corrugation (vertical faint stripes)
x=np.arange(W); stripe=np.sin(x/W*2*np.pi*26)*3.2
base+=stripe[None,:,None]
img=Image.fromarray(np.clip(base,0,255).astype(np.uint8))
d=ImageDraw.Draw(img,'RGBA')
for i in range(5200):
    x0=rng.uniform(0,W); y0=rng.uniform(0,H); ang=rng.normal(0.15,0.6); ln=rng.uniform(6,34)
    x1=x0+np.cos(ang)*ln; y1=y0+np.sin(ang)*ln
    c=int(rng.choice([70,95,230,250])); a=int(rng.uniform(14,40))
    d.line([(x0,y0),(x1,y1)],fill=(c,int(c*0.78),int(c*0.5),a),width=1)
arr=np.asarray(img,dtype=np.float32)+rng.normal(0,4.5,(H,W,1))
Image.fromarray(np.clip(arr,0,255).astype(np.uint8)).save('kraft.jpg',quality=93)
# grain overlay (transparent noise)
g=rng.normal(128,40,(960,540)).clip(0,255).astype(np.uint8)
ga=np.dstack([g,g,g,np.full_like(g,40)])
Image.fromarray(ga,'RGBA').save('grain.png')
# stamp grunge mask: white with holes
Wm,Hm=900,500
m=np.ones((Hm,Wm),np.float32)
n=lowfreq(Hm,Wm,12,1.0)+lowfreq(Hm,Wm,60,0.8)+rng.normal(0,0.18,(Hm,Wm))
m[n>0.28]=0.0
m[(n>0.16)&(n<=0.28)]=0.55
mi=Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
rgba=Image.merge('RGBA',[Image.new('L',(Wm,Hm),255)]*3+[mi])
rgba.save('grunge.png')
print('ok')
