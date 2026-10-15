import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { MOCK_RUNS } from "../../lib/mocks.ts";
import { RunTree } from "./RunTree.tsx";

const meta: Meta<typeof RunTree> = {
  component: RunTree,
  decorators: [(S) => <MemoryRouter><div style={{ width: 300, background: "var(--side)" }}><S /></div></MemoryRouter>],
  args: { experimentId: "bakery-landing-9c1e", runs: MOCK_RUNS, modelLabel: (id) => (id.includes("haiku") ? "Haiku 5.5" : "Sonnet 5.5") },
};
export default meta;
type Story = StoryObj<typeof RunTree>;

export const OpenAtCurrentRun: Story = { args: { currentRunId: "claude-code-haiku-5-5__baseline__r1" } };
export const Collapsed: Story = {};
