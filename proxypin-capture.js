/**
 * ProxyPin 脚本：把抓到的登录态推给汉堡助手
 *
 * 用法：
 *   1. ProxyPin → 脚本 → 打开「启用脚本工具」→ 添加
 *   2. 名称随便，URL 过滤填：*easygame2021.com*
 *      （想同时抓抖音就再加一条规则，URL 填 *douyin.com* ，脚本是同一份）
 *   3. 把下面 CFG 里的 key 换成「我的微信 / 抓包」页给你的推送密钥
 *   4. 手机上打开羊了个羊 / 抖音，切一下账号，token 就会被写进工具箱
 *
 * 只做「流量的字段提取 + 上报」，不碰证书校验、不改客户端、不解包加密体。
 * 抓到的都写进你自己服务端的登录态文件，不做任何转发。
 */

const CFG = {
  // 羊了个羊：抓 URL 参数或请求头里的 t（JWT）
  sheep: {
    url: 'https://hanbao2303.dpdns.org/api/v1/sheep/hook',
    key: '', // ← 填抓包密钥
    on: true,
  },
  // 抓大鹅：抓请求头 Authorization
  goose: {
    url: 'https://hanbao2303.dpdns.org/api/v1/games/goose/hook',
    key: '', // ← 填抓包密钥
    on: false,
  },
  // 抖音：后端还没有对应接口，填了就 POST 过去，不填只打 console
  douyin: {
    url: '',
    key: '',
    on: true,
  },
  // 控制台是否打印命中（调试用，正式用建议关掉，日志里不留 token）
  verbose: false,
};

/* ---------------- 工具 ---------------- */
function hget(headers, name) {
  if (!headers) return '';
  const want = String(name).toLowerCase();
  const k = Object.keys(headers).find((x) => x.toLowerCase() === want);
  return k ? String(headers[k] == null ? '' : headers[k]) : '';
}

// 羊的 t 是一段 JWT：eyJ 开头、两段点、长度够
function looksLikeJwt(s) {
  return /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s) && s.length >= 60;
}

function cookieGet(cookie, name) {
  const m = new RegExp('(?:^|;\\s*)' + name + '=([^;]*)').exec(String(cookie || ''));
  return m ? decodeURIComponent(m[1]) : '';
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

/* ---------------- 主逻辑 ---------------- */
async function onRequest(context, request) {
  const host = String(request.host || '').toLowerCase();
  const box = memo(context);

  /* ---- 羊了个羊：cat-match.easygame2021.com ---- */
  if (CFG.sheep.on && host.indexOf('easygame2021.com') >= 0) {
    const t = String(
      (request.queries && request.queries.t) || hget(request.headers, 't') || ''
    ).trim();
    if (looksLikeJwt(t) && box.sheepT !== t) {
      box.sheepT = t;
      if (CFG.verbose) console.log('[羊] 命中 t=' + t.slice(0, 16) + '…');
      if (CFG.sheep.url && CFG.sheep.key) {
        await post(CFG.sheep.url, 'x-sheep-key', CFG.sheep.key, {
          token: t,
          client: 'proxypin',
        });
      }
    }
  }

  /* ---- 抓大鹅：prod-zhuadae.lanfeitech.com ---- */
  if (CFG.goose.on && host.indexOf('lanfeitech.com') >= 0) {
    const auth = hget(request.headers, 'authorization').replace(/^Bearer\s+/i, '').trim();
    if (auth && box.gooseAuth !== auth) {
      box.gooseAuth = auth;
      if (CFG.verbose) console.log('[鹅] 命中 authorization=' + auth.slice(0, 12) + '…');
      if (CFG.goose.url && CFG.goose.key) {
        await post(CFG.goose.url, 'x-goose-key', CFG.goose.key, {
          authorization: auth,
          src: 'proxypin',
        });
      }
    }
  }

  /* ---- 抖音：cookie 里的登录态 ---- */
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
          if (CFG.douyin.url) {
            await post(CFG.douyin.url, 'x-douyin-key', CFG.douyin.key, hit);
          }
        }
      }
    }
  }

  return request;
}

async function onResponse(context, request, response) {
  return response;
}
