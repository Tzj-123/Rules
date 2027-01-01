// Quantumult X TestFlight 空位监测
// 每分钟查一次加入页：页面含 Quantumult X 且不含 "This beta is full" 即疑似有空位。
// 只在「满员 -> 有空位」变化时弹窗，避免每分钟重复提醒；点通知跳加入页。
const JOIN_URL = "https://testflight.apple.com/join/VCIvwk2g";
const STORE_KEY = "quanx_testflight_watch_state";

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
        console.log("[圈X监测] 请求失败：" + (error || "空响应"));
        $done();
        return;
      }
      const hasApp = data.indexOf("Quantumult X") !== -1;
      const isFull = data.indexOf("This beta is full") !== -1;
      if (!hasApp) {
        console.log("[圈X监测] 页面异常，未找到 Quantumult X，不提醒");
        $done();
        return;
      }
      const state = isFull ? "full" : "open";
      const last = $persistentStore.read(STORE_KEY);
      const cn = { full: "满员", open: "有空位" };
      console.log("[圈X监测] 当前状态：" + cn[state] + "，上次：" + (cn[last] || "无记录"));
      if (state === "open" && last !== "open") {
        $notification.post(
          "圈X TestFlight 有空位",
          "疑似有名额，马上点进来加入",
          "名额几十秒就没，用新号点，点开可能已满",
          { openUrl: JOIN_URL }
        );
      }
      $persistentStore.write(state, STORE_KEY);
    } catch (e) {
      console.log("[圈X监测] 异常：" + e);
    }
    $done();
  }
);
