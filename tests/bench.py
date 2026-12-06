"""Scripted scroll benchmark. usage: bench.py <url> <label> [webkit|chromium] [cpu_throttle]"""
import sys, json, asyncio
from playwright.async_api import async_playwright
url, label = sys.argv[1], sys.argv[2]
bt = sys.argv[3] if len(sys.argv)>3 else 'chromium'
thr = float(sys.argv[4]) if len(sys.argv)>4 else 1
SPEED=2.4   # px per ms  (~2400 px/s, a brisk flick)
JS="""async(speed)=>{
 const H=document.documentElement.scrollHeight-innerHeight;
 const L=window.__lenis; const lt=[]; 
 try{new PerformanceObserver(l=>l.getEntries().forEach(e=>lt.push(e.duration))).observe({entryTypes:['longtask']})}catch(e){}
 return await new Promise(res=>{
  const ds=[];let t0=performance.now(),last=t0;
  const step=()=>{const now=performance.now();ds.push(now-last);last=now;
    const y=Math.min(H,(now-t0)*speed);
    if(L)L.scrollTo(y,{immediate:true});else scrollTo(0,y);
    if(y<H)requestAnimationFrame(step);else setTimeout(()=>{ds.shift();ds.sort((a,b)=>a-b);const q=p=>ds[Math.min(ds.length-1,Math.floor(ds.length*p))];
      res({pageH:H+innerHeight,frames:ds.length,p50:+q(.5).toFixed(1),p95:+q(.95).toFixed(1),p99:+q(.99).toFixed(1),max:+ds[ds.length-1].toFixed(1),over33:ds.filter(d=>d>33.4).length,over50:ds.filter(d=>d>50).length,longtasks:lt.length,longtaskMs:Math.round(lt.reduce((a,b)=>a+b,0)),totalMs:Math.round(now-t0)})},300)};
  requestAnimationFrame(step)})}"""
async def main():
    async with async_playwright() as pw:
        b = await getattr(pw,bt).launch()
        import os
        ctx = await b.new_context(viewport={'width':1440,'height':900},device_scale_factor=1) if os.environ.get('DESKTOP') else await b.new_context(viewport={'width':1180,'height':820},device_scale_factor=2,has_touch=True,is_mobile=True)
        page = await ctx.new_page()
        errs=[]; page.on('console',lambda m: errs.append(m.text) if m.type=='error' else None); page.on('pageerror',lambda e: errs.append(str(e)))
        if bt=='chromium' and thr>1:
            cdp = await ctx.new_cdp_session(page); await cdp.send('Emulation.setCPUThrottlingRate',{'rate':thr})
        await page.goto(url,wait_until='load'); await page.wait_for_timeout(3500)
        import os
        if os.environ.get('INJECT'): await page.add_style_tag(content=os.environ['INJECT']); await page.wait_for_timeout(500)
        cdp2 = await ctx.new_cdp_session(page) if bt=='chromium' else None
        async def met():
            if not cdp2: return {}
            await cdp2.send('Performance.enable'); m=await cdp2.send('Performance.getMetrics'); return {x['name']:x['value'] for x in m['metrics']}
        m0=await met()
        r = await page.evaluate(JS, SPEED)
        m1=await met()
        for k in ('ScriptDuration','LayoutDuration','RecalcStyleDuration','TaskDuration'):
            if k in m1: r[k[:-8]+'_s']=round(m1[k]-m0[k],2)
        r.update(label=label,browser=bt,cpu=thr,errors=errs or 'none')
        print(json.dumps(r,ensure_ascii=False))
        await b.close()
asyncio.run(main())
