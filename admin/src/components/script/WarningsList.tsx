import type { ScriptWarning } from "../../types/project";

export function WarningsList({ warnings }: { warnings: ScriptWarning[] }) {
  if (!warnings.length) return null;
  return (
    <div className="alert alert-error" style={{ marginTop: 12 }}>
      <strong>剧本校验</strong>
      <p className="page-desc" style={{ margin: "4px 0 8px" }}>
        AI 转剧本后的提示（如缺分场标题、原文未覆盖）；不影响下方已保存的分场正文阅读。
      </p>
      <ul>
        {warnings.map((w, i) => (
          <li key={i}>
            [{w.level}] {w.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
