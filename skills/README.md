# Skill conditions

One `.md` file per experiment condition, in `conditions/`. Add them to an experiment through the form's **Skills** section. The no-skill baseline is the harness's own condition and needs no file.

`node skills/build.ts` rebuilds everything from pinned upstream commits (listed in `manifest.json`):

| Condition | Skill | Accessibility |
|---|---|---|
| `gv` | none | Guriţă & Vatavu's requirement list |
| `frontend-design-stripped` / `frontend-design` / `frontend-design-stripped-gv` | anthropics/skills frontend-design | none / its own clause / G&V |
| `ui-ux-pro-max-stripped` / `ui-ux-pro-max` / `ui-ux-pro-max-stripped-gv` | ui-ux-pro-max rule files (`quick-reference.md`, `pro-rules.md`) | none / its own / G&V |
| `better-ui` / `better-ui-accessibility` / `better-ui-gv` | jakubkrehel better-ui (+ better-accessibility and better-colors `contrast.md`) | none / its own module / G&V |

- **Text only.** A skill is its markdown, joined in order with each file's path as a comment. Scripts and data files are left out, so every model gets the same words.
- **Stripping is mechanical and asserted.** frontend-design loses one clause. ui-ux-pro-max loses every section headed Accessibility and every rule whose name says accessible/accessibility. Rules the authors named otherwise stay. An upstream change that moves a cut fails the build. `diffs/` shows exactly what each strip removed.
- **better-ui needs no strip.** Its author keeps accessibility in the separate better-accessibility skill, which `better-ui-accessibility` adds. better-accessibility hands contrast to better-colors, so that skill's `contrast.md` is added too, and only that file: the rest of better-colors is palette design.
- `manifest.json` records each condition's files, word count and sha256. The harness records the same hash per run.
