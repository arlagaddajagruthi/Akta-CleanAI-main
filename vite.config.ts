import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { createServer } from "./server";

export default defineConfig(({ mode }) => ({
  root: "client",
  base: "/",

  server: {
    host: "::",
    port: 8080,

    // ✅ THIS is what you asked for
    allowedHosts: [
      "localhost",
      "127.0.0.1",
      "akta-cleanai-main.onrender.com",
      ".onrender.com" // wildcard support
    ],

    fs: {
      allow: [".", "../shared"],
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "server/**"],
    },
  },

  build: {
    outDir: "../dist/spa",
    emptyOutDir: true,
  },

  plugins: [
    react({
      jsxImportSource: "react",
    }),
    expressPlugin(), // dev-only
  ],

  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./client"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
}));

function expressPlugin(): Plugin {
  return {
    name: "express-plugin",
    apply: "serve", // DEV ONLY
    configureServer(server) {
      const app = createServer();
      server.middlewares.use(app);
    },
  };
}
