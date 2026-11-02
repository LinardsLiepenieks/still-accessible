import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { ModelPicker } from "./ModelPicker.tsx";
import { MOCK_AGENTS } from "../../lib/mocks.ts";

const meta: Meta<typeof ModelPicker> = {
  component: ModelPicker,
  decorators: [(S) => <MemoryRouter><S /></MemoryRouter>],
};
export default meta;
type Story = StoryObj<typeof ModelPicker>;

function Live({ initial, agents = MOCK_AGENTS }: { initial: string[]; agents?: typeof MOCK_AGENTS }) {
  const [v, set] = useState(initial);
  return <ModelPicker agents={agents} selected={v} onChange={set} />;
}
export const TwoSelected: Story = { render: () => <Live initial={["claude-code-opus-5-5", "claude-code-sonnet-5-5"]} /> };
export const NoneSignedIn: Story = { render: () => <Live initial={[]} agents={MOCK_AGENTS.map((a) => ({ ...a, signedIn: false }))} /> };
export const SignedOutAfterPicking: Story = { render: () => <Live initial={["codex-gpt-6-luna"]} /> };
