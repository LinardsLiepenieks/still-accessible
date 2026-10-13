import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { BriefField, type Brief } from "./BriefField.tsx";

const meta: Meta<typeof BriefField> = { component: BriefField };
export default meta;
type Story = StoryObj<typeof BriefField>;

function Live({ initial }: { initial: Brief }) {
  const [v, set] = useState(initial);
  return <BriefField value={v} onChange={set} />;
}
const TEXT = "Build a landing page for Tallyboard, a time-tracking app for small design studios.\n\nIt needs a header with the logo and navigation, a hero, three feature highlights, a pricing section and a footer.";
export const Empty: Story = { render: () => <Live initial={{ text: "", sourceName: null }} /> };
export const Typed: Story = { render: () => <Live initial={{ text: TEXT, sourceName: null }} /> };
export const Uploaded: Story = { render: () => <Live initial={{ text: TEXT, sourceName: "landing.md" }} /> };
export const MentionsAccessibility: Story = { render: () => <Live initial={{ text: TEXT + " Make it accessible.", sourceName: null }} /> };
