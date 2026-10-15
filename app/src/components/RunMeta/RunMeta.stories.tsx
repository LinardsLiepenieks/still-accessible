import type { Meta, StoryObj } from "@storybook/react-vite";
import { MOCK_RUN } from "../../lib/mocks.ts";
import { RunMeta } from "./RunMeta.tsx";

const meta: Meta<typeof RunMeta> = { component: RunMeta };
export default meta;
type Story = StoryObj<typeof RunMeta>;

export const Done: Story = { args: { run: MOCK_RUN, modelLabel: "Haiku 5.5" } };
export const Failed: Story = {
  args: { run: { ...MOCK_RUN, status: "failed", ended: "error", error: { kind: "rate_limit", status: 429, message: "Usage limit reached.", turn: 3 } }, modelLabel: "Haiku 5.5" },
};
