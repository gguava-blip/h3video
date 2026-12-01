// Shared project types. Single source of truth for server + client.
// Keep these purely data-shaped (no runtime deps).

export type ProjectMeta = {
  id: string;
  title: string;
  synopsis: string;
  createdAt: string;
  updatedAt: string;
  slug?: string;            // file-name prefix, e.g. "yyt"
};

export type Character = {
  id: string;
  name: string;
  role: string;
  appearance: string;
  personality: string;
  notes: string;
  refImagePath?: string;    // character sheet (3 views + big head)
  slug?: string;
  aliases?: string[];
  look?: string;            // short visual tag used in prompts
  faceRefs?: string[];      // user-uploaded face photos
  sheetInputHash?: string;
};

export type Scene = {
  id: string;
  name: string;
  location: string;
  timeOfDay: string;
  description: string;
  mood: string;
  refImagePath?: string;
};

export type BeatScene = {
  name: string;
  timeOfDay: string;
  description: string;
  mood: string;
  refImagePath?: string;
};

export type ClipLine = {
  speaker: string;
  speakerKind?: "character" | "ambient";
  text: string;
  cue?: string;
  offscreen?: boolean;
  channel?: "voice" | "bubble" | "live" | "audio" | "phone";
  sourceParagraphs?: number[];
};

export type ClipTake = {
  id: string;
  kind: "still" | "video";
  path: string;
  previewPath?: string;
  thumbPath?: string;
  note?: string;
  inputHash?: string;
  duration?: number;
  createdAt: string;
  jobId?: string;
};

export type BeatClip = {
  id: string;
  order: number;
  action?: string;
  speaker: string;
  dialogue: string;
  imagePrompt?: string;
  imagePath?: string;
  videoPath: string;
  videoPrompt: string;

  // new structured fields (all optional for backward compat)
  shotSize?: string;
  lines?: ClipLine[];
  cast?: string[];               // people visible in first frame, ref order
  blocking?: string;
  motion?: string;
  seconds?: number;              // 4..15
  sourceParagraphs?: number[];
  videoSourceStill?: string;     // still path this video was pinned to
  previewPath?: string;
  thumbPath?: string;
  posterPath?: string;
  frames?: string[];
  takes?: ClipTake[];
  legacy?: boolean;
  needsReview?: boolean;
  stillInputHash?: string;
  videoInputHash?: string;
  stillApprovedAt?: string;
  videoApprovedAt?: string;
  stillFixNote?: string;
  videoFixNote?: string;
  imagePromptOverride?: string;
  videoPromptOverride?: string;
};

export type ScriptBeat = {
  id: string;
  order: number;
  shotSize: string;
  place: string;
  characterNames: string[];
  action: string;
  dialogue: string;
  scene: BeatScene;
  imagePrompt: string;
  videoPrompt: string;
  imagePath: string;
  videoPath: string;
  clips?: BeatClip[];
  summary?: string;
  /** 分场标题（剧本阶段，无分镜时必填） */
  sceneTitle?: string;
  /** 分场正文：画面/动作/台词等，忠于原文（剧本阶段） */
  sceneContent?: string;
  sourceRange?: [number, number];
  history?: BeatClip[][];
};

export type EpisodeShot = {
  id: string;
  order: number;
  description: string;
  dialogue: string;
  characterIds: string[];
  sceneId: string;
  imagePrompt: string;
  videoPrompt: string;
  imagePath: string;
  videoPath: string;
};

export type EpisodeStatus = "draft" | "storyboard" | "production" | "done";

export type AdaptationSource = {
  fanqieChapterId: string;
  title: string;
  readerUrl: string;
  sourceMarkdownPath: string;
  manjuMarkdownPath?: string;
  syncedAt: string;
};

export type ScriptWarning = {
  level: "warn" | "error";
  beatOrder?: number;
  clipOrder?: number;
  code: string;
  message: string;
};

export type Episode = {
  id: string;
  index: number;
  title: string;
  logline: string;
  scriptBody: string;
  status: EpisodeStatus;
  shots: EpisodeShot[];
  beats?: ScriptBeat[];
  updatedAt: string;
  fanqieChapterId?: string;
  readerUrl?: string;
  sourceMarkdownPath?: string;
  sourceText?: string;
  sourceHash?: string;
  scriptWarnings?: ScriptWarning[];
  archive?: { beatOrder: number; clips: BeatClip[]; archivedAt: string }[];
};

export type Project = {
  meta: ProjectMeta;
  script: string;
  artStyle?: string;
  artStyleUpdatedAt?: string;
  /** 故事背景（世界观/剧情前提，供剧本与分镜 LLM 参考） */
  storyBackground?: string;
  /** 时代/年代设定（如「当代」「民国」「架空虚构近未来」） */
  era?: string;
  characters: Character[];
  scenes: Scene[];
  episodes: Episode[];
  adaptationSources?: AdaptationSource[];
  sourceReplacements?: Record<string, string>;
  schemaVersion?: number;
};

export type ProjectSummary = ProjectMeta & {
  characterCount: number;
  characterSheetCount: number;
  sceneCount: number;
  episodeCount: number;
  clipCount: number;
};
