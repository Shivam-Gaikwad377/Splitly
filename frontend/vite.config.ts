import { fileURLToPath, URL } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), "VITE_");
    return {
        plugins: [react(), tailwindcss()],

        resolve: {
            alias: {
                "@": fileURLToPath(new URL("./src", import.meta.url)),
            },
        },

        server: {
            proxy: {
                "/api": {
                    target:
                        env.VITE_DEV_API_TARGET ??
                        "https://splitly-backend-production-83346bdb.up.railway.app/",
                    changeOrigin: true,
                },
            },
        },
    };
});
