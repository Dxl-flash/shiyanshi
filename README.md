# 虚拟生物实验台

用于**生物实验教学演示**的纯前端模拟器：在拟真的实验台上拖、吸、倒、盖、贴标、开设备，操作自动记入时间线，可回放、导出方案，并一键录制**带步骤字幕**的教学视频。

- 规格：[`docs/spec/lab-simulator-spec.md`](docs/spec/lab-simulator-spec.md)（唯一事实来源）
- 文档索引：[`docs/README.md`](docs/README.md)
- 规则编写：[`docs/rules/rules-guide.md`](docs/rules/rules-guide.md)
- 部署：[`docs/deploy/README.md`](docs/deploy/README.md)
- 发布说明：[`docs/RELEASE.md`](docs/RELEASE.md)

**不内置任何真实化学反应**。反应由你按格式写进站点 `rules/rules.json`（见规则指南）；软件只负责「条件匹配 → 画面表现」。

## 运行

```bash
npm install
npm run dev      # 开发：http://localhost:5173
npm run build    # 生产构建 → dist/（可静态托管）
npm run preview  # 本地预览 dist/
```

测试：

```bash
npm run typecheck
npm test         # 单元 / 属性 / 组件
npm run test:e2e # Playwright 端到端（含视觉基线与性能）
```

推荐 Chrome / Edge（视频导出依赖浏览器录屏能力）。

## 基本用法

1. 左侧**器材库**拖入或双击放置器材（键盘：Tab 到条目后回车）。
2. 点击台上器材，右侧**属性面板**加液、设参、启停设备；场景手势与面板是同一套命令。
3. 底部**时间线**可跳转、回放、删除/恢复步骤；悬停或右键打开菜单（含**编辑字幕**）。
4. 顶栏**导出/导入方案**（`.lab.json`）；实验自动存在浏览器本地。
5. **录制教学视频**：可选回放速度、每步停留（默认 2 秒）、是否显示字幕；导出 WebM。

## 目录结构（新架构）

```
src/
├── domain/          领域层：命令、校验、重放、迁移、规则（纯函数，无 UI）
│   ├── commands.ts  命令入口（场景与面板共用）
│   ├── replay.ts    动作重放 + 规则重算
│   ├── rules.ts     规则加载 / E-001～012 校验 / 匹配与表现
│   ├── migrate.ts   旧存档 v1 → v2
│   └── archive.ts   存档 v2 读写
├── engine/store.ts  状态仓：订阅、撤销重做、本地存储、字幕覆盖
├── canvas/          拟真绘制：几何、液面、设备动画、规则表现 effects
├── components/      界面：器材库 / 工具条 / 属性面板 / 时间线 / 录制弹窗
├── interaction/     场景手势与工具会话（移液、倾倒……）
└── recorder/        视频录制（时间轴、字幕、停留）
public/
├── content/content-pack.json   器材与试剂（加条目改这里）
├── rules/rules.json            反应规则（写规则改这里）
└── config/app.json             全局约束配置
```

## 如何加器材 / 试剂（只改配置）

编辑 **`public/content/content-pack.json`**，保存后刷新页面即可，**不用改 TypeScript**。

```jsonc
// 加一种试剂：reagents 数组里追加
{ "id": "naoh", "name": "氢氧化钠", "shortName": "NaOH", "color": "#e8eef5",
  "appearance": "clear", "bottleVolumeUl": 500000, "source": "builtin" }

// 加一种摇瓶规格：containers 数组里追加（几何字段见 data-formats §1.3）
{ "id": "flask-2500", "name": "2500 mL 摇瓶", "kind": "flask", "capacityMl": 2500, ... }
```

- 字段级说明：[`docs/design/data-formats.md`](docs/design/data-formats.md) §1
- 非法包会进只读错误页并列出缺失项，不会白屏
- 线上更新：替换站点 `content/content-pack.json` 后刷新，无需重新构建

界面内也可**新建自定义试剂**（随方案导出）：器材库 →「＋ 新建试剂」。

## 如何加反应规则（只改配置）

编辑站点 **`public/rules/rules.json`**（开发）或线上 `rules/rules.json`，刷新生效。

```jsonc
{
  "formatVersion": 1,
  "ruleSetVersion": "2026.11.30.1",
  "rules": [
    {
      "id": "demo-red",
      "name": "甲遇乙变红（假想）",
      "when": { "op": "addLiquid", "targetHas": ["compound-b"], "reagentId": "compound-a" },
      "then": [ { "type": "colorChange", "color": "#e74c3c", "durationSec": 0 } ]
    }
  ]
}
```

- 完整格式、11 种表现、7 种触发操作、常见错误：[`docs/rules/rules-guide.md`](docs/rules/rules-guide.md)
- 示例：[`docs/rules/example-rules.json`](docs/rules/example-rules.json)
- 规则缺失/损坏 → 空规则集运行并提示，不影响实验台
- 线上更新：替换 `rules/rules.json` 后刷新，无需重新构建

## 已知边界

- 视频导出依赖 `MediaRecorder` + canvas 录屏，推荐 Chrome / Edge；得到 WebM
- 实验数据在浏览器 localStorage；**清除浏览器数据会丢失**，重要方案请「导出方案」备份
- 纯前端单机版：无账号、无云端同步
- 不仿真时间：设备无倒计时；「等待说明」只是时间线上的文字步骤（D-09）
- 离心机面板上的 `minutes` 仅展示/可记录，**不倒计时**（见 data-formats §1.6）
- 首版不内置真实反应；规则示例均为「假想」演示
- 全局配置（约束强度等）在 `config/app.json`，首版无设置界面（D-51）
