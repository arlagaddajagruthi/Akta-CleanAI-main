import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { createServer } from "./server";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Frontend root
  root: "client",

  base: "/",

  server: {
    host: "::",
    port: 8080,
    fs: {
      allow: [".", "../shared"],
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "server/**"],
    },
  },

  build: {
    // Output for static hosting
    outDir: "../dist/spa",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
        },
      },
    },
  },

  plugins: [
    react({
      // 🔥 THIS FIXES `_jsxDEV is not a function`
      jsxImportSource: "react",
    }),
    expressPlugin(), // dev-only backend middleware
  ],

  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./client"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
}));

/**
 * Dev-only Express integration
 * Will NOT run in production build
 */
function expressPlugin(): Plugin {
  return {
    name: "express-plugin",
    apply: "serve", // IMPORTANT: dev only
    configureServer(server) {
      const app = createServer();
      server.middlewares.use(app);
    },
  };
}
