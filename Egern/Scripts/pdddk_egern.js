// 拼多多打卡(自动获取 CK) —— Egern 适配层
// 原脚本: TG@ZenMoFiShi, https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/pdddk.js
// 原脚本是 Quantumult X 写法($prefs/$notify/$task.fetch/$request/$done),
// 这里用 Egern 原生 ctx API 给它垫一层同名接口, 原脚本代码不改、运行时拉取上游最新版,
// 本地缓存 24 小时, 上游更新后最多一天自动跟上。
// 两种运行方式与原版一致:
//   http_request 命中拼多多域名时抓 CK 存起来; schedule 每天 8:18 自动打卡。

const SRC_URL = 'https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/pdddk.js?v=1.0.0';
const CACHE_KEY = 'pdddk_src_cache_v1';
const CACHE_TTL = 24 * 60 * 60 * 1000;

async function loadSource(ctx) {
  try {
    const raw = ctx.storage.get(CACHE_KEY);
    if (raw) {
      const c = JSON.parse(raw);
      if (c && c.code && Date.now() - c.ts < CACHE_TTL) return c.code;
    }
  } catch (e) {}
  const resp = await ctx.http.get(SRC_URL, { timeout: 15000 });
  const code = await resp.text();
  if (!code || code.indexOf('pddCron') === -1) throw new Error('上游脚本内容异常');
  try { ctx.storage.set(CACHE_KEY, JSON.stringify({ ts: Date.now(), code })); } catch (e) {}
  return code;
}

export default async function (ctx) {
  const isRequest = !!ctx.request;

  // $prefs -> ctx.storage
  globalThis.$prefs = {
    valueForKey: (k) => ctx.storage.get(k),
    setValueForKey: (v, k) => { ctx.storage.set(k, String(v)); return true; },
    removeValueForKey: (k) => { ctx.storage.delete(k); return true; },
  };
  // $notify(title, subtitle, body) -> ctx.notify
  globalThis.$notify = (title, subtitle, body) => {
    ctx.notify({ title: String(title || ''), subtitle: String(subtitle || ''), body: String(body || '') });
  };
  // $task.fetch(opts) -> ctx.http, 返回 QX 形状 {statusCode, headers, body}
  globalThis.$task = {
    fetch: async (opts) => {
      const method = String((opts && opts.method) || 'GET').toUpperCase();
      const fn = ctx.http[method.toLowerCase()] || ctx.http.get;
      const resp = await fn.call(ctx.http, opts.url, {
        headers: opts.headers || {},
        body: opts.body,
        timeout: 20000,
      });
      return { statusCode: resp.status, headers: resp.headers, body: await resp.text() };
    },
  };

  let doneResolve;
  const donePromise = new Promise((r) => { doneResolve = r; });
  globalThis.$done = () => { doneResolve(); };

  if (isRequest) {
    // 原脚本只读这五个头, 从 Egern Headers 对象里逐个取出来拼成普通对象
    const h = ctx.request.headers;
    const plain = {};
    for (const name of ['cookie', 'accesstoken', 'anti-token', 'user-agent', 'referer']) {
      const v = h.get(name);
      if (v) plain[name] = v;
    }
    globalThis.$request = { url: ctx.request.url, method: ctx.request.method, headers: plain };
  } else {
    delete globalThis.$request;
  }

  let code;
  try {
    code = await loadSource(ctx);
  } catch (e) {
    // 抓 CK 时拉不到脚本就直接放行, 不能挡拼多多正常请求; 打卡时报错通知
    if (!isRequest) ctx.notify({ title: '拼多多打卡', subtitle: '打卡异常', body: '拉取上游脚本失败: ' + (e && e.message ? e.message : e) });
    return;
  }

  try {
    eval(code);
  } catch (e) {
    if (!isRequest) ctx.notify({ title: '拼多多打卡', subtitle: '打卡异常', body: String(e && e.message ? e.message : e) });
    return;
  }

  if (!isRequest) {
    // 等原脚本跑完($done), 最多等 100 秒, 防止定时任务挂死
    await Promise.race([donePromise, new Promise((r) => setTimeout(r, 100000))]);
  }
  // 请求模式不返回任何修改, 原请求原样放行
}
