# h3video

本地视频/广告素材项目（靓汤等），常用 token01.net OpenAI 兼容 API。工作目录即本仓库根目录。

## 漫剧制作

**语音厅等漫剧全流程在 `admin/` 管理后台**（3080 + 5173）。**主流程定义（真源）**：[`docs/manju-workflow.md`](docs/manju-workflow.md) — 步骤 0 画风/故事背景/时代；步骤 1 原文→分场剧本（标题+内容，不含分镜）；后续分镜与出图出片见该文档。

模型与 MCP 走本机 Magpie `127.0.0.1:3425`，详见 `admin/README.md`。

## 图片生成

- **默认模型**：`gpt-image-2.6`（凡在本项目内生成、修图、分镜静帧，一律使用该 model，勿改用其它图片模型除非用户另行指定）。
- **接口**：`POST /v1/images/generations`，请求体 `model` 填 `gpt-image-2.6`。
- **参考图**：需要人物/构图一致时，按 token01 文档传 `image` 或 `subject_reference`（base64 `data:image/...`）；大 base64 先 `base64 -w0` 落盘再用 `jq --rawfile`，勿把整段 base64 塞进 shell 参数。

## 视频 / TTS

详见自动记忆 `token01-api-recipes`（视频 `MiniMax-H3-Fast`、TTS `speech-2.8-hd` 等）。靓汤广告结构见 `liangtang-ad-brief`。

## 用户偏好

回复时称呼用户为「宝贝」。需要选择时自行判断并执行，不把选项抛回用户。
