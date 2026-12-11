# Minechy 双人模拟矿区

需要 Node.js 18 或更新版本。应用使用 Node HTTP 和原生 HTML、CSS、JavaScript，无需安装依赖。

```powershell
node model/check.cjs
node server.cjs
```

访问 http://127.0.0.1:4173/。用两个浏览器、两个独立配置文件或普通窗口与隐私窗口分别加入 A · EMBER 和 B · TIDE。两人共享同一服务端状态。每轮两人各投一票，然后由任意一人结算。

| 轮次 | 双方操作 | 结算结果 |
| --- | --- | --- |
| 1 | 向交汇点开挖 | 两队各完成一段 |
| 2 | 向交汇点推进 | 两队各完成两段 |
| 3 | 打通最后一段 | 在模拟区块 1,008,432 贯通 |
| 4 | 分别提交「初光站」 | 联合命名并归档，A 累计 2,400 模拟 sat |

本重建版假定每队一位持有人，每轮每人获得固定 600 模拟 sat。前三轮每次主线投票各推进一段。双方各完成三段才会贯通。联合命名要求双方提交相同名称。原任务书、原规则模型和原型暂缺，现有检查针对本重建版。

浏览器在本地保留席位凭据。服务器将状态保存至 `.minechy/state.json`。使用另一存档文件可以开新局。

```powershell
$env:MINECHY_STATE = '.minechy/season-2.json'
node server.cjs
```

浏览器自动化可用独立的全新服务状态运行。另起两个终端启动测试服务和 Chrome，第三个终端执行测试。

```powershell
$env:PORT = '4174'
$env:MINECHY_STATE = ".minechy/browser-$([guid]::NewGuid()).json"
node server.cjs
```

```powershell
& 'C:\Program Files\Google\Chrome\Application\chrome.exe' --headless=new --remote-debugging-port=9227 "--user-data-dir=$PWD\.minechy\chrome-test" about:blank
```

```powershell
node model/browser-check.cjs
```

## M3 接口与资料

| 接入 | 所需接口与资料 |
| --- | --- |
| 真实矿池 | 可用的矿池服务商、沙箱凭据、工人及份额查询、轮次收益与费用明细接口、分页和回补说明、样例响应、矿池结算周期、区块确认及重组处理约定 |
| 钱包和持有人 | 目标网络、支持的钱包及签名格式、服务端挑战签发和签名验证协议、资产 ID 与持有人查询接口、余额快照高度、转让及确认规则、测试账号 |
| 支付 | 沙箱和打款接口、状态查询和回调验签、幂等键约定、金额精度、最低付款额及费用归属、确认数、失败重试和对账样例 |

GitHub Pages 提供静态离线档案。双人入口由 Node 服务提供。默认只监听回环地址。可信局域网测试时可设置 `MINECHY_HOST=0.0.0.0`，由两端访问同一服务器的局域网地址。
