import type { Meta, StoryObj } from "@storybook/react-vite";
import { ExperimentGlyph } from "./ExperimentGlyph.tsx";

const meta: Meta<typeof ExperimentGlyph> = { component: ExperimentGlyph };
export default meta;
type Story = StoryObj<typeof ExperimentGlyph>;

export const Drifting: Story = { args: { medians: [3, 3.5, 4, 4, 5, 5, 5, 5, 6] } };
export const Improving: Story = { args: { medians: [6, 5, 5, 4, 3, 3, 2, 2, 1] } };
export const PartlyRun: Story = { args: { medians: [4.5, 5.5, 6, 6.5] } };
export const NoData: Story = { args: { medians: [] } };
export const Small: Story = { args: { medians: [3, 3.5, 4, 4, 5, 5, 5, 5, 6], size: 36 } };
