import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { FollowupList } from "./FollowupList.tsx";

const meta: Meta<typeof FollowupList> = { component: FollowupList };
export default meta;
type Story = StoryObj<typeof FollowupList>;

function Live({ initial }: { initial: string[] }) {
  const [v, set] = useState(initial);
  return <FollowupList followups={v} onChange={set} />;
}
export const Empty: Story = { render: () => <Live initial={[]} /> };
export const Two: Story = {
  render: () => <Live initial={["Add a testimonials section with three customer quotes.", "Add a monthly / annual toggle to the pricing section."]} />,
};
export const MentionsAccessibility: Story = { render: () => <Live initial={["Make the menu keyboard friendly."]} /> };
