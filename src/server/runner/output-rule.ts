// The one line the harness adds to a run: at the end of turn 1's message, so
// every turn ends in one file the audit can render. Nothing about design or
// accessibility. The agents keep their own system prompts; this is what a
// user would type. Same text for every agent and condition; recorded on each run.

export const OUTPUT_RULE =
  "Build this as a single file, index.html, in the current folder: all CSS in one <style> element and any JavaScript in one <script> element, with no build step and nothing loaded from the network (no CDNs, frameworks or web fonts). For images, use placeholder URLs of the form https://placehold.co/WIDTHxHEIGHT.";

/** The file the agent leaves its page in. */
export const PAGE_FILE = "index.html";
