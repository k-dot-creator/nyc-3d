import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths so the build works from any sub-path — GitHub
  // Pages serves this project under /nyc-3d/, where absolute paths would
  // point at the domain root and 404.
  base: "./",
  server: { host: true, port: 5173 },
  build: { target: "es2022" },
});
