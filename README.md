# LiveStudio Live

LiveStudio 是一个在桌面 Chrome 中使用的**直播互动工作台和 9:16 素材插播工具**，内置demo切片素材，下载启动就能开播使用。用 Chrome 导入视频、设定互动规则，再把干净的竖屏窗口交给抖音直播伴侣采集。你也可以先离线模拟观众进场、关注和弹幕，检查规则会触发哪段素材。

**LiveStudio 负责互动事件和素材调度。直播伴侣负责预览、音频采集和推流，开播也由你在伴侣里操作。** 可以用 OBS 做本地验收或作为画面中转。

## 真实开播效果

下图取自起风发布的抖音真机开播录屏。动图保留了直播间实际的画面和互动提示，完整录屏约 2 分 35 秒，含原声。

<table>
  <tr>
    <th>真实直播间截图</th>
    <th>真实直播间动态预览</th>
  </tr>
  <tr>
    <td><img src="docs/images/live-room.jpg" alt="抖音直播间实播画面，含观众互动区" width="260"></td>
    <td><img src="docs/images/live-preview.webp" alt="抖音开播录屏中的画面变化和进场提示" width="260"></td>
  </tr>
</table>

[下载完整开播录屏（MP4）](https://github.com/towardsyoung/LiveStudio-Live/releases/download/live-demo/livestudio-live-demo.mp4) · [观看原帖（X）](https://x.com/samdychan/status/2127583825735901219)

## 工作台截图

**工作台、监视器与模拟器**

![深色 LiveStudio 工作台与互动模拟器](docs/images/workbench.png)

**实时互动和事件时间线**

![深色 LiveStudio 实时互动与独立调试](docs/images/interaction.png)

**独立竖屏输出**

<img src="docs/images/portrait-output.png" alt="仅包含视频画面的 LiveStudio 竖屏输出" width="260">

工作台截图来自本地 Chrome，使用数字人素材展示播放和模拟插播。上方实播录屏展示的是观众端看到的直播间。

## 功能

| 功能 | 可以做什么 |
| --- | --- |
| 工作台 | 随机轮播待机素材，导入本地视频，播放、暂停、跳过和录制演示。 |
| 互动规则 | 为进场、关注和关键词弹幕绑定素材。当前片段播完后，按队列插播。 |
| 实时互动 | 绑定主播后等开播。收到事件后可核对规则、入队和播放结果。开播连接默认「只观察」。 |
| 独立调试 | 无需抖音账号即可模拟事件，测重复、迟到和连续进场，也可以把样本送入播放器试播。 |
| 竖屏输出 | 独立 720 × 1280 画布，画面只含素材。Chrome 播放素材原声，采集软件需要另行收取音频。 |

## 安装并试播

完整功能需要 **Node.js 22.13 或更新版本**和桌面 Chrome。下面的工作台命令在 macOS 和 Windows 上通用。Windows 可在命令提示符（cmd）中运行。

| 你要运行的功能 | macOS | Windows |
| --- | --- | --- |
| 本地工作台、模拟互动、竖屏输出 | `npm ci` 后运行 `npm start` | 同左 |
| 工作台和真实弹幕采集 | 双击 `启动 LiveStudio.command` 或运行 `npm run live` | 启动上游 Windows 采集器，再运行工作台，见下文 |

macOS 已做本机验证。Windows 路径已核对代码和上游发行包，尚未做 Windows 真机开播验收。

```bash
git clone https://github.com/towardsyoung/LiveStudio-Live.git
cd LiveStudio-Live
npm ci
npm start
```

1. 在 Chrome 打开 [http://127.0.0.1:8000/](http://127.0.0.1:8000/)。工作台自带 9 段主播人物视频，首次打开就会静音播放待机画面，点击扬声器可开启素材原声。
2. 在「工作台 → 事件模拟器」点击「观众进场」。确认欢迎素材进入队列，等当前视频播完，或点「下一段」立即切到队首。
3. 在「素材库 → 导入视频」添加自己的竖屏素材，再到「互动规则」勾选待机池或绑定事件。弹幕关键词按规则从上到下进行匹配。
4. 点右上角「竖屏输出」。如果 Chrome 拦截了弹窗，允许本机地址打开弹窗后重试。
5. 想先检查规则而不插播，可在「实时互动 → 独立调试」输入「刚下班」，点击「测试规则」。展开事件，再点「本地试播」可以验证完整播放流程。

保持使用同一个本机地址和 Chrome 配置，工作台才会读取此前的规则、素材和主播绑定。打开多个工作台标签时，监视器会提示当前是否拥有播放主控。观察标签点「在此播放」可接管，原窗口如在采集需在新主控重开后重新选择。

要更换所有用户都能看到的内置素材，把视频放在 `demo/` 顶层，刷新工作台即可。支持 MP4、WebM、MOV 和 M4V，视频编码须能在浏览器播放。可在 `demo/assets/` 放同名 JPG 封面，也可直接使用视频画面。保留原片名可沿用已有规则，换成新片名后可以在「互动规则」重新绑定。首次打开时优先轮播名称以「待机」开头的素材，没有这类素材时从现有视频中轮播。

## 真实开播怎么用

### 1. 准备账号和画面

需要有抖音开播权限的账号、与你系统对应的桌面版直播伴侣和你有权使用的素材。用真人或实时驱动虚拟形象承担主要内容，把 LiveStudio 作为互动插播来源。开播前核对平台规范。 [Mac 版直播伴侣](https://streamingtool.douyin.com/docs/8uxkey2t_mac) · [抖音录播挂机治理公告](https://trust.douyin.com/article/2781758768696590?channel=safety&enter_from=channel_page)

1. 保持 LiveStudio 的工作台和「竖屏输出」窗打开。在直播伴侣里选择竖屏，添加「程序窗口」或「窗口捕获」并选择 **LiveStudio · 竖屏输出**。按客户端提示检查 macOS 屏幕及系统音频录制权限。裁掉浏览器边框和留边，再把画面放到你的插播场景。
2. 用 Chrome 的应用音频或系统音频通道收取素材原声，具体选项以客户端为准。检查工作台扬声器和 Chrome 标签是否静音。短测时暂时静音麦克风和其他声音，播放欢迎切片并观察音量条，再回听伴侣本地录像。
3. 开播前先做一段伴侣**本地录像**。在 LiveStudio 模拟进场，确认伴侣预览能从待机画面切到欢迎素材，再回放录像核对是否同时录到声音。程序窗口重开后，检查伴侣是否需要重新选择目标窗口。

### 2. 配置真实互动

真实互动使用独立运行的社区项目 douyinLive。它接收抖音网页端事件，实际可用性取决于上游协议、账号与房间。只连接自有或获授权的房间。 [douyinLive v2.3.2](https://github.com/jwwsjlm/douyinLive/releases/tag/v2.3.2)

**macOS 一键启动**

双击项目里的「启动 LiveStudio.command」，或在项目目录运行：

```bash
npm run live
```

首次需要在系统上装好 Node.js 22+ 和 Go，并能联网下载依赖。脚本会自动安装缺少的 Node.js 依赖，下载并校验固定版本的 Go 源码，再编译一个只监听本机的原生采集器。编好的程序缓存在项目的 `.livestudio-tools/`，之后启动会直接复用。脚本同时启动采集器和工作台并打开 Chrome，在终端按 `Ctrl+C` 同时停止。 [安装 Go](https://go.dev/dl/)

如果 8000 端口已由旧工作台占用，先在它的终端按 `Ctrl+C` 停止，再运行一键启动，可以继续用同一个浏览器地址和已保存的绑定。也可以用 `LIVESTUDIO_PORT=8001 npm run live` 旁路测试，浏览器会为新端口使用独立存储。

**Windows 启动采集器和工作台**

1. 从上方 douyinLive v2.3.2 发布页下载对应的 Windows ZIP。Intel 或 AMD 电脑选 `windows-amd64`，ARM64 电脑选 `windows-arm64`。完整解压到项目下的 `.livestudio-tools/windows/`，确保该目录直接包含 `douyinLive.exe`。
2. 在项目目录打开 PowerShell，运行下列命令。使用发行包无需安装 Go。采集器默认使用 1088 端口，工作台默认使用 8000 端口。两者使用同一个临时 API Key。

```powershell
npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw '安装工作台依赖失败' }
$collectorDir = (Resolve-Path '.livestudio-tools/windows').Path
$env:APP_API_KEY = [guid]::NewGuid().ToString('N')
$env:DOUYINLIVE_API_KEY = $env:APP_API_KEY
$collector = Start-Process -FilePath (Join-Path $collectorDir 'douyinLive.exe') -WorkingDirectory $collectorDir -PassThru
try { npm.cmd start } finally { if (!$collector.HasExited) { $collector.Kill() } }
```

3. 在 Chrome 打开 [本机工作台](http://127.0.0.1:8000/)。结束时在 PowerShell 中按 `Ctrl+C`。上游 Windows 程序默认监听所有网络接口，仅本机使用时请保留 Windows 防火墙的入站限制。

**绑定主播和验收互动**

1. 在 LiveStudio「实时互动」填写抖音号，点击「识别」，核对昵称后确认绑定并开启「开播后自动连接」。若抖音号无法解析，开播后在网页打开自己的直播间，复制完整的 `https://live.douyin.com/…` 地址，用「直播链接」连接本场。
2. 由你在直播伴侣点击开播。保留 LiveStudio 工作台，等待状态变为「已连接」。工作台会显示事件和可用的长房间 ID。
3. 先在「只观察」模式用测试账号发一条弹幕或点关注，确认时间线收到事件并命中规则。显示正常后再点「启用自动插播」，重新发一条匹配弹幕，检查队列、Chrome 竖屏画面和伴侣预览。
4. 实测确认房间会下发进场事件后，再开启「允许进场插播」。点赞或礼物已配置切片池时，可按对应规则插播。掉线或切房后回到「只观察」，核对房间和新事件，再重新启用插播。

采集器关停时，本地模拟和素材轮播仍可使用。真实互动属于实验性接入，本仓库不提供抖音官方互动接口授权。

`npm start` 只启动工作台，适合本地模拟或手动接入采集器。也可以在另一个终端通过 Docker 启动采集器。

```bash
docker run --rm --name livestudio-douyinlive -p 127.0.0.1:1088:1088 ghcr.io/jwwsjlm/douyinlive:v2.3.2
```


### 切片轮播和语义匹配

在「互动规则」展开切片池，依次勾选素材。每条规则独立轮播，实际开始播放才推进一次。点赞可设置累计次数，礼物可按 ID 配置专属池。旧规则自动作为单段切片池加载。在「素材台词」填写真实对白，并为弹幕规则填写适用场景。

在「实时互动 → 语义匹配模型设置」选择 Decisions API 或 OpenAI 兼容 Chat Completions，填写完整接口地址、模型 ID 和对应密钥。切换供应商后重新填写密钥。保存后可测试连接和弹幕。关键词优先，未命中才交给配置的模型选择规则。勾选模型开关会将待判断的弹幕、候选规则和回应台词发送到所选供应商；连接和路由测试也可能产生用量。观察模式可核对结果，自动插播还需开启本场开关。请先用真实中文正反例校准置信度。

「高频未命中问法」刷新后可将问法并入已有规则、新建规则或忽略。模型错误、超时和队列问题不计入此榜。规则与台词随浏览器保存。模型设置（含密钥）和问法计数在本机用户目录的 `.livestudio-live/interaction.sqlite` 中，此文件含敏感信息，请勿共享。SQLite 功能需要 Node.js 22.13 或更新版本。[JEV Decisions API](https://docs.b.ai/llmservice/api/decisions-api/)

### 画外语音场控

在「实时互动 → 画外场控」选择语音模型。新配置默认使用**豆包语音合成 3.0**。填入火山引擎语音 API Key 和账号已开通的 3.0 音色 ID。已有的 2.0 配置仍可使用。升级时选择 3.0，填写对应的音色和密钥后保存。[豆包 3.0 单向流式合成接口](https://docs.volcengine.com/docs/doubao-voice/seed-tts-3-0-http-streaming?lang=zh)

大礼物可填事件时间线里的礼物 ID 或名称，默认「大火箭」。3.0 对大礼物使用 `[excited]`，普通感谢使用 `[happy]`。保存后，在已连接的房间点击「启用语音场控」。每场默认关闭，可单独启用，视频自动插播开关独立。API Key 保存在本机服务端。[豆包情感标签指南](https://docs.volcengine.com/docs/doubao-voice/audio-emotion-tag-inline-best-practices?lang=zh)

普通礼物自然感谢，大礼物带惊喜地点名。同组连击只谢一次。超过 1 秒尚未发起合成，或超过 2.5 秒仍无法开口，均跳过。关闭、换场、掉线或移交主控会停止播报并清空缓冲，重新开启只响应新礼物。展开礼物时间线可查看请求、首段返回、开口和跳过原因。

开播前可在「实时互动 → 独立调试」点击「大火箭试音」。保存语音设置后，点一次就会用所选音色兴奋地说「哇！感谢建材一哥送的大火箭！」。试音使用本机 Chrome 扬声器，无需绑定主播、开启场控或启用视频自动插播。点击「停止试音」可立即结束。

在「互动规则」为进场、关注、点赞、分享、礼物或单条弹幕关键词分别勾选「视频切片」和「场控播报」。可以单选或同时开启。勾选场控后可以填写回应台词，用 `{昵称}` 和 `{礼物}` 代入事件内容；留空使用该事件的默认台词。礼物支持通用规则，也可输入名称或 ID 编辑专属规则。匹配顺序是礼物 ID、名称、通用规则。专属切片池为空时沿用通用礼物池。

在「工作台 → 事件模拟器 → 模拟送礼」填写昵称、礼物名称和可选的礼物 ID，点击「模拟送礼」即可联测。工作台会打开素材原声。勾选「视频切片」时，礼物切片进入队列，当前视频自然播完后按顺序播放。勾选「场控播报」时，首段语音准备好就叠加在当前视频上。模拟事件在时间线标为「模拟」。真实视频自动插播开启时，模拟事件只写入调试记录。新配置的礼物切片默认选用内置「谢谢关注」，可在礼物切片池中更换。

场控和素材通过 Chrome 应用音频输出，也会进入工作台录像。「场控音量」调整画外助理的声音，「原声压低」决定助理讲话时素材音量下降的百分比。验收时在伴侣中只采集一次 Chrome 音频，并回放录制片段确认。

新增语音模型时，在 `server/providers/` 实现适配器并加入 `server/voice.mjs` 的适配器列表。适配器声明音色、采样率与密钥需求，`synthesize` 接收台词、语气指令和取消信号，分块产出单声道 PCM16LE。模型选择器从服务端读取列表，播放、优先级与超时逻辑由工作台共用。

### OBS 备选

在 OBS 将基础画布和输出分辨率设为 **720 × 1280**。Windows 添加「窗口捕获」并选择 LiveStudio 竖屏窗口，按需启用「捕获音频」或单独添加 Chrome 应用音频。[OBS Windows 应用音频指南](https://obsproject.com/kb/application-audio-capture-guide)

macOS 添加 [macOS 屏幕采集](https://obsproject.com/kb/macos-screen-capture-source)，选择 Chrome 的 LiveStudio 输出窗口并裁边。用 [macOS 音频采集](https://obsproject.com/kb/macos-desktop-audio-capture-guide)单独收取 Chrome 应用音频或桌面声音。需要把 OBS 画面送入伴侣时，见[直播伴侣添加 OBS 虚拟摄像机](https://streamingtool.douyin.com/docs/guide_yr6qkl09)。虚拟摄像机只送画面，伴侣仍需配置音频源。

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| 显示「观察模式」，视频停在 00:00 | 当前标签没有播放主控。在监视器点「在此播放」，或回到正在播放的工作台。 |
| 识别提示采集服务不可用 | 使用 `npm run live` 的话，检查启动终端是否显示采集器和工作台已就绪。手动使用 Docker 时，访问 `http://127.0.0.1:1088/health` 检查采集器。 |
| 识别到了主播但收不到进场 | 先测试弹幕看链路是否畅通。进场消息是否下发由上游和房间决定。工作台只能处理实际收到且可识别的事件。 |
| 伴侣黑屏或卡在一帧 | 在「实时互动」查看播放进度和竖屏画布更新时间。如果 Chrome 仍在出帧，回伴侣检查窗口源、裁剪和预览，必要时重新选择窗口。 |
| 录像有画面但没声音 | 看采集软件音量条是否随 Chrome 播放和暂停而变化，再回放录像。检查系统音频权限和音源选择。 |
| 换浏览器后规则或素材消失 | 主播绑定与规则在浏览器 `localStorage`，导入视频在 IndexedDB。用「互动规则」导出和导入规则，视频从原文件或旧素材库下载后重新导入。 |

## 开发

```text
抖音事件 -> douyinLive -> 本机 HTTP / SSE -> Chrome 规则与单播放器
                                            -> 竖屏窗口 -> 直播伴侣 / OBS
```

- `app.js` 管理素材、规则、播放队列和竖屏窗口。
- `interaction.js` 管理主播绑定、实时事件与独立调试。
- `server/` 提供本机页面、事件桥接和采集器适配。默认只监听 `127.0.0.1`。
- `scripts/start-live.mjs` 负责原生采集器的准备、启动和退出清理。终端调试时可运行 `npm run live -- --no-open`，避免自动打开 Chrome。
- `demo/` 是工作台内置素材的来源，本机服务在每次打开或刷新页面时读取当前目录。
- `npm test` 运行本机 HTTP、媒体读取、模拟上游、事件和连接测试。
- `LIVESTUDIO_PORT` 可改工作台端口。若改端口，Chrome 会使用新的存储空间。
- `DOUYINLIVE_URL` 可指定采集器的本机地址。采集器配有 API Key 时，用 `DOUYINLIVE_API_KEY` 传给服务端。
- 迁移旧版或查看具体录制步骤，可以读 [Mac 使用说明](使用说明.txt)。

项目代码和原有演示界面图形采用 [MIT 许可证](LICENSE)。随附的主播人物视频和对应封面用于项目试播展示。人物素材、实播录屏、实播截帧及工作台展示截图的原素材权利保留。
