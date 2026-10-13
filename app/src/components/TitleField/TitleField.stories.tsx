import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { TitleField } from "./TitleField.tsx";

const meta: Meta<typeof TitleField> = { component: TitleField };
export default meta;
type Story = StoryObj<typeof TitleField>;

function Live({ initial, disabled }: { initial: string; disabled?: boolean }) {
  const [v, set] = useState(initial);
  return <TitleField value={v} onChange={set} disabled={disabled} />;
}
export const Empty: Story = { render: () => <Live initial="" /> };
export const Filled: Story = { render: () => <Live initial="Tallyboard landing page" /> };
export const ReadOnly: Story = { render: () => <Live initial="Tallyboard landing page" disabled /> };
