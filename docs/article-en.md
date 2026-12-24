# Plainly: official letters, in plain words — on your device

**Category:** Daily Life Enhancement · `#daily-life-enhancement`
**Live app:** https://plainly-notice.amplify.app · **Code:** https://github.com/trustdoggy/plainly · **Demo video:** https://youtu.be/SbM_D0E_Ktc

## What I built

Plainly is a small web app for a very ordinary, very stressful moment: a hospital, the district office or the insurance corporation sends a letter you cannot quite parse, and you have to work out what it wants, by when, how much, and with which documents. You paste the text of the notice into Plainly. In under a second it gives you the deadline (with a D-day countdown), the amount, the documents to bring, the contact details, the warning lines to notice, a one-line gist in Korean **and** English, a to-do checklist, questions to ask the sender, and a one-click calendar file (.ics) with a reminder. Then, if you want, a small language model running **inside your browser** rewrites the notice in plain Korean or English.

Every fact is linked back to the sentence it came from. Click “See source” and the original text scrolls to that line and highlights it in one of six colours. If the notice does not state a deadline, Plainly says “No date found” instead of inventing one.

Why it matters: in Korea, life admin arrives as dense formal letters — a health-insurance premium notice, a check-up appointment, a district grant application, a parking fine. Adult children end up doing this triage for their parents, usually by photographing a letter and messaging “what does this mean?”. Plainly is built for that person: it turns the letter into a short list of things to do and dates not to miss. The interface is bilingual (Korean/English), so it also helps foreign residents reading a notice in Korea or Koreans reading an English one.

## My “aha” moment

My first sketch sent the notice to a cloud language model. Then I looked at the examples I was testing with: names, addresses, resident numbers, hospital details. The letters people most want help reading are exactly the ones they least want to upload. So I moved the intelligence on-device — and the architecture turned into the product’s best feature: nothing you paste leaves your browser, there is no backend and no API key, and the hosting bill is $0.

The second, smaller aha: for this job a language model is the wrong tool for the facts. Dates, amounts and documents need to be exactly right and provable. So Plainly extracts them with a deterministic, rules-based engine that works for both Korean and English phrasing, and attaches each value to its character span in the original text. The on-device model (Qwen2.5-0.5B-Instruct via Transformers.js) is used only to explain, fed the confirmed facts and told never to invent a date or an amount. Deterministic facts first, generative explanation second — that combination felt much more honest than a chat box that summarises and hopes.

Share links follow the same idea: the document is compressed into the URL fragment (`#doc=…`), which browsers never send to a server. Send the link to a family member and they see the same analysis — with no account and no database.

## A tip for the builder community

If you bundle a browser ML library with a Node-only native dependency (Transformers.js pulls in `onnxruntime-node`), use `"install": "npm ci --ignore-scripts"` in your Amplify deploy settings. The browser build does not need the Node binary, and skipping its post-install keeps the Amplify build light and quick. Also, let the Amplify skill write `amplify.jsonc`: install it with `aws agent-toolkit add-skill --skill-name aws-amplify`, then `aws amplifygen3 create` and `deploy`. My app is a plain Vite + React + TypeScript static site — `output_directory: "dist"` — and I did not need a backend, environment variables or a single IAM change.

The resource that helped me most was the Amplify guide “Deploy with AI coding agents”, plus the Amplify pricing page: the Gen 3 Basic plan is $0/month with allowances that pause instead of billing, which is what made “free for the people I’m building this for” true.

## What I learned and would do differently

I learned how far a careful rules-based extractor can go once you score dates by their surroundings (a date followed by “까지” or preceded by “by” is a deadline; a window “A부터 B까지” ends at B; an issue date is not a deadline). I also learned to design the evidence model first: once every fact is a span with a quote, the highlights, the gist, the questions and the checklist all fall out of the same structure. Next time I would start there on day one.

What I would do differently: I would add photo/PDF input (on-device OCR) sooner, because most people have a photo of a letter, not its text. I would also test on a low-memory machine earlier — the CPU fallback for the 0.5B model is much slower than WebGPU, and the UI should say so from the start (it now does). And I would make the “no date found” state a first-class design earlier: showing what the notice does not say is as useful as what it does.

## What it costs to run

- **Hosting: $0/month.** The app is a static build on AWS Amplify Gen 3, Basic plan: 25 apps, 5 vCPU-hours of builds/compute, 400 GB-hours of memory, 100 GB of data transfer and 1M CDN requests per month. When an allowance is reached the resource pauses until the next month — Amplify never bills you on Basic. HTTPS, the `amplify.app` domain and managed AWS WAF rules come with it.
- **AI: $0/month.** Inference runs on the visitor’s device. The model files are downloaded once from Hugging Face’s CDN (about 480 MB on WebGPU, cached by the browser) and only when a visitor presses an “Explain” button.
- **Backend, database, API keys: none.**

Total running cost at hackathon-judging traffic: **$0 per month**.

## Links

- Live app: https://plainly-notice.amplify.app
- Source code (MIT): https://github.com/trustdoggy/plainly
- Demo video (under 3 minutes): https://youtu.be/SbM_D0E_Ktc

*AWS Amplify Your Ideas — Daily Life Enhancement — #AWSAmplifyCompetition*
