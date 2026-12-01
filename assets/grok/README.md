# Grok Imagine 测试产物（2026-11-28）

xAI Console「Request logs」里 **7 条 `grok-imagine-image`** 主要来自本会话里用 **Magpie `@ 127.0.0.1:3425`** 做接口联调（`curl` + 一次 `magpie tool generate_image`），不是你的广告成片。

视频走 **`grok-imagine-video`**，在 Console 里另筛；**表里 6 条视频也全是本会话 `curl` 测 `/v1/videos` 产生的**。

### 视频 6 条（与 xAI Request ID 前缀对应）

| 时间 | Request ID 前缀 | 当时 prompt / 用途 | 已保存 |
|------|-----------------|-------------------|--------|
| 02:42:14 | `ba4a012c` | 可能是带 `image` URL 的 queued 测 | 若 Magpie id 已过期则未下 |
| 02:41:56 | `266f5ad8` | `test` + `seconds: "5"` | `tests/seconds-5.mp4` |
| 02:41:55 | `fa4f9e00` | `test` + `duration: 5` 试探字段 | `tests/duration-test.mp4` |
| 02:40:50 | `aeca9349` | **`ocean waves, 3 seconds`**（成片 ~8s） | `ocean-waves*.mp4` |
| 02:40:30 | `3fceaeda` | `a cat` | `tests/cat-prompt.mp4` |
| 02:40:30 | `3829d0c7` | `a cat walking on the beach` | `tests/cat-beach_queued.mp4` |

## 已保存文件

| 文件 | 说明 |
|------|------|
| `ocean-waves-grok-imagine-8s.mp4` | 视频（同 tests/ocean-waves_8s） |
| `tests/*.mp4` | 见下方「视频 6 条」 |
| `tests/01_red-apple_curl-test.jpg` | 对应 ~02:40 段测试 |
| `tests/02_test_curl-test.jpg` | |
| `tests/03_sunset_curl-test.jpg` | ~02:41:06 |
| `tests/04_blue-square_curl-test.jpg` | ~02:44:34 |
| `tests/06_small-red-dot_magpie-tool.jpg` | ~02:45:18，**当时原图缓存**，未重新生成 |

说明：xAI 的 **Request ID**（如 `880e0ae8-…`）不能通过 Magpie 再下载历史图，除 `06_` 外其余 JPG 为 **按原测试提示词重新生成并落盘**（画面会与当时那一次不完全相同）。

## 若要少占 Grok 额度

以后联调先 `-o` 保存，或测完在 Console 里对账即可。
