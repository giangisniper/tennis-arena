# COURT CROWD: first social video, creative strategy and production plan

Status: **proposal, awaiting founder approval.** No video has been produced. No video file exists. No
video-production code has been written and the stadium application was not touched.

Reference videos and extracted frames are **not** in this repository.

---

## 0. Read this first: three things that change the plan

1. **Five reference videos arrived, not seven.** All five decoded fine. Please re-send the other two.
2. **The repository contains no 3D stadium.** `README.md` says M2 (the 3D stadium) has not started, and
   `main` holds only the 2D layout engine and debug plots. The brief says a working interactive 3D
   arena exists, so it must live on your machine or another branch. **The video cannot be produced
   from this repo.** Footage has to come from your local 3D build (section 13).
3. **A very close format already exists.** Three of the five videos come from a small studio running
   "You Decide" stadium reels (`@youdecidetennis`, `@youdecidebasketball`, `@goalliumhq`) with a
   30,000-seat tennis stadium, "follow = 1 seat" and a day counter. Our video must not read as a
   clone. Our real edge is architecture, honesty and a calmer, more cinematic voice (section 5).

Verified against the repo: `layout.lock.json` says **11,588 seats in 152 sections**, matching the brief.

### What I could and could not access

| Item                 | Result                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Video decoding       | All 5 files decode (FFmpeg/FFprobe present).                                                                                                                                                                                                                                                                                                                                            |
| Frames               | Extracted 1 frame per second and built contact sheets. I looked at them. Scene cuts measured with FFmpeg.                                                                                                                                                                                                                                                                               |
| Audio                | Extracted. **I cannot hear it**, so I cannot judge music, voice quality or whether the voice is human or synthetic.                                                                                                                                                                                                                                                                     |
| Transcription        | `faster-whisper` installed but its model download is blocked (HTTP 403). I fell back to PocketSphinx, a free local tool with a bundled model. **Its accuracy is poor** (it produced "Jeffrey Epstein pepsi", "lebanon jordan"). Where I quote the voice-over below, I reconstructed it from the on-screen kinetic captions, which mirror the narration, and used the audio only to time it. |
| Not verifiable       | Music track identity and licence, voice-over delivery and tone, any sound effects, exact view counts.                                                                                                                                                                                                                                                                                   |

Contact sheets are in the session scratchpad only, not in Git.

---

## 1. Reference video analysis

| #   | File (short) | Duration | Format                               | What it is                                                           |
| --- | ------------ | -------- | ------------------------------------ | -------------------------------------------------------------------- |
| V1  | `19bcf418`   | 15.5 s   | 1170x2532, 60 fps, HEVC, phone recording | Instagram profile of `@youdecidetennis`, then its **Day 3** reel playing in-app |
| V2  | `898145dc`   | 16.1 s   | 1170x2532, 60 fps, phone recording   | Web-app flow of an Italian project, "Curva Italia" (not a reel)      |
| V3  | `92f95040`   | 34.9 s   | 720x1280, 30 fps                     | **Day 4** football reel ("Goallium Stadium")                         |
| V4  | `c5ce4057`   | 37.7 s   | 720x1280, 30 fps                     | **Day 1** basketball reel                                            |
| V5  | `facb6e84`   | 37.4 s   | 720x1280, 30 fps                     | **Day 1** tennis reel                                                |

V1 and V2 are screen recordings of a phone (status bar, Instagram UI, Italian interface), so they show
mechanics rather than finished creative. V3, V4 and V5 are the actual reels.

### V5, Day 1 tennis (the template; V4 is the same script in basketball)

- **Opening hook (0-3 s):** dusk exterior of a striped-facade stadium, `??? STADIUM` nameplate, voice-over
  starts on the first beat. Hook is a mystery: an unnamed stadium.
- **Voice-over structure** (reconstructed from captions): claim, then scale ("thirty thousand seats"),
  then tension ("right now every single one is empty"), then offer ("follow, get a seat with your name on
  it"), then scarcity ("first thousand new followers get a VIP seat right by the court"), then a series
  promise ("every day I build whatever the top comment says"), then today's vote ("the stadium's name"),
  then a teaser ("tomorrow, court colour"), then CTA ("follow and take your seat").
- **Tone and pace:** direct, first person, imperative. About 95-100 words in roughly 25 s, so **about
  4 words per second**, very fast. My estimate from the transcript, not measured by ear.
- **Shot sequence:** exterior, then a top-down court with the seat counter rolling (1,235, then 29,827,
  then 30,000, "SEATS - ALL EMPTY"), then a low push through the seating, then a "free seat" name tag
  and a blocky avatar sitting down, then a yellow VIP section, then a pull-out, then a faux top-comment
  card, then a "tomorrow" teaser, then a full-crowd reveal, then a dimmed end card.
- **Camera:** one continuous, always-moving virtual camera. FFmpeg finds only 5 hard cuts in 37 s. The
  edit lives in the caption rhythm, not in the picture cuts.
- **Editing rhythm:** a new caption chunk every ~0.3-0.5 s.
- **On-screen text:** bold condensed capitals, 1-3 words at a time, centred low, with one keyword on a
  coloured box. A permanent scoreboard-style HUD top-left (`??? 0-0 SET 1 DAY 1`, `FANS 0 / 30,000`,
  `COURTSIDE VIP 0 / 1,000`). Handle and Instagram glyph watermark.
- **Sound:** not verified (see above).
- **Comment mechanic:** "most liked comment wins" (names the stadium). Sample comments shown on Day 1
  (`The Grand Slam Bowl`, `Ace Arena`, `Love Court`) appear when the stadium has 0 fans, so they look
  like **mock-ups**. I cannot prove it. We must not do this.
- **CTA:** a two-step end panel (`01 FOLLOW`, `02 COMMENT`) over the stadium, then **about 4 s of dimmed
  end card with just the handle**.
- **Why people watch:** an unresolved question (what is the name?), a visible counter that implies
  progress, a promise of a next episode, and a participation hook with a clear winner rule.

### V4, Day 1 basketball

Same script and template as V5, with an orange/black palette. The order differs slightly: "NO NAME", the
counter 11,528 then 30,000, the floor-VIP section, the arena-name vote ("THE SWISH DOME" leading),
"TOMORROW: TEAM NAME", then the CTA. Conclusion: **this is a reusable template across sports**, which is
both its strength (cheap to produce) and our warning (feels formulaic).

### V3, Day 4 football ("Goallium")

- Title card "DAY 4", then the previous day's **result** presented as a reveal ("THE VOTE IS IN: CLUB
  CREST", crest shown large, "WITH ELEVEN AND FIVE LIKES"), then a status line ("2,788 of you now have a
  seat with your name on it"), then **usernames rendered on seats**, then `2,788 VIP` over a VIP stand,
  then today's vote ("MASCOT"), then a community goal ("5,000 likes and the club plays its first match"),
  then the CTA panel and an end card.
- Best mechanic in the set: **yesterday's winning comment is built and shown**, which proves comments
  have effect, and **names appear on seats**, which makes viewers want to find themselves.
- **Cautionary evidence:** the crest chosen by the commenters reads "JEFFEREY EPSTEIN FC" on screen. Open
  naming votes get hijacked. This is the strongest argument for **closed-option polls** for us.

### V1, Day 3 tennis (reel seen in-app, plus profile)

- Profile bio: "You Decide Tennis Arena", "30 000 Seats. 1 follower = 1 seat", 3 posts, 161 followers.
  The reel was seen with 69 likes and 23 comments. So this approach works at **small scale**, but
  growth is modest.
- Title card "DAY 3 AT THE ANASTASIOU STADIUM" (name chosen by commenters), then yesterday's winning
  comment ("painted it all black", 12 likes) as a lower-third, then the whole stadium repainted black,
  then the counter (50, then 86) with names on seats, then "ALL VIP 86 / 1,000 COURTSIDE", then "TODAY'S
  VOTE: THE MASCOT" over a white 3D statue on court.
- Audio check: the PocketSphinx output reads "now fully black / eighty six of you already have a seat
  with your name on it" which matches the captions. Everything else is unreliable.

### V2, "Curva Italia" web app (not a reel; Italian-language)

- Funnel: comment on a reel, then type your Instagram name on the site, then receive a **seat ticket
  card** (ring, row, seat, points), then a 3D map showing usernames on seats, then a **captain** and
  **leaderboard** system (points, "+50 points for inviting a friend"), then a **shop** (jersey EUR 1.99,
  scarf EUR 1.49, flag EUR 2.99) through a Stripe checkout.
- Lesson: it shows the full funnel a seat community can grow into. It is also **exactly what our
  integrity wall (ADR 0006) and interim rules forbid today** (commerce, points for referrals). Treat as
  a long-term map, not a to-do list.
- No narration (UI recording). Its audio was not meaningfully transcribed.

---

## 2. Common patterns that work

1. **Hook is a question the picture cannot answer yet.** "??? Stadium", "what is the name?"
2. **One continuous camera move**, with the writing doing the rhythm.
3. **A counter** that makes the stadium feel like a living project (`0 / 30,000`).
4. **Word-by-word kinetic captions**, huge, centred low, one highlighted word.
5. **Series packaging:** `DAY n`, "tomorrow we...", daily results.
6. **Visible cause and effect:** yesterday's top comment appears in the world today.
7. **Names on seats.** The strongest identity hook in the set.
8. **Comment option is simple:** one idea, "most liked wins".
9. **Templated production** across sports and venues.
10. **Dead air at the end:** about 4 s of dimmed end card. A cost, not a feature.

## 3. What we should adopt

- A stadium that is a **character**, filmed with deliberate camera moves.
- Kinetic captions at mobile scale, **but slower and calmer** (about 2.5 words/s, not 4).
- A **single, easy comment action** at the end.
- A repeatable **episode structure** so the series is cheap to continue.
- Showing **cause and effect** later (results episode).

## 4. What we should avoid

- The scoreboard HUD, `DAY n` counter, "1 follow = 1 seat", "30,000 seats", "your name on it" wording.
  These belong to someone else's identity and are the fastest route to looking like a copy.
- **Faked or mock comments, fake counters, fake fans.** The brief forbids it and so do our rules.
- **Open naming votes** (hijack risk, see V3).
- **Any promise of a seat, VIP status, prize or reward.** Our interim rules in `docs/legal-questions.md`
  say none can be promised today.
- Commerce, points, referrals (integrity wall).
- A dead 4-second end card. Our last frame should be the question.
- Pretending the app is interactive in public today if the footage is pre-rendered. Say "explore",
  not "play now", unless a public build exists.

## 5. Where COURT CROWD is genuinely better

| Area         | References                         | COURT CROWD                                                                         |
| ------------ | ---------------------------------- | ------------------------------------------------------------------------------------ |
| Architecture | Blocky, one-colour bowls           | Real bowl structure: courtside, lower, suites, middle, upper, roof, LED ring         |
| Camera       | One gliding move                   | Choreographed move that follows the architecture (exterior, roof, bowl, court, seat) |
| Voice        | Rapid, imperative, "follow me"     | Slower, cinematic, one confident question                                            |
| Honesty      | Mock-ups, promises                 | Real footage, no promises, explicit disclaimer                                       |
| Identity     | Day counter and HUD                | Restrained wordmark, one accent colour, calm type                                    |

---

## 6. Three treatments

### A. "The Stadium Is Waiting": cinematic reveal (recommended)

One unbroken camera path: dusk exterior, over the roof, into the bowl, across the court, along three
seat tiers, up the suites and boards, then a long pull-back to the full empty stadium. Sparse voice-over,
sparse type, one number, one question.

- **Strength:** shows our strongest asset (the architecture), is hardest to copy, and is the least
  formulaic against the references.
- **Risk:** less obvious "participate now" energy than the references. Mitigated by a very narrow
  question (three options, one word to answer).

### B. Social-first rapid progression

Fast caption cadence, counter, quick cuts through tiers, "comment your section".

- **Strength:** proven format.
- **Risk:** it is the references' format. Weakest on originality and worst for brand quality.

### C. "Find your place": identity-led

Open on a single seat, pull back to reveal 11,588, talk about "your seat".

- **Strength:** emotionally strongest idea.
- **Risk:** it implies seat ownership, and we cannot promise seats. **Park it** for the episode after the
  seat-assignment system exists.

### Recommendation: **Treatment A.** One idea, one move, one question.

The community question (section 8) is part of the treatment, not a second idea. We are not combining A, B
and C.

---

## 7. Final English voice-over script

Target: about **28.0 s** video, about **19 s** of speech, **50 words**, about 2.6 words/s, with deliberate
silence. All times are for the finished video.

Emphasis is in **bold**. `[beat]` is a pause.

| #   | Time        | Line                                                                | Emotion      | Delivery                                                  |
| --- | ----------- | ------------------------------------------------------------------- | ------------ | --------------------------------------------------------- |
| V1  | 0.2-2.3     | "Every seat in this stadium is **empty**."                          | Intrigue     | Low, close to the mic, slow on "empty"                    |
| V2  | 2.7-5.9     | "All **eleven thousand**, five hundred and eighty-eight."           | Scale, awe   | Rising, land on "eleven thousand"                         |
| V3  | 6.4-10.0    | "A digital arena, inspired by the scale of **Arthur Ashe Stadium**." | Wonder       | Warm, steady                                              |
|     | 10.0-12.0   | `[beat]` music swell, court reveal, **no voice**                    | Anticipation | Let the picture breathe                                   |
| V4a | 12.2-13.0   | "**Courtside.**"                                                    | Intimacy     | Short, hushed                                             |
| V4b | 14.0-14.9   | "**Lower bowl.**"                                                   | Energy       | Slightly bigger                                           |
| V4c | 15.6-16.4   | "**Upper deck.**"                                                   | Height       | Slightly bigger again                                     |
| V5  | 17.2-20.4   | "Built for the fans who **will** fill it."                          | Belonging    | Warm, sincere                                             |
| V6  | 21.0-23.8   | "**COURT CROWD.** [beat] One stadium. One global tennis community." | Confidence   | Brand name clipped, rest unhurried                        |
|     | 23.8-24.6   | `[beat]`                                                            | Tension      | Silence                                                   |
| V7  | 24.6-26.2   | "Where would **you** sit?"                                          | Invitation   | Genuinely asking, rising slightly, no "hard sell" ending  |

Emotional progression: **curiosity (V1) then awe (V2-V3) then anticipation (silence) then intimacy
(V4) then belonging (V5-V6) then invitation (V7).**

Naming note: "Arthur Ashe Stadium" appears in the voice-over because the brief wants it. It must always
sit beside the disclaimer. If you or counsel prefer zero use of the name, replace V3 with "A digital
arena, inspired by the scale of the biggest tennis stadium in the world." Your call.

Voice options (all EUR 0):

1. **Best: the founder's own recording** (phone voice memo, quiet room, a close-to-mouth pillow-fort
   setup). Free noise reduction and levelling in Audacity or FFmpeg.
2. Fallback: a free local text-to-speech engine **only if the specific voice licence allows commercial
   social use**; check each voice, record it in `docs/licenses.md`. Robotic voices will undercut the
   "cinematic" goal.
3. Platform-native voices are free but sound like everyone else.

No fake testimonials are written or implied anywhere.

---

## 8. Community call to action

Pinned comment (post it yourself immediately):

> Courtside, lower bowl or upper deck? One word is enough. Nothing is for sale and no seats are being
> given out yet. We are testing interest before we build any of it.

Rules for us:

- Closed options (three tiers), so replies are easy and cannot be hijacked.
- Reply to the first comments in the first hour. Replies are what teach the algorithm.
- Next episode shows the **real tally**, only real comments.
- No prize, no "comment to win", no promise of a seat.

---

## 9. Storyboard, shot timings and camera moves

9:16, 1080x1920, 30 fps, **28.0 s = 840 frames.** One virtual camera, no hard cuts, only one soft dip at
the court reveal.

| #   | Time        | Frames    | Shot and camera move                                                                                                                             | Voice | On-screen                                        |
| --- | ----------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----- | ------------------------------------------------ |
| S1  | 0.0-2.4     | 0-72      | **Exterior at dusk.** Aerial three-quarter view, fast dolly-in and slight descent. First frame already shows the whole bowl (no black intro).     | V1    | `EVERY SEAT` / `IS EMPTY`                        |
| S2  | 2.4-6.2     | 72-186    | Orbit about 90 degrees around the exterior, rising then tilting down toward the roof opening. Ease-in-out.                                       | V2    | `11,588` count-up from 0 (1.2 s), `VIRTUAL SEATS` |
| S3  | 6.2-10.2    | 186-306   | **Dive over the roof edge** into the bowl, bank gently, glide at upper-deck height and start to rotate toward the court.                          | V3    | `INSPIRED BY THE SCALE OF ARTHUR ASHE STADIUM` (small) |
| S4  | 10.2-12.0   | 306-360   | **Court reveal.** Low skim from the baseline at net height toward the net, then tilt up to the bowl wall. Music swell, voice silent.             | none  | none                                             |
| S5a | 12.0-13.8   | 360-414   | **Courtside** row: slow lateral push along the front row, settle on a single seat with a soft highlight.                                         | V4a   | `COURTSIDE`                                      |
| S5b | 13.8-15.4   | 414-462   | **Lower bowl**: tilt up along the rake, push toward one section.                                                                                 | V4b   | `LOWER BOWL`                                     |
| S5c | 15.4-17.0   | 462-510   | **Upper deck**: high crane move looking back down toward the court.                                                                              | V4c   | `UPPER DECK`                                     |
| S6  | 17.0-20.5   | 510-615   | **Suites and boards.** Slow lateral track along the suite level (VIP and sponsor boxes), then low across the **courtside advertising boards**.    | V5    | none (let the architecture speak)                |
| S7  | 20.5-24.0   | 615-720   | **Pull-back.** Start on one seat, crane up and back to the full bowl, then out through the roof to the wide exterior at dusk.                    | V6    | `COURT CROWD` wordmark at 21.0                   |
| S8  | 24.0-28.0   | 720-840   | **Hold** on the wide empty stadium, almost still. Question appears at 24.6.                                                                      | V7    | `WHERE WOULD YOU SIT?` + three options, tagline, disclaimer |

Camera principles:

- **Never static.** Even holds drift about 1-2% over their duration.
- **Speed follows the voice:** fast in S1, smooth in S2-S3, slow and low in S4, intimate in S5.
- **Leading lines:** use the seat rows, the aisles and the court lines to carry the eye.
- **Move through architecture**, do not cut. The roof opening is the main "door".
- **Advertising boards** show **only fictional or COURT CROWD placeholder text.** No real brand marks,
  no sponsor trademarks.

## 10. Typography and subtitle plan

- **Safe zone:** keep text away from the top 250 px and bottom 480 px (platform UI) and 64 px at the sides.
  Main captions sit at about 58-66% of the height, just below centre.
- **Type:** bold condensed capitals for captions (free, open-licence options such as Bebas Neue,
  Oswald or Anton; Inter is already installed here for secondary text). Download locally and log the
  licence in `docs/licenses.md`. Size around 120-150 px for captions, 36 px minimum for the disclaimer.
- **Colour:** white text, a single brand accent for the keyword, dark soft shadow. Pull exact values from
  the design tokens already in the app. No scoreboard HUD, no day counter.
- **Rhythm:** 1-3 words per chunk, each on screen at least 0.7 s (calmer than the references' 0.3-0.5 s).
  A fade-and-rise of 6 frames, not a bounce.
- **Persistent:** none, except a small wordmark in the safe zone from S7.
- **Disclaimer:** "Independent fan concept. Not affiliated with or endorsed by the US Open or USTA."
  Shown on the S3 micro-line (inspiration credit), again as a small line in S8 for the full 4 s, and
  first in the post caption.

Subtitle text (also upload as captions where the platform allows):

```
0.2   EVERY SEAT / IS EMPTY
2.7   ALL ELEVEN THOUSAND, / FIVE HUNDRED AND EIGHTY-EIGHT
6.4   A DIGITAL ARENA, / INSPIRED BY THE SCALE / OF ARTHUR ASHE STADIUM
12.2  COURTSIDE
14.0  LOWER BOWL
15.6  UPPER DECK
17.2  BUILT FOR THE FANS / WHO WILL FILL IT
21.0  COURT CROWD
22.2  ONE STADIUM. / ONE GLOBAL TENNIS COMMUNITY.
24.6  WHERE WOULD YOU SIT?
```

End frame (S8, 26.2-28.0): `WHERE WOULD YOU SIT?` large, then `COURTSIDE  |  LOWER BOWL  |  UPPER DECK`,
then the tagline `THE STADIUM BELONGS TO THE FANS.` and the disclaimer. Note: "belongs" is your tagline
direction; it is fine as brand voice, but never use it next to anything that suggests actual ownership.

## 11. Caption, hashtags, first comment

**Caption (TikTok and Reels):**

> Every seat is empty. All 11,588 of them. 🎾
>
> COURT CROWD is a digital tennis stadium we're building for fans everywhere.
>
> Where would you sit? Courtside, lower bowl or upper deck? 👇
>
> Independent fan concept. Not affiliated with or endorsed by the US Open or USTA.

**Hashtags (5 or fewer):** `#tennis #tennisfans #tennistok #stadiumdesign #courtcrowd`

I recommend **not** using `#usopen` or `#arthurashe`: they route the video into official feeds and
suggest an association we explicitly disclaim. Tell me if you want them anyway.

## 12. Thumbnail (cover) concept

- Frame from S2 or S8: the **whole empty bowl at dusk** with **one seat lit in the accent colour**.
- Text: `WHERE WOULD / YOU SIT?` in two lines, centred.
- Check the **centred 3:4 crop (1080x1440)** that profile grids use, as well as the full 9:16.
- Different from every reference cover (they show "DAY n" or a counter).

---

## 13. Production workflow (free tools only)

**Blocking prerequisite:** capture from your local 3D app (M2 or whichever build you have). Please tell
me where that build lives (branch, repo or local folder).

| Stage             | Free tool                                                                       | Notes                                                                                                                             |
| ----------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1. Camera path    | Hand-authored keyframes (position, look-at, time) for S1-S8 in a JSON file       | Needs a small dev-only "capture mode" in the app. **That is app code and needs your approval.**                                   |
| 2. Capture        | Option A, manual: screen-record the local build at 60 fps in a 9:16 window. Option B, deterministic: step the camera frame by frame and save PNGs at exactly 30 fps | B (Playwright is already a dev dependency) gives clean, repeatable frames and does not depend on real-time performance. In the cloud container the GPU is software-rendered, so B is the only reliable way to render there. |
| 3. Edit and grade | FFmpeg (installed) for assembly; **Shotcut, Kdenlive or DaVinci Resolve Free** if you want a timeline | Avoid CapCut Pro features and watermarked exports.                                                                              |
| 4. Captions       | Generate an `.ass` file from the timing table with a script, burn in with FFmpeg | Keeps captions exactly on the frame grid.                                                                                         |
| 5. Voice          | Founder recording, Audacity (free) for noise reduction and levelling             | Record V1-V7 as separate takes.                                                                                                   |
| 6. Music          | Prefer **CC0** tracks, or sounds we synthesise ourselves with FFmpeg (risers, whooshes). Otherwise the platform's own library when posting | Free sites differ (attribution, Content ID, business-account limits). **Re-check the licence on the day** and log it in `docs/licenses.md`, as `costs.md` already requires. |
| 7. Mix and master | FFmpeg `loudnorm`, target about -14 LUFS, voice 6-10 dB over music, duck music under voice | Check on a phone speaker.                                                                                                        |
| 8. Export         | H.264 High, 1080x1920, 30 fps, yuv420p, about 12-16 Mbps, AAC 192 kbps           | Keep one master and never re-encode a re-encode.                                                                                  |
| 9. QA             | Phone preview on both TikTok and Reels safe zones                                | Check captions are readable at arm's length, with sound off.                                                                      |

**Estimated effort once footage exists:** about 1 working day for a first cut, 1 more for sound and
polish. EUR 0 cash cost.

### Rendering status

- FFmpeg and Playwright are available, so a **draft render is feasible**.
- It is **not possible today** from this repository, because the repo has no 3D scene.
- A silent "animatic" from the 2D layout images is possible, but it would not represent the 3D stadium
  and I would not call it a draft of the video.

---

## 14. Content strategy: the next 10 videos

**Repeatable episode skeleton** (every episode, 20-30 s): a visual hook in the first second, one
camera move that shows something new about the stadium, one number or fact, one closed-option question.
Keep the calm voice. Keep the disclaimer. No prizes, no seat promises, no commerce until the relevant
approvals exist.

| #   | Working title                    | Format          | New thing shown                                | Question (closed options)                           |
| --- | -------------------------------- | --------------- | ----------------------------------------------- | --------------------------------------------------- |
| 1   | The Stadium Is Waiting           | Cinematic       | Whole stadium                                   | Courtside, lower bowl or upper deck?                |
| 2   | You picked: [result]             | Results         | Real tally from video 1, camera flies to winner | Day session or night session?                       |
| 3   | Three Seats, One Point           | POV             | The same rally from three seats                 | Which view won?                                     |
| 4   | 11,588 Seats, Built Live         | Build timelapse | Seats appearing by tier                         | Which tier should we detail next?                   |
| 5   | Dusk to Floodlights              | Cinematic       | Lighting changes                                | Day or night?                                       |
| 6   | The Courtside Boards             | Detail          | Suites and fictional advertising boards         | Which boards look best?                             |
| 7   | Pick the Surface                 | Closed vote     | Hard, clay or grass swatches on court           | Blue, green or clay?                                |
| 8   | From a Plan to a Stadium         | Dev diary       | The 2D layout becoming 3D                       | What do you want to see being built?                |
| 9   | A Seat Plate Concept             | Concept         | A mocked-up seat plate, labelled "concept"      | What would you want written there?                  |
| 10  | What Happens Next                | Roadmap         | Honest status of the project                    | Which part should we open first?                    |

Variety: 3 cinematic, 2 results/poll, 1 POV, 1 build, 1 detail, 1 dev diary, 1 concept.

- **Cadence:** 3 per week, about 3.5 weeks. Same slot each week.
- **Rules:** results episodes show **only real tallies**. Seat-plate concept must be labelled concept and
  not collect names. Never show real usernames on seats without opt-in (see `docs/privacy`).
- **Metrics to watch:** 2-second and 6-second holds, completion rate, comments per 1,000 views, shares,
  profile visits, followers gained.
- **Decision rule:** after videos 1-3, keep the format with the best comments per 1,000 views and drop
  the weakest. Do not chase raw view counts.

---

## 15. What I need from you

1. Re-send the **two missing reference videos** (or confirm only five exist).
2. **Where is the 3D build?** Branch, repo or local machine, and which version.
3. Approve **Treatment A**, or choose another.
4. Confirm the voice plan: **your own recording** (recommended).
5. Confirm the naming line for V3 (use "Arthur Ashe Stadium" or the generic version).
6. Approve, or not, a **dev-only capture mode** for the app (deterministic frames and a camera-path
   file). This touches app code, so I have not started it.

I stopped here as requested. No video-production code has been written.
