import { BookOpen, ChevronDown, Plus, X } from "lucide-react";
import type { Change } from "./backend";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

export type Assignment = {
  id: string;
  title: string;
  instructions: string;
  sources: string[];
  kind: "tfng" | "general";
};

export type Answer = {
  id: string;
  assignment_id: string;
  source: string;
  location: string;
  question: string;
  attempt: string;
  correct: string;
  evidence: string;
  mistake: string;
  editable: number;
};

export type Feedback = { id: string; answer_id: string; author_name: string; body: string };
export type NotebookData = { assignments: Assignment[]; answers: Answer[]; feedback: Feedback[] };

const choices = ["True", "False", "Not Given"];
const naturalOrder = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const field = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onCancel={(event) => { event.preventDefault(); close(); }} aria-label={title}>
      <header className="modal-head">
        <h2>{title}</h2>
        <button type="button" className="icon-button" onClick={close} aria-label="Close"><X size={20} /></button>
      </header>
      {children}
    </dialog>
  );
}

export default function Notebook({ load, saveRecord, accountAction, demo }: {
  load: () => Promise<NotebookData>;
  saveRecord?: (change: Change) => Promise<string>;
  accountAction: ReactNode;
  demo?: boolean;
}) {
  const [notebook, setNotebook] = useState<NotebookData>();
  const [loadError, setLoadError] = useState("");
  const [activeId, setActiveId] = useState("");
  const [source, setSource] = useState("");
  const [onlyMistakes, setOnlyMistakes] = useState(false);
  const [modal, setModal] = useState<"assignment" | "answer" | null>(null);
  const [editing, setEditing] = useState<Answer>();
  const [feedbackFor, setFeedbackFor] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    try {
      setNotebook(await load());
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error && "code" in error && error.code === "permission-denied"
        ? "This Google account has not been invited to the notebook."
        : "The notebook could not be loaded. Try again.");
    }
  }, [load]);

  useEffect(() => {
    void refresh();
    const update = () => { if (!document.hidden) void refresh(); };
    const timer = demo ? undefined : window.setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, [demo, refresh]);

  const active = notebook?.assignments.find((assignment) => assignment.id === activeId) ?? notebook?.assignments[0];
  const answers = notebook?.answers.filter((answer) => answer.assignment_id === active?.id) ?? [];
  const wrong = answers.filter((answer) => answer.attempt !== answer.correct).length;
  const grouped = new Map<string, Answer[]>();
  for (const answer of answers) {
    if (source && answer.source !== source) continue;
    if (onlyMistakes && answer.attempt === answer.correct) continue;
    const group = grouped.get(answer.source);
    if (group) group.push(answer);
    else grouped.set(answer.source, [answer]);
  }
  const availableSources = [...new Set([...active?.sources ?? [], ...answers.map((answer) => answer.source)])].sort(naturalOrder.compare);
  const feedbackByAnswer = new Map<string, Feedback[]>();
  for (const comment of notebook?.feedback ?? []) {
    const group = feedbackByAnswer.get(comment.answer_id);
    if (group) group.push(comment);
    else feedbackByAnswer.set(comment.answer_id, [comment]);
  }

  function selectAssignment(id: string) {
    setActiveId(id);
    setSource("");
    setOnlyMistakes(false);
    setFeedbackFor("");
    setSaveError("");
    setNotice("");
  }

  function showAnswer(answer?: Answer) {
    setEditing(answer);
    setSaveError("");
    setNotice("");
    setModal("answer");
  }

  async function save(payload: Change, success: (id: string) => void) {
    if (busy || !saveRecord) return;
    setBusy(true);
    setSaveError("");
    setNotice("");
    try {
      const id = await saveRecord(payload);
      await refresh();
      success(id);
      setNotice("Saved.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Your changes could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function addAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void save({
      action: "assignment", title: field(form, "title"), instructions: field(form, "instructions"),
      kind: field(form, "kind") === "tfng" ? "tfng" : "general", sources: field(form, "sources").split(/[,\n]/).map((item) => item.trim()).filter(Boolean),
    }, (id) => { selectAssignment(id); setModal(null); });
  }

  function saveAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active) return;
    const form = new FormData(event.currentTarget);
    void save({
      action: "answer", id: editing?.id, assignmentId: active.id,
      source: field(form, "source"), location: field(form, "location"), question: field(form, "question"),
      attempt: field(form, "attempt"), correct: field(form, "correct"),
      evidence: field(form, "evidence"), mistake: field(form, "mistake"),
    }, () => { setModal(null); setSource(""); setOnlyMistakes(false); });
  }

  function addFeedback(event: FormEvent<HTMLFormElement>, answerId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void save({ action: "feedback", answerId, body: field(form, "body") }, () => setFeedbackFor(""));
  }

  return (
    <>
      <header className="topbar">
        <div className="top-inner">
          <div className="brand"><BookOpen size={22} aria-hidden="true" /><span>IELTS Practice Notebook</span></div>
          <div className="assignment-controls">
            {notebook && !demo && <>
              <label htmlFor="assignment" className="sr-only">Assignment</label>
              <div className="select-wrap">
                <select id="assignment" value={active?.id ?? ""} onChange={(event) => selectAssignment(event.target.value)}>
                  {notebook.assignments.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </div>
              <button className="button outline" onClick={() => { setSaveError(""); setNotice(""); setModal("assignment"); }}><Plus size={16} /> New assignment</button>
            </>}
            {accountAction}
          </div>
        </div>
      </header>

      {!notebook ? (
        <main className="state" aria-live="polite">
          <p>{loadError || "Loading notebook…"}</p>
          {loadError && <button className="button outline" onClick={() => void refresh()}>Try again</button>}
        </main>
      ) : active && (
        <main className="workspace">
          <header className="brief">
            {active.kind === "tfng" && <p className="section-label">Reading</p>}
            <h1 dir="auto">{active.title}</h1>
            {active.sources.length > 0 && <p className="source-line" dir="auto">{active.sources.join(" · ")}</p>}
            {active.instructions && <p className="instructions" dir="auto">{active.instructions}</p>}
          </header>

          <section className="review" aria-labelledby="review-title">
            <div className="review-header">
              <div>
                <h2 id="review-title">Answer review</h2>
                {answers.length > 0 && <p className="summary">{answers.length} {answers.length === 1 ? "answer" : "answers"} · {answers.length - wrong} correct · {wrong} incorrect</p>}
              </div>
              {!demo && <button className="button primary" onClick={() => showAnswer()}><Plus size={18} /> Add answer</button>}
            </div>
            {answers.length > 0 && (
              <div className="filters">
                {availableSources.length > 1 && (
                  <div className="select-wrap">
                    <select aria-label="Filter by source" value={source} onChange={(event) => setSource(event.target.value)}>
                      <option value="">All sources</option>
                      {availableSources.map((item) => <option key={item}>{item}</option>)}
                    </select>
                    <ChevronDown size={15} aria-hidden="true" />
                  </div>
                )}
                <label className="checkbox"><input type="checkbox" checked={onlyMistakes} onChange={(event) => setOnlyMistakes(event.target.checked)} /> Incorrect only</label>
              </div>
            )}
            {notice && <p className="notice" role="status">{notice}</p>}
            {loadError && <p className="form-error" role="alert">{loadError}</p>}
            {!modal && !feedbackFor && saveError && <p className="form-error" role="alert">{saveError}</p>}

            {grouped.size === 0 ? (
              <div className="empty">
                <p>{answers.length ? "No answers match these filters." : "No answers recorded yet."}</p>
                {answers.length > 0 && <button className="text-button" onClick={() => { setSource(""); setOnlyMistakes(false); }}>Clear filters</button>}
              </div>
            ) : [...grouped].sort(([left], [right]) => naturalOrder.compare(left, right)).map(([book, entries]) => (
              <section className="book-section" key={book} aria-label={book}>
                <h3 dir="auto">{book}</h3>
                <table>
                  <thead><tr><th scope="col">Question</th><th scope="col">Student answer</th><th scope="col">Answer key</th><th scope="col">Reasoning &amp; feedback</th></tr></thead>
                  <tbody>
                    {entries.sort((left, right) => naturalOrder.compare(left.location, right.location) || naturalOrder.compare(left.question, right.question)).map((answer) => {
                      const correct = answer.attempt === answer.correct;
                      const comments = feedbackByAnswer.get(answer.id) ?? [];
                      return (
                        <tr key={answer.id}>
                          <th scope="row" className="question-cell">
                            <span dir="auto">Q{answer.question}</span>
                            {answer.location && <small dir="auto">{answer.location}</small>}
                          </th>
                          <td>
                            <span className="mobile-label" aria-hidden="true">Student answer</span>
                            <strong dir="auto">{answer.attempt}</strong>
                            <span className={correct ? "verdict correct" : "verdict incorrect"}>{correct ? "Correct" : "Incorrect"}</span>
                          </td>
                          <td><span className="mobile-label" aria-hidden="true">Answer key</span><strong dir="auto">{answer.correct}</strong></td>
                          <td className="reasoning-cell">
                            <p className="written" dir="auto">{answer.evidence}</p>
                            {answer.mistake && <p className="written mistake" dir="auto"><strong>Why I got it wrong</strong> {answer.mistake}</p>}
                            {comments.map((item) => (
                              <div className="comment" key={item.id}>
                                <p className="comment-heading">Feedback <span dir="auto">· {item.author_name}</span></p>
                                <p className="written" dir="auto">{item.body}</p>
                              </div>
                            ))}
                            {!demo && (feedbackFor === answer.id ? (
                              <form className="feedback-form" onSubmit={(event) => addFeedback(event, answer.id)}>
                                <label>Feedback<textarea name="body" required maxLength={2400} rows={3} dir="auto" autoFocus /></label>
                                {saveError && <p className="form-error" role="alert">{saveError}</p>}
                                <div className="row-actions">
                                  <button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save feedback"}</button>
                                  <button type="button" className="text-button" disabled={busy} onClick={() => { setFeedbackFor(""); setSaveError(""); }}>Cancel</button>
                                </div>
                              </form>
                            ) : (
                              <div className="row-actions">
                                <button className="text-button" disabled={busy} onClick={() => { setSaveError(""); setNotice(""); setFeedbackFor(answer.id); }}>Add feedback</button>
                                {Boolean(answer.editable) && <button className="text-button subdued" disabled={busy} onClick={() => showAnswer(answer)}>Edit answer</button>}
                              </div>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            ))}
          </section>
        </main>
      )}

      {modal === "assignment" && (
        <Modal title="New assignment" close={() => { if (!busy) setModal(null); }}>
          <form className="entry-form" onSubmit={addAssignment}>
            <label>Title<input name="title" autoFocus required maxLength={160} dir="auto" /></label>
            <label>Answer format<select name="kind"><option value="general">Written answer</option><option value="tfng">True / False / Not Given</option></select></label>
            <label>Sources <small>Optional. Enter one source per line.</small><textarea name="sources" rows={2} dir="auto" placeholder="e.g. Cambridge IELTS 17" /></label>
            <label>Instructions <small>Optional</small><textarea name="instructions" maxLength={3000} rows={4} dir="auto" /></label>
            {saveError && <p className="form-error" role="alert">{saveError}</p>}
            <button className="button primary" disabled={busy}>{busy ? "Saving…" : "Create assignment"}</button>
          </form>
        </Modal>
      )}
      {modal === "answer" && active && (
        <Modal title={editing ? "Edit answer" : "Add answer"} close={() => { if (!busy) setModal(null); }}>
          <form className="entry-form" onSubmit={saveAnswer}>
            <label>Source
              {editing ? <input name="source" readOnly value={editing.source} dir="auto" /> : active.sources.length ? (
                <select name="source" required defaultValue={source || active.sources[0]}>{active.sources.map((item) => <option key={item}>{item}</option>)}</select>
              ) : <input name="source" required maxLength={100} defaultValue={source} dir="auto" />}
            </label>
            <div className="form-grid">
              <label>Test / passage{active.kind === "general" && <small>Optional</small>}<input name="location" readOnly={Boolean(editing)} required={active.kind === "tfng"} maxLength={120} defaultValue={editing?.location} placeholder="Test 1 / Passage 2" dir="auto" /></label>
              <label>Question number<input name="question" autoFocus={!editing} readOnly={Boolean(editing)} required maxLength={120} defaultValue={editing?.question} placeholder="13" dir="auto" /></label>
            </div>
            <div className="form-grid">
              {[{ key: "attempt", label: "Student answer" }, { key: "correct", label: "Answer key" }].map(({ key, label }) => {
                const previous = key === "attempt" ? editing?.attempt : editing?.correct;
                return <label key={key}>{label}{active.kind === "tfng" ? (
                  <select name={key} required defaultValue={previous || ""}>
                    <option value="" disabled>Select an answer</option>
                    {choices.map((choice) => <option key={choice}>{choice}</option>)}
                  </select>
                ) : <textarea name={key} required maxLength={1500} rows={2} defaultValue={previous} dir="auto" />}</label>;
              })}
            </div>
            <label>{active.kind === "tfng" ? "Evidence from the passage" : "Reasoning / evidence"}<textarea name="evidence" required maxLength={4000} rows={3} defaultValue={editing?.evidence} dir="auto" /></label>
            <label>Why I got it wrong <small>Required for an incorrect answer.</small><textarea name="mistake" maxLength={4000} rows={2} defaultValue={editing?.mistake} dir="auto" /></label>
            {saveError && <p className="form-error" role="alert">{saveError}</p>}
            <button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save answer"}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
