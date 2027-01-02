from pathlib import Path
from urllib.parse import urlparse
import json,mimetypes,sys,time
from playwright.sync_api import sync_playwright
prep=json.loads(Path(sys.argv[1]).read_text().split(' ',1)[1]);base=Path(prep['directory'])/'extension'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=sys.argv[2],headless=True)
 page=browser.new_page(viewport={'width':1400,'height':900});blocked=[]
 def serve(route):
  u=urlparse(route.request.url)
  if u.hostname!='localhost':blocked.append(u.hostname);route.abort();return
  path=(base/u.path.lstrip('/')).resolve()
  if not path.is_relative_to(base) or not path.is_file():route.abort();return
  data=path.read_bytes()
  if path.name=='history-sandbox.js':
   mark=b"location.protocol==='chrome-extension:'";assert data.count(mark)==1;data=data.replace(mark,b"location.protocol==='http:'&&location.hostname==='localhost'")
  route.fulfill(body=data,content_type=mimetypes.guess_type(path.name)[0] or 'text/plain')
 page.route('**/*',serve);page.goto('http://localhost/history.html');page.evaluate('c=>{window.candyDone=null;window.runHistory(c).then(x=>window.candyDone=x)}',prep['config'])
 for i in range(1500):
  value=page.evaluate('()=>{const q=window.historyFocusRequest;window.historyFocusRequest=null;return {q,result:window.candyDone}}')
  if value['result'] is not None:break
  if value['q']:
   q=value['q'];print('click',q['x'],q['y'],flush=True);page.mouse.click(q['x'],q['y']);
   if q.get('text'):page.keyboard.type(q['text'])
  page.wait_for_timeout(2)
 result=value['result'];print(json.dumps({'chrome':browser.version,'fixture':'Chrome production candy panel on opaque localhost iframe, all external requests blocked','result':result,'blocked':len(blocked)},ensure_ascii=False));browser.close()
 assert result and result[0].get('result',{}).get('strict')==True
