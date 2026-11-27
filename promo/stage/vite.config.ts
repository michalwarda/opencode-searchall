import { resolve } from "node:path"
import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

// Builds the recording stage. The two modules OpenCode provides to plugins at runtime are swapped for stand-ins.
export default defineConfig({
  root: __dirname,
  plugins: [solid()],
  resolve: {
    alias: {
      "@opencode/plugin/gui": resolve(__dirname, "stub-gui.ts"),
      "@opencode/plugin/rpc": resolve(__dirname, "stub-rpc.ts"),
    },
  },
  build: { outDir: resolve(__dirname, "dist"), emptyOutDir: true },
})
