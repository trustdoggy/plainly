# Plainly — 3-minute demo video script (target 2:50, hard limit 3:00)

Rules reminders (official): **under 3 minutes**, **say the competition name out loud** ("AWS Amplify Your Ideas"), and put **`#AWSAmplifyCompetition` as the first line of the video description**. Upload to YouTube (publicly visible), Vimeo, Facebook Video or Youku. No third-party music/trademarks.

Suggested YouTube description:

```
#AWSAmplifyCompetition
Plainly — official letters, in plain words, on your device.
Entry for AWS Amplify Your Ideas · Category: Daily Life Enhancement (#daily-life-enhancement)

Live app: https://plainly-notice.amplify.app
Source (MIT): https://github.com/trustdoggy/plainly

Plainly extracts the deadline, amount, documents and to-dos from a notice (Korean or English), links every fact to the sentence it came from, and can explain it in plain words with a small AI model that runs inside the browser. Nothing you paste leaves your device. Hosted on AWS Amplify Gen 3 (Basic plan, $0/month).
```

## Recording setup

- Desktop Chrome (WebGPU available), 1920×1080 window, browser zoom ~110%, bookmarks bar hidden, a clean profile so the first AI click shows the one-time model download (about 480 MB; on a fast line it takes ~10–30 s — you may cut the wait in editing, but keep the progress bar visible for a second or two).
- Clear history first: open the app, click "모두 지우기 / Clear all" so the first visit auto-previews the sample.
- Check the microphone; speak the script in a natural pace (the timing below assumes calm speech).
- Switch the UI to **한국어** for the first half and use the **EN** sample for the second, or stay in Korean and use the English buttons — either works; the script says the English words in quotes.

## Script

| Time | On screen | Voice-over |
|---|---|---|
| 0:00–0:10 | The health-insurance sample text in the textarea, cursor on the `납부기한` line. | "This is a health-insurance letter from Korea. Several dates, two amounts, a lot of formal words — and one question: what am I supposed to do before December 31st?" |
| 0:10–0:20 | Same. | "This is **Plainly** — my entry for the **AWS Amplify Your Ideas** competition." *(say the name clearly)* |
| 0:20–0:42 | Click the sample chip if needed, press **안내문 분석하기**, let the result appear; hover the D-12 badge, the amount, the document chip, the risk chips; read the "한 줄 요지" box. | "I paste the notice and press analyze. In under a second: the deadline, December 31st, with a D-12 countdown; the total, 148,320 won, with the breakdown; the receipt to keep; the phone number and website; and two warnings — a hard deadline and late-payment charges. It also writes the same gist in English." |
| 0:42–1:00 | Click **근거 보기** on the deadline card. The source panel opens and the matching sentence pulses in red. | "Every card is tied to the sentence it came from. Click 'See source' and the original text scrolls to the exact words and highlights them. If a notice doesn't state a deadline, Plainly says so — it doesn't guess." |
| 1:00–1:18 | Tick the first checklist item. Click **캘린더에 추가 (.ics)** (show the downloaded file name / open the calendar event if quick). | "It turns the letter into a checklist that remembers my ticks on this device, and gives me a calendar file with a reminder the day before." |
| 1:18–1:32 | Click **가족에게 링크로 보내기** (toast appears). | "I can send my mom a link. The letter itself is compressed after the `#` in the link, so it never touches a server — whoever opens it sees the same analysis." |
| 1:32–1:52 | Click the **Parking permit (EN)** sample, then the **과태료 부과 통지** sample. | "The same engine reads English notices — a parking-permit renewal gives the fee in dollars and the documents to upload — and other kinds of mail, like this fine notice, which it flags as a fine with late charges." |
| 1:52–2:25 | Click **Explain in English** (or **한국어로 쉽게 설명**). Show the progress bar for a couple of seconds, then the streamed explanation. Scroll to the footer and point at the network meter. | "Now the part I like most. 'Explain it simply' runs a small language model right here in the browser — Qwen 2.5, half a billion parameters, on WebGPU. It gets the letter and the confirmed facts, and it is told never to invent a date or an amount. The model is downloaded once — about 480 megabytes — and then cached. Look at the footer: the only off-site requests are for the model files. The letter itself never leaves my laptop." |
| 2:25–2:42 | Cut to `amplify.jsonc` and the `aws amplifygen3 deploy` output (the `Visit:` URL), or the terminal showing the skill install (`Installed aws-amplify (v3)`). | "Under the hood it's a static Vite and React app. I installed the AWS Amplify skill through the AWS Agent Toolkit, let it create `amplify.jsonc`, and deployed with `aws amplifygen3 deploy` to Amplify Gen 3 on the Basic plan. No backend, no database, no API keys — HTTPS and the managed firewall come with Amplify. The hosting cost is zero dollars a month." |
| 2:42–2:53 | Back to the app, the "한 줄 요지" box. | "My first version sent letters to a cloud model. But the letters people most want help reading are the ones they least want to upload. Moving the model on-device wasn't just a privacy fix — it became the feature, and the reason this costs nothing to run." |
| 2:53–3:00 | End card: app URL · GitHub · `#AWSAmplifyCompetition`. | "Plainly — official letters, in plain words, on your device. It's open source, it's live, and it was built for the AWS Amplify Your Ideas competition. Thank you." |

## Editing notes

- Keep it **under 3:00** (2:45–2:55 is ideal; judges are not required to watch past 3 minutes).
- The verbal mention of “AWS Amplify Your Ideas” at 0:10–0:20 and the first line of the description are the two explicitly required disclosures.
- If the model is already cached, say "the model is cached now" and skip the progress sentence — do not fake a download.
- If WebGPU is not available on the recording machine, the app falls back to CPU and shows "CPU (WASM)"; generation may take a minute or more — trim the wait or re-record on a WebGPU machine. Do not claim WebGPU in the voice-over if the footer shows CPU.
- No background music you don't own; the app itself is silent.
