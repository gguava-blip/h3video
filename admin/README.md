# 漫剧工作流管理后台

Bun API（3080）+ React（Vite 5173）。**漫剧制作走后台**，不依赖 CLI。

## 启动

```bash
cd admin
bun install
bun run dev
```

- 前端：http://127.0.0.1:5173
- API：http://127.0.0.1:3080（仅监听 127.0.0.1）

生产：

```bash
bun run build
bun run start
```

## 环境

| 变量 | 说明 |
|------|------|
| `MAGPIE_BASE` | 默认 `http://127.0.0.1:3425`（Grok 图/视频/剧本） |
| `MAGPIE_MCP_URL` | 默认 `{MAGPIE_BASE}/mcp/magpie/image` |
| `ADMIN_PORT` | 默认 `3080` |
| `FANQIE_VENV` | 番茄解码 venv，默认仓库 `.venv-fanqie` |

自检：`GET /api/system/check`

## 流程

产品主流程见仓库根目录 **[`docs/manju-workflow.md`](../docs/manju-workflow.md)**（`CLAUDE.md` 已索引）。

1. **总览**：画风 + 故事背景 + 时代（步骤 0；画风必填才能出图出片）
2. **剧本**：保存原文 → **AI 原文转剧本（仅分场 title+content，不含 clips）** → 校验 → 应用草稿
3. **人物**：脸照 + 别名 + 生成设定图（MCP `generate_image`）
4. **剧集创作**：按镜填写 cast/blocking → 场景图 → 纠正 → 视频

任务队列持久化在 `assets/studio/projects/<id>/jobs.json`。

## 数据目录

- `assets/studio/projects/<剧ID>/project.json`
- `assets/studio/images|videos|thumbs|uploads|frames|takes`

## API 摘要

- `PUT .../episodes/:id/source` 本章原文
- `PATCH .../beats/:id`、`PATCH .../clips/:id` 手工字段（资产字段由任务写入）
- `POST .../clips`、`DELETE`、`POST .../clips/move`、`POST .../clips/:id/restore`
- `POST /api/projects/:id/jobs` 批量任务：`sheet` `still` `video` `script` `beat_rewrite`
- `POST .../jobs/:id/{stop|retry|apply|adopt}`
