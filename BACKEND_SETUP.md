# Zavotage on Firebase Spark

The app uses Firebase Authentication and Cloud Firestore only. The Firebase Auth UID is the unique account ID. Registration normalizes usernames to lowercase and creates the username reservation plus public and private profile documents in a single Firestore transaction.

The public profile contains the UID, username, and creation time. The private profile contains the username, email, and creation time. Passwords are handled only by Firebase Authentication and are never written to Firestore.

## Configure Firebase

1. Select a Firebase project on the Spark plan and register a Web App.
2. Enable Email/Password and Google in Firebase Authentication. Configure Apple Sign-In in Apple Developer and Firebase if Apple access is needed.
3. Create a Cloud Firestore database and deploy the rules below.
4. Configure Firebase App Check for the Web App with the reCAPTCHA v3 site key. Firestore App Check enforcement is optional and can be enabled in the Firebase Console after verifying the local and production domains.
5. Copy `.env.example` to `.env.local` and set the Firebase Web App values and reCAPTCHA v3 site key. These are client configuration values; never put service-account credentials or private keys in the web environment.
6. Add localhost and the production host to Firebase Authentication's authorized domains.

## Run and deploy

From the repository root:

```sh
npm install
npm run dev
firebase login
firebase use --add
firebase deploy --only firestore:rules
```

There is no server-side package install or server deployment step. Authentication and profile writes run from the web app, while Firestore rules enforce username uniqueness and profile access. Spark is free within Firebase's published quotas; requests are rejected or throttled after quota limits rather than switching the project to a paid plan.
