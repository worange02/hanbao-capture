/**
 * ProxyPin 脚本 v3：抓羊了个羊的 t，直接打出来给人复制
 *
 * 远程地址（推荐用自己的域名，GitHub raw 国内经常打不开）：
 *   https://hanbao2303.dpdns.org/capture.js
 *
 * 用法：
 *   1. ProxyPin → 脚本 → 打开「启用脚本工具」
 *   2. 添加一条，URL 过滤填：easygame2021.com
 *   3. 脚本内容选「从远程 URL 加载」，粘上面的地址；或者直接把这段代码整段贴进去
 *   4. 打开羊了个羊，进一次任意页
 *   5. ProxyPin → 脚本 → 日志，最上面会出现一段「===== 羊 t 开始 =====」，
 *      下面的那串 eyJ 开头的就是，长按复制
 *
 * 不想用日志也行：请求列表里点开任意一条 cat-match 的请求，
 * 「Request 参数」里那个 t 就是同一个值。
 *
 * 只读已解密流量里的字段，不发任何外部请求（除非你自己打开 PUSH）。
 */

const CFG = {
  // 命中就把完整 t 打到日志里，方便长按复制
  PRINT: true,
  // 需要自动写进工具箱登录态就设 true 并填 key；不填则不推送
  PUSH: false,
  PUSH_URL: 'https://hanbao2303.dpdns.org/api/v1/sheep/hook',
  PUSH_KEY: '',
  // 顺手把抖音的登录 cookie 也打出来
  DOUYIN: true,
};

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

function looksLikeT(s) {
  if (!s || s.length < 40 || /\s/.test(s)) return false;
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s)) return true;
  return /^[A-Za-z0-9._-]+$/.test(s) && s.length >= 120;
}

function box(context) {
  if (!context.session) context.session = {};
  return context.session;
}

async function onRequest(context, request) {
  const host = String(request.host || '').toLowerCase();
  const st = box(context);

  if (host.indexOf('easygame2021.com') >= 0) {
    const t = String(
      (request.queries && request.queries.t) ||
        hget(request.headers, 't') ||
        cookieGet(hget(request.headers, 'cookie'), 't') ||
        ''
    ).trim();
    if (looksLikeT(t) && st.lastT !== t) {
      st.lastT = t;
      if (CFG.PRINT) {
        console.log('===== 羊 t 开始（长按复制）=====');
        console.log(t);
        console.log('===== 羊 t 结束 =====');
      }
      if (CFG.PUSH && CFG.PUSH_KEY) {
        try {
          const r = await fetch(CFG.PUSH_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-sheep-key': CFG.PUSH_KEY },
            body: JSON.stringify({ token: t, client: 'proxypin' }),
          });
          console.log('[推送] ' + r.status);
        } catch (e) {
          console.log('[推送失败] ' + String(e));
        }
      }
    }
  }

  if (CFG.DOUYIN && /(^|\.)(douyin|amemv|snssdk|iesdouyin)\.com$/.test(host)) {
    const cookie = hget(request.headers, 'cookie');
    if (cookie) {
      const hit = [];
      ['sessionid', 'sid_tt', 'uid_tt', 'ttwid'].forEach((k) => {
        const v = cookieGet(cookie, k);
        if (v) hit.push(k + '=' + v);
      });
      if (hit.length) {
        const sig = hit.join('|');
        if (st.douyinSig !== sig) {
          st.douyinSig = sig;
          console.log('===== 抖音 cookie 开始（长按复制）=====');
          console.log(sig);
          console.log('===== 抖音 cookie 结束 =====');
        }
      }
    }
  }

  return request;
}

async function onResponse(context, request, response) {
  return response;
}
