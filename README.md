# hanbao-capture

汉堡助手用的 ProxyPin 抓包脚本：把手机上网关里抓到的登录态（羊了个羊的 `t`、抓大鹅的 `Authorization`、抖音的 cookie）推到自己的服务端。

## 文件

| 文件 | 用途 |
| --- | --- |
| `proxypin-capture.js` | ProxyPin 脚本本体，放进 ProxyPin → 脚本 → 添加 |

## 怎么挂

1. ProxyPin 打开「脚本」，启用「使用 JavaScript 修改请求和响应」
2. 「添加」一条脚本，URL 过滤填 `*easygame2021.com*`
3. 脚本内容选「从远程 URL 加载」，填：
   `https://raw.githubusercontent.com/worange02/hanbao-capture/main/proxypin-capture.js`
4. 打开这个文件，把 `CFG.sheep.key` 换成自己的抓包密钥（每账号不同，在工具箱「我的微信」页）
5. 手机上重登一次羊了个羊，token 就会写进登录态

## 说明

- 只做已解密流量的字段提取与上报，不涉及证书校验绕过、改包、解密服务端报文
- 同一个 token 只推一次，靠 `context.session` 去重
- 密钥留空时脚本只打日志、不推送；公开仓库请不要提交真实密钥

## 对应接口

- `POST /api/v1/sheep/hook`，请求头 `x-sheep-key`，体 `{ token, client }`
- `POST /api/v1/games/goose/hook`，请求头 `x-goose-key`，体 `{ authorization, src }`
- 抖音暂未接后端，`CFG.douyin.url` 留空即只输出到 console
