import { useEffect, useMemo, useRef, useState } from "react";
import { useBlocker, useNavigate, useParams } from "react-router";
import type { DraftInput, EngineId, Feedback, ProviderInfo, Reasoning, Status } from "../../../src/shared/types.ts";
import { planCounts, preflight, trimFollowups } from "../../../src/shared/plan.ts";
import { AppShell } from "../components/AppShell/AppShell.tsx";
import { AuditEngines } from "../components/AuditEngines/AuditEngines.tsx";
import { BackLink } from "../components/BackLink/BackLink.tsx";
import { BriefField, type Brief } from "../components/BriefField/BriefField.tsx";
import { FollowupList } from "../components/FollowupList/FollowupList.tsx";
import { ModelPicker } from "../components/ModelPicker/ModelPicker.tsx";
import { ReasoningPicker } from "../components/ReasoningPicker/ReasoningPicker.tsx";
import { RunSum } from "../components/RunSum/RunSum.tsx";
import { RunTree } from "../components/RunTree/RunTree.tsx";
import { Sidebar } from "../components/Sidebar/Sidebar.tsx";
import { SkillList, type Skill } from "../components/SkillList/SkillList.tsx";
import { TitleField } from "../components/TitleField/TitleField.tsx";
import { ApiError, api } from "../lib/api.ts";
import { useExperiments } from "../lib/experiments.tsx";
import { useModelLabels } from "../lib/models.ts";
import "./pages.css";

interface Form {
  title: string;
  models: string[];
  reasoning: Reasoning;
  brief: Brief;
  skills: Skill[];
  followups: string[];
  engines: EngineId[];
  feedback: Feedback;
  repeats: string;
  parallel: string;
}

const EMPTY: Form = {
  title: "",
  models: [],
  reasoning: "lowest",
  brief: { text: "", sourceName: null },
  skills: [],
  followups: [],
  engines: ["axe", "htmlcs", "ibm", "semantic"],
  feedback: "none",
  repeats: "3",
  parallel: "3",
};

const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : 0);

function toDraft(f: Form): DraftInput {
  return {
    title: f.title,
    setup: {
      models: f.models,
      reasoning: f.reasoning,
      brief: f.brief.text.trim() ? { text: f.brief.text, sourceName: f.brief.sourceName } : null,
      skills: f.skills,
      followups: trimFollowups(f.followups),
      audit: { engines: f.engines },
      feedback: f.feedback,
      repeats: int(f.repeats),
      parallel: int(f.parallel),
    },
  };
}

/** New experiment and editing a draft: the same form. Read-only once queued. */
export function ExperimentFormPage() {
  const { id } = useParams();
  // A different experiment is a fresh form, not an edit of this one.
  return <ExperimentForm key={id ?? "new"} id={id ?? null} />;
}

function ExperimentForm({ id }: { id: string | null }) {
  const navigate = useNavigate();
  const { experiments, refresh } = useExperiments();
  const [form, setForm] = useState<Form>(EMPTY);
  const [saved, setSaved] = useState(() => JSON.stringify(toDraft(EMPTY)));
  const [status, setStatus] = useState<Status>("draft");
  const labels = useModelLabels();
  const savedRuns = experiments.find((e) => e.id === id)?.runs ?? [];
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [loading, setLoading] = useState(id !== null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const leaving = useRef(false);
  // Set once a new form's first Save or Run has created the experiment, so a
  // retry after a failed Run updates it instead of creating another.
  const created = useRef<string | null>(null);

  useEffect(() => {
    api.providers().then(setProviders, () => setProviders([]));
    if (!id) return;
    api.experiment(id).then(
      (e) => {
        const f: Form = {
          title: e.title,
          models: e.setup.models,
          reasoning: e.setup.reasoning,
          brief: { text: e.briefText ?? "", sourceName: e.setup.brief?.sourceName ?? null },
          skills: e.setup.skills.map((k, i) => ({ name: k.name, text: e.skillTexts[i] })),
          followups: e.setup.followups,
          engines: e.setup.audit.engines,
          feedback: e.setup.feedback ?? "none",
          repeats: String(e.setup.repeats),
          parallel: String(e.setup.parallel),
        };
        setForm(f);
        setSaved(JSON.stringify(toDraft(f)));
        setStatus(e.status);
        setLoading(false);
      },
      (err) => {
        if (err instanceof ApiError && err.status === 404) setMissing(true);
        else setNote({ text: String(err.message), error: true });
        setLoading(false);
      },
    );
  }, [id]);

  const draft = useMemo(() => toDraft(form), [form]);
  const dirty = status === "draft" && JSON.stringify(draft) !== saved;
  const available = useMemo(() => new Set(providers.flatMap((p) => (p.keySet ? p.models.map((m) => m.id) : []))), [providers]);
  const problems = useMemo(() => preflight(draft, available), [draft, available]);
  const counts = planCounts({ models: form.models.length, skills: form.skills.length, feedback: form.feedback, repeats: int(form.repeats) });
  const queued = status !== "draft";

  // Unsaved changes: ask before leaving, inside the app and when closing the tab.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm("Leave without saving? Your changes to this experiment will be lost.")) blocker.proceed();
    else blocker.reset();
  }, [blocker]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setNote(null);
  };

  /** Writes the form; creates the experiment on first save. Returns its id. */
  async function persist(): Promise<string> {
    const target = id ?? created.current;
    const e = target ? await api.save(target, draft) : await api.create(draft);
    created.current = e.id;
    setSaved(JSON.stringify(draft));
    return e.id;
  }

  async function onSave() {
    setBusy(true);
    try {
      const newId = await persist();
      await refresh();
      setNote({ text: "Saved." });
      if (!id) {
        leaving.current = true;
        navigate(`/experiments/${newId}`, { replace: true });
      }
    } catch (e) {
      setNote({ text: `Couldn't save: ${e instanceof Error ? e.message : e}`, error: true });
    } finally {
      setBusy(false);
    }
  }

  async function onRun() {
    setBusy(true);
    try {
      const target = id ?? (await persist());
      await api.queue(target, draft);
      await refresh();
      leaving.current = true;
      navigate("/");
    } catch (e) {
      const msg = e instanceof ApiError && e.problems.length ? e.problems.map((p) => p.message).join(" ") : e instanceof Error ? e.message : String(e);
      setNote({ text: `Couldn't run: ${msg}`, error: true });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!id || !window.confirm("Delete this draft? Its folder is removed for good.")) return;
    setBusy(true);
    try {
      await api.remove(id);
      await refresh();
      leaving.current = true;
      navigate("/");
    } catch (e) {
      setNote({ text: `Couldn't delete: ${e instanceof Error ? e.message : e}`, error: true });
      setBusy(false);
    }
  }

  return (
    <AppShell
      sidebar={
        <Sidebar
          experiments={experiments}
          currentId={id ?? undefined}
          page={id ? null : "new"}
          currentTree={id && savedRuns.length > 0 && <RunTree experimentId={id} runs={savedRuns} modelLabel={labels.short} />}
        />
      }
    >
      <h1 className="sr">{id ? "Experiment" : "New experiment"}</h1>
      <BackLink to="/">Experiments</BackLink>
      {loading ? (
        <p className="page-muted">Loading…</p>
      ) : missing ? (
        <p className="page-error" role="alert">This experiment doesn't exist.</p>
      ) : (
        <form className="xform" onSubmit={(e) => e.preventDefault()}>
          <fieldset className="xform-fields" disabled={queued || busy}>
            <TitleField value={form.title} onChange={set("title")} />
            <ReasoningPicker value={form.reasoning} onChange={set("reasoning")} />
            <ModelPicker providers={providers} selected={form.models} onChange={set("models")} />
            <BriefField value={form.brief} onChange={set("brief")} />
            <SkillList skills={form.skills} onChange={set("skills")} />
            <FollowupList followups={form.followups} onChange={set("followups")} />
            <AuditEngines engines={form.engines} onChange={set("engines")} />
          </fieldset>
          <fieldset className="xform-fields" disabled={queued}>
            <RunSum
              counts={counts}
              feedback={form.feedback}
              repeats={form.repeats}
              parallel={form.parallel}
              onFeedback={set("feedback")}
              onRepeats={set("repeats")}
              onParallel={set("parallel")}
              problems={problems}
              busy={busy}
              note={note}
              queued={queued}
              onSave={onSave}
              onRun={onRun}
              onDelete={id ? onDelete : undefined}
            />
          </fieldset>
        </form>
      )}
    </AppShell>
  );
}
