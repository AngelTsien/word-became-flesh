"""Remote-mode walk: PageDown through every step, verify each landing, then PageUp back.
usage: steps.py <url> <W> <H> <outdir> [touch] [browser]"""
import asyncio,sys,json,os
from playwright.async_api import async_playwright
url,W,H,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
touch=len(sys.argv)>5 and sys.argv[5]=='touch'
bt=sys.argv[6] if len(sys.argv)>6 else 'chromium'
os.makedirs(out,exist_ok=True)
CHECK="""()=>{
 const vw=innerWidth,vh=innerHeight,res={half:[],clip:[],overlap:[],minfs:999,visible:[]};
 const eff=el=>{let o=1;for(let e=el;e&&e!==document.body;e=e.parentElement){const cs=getComputedStyle(e);o*=parseFloat(cs.opacity);if(cs.visibility==='hidden')return 0}return o};
 const units=[...document.querySelectorAll('.sc.on [data-t]')];
 const vis=[];
 for(const t of units){
   const parts=t.querySelectorAll('.u,.c').length?[...t.querySelectorAll('.u,.c')]:[t];
   let ops=parts.map(eff);
   const r=t.getBoundingClientRect();
   if(r.bottom<0||r.top>vh)continue;
   const mx=Math.max(...ops),mn=Math.min(...ops);
   if(mx<0.03)continue;
   // any part neither hidden nor (nearly) fully shown, or mixed
   const bad=ops.filter(o=>o>0.03&&o<0.74);
   if(bad.length||mn<0.03)res.half.push([t.textContent.slice(0,14),+mn.toFixed(2),+mx.toFixed(2)]);
   if(r.left<-1||r.right>vw+1||r.top<-1||r.bottom>vh+1)res.clip.push([t.textContent.slice(0,14),Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]);
   res.minfs=Math.min(res.minfs,parseFloat(getComputedStyle(parts[0]).fontSize)*(parts[0].classList.contains('vn')?1:1));
   vis.push([t,r]);res.visible.push(t.textContent);
 }
 for(let a=0;a<vis.length;a++)for(let b=a+1;b<vis.length;b++){const A=vis[a],B=vis[b];if(A[0].contains(B[0])||B[0].contains(A[0]))continue;
   const ra=A[0].getClientRects(),rb=B[0].getClientRects();
   for(const x of ra)for(const y of rb){const ix=Math.min(x.right,y.right)-Math.max(x.left,y.left),iy=Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top);if(ix>2&&iy>2){res.overlap.push([A[0].textContent.slice(0,10),B[0].textContent.slice(0,10)]);break}}}
 return res}"""
async def waitIdle(pg):
  for _ in range(100):
    s=await pg.evaluate('__wf.state()')
    if not s['gliding']: return s
    await pg.wait_for_timeout(100)
  return s
async def main():
  async with async_playwright() as pw:
    b=await getattr(pw,bt).launch()
    ctx=await b.new_context(viewport={'width':W,'height':H},device_scale_factor=1,has_touch=touch,is_mobile=touch and bt=='chromium')
    pg=await ctx.new_page()
    errs=[];pg.on('console',lambda m:errs.append(m.type+': '+m.text) if m.type in('error','warning') else None);pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)))
    await pg.goto(url);await pg.wait_for_timeout(3800)
    n=len(await pg.evaluate('__wf.steps()'))
    report=[];fails=0
    for j in range(n):
      if j>0:
        await pg.keyboard.press('PageDown');await pg.wait_for_timeout(150);await waitIdle(pg);await pg.wait_for_timeout(1500)
      st=await pg.evaluate('__wf.state()');ys=await pg.evaluate('__wf.steps()')
      r=await pg.evaluate(CHECK)
      ok=abs(st['y']-ys[j])<3 and not r['half'] and not r['clip'] and not r['overlap']
      fails+=0 if ok else 1
      await pg.screenshot(path=f'{out}/{j:02d}.png')
      report.append({'step':j,'ok':ok,'yErr':round(st['y']-ys[j],1),'half':r['half'],'clip':r['clip'],'overlap':r['overlap'],'minfs':r['minfs'],'n':len(r['visible'])})
    # extra PageDown at end must not move
    await pg.keyboard.press('PageDown');await pg.wait_for_timeout(300);await waitIdle(pg)
    endok=abs((await pg.evaluate('__wf.state()'))['y']-ys[-1])<3
    # back with PageUp all the way
    back=[]
    for j in range(n-2,-1,-1):
      await pg.keyboard.press('PageUp');await pg.wait_for_timeout(150);await waitIdle(pg);await pg.wait_for_timeout(1300)
      st=await pg.evaluate('__wf.state()');r=await pg.evaluate(CHECK)
      okb=abs(st['y']-ys[j])<3 and not r['half'] and not r['clip'] and not r['overlap']
      if not okb: back.append({'step':j,'yErr':round(st['y']-ys[j],1),'half':r['half'],'clip':r['clip'],'overlap':r['overlap']})
      if j in (n-2,n//2,0): await pg.screenshot(path=f'{out}/back{j:02d}.png')
    print(json.dumps({'W':W,'H':H,'touch':touch,'steps':n,'fails':fails,'endStays':endok,'backFails':back,'minfs':min(x['minfs'] for x in report),'errors':errs},ensure_ascii=False))
    for x in report:
      if not x['ok']: print(json.dumps(x,ensure_ascii=False))
    print('minfs per step',[x['minfs'] for x in report])
    await b.close()
asyncio.run(main())
