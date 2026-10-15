import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { stepBg } from "../../lib/drift.ts";
import { TurnTimeline } from "./TurnTimeline.tsx";

const meta: Meta<typeof TurnTimeline> = { component: TurnTimeline };
export default meta;
type Story = StoryObj<typeof TurnTimeline>;

function Live({ turns, coloured }: { turns: number; coloured?: boolean }) {
  const [lo, setLo] = useState(1);
  const steps = [0, 1, 1, 2, 2, 3, 3, 3, 4];
  const vals = ["2", "+1", "=", "+1", "=", "+1", "=", "+1", "="];
  return <TurnTimeline turns={turns} lo={lo} onPick={setLo} {...(coloured ? { background: (n) => stepBg(steps[n - 1]), value: (n) => vals[n - 1] } : {})} />;
}
export const BeforeTheAudit: Story = { render: () => <Live turns={3} /> };
export const NineTurns: Story = { render: () => <Live turns={9} /> };
export const WithDriftColours: Story = { render: () => <Live turns={9} coloured /> };
export const OneTurn: Story = { render: () => <Live turns={1} /> };
