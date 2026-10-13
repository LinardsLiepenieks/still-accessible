import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { ExperimentsProvider } from "./lib/experiments.tsx";
import { ExperimentFormPage } from "./pages/ExperimentFormPage.tsx";
import { ExperimentsPage } from "./pages/ExperimentsPage.tsx";
import { ModelsPage } from "./pages/ModelsPage.tsx";
import "./styles/tokens.css";
import "./pages/pages.css";

const router = createBrowserRouter([
  { path: "/", element: <ExperimentsPage /> },
  { path: "/new", element: <ExperimentFormPage /> },
  { path: "/experiments/:id", element: <ExperimentFormPage /> },
  { path: "/models", element: <ModelsPage /> },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ExperimentsProvider>
      <RouterProvider router={router} />
    </ExperimentsProvider>
  </StrictMode>,
);
