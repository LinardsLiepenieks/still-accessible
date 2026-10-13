import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { EngineId } from "../../../../src/shared/types.ts";
import { AuditEngines } from "./AuditEngines.tsx";

const meta: Meta<typeof AuditEngines> = { component: AuditEngines };
export default meta;
type Story = StoryObj<typeof AuditEngines>;

function Live({ initial }: { initial: EngineId[] }) {
  const [v, set] = useState(initial);
  return <AuditEngines engines={v} onChange={set} />;
}
export const All: Story = { render: () => <Live initial={["axe", "htmlcs", "ibm", "semantic"]} /> };
export const OneRemoved: Story = { render: () => <Live initial={["axe", "ibm", "semantic"]} /> };
