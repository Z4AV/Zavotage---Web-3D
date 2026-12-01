# Zavotage on Firebase Spark

The app uses Firebase Authentication and Cloud Firestore for accounts, profiles, and metadata. Model files use Cloudflare R2 through a Worker, described below. The Firebase Auth UID is the unique account ID. Registration normalizes usernames to lowercase and creates the username reservation plus public and private profile documents in a single Firestore transaction.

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

Authentication and profile writes run from the web app, while Firestore rules enforce username uniqueness and profile access; these flows do not require a custom server. Deploy the R2 Worker separately as described below. Spark is free within Firebase's published quotas; requests are rejected or throttled after quota limits rather than switching the project to a paid plan.

## Worlds

Worlds are stored at `worlds/{worldId}` with `worldId`, `ownerUid`, `ownerUsername`, `title`, `description`, `category`, `imageUrl`, `isPublic`, `models`, `floorColor`, `wallColor`, `lighting`, `visits`, `visitsToday`, `lastVisitReset`, and `createdAt`. Categories are `Social`, `Música`, `Roleplay`, and `Exploración`. Each model entry uses a `glbUrl` (or `url`) and optional `position`, `rotationY`, and `scale`.

The rules allow public reads and restrict world creation, content edits, and deletion to the owner. Signed-in visitors have a narrow exception to increment `visits` and `visitsToday` by exactly one so the client can count room entries without Cloud Functions. The `zav-neo-mi-cuarto` sample is seeded by the client when its matching `zav.neo` owner is signed in; otherwise Explore displays it as a local preview when Firestore has no public worlds or is unavailable.

## Publishing 3D assets with Cloudflare R2

Firebase Storage requires the Blaze plan. Model files and optional PNG/JPG thumbnails are therefore stored in a private Cloudflare R2 bucket; asset metadata remains in Firestore at `assets/{assetId}`. This setup uses a Cloudflare Worker, not Firebase Cloud Functions. Public assets are readable by anyone, private assets only by their owner, and Firestore rules validate the selected category, visibility, edition, and its mandatory upload fee (50 $ZAVE for Normal, 250 $ZAVE for Limited Edition).

1. Create a private R2 bucket and a scoped R2 API token with object read/write/delete access for that bucket.
2. Configure the bucket's CORS policy to allow the app's local and production origins, `PUT`, and the `Content-Type` request header. The browser uploads directly to short-lived signed URLs returned by the Worker.
3. Set `VITE_R2_PUBLIC_URL` in `.env.local` to the deployed Worker URL (for example `https://zavotage-r2-storage.<account>.workers.dev`).
4. In `workers/r2-storage/wrangler.toml`, set `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, and `ALLOWED_ORIGINS` for the deployment. Set the R2 credentials as Worker secrets; never add them to the client environment:

   ```sh
   cd workers/r2-storage
   npm install
   npx wrangler secret put R2_ACCESS_KEY
   npx wrangler secret put R2_SECRET_KEY
   npm run check
   npm run deploy
   ```

5. Deploy the Firestore rules from the repository root with `firebase deploy --only firestore:rules`.

The app requires a signed-in Firebase user to publish. It confirms the fee before upload and subtracts it from the current in-app $ZAVE balance after success; this balance is currently client-side/demo state and is not a persistent or tamper-resistant wallet. `uploadFee` records the required publication cost in Firestore. Configure the Worker with the exact app origins; do not make the bucket public.
