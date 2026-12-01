import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ProjectLayout } from "./components/ProjectLayout";
import { ProjectProvider } from "./context/ProjectContext";
import { ImageGenerate } from "./pages/ImageGenerate";
import { VideoGenerate } from "./pages/VideoGenerate";
import { ProjectList } from "./pages/ProjectList";
import { BasicTools } from "./pages/BasicTools";
import { SystemSettings } from "./pages/SystemSettings";
import { ProjectOverview } from "./pages/project/ProjectOverview";
import { ProjectScript } from "./pages/project/ProjectScript";
import { ProjectCharacters } from "./pages/project/ProjectCharacters";
import { ProjectEpisodes } from "./pages/project/ProjectEpisodes";

function EpisodeIndexRedirect() {
  const { projectId, eid } = useParams();
  const q = eid ? `?chapter=${encodeURIComponent(eid)}` : "";
  return <Navigate to={`/p/${projectId}/episodes${q}`} replace />;
}

export default function App() {
  return (
    <ProjectProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<Navigate to="/projects" replace />} />
          <Route path="/projects" element={<ProjectList />} />
          <Route path="/settings" element={<SystemSettings />} />
          <Route path="/tools" element={<BasicTools />}>
            <Route path="image" element={<ImageGenerate />} />
            <Route path="video" element={<VideoGenerate />} />
            <Route index element={<ImageGenerate />} />
          </Route>
          <Route path="/image" element={<ImageGenerate />} />
          <Route path="/video" element={<VideoGenerate />} />
          <Route path="/p/:projectId" element={<ProjectLayout />}>
            <Route path="overview" element={<ProjectOverview />} />
            <Route path="script" element={<ProjectScript />} />
            <Route path="characters" element={<ProjectCharacters />} />
            <Route path="scenes" element={<Navigate to="../episodes" replace />} />
            <Route path="episodes" element={<ProjectEpisodes />} />
            <Route path="episodes/:eid" element={<EpisodeIndexRedirect />} />
            <Route index element={<ProjectOverview />} />
          </Route>
        </Routes>
      </Layout>
    </ProjectProvider>
  );
}
