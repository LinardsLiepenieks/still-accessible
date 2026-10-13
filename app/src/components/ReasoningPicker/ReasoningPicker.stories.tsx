import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { Reasoning } from "../../../../src/shared/types.ts";
import { ReasoningPicker } from "./ReasoningPicker.tsx";

const meta: Meta<typeof ReasoningPicker> = { component: ReasoningPicker };
export default meta;

export const Default: StoryObj<typeof ReasoningPicker> = {
  render: () => {
    const [v, set] = useState<Reasoning>("lowest");
    return <ReasoningPicker value={v} onChange={set} />;
  },
};
