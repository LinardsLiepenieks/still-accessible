# Skill popularity snapshot

GitHub stars, read with `gh api repos/<repo>` on **2026-11-03 12:44 UTC**. This is the snapshot §4.4 cites for "selected by use". skills.sh install counts aren't used: one 21-star repo there shows 1.1M installs.

| Repo | Stars | Skill used | In the study |
|---|---:|---|---|
| anthropics/skills | 186,977 | frontend-design | ✅ |
| nextlevelbuilder/ui-ux-pro-max-skill | 144,576 | ui-ux-pro-max (rule files) | ✅ |
| addyosmani/agent-skills | 112,939 | — | ✗ general engineering skills, not design |
| Leonxlnx/taste-skill | 109,213 | Taste | ✗ its instructions are scripts; 30–45 min builds |
| pbakaus/impeccable | 101,088 | Impeccable | ✗ a router over ~40 files |
| vercel-labs/agent-skills | 33,456 | web-design-guidelines | ✗ an audit checklist fetched live |
| jakubkrehel/skills | 10,505 | better-ui + better-accessibility | ✅ the one that ships accessibility as a separate module |
| google-labs-code/stitch-skills | 8,669 | — | ✗ not checked further |
| Dammyjay93/interface-design | 5,917 | — | ✗ |
| superdesigndev/superdesign-skill | 939 | — | ✗ |

**Caveat to state in the thesis:** stars count a repository, not a skill. anthropics/skills holds many skills, so its count overstates frontend-design's own popularity. ui-ux-pro-max and Taste are single-skill repos.

Re-run before submission and keep both dates if the order changes:

    for r in anthropics/skills nextlevelbuilder/ui-ux-pro-max-skill jakubkrehel/skills Leonxlnx/taste-skill pbakaus/impeccable vercel-labs/agent-skills; do gh api repos/$r --jq '"\(.full_name)\t\(.stargazers_count)"'; done
