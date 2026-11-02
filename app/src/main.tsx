import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Outlet, redirect, RouterProvider, ScrollRestoration } from "react-router";
import { ExperimentsProvider } from "./lib/experiments.tsx";
import { ExperimentFormPage } from "./pages/ExperimentFormPage.tsx";
import { ExperimentsPage } from "./pages/ExperimentsPage.tsx";
import { AgentsPage } from "./pages/AgentsPage.tsx";
import { NotFoundPage } from "./pages/NotFoundPage.tsx";
import { RunPage } from "./pages/RunPage.tsx";
import "./styles/tokens.css";
import "./pages/pages.css";

// Going back returns to where the page was scrolled.
const Root = () => (
  <>
    <ScrollRestoration />
    <Outlet />
  </>
);

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <NotFoundPage />,
    children: [
      { path: "/", element: <ExperimentsPage /> },
      { path: "/new", element: <ExperimentFormPage /> },
      { path: "/experiments/:id", element: <ExperimentFormPage /> },
      { path: "/experiments/:id/runs/:runId", element: <RunPage /> },
      { path: "/agents", element: <AgentsPage /> },
      // The runs list moved onto the dashboard.
      { path: "/experiments/:id/runs", loader: () => redirect("/") },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ExperimentsProvider>
      <RouterProvider router={router} />
    </ExperimentsProvider>
  </StrictMode>,
);
