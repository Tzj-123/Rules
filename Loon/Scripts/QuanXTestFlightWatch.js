// TestFlight 空位监测（可配置版）
// 在插件页填「加入链接」和「App 名字」就能换监视的 App，不用重写。
// 每分钟查一次加入页：页面含 App 名字且不含 "This beta is full" 即疑似有空位。
// 只在「满员 -> 有空位」变化时弹窗，避免每分钟重复提醒；点通知跳加入页。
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
    },
  },
  function (error, response, data) {
    try {
      if (error || !data) {
        console.log("[" + APP_NAME + "监测] 请求失败：" + (error || "空响应"));
        $done();
        return;
      }
      const hasApp = data.indexOf(APP_NAME) !== -1;
      const isFull = data.indexOf("This beta is full") !== -1;
      if (!hasApp) {
        console.log("[" + APP_NAME + "监测] 页面异常，未找到 " + APP_NAME + "，不提醒（检查 App 名字填对没有）");
        $done();
        return;
      }
      const state = isFull ? "full" : "open";
      const last = $persistentStore.read(STORE_KEY);
      const cn = { full: "满员", open: "有空位" };
      console.log("[" + APP_NAME + "监测] 当前状态：" + cn[state] + "，上次：" + (cn[last] || "无记录"));
      if (state === "open" && last !== "open") {
        $notification.post(
          APP_NAME + " TestFlight 有空位",
          "疑似有名额，马上点进来加入",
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
