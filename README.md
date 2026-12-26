# Baari

**Skip the waiting room.** *Baari* means "turn" in Hindi. It is a full-stack MERN app that replaces the crowded waiting room at small clinics with live tokens on your phone.

**Live demo: <https://baari-1ngz.onrender.com>** (free hosting sleeps when nobody visits, so the first page can take up to a minute)

At most small clinics in India you go early, take a numbered token, and sit for an hour or two among other sick people, because if you leave you may miss your call. Hospital queue systems need machines and staff. Baari needs one phone at the desk and a printed QR code on the door.

![A patient's phone and the reception desk side by side: tapping Call next changes both at once](docs/demo.gif)

## How it works

1. **The patient** scans the QR code or finds the clinic, enters a name and mobile number, and gets a token. No app, no account.
2. **The phone** shows how many people are ahead and says when to leave, based on today's real pace and how far away they are. When it's their turn, the whole screen says *Go in now*.
3. **The receptionist** taps one big button, *Call next*. Every phone and the waiting room TV change at the same moment.

![The home page](docs/screenshots/home.png)

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/phone-clinic.png" alt="A clinic with its doctors and their waiting times"></td>
    <td width="25%"><img src="docs/screenshots/phone-token.png" alt="A token with a ring showing 8 people ahead"></td>
    <td width="25%"><img src="docs/screenshots/phone-leave.png" alt="The same token saying Leave now"></td>
    <td width="25%"><img src="docs/screenshots/phone-called.png" alt="The full-screen message Go in now, room 1"></td>
  </tr>
</table>

![The reception desk with one Call next button and the people waiting](docs/screenshots/desk.png)
![The waiting room screen at the moment a number is called](docs/screenshots/screen.png)

## Try it in one minute

You need [Node.js](https://nodejs.org) 22.22 or newer. You don't need MongoDB: the demo starts a temporary one with sample clinics.

```bash
npm install
npm run demo
```

Open these side by side, then tap **Call next** and watch all three change:

| Who | Address |
|---|---|
| Patient | <http://localhost:4000/c/neem-tree>, then *Take a token* |
| Reception | <http://localhost:4000/sign-in>, then *Try the reception desk* |
| Waiting room TV | <http://localhost:4000/c/neem-tree/screen> |

The first run downloads MongoDB, which can take a few minutes. Nothing is saved after you stop it.

## Features

**For patients**
- Live place in the line, estimated time, and *Leave now* worked out from their own travel time
- *Running late? Let 2 go first*, instead of losing the visit, and a warning when they are too far away to arrive in time
- *I need more time* on the full-screen call, so the doctor isn't left waiting
- Search that understands "teeth" and forgives typing mistakes
- If they miss the call, they can rejoin behind the next two people
- Alerts with sound, vibration and a notification
- A four-step journey that shows what to do next, with nothing to install
- A link to share, so a daughter can follow her father's turn

**For the clinic**
- *Doctor is running late*: one tap moves everybody's turn and *Leave now* time, for today only
- One-tap calling, "didn't come", breaks, and closing the day
- Tokens for people without a phone, given at the desk
- Put an emergency first, move people back, and undo a wrong tap
- A warning before calling somebody who is still on the way
- Several doctors, each with their own room, hours and daily limit
- A waiting room screen that flashes and speaks the number
- A printable QR poster for the door

## Technologies

- **MongoDB** with Mongoose: atomic updates, partial unique indexes, TTL index
- **Express 5** on Node.js: REST API, Server-Sent Events, Zod validation, JWT in an httpOnly cookie, Helmet, rate limits
- **React 19** with Vite: React Router, TanStack Query, Motion for animation, the browser's View Transitions, hand-written CSS
- **Testing**: Node's test runner with Supertest, Playwright, axe accessibility checks
- **CI**: GitHub Actions

## Architecture

```mermaid
flowchart LR
  P[Patient's phone] & D[Reception desk] & T[Waiting room TV] -- "REST" --> R
  subgraph Server[Express]
    R[Routes: validate with Zod] --> S[Services: rules of the line]
    S --> M[Mongoose models]
    S -- "something changed" --> L[Live streams]
  end
  M --> DB[(MongoDB)]
  L -- "Server-Sent Events" --> P & D & T
```

```
server/src
  services/line.js   the rules of the line, the heart of the app
  lib/estimate.js    waiting time, as plain functions
  lib/live.js        live updates
  models/            Clinic, Doctor, Line (one doctor, one day), Token, User
  routes/            public (patients), desk (staff), auth
  seed/              sample clinics
server/tests         API tests against a real MongoDB
client/src
  pages/             one file per screen
  components/ui.jsx  sheets, rolling numbers, loading shapes
e2e/                 browser tests with several people at once
```

### The life of a token

```mermaid
stateDiagram-v2
  [*] --> waiting: takes a token
  waiting --> waiting: lets others go first
  waiting --> called: Call next
  called --> done: visit finished
  called --> waiting: needs more time
  called --> missed: didn't come
  missed --> waiting: "I'm here now"
  waiting --> left: gives up the place
  left --> waiting: the desk puts them back
```

### Decisions worth explaining

**Two people never get the same number.** Taking a number is one atomic update that also checks the daily limit: `{ $expr: { $lt: ['$lastNumber', '$limit'] } }` with `{ $inc: { lastNumber: 1 } }`. A test sends 40 people at once for 25 places and gets exactly the numbers 1 to 25.

**A double tap on "Call next" never skips a patient.** The doctor and the receptionist may both tap for the same patient. Each screen sends the *turn* it was looking at, and the update matches only if that is still the current turn. The second tap gets a polite "someone else has just called". This is called optimistic locking.

**The printed number and the place in line are separate.** `number` never changes, so people can trust their token. `rank` decides the order. Moving somebody between two people gives them a rank halfway between, so nobody else's record has to change.

**The estimate learns during the day.** It starts from the doctor's usual minutes per patient, then leans towards the last ten real visits. One very long visit is capped so that it can't ruin everyone's estimate. Times are rounded to 5 minutes, because an exact minute would look like a promise.

**Live updates carry no information.** The stream only says "something changed". Each browser then asks for what it is allowed to see, so a name can't leak to another patient's phone. Updates go one way, so Server-Sent Events are enough and WebSockets aren't needed.

**Motion explains what changed.** The ring fills, numbers roll and people slide forward because the line moved, not for decoration. Between pages, the browser's own View Transitions carry a clinic's photo from its card to its page. Anyone whose device asks for less motion gets none of the movement.

**Privacy by default.** Public pages and the TV show numbers, never names. A patient's link contains 128 random bits. MongoDB deletes names and phone numbers by itself after 7 days, using a TTL index. The app never asks why somebody is seeing a doctor.

**The public demo is shared, so it gives less away.** Anyone can sit at the sample clinic's desk. Of a visitor's number only the last two digits are ever stored, names are shortened, and the clinic's setup is read-only on the server, not just hidden in the page.

### API

| Method | Path | |
|---|---|---|
| GET | `/api/clinics?q=` , `/api/clinics/:slug` | search, and one clinic with its lines |
| GET | `/api/clinics/:id/live` | live stream of changes |
| POST | `/api/doctors/:id/tokens` | take a token |
| GET | `/api/tokens/:key` | a patient's own token |
| POST | `/api/tokens/:key/here`, `/travel`, `/later`, `/more-time`, `/back`, `/leave` | what a patient can do |
| POST | `/api/auth/register`, `/login`, `/logout` | clinic accounts |
| GET | `/api/desk` | the desk, with names (staff only) |
| POST | `/api/desk/doctors/:id/open`, `/next`, `/late`, `/pause`, `/resume`, `/stop-tokens`, `/allow-tokens`, `/walk-in`, `/undo-missed`, `/close` | run the line |
| POST | `/api/desk/tokens/:id/first`, `/later`, `/here`, `/remove`, `/restore` | move one patient |
| POST, PUT, DELETE | `/api/desk/doctors`, `/api/desk/doctors/:id`, `/api/desk/clinic` | setup |

Errors always look like `{ "error": "...", "fields": { "phone": "..." } }`.

## Setup with your own database

1. Install MongoDB locally, or create a free [Atlas](https://www.mongodb.com/atlas) cluster.
2. Copy `server/.env.example` to `server/.env`, then fill in `MONGODB_URI` and `JWT_SECRET`.
3. Install and add the sample clinics:

   ```bash
   npm install
   npm run seed
   ```

   Seeding empties the database first. It refuses to run if it finds real clinics.

## Running it

| Command | What it does |
|---|---|
| `npm run dev` | API on port 4000 and React on <http://localhost:5173>, both reloading on change |
| `npm run build`, then `npm start` | the production build, all on <http://localhost:4000> |
| `npm run demo` | temporary database and sample clinics |
| `npm test` | API and unit tests |
| `npm run test:e2e` | browser tests (first run `npx playwright install chromium`) |
| `npm run lint` | ESLint |

**Deploying:** `render.yaml` sets up a free [Render](https://render.com) service. Choose *New > Blueprint*, pick this repository, and paste your Atlas connection string. Notifications and the QR code need the HTTPS address that Render gives you.

## Testing

- **47 server tests**: simultaneous tokens, simultaneous calls, missed patients, a late doctor, undo, estimates, search, privacy, the shared demo, one clinic trying to reach another, sign-in.
- **5 client tests**: times, waits and greetings.
- **7 browser tests**, each at desktop and phone size. One runs a whole morning with three patients, the desk and the TV open together. One checks that the TV screen fits seven sizes from 320 to 1920 pixels. Another checks the accessibility of the main screens with axe.

## Known limitations

- Alerts only arrive while the page is open. SMS, WhatsApp or web push would reach a locked phone.
- When a doctor is running late, somebody who has already left home isn't alerted. They see it when they look at their token.
- Mobile numbers aren't verified with a code, so someone could take a token with a wrong number. A limit per phone and per network keeps this small.
- There is no "forgot password" yet, because that needs an email service.
- Each clinic has one shared account. Separate logins for doctors and receptionists would show who did what.
- Open live connections are kept in memory, so this works for one server. Several would need Redis or MongoDB change streams.
- The app is in English only.
- Doctors added by a new clinic show their initials. Uploading a photo isn't built yet.

## Photos

All photos are from [Unsplash](https://unsplash.com/license), which allows free use. Links to each one are in [docs/PHOTOS.md](docs/PHOTOS.md). The people in them are models and have no connection to the invented clinics and doctors.

## AI development experience

I chose the problem, directed the features and design, and tested the app. The first version, with its first tests and fixes, was built with help from Claude. I then used the **Code0** VS Code extension for the three tasks below: to understand the hardest part of the code, to add a feature, and to test that feature.

| # | Task with Code0 | How it helped | What I checked myself | Outcome |
|---|---|---|---|---|
| 1 | **Understand "Call next"** and what happens when two people tap it together | It followed one tap through every file, from the button to the patient's phone, and explained why each call carries a `turn` number | I removed the `turn` check and ran the test that sends five taps at once. It failed: four taps got a server error (500) instead of a polite refusal (409). I put the check back and it passed. | I can explain the locking, and that a unique index in MongoDB is a second safety net |
| 2 | **Build "The doctor is running late"** | It wrote a plan first, with the files, the risks and an example. I read and approved the plan before any code was written. | I tried it with a patient's page and the desk open together: set a delay, replace it, cancel it, check that Setup keeps the usual time, and call the first patient | A working feature in nine files: [`af04684`](https://github.com/anupriya2104/baari/commit/af04684) |
| 3 | **Test that feature** | It wrote six tests for the six cases I listed, with a fixed clock so they pass at any time of day | I changed `startLate` to always count from the usual start. The right test failed: it expected 5:50 pm and got 5:30. I put the code back and all passed. | Six new tests, 47 on the server: [`2a44f6b`](https://github.com/anupriya2104/baari/commit/2a44f6b) |

**1. What Code0 explained, and the test failing without the `turn` check**

<table>
  <tr>
    <td width="60%"><img src="docs/code0/1-call-next.png" alt="Code0 explaining what happens when both people tap at the same moment"></td>
    <td width="40%"><img src="docs/code0/1-check.png" alt="The test failing with one 200 and four 500 answers"></td>
  </tr>
</table>

**2. The plan I approved, the rule it wrote, and the finished feature**

<table>
  <tr>
    <td width="50%"><img src="docs/code0/2-plan.png" alt="Code0's plan, listing each file and the reason for changing it"></td>
    <td width="50%"><img src="docs/code0/2-code.png" alt="The new startLate function"></td>
  </tr>
  <tr>
    <td><img src="docs/code0/2-reception.png" alt="The desk showing Running late, starts at 8:43 pm"></td>
    <td><img src="docs/code0/2-patient.png" alt="The patient's page showing the new start time"></td>
  </tr>
</table>

**3. The six tests, and the right one failing when I broke the code**

<table>
  <tr>
    <td width="50%"><img src="docs/code0/3-tests.png" alt="Code0 listing the six tests and what is still not tested"></td>
    <td width="50%"><img src="docs/code0/3-check.png" alt="One test failing: after the usual start, late minutes count from now"></td>
  </tr>
</table>

**What Code0 couldn't do for me.** It said itself that it hadn't run the tests in task 1 or tried the feature in task 2. My first try of the feature failed with "There is nothing at that address". The code was right: an older copy of the app was still running on the same port.
