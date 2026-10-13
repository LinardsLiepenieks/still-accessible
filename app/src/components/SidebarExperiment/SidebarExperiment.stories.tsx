import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { SidebarExperiment } from "./SidebarExperiment.tsx";

const meta: Meta<typeof SidebarExperiment> = {
  component: SidebarExperiment,
  decorators: [(S) => <MemoryRouter><div style={{ width: 300, background: "var(--side)" }}><S /></div></MemoryRouter>],
  parameters: { layout: "fullscreen" },
  args: { to: "/" },
};
export default meta;
type Story = StoryObj<typeof SidebarExperiment>;

export const Draft: Story = { args: { name: "Style specificity", status: "draft", medians: [] } };
export const Queued: Story = { args: { name: "Checkout form", status: "queued · 36 runs", medians: [] } };
export const Running: Story = { args: { name: "Tallyboard landing page", status: "42 of 48 runs", medians: [3, 3.5, 4, 4, 5, 5, 5, 5, 6], running: true } };
export const FreshlyDone: Story = { args: { name: "Spike", status: "4 runs", medians: [4.5, 5.5, 6, 6.5], fresh: true } };
export const Current: Story = { args: { name: "Style specificity", status: "draft", medians: [], current: true } };
