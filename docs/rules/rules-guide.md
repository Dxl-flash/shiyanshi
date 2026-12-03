# 反应规则编写指南

> 对应 spec **v1.13** 第 6.6 节、US-50～US-55、US-65～US-66、BR-17、BR-20、BR-22、D-63、D-77。
> **v1.1 起推荐用界面**：顶栏「规则」→ 新建/编辑/保存（立即生效）→ 可恢复默认、导出备份。手改 `rules.json` 仍可用，但本地有修改时**本地优先**。
>
> 这份文档是给**写规则的人**看的，不需要懂代码。规则的字段级格式以 `docs/design/data-formats.md` 第 3 节为准；两者冲突时以 spec 为准。

---

## 1. 规则是什么

一条规则就是一句话：

> **把甲加入含乙的容器 → 观众看到某种表现。**

- 规则是**配置数据**，不是代码。您写的是数据，软件解释执行。
- 规则只在**某一步操作发生的那一刻**触发；不会随时间自动变化。
- 规则只通过「表现库」改变画面和内容物，不能直接改写整个实验状态。
- 规则必须是确定性的：同一步操作、同一批规则，每次回放结果相同；没有随机效果。

---

## 2. 两条使用路径（v1.1）

### 路径 A：界面编辑（推荐，US-55）

1. 顶栏点 **「规则」** 打开规则管理。
2. **「＋ 新建规则」** → 填名称、操作类型、加入的是什么、目标须含、表现 → **保存**。
3. 保存写入浏览器本地（`biolab-rules-user-v1`），**立即生效**，一般不用刷新。
4. 列表里可勾选启用/停用、编辑、删除。
5. **「恢复默认」** 清掉本地修改，回到站点默认文件。
6. **「导出规则」** 下载 JSON 备份（换浏览器前建议先导出）。

校验失败时**不会保存**，会列出错误码（E-001～E-012），改好再存。

### 路径 B：手改文件（仍保留，US-50）

| 环境 | 文件 |
|---|---|
| 开发时 | `public/rules/rules.json` |
| 部署后 | 站点根目录 `rules/rules.json` |
| 可运行示例（复制即用） | `docs/rules/example-rules.json` |

改完保存 → 刷新页面 → 做那一步操作 → 看表现。**不需要重新构建**；线上替换文件本身算一次上传。

> **优先级（BR-22）**：浏览器里有本地规则时，**本地优先**，文件被忽略。要让文件生效，先在界面点「恢复默认」。
>
> 仓库里的 `public/rules/rules.json` 默认保持**空规则集**。要试示例，把 `docs/rules/example-rules.json` 的内容整份复制进去再刷新（或直接用界面路径 A）。

整个规则集只有一个版本号，写在开头：

```json
{
  "formatVersion": 1,
  "ruleSetVersion": "2026.11.26.1",
  "rules": []
}
```

- `formatVersion`：格式版本，首版填 `1`。
- `ruleSetVersion`：规则集版本；界面保存时会变成 `local-N`；它会写进存档，打开旧存档时版本不一致会提示。
- `rules`：规则数组，**顺序就是执行顺序**。

---

## 3. 一条规则由两部分组成

```json
{
  "id": "demo-a-into-b",
  "name": "示例：甲加入含乙的液体",
  "enabled": true,
  "trigger": {
    "operation": "addLiquid",
    "added": { "kind": "reagent", "reagentId": "reagent-a" },
    "target": { "allOf": ["reagent-b"] }
  },
  "effects": [
    { "type": "colorChange", "color": "#d64545", "durationSec": 2 },
    { "type": "text", "text": "甲与乙接触，产生气体", "durationSec": 4 }
  ]
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 规则标识，文件内唯一；建议用英文短横线 |
| `name` | 是 | 展示名；时间线会标注命中的规则名 |
| `enabled` | 否 | 默认 `true`；改成 `false` 可临时停用 |
| `trigger` | 是 | 什么时候检查这条规则 |
| `effects` | 是 | 观众看到什么，至少一项 |

---

## 4. 触发条件

### 4.1 操作类型（首版 7 种）

| 写什么 | 什么时候触发 |
|---|---|
| `addLiquid` | 移液枪、移液管、注射器或面板把液体加入容器时 |
| `pour` | 倾倒时 |
| `open` | 开盖时 |
| `close` | 盖盖时 |
| `loadDevice` | 容器装入设备时 |
| `startDevice` | 启动设备时 |
| `discard` | 弃去器材时 |

移动、贴标签、放置、设定参数、停止设备、取出设备**不能**触发规则（首版）。需要时扩充规则引擎。

### 4.2 加入的是什么

只对 `addLiquid` 和 `pour` 有效：

```json
{ "kind": "reagent", "reagentId": "reagent-a" }
```

```json
{ "kind": "mixture", "allOf": ["plasmid", "buffer"] }
```

- `reagent`：加入物必须是这一种试剂。
- `mixture`：加入物必须**同时含有**列出的全部成分。用于「质粒 + buffer 的复合物」。

### 4.3 目标容器里要有什么

四个数组都填试剂 id；空数组表示不限制，可以省略。

```json
{
  "target": {
    "allOf": ["cell"],
    "anyOf": [],
    "noneOf": [],
    "everAdded": []
  }
}
```

| 字段 | 含义 | 什么时候用 |
|---|---|---|
| `allOf` | 目标**现在**必须全部含有 | 「细胞里现在有质粒」 |
| `anyOf` | 目标现在至少含有其中一种 | 「含细胞或组织」 |
| `noneOf` | 目标现在不含其中任何一种 | 「不含抗生素」 |
| `everAdded` | 目标**曾经**加入过 | 成分可能已被前一条规则消耗掉 |

**`allOf` 和 `everAdded` 的区别**：`allOf` 看现在，`everAdded` 看历史（只增不减）。如果前一条规则把质粒消耗掉了，第二条要用 `everAdded` 才能判断「曾经加过质粒」。

---

## 5. 表现库

| 表现 `type` | 参数 | 观众看到什么 |
|---|---|---|
| `noChange` | 无 | 什么都不变；通常和 `text` 搭配 |
| `colorChange` | `color`、`durationSec` | 液体变色 |
| `turbidity` | `level`、`durationSec` | 变浑浊 / 变澄清 |
| `precipitate` | `color`、`amount`、`durationSec` | 瓶底出现固体 |
| `bubbles` | `intensity`、`durationSec` | 冒泡 |
| `mist` | `color`、`intensity`、`durationSec` | 瓶口冒雾/烟 |
| `temperatureHint` | `mode`、`durationSec` | 发热/发冷提示、水汽或结霜 |
| `volumeChange` | `deltaUl`、`durationSec` | 液面上升/下降 |
| `addComponent` | `reagentId` 或 `name`+`color`、`volumeUl` | 内容物新增一项 |
| `consumeComponent` | `reagentId` 或 `componentId` | 内容物移除一项 |
| `text` | `text`、`durationSec` | 场景里出现一句说明 |

参数取值：

- `color`：`#RRGGBB`，例如 `#d64545`。
- `level`：`clear` / `slight` / `moderate` / `heavy`。
- `amount`：`low` / `medium` / `high`。
- `intensity`：`low` / `medium` / `high`。
- `mode`：`hot` / `cold`。
- `durationSec`：播放秒数；`0` 表示持续到被后续表现覆盖。
- `deltaUl`：正数上升，负数下降；单位 μL。
- `volumeUl`：新增成分的体积，单位 μL。

**关于「无变化」**：规则命中但画面不变，是有效表现。它本身不出文字；要文字就再写一条 `text`。时间线仍然会标注命中了哪条规则。

---

## 6. 顺序、覆盖与体积

1. 同一步匹配多条规则时，按 `rules` 数组顺序执行。
2. 后一条规则的**同类表现**覆盖前一条（例如两次 `colorChange`，后一条的颜色生效）。
3. 规则表现可以突破体积守恒：`volumeChange` 可以凭空增减，`addComponent`/`consumeComponent` 可以增减成分。这是规则的用途。
4. 但规则表现仍受容器容量约束：超过标称容量时停在满。
5. 规则不能随机；不要指望「每次颜色略有不同」。

---

## 7. 自定义试剂

规则里的 `reagentId` 可以来自：

1. 内容包里的内置试剂；
2. 当前存档里的自定义试剂。

打开不同存档时会重新校验规则。**两边都不存在的试剂**才视为错误，跳过该条规则。给自定义试剂写规则时，确保当前实验里已经创建了它。

---

## 8. 时间怎么写

软件**不计算实验时间**：没有倒计时、时间加速、设备自动完成。

- 规则里的 `durationSec` 是**播放时间**，只影响动画和提示停留，不属于实验时间。
- 想表达「培养 12 小时」「5 分钟内加入」，在时间线上加一条**等待说明**步骤，写一句话即可。
- 不要试图用规则模拟「过一会儿再反应」；规则只在操作发生的那一刻触发。

---

## 9. 写一条规则的五个步骤

1. **想清楚场景**：「把什么加入什么，容器里原来有什么，观众看到什么」。
2. **确认试剂 id**：在内容包或当前存档里找到准确的 `id`（不是显示名）。
3. **写触发条件**：`operation`、`added`、`target`。
4. **挑表现**：从表现库选 1–3 项，按顺序写；看不见变化就用 `noChange` + `text`。
5. **保存、刷新、做操作**：看表现是否在这一步出现；不满意就改参数，重复。

---

## 10. 示例一：甲加入含乙的液体

> 完整可运行文件见 `docs/rules/example-rules.json`（使用内容包真实试剂 id：`ampicillin`、`lb-broth`、`water`）。

```json
{
  "id": "demo-a-into-b",
  "name": "示例：甲加入含乙的液体",
  "enabled": true,
  "trigger": {
    "operation": "addLiquid",
    "added": { "kind": "reagent", "reagentId": "reagent-a" },
    "target": { "allOf": ["reagent-b"] }
  },
  "effects": [
    { "type": "colorChange", "color": "#d64545", "durationSec": 2 },
    { "type": "bubbles", "intensity": "medium", "durationSec": 5 },
    { "type": "text", "text": "甲与乙接触，产生气体", "durationSec": 4 }
  ]
}
```

观众看到：颜色 2 秒渐变到红色，同时冒泡 5 秒，画面出现一句话；时间线标注「示例：甲加入含乙的液体」。

---

## 11. 示例二：转染（两步都看不到变化）

前提：质粒与 buffer 已经在同一个离心管里混好；另一个容器里有细胞。

```json
{
  "formatVersion": 1,
  "ruleSetVersion": "2026.11.26.1",
  "rules": [
    {
      "id": "transfection-1",
      "name": "质粒复合物加入细胞",
      "enabled": true,
      "trigger": {
        "operation": "addLiquid",
        "added": { "kind": "mixture", "allOf": ["plasmid", "buffer"] },
        "target": { "allOf": ["cell"] }
      },
      "effects": [
        { "type": "noChange" },
        { "type": "text", "text": "质粒复合物已加入细胞", "durationSec": 4 }
      ]
    },
    {
      "id": "transfection-2",
      "name": "加入转染试剂",
      "enabled": true,
      "trigger": {
        "operation": "addLiquid",
        "added": { "kind": "reagent", "reagentId": "transfection-reagent" },
        "target": { "allOf": ["cell", "plasmid"] }
      },
      "effects": [
        { "type": "noChange" },
        { "type": "text", "text": "加入转染试剂，转染完成", "durationSec": 4 }
      ]
    }
  ]
}
```

- 第一步：加入的是「含质粒和 buffer 的混合物」，目标是细胞 → 第一条命中，画面不变，只出文字。
- 第二步：加入转染试剂，目标里现在有细胞和质粒 → 第二条命中。
- 顺序颠倒时第二条不触发，因为目标里还没有质粒。
- 「短时间内再加入」软件不计时；需要提醒观众时，在两步之间加一条等待说明「5 分钟内加入」。

---

## 12. 常见错误

| 现象 | 原因 | 怎么改 |
|---|---|---|
| 规则不触发 | 操作类型写错 | `addLiquid` 只对应加液；倾倒要用 `pour` |
| 规则不触发 | 试剂 id 写成了显示名 | 用 `id`，例如 `lb-broth`，不是「LB 培养基」 |
| 规则不触发 | 目标条件太严 | 先用 `allOf` 最小集合；确认容器里现在有什么 |
| 第二条不触发 | 前一条把成分消耗了 | 改用 `everAdded` |
| 颜色不变 | 后面还有一条同类 `colorChange` | 检查规则顺序；后一条覆盖前一条 |
| 画面没字 | 只写了 `noChange` | 再加一条 `text` |
| 规则被跳过 | 引用了不存在的试剂/表现 | 看界面提示的规则 id 和错误码；对照第 3 节 |
| 改了规则没生效 | 浏览器缓存或没刷新 | 刷新页面；确认改的是站点根目录的 `rules/rules.json` |

规则写错时，软件会指出是哪一条、错在哪，并跳过这一条；其他规则照常工作。**整个文件**缺失或无法解析时，以空规则集运行并提示，不会弄坏实验台。

---

## 13. 发布前检查清单

- [ ] `formatVersion` 是 `1`。
- [ ] `ruleSetVersion` 已更新，且比上一版新。
- [ ] 每条规则有唯一的 `id` 和可读的 `name`。
- [ ] `operation` 在 7 种之内。
- [ ] `addLiquid`/`pour` 有 `added`；其他操作没有 `added`。
- [ ] 所有 `reagentId` 在内容包或当前存档里存在。
- [ ] 每个 `effects` 至少一项；表现类型和参数合法。
- [ ] 没有随机、没有时间驱动的意图。
- [ ] 同一步多规则时，顺序和覆盖关系符合预期。
- [ ] 用剧本四（假想规则）跑一遍：条件触发、条件不满足、未添加等价、错误隔离、回放一致。

---

## 14. 版本与存档

- 整个规则文件一个 `ruleSetVersion`，写进存档。
- 打开存档时版本不一致会提示；回放按当前规则文件计算，所以**改了规则，旧存档的表现可能变化**。
- 想要严格复现，保留当时的 `rules.json` 副本；这也是为什么版本号要写清楚。
- 规则集版本和存档版本是两回事：存档格式版本管迁移，规则集版本管表现复现。

---

## 15. 还可以扩展什么

表现库不够用时，可以加新的表现类型（spec 扩展点 X7），但每加一种都要同步改存档格式、规则引擎、测试和本指南。首版先把 11 种用熟，通常够用。
