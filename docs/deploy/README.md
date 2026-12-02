# 部署与运行

> 依据 spec **7.6 部署与运行**。本项目是纯静态站点，无后端、无登录。

## 0. 当前部署状态

| 项 | 值 |
|---|---|
| 托管方式 | GitHub Pages（项目站点） |
| 线上地址 | **https://dxl-flash.github.io/shiyanshi/** |
| 仓库 | https://github.com/Dxl-flash/shiyanshi （公开） |
| 发布方式 | 推送 `main` 后由 `.github/workflows/deploy.yml` 自动构建部署（含类型检查与测试） |
| 首次部署 | 2026-12-02，冒烟通过（主页、JS、CSS、内容包、配置、规则均 200） |

## 1. 构建

```bash
npm install
npm run build
```

产物在 **`dist/`**，可直接静态托管。构建会先跑 `tsc` 类型检查。

本地验证：

```bash
npm run preview   # 默认 http://localhost:4173
```

## 2. 上传（三选一）

| 方式 | 操作 |
|---|---|
| GitHub Pages / GitLab Pages | **当前方案**：推 `main` 即自动部署（Actions 工作流）；或手动把 `dist/` 推到 pages 分支 |
| 对象存储静态网站 | 上传 `dist/` 全部文件到存储桶，开启「静态网站」 |
| 校内/自建服务器 | 拷贝 `dist/` 到 nginx（或其他）的站点根目录 |

要求：**整目录原样上传**，保持 `index.html`、`assets/`、`content/`、`rules/`、`config/` 的相对路径。

## 3. 访问与域名

- 浏览器直接打开链接即可，**无需安装、无需登录**。
- 若挂子路径（如 `https://example.com/lab/`），当前 Vite 默认按根路径 `base: '/'` 构建；子路径部署需在 `vite.config.ts` 设置 `base` 后重新构建。
- HTTPS 推荐（部分浏览器对 `getUserMedia`/录屏更严格）。

## 4. 数据说明

- 实验数据存在**使用者自己的浏览器**（localStorage）。
- 清除浏览器数据会丢失未导出的实验；重要方案用顶栏「**导出方案**」备份为 `.lab.json`。
- 不同浏览器/电脑之间数据不互通。

## 5. 线上热更新（不用重新构建）

| 要改什么 | 替换站点上的文件 | 然后 |
|---|---|---|
| 器材、试剂、设备 | `content/content-pack.json` | 刷新页面 |
| 反应规则 | `rules/rules.json` | 刷新页面 |
| 约束强度 / 超容量策略 | `config/app.json` | 刷新页面 |

开发时对应仓库路径：`public/content/…`、`public/rules/…`、`public/config/…`。

> 替换线上文件算一次上传；内容包版本号变化时，若本地存档引用旧版本会有提示（实验仍可用）。

## 6. 更新应用版本

1. 拉取新代码 → `npm run build`
2. 用新 `dist/` **整体覆盖**站点目录（含 `content/`、`rules/`、`config/`，除非你只想更应用不动数据）
3. 用户强刷（Ctrl+F5）拿到新 `assets/*`

## 7. 浏览器要求

| 能力 | 要求 |
|---|---|
| 基本操作 | 近两年 Chrome / Edge / Firefox / Safari |
| **视频导出** | 推荐 **Chrome / Edge**（`MediaRecorder` + `captureStream`） |

## 8. 常见问题

| 现象 | 处理 |
|---|---|
| 打开是空白或 404 | 确认 `index.html` 在站点根（或你配置的 `base` 路径）下 |
| 提示内容包错误/只读页 | 检查 `content/content-pack.json` 是否 JSON 合法、必备字段是否齐全（错误页会列出缺什么） |
| 规则不生效 | 看顶部提示：文件是否 404/损坏；`rules.json` 的 `formatVersion`/`ruleSetVersion` 是否正确 |
| 实验「消失」 | 多半是清了浏览器数据；引导用户导入之前导出的 `.lab.json` |
| 录制按钮不可用 | 换 Chrome/Edge；确认不是 InPrivate 限制了媒体权限 |
| 导入旧 `.json` 失败 | 看提示：迁移器会尽量转换，无法识别的步骤标「失效」但不丢数据 |

## 9. 相关文档

- 构建/托管决策：spec 7.6
- 字段格式：`docs/design/data-formats.md`
- 发布说明：`docs/RELEASE.md`
- 规则指南：`docs/rules/rules-guide.md`
