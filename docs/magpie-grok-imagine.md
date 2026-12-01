# Magpie 调用 Grok Imagine（图 / 视频）

本机网关：**`http://127.0.0.1:3425`**（`~/.config/magpie/gateway.json` 可查 addr）。由 **Magpie** 转发到已登录的 **Grok 订阅**（`providers.json` 里 `grok`），不是 token01。

发现能力：`curl -s http://127.0.0.1:3425/ | jq .apis`

---

## 模型名称（调用时必须用这些 id）

| 用途 | `model` 字段 | 说明 |
|------|----------------|------|
| 文生图 / 编辑 | `grok/grok-imagine-image` | **默认**；省略 `model` 时 Magpie 也会选它 |
| 文生图（高质量） | `grok/grok-imagine-image-quality` | Magpie `generate_image --model` 文档里有 |
| 文生图 2.0 | `grok/grok-imagine-image-2.0` | 分 Low/Medium 分辨率计价（见定价 doc） |
| 文生视频 / 图生视频 | `grok/grok-imagine-video` | 经典线；provider 可能 UI 隐藏，API 仍可用 |
| 视频 1.5 | `grok/grok-imagine-video-1.5` | **Magpie `generate_video` 当前默认** |
| 视频 1.5 Lite | `grok/grok-imagine-video-1.5-lite` | 官方标为更便宜视频线 |

**注意：** `GET /v1/models` **不列出** Imagine 模型（那里主要是 Grok 4.x 聊天）。图/视频只走下面专用端点。

**不要混端点：** 把 `grok-imagine-video` 打到 `/v1/images/generations` 会 400。

xAI 控制台 Request logs 里显示的模型名是 **`grok-imagine-image`** / **`grok-imagine-video`** 等（无 `grok/` 前缀），与 API 的 `model` 一致。

**图像 vs 视频、全型号与 xAI 官方价对比：** 见同目录 [`grok-imagine-models-pricing.md`](./grok-imagine-models-pricing.md)（整理自 [docs.x.ai/developers/pricing](https://docs.x.ai/developers/pricing)，**未消耗额度复测**）。

---

## 一、OpenAI 兼容 HTTP（curl / Bun 脚本）

### 1. 图片

```bash
MAGPIE=http://127.0.0.1:3425

# 文生图（返回 JPEG base64）
curl -sS -X POST "$MAGPIE/v1/images/generations" \
  -H 'Content-Type: application/json' \
  -d '{
    "prompt": "你的描述",
    "model": "grok/grok-imagine-image",
    "n": 1
  }' | jq -r '.data[0].b64_json' | base64 -d > out.jpg
```

- **必填：** `prompt`（缺省 → `say what to draw in prompt`）
- **可选：** `model`、`n`（1–4）、`size`（如 `1024x1024`）、`response_format`（Grok 多数仍给 `b64_json`，`url` 常为 null）
- **编辑：** `POST /v1/images/edits`（需带原图字段；缺图 → `an edit needs the image to edit`）

### 2. 视频

```bash
# 创建任务
RESP=$(curl -sS -X POST "$MAGPIE/v1/videos" \
  -H 'Content-Type: application/json' \
  -d '{
    "prompt": "镜头与动作描述",
    "model": "grok/grok-imagine-video",
    "seconds": "5"
  }')

VID=$(echo "$RESP" | jq -r .id)
echo "task=$VID"

# 轮询直到 completed
until [ "$(curl -sS "$MAGPIE/v1/videos/$VID" | jq -r .status)" = "completed" ]; do
  sleep 5
done

# 下载 MP4（成片不在固定文件夹，必须自己拉）
curl -sS -L -o out.mp4 "$MAGPIE/v1/videos/$VID/content"
```

- **必填：** `prompt`（缺省 → `say what to film in prompt`）
- **时长：** 用字符串 **`"seconds": "5"`** 或 `"8"`（`duration` 数字字段在本机试探无效，以 `seconds` 为准）
- **图生视频：** 可加 `"image": "https://..."` 或 data URL
- **比例 / 分辨率：** `size` 如 `16:9`、`1280x720`（见 Magpie `generate_video` 帮助）
- **状态：** `queued` → `in_progress`（`progress` 0–100）→ `completed`；完成后 JSON **通常没有 url**，文件在 **`GET /v1/videos/{id}/content`**（`Content-Type: video/mp4`）

### 3. 鉴权

本机 `127.0.0.1` 上 curl **常无需** Header（Magpie 已用 Grok 登录态）。局域网或其它客户端需 **Magpie LAN key**（见 Magpie 设置 `lanKey`）：`Authorization: Bearer ...`。

---

## 二、Magpie CLI / MCP（推荐：自动 `-o` 保存）

```bash
# 图 → 直接落盘
magpie tool generate_image \
  --prompt '商业美食俯拍，靓汤' \
  --model grok/grok-imagine-image \
  -o ./assets/grok/frame.jpg

# 视频 → 落盘（慢，可能需 generation_result 再试）
magpie tool generate_video \
  --prompt '热气升腾，慢推镜头' \
  --model grok/grok-imagine-video \
  --seconds 5 \
  -o ./assets/grok/clip.mp4

# 异步未完成时
magpie tool generation_result --id '<上一步返回的 id>'
```

图还会给 **约 1 小时** 的临时 URL：

`http://127.0.0.1:3425/mcp/magpie/image/files/<hash>.jpg?t=...`

磁盘缓存（临时）：`~/.config/magpie/image-mcp/<hash>.jpg` — **不是**长期素材库。

参数全文：`magpie tools generate_image` / `magpie tools generate_video`。

---

## 三、配额与计费

```bash
curl -s http://127.0.0.1:3425/v1/magpie/quotas | jq '.data[] | select(.provider=="grok")'
```

- Imagine 图/视频走 **Grok 7 天订阅窗口**（Magpie usage 里常见 `priced: false`, `cost: 0`），**不是** Grok 4.7 聊天的 token 单价。
- xAI Console → Request logs 可对账；**不能**用 Request ID 从 Magpie 再下载历史成片，只能当时自己存。

---

## 四、和 token01（本项目默认成片）的区别

| | Magpie @ 3425 Grok Imagine | token01（见 memory `token01-api-recipes`） |
|--|--|--|
| 图 | `grok/grok-imagine-image` | **`gpt-image-2.6`**（`CLAUDE.md` 默认） |
| 视频路径 | `/v1/videos` + `/content` | `/v1/video/generations` + task 查询 |
| 落盘 | **必须自己** b64 或 `/content` 或 `magpie -o` | 按 token01 文档取 url |

靓汤正式素材：优先 token01；Grok 作对比 / 备选。

---

## 五、建议落盘目录（本项目）

```
h3video/assets/grok/          # 正式或中选成片
h3video/assets/grok/tests/   # 联调用（可删）
```

联调纪律：**一次请求 + 当场 `-o`**，避免重复打订阅额度。

---

## 六、常见错误

| 报错 | 原因 |
|------|------|
| `magpie knows no model "grok" to draw with` | model 写错；用 `grok/grok-imagine-image` |
| `magpie knows no model "grok-imagine-video" to draw with` | 视频 model 打到了 **图片** 端点 |
| video model on images endpoint | 同上；视频只用 `/v1/videos` |

---

*文档依据：2026-11-28 本机 Magpie 0.1.4952 + Grok Imagine 实测。*
