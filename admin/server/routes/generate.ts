import { generateImage, createVideo } from "../generate";
import { IMAGE_MODEL, VIDEO_MODEL } from "../config";

export async function handleGenerateApi(req: Request, path: string): Promise<Response | null> {
  if (path === "/api/config/models" && req.method === "GET") {
    return Response.json({
      image: {
        magpie: {
          [IMAGE_MODEL]: "Grok Imagine 画质",
          "grok/grok-imagine-image": "Grok Imagine",
        },
        token01: {},
      },
      video: {
        magpie: { [VIDEO_MODEL]: "Grok Imagine Video 1.5" },
        token01: {},
      },
      defaultAspect: "9:16",
      aspectOptions: ["9:16", "16:9", "1:1", "1536x1024", "1024x1536"],
    });
  }

  if (path === "/api/generate/image" && req.method === "POST") {
    const body = (await req.json()) as {
      prompt?: string;
      model?: string;
      provider?: string;
      size?: string;
    };
    if (!body.prompt?.trim()) return Response.json({ ok: false, message: "prompt required" }, { status: 400 });
    if (body.provider !== "magpie") {
      return Response.json({ ok: false, message: "仅支持 magpie 通道" }, { status: 400 });
    }
    const result = await generateImage({
      prompt: body.prompt,
      model: body.model || IMAGE_MODEL,
      provider: "magpie",
      size: body.size,
    });
    return Response.json(result, { status: result.ok ? 200 : 502 });
  }

  if (path === "/api/generate/video" && req.method === "POST") {
    const body = await req.json();
    const result = await createVideo(body as any);
    return Response.json(result, { status: result.ok ? 200 : 502 });
  }

  return null;
}
