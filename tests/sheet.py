import sys,glob
from PIL import Image,ImageDraw
d,out,per=sys.argv[1],sys.argv[2],int(sys.argv[3]) if len(sys.argv)>3 else 4
fs=sorted(glob.glob(d+'/[0-9]*.png'))
for s in range(0,len(fs),per):
  chunk=fs[s:s+per];im0=Image.open(chunk[0]);W,H=im0.size;sc=960/W;w,h=int(W*sc),int(H*sc)
  S=Image.new('RGB',(w*2,h*((len(chunk)+1)//2)),'white')
  for i,f in enumerate(chunk):
    im=Image.open(f).convert('RGB').resize((w,h));ImageDraw.Draw(im).text((8,8),f.split('/')[-1],fill=(255,0,0))
    S.paste(im,((i%2)*w,(i//2)*h))
  S.save(f'{out}-{s//per:02d}.png')
print(len(fs))
