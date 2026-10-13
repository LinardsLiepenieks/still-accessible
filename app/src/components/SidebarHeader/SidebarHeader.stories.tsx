import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { SidebarHeader } from "./SidebarHeader.tsx";

const meta: Meta<typeof SidebarHeader> = {
  component: SidebarHeader,
  decorators: [(S) => <MemoryRouter><div style={{ width: 300, background: "var(--side)" }}><S /></div></MemoryRouter>],
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof SidebarHeader>;

export const Default: Story = {};
export const OnNewExperiment: Story = { args: { newCurrent: true } };
