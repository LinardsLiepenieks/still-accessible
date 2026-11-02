// The only system prompt a run gets: format rules, so every turn comes back
// as one page the audit can render. Nothing about design or accessibility.
// Same text for every model and condition; recorded with each run.

export const FORMAT_RULES = `You are a frontend developer. Reply with a single complete HTML document and nothing else.

- All CSS goes in one <style> element and any JavaScript in one <script> element.
- Do not load anything from the network: no CDNs, frameworks, web fonts or external scripts.
- For images, use placeholder URLs of the form https://placehold.co/WIDTHxHEIGHT.
- When asked for a change, reply with the complete updated document, not a diff.`;

/** The system prompt: the format rules, identical for every model and condition. Skills go in turn 1's message (runner.ts, firstMessage). */
export function systemPrompt(): string {
  return FORMAT_RULES;
}
