"""Character-level check: every on-page text unit vs manuscript.txt / passage.txt (independent of js/data.js)."""
import asyncio,sys,json,re,difflib,pathlib
from playwright.async_api import async_playwright
R=pathlib.Path(__file__).resolve().parent.parent
M=[l for l in (R/'manuscript.txt').read_text().split('\n') if l.strip()]
P=(R/'passage.txt').read_text().strip('\n')
ref=lambda i:re.match(r'(【[^】]+】)',M[i]).group(1)
# expected sequence of text units, in page order
E=[M[0],M[1]]+['<PASSAGE>']+M[2:9]
o1=[M[2],M[3],ref(4),M[5],ref(6),M[7],ref(8)]
o2=[M[9],ref(10),M[11],ref(12),ref(13),M[14],ref(15)]
o3=[M[16],M[17],ref(18),ref(19),M[20],ref(21),M[22],ref(23),ref(24),ref(25),ref(26),ref(29)]
assert len(M)==36
E=[M[0],M[1],'<PASSAGE>']+M[2:9]+o1+M[9:16]+o2+M[16:36]+o3+[M[0],M[1]]+o1+o2+o3
url=sys.argv[1]
async def main():
  async with async_playwright() as pw:
    b=await pw.chromium.launch();pg=await b.new_page(viewport={'width':1920,'height':1080})
    await pg.goto(url);await pg.wait_for_timeout(3000)
    units=await pg.evaluate("""()=>[...document.querySelectorAll('[data-t]')].map(e=>({t:e.textContent,pass:e.classList.contains('pass')}))""")
    stray=await pg.evaluate("""()=>{const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){if(!n.textContent.trim())continue;const p=n.parentElement;if(p.closest('script,noscript'))continue;if(!p.closest('[data-t]'))out.push(n.textContent)}return out}""")
    aria=await pg.evaluate("""()=>[...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label'))""")
    await b.close()
  # merge passage units
  got=[];ps=''
  for u in units:
    if u['pass']:
      ps+=u['t']
      if not got or got[-1]!='<PASSAGE>':got.append('<PASSAGE>')
    else: got.append(u['t'])
  ok=True
  if ps!=P:
    ok=False;print('PASSAGE DIFF');[print(x) for x in difflib.ndiff([P],[ps])]
  if got!=E:
    ok=False;print('SEQUENCE DIFF')
    for x in difflib.unified_diff(E,got,lineterm='',n=1):print(repr(x))
  if stray: ok=False;print('STRAY TEXT (outside manuscript units):',stray)
  allowed=set(M)|{'全屏'}
  badaria=[a for a in aria if a not in allowed]
  print(json.dumps({'units':len(units),'expected':len(E)+6,'passage_chars':len(ps),'fullwidth_spaces_page':sum(u['t'].count('\u3000') for u in units),'aria_extra':badaria,'RESULT':'ZERO DIFF' if ok else 'DIFF'},ensure_ascii=False))
asyncio.run(main())
