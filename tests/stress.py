"""Rapid presses, key-hold, mid-glide reversal, reload mid-page, resize (F11) mid-page."""
import asyncio,sys,json
from playwright.async_api import async_playwright
sys.path.insert(0,'tests')
url=sys.argv[1]
CHECK=open('tests/steps.py').read().split('CHECK="""')[1].split('"""')[0]
async def idle(pg):
  for _ in range(120):
    s=await pg.evaluate('__wf.state()')
    if not s['gliding'] and not s['queued']: return s
    await pg.wait_for_timeout(100)
async def at(pg):
  await idle(pg);await pg.wait_for_timeout(1300)
  s=await pg.evaluate('__wf.state()');ys=await pg.evaluate('__wf.steps()')
  j=min(range(len(ys)),key=lambda i:abs(ys[i]-s['y']));r=await pg.evaluate(CHECK)
  return {'step':j,'off':round(s['y']-ys[j],1),'clean':not(r['half'] or r['clip'] or r['overlap']),'detail':[r['half'],r['clip'],r['overlap']] if (r['half'] or r['clip'] or r['overlap']) else None}
async def main():
  out={}
  async with async_playwright() as pw:
    b=await pw.chromium.launch();ctx=await b.new_context(viewport={'width':1920,'height':1080})
    pg=await ctx.new_page();errs=[];pg.on('console',lambda m:errs.append(m.text) if m.type in('error','warning') else None);pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(url);await pg.evaluate('sessionStorage.clear()');await pg.reload();await pg.wait_for_timeout(3500)
    # 1 rapid: 6 presses 40ms apart -> expect step 2 (one glide + one queued)
    for _ in range(6): await pg.keyboard.press('PageDown');await pg.wait_for_timeout(40)
    out['rapid6']=await at(pg)
    # 2 hold PageDown (auto-repeat) -> exactly one step
    await pg.keyboard.down('PageDown')
    for _ in range(25): await pg.keyboard.down('PageDown');await pg.wait_for_timeout(30)
    await pg.keyboard.up('PageDown')
    out['hold']=await at(pg)
    # 3 down then immediately up -> back at same step
    before=out['hold']['step']
    await pg.keyboard.press('PageDown');await pg.wait_for_timeout(200);await pg.keyboard.press('PageUp')
    r=await at(pg);r['expected']=before;out['down_up']=r
    # 4 other keys: ArrowRight, Space, ArrowDown, then ArrowLeft, Shift+Space, ArrowUp
    seq=[]
    for k in ['ArrowRight',' ','ArrowDown','ArrowLeft','Shift+Space','ArrowUp','PageDown','PageUp']:
      await pg.keyboard.press(k if k!=' ' else 'Space');seq.append((k,(await at(pg))['step']))
    out['keys']=seq
    # 5 go to step 15, reload
    await pg.evaluate('__wf.jump(0)');await pg.wait_for_timeout(300)
    for _ in range(15): await pg.keyboard.press('PageDown');await idle(pg)
    pre=await at(pg)
    await pg.reload();await pg.wait_for_timeout(3600)
    post=await at(pg);out['reload']={'before':pre['step'],'after':post['step'],'off':post['off'],'clean':post['clean'],'detail':post['detail']}
    # 6 resize (F11) at that step
    await pg.set_viewport_size({'width':1920,'height':1200});await pg.wait_for_timeout(1200)
    r=await at(pg);out['resize_1920x1200']={'step':r['step'],'off':r['off'],'clean':r['clean'],'detail':r['detail']}
    await pg.set_viewport_size({'width':1024,'height':768});await pg.wait_for_timeout(1200)
    r=await at(pg);out['resize_1024x768']={'step':r['step'],'off':r['off'],'clean':r['clean'],'detail':r['detail']}
    await pg.keyboard.press('PageDown');r=await at(pg);out['after_resize_next']=r['step']
    # 7 wheel scroll then press: lands on a clean step
    await pg.mouse.move(500,500);await pg.mouse.wheel(0,700);await pg.wait_for_timeout(1500)
    await pg.keyboard.press('PageDown');out['after_wheel_next']=await at(pg)
    out['errors']=errs
    await b.close()
  print(json.dumps(out,ensure_ascii=False,indent=0))
asyncio.run(main())
