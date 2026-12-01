import { Link } from "react-router-dom";

export function Home() {
  return (
    <>
      <h1 className="page-title">漫剧工作流</h1>
      <p className="page-desc">
        多剧集管理：每部剧维护剧本、人物、场景与分集创作；基础能力负责 Magpie / token01
        出图出片，成片默认落在 assets/studio/。左侧剧集库列出全部剧集，点名称即可进入。
      </p>
      <div className="home-cards">
        <Link to="/projects" className="home-card">
          <h3>剧集库</h3>
          <p>新建 / 删除剧；左侧栏同步显示全部剧集快捷入口。</p>
        </Link>
        <Link to="/tools" className="home-card">
          <h3>基础能力</h3>
          <p>图像生成与视频生成，不绑定单剧。</p>
        </Link>
      </div>
    </>
  );
}
