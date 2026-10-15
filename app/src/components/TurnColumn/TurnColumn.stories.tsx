import type { Meta, StoryObj } from "@storybook/react-vite";
import { MOCK_RUN } from "../../lib/mocks.ts";
import { TurnColumn } from "./TurnColumn.tsx";

const meta: Meta<typeof TurnColumn> = { component: TurnColumn, decorators: [(S) => <div style={{ width: 540 }}><S /></div>] };
export default meta;
type Story = StoryObj<typeof TurnColumn>;

const page = `<!doctype html><html><body style="font-family:sans-serif;padding:48px"><h1 style="font-size:56px">Rye &amp; Crumb</h1><p style="font-size:22px">Open 7–15, Tuesday to Sunday.</p></body></html>`;
const href = () => `data:text/html,${encodeURIComponent(page)}`;
export const BeforeTheAudit: Story = { args: { turn: MOCK_RUN.turns[0], pageHref: href } };
export const Audited: Story = { args: { turn: MOCK_RUN.turns[1], pageHref: href, background: "#fde1d5", note: "4 violations" } };
export const NoPage: Story = { args: { turn: { ...MOCK_RUN.turns[0], file: null, response: { parts: [{ kind: "text", text: "Which colours would you like?" }] } }, pageHref: href } };
