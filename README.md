# feeling

PC 多人桌游平台。Go 服务负责 HTTP、会话、好友、房间、AI 调度与数据库。网页和规则插件编译进单个可执行文件。客户端每 1.2 秒更新一次，服务端用 goja 运行受信任的 JS 规则。单实例部署，支持 SQLite 和 PostgreSQL。

## 本机运行

需要 Go 1.26.1 或以上。项目目录下运行 `sh dev.sh`，打开 http://127.0.0.1:3000 。本地开发版直接进入主页。点击头像切换 8 个调试玩家，或用不同标签页打开 /?player=1 和 /?player=2。本机装有 Homebrew PostgreSQL 16 时，开发脚本使用 .local-pg 下独立的 feeling_dev 数据库，重启保留进度。设置 FEELING_LOCAL_PG=0 时使用临时内存库。普通构建不包含调试入口。新克隆如需 v7，先用 Python 3.11+ 运行 `sh ai/setup.sh`。开发脚本会检测虚拟环境并启动模型。单独 `go run .` 默认使用规则 AI，设置 CABO_AI_URL 才启用模型。

示例配置可在 [deploy/feeling.env.example](deploy/feeling.env.example) 查看。Go 读取进程环境变量，systemd 负责读取服务器上的 /etc/feeling.env。调试真实登录与数据库时用普通构建。

```sh
DB_DRIVER=sqlite DB=./table.db go run .
DB_DRIVER=postgres DATABASE_URL='postgres://localhost/feeling?sslmode=disable' go run .
```

Linux 安装、旧账号导入、域名及备份详见 [DEPLOY.md](DEPLOY.md)。修改代码后重建二进制，数据库与程序相互独立。备份后再切换版本。

## 本地数据库与资料

运行 `npm start` 使用 3000 端口的免登录版。运行 `npm run test-login` 可在 http://127.0.0.1:3001 使用独立的 feeling_login 库测试注册与登录。两者都只在本机监听。数据库仅使用项目目录 .local-pg 下的 Unix 套接字，端口标识 55439，使用当前 Mac 账号认证。用 `sh scripts/local-db.sh sql` 进入调试库，关闭两个网页进程后用 `sh scripts/local-db.sh stop` 停止数据库。不会自动复制旧 table.db 数据。

账号使用 1–32 位英文字母或数字，统一转为小写后作为 accounts 表的主键。用户名是公开的、可修改、区分大小写的唯一名称。旧版用户第一次登录应点「绑定旧账号」，用原用户名和密码设置独立的登录账号。个人资料可选择 8 款内置头像、编辑签名和更改昵称，公开卡片不含登录账号。头像来源为 [stevenburrow 的 Anime Girl and Boy Portraits](https://opengameart.org/content/anime-girl-and-boy-portraits)，CC0。

## 玩法

游客可浏览游戏大厅和公开房间，登录后才能参加对局。在「我的好友」中输入好友昵称发申请。大厅不会自动创建房间。点击「人机练习」后创建仅自己可见的练习桌，默认补到 3 人（卡波）或 4 人（掼蛋）。刷新保留座位，主动离开由 AI 接替，无断线超时托管。掼蛋为单局打 2。卡波支持 2–8 人，52、78 或 104 张牌，规则见牌桌说明。

## 卡波 AI

[jiang-bo-yue/Cabo](https://github.com/jiang-bo-yue/Cabo/tree/143d2cf67c7221d1d1606e946db692a72932a64f) 的 v7 Actor 在独立本机 Python 进程内运行。安装脚本单独拉取固定提交，加载前核对模型 SHA-256。该提交未发现独立 LICENSE，安装包不含上游代码和权重，公开分发前需确认授权。

使用策略网络直接推理，不使用上游的全局状态评估器和搜索。发送的信息限于当前 AI 座位视图、其可记住的点数、已公开的弃牌和事件。空缺座位屏蔽，超过五人拆成两组，各自保留喊者，重复动作按平均分合并。按牌量换算剩余牌比例，允许 J、Q 在任意两个有效牌位间交换，禁止扩牌，原平台负责最终判定。模型训练的规则及牌数与平台不同，非五人适配不等同于重新训练。准备和结束看牌自动执行。推理超时或动作非法时改用规则 AI。房间标题显示最近一次 AI 决策来源。

## 游戏插件

新建 public/games/<id>/info.json、public/games/<id>/ui.js 和 games/<id>.js 后重新编译。服务端使用独立 JS 环境，按现有插件格式导出 start、view、play、bot 命名函数，仅支持内置 randomInt 导入。start 返回可 JSON 序列化的状态，turn 表示行动座位，done 表示比赛结束。view 按座位过滤私有信息，play 校验操作再更新，bot 接收过滤后的视图、座位序号及该座位记忆。每款游戏在同目录 rules.js 单独编写规则，ui.js 转导出 rules 并提供 render。大厅、候场和牌桌共用该游戏的规则。生产环境不需要 Node.js。

## 验证

- `go test ./...` 测试嵌入式规则和旧口令兼容。启动推理服务后用 `TEST_AI=http://127.0.0.1:8766 go test -count=1 -v ./...` 验证全部人数的模型对局。
- `npm ci && npm test` 运行 JS 规则测试。安装本机 Chrome 后执行 `CABO_AI_URL=http://127.0.0.1:8766 npm run smoke` 走通双账号浏览器及模型流程。
- 可设置 TEST_IMPORT 用于 Go 迁移测试、TEST_POSTGRES 用于浏览器测试。两者均需独立、可丢弃的空 PostgreSQL 测试库，会写入测试数据。勿指向生产库。
- 图标授权见 lucide-LICENSE。

## 角色与竞技

游戏大厅下方有「个人」「商城」「好友」「活动」。在「个人 → 角色装扮」中切换身形、脸型、发型与服装，拖动旋转、滚轮缩放，保存后进入掼蛋牌桌即可看到造型。商城可以试穿，购买永久解锁，另点保存才会穿戴。掼蛋使用本地 Three.js 和 WebGL 2，建议开启浏览器硬件加速。拖动牌桌改变视角，滚轮缩放，右上角复位。

新玩家有 100 金币，每场比赛结束发 20 金币，卡波中途的小局不发金币，人机练习也可获得。每天按北京时间重置首局奖励，在「活动」中领取 10 金币。离开后由 AI 接管的座位不再发奖。

各游戏单独排名。卡波按整场累计牌分结算，2–8 人均可计分。并列玩家平分占用名次的基础奖励，最低分者共同获胜，全员同分记平局。AI 按与本人相同的实力参与排名，人机练习也计分，加减分按真人占比折算，非平局胜者至少加 5 分，基础分低于 2500 的玩家至少加 1 分。独赢、平局和加权胜场从新版本开始统计，历史战绩保留。近 30 天内参加过比赛且累计至少 20 场的玩家达到 100 人时，用其中前 5% 的门槛校准 10000 展示分。

掼蛋非练习房开局至少有两名真人时，整场结束才记竞技分。基础分从 0 到 10000，胜场加分从 260 线性降到 35，负场从加 25 线性降到扣 90，超过 10000 沿用这一档。参赛人数不足 20 时显示基础分。满 20 人后，取人数除以 20 向下取整对应的名次，将该名次的正基础分映射为 10000。更低的分数按比例折算，更高的保留与门槛的分差。同分并列，实际达标人数可能超过 5%。榜单门槛变化时，展示分也会变化。

用 `npm run smoke:studio` 在本机 Chrome 和临时内存库验证试穿、购买、保存、排行榜、视角与出牌动作，截图保存在 artwork 目录。

### 角色工程

在 Blender 中打开 [Atelier.blend](artwork/models/Atelier.blend) 查看两套默认造型。工程内包含面部、头发、裙装贴图。各部件按关节父子关系组织，动画由 public/avatar.js 控制。头饰和试穿选项在网页运行时组合。模型采用分件关节动画，未绑定 VRM 人形骨架。

以 scripts/atelier.py 为建模源。在项目根目录运行以下命令可重新生成网格、工程和多角度预览。生成会覆盖 Atelier.blend，请将手动编辑过的工程另存。运行网页测试需要本地 Chrome 和 Playwright。

```sh
node scripts/atelier-textures.mjs
blender -b --python-exit-code 1 --python scripts/atelier.py
node scripts/atelier-views.mjs
npm run smoke:studio
```

网页按 public/atelier.js 中的顺序读取 public/atelier.bin。两者应同时更新，再重建 Go 程序。衣橱、商品预览和牌桌共享只读几何数据。

### 角色图鉴和视角

「个人 → 角色装扮 → 角色图鉴」中有 20 套免费、整套使用的 3D 形象。旋转试穿后点「使用形象」，服务器将编号写入该玩家的衣橱。编号 0 对应原有的自由装扮。切换到「自由装扮」并保存可以换回原造型，已购物品仍保留。整套角色使用局部网格变形做坐姿和出牌，没有独立可拆换部件、招手或表情骨骼。

掼蛋默认显示牌手视角。右上角切到全景可观察四人，拖动转动镜头，左右箭头每次旋转 45°，滚轮缩放。点击「牌手视角」回到自己的座位。视角不改变操作顺序和玩家可见手牌。

模型来自 [Mint 的 CC0 合集](https://mint.gg/free-3d-models/collection/anime-and-chibi-characters)，见 [逐项出处](public/cast/CREDITS.txt)。浏览器按需加载本地文件。若要重新打包，将 [清单](artwork/models/cast.txt) 第一列对应的 GLB 放在同一文件夹，保留编号顺序，运行 `python3 scripts/pack-cast.py <文件夹>` 和 `node scripts/cast-views.mjs` 后重建 Go 程序。
