#!/usr/bin/env python3
"""Собирает версию «Рессейлинга» для Яндекс Игр из ../index.html → yandex/resale-yandex.zip
Отличия от сайта: SDK Яндекса, нет казино, МУ-Орбиты, чужих брендов, сервера, промокодов и секретных кодов."""
import re,os,zipfile,base64,urllib.request
D=os.path.dirname(os.path.abspath(__file__))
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
rx(r'<head>.*?<meta charset="utf-8">','<head><meta charset="utf-8">\n<script src="/sdk.js"></script>')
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

# --- без казино: фриспины становятся деньгами
rep("'casino','advent'","'advent'");rep("'crypto','friends','top'","'crypto','top'")
s=re.sub(r"\{t:'\d+ фриспин\w* в слотах',k:'spin',v:(\d+)\}",lambda m:"{t:'%s ₽',k:'money',v:%d}"%(f'{int(m[1])*300:,}'.replace(',',' '),int(m[1])*300),s)
s=re.sub(r"\{k:'spin',v:(\d+)\}",lambda m:"{k:'money',v:%d}"%(int(m[1])*300),s)
rep("return{k:'spin',v:{b:2,s:3,g:6,l:12}[t]}","return{k:'money',v:{b:600,s:900,g:1800,l:3600}[t]}")
rx(r"\n \{id:'big',n:'Фортуна'[^\n]*","")
rep("casino:5,","");rep("friends:2,","")
rep("function frTgRow(){if(!S)return'';","function frTgRow(){return'';")
rx(r"опт, аукцион, казино, ","опт, аукцион, ",0);rep("1688, аукцион, казино, ","1688, аукцион, ")
rep("Слил всё в казино","Слил всё на бракованную партию");rep("Я в казино опять слил…","Я опять взял партию без проверки…")
rep("Ты там не в казино играешь?","Ты там не прогуливаешь?")
rep("Осторожно: мошенники, казино","Осторожно: мошенники, невыгодные закупки")
rep("Главное — не отыгрываться в казино","Главное — не закупаться на эмоциях")
rep("не зайти в казино","не взять брак");rep("займов, кредитов и казино","займов и кредитов")
rx(r"\n \['casino',/[^\n]*","")
rx(r"const NEWS=\[.*?\];","const NEWS=['Добро пожаловать в «Рессейлинг»!'];")

# --- без МУ-Орбиты (капсулы, апгрейдер, множители)
rx(r'<button class="tap4 mu".*?</button>\n','')
rep('<button data-a="go" data-v="mu">🐮<span>МУ-Орбита</span></button>','')
rep(', найди NFT на маркете или выбей в МУ-Орбите',' или найди на маркете');rep("Подарки из МУ-Орбиты сначала выведи в профиль","Сначала купи подарок в магазине или на маркете")

# --- без чужих брендов
rep("const BRAND_SAFE=false;","const BRAND_SAFE=true;")
rx(r"const BRANDS=\[.*?\]\];","const BRANDS=[];")
rx(r"(?<=const BIT=`).*?(?=`)","")
rx(r"\n  B:\[\['Nike'.*?\]\],\n","\n  B:[['','']],\n")
rep('placeholder="Nike, худи, стоник, 卫衣…"','placeholder="Худи, кроссы, пуховик…"')
rep("tI('1688',17)","tI('ОПТ',17)");rep(">得物<",">P<");rep("tI('淘')","tI('T')");rep("tI('拼')","tI('PP',22)")
for a,b in[('淘宝','包裹'),('拼多多','快递'),('得物','货物'),('阿里巴巴','批发'),('京东','商店'),('微店','小店')]:s=s.replace(a,b)
s=s.replace('иконку 淘.','иконку T.').replace('拼单','团购')
s=s.replace("'拼'","'货'").replace('>拼<','>货<')
s=re.sub(r"(?<![\w.#|/-])1688(?![\w.|])|(?<![\w#])1688(?=\.\s)",'OptMall',s)
for a,b in[('Авито','Продамо'),('Телеграм','Телепорт'),('Taobao','TaoMall'),('Pinduoduo','PinPin'),('Weidian','WeiShop'),('JD.com','JX Mall'),('Poizon','Pozzo'),('Мой налог','Мои налоги'),('Uniqlo','Unimo')]:s=s.replace(a,b)

for a,b in[("Уведомления, монетки, казино","Уведомления, монетки, игры"),("Запасной способ без аккаунта: скопируй","Скопируй"),(" А в МУ-Орбите подарки выбивают, сплавляют и апгрейдят.","")]:rep(a,b)
rx(r"Без аккаунта сохранение хранится только в этом браузере\. С аккаунтом.*?друзьям\.</p>","Сохранение хранится на этом устройстве.</p>")
rep("VERN='4.0'","VERN='1.5'")

# --- убираем разделы, которых здесь нет, и ставим игру на паузу, когда она свёрнута
end="""
// ================= ЯНДЕКС ИГРЫ =================
AG.tg='<svg viewBox="0 0 48 48"><path d="M8 10h32a4 4 0 014 4v17a4 4 0 01-4 4H23l-10 8v-8H8a4 4 0 01-4-4V14a4 4 0 014-4z" fill="#fff"/><path d="M13 19h22M13 26h14" stroke="#2aa0dc" stroke-width="3" stroke-linecap="round"/></svg>';APPS.tg.ig=AG.tg;APPS.tg.ib='#6a4be0';
delete APPS.casino;delete APPS.friends;delete ARG.fake;
{const mu=TGV.mu;if(mu)delete TGV.mu}
{const old=openApp;openApp=function(a,v,p){if(a==='friends'||a==='casino')return;if(v==='mu')v='main';old(a,v,p)}}
document.addEventListener('contextmenu',e=>{if(!/^(INPUT|TEXTAREA)$/.test(e.target.tagName))e.preventDefault()});
"""
j=s.rindex('\nnetInit();\n})();')
s=s[:j]+end+s[j:]
os.makedirs(D+'/out',exist_ok=True)
open(D+'/out/index.html','w',encoding='utf-8').write(s)
with zipfile.ZipFile(D+'/resale-yandex.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:z.write(D+'/out/index.html','index.html')
print('Готово:',os.path.getsize(D+'/resale-yandex.zip')//1024,'КБ')
