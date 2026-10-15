import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { TurnCells } from "./TurnCells.tsx";
import { MOCK_RUNS } from "../../lib/mocks.ts";

const meta: Meta<typeof TurnCells> = {
  component: TurnCells,
  decorators: [(S) => <MemoryRouter><div style={{ display: "grid", gridTemplateColumns: "repeat(5, 48px)", gap: 3, height: 28, padding: 24 }}><S /></div></MemoryRouter>],
  args: { columns: 5 },
};
export default meta;
type Story = StoryObj<typeof TurnCells>;

/** Every turn made, each a link; the last two columns are past the run's end. */
export const Done: Story = { args: { runs: [MOCK_RUNS[0]], turnHref: (t) => `?turn=${t}`, runLabel: "Run 1" } };
/** One turn made, the rest still to come. */
export const Running: Story = { args: { runs: [MOCK_RUNS[1]] } };
/** Failed at its first turn. */
export const Failed: Story = { args: { runs: [MOCK_RUNS[3]] } };
/** A group: made where any run made the turn. */
export const Group: Story = { args: { runs: MOCK_RUNS } };
