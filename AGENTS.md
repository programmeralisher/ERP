<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Notes for a new session

**Stack:** React 19 + TanStack Start built as a static app, Firebase Auth and
Firestore, Firebase Hosting. Project `b2b-erp-d0096`, live at
https://b2b-erp-d0096.web.app. The owner does not use Lovable (the block above
came with the project; still do not rewrite pushed history).

**Where things are**

- Login, shops, approvals: `src/lib/{auth,shop}.ts`, `src/components/ShopApp.tsx`
- Credit data: `src/lib/store.ts`; audit: `src/lib/audit.ts`
- POS: data and writes in `src/lib/pos-store.ts`, calculations in `src/lib/pos-logic.ts`, worker
  permissions in `src/lib/perms.ts`, receipts and labels in `src/lib/print.ts`, screens in
  `src/components/pos/`
- Offline and sync: `src/lib/sync.ts`, `public/sw.js`, `scripts/build-sw.mjs`
- Customer types and the defaulter rule: `src/lib/customer-type.ts`
- Shop logo (kept per device): `src/lib/logo.ts`; PDFs: `src/lib/pdf.ts`
- Themes: `src/lib/themes.ts` plus the `[data-theme]` blocks in `src/styles.css`
- Admin portal: `src/lib/{admin,activity}.ts`, `src/components/admin/`; an admin is an account with
  a document at `admins/{uid}`, created only in the console
- Sign-in records with location: `src/lib/sign-ins.ts`; needs the index in `firestore.indexes.json`
- Incremental sync: `src/lib/synced.ts`. Every ledger and inventory write must set `syncedAt`
  to the server time, and deletions are soft (`deletedAt`), or other devices will not see them.
  Large or unsearched fields are exempted from indexing in `firestore.indexes.json`
- Each device reads a whole collection again only on its weekly turn: `src/lib/schedule.ts` and
  `src/lib/devices.ts`. Do not add listeners that query Firestore directly
- Stock is changed only by `increment`, so two devices selling at once do not overwrite each other
- Notifications are worked out on the device from the ledgers: `src/lib/notifications.ts`
- Workers sign in by phone number (`src/lib/auth.ts`); only owners verify an email
- Access rules: `firestore.rules`. Schema and setup: `FIREBASE_SETUP.md`

**Publish a change** (pushing to GitHub does not publish)

```
npm run build
npx firebase-tools@13 deploy --only "hosting,firestore"
```

Deploy, commit and push only when the owner asks. Check `git status` to see what
is still uncommitted. Never deploy a build made with `VITE_FIREBASE_EMULATORS`.

**Rules for patches:** devices keep running the old version until the app is
closed and reopened, so keep Firestore data and rules compatible with it.

**Open items**

- Credit records are all held in memory. With 300,000 entries the dashboard totals took
  about 13 s from the device cache. Faster needs running totals and paging.
- No backups. No App Check, so a verified account could still flood the daily write quota.
- `OLD_VERSIONS_UNTIL` in `src/lib/synced.ts` can be removed after that date.
- A closed website cannot sync; that needs a native app.
- Admin portal: subscription is only a label (no payments or limits). Setting an owner's password
  directly needs Cloud Functions on the paid plan.
- POS: held bills are per device; no tax authority integration; camera scanning does not work on
  iPhone or desktop browsers without barcode detection (handheld scanners do).
- Not yet tested on real phones, or real email delivery.
