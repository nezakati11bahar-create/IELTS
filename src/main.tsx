import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { BookOpen } from "lucide-react";
import Notebook, { type NotebookData } from "./Notebook";
import { auth, getNotebook, saveChange } from "./backend";
import "./globals.css";

const demo: NotebookData = {
  assignments: [{
    id: "demo", title: "True / False / Not Given",
    instructions: "Example review using a sample passage.",
    sources: ["Sample passage"], kind: "tfng",
  }],
  answers: [{
    id: "demo-q1", assignment_id: "demo", source: "Sample passage", location: "Practice 1", question: "1",
    attempt: "False", correct: "Not Given", evidence: "The passage states when the first survey began. It gives no date for the final survey.",
    mistake: "I treated a missing date as a contradiction.", editable: 0,
  }, {
    id: "demo-q2", assignment_id: "demo", source: "Sample passage", location: "Practice 1", question: "2",
    attempt: "True", correct: "True", evidence: "The final paragraph confirms that both groups used the same method.", mistake: "", editable: 0,
  }],
  feedback: [{
    id: "demo-feedback", answer_id: "demo-q1", author_name: "Teacher", body: "Check whether the passage contradicts the date or leaves it open.",
  }],
};

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(auth));
  const [preview, setPreview] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (account) => { setUser(account); setLoading(false); });
  }, []);

  async function logIn() {
    if (!auth) return;
    setSigningIn(true);
    setError("");
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch {
      setError("Sign-in did not complete. Use the Google account invited to this notebook.");
    } finally {
      setSigningIn(false);
    }
  }

  if (user && auth && !preview) {
    return <Notebook key={user.uid} load={getNotebook} saveRecord={saveChange}
      accountAction={<button className="button outline" onClick={() => void signOut(auth!).catch(() => setError("Could not sign out."))}>Sign out</button>} />;
  }
  if (preview) {
    return <Notebook load={loadPreview} demo
      accountAction={<button className="button outline" onClick={() => setPreview(false)}>Exit preview</button>} />;
  }
  return (
    <>
      <header className="topbar"><div className="top-inner">
        <div className="brand"><BookOpen size={22} aria-hidden="true" /> IELTS Practice Notebook</div>
      </div></header>
      <main className="workspace">
        <h1>IELTS Practice Notebook</h1>
        <p className="instructions">{loading ? "Loading…" : auth ? "Sign in with the Google account invited to this notebook." : "The shared notebook is awaiting setup."}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="row-actions">
          {auth && <button className="button primary" disabled={loading || signingIn} onClick={() => void logIn()}>Sign in with Google</button>}
          <button className="button outline" onClick={() => setPreview(true)}>View sample worksheet</button>
        </div>
      </main>
    </>
  );
}

const loadPreview = async () => demo;
createRoot(document.getElementById("root")!).render(<App />);
