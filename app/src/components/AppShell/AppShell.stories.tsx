import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { AppShell } from "./AppShell.tsx";
import { Sidebar } from "../Sidebar/Sidebar.tsx";
import { MOCK_SUMMARIES } from "../../lib/mocks.ts";

const meta: Meta<typeof AppShell> = {
  component: AppShell,
  decorators: [(S) => <MemoryRouter><S /></MemoryRouter>],
  parameters: { layout: "fullscreen" },
};
export default meta;

export const Default: StoryObj<typeof AppShell> = {
  args: {
    sidebar: <Sidebar experiments={MOCK_SUMMARIES} page="new" />,
    children: <p style={{ color: "var(--muted)" }}>Page content</p>,
  },
};
