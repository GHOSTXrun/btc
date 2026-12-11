# LODE144 · 共脉 144

![LODE144](site/lode144/assets/LODE144-logo.png)

[项目概念与核心玩法](LODE144-CONCEPT.md)

需要 Node.js 22.13+，无需安装依赖。首次启动创建 SQLite 矿季，默认保存在 `.minechy/lode144.sqlite`。

```powershell
node lode144/check.cjs
node lode144/service-check.cjs
node server.cjs
```

- [LODE144 矿区](http://127.0.0.1:4173/lode144)
- [矿站示例](http://127.0.0.1:4173/lode144/mines/EMBER)
- [旧版双人演示](http://127.0.0.1:4173/)

两位试玩者用独立浏览器，分别选择 EMBER A 和 TIDE A。另开一个独立会话选择「演示控制端」，输入默认本地控制码 `lode144-demo`，也可用环境变量 `LODE144_CONTROL_CODE` 设置。样例持有人身份可由试玩者选择。访客只读。控制端可以结算和开新矿季，开新矿季会保留旧季链接。

| 轮次 | 操作 | 预期 |
| --- | --- | --- |
| 1 | EMBER A 投交会点，控制端结算 | EMBER 2/4，TIDE 储备 1 |
| 2 | EMBER 插旗邀请 TIDE，TIDE A 响应，控制端结算 | EMBER 首先抵达，TIDE 2/3 |
| 3 | 直接结算 | EMBER × TIDE 在 1,008,432 建站 |
| 4 | 两位 A 分别投「初光站」，控制端结算 | 同意权重 60% 和 55%，EMBER A 累计应分 2,400 模拟 sat |
| 5–12 | MOSS A 投交会点，继续结算至第 12 轮 | MOSS 接入同站，旧站牌和季末档案只读 |

浏览器自动化需要专用的空数据库和已启动的 Chrome DevTools，默认使用服务 4181、CDP 9228。可通过 `TEST_ORIGIN` 和 `CDP_PORT` 改端口。

```powershell
$env:PORT = '4181'
$env:LODE144_DB = ".minechy/lode144-test-$([guid]::NewGuid()).sqlite"
node server.cjs
```

在独立终端运行 Chrome，例如：

```powershell
& 'C:\Program Files\Google\Chrome\Application\chrome.exe' --headless=new --remote-debugging-port=9228 "--user-data-dir=$PWD\.minechy\lode144-chrome" about:blank
```

然后运行 `node lode144/browser-check.cjs`。规则检查覆盖 14 项原版用例，服务检查覆盖 SQLite 事务回滚、进程重启和幂等重试。

## M3 · 接口与接入缺口

`lode144/adapters.cjs` 提供固定样例实现。真实金额和统一工作单位在接口边界使用十进制字符串；未确认值用空值并带状态。以下为后续实现合同，当前结算使用已确认的模拟输入。

| 适配接口 | 入参和返回 | 所需真实资料 |
| --- | --- | --- |
| `clock` | 矿季、轮次 → 高度、哈希、状态、来源键 | Bitcoin RPC、确认策略、换块重放样例 |
| `treasury` | 矿季、矿、轮次 → 手续费、租金、来源键 | 手续费路由、租赁订单、费用与逐矿对账凭据 |
| `work` / `income` | 矿季、矿、轮次 → 工作单位和独立净到账记录 | 有效份额及难度口径、矿池结算 API、缺失或修订样例 |
| `snapshot` | 矿季、矿、轮次 → 经济头寸与时间权重 | Rune 和映射资产 ID、桥及托管归属、历史持仓和跨链去重口径 |
| `payment` | 分配 ID、金额 → 支付状态、来源键 | BTC/WBTC 通道、测试凭据、发放权限、费用、最小额、回调及幂等规则 |

模拟账本展示已确认的零值与正值。真实来源未确认、修订和支付复核需在接入实际服务后实现及验收。

---

## 历史版 Minechy 双人模拟矿区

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
