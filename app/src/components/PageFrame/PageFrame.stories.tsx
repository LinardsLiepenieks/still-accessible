import type { Meta, StoryObj } from "@storybook/react-vite";
import { PageFrame } from "./PageFrame.tsx";

const meta: Meta<typeof PageFrame> = { component: PageFrame };
export default meta;
type Story = StoryObj<typeof PageFrame>;

const page = `<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h1>Rye &amp; Crumb</h1><p>Open 7–15, Tuesday to Sunday.</p></body></html>`;
export const Page: Story = { args: { src: `data:text/html,${encodeURIComponent(page)}`, title: "Turn 1 page", height: 240 } };
export const ScaledFromDesktop: Story = { args: { src: `data:text/html,${encodeURIComponent(page)}`, title: "Turn 1 page", height: 320, pageWidth: 1280 } };
