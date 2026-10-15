import type { Meta, StoryObj } from "@storybook/react-vite";
import { FindingList } from "./FindingList.tsx";
import { MOCK_TURN_AUDIT } from "../../lib/mocks.ts";

const meta: Meta<typeof FindingList> = {
  component: FindingList,
  decorators: [(S) => <div style={{ maxWidth: 560, padding: 24 }}><S /></div>],
};
export default meta;
type Story = StoryObj<typeof FindingList>;

/** Two engines' violations, carried, new and a regression, one fixed and one gone since turn 1, a best-practice finding not counted, a blocked font, and an engine not built yet. */
export const Findings: Story = { args: { audit: MOCK_TURN_AUDIT } };
export const NoViolations: Story = { args: { audit: { ...MOCK_TURN_AUDIT, cell: 0, engines: MOCK_TURN_AUDIT.engines.map((e) => ({ ...e, findings: [], externalRequests: [] })) } } };
export const AuditFailed: Story = { args: { audit: { ...MOCK_TURN_AUDIT, cell: "error", engines: [{ ...MOCK_TURN_AUDIT.engines[0], status: "error", error: "Timeout 30000ms exceeded.", findings: [] }] } } };
export const Waiting: Story = { args: { audit: { turn: 2, cell: null, engines: [], identity: null, layout: null } } };
/** Turn 1, so nothing to compare with. */
export const FirstTurn: Story = { args: { audit: { ...MOCK_TURN_AUDIT, turn: 1, identity: null } } };
export const ComparisonFailed: Story = { args: { audit: { ...MOCK_TURN_AUDIT, identity: { ...MOCK_TURN_AUDIT.identity!, status: "error", error: "turn 1's axe audit failed." } } } };
