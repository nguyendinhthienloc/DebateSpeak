# PA5 Demo Script and Guide

*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Jira: SCRUM-86. Status: **draft, not rehearsed yet**. The demo takes about 15 minutes and is **online, in a video call**. There are no slides. All five members speak, each from their own computer.

**How to use this file**

- **Do** = what to click. **Say** = what to tell the teacher. You can use your own words.
- Read section 1 the day before. Keep section 3 open during the demo.
- If something breaks, go to section 5. Do not try to fix it in front of the teacher.

**How the online demo works**

- The app runs on Triết's laptop, the **host laptop**. A public link lets everybody open it.
- The voices in the debate go through LiveKit Cloud, not through the video call.
- Triết shares the screen for the whole demo. The other speakers say "next" when Triết should click.

## 1. Before the demo
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

### The day before

| # | What to do | Who |
|---|---|---|
| 1 | Merge the final code into `pa5`. After this, change nothing. | Lộc |
| 2 | Send the speech, AI model and search keys to Triết in a private message. Never show or commit them. | Khoa, Tuấn |
| 3 | Set up the public link and the settings on the host laptop (below). Start the app and check that every service is running. | Triết, Lộc |
| 4 | Make three accounts with strong passwords: learner **A**, learner **B** and an **admin**. Confirm the emails now, so nobody waits for an email in the demo. | Tài |
| 5 | Block the two built-in accounts (below). | Tài, Triết |
| 6 | Triết (A) and Khoa (B) hold one full voice debate **from two different networks**. Wait for the report. Open it and check every part. **This is the prepared report** used in step 4. | Triết, Khoa, Tuấn |
| 7 | Hold two more short debates with A and B, so A has at least three reports and "Your progress" has something to show. | Triết, Khoa |
| 8 | Record the screen for one full good run, with sound. This is the backup video. Send a copy to Lộc. | Triết |
| 9 | Practise the whole demo twice in a real video call, with a timer. | All |

**Public link.** Sign in to Tailscale on the host laptop, then run:

```bash
tailscale funnel 5173
```

It shows a link such as `https://<name>.ts.net`. Copy the link, then press `Ctrl+C` to close it for now. The first time, Tailscale may ask you to allow Funnel.

**Settings.** Create a free LiveKit Cloud project. On the host laptop, put these in `.env.full.local`. Git ignores this file.

```bash
FRONTEND_URL=https://<name>.ts.net
LIVEKIT_URL=wss://<project>.livekit.cloud
LIVEKIT_ADMIN_URL=https://<project>.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
STT_PROVIDER=
STT_API_KEY=
STT_MODEL=
LLM_PROVIDER=
LLM_API_KEY=
LLM_MODEL=
SEARCH_PROVIDER=
SEARCH_API_KEY=
```

The file also needs the four app secrets: `APP_JWT_SECRET`, `JWT_SECRET`, `INTERNAL_WORKER_SECRET` and `ANALYSIS_SERVICE_TOKEN`. `FRONTEND_URL` must be the exact link, with no `/` at the end.

**Start the app** from the main folder. Run it again after every change to the settings:

```bash
docker compose --env-file .env --env-file .env.full.local -f docker-compose.yml -f compose.pa5.yml --profile full up -d --build
docker ps -a
```

Everybody opens the public link, **also on the host laptop**. Signing in at `http://localhost:5173` does not work with these settings.

**Built-in accounts.** The server creates a learner and an admin only when `SEED_LEARNER_PASSWORD` and `SEED_ADMIN_PASSWORD` are set. Leave both empty. A database from an older version can still have these two accounts, and their old passwords are in our Git history. The app has no page that makes an admin: for the admin of row 4, Tài sets `role` to `ADMIN` in the `users` table. Start the app first, then block both:

```bash
docker exec debatespeak-db psql -U debatespeak -d debatespeak -c "UPDATE users SET is_suspended = true WHERE email IN ('learner@example.com', 'admin@debatespeak.org');"
```

Then run `tailscale funnel 5173` again and keep its window open. The link stops when the window closes.

### 30 minutes before

- [ ] Host laptop: it is charging, it will not go to sleep, and the internet works. A phone hotspot is ready.
- [ ] Host laptop: Docker and the public link are running. Lộc can open the link from home.
- [ ] Everybody is in the video call. Notifications are off.
- [ ] **Triết, window 1:** learner A is signed in. The prepared report is open in an extra tab.
- [ ] **Triết, window 2** (another browser): the admin is signed in.
- [ ] **Khoa, own computer:** learner B is signed in.
- [ ] Triết and Khoa wear headsets, and their microphones work in the app **and** in the call.
- [ ] Triết shares the screen **with sound**. Somebody in the call confirms that the text is big enough and the sound works.
- [ ] The backup video is open and paused on Triết's laptop and on Lộc's laptop.

### Sound in the call

The teacher must hear both debaters once, with no echo. During the live debate in step 3:

| Person | In the video call | In the app |
|---|---|---|
| Triết (A) | Microphone **on**. Shares the screen with sound | Microphone on |
| Khoa (B) | Microphone **off** and call sound **off** | Microphone on |
| Everybody else | Microphone **off** | Not in the room |

**Why?** The app does not play your own voice back to you. So the teacher hears Khoa through Triết's shared sound, and hears Triết through the call.

- **Zoom:** share the whole screen and tick **Share sound**.
- **Google Meet:** share the browser tab with its sound. Practise changing the shared tab or window for the prepared report and the admin page.

## 2. Time plan
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

| Step | Time | Part | Speaker | Shares the screen | Features |
|---|---|---|---|---|---|
| 1 | 0:00 – 1:30 | Introduction | Lộc | Triết | – |
| 2 | 1:30 – 3:00 | Account and motions | Tài | Triết | FG-01, FG-02 |
| 3 | 3:00 – 6:30 | Live voice debate | Triết and Khoa | Triết | FG-03, FG-04, FG-05 |
| 4 | 6:30 – 9:30 | The AI report | Tuấn | Triết | FG-06, FG-07, FG-09, FG-10 |
| 5 | 9:30 – 11:00 | Fact check | Lộc | Triết | FG-08 |
| 6 | 11:00 – 12:30 | History, progress and admin | Tài | Triết | FG-10, FG-02, FG-03 |
| 7 | 12:30 – 14:40 | How we built it | Khoa, Tuấn, Lộc | Triết | – |
| 8 | 14:40 – 15:00 | End | Triết | Triết | – |

One person who is not speaking watches the clock and writes in the group chat when one minute is left in each step. Everybody mutes in the call when they are not speaking.

## 3. The script
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

### Step 1. Introduction – Lộc (1:30)

**Do:** Show the welcome page.

**Say:**
> "Hello, we are Group 02. Our product is DebateSpeak AI.
> Many English learners know the grammar, but they find it hard to speak and answer quickly. They have few chances to practise with a real person and get clear feedback.
> DebateSpeak is a website where two learners debate by voice. After the debate, AI gives each person feedback. The feedback uses the exact words they said.
> It is for English learners from level A2 to C1, such as university students."

### Step 2. Account and motions – Tài (1:30)

**Do (window 1, learner A):**
1. Open **Account**. Show the name, English level and goals.
2. Go to **Home** and press **Browse all motions**.
3. Choose a level, then a category. The list gets shorter.
4. Pick "Cities should ban private cars from the centre".

**Say:**
> "Each learner has an account with an English level. A motion is the topic of the debate. Learners can search motions and choose one that fits their level."

### Step 3. Live voice debate – Triết (learner A) and Khoa (learner B) (3:30)

**Do:**
1. Triết: choose **Free flow** and 5 minutes, then press **Create room**. Show the invite code.
2. Khoa: turn off the call microphone and call sound. Enter the code and press **Take the open seat**.
3. Both: tick **I agree for this debate**, press **Test microphone**, say a few words, then press **I'm ready**.
4. Wait for the 3-second countdown.
5. Triết: open the settings (gear button) and tick **Show captions**.
6. Read the lines below. Speak slowly. One person speaks at a time.
7. Triết: press **End debate**, then **End for both of you**.
8. Khoa: when the page shows **Debate finished**, turn the call microphone and sound back on.

**Triết says before the debate:**
> "Nothing is recorded or sent to AI until both people agree. This is important for privacy."

**Debate lines.** Some mistakes are there on purpose, so the AI has something to find.

| Speaker | Line |
|---|---|
| Triết (A) | "I think cities should ban private cars from the centre. Cars makes the air dirty, and many people is sick because of this. London has charged drivers to enter the city centre since 2003." |
| Khoa (B) | "I disagree. Many people live far from the centre and they need a car to go to work. If we ban cars, small shops will lose their customers." |
| Triết (A) | "But people can take the bus or the train. When there are less cars, the bus is more faster, so more people can come to the shops." |
| Khoa (B) | "Only a stupid person thinks buses are enough. Every city in Europe has already banned cars, and their shops all closed." |
| Triết (A) | "That is not an answer to my point. You talk about me, not about the buses." |

**Khoa says after the debate:**
> "Each person has a separate sound track, so the app always knows who is speaking. The words on the screen come from speech-to-text while we talk."

Tell the teacher that the mistakes, the rude line and the false claim were planned.

### Step 4. The AI report – Tuấn (3:00)

The new report needs some time. Do not wait for it. Use the prepared report.

**Do:**
1. On **Debate finished**, show that the new report is being written.
2. Go to the tab with the **prepared report**. Check that the teacher can see it.
3. Show **Summary**, then **Language**. Open one note and show the learner's own words in it.
4. Show **Argument**. Point to one claim and the answer to it.
5. Press **Show scores**.
6. Show **Practice next**.

**Say:**
> "The new report is being written now, so I will show one from a debate we held before.
> The Language part shows a mistake, why it is wrong and how to fix it. The Argument part shows if a point was answered or not.
> Every note must use the learner's exact words. If the words are not in the transcript, the note is not shown. This stops the AI from inventing mistakes.
> Three AI judges give scores and we use the middle score. If the judges do not agree, the report says so."

**Do not say** that the speaking numbers (speed, pauses, filler words) work, unless the prepared report shows them. Today they show "Not enough data".

### Step 5. Fact check – Lộc (1:30)

**Do:**
1. In the same report, open **Evidence**.
2. Show one claim, its result and its **Sources**. Open one source.

**Say:**
> "The app picks facts from the debate that can be checked. It searches the web and compares the sources. A second check then looks for problems in the first answer.
> If there is not enough proof, the app says so. It does not guess."

### Step 6. History, progress and admin – Tài (1:30)

**Do:**
1. Window 1: open **Debate history**. Show the list and **Your progress**.
2. Press **Read transcript** on one debate. Show the download buttons.
3. Window 2 (admin): open **Manage motions**, then **Reports**.

**Say:**
> "Learners can come back to old debates and see what mistakes repeat. They can also delete their account.
> Admins manage the motions. They also read reports about bad behaviour, and they can end a debate or suspend an account."

If the new report from step 3 is ready now, open it for a few seconds. It shows the teacher that the whole system works live.

### Step 7. How we built it – Khoa, Tuấn, Lộc (2:10)

**Do:** Show the container diagram in `docs/architecture/ARCHITECTURE_C4_CONTAINER.md`.

**Khoa says (45 seconds):**
> "The website uses React and TypeScript. The main server uses Java Spring Boot with a PostgreSQL database. LiveKit carries the voice. A Python worker listens to each person and turns speech into text."

**Tuấn says (40 seconds):**
> "After the debate, the server sends the text to our Python analysis service. The jobs wait in Redis. Different AI parts do different work: language, argument, facts, judges and practice. If one part fails, the other parts still show, and the learner can try again."

**Lộc says (45 seconds):**
> "We used Spec Kit. For each feature we wrote the spec first, then the plan, the tasks and the code. The specs also gave us our first test cases. Some were wrong, so we checked and fixed them. We run automatic tests on the website, the server and the AI workers for every change."

### Step 8. End – Triết (0:20)

**Say:**
> "DebateSpeak helps learners speak with a real person and see exactly what to improve. Thank you. We are happy to answer your questions."

## 4. What to show and what not to show
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Checked on 24 December. The rows about listeners and **Try the missing parts again** were updated on 27 December from the code, not from a live test. Lộc updates the decision after the last merge.

| Feature | Show it? | Why |
|---|---|---|
| Colours and light or dark mode | Only if merged | Built on `feature/SCRUM-xx-appearance` |
| Two more minutes in free flow | Only if merged | Works on the same branch |
| Listeners (live audience) | Only if merged and tested with LiveKit Cloud | The faults were fixed on 26 December. See N9 in `web/API_CONTRACT.md` |
| Debate rating | **No** | The server part is not built |
| Speaking speed, pauses and filler words | **No** | The report does not get these numbers yet |
| **Try the missing parts again** | Only if merged and tested | It did nothing when every part failed. Fixed on 26 December (N9) |

If the teacher asks about one of these, tell the truth: "This part is not finished yet."

## 5. If something goes wrong
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Wait no more than **20 seconds**, then use the backup.

| Problem | What to do | What to say |
|---|---|---|
| The microphone does not work | In a new room, Triết and Khoa both press **Type instead** and type the lines | "The app also works with typing." |
| No sound from the other person | Press **Turn on sound** if you see it. If not, go on with the captions | "The words still show on the screen." |
| The teacher cannot hear Khoa | Khoa turns the call microphone on. Triết turns the sharing sound off | "We will use the call for sound." |
| There is an echo | Everybody except Triết mutes in the call. Khoa turns the call sound off | – |
| Khoa loses the connection | Khoa opens the public link again and goes back to the room. If it takes too long, show the prepared report | "This report is from a debate we held before." |
| No captions | Go on with the debate, then show the prepared transcript | "Speech-to-text is slow now. Here is one from before." |
| The new report is late or has missing parts | Stay on the prepared report | "This report is from a debate we held before." |
| A page does not load | Reload once | – |
| Triết's internet, the public link or the whole app stops | Lộc shares the screen, plays the backup video, and the speakers talk over it | "This is a recording of our app from our practice." |
| A speaker is absent | Triết takes the part. If Khoa is absent, Lộc joins the debate as learner B | – |
| Triết is absent | The app cannot run, because it is on Triết's laptop. Lộc plays the backup video and leads the demo | "This is a recording of our app from our practice." |

Always say when you show something that was prepared or recorded. Never show a sample report from the mock app as a real AI report.

### After the demo

Close the public link: press `Ctrl+C` in its window, or run `tailscale funnel reset`.

## 6. Questions the teacher may ask
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

| Question | Short answer | Who |
|---|---|---|
| How do you stop the AI from inventing mistakes? | Each note must copy exact words from the transcript. If the words do not match, the note is removed. | Tuấn |
| How do you know who is speaking? | Each person has a separate sound track. | Khoa |
| What if the two people do not agree to be recorded? | The debate does not start. | Triết |
| Is the fact check always right? | No. It shows its sources, so the learner can check. It can also say there is not enough proof. | Lộc |
| Where is the data, and can I delete it? | In our PostgreSQL database. A learner can delete their account. | Tài |
| Why did you change from Python to Java for the server? | Tài knows Spring Boot better, so we could finish faster. The AI workers are still in Python. | Tài |
| How did you use AI tools? | For code, tests and documents. We checked the results and wrote it all in our AI usage reports. | Each member for their own part |

## 7. Practice record
*Performed by: all members | Reviewed by: pending | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Fill this in after each practice. Write only what really happened.

| Date | Who was there | Total time | Problems | Fixed? |
|---|---|---|---|---|
| | | | | |
| | | | | |
