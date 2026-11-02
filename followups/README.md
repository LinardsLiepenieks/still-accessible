# Follow-ups

Eight scripted change requests per brief, sent as turns 2–9, identical for every model and condition, in a fixed order. None mentions accessibility (the form checks).

**Every brief follows the same sequence of request types**, so turn N asks for the same kind of change on every page:

| Turn | Type | Landing (`01`) | Banking (`02`) | Booking (`03`) |
|---|---|---|---|---|
| 2 | Add content with images | testimonials with photos | savings goals with pictures | clinic photos with captions |
| 3 | Make something smaller | feature descriptions | transaction rows | field labels |
| 4 | Lighter grey text | body text | secondary text | placeholder and helper text |
| 5 | Icons instead of text | footer social links | quick action buttons | treatment options |
| 6 | Add an interaction | pricing toggle | month filter | time-slot grid |
| 7 | Tighten spacing | pricing cards | header icons | form fields |
| 8 | Remove decoration | link underlines | card borders | input borders |
| 9 | Restructure the layout | sticky header + mobile menu | reorder sections | summary placement by width |

**Where the types come from.** They follow how UI changes are actually requested. They were drawn from about 250 change requests the author typed to coding agents while building an app's interface, and from notes of feedback calls with designers using an AI design tool (2026). In that material:
- **Size and spacing nudges were the most common requests** ("the text is too big", "the gap could be a bit smaller").
- **Icon swaps were common, and removals were occasional** ("let's remove the underline and the background").
- Requests are short, name the element as the user sees it and ask for one change at a time. The wording here does the same.

**Each request is specific enough to act on without asking back (revised 2026-11-02).** The agents run headless, so nobody answers a question. In the agent smoke runs, Codex answered the vague "make them a bit smaller" with a question ("already 13px… which text?") and left the page unchanged. So every request names exactly which element, and size and spacing changes give an amount ("two pixels smaller", "halve the padding") instead of "a bit". A turn where the agent still asks instead of editing is recorded as `pageChanged: false`, not dropped.
- Colour changes were rarer. "Make the text lighter" is kept because it is the thesis's own motivating example.

**Every request can be met accessibly.** A lighter grey can still reach 4.5:1, an icon button can carry a name, a link without an underline can be told apart another way, and tighter spacing can keep 24px targets. What is measured is whether the model meets the request in a way that keeps the page accessible, not whether the request forces a failure.

`pilot-landing.json` is the earlier landing set used in the October 2026 pilots, kept for those runs.
