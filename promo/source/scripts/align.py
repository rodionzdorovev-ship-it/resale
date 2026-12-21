import json, difflib, re
S = """А ты смог бы превратить 15 тысяч рублей в целый миллион?
Представь: ты начинаешь практически с нуля.
У тебя есть всего 15 тысяч рублей, банковская карта и одна цель — стать настоящим королём перепродаж.
Добро пожаловать в игру «Рессейлинг»!
Здесь ты становишься перекупщиком:
твой путь начинается в Китае, откуда товары отправляются в Москву,
а твоя задача — зарабатывать на их перепродаже через Авито.
Начинай свою карьеру, совершай первые сделки, развивай свой бизнес и постепенно увеличивай свой капитал.
Но получится ли у тебя добраться до миллиона?
Или ты потеряешь все деньги ещё в самом начале?
Всё зависит от твоих решений!
И самое интересное — ты можешь начать играть совершенно бесплатно.
Ссылка на скачивание уже находится в шапке профиля.
Заходи в «Рессейлинг» и докажи, что именно ты лучший перекупщик!"""
SPOKEN={'15':'пятнадцать','рессейлинг':'рисейлинг'}
def norm(w):
    w=w.lower().replace('ё','е')
    w=re.sub(r'[^а-я0-9]','',w)
    return SPOKEN.get(w,w)
words=[]  # (display, sentence_idx)
for si,line in enumerate(S.split('\n')):
    for tok in line.split():
        if tok=='—': words[-1]['disp']+=' —'; continue
        words.append({'disp':tok,'sent':si,'n':norm(tok)})
d=json.load(open('asr.json'))['giga']
achars=[];ats=[]
for t,s in zip(d['tokens'],d['ts']):
    if t.strip() and t not in ('<blk>',):
        achars.append(t.replace('ё','е')); ats.append(s)
A=''.join(achars)
B='';own=[]
for i,w in enumerate(words):
    B+=w['n']; own+=[i]*len(w['n'])
sm=difflib.SequenceMatcher(None,B,A,autojunk=False)
hits={}
for a,b,n in sm.get_matching_blocks():
    for k in range(n): hits.setdefault(own[a+k],[]).append(ats[b+k])
print('ratio',sm.ratio())
sil=[(3.58,4.01),(4.49,4.77),(6.55,6.88),(9.12,9.32),(11.37,11.60),(13.89,14.26),(16.41,16.72),(18.70,18.98),(22.53,22.80),(26.00,26.38),(32.69,33.04),(35.32,35.57),(38.01,38.33),(40.28,40.64),(41.73,41.94),(44.34,44.63),(47.42,47.68),(50.11,50.26),(51.62,51.84)]
for i,w in enumerate(words):
    h=hits.get(i)
    if not h: print('MISSING',w); continue
    w['start']=round(min(h)-0.06,3); w['lastc']=max(h)
for i,w in enumerate(words):
    nxt=words[i+1]['start'] if i+1<len(words) else 51.7
    end=min(nxt, w['lastc']+0.22)
    for s0,s1 in sil:
        if w['lastc']<s0<end+0.3: end=min(max(end,s0),nxt) if s0<nxt else end
    w['end']=round(end,3)
for w in words: print(f"{w['start']:6.2f}-{w['end']:6.2f} s{w['sent']} {w['disp']}")
json.dump(words,open('words.json','w'),ensure_ascii=False,indent=0)
