import { NavLink, Outlet } from "react-router-dom";

export function BasicTools() {
  return (
    <>
      <h1 className="page-title">基础能力</h1>
      <p className="page-desc">
        通用图像 / 视频生成（Magpie、token01），不绑定某一剧；分镜内生成请进单剧的剧集创作。
      </p>
      <nav className="subnav">
        <NavLink
          to="/tools/image"
          className={({ isActive }) => (isActive ? "active" : "")}
        >
          图像生成
        </NavLink>
        <NavLink
          to="/tools/video"
          className={({ isActive }) => (isActive ? "active" : "")}
        >
          视频生成
        </NavLink>
      </nav>
      <Outlet />
    </>
  );
}
