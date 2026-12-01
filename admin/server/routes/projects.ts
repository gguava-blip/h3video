import {
  addCharacter,
  addEpisode,
  addScene,
  createProject,
  deleteProject,
  loadProject,
  listProjects,
  addClip,
  deleteClip,
  moveClip,
  patchBeat,
  patchClip,
  restoreClipTake,
  restoreBeatHistory,
  removeCharacter,
  removeEpisode,
  removeScene,
  setEpisodeSource,
  setScript,
  updateCharacter,
  updateEpisode,
  updateProjectMeta,
  updateScene,
} from "../store";
import { maintainProjectAssets } from "../maintenance";
import type { EpisodeStatus } from "../../shared/project";

export async function handleProjectApi(
  req: Request,
  path: string,
): Promise<Response | null> {
  const method = req.method;

  if (path === "/api/projects" && method === "GET") {
    return Response.json(await listProjects());
  }

  if (path === "/api/projects" && method === "POST") {
    const body = (await req.json()) as { title?: string; synopsis?: string };
    if (!body.title?.trim()) {
      return Response.json({ message: "请填写剧名" }, { status: 400 });
    }
    const project = await createProject({
      title: body.title,
      synopsis: body.synopsis,
    });
    return Response.json(project, { status: 201 });
  }

  const rootMatch = path.match(/^\/api\/projects\/([^/]+)$/);
  if (rootMatch) {
    const id = decodeURIComponent(rootMatch[1]);
    if (method === "GET") {
      const project = await loadProject(id);
      if (!project) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json(project);
    }
    if (method === "PATCH") {
      const body = (await req.json()) as {
        title?: string;
        synopsis?: string;
        artStyle?: string;
        storyBackground?: string;
        era?: string;
      };
      const project = await updateProjectMeta(id, body);
      if (!project) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json(project);
    }
    if (method === "DELETE") {
      const ok = await deleteProject(id);
      if (!ok) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json({ ok: true });
    }
  }

  const scriptMatch = path.match(/^\/api\/projects\/([^/]+)\/script$/);
  if (scriptMatch && method === "PUT") {
    const id = decodeURIComponent(scriptMatch[1]);
    const body = (await req.json()) as { content?: string };
    const project = await setScript(id, body.content ?? "");
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(project);
  }

  const charsMatch = path.match(/^\/api\/projects\/([^/]+)\/characters$/);
  if (charsMatch && method === "POST") {
    const id = decodeURIComponent(charsMatch[1]);
    const body = (await req.json()) as {
      name?: string;
      role?: string;
      appearance?: string;
      personality?: string;
      notes?: string;
      refImagePath?: string;
    };
    if (!body.name?.trim()) {
      return Response.json({ message: "请填写人物名" }, { status: 400 });
    }
    const result = await addCharacter(id, {
      name: body.name.trim(),
      role: body.role ?? "",
      appearance: body.appearance ?? "",
      personality: body.personality ?? "",
      notes: body.notes ?? "",
      refImagePath: body.refImagePath,
    });
    if (!result) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(result.project, { status: 201 });
  }

  const charOne = path.match(/^\/api\/projects\/([^/]+)\/characters\/([^/]+)$/);
  if (charOne) {
    const id = decodeURIComponent(charOne[1]);
    const cid = decodeURIComponent(charOne[2]);
    if (method === "PATCH") {
      const body = (await req.json()) as Record<string, unknown>;
      const project = await updateCharacter(id, cid, body);
      if (!project) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json(project);
    }
    if (method === "DELETE") {
      const project = await removeCharacter(id, cid);
      if (!project) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json(project);
    }
  }

  const scenesMatch = path.match(/^\/api\/projects\/([^/]+)\/scenes$/);
  if (scenesMatch && method === "POST") {
    const id = decodeURIComponent(scenesMatch[1]);
    const body = (await req.json()) as {
      name?: string;
      location?: string;
      timeOfDay?: string;
      description?: string;
      mood?: string;
      refImagePath?: string;
    };
    if (!body.name?.trim()) {
      return Response.json({ message: "请填写场景名" }, { status: 400 });
    }
    const result = await addScene(id, {
      name: body.name.trim(),
      location: body.location ?? "",
      timeOfDay: body.timeOfDay ?? "",
      description: body.description ?? "",
      mood: body.mood ?? "",
      refImagePath: body.refImagePath,
    });
    if (!result) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(result.project, { status: 201 });
  }

  const sceneOne = path.match(/^\/api\/projects\/([^/]+)\/scenes\/([^/]+)$/);
  if (sceneOne) {
    const id = decodeURIComponent(sceneOne[1]);
    const sid = decodeURIComponent(sceneOne[2]);
    if (method === "PATCH") {
      const body = (await req.json()) as Record<string, unknown>;
      const project = await updateScene(id, sid, body);
      if (!project) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json(project);
    }
    if (method === "DELETE") {
      const project = await removeScene(id, sid);
      if (!project) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json(project);
    }
  }

  const epsMatch = path.match(/^\/api\/projects\/([^/]+)\/episodes$/);
  if (epsMatch && method === "POST") {
    const id = decodeURIComponent(epsMatch[1]);
    const body = (await req.json()) as {
      title?: string;
      logline?: string;
      scriptBody?: string;
      index?: number;
      fanqieChapterId?: string;
      readerUrl?: string;
      sourceMarkdownPath?: string;
    };
    const project = await loadProject(id);
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    const index =
      body.index ??
      (project.episodes.length
        ? Math.max(...project.episodes.map((e) => e.index)) + 1
        : 1);
    const result = await addEpisode(id, {
      title: body.title?.trim() || `第 ${index} 集`,
      logline: body.logline ?? "",
      scriptBody: body.scriptBody ?? "",
      index,
      fanqieChapterId: body.fanqieChapterId,
      readerUrl: body.readerUrl,
      sourceMarkdownPath: body.sourceMarkdownPath,
    });
    if (!result) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(result.project, { status: 201 });
  }

  const epSource = path.match(/^\/api\/projects\/([^/]+)\/episodes\/([^/]+)\/source$/);
  if (epSource && method === "PUT") {
    const id = decodeURIComponent(epSource[1]);
    const eid = decodeURIComponent(epSource[2]);
    const body = (await req.json()) as {
      sourceText?: string;
      sourceHash?: string;
      readerUrl?: string;
      sourceMarkdownPath?: string;
      fanqieChapterId?: string;
    };
    if (typeof body.sourceText !== "string") {
      return Response.json({ message: "sourceText required" }, { status: 400 });
    }
    const project = await setEpisodeSource(id, eid, body.sourceText, {
      sourceHash: body.sourceHash,
      readerUrl: body.readerUrl,
      sourceMarkdownPath: body.sourceMarkdownPath,
      fanqieChapterId: body.fanqieChapterId,
    });
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(project);
  }

  const beatHistory = path.match(
    /^\/api\/projects\/([^/]+)\/episodes\/([^/]+)\/beats\/([^/]+)\/restore-history$/,
  );
  if (beatHistory && method === "POST") {
    const id = decodeURIComponent(beatHistory[1]);
    const eid = decodeURIComponent(beatHistory[2]);
    const bid = decodeURIComponent(beatHistory[3]);
    const body = (await req.json()) as { index?: number };
    if (typeof body.index !== "number" || body.index < 0) {
      return Response.json({ message: "index required" }, { status: 400 });
    }
    const project = await restoreBeatHistory(id, eid, bid, body.index);
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(project);
  }

  const maintenance = path.match(/^\/api\/projects\/([^/]+)\/maintenance\/assets$/);
  if (maintenance && method === "POST") {
    const id = decodeURIComponent(maintenance[1]);
    try {
      const result = await maintainProjectAssets(id);
      return Response.json(result);
    } catch (e) {
      return Response.json({ message: e instanceof Error ? e.message : String(e) }, { status: 400 });
    }
  }

  const beatPatch = path.match(/^\/api\/projects\/([^/]+)\/episodes\/([^/]+)\/beats\/([^/]+)$/);
  if (beatPatch && method === "PATCH") {
    const id = decodeURIComponent(beatPatch[1]);
    const eid = decodeURIComponent(beatPatch[2]);
    const bid = decodeURIComponent(beatPatch[3]);
    const body = (await req.json()) as import("../../shared/project").ScriptBeat;
    const project = await patchBeat(id, eid, bid, body);
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(project);
  }

  const clipsPost = path.match(/^\/api\/projects\/([^/]+)\/episodes\/([^/]+)\/beats\/([^/]+)\/clips$/);
  if (clipsPost) {
    const id = decodeURIComponent(clipsPost[1]);
    const eid = decodeURIComponent(clipsPost[2]);
    const bid = decodeURIComponent(clipsPost[3]);
    if (method === "POST") {
      const body = (await req.json()) as import("../../shared/project").BeatClip;
      const project = await addClip(id, eid, bid, body);
      if (!project) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json(project, { status: 201 });
    }
  }

  const clipMove = path.match(/^\/api\/projects\/([^/]+)\/episodes\/([^/]+)\/beats\/([^/]+)\/clips\/move$/);
  if (clipMove && method === "POST") {
    const id = decodeURIComponent(clipMove[1]);
    const eid = decodeURIComponent(clipMove[2]);
    const bid = decodeURIComponent(clipMove[3]);
    const body = (await req.json()) as { clipId?: string; direction?: "up" | "down" };
    if (!body.clipId || !body.direction) return Response.json({ message: "clipId and direction required" }, { status: 400 });
    const project = await moveClip(id, eid, bid, body.clipId, body.direction);
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(project);
  }

  const clipRestore = path.match(
    /^\/api\/projects\/([^/]+)\/episodes\/([^/]+)\/beats\/([^/]+)\/clips\/([^/]+)\/restore$/,
  );
  if (clipRestore && method === "POST") {
    const id = decodeURIComponent(clipRestore[1]);
    const eid = decodeURIComponent(clipRestore[2]);
    const bid = decodeURIComponent(clipRestore[3]);
    const cid = decodeURIComponent(clipRestore[4]);
    const body = (await req.json()) as { takeId?: string };
    if (!body.takeId) return Response.json({ message: "takeId required" }, { status: 400 });
    const project = await restoreClipTake(id, eid, bid, cid, body.takeId);
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(project);
  }

  const clipPatch = path.match(
    /^\/api\/projects\/([^/]+)\/episodes\/([^/]+)\/beats\/([^/]+)\/clips\/([^/]+)$/,
  );
  if (clipPatch && method === "PATCH") {
    const id = decodeURIComponent(clipPatch[1]);
    const eid = decodeURIComponent(clipPatch[2]);
    const bid = decodeURIComponent(clipPatch[3]);
    const cid = decodeURIComponent(clipPatch[4]);
    const body = (await req.json()) as import("../../shared/project").BeatClip;
    const project = await patchClip(id, eid, bid, cid, body);
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(project);
  }
  if (clipPatch && method === "DELETE") {
    const id = decodeURIComponent(clipPatch[1]);
    const eid = decodeURIComponent(clipPatch[2]);
    const bid = decodeURIComponent(clipPatch[3]);
    const cid = decodeURIComponent(clipPatch[4]);
    const project = await deleteClip(id, eid, bid, cid);
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json(project);
  }

  const epOne = path.match(/^\/api\/projects\/([^/]+)\/episodes\/([^/]+)$/);
  if (epOne) {
    const id = decodeURIComponent(epOne[1]);
    const eid = decodeURIComponent(epOne[2]);
    if (method === "PATCH") {
      const body = (await req.json()) as {
        title?: string;
        logline?: string;
        scriptBody?: string;
        status?: EpisodeStatus;
        index?: number;
        shots?: import("../../shared/project").EpisodeShot[];
        beats?: import("../../shared/project").ScriptBeat[];
        fanqieChapterId?: string;
        readerUrl?: string;
        sourceMarkdownPath?: string;
      };
      const project = await updateEpisode(id, eid, body);
      if (!project) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json(project);
    }
    if (method === "DELETE") {
      const project = await removeEpisode(id, eid);
      if (!project) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json(project);
    }
  }

  return null;
}
