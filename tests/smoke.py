import asyncio,sys,json
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as pw:
    b=await pw.chromium.launch(args=['--enable-gpu-rasterization'])
    pg=await b.new_page(viewport={'width':1920,'height':1080})
    errs=[];pg.on('console',lambda m:errs.append(m.type+': '+m.text) if m.type in('error','warning') else None);pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto('http://127.0.0.1:8731/?t=1');await pg.wait_for_timeout(3500)
    await pg.screenshot(path='/tmp/wf0.png')
    print(await pg.evaluate('JSON.stringify({n:__wf.steps().length,ks:__wf.ks(),h:document.documentElement.scrollHeight})'))
    print(errs)
    await b.close()
asyncio.run(main())
