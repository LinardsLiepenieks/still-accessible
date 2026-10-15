import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProviderKeyField } from "./ProviderKeyField.tsx";
import { MOCK_CLAUDE_CODE, MOCK_PROVIDERS } from "../../lib/mocks.ts";

const meta: Meta<typeof ProviderKeyField> = { component: ProviderKeyField, args: { onSave: async () => {} } };
export default meta;
type Story = StoryObj<typeof ProviderKeyField>;

export const KeySet: Story = { args: { provider: MOCK_PROVIDERS[0] } };
export const NoKey: Story = { args: { provider: MOCK_PROVIDERS[1] } };
export const SaveFails: Story = { args: { provider: MOCK_PROVIDERS[1], onSave: async () => { throw new Error("Couldn't write .env."); } } };

const models = (ok: boolean) => MOCK_PROVIDERS[0].models.map((m) => ({ id: m.id, available: ok }));
export const Connected: Story = { args: { provider: MOCK_PROVIDERS[0], check: { status: "ok", message: null, models: models(true) }, onCheck: () => {} } };
export const ConnectedSomeMissing: Story = {
  args: { provider: MOCK_PROVIDERS[0], check: { status: "ok", message: null, models: models(true).map((m, i) => ({ ...m, available: i !== 2 })) }, onCheck: () => {} },
};
export const Checking: Story = { args: { provider: MOCK_PROVIDERS[0], checking: true } };
export const InvalidKey: Story = { args: { provider: MOCK_PROVIDERS[0], check: { status: "invalid", message: "The provider rejected this key.", models: models(false) }, onCheck: () => {} } };
export const Unreachable: Story = { args: { provider: MOCK_PROVIDERS[0], check: { status: "unreachable", message: "Couldn't reach the provider.", models: models(false) }, onCheck: () => {} } };
export const ClaudeCodeSignedIn: Story = { args: { provider: MOCK_CLAUDE_CODE } };
export const ClaudeCodeSignedOut: Story = { args: { provider: { ...MOCK_CLAUDE_CODE, keySet: false, keyHint: null } } };
