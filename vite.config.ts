import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { createServer } from "./server";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // 👇 VERY IMPORTANT
  root: "client",

  base: "/", // required for Vercel

  server: {
    host: "::",
    port: 8080,
    fs: {
      allow: [".", "../shared"],
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "server/**"],
    },
    allowedHosts: [
      "localhost",
      "127.0.0.1",
      "*.onrender.com",
      "akta-cleanai-main.onrender.com",
    ],
  },

  build: {
    // 👇 output goes to root/dist/spa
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
    apply: "serve", // ONLY dev mode
    configureServer(server) {
      const app = createServer();
      server.middlewares.use(app);
    },
  };
}
