import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { Dashboard } from "./Dashboard.tsx";
import { MOCK_SUMMARIES } from "../../lib/mocks.ts";

const meta: Meta<typeof Dashboard> = {
  component: Dashboard,
  decorators: [(S) => <MemoryRouter><S /></MemoryRouter>],
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof Dashboard>;

export const DraftsAndQueued: Story = { args: { experiments: MOCK_SUMMARIES } };
export const Empty: Story = { args: { experiments: [] } };
