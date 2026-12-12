import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
  resolve: {
    conditions: ["react-server"],
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  ssr: {
    resolve: {
      conditions: ["react-server"],
    },
  },
});
