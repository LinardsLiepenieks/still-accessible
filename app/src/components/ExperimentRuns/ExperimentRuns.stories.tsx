import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { ExperimentRuns } from "./ExperimentRuns.tsx";
import { MOCK_RUNS, MOCK_SUMMARIES } from "../../lib/mocks.ts";

const meta: Meta<typeof ExperimentRuns> = {
  component: ExperimentRuns,
  decorators: [(S) => <MemoryRouter><S /></MemoryRouter>],
  parameters: { layout: "fullscreen" },
  args: { experimentId: "bakery-landing-9c1e", columns: 9 },
};
export default meta;
type Story = StoryObj<typeof ExperimentRuns>;

/** Three-turn runs in every state: done, running, stopped early, failed, waiting. Open a condition, then a model. */
export const Running: Story = { args: { runs: MOCK_RUNS } };
export const Finished: Story = { args: { runs: MOCK_SUMMARIES[1].runs } };
