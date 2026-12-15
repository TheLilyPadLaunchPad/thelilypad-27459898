import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import { requirePublicEnvironment } from "./scripts/requirePublicEnvironment";

// https://vitejs.dev/config/
export default defineConfig(({ mode, command }) => {
  // Only gate production (publish) builds. Preview/dev builds are run by the
  // platform with their own wrapper config that supplies connection settings
  // separately, so blocking them here breaks the preview.
  if (command === "build" && mode === "production") {
    requirePublicEnvironment({
      ...loadEnv(mode, process.cwd(), "VITE_"),
      ...Object.fromEntries(
        Object.entries(process.env).filter(([key]) => key.startsWith("VITE_")),
      ),
    });
  }
  return ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    nodePolyfills({
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
      protocolImports: true,
    }),
    react(),
    mode === "development" && componentTagger(),

  ].filter(Boolean),
  optimizeDeps: {
    include: [
      "@metaplex-foundation/mpl-hybrid",
      "@metaplex-foundation/umi",
      "@metaplex-foundation/mpl-core",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // Resolve the browser package directly; preview externalizes Node built-ins.
      buffer: path.resolve(__dirname, "node_modules/buffer"),
      // Polyfill Node.js core modules as required by Irys SDK documentation
      crypto: "crypto-browserify",
      stream: "stream-browserify",
      os: "os-browserify/browser",
      path: "path-browserify",
    },
  },
  ssr: {
    noExternal: ["@metaplex-foundation/mpl-hybrid"],
  },
  build: {
    target: "esnext",
    rollupOptions: {
      output: {
        manualChunks: {
          // Separate heavy vendor libraries into their own chunks
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-charts": ["recharts"],
          "vendor-framer": ["framer-motion"],
          "vendor-gsap": ["gsap"],
          "vendor-solana": [
            "@solana/web3.js",
            "@solana/spl-token",
          ],
          "vendor-metaplex": [
            "@metaplex-foundation/umi",
            "@metaplex-foundation/mpl-core",
            "@metaplex-foundation/mpl-hybrid",
          ],
          "vendor-ui": [
            "@radix-ui/react-dialog",
            "@radix-ui/react-dropdown-menu",
            "@radix-ui/react-tabs",
            "@radix-ui/react-tooltip",
            "@radix-ui/react-popover",
            "@radix-ui/react-select",
          ],
        },
      },
    },
  },
  });
});

