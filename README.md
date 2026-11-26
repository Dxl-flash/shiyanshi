# 虚拟生物实验台

> 本项目正在按 `docs/spec/lab-simulator-spec.md`（v1.5）重构；规划、设计与测试文档的索引见 `docs/README.md`。下面描述的是当前 v0.1.0 的可运行版本。

一个用于生物实验操作教学模拟的前端应用。器材与试剂以配置驱动，操作过程记录为动作序列，支持撤销/重做、时间线回放、实验快照，以及一键导出操作教学视频。**当前版本不包含任何化学反应逻辑**——所有操作只改变"看得见的状态"（液面、颜色、位置、设备参数），反应规则留有空接口供后续自行添加。

## 运行

```bash
npm install
npm run dev      # 开发模式，浏览器打开 http://localhost:5173
npm run build    # 生产构建，输出到 dist/
```

## 基本用法

1. 从左侧器材库把器材拖到实验台（或双击快速放置）
2. 点击台面上的器材，在右侧面板查看属性、加液、设置参数、执行操作
3. 底部时间线记录每一步，可点击任意步骤跳转（即"实验快照"），可播放回放
4. 顶部可导出/导入实验方案（JSON），刷新页面后实验自动保存在浏览器本地
5. 点"录制教学视频"，选择速度和字幕，系统自动回放并导出 WebM 视频

## 目录结构

```
src/
├── types.ts              所有数据结构定义
├── data/items.ts         器材/设备/试剂清单（在这里加新器材）
├── engine/
│   ├── actions.ts        操作执行器与重放引擎
│   ├── rules.ts          反应规则插槽（目前为空，在这里加你的逻辑）
│   ├── store.ts          全局状态、撤销重做、本地存储
├── canvas/               拟真 Canvas 绘制（玻璃器皿、液体、设备动画）
├── components/           界面四区 + 时间线 + 工具栏
└── recorder/             视频录制与导出
```

## 如何添加新器材

在 `src/data/items.ts` 的 `ITEMS` 数组里加一条配置即可，界面会自动出现：

```ts
{
  id: 'my-item',
  name: '我的器材',
  shortName: '简称',
  category: 'consumable',   // consumable | equipment | reagent
  visual: 'flask',          // 见 types.ts 的 VisualKind
  color: '#b9d9e8',
  capacity: 50,
  unit: 'mL',
  defaultVolume: 0,
  actions: ['ADD', 'CAP'],  // 允许的操作
  desc: '说明文字',
}
```

如果要画全新外形，在 `src/canvas/drawItems.ts` 里加一个绘制函数，并注册到 `DRAWERS` 映射和 `itemBounds()`。

## 如何添加自己的反应逻辑

打开 `src/engine/rules.ts`，往 `rules` 数组里加函数。函数接收当前动作和状态，返回要修改的状态片段；返回 `null` 表示不处理。这样不用改动界面和引擎：

```ts
export const rules: Rule[] = [
  (action, state) => {
    // 例子：加入酚红后把液体标记下来（示例结构，字段可扩展）
    if (action.type === 'ADD' && action.sourceItemId === 'phenol-red') {
      return {
        instances: state.instances.map((i) =>
          i.uid === action.targetUid ? { ...i, /* 你的状态改动 */ } : i
        ),
      }
    }
    return null
  },
]
```

## 已知边界

- 视频导出依赖浏览器的 MediaRecorder + canvas.captureStream，推荐 Chrome / Edge
- 数据保存在浏览器 localStorage，清除浏览器数据会丢失实验，重要方案请用"导出方案"备份
- 目前是纯前端单机版，没有账号与云端同步
