import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SkillList, type Skill } from "./SkillList.tsx";

const meta: Meta<typeof SkillList> = { component: SkillList };
export default meta;
type Story = StoryObj<typeof SkillList>;

function Live({ initial }: { initial: Skill[] }) {
  const [v, set] = useState(initial);
  return <SkillList skills={v} onChange={set} />;
}
export const None: Story = { render: () => <Live initial={[]} /> };
export const Two: Story = {
  render: () => <Live initial={[{ name: "accessibility", text: "Follow WCAG 2.2 AA." }, { name: "minimalism-rules", text: "Use a restrained palette of two greys and one accent. Type scale 14/18/28/44." }]} />,
};
