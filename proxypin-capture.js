/**
 * ProxyPin 脚本 v2：把抓到的登录态推给汉堡助手
 *
 * 网页上这些功能，其实只需要一样东西：羊了个羊的登录态 t。
 *   - 图鉴 / 已拥有状态      → 带 t 查 collection
 *   - 跑图找羊 / 种羊 / 通关 → 带 t 打 game 接口
 *   - 页面显示昵称、剩余时长 → 带 t 查 personal_info
 * 所以抓包只需命中 t；脚本会顺手把 uid、昵称从响应里补上，避免账号串号。
 *
 * 用法：
 *   1. ProxyPin → 脚本 → 启用脚本工具 → 添加
 *   2. URL 过滤：*easygame2021.com*     （抓大鹅再加 *lanfeitech.com*，抖音加 *douyin.com*）
 *   3. CFG.sheep.key 填「我的微信」页的抓包密钥
 *   4. 手机上打开羊了个羊、切一次账号，token 自动进工具箱
 *
 * 只做已解密流量的字段提取与上报，不涉及证书校验绕过、改包、解密服务端报文。
 */

const CFG = {
  sheep: {
    url: 'https://hanbao2303.dpdns.org/api/v1/sheep/hook',
    key: '', // ← 填抓包密钥（x-sheep-key）
    on: true,
  },
  goose: {
    url: 'https://hanbao2303.dpdns.org/api/v1/games/goose/hook',
    key: '', // ← 填抓包密钥（x-goose-key）
    on: true,
  },
  // 抖音：后端没接口，留空只打日志
  douyin: {
    url: '',
    key: '',
    on: true,
  },
  verbose: false,
};

/* ---------------- 工具 ---------------- */
function hget(headers, name) {
  if (!headers) return '';
  const want = String(name).toLowerCase();
  const k = Object.keys(headers).find((x) => x.toLowerCase() === want);
  return k ? String(headers[k] == null ? '' : headers[k]) : '';
}

function cookieGet(cookie, name) {
  const m = new RegExp('(?:^|;\\s*)' + name + '=([^;]*)').exec(String(cookie || ''));
  return m ? decodeURIComponent(m[1]) : '';
}

// 羊的 t：标准是 eyJ 开头的 JWT；老版本偶尔是长串密玥，所以加长度兜底
function looksLikeToken(s) {
  if (!s || s.length < 40 || /\s/.test(s)) return false;
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s)) return true;
  return /^[A-Za-z0-9._-]+$/.test(s) && s.length >= 120;
}

async function post(url, headerName, key, payload) {
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [headerName]: key },
      body: JSON.stringify(payload),
    });
    const txt = await r.text();
    console.log('[推送]', r.status, String(txt || '').slice(0, 160));
  } catch (e) {
    console.log('[推送失败]', String(e));
  }
}

function memo(context) {
  if (!context.session) context.session = {};
  return context.session;
}

/* ---------------- 请求侧：捞 t / authorization / cookie ---------------- */
async function onRequest(context, request) {
  const host = String(request.host || '').toLowerCase();
  const box = memo(context);

  /* 羊了个羊 */
  if (CFG.sheep.on && host.indexOf('easygame2021.com') >= 0) {
    const fromQuery = (request.queries && request.queries.t) || '';
    const fromHeader = hget(request.headers, 't');
    const fromCookie = cookieGet(hget(request.headers, 'cookie'), 't');
    const t = String(fromQuery || fromHeader || fromCookie || '').trim();
    if (looksLikeToken(t)) {
      box.sheepT = t;
      if (box.sheepSent !== t) {
        box.sheepSent = t;
        if (CFG.verbose) console.log('[羊] 命中 t=' + t.slice(0, 16) + '…');
        if (CFG.sheep.url && CFG.sheep.key) {
          await post(CFG.sheep.url, 'x-sheep-key', CFG.sheep.key, { token: t, client: 'proxypin' });
        }
      }
    }
  }

  /* 抓大鹅 */
  if (CFG.goose.on && host.indexOf('lanfeitech.com') >= 0) {
    const auth = hget(request.headers, 'authorization').replace(/^Bearer\s+/i, '').trim();
    const uid = hget(request.headers, 'uid') || hget(request.headers, 'x-uid');
    if ((auth || uid) && box.gooseSent !== auth + '|' + uid) {
      box.gooseSent = auth + '|' + uid;
      if (CFG.verbose) console.log('[鹅] 命中 auth=' + (auth ? auth.slice(0, 10) + '…' : '无') + ' uid=' + uid);
      if (CFG.goose.url && CFG.goose.key) {
        await post(CFG.goose.url, 'x-goose-key', CFG.goose.key, {
          authorization: auth,
          uid: uid,
          src: 'proxypin',
        });
      }
    }
  }

  /* 抖音 */
  if (CFG.douyin.on && /(^|\.)(douyin|amemv|snssdk|iesdouyin)\.com$/.test(host)) {
    const cookie = hget(request.headers, 'cookie');
    if (cookie) {
      const hit = {};
      ['sessionid', 'sid_tt', 'uid_tt', 'ttwid'].forEach((k) => {
        const v = cookieGet(cookie, k);
        if (v) hit[k] = v;
      });
      if (hit.sessionid || hit.ttwid) {
        const sig = (hit.sessionid || '') + '|' + (hit.ttwid || '');
        if (box.douyinSig !== sig) {
          box.douyinSig = sig;
          if (CFG.verbose) console.log('[抖音] 命中 ' + Object.keys(hit).join(','));
          if (CFG.douyin.url) await post(CFG.douyin.url, 'x-douyin-key', CFG.douyin.key, hit);
        }
      }
    }
  }

  return request;
}

/* ---------------- 响应侧：补 uid / 昵称，防止串号 ---------------- */
async function onResponse(context, request, response) {
  const host = String(request.host || '').toLowerCase();
  const path = String(request.path || '');
  const box = memo(context);
  if (!CFG.sheep.on || host.indexOf('easygame2021.com') < 0) return response;
  if (path.indexOf('personal_info') < 0) return response;
  if (!box.sheepT) return response;
  try {
    const j = JSON.parse(String(response.body || '{}'));
    const d = j.data || j;
    const uid = String(d.uid || '');
    const nick = String(d.nick_name || '');
    if (!uid && !nick) return response;
    const sig = box.sheepT + '|' + uid + '|' + nick;
    if (box.sheepWho === sig) return response;
    box.sheepWho = sig;
    if (CFG.verbose) console.log('[羊] 补 uid=' + uid + ' nick=' + nick);
    if (CFG.sheep.url && CFG.sheep.key) {
      await post(CFG.sheep.url, 'x-sheep-key', CFG.sheep.key, {
        token: box.sheepT,
        uid: uid,
        nick: nick,
        client: 'proxypin',
      });
    }
  } catch (e) {
    /* 响应不是 JSON 就算了 */
  }
  return response;
}
