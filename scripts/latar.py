# Membuat gambar latar (gunung berkabut) untuk src/app/latar-*.webp. Digambar sendiri, tanpa foto orang lain. Hasil ke /tmp/scene.
import numpy as np, random, math, sys
from PIL import Image, ImageDraw, ImageFilter
W,H=1000,1300; S=1
rng=np.random.default_rng(11); random.seed(5)
def noise(w,h,cx,cy):
    g=rng.random((cy+1,cx+1)).astype('f'); im=Image.fromarray(g).resize((w,h),Image.BICUBIC); return np.asarray(im)
def fbm(cx,cy,o=5):
    t=np.zeros((H,W),'f');a=1;s=0
    for i in range(o): t+=a*noise(W,H,cx*2**i,cy*2**i);s+=a;a*=.52
    return t/s
def line(cx,o=7,r=.55):
    t=np.zeros(W);a=1;s=0
    for i in range(o):
        n=cx*2**i;p=rng.random(n+2);x=np.linspace(0,n,W);t+=a*np.interp(x,np.arange(n+2),p);s+=a;a*=r
    return t/s
yy,xx=np.mgrid[0:H,0:W]; u=xx/W; v=yy/H
def col(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],'f')
def make(p):
    sky=np.ones((H,W,3),'f')*col(p['sky'])
    spot=np.exp(-(((u-.42)/.42)**2+((v-.10)/.17)**2))[...,None]
    sky=sky*(1-spot*.95)+col(p['light'])*spot*.95
    cl=np.clip((fbm(4,9)-.47)*4,0,1)[...,None]*np.clip(1-v*3.4,0,1)[...,None]
    sky=sky*(1-cl*.55)+col(p['cloud'])*cl*.55
    im=sky
    fog=fbm(3,8)
    layers=[(.215,.17,5,.0),(.285,.17,4,.22),(.36,.15,5,.5),(.45,.12,6,.8)]
    for i,(base,amp,cx,d) in enumerate(layers):
        y=(base+.02-amp*(line(cx)*1.5-.35))*H
        c=col(p['far'])*(1-d)+col(p['near'])*d
        m=1/(1+np.exp(-(yy-y[None,:])/1.3))
        tex=(fbm(22,16,4)-.5)*p['tex']
        ys=np.convolve(np.pad(y,60,'edge'),np.ones(121)/121,'valid')
        depth=np.clip((yy-np.minimum(y,ys)[None,:])/(H*(.13 if i<3 else .2)),0,1)
        mist=np.clip(depth**1.1*(.55+fog*.8),0,1)*(.95-.8*d)
        body=c+tex[...,None]
        body=body*(1-mist[...,None])+col(p['mist'])*mist[...,None]
        im=im*(1-m[...,None])+body*m[...,None]
        if i==2: im=trees(im,p,far=True)
    im=trees(im,p,far=False)
    k=np.clip((v-.30)/.34,0,1);k=(k*k*(3-2*k))[...,None]
    im=im*(1-k)+col(p['page'])*k
    return Image.fromarray(np.clip(im+rng.normal(0,1.1,(H,W,1)),0,255).astype('u1'))
def branch(d,x,y,a,l,w):
    if l<5 or w<.5: return
    x2,y2=x+math.cos(a)*l,y+math.sin(a)*l
    d.line((x,y,x2,y2),fill=255,width=max(1,round(w)))
    for _ in range(random.choice([2,2,3])): branch(d,x2,y2,a+random.uniform(-.62,.62),l*random.uniform(.66,.84),w*.66)
def pine(d,x,y,h):
    d.line((x,y,x,y-h),fill=255,width=max(1,int(h/50)))
    n=int(h/4)
    for i in range(n):
        f=i/n;yy0=y-h+f*h*.93;r=h*.135*f**.8*random.uniform(.45,1.25)+.6
        for s in(-1,1): d.polygon([(x,yy0-3),(x+s*r,yy0+r*.42),(x+s*r*.3,yy0+r*.25),(x,yy0+4)],fill=255)
def trees(im,p,far):
    random.seed(8 if far else 21)
    m=Image.new('L',(W*2,H*2));d=ImageDraw.Draw(m)
    if far:
        for _ in range(46):
            x=random.uniform(0,2*W); pine(d,x,2*H*(.40+random.uniform(0,.03)),random.uniform(60,150))
    else:
        for x,h in[(690,.20),(742,.15),(640,.11),(60,.15),(118,.11),(20,.12),(590,.085),(170,.08)]: pine(d,x*2,2*H*.475,h*2*H)
        for x,y,l,w in[(868,.46,150,17),(965,.47,125,13)]: branch(d,x*2,y*2*H,-math.pi/2+random.uniform(-.1,.1),l,w)
    m=m.resize((W,H),Image.LANCZOS)
    if far:m=m.filter(ImageFilter.GaussianBlur(1.2))
    a=np.asarray(m,'f')/255*(.55 if far else .93)
    fade=np.clip((.50-v)/.12,0,1)
    a=(a*(fade if not far else np.clip((.43-v)/.08,0,1)))[...,None]
    return im*(1-a)+col(p['tree_far'] if far else p['tree'])*a
dark=dict(sky='#2b4044',light='#66807f',cloud='#2a3a3e',far='#3b5054',near='#12191b',mist='#50686a',tree='#0b1112',tree_far='#22302f',page='#0b0d0e',tex=26)
light=dict(sky='#cfdcdd',light='#ffffff',cloud='#bccccd',far='#b3c6c8',near='#93a9aa',mist='#e6eeee',tree='#6f8788',tree_far='#a3b8b8',page='#f2f2f6',tex=16)
for n,p in(('gelap',dark),('terang',light)):
    im=make(p); im=im.crop((0,0,W,900))
    if n=='gelap': im=im.point(lambda v:round(11+(v-11)*.78) if v>11 else v)  # tulisan putih di atas kabut >= 4,5:1
    else: im=im.point(lambda v:round(v+(244-v)*.42) if v<244 else v)  # tulisan gelap di atas pohon >= 4,5:1
    im.save(f'/tmp/scene/{n}.png'); im.save(f'/tmp/scene/latar-{n}.webp',quality=62,method=6)
a=Image.new('RGB',(2000,900));a.paste(Image.open('/tmp/scene/gelap.png'),(0,0));a.paste(Image.open('/tmp/scene/terang.png'),(1000,0));a.save('/tmp/scene/both.png')
