import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  stories: ["../src/components/**/*.stories.tsx"],
  framework: { name: "@storybook/react-vite", options: { builder: { viteConfigPath: "app/.storybook/vite.config.ts" } } },
};
export default config;
