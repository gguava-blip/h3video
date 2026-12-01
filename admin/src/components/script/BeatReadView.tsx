import { synthesizeSceneContent, synthesizeSceneTitle } from "../../../shared/beat-scene";
import type { ScriptBeat } from "../../types/project";

/** 剧本页：只展示分场标题 + 内容，不展示分镜 clips */
export function BeatReadView({ beat }: { beat: ScriptBeat }) {
  const sceneTitle = synthesizeSceneTitle(beat);
  const sceneBody = synthesizeSceneContent(beat);

  return (
    <div className="panel" style={{ marginTop: 12, padding: 12 }}>
      <h4 style={{ margin: "0 0 8px" }}>
        场 {beat.order} · {sceneTitle}
      </h4>
      {beat.characterNames?.length ? (
        <p className="muted-line">人物：{beat.characterNames.join("、")}</p>
      ) : null}
      {beat.place || beat.scene?.timeOfDay ? (
        <p className="muted-line">
          {[beat.place, beat.scene?.timeOfDay].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      <pre className="script-chapter-textarea" style={{ whiteSpace: "pre-wrap", margin: 0 }}>
        {sceneBody || "（本分场尚无内容，请重新「原文转剧本」或补写）"}
      </pre>
    </div>
  );
}
