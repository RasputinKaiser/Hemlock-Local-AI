import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import {resolve} from "node:path";
export default defineConfig({plugins:[react()],base:"./",build:{outDir:"dist-os",rollupOptions:{input:resolve(process.cwd(),"os.html")}}});
