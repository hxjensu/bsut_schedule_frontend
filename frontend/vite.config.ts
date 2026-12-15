import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

const frontendRoot = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react()],
  root: frontendRoot,
  build: {
    outDir: resolve(frontendRoot, "../app/assets/builds/admin_ui"),
    emptyOutDir: true,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: false,
        entryFileNames: "admin.js",
        assetFileNames: "admin.[ext]"
      }
    }
  }
})
