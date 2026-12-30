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
npx firebase-tools@13 deploy --only "hosting,firestore"
```

## Admin portal

The portal is part of the same app and link. Create the admin account once, in the console, after
publishing the app and rules:

1. **Authentication → Users → Add user**. Email: `superadmin@b2b-erp-d0096.web.app`, and a strong
   password of your own. Copy the new account's **User UID**.
2. **Firestore Database → Data → Start collection**. Collection ID: `admins`. Document ID: the User UID.
   Add one field, `role` = `admin`, and save.
3. Log in on the app's normal login screen with the username `superadmin`.

- The `admins` document is what grants access. The app cannot create one, so signing up with that
  email gives nobody the portal. Delete the document to take the access away.
- That email address has no inbox. If the admin password is forgotten, delete the account and its
  `admins` document in the console, then repeat the steps.
- A "user" in the portal is a shop owner. Deactivating or deleting one locks out the shop's workers
  too. Deleting keeps all records, so it can be undone under Settings.
- Passwords cannot be read by anyone. Setting an owner's password directly needs Cloud Functions
  (paid plan); the portal emails a reset link instead.
- **Recent sign-ins** shows who signed up or logged in, when and from where. People are asked for
  their location and can refuse. It is rounded to about 100 m, and a device can report a false one.
  Records stay until deleted in the console (`signIns`). Tell your users about this in your
  privacy policy.
- The sign-ins of one shop need an index. Publish it once with
  `npx firebase-tools@13 deploy --only firestore:indexes`.
- Plans are only a label for now: nothing is charged or restricted.

## Offline use

- After one visit online, the app and the shop's records are stored on the device. It opens and
  accepts changes without a network.
- Changes made offline upload when the network returns and the app is open (or next opened).
  A closed website cannot upload in the background.
- An offline change gets its audit-log time when it uploads, not when it was made.
- Signing up, logging in, joining and approving need a network.
- Signing out removes the records from that device.

## How records reach a device

- Screens are drawn from the device's copy. The server is only asked for documents whose
  `syncedAt` is newer than the last one received, and nothing while the app is in the background.
- Each device reads everything again once a week, on its own day, to correct anything missed
  (`src/lib/schedule.ts`): two devices do it every 5 days, seven go Monday to Sunday.
  A device that was off on its day does it the next time it is opened.
- Bills and the audit log are only ever added, so they are not read a second time. A new device
  reads the last 90 days of bills.

## Point of sale

- **Sell** works with a USB or Bluetooth barcode scanner, typing, or the phone camera. Camera
  scanning needs a browser with barcode detection, such as Chrome on Android.
- Workers can sell and add products. The owner gives anything more under **Manage Users**.
- Held bills stay on the device where they were held.
- Excel sheets are imported as CSV, or by pasting the cells.

## Using it

- Owners must click the verification link emailed to them; the shop is created after that.
  Use a real address: the same inbox receives password resets. Check the spam folder.
- The owner signs up with **Create a shop**, then opens **Manage Users** to find the Shop ID, which
  they can change to one of their own.
- A worker signs up with **Join as worker**, using their phone number, the Shop ID and the secret
  key, then waits for approval. The number is not checked by SMS; the owner confirms who it is.
  A forgotten worker password is cleared with **Manage Users → Reset password**.
- Records saved by the earlier version appear under **Manage Users → Records saved on this device**.

## Data schema

| Path | Fields | Who can access |
|---|---|---|
| `users/{uid}` | `shopId`, `name`, `email`, `role` (owner/worker), `status` (pending/approved/blocked), `requestedAt`, `joinKey` (pending only), `perms` (POS permissions the owner gave) | The account itself reads; the shop owner reads and manages; admins read, and block or unblock workers |
| `admins/{uid}` | any field | The account itself reads; written only in the console |
| `activity/{uid}` | `lastActiveAt`, `country` | The account itself writes; admins read |
| `signIns/{id}` | `uid`, `email`, `kind` (signup/login), `at`, `country`, `location` (`lat`, `lng`, `accuracy`, or null if not shared) | The account itself adds; admins read; nobody edits later |
| `shops/{shopId}` | `name`, `ownerId`, `whatsapp`, `createdAt`, `tax` (percent on bills), and set by an admin: `plan` (free/subscription), `disabled`, `deletedAt` | Approved members and admins read |
| `shops/{shopId}/private/secret` | `key` | Owner; admins read |
| `shops/{shopId}/customers/{id}` | `name`, `contact`, `entries` (map of `type`, `description`, `amount`, `date`, `by`), `removed`, `paidMonths`, `createdAt`, `updatedAt`, `syncedAt`, `deletedAt`, `deletedKeys` | Approved members add and edit; only the owner deletes or recovers; erasing an entry needs the secret key |
| `shops/{shopId}/proofs/{uid}` | `key`, `at` | Written when erasing an entry; nobody reads |
| `shopCodes/{code}` | `shopId` | The Shop ID the owner chose; any signed-in account looks one up |
| `shopContacts/{shopId}` | `shopName`, `ownerName`, `ownerEmail` | That shop's accounts, including blocked ones; the owner writes |
| `phoneLogins/{phone}` | `n`, `uid` | Anyone reads one number; the shop owner raises `n` to reset a worker's login |
| `shops/{shopId}/inventory/{id}` | `name`, `barcode`, `category`, `regNo`, `unit`, `packName`, `packSize`, `price`, `packPrice`, `low`, `expiry`, `batches` (map of `q`, `exp`; stock is their sum), `addedAt`, `deletedAt`, `syncedAt` | Members read, add and move stock; details need the `edit` permission, prices `price` |
| `shops/{shopId}/sales/{id}` | `no`, `at`, `uid`, `by`, `lines`, `sub`, `discount`, `taxRate`, `tax`, `total`, `method`, `paidNow`, `customerId`, `status`, `cancel`, `returns`, `syncedAt` | Members read and add; `cancel` permission cancels or returns; never deleted |
| `shops/{shopId}/costs/{productId}` | `c` (latest cost per unit), `h` (cost by time), `syncedAt` | `stock` writes; `stock` or `reports` read |
| `shops/{shopId}/suppliers/{id}` | `name`, `phone`, `entries` (bills and payments), `syncedAt` | `stock` writes; entries are only added |
| `shops/{shopId}/purchases/{id}` | `supplierId`, `supplierName`, `lines`, `total`, `paid`, `at`, `uid`, `by`, `syncedAt` | `stock` adds; never changed |
| `shops/{shopId}/closings/{id}` | `date`, `opening`, `expected`, `counted`, `difference`, `at`, `uid`, `by`, `syncedAt` | Members add; never changed |
| `shops/{shopId}/meta/devices` | `d` (device id: first and last seen) | Members |
| `shops/{shopId}/auditLogs/{id}` | `userId`, `userName`, `section`, `action`, `details`, `timestamp` | Members add, owner reads, nobody edits or deletes |

## Limits to know

- The rules cannot check the prices on a bill against the product, or tell a sale from a stock
  correction. A worker with programming skills could get around those two in the database.

- The app writes each change and its audit entry together, but the rules do not force it. An approved
  worker with programming skill could change data without leaving an entry. Closing this needs
  Cloud Functions (paid plan).
- The rules cannot limit how often someone guesses a secret key. A correct guess still only creates a
  pending request that the owner must approve. Use more than four characters.
- A customer ledger is one document, limited to 1 MB (about 9,000 entries). Past 6,000 entries the
  rules only count entries rather than compare them.
- Anyone with a verified email can still write a lot and use up the free daily quota. App Check
  would close this.
- There are no backups.

## Testing locally without touching real data

Needs Java. Start the emulators, then the app pointed at them:

```sh
npx firebase-tools@13 emulators:start --project b2b-erp-d0096
```

```powershell
$env:VITE_FIREBASE_EMULATORS = "true"; npm run dev
```
