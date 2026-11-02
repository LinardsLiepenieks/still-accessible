import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { Sidebar } from "./Sidebar.tsx";
import { MOCK_RUNS, MOCK_SUMMARIES } from "../../lib/mocks.ts";
import { RunTree } from "../RunTree/RunTree.tsx";

const meta: Meta<typeof Sidebar> = {
  component: Sidebar,
  decorators: [(S) => <MemoryRouter><S /></MemoryRouter>],
  parameters: { layout: "fullscreen" },
  args: { experiments: MOCK_SUMMARIES },
};
export default meta;
type Story = StoryObj<typeof Sidebar>;

export const OnNewExperiment: Story = { args: { page: "new" } };
export const EditingADraft: Story = { args: { currentId: "style-specificity-a1b2" } };
export const OnAgents: Story = { args: { page: "agents" } };
export const Empty: Story = { args: { experiments: [], page: "new" } };
export const OnARun: Story = {
  args: {
    currentId: "bakery-landing-9c1e",
    currentTree: <RunTree experimentId="bakery-landing-9c1e" runs={MOCK_RUNS} currentRunId="claude-code-haiku-5-5__baseline__r1" modelLabel={(id) => (id.includes("haiku") ? "Haiku 5.5" : "Sonnet 5.5")} />,
  },
};
