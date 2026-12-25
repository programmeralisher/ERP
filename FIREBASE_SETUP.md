# Firebase setup

Project: `b2b-erp-d0096`. Do these once, in the [Firebase console](https://console.firebase.google.com/project/b2b-erp-d0096).
Until then, sign-up and log-in will fail.

1. **Authentication** → Get started → Sign-in method → enable **Email/Password** (leave "Email link" off).
2. **Firestore Database** → Create database → **production mode** → choose a location near you
   (for Pakistan, `asia-south1`). The location cannot be changed later.
3. **Firestore Database → Rules** → replace everything with the contents of
   [`firestore.rules`](firestore.rules) → **Publish**.
4. **Authentication → Settings → Authorized domains** → add the domain where the app is published
   (for example `med-nexus-mobile.lovable.app`). `localhost` is already there.
5. Optional: **Authentication → Templates → Password reset** to edit the reset email.

No indexes and no paid plan are needed to start.

## Publishing to https://b2b-erp-d0096.web.app

Run in the project folder. The login opens your browser and is needed only once.

```powershell
npx firebase-tools@13 login
```

```powershell
npm run build
```

```powershell
npx firebase-tools@13 deploy --only "hosting,firestore:rules"
```

## Offline use

- After one visit online, the app and the shop's records are stored on the device. It opens and
  accepts changes without a network.
- Changes made offline upload when the network returns and the app is open (or next opened).
  A closed website cannot upload in the background.
- An offline change gets its audit-log time when it uploads, not when it was made.
- Signing up, logging in, joining and approving need a network.
- Signing out removes the records from that device.

## Using it

- Every account must click the verification link emailed to it before it can see shop data.
  Use a real address: the same inbox receives password resets. Check the spam folder.

- The owner signs up with **Create a shop**, then opens **Manage Users** to find the Shop ID.
- A worker signs up with **Join as worker**, using their own email, the Shop ID and the secret key,
  then waits for approval.
- Records saved by the earlier version appear under **Manage Users → Records saved on this device**.

## Data schema

| Path | Fields | Who can access |
|---|---|---|
| `users/{uid}` | `shopId`, `name`, `email`, `role` (owner/worker), `status` (pending/approved/blocked), `requestedAt`, `joinKey` (pending only) | The account itself reads; the shop owner reads and manages |
| `shops/{shopId}` | `name`, `ownerId`, `whatsapp`, `createdAt` | Approved members read |
| `shops/{shopId}/private/secret` | `key` | Owner only |
| `shops/{shopId}/customers/{id}` | `name`, `contact`, `entries` (map of `type`, `description`, `amount`, `date`), `paidMonths`, `createdAt`, `updatedAt` | Approved members |
| `shops/{shopId}/inventory/{id}` | `name`, `regNo`, `expiry`, `category`, `price`, `addedAt` | Approved members |
| `shops/{shopId}/auditLogs/{id}` | `userId`, `userName`, `section`, `action`, `details`, `timestamp` | Members add, owner reads, nobody edits or deletes |

## Limits to know

- The app writes each change and its audit entry together, but the rules do not force it. An approved
  worker with programming skill could change data without leaving an entry. Closing this needs
  Cloud Functions (paid plan).
- The rules cannot limit how often someone guesses a secret key. A correct guess still only creates a
  pending request that the owner must approve. Use more than four characters.
- A customer ledger is one document, limited to 1 MB (several thousand entries).

## Testing locally without touching real data

Needs Java. Start the emulators, then the app pointed at them:

```sh
npx firebase-tools@13 emulators:start --project b2b-erp-d0096
```

```powershell
$env:VITE_FIREBASE_EMULATORS = "true"; npm run dev
```
