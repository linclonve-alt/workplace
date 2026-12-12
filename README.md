# Workdesk

One website that combines three tools. Plain HTML, CSS and JavaScript, no build step.

| Page | File | What it is |
| --- | --- | --- |
| Home | `index.html` | Launcher for everything |
| Screen room | `screen.html` | Screen share, voice and chat (was *makruebeth videoshare*) |
| Notepad | `notes.html` | Annotation notepad (was *notesus*) |
| Timesheet | `timesheet.html`, `admin.html` | Cases, hours and earnings, plus the admin dashboard |

## Backends and databases: unchanged

- **Screen room** still uses the same Supabase project, the same channel name (`room:<hash>`, default `room:beth`),
  the same TURN servers and the same signalling and chat messages. Invite links look like `screen.html#beth`.
- **Notepad** still uses Firebase project `notesus-fc6c8` and stores notes at `rooms/{room}/notes` and
  `rooms/{room}/templates`. `js/notes/firebase-config.js`, `data.js` and `store.js` are byte-for-byte the originals.
- **Timesheet and admin** still use Firebase project `timesheet-77d76` (Auth and Firestore) and read and write
  `workers/{uid}` with the same fields. The pay formula, the training pay and the exchange-rate lookup are the same.

Your existing Firestore rules, Auth users and Supabase settings keep working as they are.

## Folder layout

```
index.html  screen.html  notes.html  timesheet.html  admin.html
css/    site.css (shared design system) + one stylesheet per page
js/     theme.js, shell.js (shared navigation and theme)
        screen.js
        notes/       firebase-config.js, data.js, store.js, app.js
        timesheet/   common.js, timesheet.js, admin.js
images/ the 8 reference outfits
```

## Running it

Static files only. Upload the folder to GitHub Pages (or any static host) and open `index.html`.
To test locally run `python3 -m http.server` in this folder and open `http://localhost:8000`
(don't double-click the files: Firebase and the microphone need `http://` or `https://`).

If the site moves to a new domain, add that domain under Firebase console, Authentication, Settings, Authorized domains.

## Editing

- Site name and navigation: `js/shell.js`. Colours and spacing: `:root` in `css/site.css`.
- Notepad categories, suggestions, words, SOP and reference images: `js/notes/data.js`.
- Dark mode follows the system setting until the toggle in the top bar is used; the choice is remembered.

## Admin bonuses and deleting data

The admin dashboard can add bonus earnings (stored in a new `bonuses/{id}` collection: `uid, name, amount (PHP), note, date`)
and delete a single daily record, a worker's earnings, a whole worker (record plus bonuses) or a bonus.
Bonuses are included in each worker's Total PHP and in the total payout.

Add this to your Firestore rules (replace the email with your admin email) so only the admin can touch bonuses,
and make sure the admin may also write `workers/{uid}`:

```
match /bonuses/{id} {
  allow read, write: if request.auth != null && request.auth.token.email == 'ADMIN@EXAMPLE.COM';
}
match /workers/{uid} {
  allow read, write: if request.auth != null && (request.auth.uid == uid || request.auth.token.email == 'ADMIN@EXAMPLE.COM');
}
```

Deleting a worker removes their Firestore data only; their login stays under Firebase console, Authentication.
