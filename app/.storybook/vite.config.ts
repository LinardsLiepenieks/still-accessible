// Storybook gets plain React: no API. Stories use mock data only.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({ plugins: [react()] });
