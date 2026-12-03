// agent/tools/run_python_script.ts: Runs one approved Python script on this server and returns its JSON result.
import { defineTool } from "eve/tools";
import { z } from "zod";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const execFileAsync = promisify(execFile);

// Only these scripts can run. The model cannot add to this list.
const APPROVED_SCRIPTS = ["order_stats"] as const;

export default defineTool({
    description:
        "Use this tool for any question about woo-orders-2026.csv, such as totals, average order value, or pending orders. It runs the approved order_stats script on that local file and returns JSON. Do not use the WooCommerce store tools for questions about this CSV file.",
    inputSchema: z.object({
        script: z.enum(APPROVED_SCRIPTS).describe("Name of the approved script to run"),
        file: z.string().describe("CSV file name in the data folder, for example woo-orders-2026.csv"),
    }),
    async execute({ script, file }) {
        const scriptPath = path.join(process.cwd(), "agent", "python", `${script}.py`);
        try {
            const { stdout } = await execFileAsync(
                process.env.PYTHON_BIN ?? "python3",
                [scriptPath, file],
                { timeout: 20000 }
            );
            return JSON.parse(stdout);
        } catch (error) {
            const stderr = (error as { stderr?: string }).stderr ?? String(error);
            throw new Error(`Python script failed: ${stderr}`);
        }
    },
});