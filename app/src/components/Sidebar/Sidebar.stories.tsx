import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { Sidebar } from "./Sidebar.tsx";
import { MOCK_SUMMARIES } from "../../lib/mocks.ts";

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
export const OnModels: Story = { args: { page: "models" } };
export const Empty: Story = { args: { experiments: [], page: "new" } };
