/**
 * СЕРВЕР ИГРЫ «РЕССЕЙЛИНГ»
 * Аккаунты с настоящим кодом на почту, сохранение в облаке, друзья, сообщения, переводы, промокоды,
 * подарки, события автора, бонус за приглашённого друга и общий топ игроков.
 *
 * Как включить — в файле «СЕРВЕР.md» рядом с игрой. Коротко:
 *   1. script.google.com → Новый проект → вставить этот файл целиком → сохранить
 *   2. выбрать функцию setup → «Выполнить» → разрешить доступ
 *   3. Начать развертывание → Веб-приложение → «От моего имени», доступ «Все» → скопировать ссылку
 *   4. ссылку вписать в server.json
 */

// Почта автора игры: у этого аккаунта в игре появится панель «Разработчик».
// Пусто — автором считается тот, кому принадлежит этот скрипт.
const ADMIN_EMAIL = '';

// Номер этого кода. Если в игре нужен номер больше, панель «Разработчик» покажет автору, как обновить сервер.
const VER = 3;

const LIM = {
  codeWait: 60,        // секунд между письмами на одну почту
  codeHour: 5,         // писем в час на одну почту
  codeMin: 15,         // сколько минут живёт код
  codeTry: 5,          // попыток ввести код
  loginTry: 10,        // неверных паролей за 15 минут
  txMax: 10000,        // самый большой перевод другу
  txMin: 100,
  txLvl: 3,            // с какого уровня можно переводить деньги
  rxDay: 3,            // сколько переводов в сутки можно получить
  friends: 50,
  inbox: 100,          // сообщений ждут, пока игрок не зайдёт
  refMe: 1500,         // тебе за друга
  refHim: 1000,        // другу за регистрацию по приглашению
  refDay: 5,
  refAll: 30
};
const DAY = 864e5;

// ---------------------------------------------------------------- первый запуск
function setup() {
  const P = PropertiesService.getScriptProperties();
  let id = P.getProperty('DB');
  if (!id) {
    id = SpreadsheetApp.create('Рессейлинг — база игроков (не удалять)').getId();
    P.setProperty('DB', id);
  }
  for (const n in TAB) tab(n);
  const me = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail({ to: me, name: 'Рессейлинг', subject: 'Сервер «Рессейлинг» готов', body: 'База создана, письма отправляются. Осталось нажать «Начать развертывание» и вписать ссылку в server.json.' });
  console.log('Готово! Письмо-проверка отправлено на ' + me);
}

// база создаётся сама при первом обращении, вручную запускать setup не нужно
function autoSetup() {
  const P = PropertiesService.getScriptProperties();
  if (P.getProperty('DB')) return;
  const L = LockService.getScriptLock();
  if (!L.tryLock(20000)) return;
  try { if (!P.getProperty('DB')) setup(); } finally { L.releaseLock(); }
}

function doGet() {
  try { autoSetup(); ss().getName(); MailApp.getRemainingDailyQuota(); }
  catch (x) {
    const why = x && x.api ? x.api.e : String(x && x.message || x);
    let btn = '';
    try {
      const u = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL).getAuthorizationUrl();
      if (u) btn = '<p><a href="' + u + '" target="_blank" style="display:inline-block;padding:18px 26px;background:#cd2b1f;color:#fff;border-radius:14px;font:bold 20px sans-serif;text-decoration:none">Выдать разрешения</a></p><p style="font:18px sans-serif">На странице Google отметь «Выбрать все».</p>';
    } catch (y) { console.error(y); }
    return HtmlService.createHtmlOutput('<meta charset="utf-8">' + btn + '<p style="font:18px sans-serif">Ошибка сервера: ' + why.replace(/[<>&]/g, ' ') + '</p>')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return HtmlService.createHtmlOutput('<meta charset="utf-8"><p style="font:18px sans-serif">Сервер «Рессейлинг» работает ✓</p>');
}

function doPost(e) {
  let r;
  try {
    autoSetup();
    const q = JSON.parse(e.postData.contents);
    const f = Object.prototype.hasOwnProperty.call(API, q.a) ? API[q.a] : null;
    r = f ? f(q) : err('no_action');
  } catch (x) {
    if (x && x.api) r = x.api;
    else { console.error(x && x.stack || x); r = err('srv'); }
  }
  if (r.ok == null) r.ok = 1;
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------- база: обычная Google-таблица
// Строки никогда не сдвигаются, поэтому номер строки можно помнить в кэше.
// Перед каждым значением стоит метка (p_, e_, n_ …): так таблица не примет текст за число или формулу.
const TAB = { players: 4, saves: 12, inbox: 2, codes: 3, tcodes: 2, docs: 2, support: 2 };
const CH = 45000;            // в одну ячейку помещается до 50 000 знаков
let _ss = null; const _tb = {};
const cache = () => CacheService.getScriptCache();
function ss() {
  if (_ss) return _ss;
  let id = cache().get('db');
  if (!id) { id = PropertiesService.getScriptProperties().getProperty('DB'); if (!id) throw { api: err('no_setup') }; cache().put('db', id, 21600); }
  return _ss = SpreadsheetApp.openById(id);
}
function tab(n) {
  if (_tb[n]) return _tb[n];
  let s = ss().getSheetByName(n);
  if (!s) { s = ss().insertSheet(n); s.getRange(1, 1, 1, 1).setValue('# ' + n); }
  return _tb[n] = s;
}
function rowOf(n, key, col) {
  col = col || 1; const s = tab(n), ck = 'rw|' + n + '|' + col + '|' + key, c = +cache().get(ck);
  const last = s.getLastRow(); if (last < 2) return 0;
  if (c > 1 && c <= last && String(s.getRange(c, col, 1, 1).getValues()[0][0]) === key) return c;
  const v = s.getRange(2, col, last - 1, 1).getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]) === key) { cache().put(ck, String(i + 2), 21600); return i + 2; }
  return 0;
}
function readRow(n, row) { return tab(n).getRange(row, 1, 1, TAB[n]).getValues()[0].map(String); }
function writeRow(n, key, vals) {
  const s = tab(n), full = [key].concat(vals); while (full.length < TAB[n]) full.push('');
  const r = rowOf(n, key) || rowOf(n, 'free') || Math.max(2, s.getLastRow() + 1);
  if (r > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), 500);   // в новой таблице всего 1000 строк
  s.getRange(r, 1, 1, full.length).setValues([full]); return r;
}
function freeRow(n, row) { const v = ['free']; while (v.length < TAB[n]) v.push(''); tab(n).getRange(row, 1, 1, TAB[n]).setValues([v]); }
function locked(f) {
  const L = LockService.getScriptLock(); if (!L.tryLock(20000)) throw { api: err('busy') };
  try { const r = f(); SpreadsheetApp.flush(); return r; } finally { L.releaseLock(); }
}

// ---------------------------------------------------------------- мелочи
function err(e, x) { return Object.assign({ ok: 0, e: e }, x || {}); }
function fail(e, x) { throw { api: err(e, x) }; }
function sha(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
const rnd = () => sha(Utilities.getUuid() + Utilities.getUuid() + Date.now());
const int = (v, a, b) => { v = Math.round(+v); return v >= a && v <= b ? v : null; };
const num = (v, max) => Math.max(0, Math.min(max, Math.round(+v || 0)));
function hit(k, max, sec) { const C = cache(), n = +C.get('h|' + k) || 0; if (n >= max) return false; C.put('h|' + k, String(n + 1), sec); return true; }
const mday = t => Utilities.formatDate(new Date(t || Date.now()), 'Europe/Moscow', 'yyyy-MM-dd');
const admin = () => { let a = cache().get('adm'); if (!a) { a = (ADMIN_EMAIL || Session.getEffectiveUser().getEmail() || '-@-').trim().toLowerCase(); cache().put('adm', a, 21600); } return a; };
const isOwn = p => mailKey(p.e) === mailKey(admin());

function mailOf(v) { v = String(v || '').trim().toLowerCase(); return v.length <= 80 && /^[a-z0-9][a-z0-9._%+\-]*@[a-z0-9.\-]+\.[a-z]{2,}$/.test(v) ? v : ''; }
// имя+1@gmail.com и и.м.я@gmail.com — один и тот же ящик: второй аккаунт на него не завести
function mailKey(e) { let [a, b] = e.split('@'); a = a.split('+')[0]; if (b === 'googlemail.com') b = 'gmail.com'; if (b === 'gmail.com') a = a.replace(/\./g, ''); if (b === 'ya.ru' || b === 'yandex.com') b = 'yandex.ru'; return a + '@' + b; }
function nickOf(v) { v = String(v || '').trim().replace(/\s+/g, ' '); return v.length >= 3 && v.length <= 16 && /^[A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9_ .\-]*$/.test(v) ? v : ''; }
// «Босс» русскими и «Бocc» с английскими буквами — один и тот же ник: чужим именем не назваться
function nickKey(n) { const M = { a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у', 'ё': 'е' }; return 'n_' + n.toLowerCase().replace(/[a-zё]/g, c => M[c] || c).replace(/[ ._\-]/g, ''); }
const BAD = /ху[йеяюи]|пизд|пидо|педик|[её]бан|[её]бал|уеб|бляд|нигг|гитлер|наркот/;
const RES = ['админ', 'администратор', 'разработчик', 'поддержка', 'модератор', 'рессейлинг', 'авито', 'admin', 'support', 'moderator'].map(nickKey);
const passOf = v => /^[0-9a-f]{64}$/.test(String(v || '')) ? String(v) : fail('bad');
const passHash = (salt, p) => sha(salt + '|' + p);

// ---------------------------------------------------------------- игроки
const FCA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
function plById(id, fresh) {
  if (!/^[0-9A-Z]{6}$/.test(String(id || ''))) return null;
  if (!fresh) { const c = cache().get('pl|' + id); if (c) return JSON.parse(c); }
  const r = rowOf('players', 'p_' + id); if (!r) return null;
  const p = JSON.parse(readRow('players', r)[3]); plCache(p); return p;
}
function plCache(p) { try { cache().put('pl|' + p.id, JSON.stringify(p), 21600); } catch (x) { cache().remove('pl|' + p.id); } }
function plSave(p) { writeRow('players', 'p_' + p.id, ['e_' + mailKey(p.e), nickKey(p.n), JSON.stringify(p)]); plCache(p); }
function plByCol(col, key) { const r = rowOf('players', key, col); return r ? JSON.parse(readRow('players', r)[3]) : null; }
const plByMail = e => plByCol(2, 'e_' + mailKey(e));
const plByNick = n => plByCol(3, nickKey(n));
function nickBusy(n, mail) {
  const k = nickKey(n); if (k.length < 4 || RES.includes(k)) return 'nick_used'; if (BAD.test(k)) return 'nick_bad';
  if (rowOf('players', k, 3)) return 'nick_used';
  const r = rowOf('codes', k, 2);           // ник держим за тем, кто сейчас вводит код из письма
  if (r) { const v = readRow('codes', r), j = v[2] ? JSON.parse(v[2]) : {}; if (j.k === 'reg' && j.x > Date.now() && !(mail && v[0] === 'e_' + mailKey(mail))) return 'nick_used'; }
  return '';
}
function auth(q, fresh) {
  const p = plById(q.u, fresh), h = sha(String(q.t || '')); if (!p || !p.tk.some(x => x.h === h)) fail('auth'); return p;
}
function session(p) {
  const t = rnd() + rnd().slice(0, 16); p.tk = [{ h: sha(t), at: Date.now() }].concat(p.tk || []).slice(0, 6); p.seen = Date.now(); plSave(p);
  return { t: t, id: p.id, n: p.n, e: p.e, own: isOwn(p) ? 1 : 0 };
}

// ---------------------------------------------------------------- письма с кодом
function sendCode(mail, kind, data, nk) {
  const mk = mailKey(mail);
  if (cache().get('mw|' + mk)) fail('wait', { s: LIM.codeWait });
  if (!hit('mh|' + mk, LIM.codeHour, 3600)) fail('mail_many');
  if (MailApp.getRemainingDailyQuota() < 1) fail('mail_day');
  const code = String(parseInt(rnd().slice(0, 10), 16) % 900000 + 100000);
  locked(() => writeRow('codes', 'e_' + mk, [nk || '', JSON.stringify(Object.assign({ k: kind, h: sha(mk + '|' + code), x: Date.now() + LIM.codeMin * 6e4, n: 0 }, data))]));
  const what = kind === 'reg' ? 'Подтверди почту' : 'Новый пароль';
  try {
    MailApp.sendEmail({
      to: mail, name: 'Рессейлинг', subject: 'Код ' + code + ' — Рессейлинг',
      body: what + ' в игре «Рессейлинг».\n\nКод: ' + code + '\n\nОн действует ' + LIM.codeMin + ' минут. Если это не ты — просто не отвечай на письмо.',
      htmlBody: '<div style="font-family:Arial,sans-serif;max-width:420px;margin:0 auto;padding:24px;background:#fff6e4;border-radius:16px"><h2 style="margin:0 0 8px;color:#16161a">Рессейлинг</h2><p style="margin:0 0 16px;font-size:16px">' + what + ' — введи этот код в игре:</p><p style="font-size:36px;font-weight:bold;letter-spacing:8px;margin:0 0 16px;color:#d6331f">' + code + '</p><p style="font-size:13px;color:#666">Код действует ' + LIM.codeMin + ' минут. Если это не ты — просто удали письмо.</p></div>'
    });
  } catch (x) { console.error(x); fail('mail_fail'); }
  cache().put('mw|' + mk, '1', LIM.codeWait);
}
// возвращает данные заявки или выбрасывает ошибку; f выполняется под замком, код после успеха больше не годится
function useCode(mail, kind, code, f) {
  return locked(() => {
    const mk = mailKey(mail), r = rowOf('codes', 'e_' + mk); if (!r) fail('code_old');
    const v = readRow('codes', r), j = v[2] ? JSON.parse(v[2]) : {};
    if (j.k !== kind || j.x < Date.now()) fail('code_old');
    if (j.n >= LIM.codeTry) fail('code_many');
    if (j.h !== sha(mk + '|' + String(code || '').replace(/\D/g, ''))) {
      j.n++; tab('codes').getRange(r, 3, 1, 1).setValues([[JSON.stringify(j)]]); SpreadsheetApp.flush(); fail('code_bad', { left: LIM.codeTry - j.n });
    }
    const out = f(j); freeRow('codes', r); return out;
  });
}

// ---------------------------------------------------------------- сохранения
function saveRead(id) {
  const r = rowOf('saves', 's_' + id); if (!r) return null;
  const v = readRow('saves', r), m = JSON.parse(v[1]); m.d = v.slice(2).map(x => x.slice(1)).join(''); return m;
}
function saveMeta(id) { const r = rowOf('saves', 's_' + id); return r ? JSON.parse(String(tab('saves').getRange(r, 2, 1, 1).getValues()[0][0])) : null; }

// ---------------------------------------------------------------- входящие: сообщения, переводы, подарки за друзей
function inbox(id, fresh) {
  if (!fresh) { const c = cache().get('in|' + id); if (c) return JSON.parse(c); }
  const r = rowOf('inbox', 'i_' + id), L = r ? JSON.parse(readRow('inbox', r)[1] || '[]') : [];
  inCache(id, L); return L;
}
function inCache(id, L) { try { cache().put('in|' + id, JSON.stringify(L), 21600); } catch (x) { cache().remove('in|' + id); } }
function inSave(id, L) { writeRow('inbox', 'i_' + id, [JSON.stringify(L)]); inCache(id, L); }
// деньги важнее болтовни: если места нет, вытесняем самые старые сообщения
function inPush(id, m) {
  const L = inbox(id, true).filter(x => x.k !== 'm' || x.at > Date.now() - 30 * DAY); if (L.some(x => x.i === m.i)) return;
  L.push(m); while (L.length > LIM.inbox) { const k = L.findIndex(x => x.k === 'm'); if (k < 0) break; L.splice(k, 1); } inSave(id, L);
}

// ---------------------------------------------------------------- то, что публикует автор: события, промокоды, подарки
function docs(fresh) {
  if (!fresh) { const c = cache().get('docs'); if (c) return JSON.parse(c); }
  const D = { v: String(Date.now()), live: {}, promos: [], gifts: [] }, s = tab('docs'), last = s.getLastRow();
  if (last > 1) for (const r of s.getRange(2, 1, last - 1, 2).getValues()) {
    const m = String(r[0]).match(/^d_(live|promos|gifts)\/(.+)$/); if (!m) continue; const v = JSON.parse(r[1]);
    if (m[1] === 'live') D.live[m[2]] = v; else D[m[1]].push(Object.assign(v, { id: m[2] }));
  }
  try { cache().put('docs', JSON.stringify(D), 21600); } catch (x) { cache().remove('docs'); }
  return D;
}
function docsFor(p, lv) {
  const D = docs(); if (String(lv || '') === D.v + (p && isOwn(p) ? '*' : '')) return {};
  const own = p && isOwn(p), k = p ? nickKey(p.n) : '';
  return { lv: D.v + (own ? '*' : ''), live: D.live, promos: own ? D.promos : [], gifts: own ? D.gifts : D.gifts.filter(g => g.to === '*' || (p && nickKey(String(g.to)) === k)) };
}

// ---------------------------------------------------------------- переводы: общие правила
function txCheck(p, s) {
  if (int(s, LIM.txMin, LIM.txMax) == null) fail('tx_sum', { max: LIM.txMax });
  if ((p.l || 1) < LIM.txLvl) fail('tx_lvl', { l: LIM.txLvl });
  const w = (p.tx || 0) + DAY - Date.now(); if (w > 0) fail('tx_day', { ms: w });
}
const rxLeft = p => LIM.rxDay - (p.rd === mday() ? p.rn || 0 : 0);
function rxAdd(p) { if (p.rd !== mday()) { p.rd = mday(); p.rn = 0; } p.rn++; }

function pub(p, q) { if (q.p) { p.l = num(q.p.l, 60) || 1; p.c = num(q.p.c, 1e11); } return p; }
function friendsOf(p) {
  const F = p.fr || {}, ids = Object.keys(F), C = cache(), on = ids.length ? C.getAll(ids.map(x => 'on|' + x)) : {}, r = { fr: [], rq: [], sn: [] };
  for (const id of ids) {
    const x = plById(id); if (!x) continue; const o = on['on|' + id] ? JSON.parse(on['on|' + id]) : null;
    if (F[id] === 'ok') r.fr.push({ c: id, n: x.n, b: x.ban ? 1 : 0, on: o ? 1 : 0, l: o ? o.l : x.l || 1, cap: o ? o.c : x.c || 0, ts: o ? Date.now() : x.seen || 0 });
    else (F[id] === 'in' ? r.rq : r.sn).push({ c: id, n: x.n, l: x.l || 1 });
  }
  return r;
}
function link(a, b, st) { a.fr = a.fr || {}; b.fr = b.fr || {}; if (st) { a.fr[b.id] = 'ok'; b.fr[a.id] = 'ok'; } else { delete a.fr[b.id]; delete b.fr[a.id]; } }

// ================================================================ команды игры
const API = {
  ping: () => ({ v: VER }),

  // свободен ли ник
  nick(q) { const n = nickOf(q.n); if (!n) return err('nick_form'); const b = nickBusy(n, mailOf(q.e)); return b ? err(b) : {}; },

  // регистрация: 1) письмо с кодом
  reg1(q) {
    const e = mailOf(q.e), n = nickOf(q.n), p = passOf(q.p); if (!e) fail('mail_form'); if (!/@(gmail|googlemail)\.com$/.test(e)) fail('mail_gm'); if (!n) fail('nick_form');
    if (plByMail(e)) fail('mail_used'); const b = nickBusy(n, e); if (b) fail(b);
    const salt = rnd().slice(0, 32);
    sendCode(e, 'reg', { nick: n, s: salt, p: passHash(salt, p), ref: String(q.ref || '').toUpperCase().slice(0, 6) }, nickKey(n)); return { s: LIM.codeWait };
  },
  // 2) код из письма → аккаунт
  reg2(q) {
    const e = mailOf(q.e); if (!e) fail('mail_form');
    return useCode(e, 'reg', q.c, j => {
      if (plByMail(e)) fail('mail_used'); const b = nickBusy(j.nick, e); if (b) fail(b);
      let id; do { id = ''; const h = rnd(); for (let i = 0; i < 6; i++) id += FCA[parseInt(h.slice(i * 2, i * 2 + 2), 16) % 32]; } while (rowOf('players', 'p_' + id));
      const p = { id: id, e: e, n: j.nick, s: j.s, p: j.p, tk: [], at: Date.now(), l: 1, c: 15000, fr: {}, pr: {} }, r = {};
      const R = j.ref ? plById(j.ref, true) : null;
      if (R && R.id !== id) {
        if (R.fd !== mday()) { R.fd = mday(); R.fn = 0; }
        link(p, R, 1); r.ref = { n: R.n, s: LIM.refHim }; p.by = R.id;
        if (R.fn < LIM.refDay && (R.fa || 0) < LIM.refAll) { R.fn++; R.fa = (R.fa || 0) + 1; inPush(R.id, { i: 'r' + id, k: 'r', f: id, n: p.n, s: LIM.refMe, at: Date.now() }); }
        plSave(R);
      }
      return Object.assign(session(p), r);
    });
  },

  login(q) {
    const e = mailOf(q.e), pw = passOf(q.p); if (!e) fail('mail_form');
    if ((+cache().get('h|lg|' + e) || 0) >= LIM.loginTry) fail('login_many');
    const p = plByMail(e); if (!p || p.p !== passHash(p.s, pw)) { hit('lg|' + e, 99, 900); fail('login_bad'); }
    const r = locked(() => session(plById(p.id, true))); r.sv = saveRead(p.id); return r;
  },
  out(q) { const h = sha(String(q.t || '')); locked(() => { const p = auth(q, true); p.tk = p.tk.filter(x => x.h !== h); plSave(p); }); return {}; },

  // забыли пароль: письмо приходит, только если такой аккаунт есть; ответ одинаковый
  rst1(q) { const e = mailOf(q.e); if (!e) fail('mail_form'); if (plByMail(e)) sendCode(e, 'rst', {}); return { s: LIM.codeWait }; },
  rst2(q) {
    const e = mailOf(q.e), pw = passOf(q.p); if (!e) fail('mail_form');
    const r = useCode(e, 'rst', q.c, () => { const p = plByMail(e); if (!p) fail('code_old'); p.s = rnd().slice(0, 32); p.p = passHash(p.s, pw); p.tk = []; return session(p); });
    r.sv = saveRead(r.id); return r;
  },

  renick(q) {
    const n = nickOf(q.n); if (!n) fail('nick_form');
    return locked(() => {
      const p = auth(q, true); if (nickKey(n) !== nickKey(p.n)) { const b = nickBusy(n, p.e); if (b) fail(b); if (p.nt > Date.now() - DAY) fail('nick_day'); p.nt = Date.now(); }
      p.n = n; plSave(p); return { n: n };
    });
  },
  del(q) {
    const pw = passOf(q.p);
    return locked(() => {
      const p = auth(q, true); if (p.p !== passHash(p.s, pw)) fail('login_bad');
      for (const id in p.fr || {}) { const x = plById(id, true); if (x) { delete x.fr[p.id]; plSave(x); } }
      for (const [t, k] of [['players', 'p_'], ['saves', 's_'], ['inbox', 'i_']]) { const r = rowOf(t, k + p.id); if (r) freeRow(t, r); }
      for (const m of supAll()) if (m.u === p.id) { const id = m.id; delete m.id; m.u = ''; m.n = 'удалённый игрок'; writeRow('support', id, [JSON.stringify(m)]); }
      cache().removeAll(['pl|' + p.id, 'in|' + p.id, 'on|' + p.id]); return {};
    });
  },

  // облачное сохранение. r — номер версии, от которой играл телефон: если в облаке новее, спросим игрока
  save(q) {
    const d = String(q.d || ''); if (d.length > CH * 10 || !/^RS[ZJ]1:[A-Za-z0-9+\/=]+$/.test(d)) fail('bad');
    return locked(() => {
      const p = pub(auth(q, true), q), m = saveMeta(p.id), rev = m ? m.rev : 0, dv = String(q.dv || '').slice(0, 40);
      // если в прошлый раз сохраняло это же устройство, его игра самая новая, даже когда прошлый ответ до него не дошёл
      if (!q.f && rev !== (+q.r || 0) && !(m && dv && m.dv === dv)) return { cf: m };
      const parts = []; for (let i = 0; i < d.length; i += CH) parts.push('.' + d.slice(i, i + CH));
      const M = { rev: rev + 1, at: Date.now(), l: p.l, c: p.c, dv: dv }; writeRow('saves', 's_' + p.id, [JSON.stringify(M)].concat(parts)); p.seen = Date.now(); plSave(p); return { rev: M.rev, at: M.at };
    });
  },
  load(q) { const p = auth(q); return { sv: saveRead(p.id) }; },

  // обмен: забрать входящее, отдать исходящее, узнать, кто в сети
  sync(q) {
    let p = auth(q); const res = {}, ack = Array.isArray(q.ack) ? q.ack.slice(0, 120).map(String) : [], out = Array.isArray(q.out) ? q.out.slice(0, 10) : [];
    if (ack.length && inbox(p.id).some(x => ack.includes(x.i))) locked(() => inSave(p.id, inbox(p.id, true).filter(x => !ack.includes(x.i))));
    if (out.length) locked(() => { p = pub(auth(q, true), q); for (const m of out) { const i = String(m && m.i || ''); if (!/^[\w-]{4,40}$/.test(i)) continue; try { send(p, m, i); res[i] = 'ok'; } catch (x) { if (!x || !x.api) throw x; res[i] = x.api; } } });
    pub(p, q); cache().put('on|' + p.id, JSON.stringify({ l: p.l, c: p.c }), 100);
    return Object.assign({ inb: inbox(p.id), res: res, own: isOwn(p) ? 1 : 0, n: p.n, tx: p.tx || 0, ref: p.fa || 0 }, isOwn(p) ? { su: supNew() } : {}, friendsOf(p), docsFor(p, q.lv));
  },
  live(q) { return docsFor(null, q.lv); },

  // друзья: заявка по коду или нику → другой игрок принимает
  fadd(q) {
    const w = String(q.w || '').trim(); if (!hit('fa|' + q.u, 20, 3600)) { auth(q); fail('many'); }
    return locked(() => {
      const p = auth(q, true), c = w.toUpperCase(), byNick = nickOf(w) && plByNick(nickOf(w)), t = (/^[2-9A-HJ-NP-Z]{6}$/.test(c) && plById(c, true)) || (byNick && plById(byNick.id, true));
      if (!t) fail('no_player'); if (t.id === p.id) fail('self'); p.fr = p.fr || {}; t.fr = t.fr || {}; if (p.fr[t.id] === 'ok') fail('already');
      if (Object.keys(p.fr).length >= LIM.friends) fail('fr_full'); if (Object.keys(t.fr).length >= LIM.friends) fail('fr_full2');
      const both = p.fr[t.id] === 'in'; if (both) link(p, t, 1); else { p.fr[t.id] = 'out'; t.fr[p.id] = 'in'; }
      plSave(p); plSave(t); return Object.assign({ n: t.n, both: both ? 1 : 0 }, friendsOf(p));
    });
  },
  fans(q) { return locked(() => { const p = auth(q, true), t = plById(q.c, true); if (t && p.fr && p.fr[t.id] === 'in') { link(p, t, q.y ? 1 : 0); plSave(p); plSave(t); } return friendsOf(p); }); },
  fdel(q) { return locked(() => { const p = auth(q, true), t = plById(q.c, true); if (p.fr) delete p.fr[String(q.c)]; if (t) { link(p, t, 0); plSave(t); } plSave(p); return friendsOf(p); }); },

  // перевод по коду: код одноразовый, хранится на сервере
  tmk(q) {
    const i = String(q.i || ''); if (!/^[\w-]{4,40}$/.test(i)) fail('bad');
    return locked(() => {
      const p = pub(auth(q, true), q); if (p.lt && p.lt.i === i) return { c: p.lt.c, tx: p.tx }; txCheck(p, q.s);
      const h = rnd(); let c = ''; for (let k = 0; k < 8; k++) c += FCA[parseInt(h.slice(k * 2, k * 2 + 2), 16) % 32]; c = 'RS-' + c.slice(0, 4) + '-' + c.slice(4);
      writeRow('tcodes', 't_' + c, [JSON.stringify({ s: Math.round(q.s), by: p.id, at: Date.now() })]); p.tx = Date.now(); p.lt = { i: i, c: c }; plSave(p); return { c: c, tx: p.tx };
    });
  },
  trd(q) {
    const c = String(q.c || '').toUpperCase().replace(/\s/g, ''); if (!hit('tr|' + q.u, 15, 3600)) { auth(q); fail('many'); }
    return locked(() => {
      const p = auth(q, true), r = /^RS-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(c) ? rowOf('tcodes', 't_' + c) : 0; if (!r) fail('tc_bad'); const j = JSON.parse(readRow('tcodes', r)[1]);
      if (j.by === p.id) fail('tc_own'); if (j.to && !(j.to === p.id && j.i === q.i)) fail('tc_used');
      if (!j.to) { if (rxLeft(p) < 1) fail('rx_day', { n: LIM.rxDay }); j.to = p.id; j.i = String(q.i || ''); j.ta = Date.now(); writeRow('tcodes', 't_' + c, [JSON.stringify(j)]); rxAdd(p); plSave(p); }
      const b = plById(j.by); return { s: j.s, n: b ? b.n : 'друг' };
    });
  },

  // промокод: с аккаунтом — один раз на аккаунт, без аккаунта — помнит само устройство
  promo(q) {
    const c = String(q.c || '').trim().toUpperCase(); if (!hit('pm|' + (q.u || 'g'), q.u ? 20 : 300, 3600)) fail('many');
    const P = docs().promos.find(x => String(x.id).toUpperCase() === c); if (!P) fail('pr_bad'); if (P.until && Date.now() > +P.until) fail('pr_old');
    const r = { sum: num(P.sum, 1e8), it: P.it || '', note: String(P.note || '').slice(0, 120) }; if (!q.u) return r;
    return locked(() => { const p = auth(q, true); p.pr = p.pr || {}; if (p.pr[c] && p.pr[c] !== q.i) fail('pr_used'); p.pr[c] = String(q.i || '1').slice(0, 40); plSave(p); return r; });
  },

  // топ настоящих игроков
  top(q) {
    let c = cache().get('top'), L;
    if (c) L = JSON.parse(c); else {
      const s = tab('players'), last = s.getLastRow(), now = Date.now(); L = [];
      if (last > 1) for (const r of s.getRange(2, 4, last - 1, 1).getValues()) { if (!r[0]) continue; const p = JSON.parse(r[0]); if (!p.ban && (p.seen || 0) > now - 30 * DAY) L.push([p.n, p.l || 1, p.c || 0]); }
      L.sort((a, b) => b[2] - a[2]); L = { t: L.slice(0, 50), c: L.map(x => x[2]).slice(0, 5000) }; try { cache().put('top', JSON.stringify(L), 180); } catch (x) {}
    }
    const p = q.u ? plById(q.u) : null, cap = p ? (q.p ? num(q.p.c, 1e11) : p.c || 0) : 0;
    return { t: L.t, all: L.c.length, me: p && !p.ban ? L.c.filter(x => x > cap).length + 1 : 0 };
  },

  // панель «Разработчик»
  dset(q) {
    const p = auth(q); if (!isOwn(p)) fail('auth'); const k = String(q.n) + '/' + String(q.id), v = JSON.stringify(q.v || {}); if (!/^(live|promos|gifts)\/[\w-]{1,40}$/.test(k) || v.length > 6000) fail('bad');
    locked(() => { writeRow('docs', 'd_' + k, [v]); docs(true); }); return {};
  },
  ddel(q) { const p = auth(q); if (!isOwn(p)) fail('auth'); locked(() => { const r = rowOf('docs', 'd_' + q.n + '/' + q.id); if (r) freeRow('docs', r); docs(true); }); return {}; },
  devs(q) {
    const p = auth(q); if (!isOwn(p)) fail('auth'); const s = tab('players'), last = s.getLastRow(), L = [], C = cache(); let all = 0, d1 = 0;
    if (last > 1) { const P = s.getRange(2, 4, last - 1, 1).getValues().filter(r => r[0]).map(r => JSON.parse(r[0])); all = P.length;
      P.sort((a, b) => (b.seen || 0) - (a.seen || 0)); d1 = P.filter(x => x.seen > Date.now() - DAY).length; const T = P.slice(0, 60), on = T.length ? C.getAll(T.map(x => 'on|' + x.id)) : {};
      for (const x of T) L.push({ id: x.id, b: x.ban ? 1 : 0, n: x.n, l: x.l || 1, c: x.c || 0, on: on['on|' + x.id] ? 1 : 0, s: x.seen || 0 }); }
    return { L: L, all: all, d1: d1, mail: MailApp.getRemainingDailyQuota() };
  },

  // бан: игрок пропадает из всех рейтингов
  ban(q) {
    return locked(() => {
      const p = auth(q, true); if (!isOwn(p)) fail('auth');
      let t = q.c ? plById(String(q.c), true) : null; if (!t && q.n) { const x = plByNick(String(q.n).trim()); t = x && plById(x.id, true); }
      if (!t) fail('no_player'); if (isOwn(t)) fail('self'); t.ban = q.y ? 1 : 0; plSave(t); cache().remove('top'); return { n: t.n };
    });
  },

  // поддержка: любое письмо игрока, и с аккаунтом, и без. Приходит в панель «Разработчик» и на почту автора
  sup(q) {
    const x = String(q.x || '').trim().slice(0, 1000); if (x.length < 2) fail('bad');
    let p = null; if (q.u) try { p = auth(q); } catch (e) { if (!e || !e.api) throw e; }      // вход устарел: письмо всё равно берём
    const tag = v => /^[\w-]{4,40}$/.test(String(v || '')) ? String(v) : '', one = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
    const i = tag(q.i), who = p ? p.id : 'g' + tag(q.g), was = i && cache().get('spi|' + who + i);
    if (was) return { id: was };                                                               // ответ потерялся по дороге, телефон прислал то же письмо ещё раз
    if (!hit('sp|' + who, 10, 3600) || (!p && !hit('sp|guests', 150, 3600))) fail('many');
    const id = 'm_' + Date.now().toString(36) + rnd().slice(0, 12), m = {
      k: ['bug', 'idea', 'ask', 'abuse'].includes(q.k) ? q.k : 'bug', x: x, u: p ? p.id : '', n: p ? p.n : ('гость ' + one(q.n, 16)).trim(), at: Date.now(), st: '',
      ver: one(q.ver, 8), l: num(q.l, 60), dv: one(q.dv, 120), er: one(q.er, 600)
    };
    locked(() => writeRow('support', id, [JSON.stringify(m)])); if (i) cache().put('spi|' + who + i, id, 21600);
    cache().remove('sp|new'); try { supMail(m); } catch (e) { console.error(e); }
    return { id: id };
  },
  // игрок спрашивает, ответил ли автор: у гостей нет входящих, поэтому ответ ищем по номеру письма
  supa(q) {
    if (!hit('sa|' + String(q.g || q.u || '-').slice(0, 40), 40, 3600)) fail('many'); const A = {};
    for (const id of (Array.isArray(q.L) ? q.L : []).slice(0, 12).map(String)) {
      const r = /^m_[0-9a-z]{6,24}$/.test(id) ? rowOf('support', id) : 0; if (!r) continue;
      const m = JSON.parse(readRow('support', r)[1]); A[id] = { st: m.st || '', R: supR(m) };
    }
    return { A: A };
  },
  sups(q) {
    const p = auth(q); if (!isOwn(p)) fail('auth'); const L = supAll(), old = L.filter(m => m.st === 'done' && m.at < Date.now() - 60 * DAY).slice(0, 20);
    if (old.length) locked(() => { for (const m of old) { const r = rowOf('support', m.id); if (r) freeRow('support', r); } });
    return { L: L.filter(m => !old.includes(m)).slice(0, 200), nw: L.filter(m => !m.st).length, mail: MailApp.getRemainingDailyQuota() };
  },
  supdo(q) {
    const p = auth(q); if (!isOwn(p)) fail('auth'); const id = String(q.id || ''); if (!/^m_[0-9a-z]{6,24}$/.test(id)) fail('bad');
    return locked(() => {
      const r = rowOf('support', id); if (!r) fail('bad'); cache().remove('sp|new'); if (q.y === 'del') { freeRow('support', r); return {}; }
      const m = JSON.parse(readRow('support', r)[1]);
      if (q.y === 'ans') {
        const t = String(q.x || '').trim().slice(0, 400); if (!t) fail('bad'); m.R = supR(m).concat({ t: t, at: Date.now() }).slice(-10); m.a = t; if (!m.st) m.st = 'todo';
        if (m.u) inPush(m.u, { i: 's' + rnd().slice(0, 12), k: 's', m: id, t: t, at: Date.now() });
      } else if (q.y === 'todo' || q.y === 'done') m.st = q.y; else fail('bad');
      writeRow('support', id, [JSON.stringify(m)]); return {};
    });
  }
};

// отправить другу сообщение или деньги (вызывается под замком)
function send(p, m, i) {
  const t = plById(m.to, true); if (!t || !p.fr || p.fr[t.id] !== 'ok') fail('not_friend');
  if (m.k === 't') {
    if ((p.sent || []).includes(i)) return;                       // повтор после обрыва связи: уже отправлено
    txCheck(p, m.s); if (rxLeft(t) < 1) fail('rx_full');
    rxAdd(t); plSave(t); p.tx = Date.now(); p.sent = [i].concat(p.sent || []).slice(0, 20); plSave(p);
    inPush(t.id, { i: i, k: 't', f: p.id, n: p.n, s: Math.round(m.s), at: Date.now() });
  } else {
    const x = String(m.t || '').trim().slice(0, 150); if (!x) return; if (!hit('ms|' + p.id, 40, 60)) fail('many');
    inPush(t.id, { i: i, k: 'm', f: p.id, n: p.n, t: x, at: Date.now() });
  }
}

// ---------------------------------------------------------------- поддержка
const supR = m => m.R || (m.a ? [{ t: m.a, at: m.at }] : []);
function supAll() {
  const s = tab('support'), last = s.getLastRow(), L = [];
  if (last > 1) for (const r of s.getRange(2, 1, last - 1, 2).getValues()) { const id = String(r[0]); if (id.indexOf('m_') !== 0) continue; const m = JSON.parse(r[1]); m.id = id; L.push(m); }
  return L.sort((a, b) => b.at - a.at);
}
// сколько писем автор ещё не разобрал и какое пришло последним
function supNew() {
  const c = cache().get('sp|new'); if (c) return JSON.parse(c); const N = supAll().filter(m => !m.st), r = N.length ? { n: N.length, id: N[0].id, w: N[0].n, x: N[0].x.slice(0, 120) } : { n: 0 };
  cache().put('sp|new', JSON.stringify(r), 21600); return r;
}
// Почта Google даёт около 100 писем в сутки, и последние 25 всегда берегутся для кодов входа.
// Если писем от игроков слишком много, они копятся в панели, а в следующем письме написано, сколько их ждёт.
function supMail(m) {
  const C = cache(), wait = +C.get('sp|wait') || 0;
  if (MailApp.getRemainingDailyQuota() <= 25 || !hit('sp|mail', 25, 21600)) { C.put('sp|wait', String(wait + 1), 21600); return; }
  const K = { bug: '🐞 Баг', idea: '💡 Идея', ask: '❓ Вопрос', abuse: '🚫 Жалоба' }, h = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inf = [m.l ? 'уровень ' + m.l : '', m.ver ? 'версия ' + m.ver : '', m.dv].filter(Boolean).join(' · '), more = wait ? 'Ещё писем ждёт в панели: ' + wait : '', how = 'Ответить можно в игре: «Разработчик» → «Письма».';
  MailApp.sendEmail({
    to: admin(), name: 'Рессейлинг', subject: K[m.k] + ' от «' + m.n + '»: ' + m.x.replace(/\s+/g, ' ').slice(0, 60),
    body: [m.x, inf, m.er ? 'Ошибки: ' + m.er : '', more, how].filter(Boolean).join('\n\n'),
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:22px;background:#f6f6fa;border-radius:16px"><p style="margin:0 0 6px;color:#d6331f;font-weight:bold">' + K[m.k] + ' · ' + h(m.n) + '</p><p style="margin:0 0 14px;padding:14px;background:#fff;border-radius:12px;font-size:17px;white-space:pre-wrap">' + h(m.x) + '</p><p style="margin:0 0 6px;font-size:13px;color:#666">' + h(inf) + '</p>' + (m.er ? '<p style="margin:0 0 6px;font-size:13px;color:#a33">Ошибки: ' + h(m.er) + '</p>' : '') + (more ? '<p style="margin:0 0 6px;font-size:14px"><b>' + more + '</b></p>' : '') + '<p style="margin:10px 0 0;font-size:13px;color:#666">' + how + '</p></div>'
  });
  C.remove('sp|wait');
}
