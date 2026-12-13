import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { addDoc, collection, doc, getDoc, getDocs, getFirestore, runTransaction, serverTimestamp, updateDoc } from "firebase/firestore/lite";
import { firebaseConfig } from "./firebase-config";
import type { Answer, Assignment, Feedback, NotebookData } from "./Notebook";

const app = firebaseConfig ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
const database = app ? getFirestore(app) : null;

const reading: Assignment = {
  id: "cambridge-15-16",
  title: "True / False / Not Given",
  instructions: "Complete the True / False / Not Given questions in Cambridge IELTS 15 and 16. Record your answer, the answer key and the evidence. For an incorrect answer, explain what led you to it.",
  sources: ["Cambridge IELTS 15", "Cambridge IELTS 16"],
  kind: "tfng",
};

type AssignmentChange = Omit<Assignment, "id"> & { action: "assignment" };
type AnswerChange = {
  action: "answer"; id?: string; assignmentId: string; source: string; location: string;
  question: string; attempt: string; correct: string; evidence: string; mistake: string;
};
type FeedbackChange = { action: "feedback"; answerId: string; body: string };
export type Change = AssignmentChange | AnswerChange | FeedbackChange;

function currentSession() {
  const user = auth?.currentUser;
  if (!database || !user?.email || !user.emailVerified) throw new Error("Sign in with an approved Google account.");
  return { db: database, user };
}

export async function getNotebook(): Promise<NotebookData> {
  const { db, user } = currentSession();
  const [assignments, answers, feedback] = await Promise.all([
    getDocs(collection(db, "assignments")),
    getDocs(collection(db, "answers")),
    getDocs(collection(db, "feedback")),
  ]);
  return {
    assignments: [reading, ...assignments.docs.map((item) => ({ ...item.data(), id: item.id }) as Assignment)],
    answers: answers.docs.map((item) => ({
      ...item.data(), id: item.id, editable: Number(item.data().author === user.uid),
    }) as Answer),
    feedback: feedback.docs.sort((left, right) => (left.data().createdAt?.toMillis() ?? 0) - (right.data().createdAt?.toMillis() ?? 0))
      .map((item) => ({ ...item.data(), id: item.id }) as Feedback),
  };
}

export async function saveChange(change: Change): Promise<string> {
  const { db, user } = currentSession();
  if (change.action === "assignment") {
    const { title, instructions, kind, sources } = change;
    const uniqueSources = [...new Set(sources)];
    if (uniqueSources.length > 16 || uniqueSources.some((source) => source.length > 100)) {
      throw new Error("Enter at most 16 sources with up to 100 characters each.");
    }
    const assignment = await addDoc(collection(db, "assignments"), { title, instructions, kind, sources: uniqueSources });
    return assignment.id;
  }
  if (change.action === "feedback") {
    const profile = await getDoc(doc(db, "members", user.email!));
    const feedback = await addDoc(collection(db, "feedback"), {
      answer_id: change.answerId, body: change.body, author: user.uid,
      author_name: profile.data()?.role === "teacher" ? "Teacher" : "Student",
      createdAt: serverTimestamp(),
    });
    return feedback.id;
  }
  const { assignmentId, source, location, question, attempt, correct, evidence, mistake } = change;
  if (attempt !== correct && !mistake) throw new Error("Explain why the answer was incorrect.");
  const data = { assignment_id: assignmentId, source, location, question, attempt, correct, evidence, mistake, author: user.uid };
  if (change.id) {
    await updateDoc(doc(db, "answers", change.id), data);
    return change.id;
  }
  const identifier = JSON.stringify([assignmentId, source, location, question].map((value) => value.normalize("NFKC").toLowerCase()));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identifier));
  const id = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
  await runTransaction(db, async (transaction) => {
    const reference = doc(db, "answers", id);
    const existing = await transaction.get(reference);
    if (existing.exists()) throw new Error("This question already has a recorded answer.");
    transaction.set(reference, data);
  });
  return id;
}
