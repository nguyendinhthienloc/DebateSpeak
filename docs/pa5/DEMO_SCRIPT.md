# PA5 Demo Script and Guide

*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Jira: SCRUM-86. Status: **draft, not rehearsed yet**. The demo takes about 15 minutes. There are no slides. All five members speak.

**How to use this file**

- **Do** = what to click. **Say** = what to tell the teacher. You can use your own words.
- Read section 1 the day before. Keep section 3 open during the demo.
- If something breaks, go to section 5. Do not try to fix it in front of the teacher.

## 1. Before the demo
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

### The day before

| # | What to do | Who |
|---|---|---|
| 1 | Merge the final code into `pa5`. After this, change nothing. | Lộc |
| 2 | Put the keys in the `.env` file on the demo laptop: speech, AI model and search. Never show or commit this file. | Khoa, Tuấn |
| 3 | Start the app (command below). Check that every service is running. | Lộc |
| 4 | Make three accounts: learner **A**, learner **B** and an **admin**. Confirm the emails now, so nobody waits for an email in the demo. | Tài |
| 5 | Hold one full voice debate with A and B. Wait for the report. Open it and check every part. **This is the prepared report** used in step 4. | Khoa, Tuấn |
| 6 | Hold two more short debates with A and B, so A has at least three reports and "Your progress" has something to show. | Triết |
| 7 | Record the screen for one full good run. This is the backup video. | Triết |
| 8 | Practise the whole demo twice with a timer. | All |

Start the app from the main folder:

```bash
docker compose -f docker-compose.yml -f compose.pa5.yml --profile full up -d --build
docker compose -f docker-compose.yml -f compose.pa5.yml --profile full ps
```

Then open `http://localhost:5173`.

### 30 minutes before

- [ ] The laptop is charging and the internet works. A phone hotspot is ready.
- [ ] Notifications are off. The screen text is big enough to read from the back.
- [ ] **Window 1** (normal window): learner A is signed in.
- [ ] **Window 2** (private window): learner B is signed in.
- [ ] **Window 3** (another browser): the admin is signed in.
- [ ] Both learners can use the microphone. Use **two headsets**, one for each window.
- [ ] The prepared report is open in an extra tab of window 1.
- [ ] The backup video is open and paused.

**Why two headsets?** With one microphone, both windows hear the same voice, and the app writes the words under both names. If you have only one, press **Mute** in the window of the person who is not speaking.

## 2. Time plan
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

| Step | Time | Part | Speaker | Laptop | Features |
|---|---|---|---|---|---|
| 1 | 0:00 – 1:30 | Introduction | Lộc | Triết | – |
| 2 | 1:30 – 3:00 | Account and motions | Tài | Triết | FG-01, FG-02 |
| 3 | 3:00 – 6:30 | Live voice debate | Triết and Khoa | Triết and Khoa | FG-03, FG-04, FG-05 |
| 4 | 6:30 – 9:30 | The AI report | Tuấn | Triết | FG-06, FG-07, FG-09, FG-10 |
| 5 | 9:30 – 11:00 | Fact check | Lộc | Triết | FG-08 |
| 6 | 11:00 – 12:30 | History, progress and admin | Tài | Triết | FG-10, FG-02, FG-03 |
| 7 | 12:30 – 14:40 | How we built it | Khoa, Tuấn, Lộc | Triết | – |
| 8 | 14:40 – 15:00 | End | Triết | Triết | – |

One person who is not speaking watches the clock and gives a sign when one minute is left in each step.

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
1. Window 1: choose **Free flow** and 5 minutes, then press **Create room**. Show the invite code.
2. Window 2: enter the code and press **Take the open seat**.
3. Both windows: tick **I agree for this debate**, press **Test microphone**, say a few words, then press **I'm ready**.
4. Wait for the 3-second countdown.
5. Open the settings (gear button) and tick **Show captions**.
6. Read the lines below. Speak slowly. One person speaks at a time.
7. Press **End debate**, then **End for both of you**.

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
2. Go to the tab with the **prepared report**.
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
3. Window 3 (admin): open **Manage motions**, then **Reports**.

**Say:**
> "Learners can come back to old debates and see what mistakes repeat. They can also delete their account.
> Admins manage the motions. They also read reports about bad behaviour, and they can end a debate or suspend an account."

If the new report from step 3 is ready now, open it for a few seconds. It shows the teacher that the whole system works live.

### Step 7. How we built it – Khoa, Tuấn, Lộc (2:10)

**Do:** Show the container diagram in `docs/pa4/ARCHITECTURE_C4_CONTAINER.md`.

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

Checked on 24 December. Lộc updates the decision after the last merge.

| Feature | Show it? | Why |
|---|---|---|
| Colours and light or dark mode | Only if merged | Built on `feature/SCRUM-xx-appearance` |
| Two more minutes in free flow | Only if merged | Works on the same branch |
| Listeners (live audience) | **No**, until fixed | A stopped listener can still hear the debate, and listeners get the debate code. See N9 in `web/API_CONTRACT.md` on that branch |
| Debate rating | **No** | The server part is not built |
| Speaking speed, pauses and filler words | **No** | The report does not get these numbers yet |
| **Try the missing parts again** | **No**, until fixed | It can do nothing when every part failed (N9) |

If the teacher asks about one of these, tell the truth: "This part is not finished yet."

## 5. If something goes wrong
*Performed by: Nguyễn Bảo Minh Triết (24125047) | Reviewed by: Nguyễn Đình Thiên Lộc (24125093) | Edited by: Nguyễn Bảo Minh Triết (24125047)*

Wait no more than **20 seconds**, then use the backup.

| Problem | What to do | What to say |
|---|---|---|
| The microphone does not work | In a new room, press **Type instead** in both windows and type the lines | "The app also works with typing." |
| No sound from the other person | Press **Turn on sound** if you see it. If not, go on with the captions | "The words still show on the screen." |
| No captions | Go on with the debate, then show the prepared transcript | "Speech-to-text is slow now. Here is one from before." |
| The new report is late or has missing parts | Stay on the prepared report | "This report is from a debate we held before." |
| A page does not load | Reload once | – |
| The internet or the whole app stops | Play the backup video and talk over it | "This is a recording of our app from our practice." |
| A speaker is absent | Triết takes the part. If Triết is absent, Lộc does | – |

Always say when you show something that was prepared or recorded. Never show a sample report from the mock app as a real AI report.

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
