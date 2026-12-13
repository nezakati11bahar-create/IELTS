# IELTS Practice Notebook

An English-language reading worksheet for a student and their teacher. The teacher can review the student's answer, the answer key, evidence and reflections together, and leave feedback on each question.

## GitHub Pages

1. Push the contents of this folder to a GitHub repository with the default branch `main`.
2. Open **Settings → Pages** and select **GitHub Actions** as the source. Run **Deploy IELTS notebook** from the Actions tab if the first push ran before Pages was enabled.
3. Open the website link shown in **Settings → Pages**. Until Firebase is configured the site opens in read-only sample mode.

## Private shared notebook

1. In Firebase Console, create a project and register a **Web app**. Copy its public web configuration into `src/firebase-config.ts` in place of `null`. Do not add any service-account key or administrative credential.
2. Enable Google under **Authentication → Sign-in method**. Add the site hostname (for example, `your-user.github.io`) under Authentication's **Authorized domains**.
3. Create Cloud Firestore in **production mode**. In **Firestore → Rules**, publish the contents of `firestore.rules`.
4. In Firestore, add a `members` collection. Create one document for each approved Google email address, using the exact email as its document ID. Set a string field named `role` to `student` or `teacher`. Keep these addresses in Firestore, outside the repository.
5. Push the config change to `main`. Open the Pages URL with an approved account. The Cambridge IELTS 15 and 16 exercise is included. User-entered data is stored in Firestore.

The existing ChatGPT-hosted notebook uses a separate database. This repository contains no previous submissions or feedback.

## Local preview

Run `npm ci`, then `npm run dev`. Open the local URL printed by Vite and choose **View sample worksheet**. To use real sign-in locally, authorize the local hostname in Firebase Authentication first.
