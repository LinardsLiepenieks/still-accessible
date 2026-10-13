import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { Button } from "./Button.tsx";

const meta: Meta<typeof Button> = {
  component: Button,
  decorators: [(S) => <MemoryRouter><S /></MemoryRouter>],
};
export default meta;
type Story = StoryObj<typeof Button>;

export const NewExperiment: Story = { args: { to: "/new", icon: "plus", children: "New experiment" } };
export const NewExperimentCurrent: Story = { args: { to: "/new", icon: "plus", current: true, children: "New experiment" } };
export const Outline: Story = { args: { children: "Start experiment" } };
export const Solid: Story = { args: { variant: "solid", children: "Run experiment" } };
export const SolidDisabled: Story = { args: { variant: "solid", disabled: true, children: "Run experiment" } };
export const Text: Story = { args: { variant: "text", children: "Save draft" } };
