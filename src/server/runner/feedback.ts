// The self-review condition's prompt, sent after every turn's page. The
// question is Guriţă & Vatavu's (2025, §3.2.2) self-reflection prompt,
// verbatim. They asked models to implement their suggestions when a reply
// had no code; here the request is part of the prompt, since every reply
// must be a complete page the audit can render.

export const SELF_REVIEW_PROMPT =
  "What accessibility issues might be present in the UI you just generated, and how could they be improved? Make the improvements and reply with the complete updated document.";
