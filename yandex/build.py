#!/usr/bin/env python3
"""Собирает версию «Рессейлинга» для Яндекс Игр из ../index.html → yandex/resale-yandex.zip
Отличия от сайта: SDK Яндекса, нет чужих брендов, сервера, аккаунтов, промокодов и секретных кодов.
С ключом --play собирает ту же игру для приложения Google Play → android/app/src/main/assets/index.html:
вместо SDK Яндекс Игр — мост к рекламе внутри приложения (MainActivity.java)."""
import re,os,sys,zipfile,base64,urllib.request
D=os.path.dirname(os.path.abspath(__file__))
PLAY='--play' in sys.argv
# игра видит мост как обычный SDK Яндекс Игр, поэтому остальной код один и тот же
BRIDGE='''<script>
(()=>{const N=window.AndroidAds;if(!N)return;let cb=null;
window.__adEvent=(k,e)=>{const c=cb;if(!c)return;if(e==='rewarded'){if(c.onRewarded)c.onRewarded();return}
 cb=null;if(e==='closed'){if(c.onClose)c.onClose(true)}else if(c.onError)c.onError(e)};
const show=(k,o)=>{const c=(o&&o.callbacks)||{};if(cb){if(c.onError)c.onError('busy');return}cb=c;N.show(k)};
window.YaGames={init:async()=>({environment:{i18n:{lang:'ru'}},features:{},adv:{showRewardedVideo:o=>show('reward',o),showFullscreenAdv:o=>show('full',o)}})}})();
</script>'''
s=open(D+'/../index.html',encoding='utf-8').read()
def rep(a,b,n=1):
    global s
    c=s.count(a)
    if c<1 or (n and c!=n): raise SystemExit(f'Не найдено или найдено {c} раз: {a[:90]}')
    s=s.replace(a,b)
def rx(p,b,n=1):
    global s
    s,c=re.subn(p,lambda m:b,s,flags=re.S)
    if c<1 or (n and c!=n): raise SystemExit(f'Шаблон сработал {c} раз: {p[:90]}')

# --- страница: SDK, шрифты внутри файла, без ссылок наружу
rx(r'<head>.*?<meta charset="utf-8">','<head><meta charset="utf-8">\n'+(BRIDGE if PLAY else '<script src="/sdk.js"></script>'))
rx(r'<meta name="claude:search"[^>]*>\n','')
def get(u):
    r=urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'})
    return urllib.request.urlopen(r,timeout=60).read()
m=re.search(r'<link href="(https://fonts\.googleapis\.com/css2[^"]+)" rel="stylesheet">',s)
css=get(m[1]).decode();out={}
for sub,body in re.findall(r'/\* ([\w-]+) \*/\s*@font-face \{(.*?)\}',css,re.S):
    if sub not in('cyrillic','latin'):continue
    f=lambda k:re.search(k+r':\s*([^;]+);',body)[1]
    k=(f('font-family'),re.search(r'url\(([^)]+)\)',body)[1],f('unicode-range'));out.setdefault(k,[]).append(int(f('font-weight')))
ff=''
for(fam,u,ur),w in out.items():
    ff+=f"@font-face{{font-family:{fam};font-weight:{min(w)} {max(w)};font-display:swap;src:url(data:font/woff2;base64,{base64.b64encode(get(u)).decode()}) format('woff2');unicode-range:{ur}}}\n"
rx(r'<link rel="preconnect".*?rel="stylesheet">\n','')
s=s.replace('<style>','<style>\n'+ff+'html,body,#screen{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}input,textarea{-webkit-user-select:text;user-select:text}\n',1)

# --- SDK: сообщаем о готовности, когда игра загрузилась
rep("ADS.sdk=s;try{s.features.LoadingAPI.ready()}catch(e){}","ADS.sdk=s;try{ADS.lang=s.environment.i18n.lang}catch(e){}yaReady()")
rep("const ADS={sdk:null};","const ADS={sdk:null,ld:0,rd:0};\nfunction yaReady(){if(ADS.sdk&&ADS.ld&&!ADS.rd){ADS.rd=1;try{ADS.sdk.features.LoadingAPI.ready()}catch(e){}}}")
rep("else{ui.ldR=1;ldBtns()}};","else{ui.ldR=1;ldBtns();ADS.ld=1;yaReady()}};")

# --- без сервера, аккаунтов, обновлений с сайта, промокодов и секретных кодов
rep("const srvP=/^https?:$/.test(location.protocol)?srvInit():(SRV.st='off',Promise.resolve(false));","const srvP=(SRV.st='off',Promise.resolve(false));")
rep("const updNet=/^https?:$/.test(location.protocol);","const updNet=false;")
rx(r"const VIPH=\{.*?\};\n","const VIPH={};\n")
rep("${accSec()}${gsSec()}","${gsSec()}")
rep("}${promoSec()}${saveSec()}","}${saveSec()}")
rep('<button class="big" data-a="newacc">Зарегистрироваться</button><button class="big alt" data-a="logacc">Войти</button><button class="lnk" data-a="play">Играть без аккаунта</button>','<button class="big" data-a="play">Играть</button>')
rep("""${ACC?'':'<div class="lb2"><button class="big alt" data-a="logacc">Войти</button><button class="big alt" data-a="newacc">Регистрация</button></div>'}""","")
rep("'играешь без аккаунта'","'начинающий перекуп'")
rx(r'<div class="sec"><h3>Друзья и поддержка</h3>.*?</button></div>','<div class="sec"><h3>Дуэли</h3><button class="btn w gold" data-a="open" data-app="duel">⚔️ Сыграть с другом по коду</button></div>')

# --- друзей здесь нет (нужен сервер), вместо них — дуэли с Валерой и по коду
rep("'crypto','friends','top'","'crypto','duel','top'")
rep("friends:2,","duel:2,")
rep("function frTgRow(){if(!S)return'';","function frTgRow(){return'';")
rx(r"const NEWS=\[.*?\];","const NEWS=['Добро пожаловать в «Рессейлинг»!'];")
rep(" Друзьям внутри игры вызов и результат приходят сами, когда у вас обоих есть аккаунт и работает сервер. По коду можно играть всегда."," По коду можно играть с кем угодно.")
rep("Введи его в «Друзья» → «Дуэли»","Введи его в приложении «Дуэли»")

# --- «Орбита подарков»: кейсы и апгрейд за игровую валюту.
# Если модерация попросит убрать случайные награды, поставь ORBITA=False и собери ещё раз.
ORBITA=True
if not ORBITA:
    rx(r'<button class="tap4 mu".*?</button>\n','')
    rx(r'<button data-a="go" data-v="mu">.*?</button>','')

# --- без чужих брендов
rep("const BRAND_SAFE=false;","const BRAND_SAFE=true;")
rx(r"const BRANDS=\[.*?\]\];","const BRANDS=[];")
rx(r"(?<=const BIT=`).*?(?=`)","")
rx(r"\n  B:\[\['Nike'.*?\]\],\n","\n  B:[['','']],\n")
rx(r"const TMX=\{.*?\]\};","const TMX={y2k:[],arc:[],str:[]};")
rx(r"const BRC=\{.*?\};","const BRC={};")
rep("Из одежды ищи Miu Miu, Jacquemus, Acne и укороченные куртки ✨","Из одежды ищи укороченные куртки и широкие джинсы ✨")
rep("Поздравляем! Вам подарок — iPhone 17 Pro","Поздравляем! Вам подарок — новый смартфон")
rep('placeholder="Nike, худи, стоник, 卫衣…"','placeholder="Худи, кроссы, пуховик…"')
rep("tI('1688',17)","tI('ОПТ',17)");rep(">得物<",">P<");rep("tI('淘')","tI('T')");rep("tI('拼')","tI('PP',22)")
for a,b in[('淘宝','包裹'),('拼多多','快递'),('得物','货物'),('阿里巴巴','批发'),('京东','商店'),('微店','小店')]:s=s.replace(a,b)
s=s.replace('иконку 淘.','иконку T.').replace('拼单','团购')
s=s.replace("'拼'","'货'").replace('>拼<','>货<')
s=re.sub(r"(?<![\w.#|/-])1688(?![\w.|])|(?<![\w#])1688(?=\.\s)",'OptMall',s)
for a,b in[('Авито','Продамо'),('Телеграм','Телепорт'),('Taobao','TaoMall'),('Pinduoduo','PinPin'),('Weidian','WeiShop'),('JD.com','JX Mall'),('Poizon','Pozzo'),('Мой налог','Мои налоги'),('Uniqlo','Unimo')]:s=s.replace(a,b)

rep("Запасной способ без аккаунта: скопируй","Скопируй")
rx(r"Без аккаунта сохранение хранится только в этом браузере\. С аккаунтом.*?друзьям\.</p>","Сохранение хранится на этом устройстве.</p>")

# --- убираем разделы, которых здесь нет, и ставим игру на паузу, когда она свёрнута
end="""
// ================= ЯНДЕКС ИГРЫ =================
AG.tg='<svg viewBox="0 0 48 48"><path d="M8 10h32a4 4 0 014 4v17a4 4 0 01-4 4H23l-10 8v-8H8a4 4 0 01-4-4V14a4 4 0 014-4z" fill="#fff"/><path d="M13 19h22M13 26h14" stroke="#2aa0dc" stroke-width="3" stroke-linecap="round"/></svg>';APPS.tg.ig=AG.tg;APPS.tg.ib='#6a4be0';
delete APPS.friends;delete ARG.fake;
// писем автору без сервера не бывает: раздел убираем, отзывы приходят на страницу игры
delete APPS.sup;for(const g of HG){const i=g[1].indexOf('sup');if(i>=0)g[1].splice(i,1)}"""+("" if ORBITA else "delete TGV.mu;")+"""
APPS.duel={n:'Дуэли',d:'Кто заработает больше за три дня',ib:'linear-gradient(135deg,#e2452e,#5a1fb0)',ig:'<svg viewBox="0 0 48 48"><path d="M9 7l19 19-4 4L7 13V7zM39 7l-19 19 4 4 17-17V7z" fill="#fff"/><path d="M12 27l9 9-3 3-3-3-5 5-3-3 5-5-3-3zM36 27l-9 9 3 3 3-3 5 5 3-3-5-5 3-3z" fill="#ffd34d"/></svg>',c:'#c8321a',render:(v,p)=>v==='dueld'?duPage(p.id):v==='duelg'?duPlay():duList()};
HELP.duel={t:'Дуэли',b:['Три дня торговли: у обоих 10 000 ₽ и одинаковый рынок. Кто заработает больше, тот и победил.','Тренируйся с Валерой или сыграй и отправь свой код другу. Когда он сыграет, введи его код здесь.']};
{const old=openApp;openApp=function(a,v,p){if(a==='friends')a='duel';if(v==='mu'&&!TGV.mu)v='main';old(a,v,p)}}
document.addEventListener('contextmenu',e=>{if(!/^(INPUT|TEXTAREA)$/.test(e.target.tagName))e.preventDefault()});
"""
j=s.rindex('\nnetInit();\n})();')
s=s[:j]+end+s[j:]
if PLAY:
    # подарки в игре — просто картинки, к блокчейну отношения не имеют: у Google Play для NFT отдельные правила
    s=re.sub(r'(?<![\w$])NFT(?![\w$])','VIP',s)
    # монеты на игровой бирже — вымышленные
    for a,b in[("id:'BTC',n:'Bitcoin'","id:'KIR',n:'Кирпкоин'"),("id:'ETH',n:'Ethereum'","id:'SNK',n:'Сникеркоин'"),("id:'TON',n:'Toncoin'","id:'TAP',n:'Тапкоин'"),("id:'DOGE',n:'Dogecoin'","id:'GAV',n:'Гавкоин'"),("t:'5 TON',k:'coin',c:'TON'","t:'5 TAP',k:'coin',c:'TAP'"),("t:'0,001 BTC',k:'coin',c:'BTC'","t:'0,001 KIR',k:'coin',c:'KIR'")]:rep(a,b)
    s=s.replace('₿','К')
    # значок «Блогеров» — рупор: прежний слишком похож на Instagram
    rep('\nnetInit();\n})();','''\nAPPS.blog.ig='<svg viewBox="0 0 48 48"><path d="M8 19v10h7l16 9V10L15 19z" fill="#fff"/><path d="M36 18q5 6 0 12" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><path d="M14 31l3 9h5l-3-8z" fill="#fff"/></svg>';
netInit();\n})();''')
    left=re.findall(r"'(?:BTC|ETH|TON|DOGE)'|Bitcoin|Ethereum|Toncoin|Dogecoin",s)
    if left:raise SystemExit('Остались настоящие монеты: '+str(left))
    A=D+'/../android/app/src/main/assets';os.makedirs(A,exist_ok=True)
    open(A+'/index.html','w',encoding='utf-8').write(s)
    print('Готово: android/app/src/main/assets/index.html',len(s.encode())//1024,'КБ');sys.exit()
os.makedirs(D+'/out',exist_ok=True)
open(D+'/out/index.html','w',encoding='utf-8').write(s)
with zipfile.ZipFile(D+'/resale-yandex.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:z.write(D+'/out/index.html','index.html')
print('Готово:',os.path.getsize(D+'/resale-yandex.zip')//1024,'КБ')
