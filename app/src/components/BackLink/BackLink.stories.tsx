import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { BackLink } from "./BackLink.tsx";

const meta: Meta<typeof BackLink> = {
  component: BackLink,
  decorators: [(S) => <MemoryRouter><S /></MemoryRouter>],
};
export default meta;
type Story = StoryObj<typeof BackLink>;

export const Experiments: Story = { args: { to: "/", children: "Experiments" } };
