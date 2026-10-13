import type { Meta, StoryObj } from "@storybook/react-vite";
import { FormSection } from "./FormSection.tsx";

const meta: Meta<typeof FormSection> = { component: FormSection };
export default meta;
type Story = StoryObj<typeof FormSection>;

export const Plain: Story = { args: { id: "s", title: "Skills", children: <p style={{ margin: 0 }}>Content</p> } };
export const WithExtras: Story = {
  args: {
    id: "s2",
    title: "Models",
    extras: [<span className="fsec-count">2 of 3</span>, <button type="button" className="fsec-action">Select all</button>],
    children: <p style={{ margin: 0 }}>Content</p>,
  },
};
