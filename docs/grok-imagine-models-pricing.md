# Grok Imagine：图像 vs 视频模型（Magpie `3425` + xAI 官方价）

**数据来源（未再调用生成接口，零积分消耗）：**

- xAI：[developers/pricing](https://docs.x.ai/developers/pricing)、[models](https://docs.x.ai/developers/models)
- Magpie：`magpie tools generate_image|generate_video`、`~/.cache/magpie/models.json` 元数据、**仅**用空 prompt 探测 model 是否被接受（未等成片）
- 本机 Grok provider：`~/.config/magpie/providers.json` 中 `hiddenVideomakers: ["grok-imagine-video"]`（UI 可能藏旧名，API 仍可用）

官方价以 **Console 预付 API 额度** 为准；你经 Magpie 走 **Grok 订阅** 时，Console 显示请求但 Magpie usage 常 `priced: false`（吃 **7 天订阅池**，不一定按下列美元逐项扣）。若改用纯 API Key，则按下表。

---

## 1. 架构区别（图 vs 视频）

| 维度 | 图像 | 视频 |
|------|------|------|
| Magpie 端点 | `POST /v1/images/generations`、`/v1/images/edits` | `POST /v1/videos`，`GET .../content` |
| 返回形态 | 同步 **JPEG base64**（`b64_json`） | 异步 **任务 id** → 轮询 → **MP4 流** |
| 计费单位（API） | **每张**输出图（+ 可选参考图按张） | **每秒**成片时长 × 分辨率档 |
| 典型耗时 | 数秒～约 20s | 数十秒～数分钟 |
| 时长/画幅 | `size`、宽高比、部分模型 `resolution` 1K/2K/4K | `seconds` **1–15**（字符串）、`size` 比例或 `1280x720` 等 → 480p/720p/1080p |
| 图生 | `reference_images` / edits | `image` 首帧、`reference_images`（部分模型） |
| 能力 | 文生图、编辑、多图合成 | 文生视频、图生视频；1.5 支持 **audio** 参考；旧 `grok-imagine-video` 还支持 **video** 输入（编辑/延展类） |

---

## 2. Magpie (`127.0.0.1:3425`) 认识的 Imagine 模型

调用时写 **`grok/<slug>`**（provider 前缀 + xAI 模型 id）。

### 2.1 图像

| Magpie `model` | xAI 日志名 | 定位 | 本机接受 |
|----------------|------------|------|----------|
| `grok/grok-imagine-image` | `grok-imagine-image` | 默认便宜档，1K/2K | ✅ |
| `grok/grok-imagine-image-quality` | `grok-imagine-image-quality` | 高保真（官方曾规划退役，见下） | ✅ |
| `grok/grok-imagine-image-2.0` | `grok-imagine-image-2.0` | 新旗舰图模，**quality 分 Low/Medium**，`auto` 策略 | ✅ |

- `GET /v1/models` **不列出** 以上条目；省略 `model` 时 Magpie 默认 **`grok-imagine-image`**。
- Magpie `generate_image` 还支持 `n`、`quality`、`resolution`、`complexity` 等；**多数 Grok 项对 GPT Image 专用参数无效**。

### 2.2 视频

| Magpie `model` | xAI 日志名 | 定位 | 本机接受 |
|----------------|------------|------|----------|
| `grok/grok-imagine-video` | `grok-imagine-video` | 经典视频线，480p/720p | ✅（provider 里可能 UI 隐藏） |
| `grok/grok-imagine-video-1.5` | `grok-imagine-video-1.5` | **Magpie CLI 当前默认**；480p/720p/1080p；可 audio 参考 | ✅ |
| `grok/grok-imagine-video-1.5-lite` | `grok-imagine-video-1.5-lite` | 便宜线，最高 1080p 价仍低于 1.5 标档 | ✅ |

视频 **不能** 打 `/v1/images/generations`（400）。

---

## 3. 官方 API 价格对比（美元，摘自 xAI pricing 页结构）

> 详细以 [docs.x.ai/developers/pricing](https://docs.x.ai/developers/pricing) 为准；分辨率/quality 档会改变单价。

### 3.1 图像（按 **张**）

| 模型 | 参考图输入 | 输出（典型） |
|------|------------|--------------|
| **grok-imagine-image** | $0.002 / img | **$0.02 / img**（1K 或 2K） |
| **grok-imagine-image-2.0** | $0.01 / img | Low：1K **$0.04**、1.5K **$0.05**、2K **$0.06**；Medium：1K **$0.06**、1.5K **$0.07**、2K **$0.08** |
| **grok-imagine-image-quality** | （见官方） | 约 **$0.05@1K / $0.07@2K** 量级；**2026-11-02 前后官方标为退役/并入 2.0**，以 Console 为准 |

**一张图 vs 一段视频（量级）：** 最便宜图 **约 $0.02**；**8 秒 720p** 用 `grok-imagine-video` 约 **8 × $0.07 ≈ $0.56**（**约为一张图的 ~28 倍**）。

### 3.2 视频（按 **秒** × 分辨率）

| 模型 | 媒体输入 | 480p / sec | 720p / sec | 1080p / sec |
|------|----------|-------------|-------------|--------------|
| **grok-imagine-video** | $0.002/img 或 $0.01/sec（video 输入） | **$0.05** | **$0.07** | （定价页未列 1080p，以 Console 为准） |
| **grok-imagine-video-1.5** | $0.01 / img | **$0.08** | **$0.14** | **$0.25** |
| **grok-imagine-video-1.5-lite** | $0.01 / img | **$0.02** | **$0.03** | **$0.14** |

**同一段 10 秒 720p 粗算：**

| 模型 | 10s 费用 |
|------|----------|
| video | $0.70 |
| video-1.5 | $1.40 |
| video-1.5-lite | $0.30 |
| imagine-image（对比：10 张图） | $0.20 |

### 3.3 模型能力 vs 价差（怎么选）

| 选型 | 适合 | 相对成本 |
|------|------|----------|
| `grok-imagine-image` | 分镜草图、大量试 prompt | 图：**最低** |
| `grok-imagine-image-2.0` Medium | 正式静帧、要细节/新比例（21:9 等） | 图：约为 base 的 **2–4×** |
| `grok-imagine-image-quality` | 历史兼容；新案优先 **2.0** | 介于 base 与 2.0 之间（退役中） |
| `grok-imagine-video-1.5-lite` | 社交短视频、试镜头 | 视频：**最便宜** |
| `grok-imagine-video` | 默认兼容、无 1080p 需求 | 视频中档 |
| `grok-imagine-video-1.5` | 1080p、参考音视频 | 视频：**最贵** |

---

## 4. 走 Magpie 订阅 vs 走 xAI API Key

| 方式 | 你现在的路径 | 计费感受 |
|------|--------------|----------|
| **Magpie + Grok 登录** | `127.0.0.1:3425`，Console 见 Request logs | **7 天用量百分比**（`/v1/magpie/quotas`），不按张/秒美元显示 |
| **直连 xAI API** | `https://api.x.ai`，自有 key | 上表 **按张 / 按秒** 扣预付额度 |

对比价格时：订阅是 **打包额度**；API 是 **标价卡**。同一请求在 Console 都会出现，但「贵不贵」要看你买的是 SuperGrok 包还是纯 API。

---

## 5. 与本项目其它通道

| 通道 | 图 | 视频 | 计费 |
|------|----|------|------|
| Magpie Grok Imagine | 上表模型 | 上表模型 | Grok 订阅 / API |
| token01（靓汤默认） | `gpt-image-2.6` | `MiniMax-H3-Fast` 等 | token01 账户（见 `token01-api-recipes`） |

靓汤广告：**成片默认 token01**；Grok 用于对比画质/速度或 Magpie 一键脚本。

---

## 6. 调用速查（仍见 `magpie-grok-imagine.md`）

```bash
# 最便宜图
curl -sS -X POST http://127.0.0.1:3425/v1/images/generations \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"...","model":"grok/grok-imagine-image"}'

# Magpie 默认视频（当前 CLI 默认 1.5）
curl -sS -X POST http://127.0.0.1:3425/v1/videos \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"...","model":"grok/grok-imagine-video-1.5","seconds":"8"}'
```

---

*整理：2026-11-28；价格引自 xAI 公开 pricing 文档与第三方对账页（mem0、aipricing.guru、LiteLLM），请以 [docs.x.ai/developers/pricing](https://docs.x.ai/developers/pricing) 实时为准。*
