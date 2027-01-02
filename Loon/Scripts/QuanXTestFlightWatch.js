// TestFlight 空位监测（可配置版）
// 在插件页填「加入链接」和「App 名字」就能换监视的 App，不用重写。
// 判定用正向证据：页面源码里 showSteps=true 才算有空位，showSteps=false 算满员；
// 两者都没有（截断/限流/异常页）算未知，不弹窗、也不覆盖上次状态，防假空位误报。
// 只在「满员/未知 -> 有空位」变化时弹窗；点通知跳加入页。
const arg = (typeof $argument === "object" && $argument) || {};
const JOIN_URL = (arg.join_url || "").trim() || "https://testflight.apple.com/join/VCIvwk2g";
const APP_NAME = (arg.app_name || "").trim() || "Quantumult X";
// 状态按链接区分，换链接不串状态
const STORE_KEY = "testflight_watch_state_" + JOIN_URL;
const TIME_KEY = "testflight_watch_lastcheck_" + JOIN_URL;
// 监测间隔（分钟）：脚本每分钟被唤起，没到间隔就跳过不查
let intervalMin = parseInt(arg.interval_min, 10);
if (!intervalMin || intervalMin < 1) intervalMin = 1;
const now = Date.now();
const lastCheck = parseInt($persistentStore.read(TIME_KEY), 10) || 0;
const waitMs = intervalMin * 60 * 1000 - (now - lastCheck);
if (lastCheck && waitMs > 5000) {
  console.log("[" + APP_NAME + "监测] 未到间隔（每 " + intervalMin + " 分钟查一次），本次跳过，约 " + Math.ceil(waitMs / 60000) + " 分钟后再查");
  $done();
} else {
$persistentStore.write(String(now), TIME_KEY);

$httpClient.get(
  {
    url: JOIN_URL,
    timeout: 15000,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      "Cache-Control": "no-cache",
      "Pragma": "no-cache",
    },
  },
  function (error, response, data) {
    try {
      const status = response ? response.status : 0;
      if (error || !data) {
        console.log("[" + APP_NAME + "监测] 请求失败：状态码 " + status + "，" + (error || "空响应"));
        $done();
        return;
      }
      const hasApp = data.indexOf(APP_NAME) !== -1;
      const fullHit = data.indexOf("This beta is full") !== -1;
      const openHit = /var showSteps\s*=\s*true/.test(data);
      const closedHit = /var showSteps\s*=\s*false/.test(data);
      console.log("[" + APP_NAME + "监测] 状态码 " + status + "，页面长度 " + data.length +
        "，App名命中 " + (hasApp ? "是" : "否") +
        "，满员句命中 " + (fullHit ? "是" : "否") +
        "，加入开关开 " + (openHit ? "是" : "否") +
        "，加入开关关 " + (closedHit ? "是" : "否"));
      if (!hasApp) {
        console.log("[" + APP_NAME + "监测] 页面异常，未找到 " + APP_NAME + "，不提醒（检查 App 名字填对没有）");
        $done();
        return;
      }
      // 正向证据才算数：开关开=有空位，开关关=满员，都没有=未知
      let state = null;
      if (openHit && !closedHit) state = "open";
      else if (closedHit && !openHit) state = "full";
      if (!state) {
        console.log("[" + APP_NAME + "监测] 当前状态：未知（页面没给出加入开关），不弹窗，也不覆盖上次状态");
        $done();
        return;
      }
      const last = $persistentStore.read(STORE_KEY);
      const cn = { full: "满员", open: "有空位" };
      console.log("[" + APP_NAME + "监测] 当前状态：" + cn[state] + "，上次：" + (cn[last] || "无记录"));
      if (state === "open" && last !== "open") {
        $notification.post(
          APP_NAME + " TestFlight 有空位",
          "有名额，马上点进来加入",
          "名额几十秒就没，点开可能已满",
          { openUrl: JOIN_URL }
        );
      }
      $persistentStore.write(state, STORE_KEY);
    } catch (e) {
      console.log("[" + APP_NAME + "监测] 异常：" + e);
    }
    $done();
  }
);
}
