import Anthropic from "@anthropic-ai/sdk";

/**
 * Model for every Claude call in the app and scripts: small extraction and
 * translation jobs, so Haiku. The previous one, claude-sonnet-4-20250514,
 * was retired on 2026-06-15.
 */
export const CLAUDE_MODEL = "claude-haiku-5-5";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
  timeout: 25000, // stay inside Vercel's 30s function limit
  maxRetries: 1, // Reduce retries to avoid long waits
});

export default anthropic;

/**
 * The text of a response. Current models think by default, so the first
 * content block may be a (thinking) block rather than the answer.
 */
export function responseText(message: Anthropic.Message): string {
  return message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
}
