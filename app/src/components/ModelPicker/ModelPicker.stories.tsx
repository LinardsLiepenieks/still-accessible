import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { ModelPicker } from "./ModelPicker.tsx";
import { MOCK_PROVIDERS } from "../../lib/mocks.ts";

const meta: Meta<typeof ModelPicker> = {
  component: ModelPicker,
  decorators: [(S) => <MemoryRouter><S /></MemoryRouter>],
};
export default meta;
type Story = StoryObj<typeof ModelPicker>;

function Live({ initial, providers = MOCK_PROVIDERS }: { initial: string[]; providers?: typeof MOCK_PROVIDERS }) {
  const [v, set] = useState(initial);
  return <ModelPicker providers={providers} selected={v} onChange={set} />;
}
export const TwoSelected: Story = { render: () => <Live initial={["claude-opus-5-5", "claude-sonnet-5-5"]} /> };
export const NoKeys: Story = { render: () => <Live initial={[]} providers={MOCK_PROVIDERS.map((p) => ({ ...p, keySet: false, keyHint: null }))} /> };
export const KeyRemovedAfterPicking: Story = { render: () => <Live initial={["gpt-5"]} /> };
