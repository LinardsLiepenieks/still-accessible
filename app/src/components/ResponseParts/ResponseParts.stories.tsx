import type { Meta, StoryObj } from "@storybook/react-vite";
import { ResponseParts } from "./ResponseParts.tsx";

const meta: Meta<typeof ResponseParts> = { component: ResponseParts };
export default meta;
type Story = StoryObj<typeof ResponseParts>;

export const PageWithProse: Story = {
  args: {
    parts: [
      { kind: "thinking", text: null },
      { kind: "text", text: "Here's the updated page:" },
      { kind: "code", language: "html", file: "turn-3.html", chars: 18234 },
      { kind: "text", text: "I moved the hours into the footer." },
    ],
    pageHref: (f) => `#${f}`,
  },
};
export const VisibleThinking: Story = {
  args: { parts: [{ kind: "thinking", text: "They want a table of opening hours. Keep the header as it is." }, { kind: "code", language: "html", file: "turn-2.html", chars: 2610 }] },
};
export const NoPage: Story = { args: { parts: [{ kind: "text", text: "Sure! Which colours would you like?" }] } };
export const Empty: Story = { args: { parts: [] } };
