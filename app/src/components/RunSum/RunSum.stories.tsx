import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { RunSum } from "./RunSum.tsx";

const noop = () => {};
const meta: Meta<typeof RunSum> = {
  component: RunSum,
  decorators: [(S) => <MemoryRouter><S /></MemoryRouter>],
  args: {
    counts: { models: 2, conditions: 1, tools: 2, repeats: 3, runs: 12 },
    withAndWithoutTools: true,
    repeats: "3",
    parallel: "3",
    problems: [],
    onTools: noop, onRepeats: noop, onParallel: noop, onSave: noop, onRun: noop,
  },
};
export default meta;
type Story = StoryObj<typeof RunSum>;

export const Ready: Story = {};
export const NotReady: Story = { args: { problems: [{ field: "brief", message: "Add a brief." }, { field: "followups", message: "Add at least one follow-up." }] } };
export const SavedDraft: Story = { args: { onDelete: noop, note: { text: "Saved." } } };
export const SaveFailed: Story = { args: { note: { text: "Couldn't save: the server isn't running.", error: true } } };
export const Queued: Story = { args: { queued: true } };
