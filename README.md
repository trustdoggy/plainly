# Plainly — official letters, in plain words, on your device

> Paste a notice. Get the deadline, the amount, the documents to bring and the to-dos — every fact linked to the sentence it came from. Optionally, a small language model running **inside the browser** rewrites it in plain Korean or English.
>
> **Nothing you paste leaves your browser.** No backend, no database, no API keys — a static site on **AWS Amplify Gen 3 (Basic plan, $0/month)**.
>
> **Live app:** <https://plainly-notice.amplify.app> · **Code:** <https://github.com/trustdoggy/plainly> · **Demo video:** <https://youtu.be/SbM_D0E_Ktc>

![Plainly desktop screenshot](e2e/screenshots/01-ko-desktop.png)

Built for the [AWS Amplify Your Ideas](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas) hackathon · Category: **Daily Life Enhancement** (`#daily-life-enhancement`) · License: MIT.

---

## The problem

Life admin in Korea arrives as dense formal letters: a health-insurance bill, a hospital check-up notice, a district-office grant application, a parking fine. People photograph them and send them to family members — or to a chatbot — asking "what do I actually have to do?".

1. **The deadline and amount are buried** in formality, parentheses and footnotes.
2. **The letters people most want help reading are the ones they least want to upload** — they carry names, addresses, resident numbers and health details.
3. Most AI document tools assume a server and an API key, so a small side project ends up with a monthly bill and a privacy policy to write.

Plainly is built around one specific user: **an adult managing their own and their parents' paperwork in Korea** (and, in English, a newcomer reading their first local notice). It does the three things that user needs — and nothing is sent anywhere.

## What it does

| | |
|---|---|
| **Evidence-linked facts** | Deadline / appointment date (with time and D-day), amount (KRW or USD, plus the breakdown), required documents, contacts (phone, link, email) and risk phrases. Every card shows the sentence it came from; the source text is highlighted in six colours and “See source” scrolls to the exact span. |
| **One-line gist in Korean *and* English** | Generated deterministically from the extracted facts (no AI needed). Korean letters get an English gist and vice-versa. |
| **To-do checklist** | 2–3 generated steps for the document type plus up to 3 imperative lines pulled from the notice. Ticks are saved in `localStorage`. |
| **Calendar file (.ics)** | One click downloads an all-day (or timed) event with a one-day-before reminder (plus a 2-hour reminder for timed appointments). |
| **Questions to ask** | 3–4 questions to ask the sender by phone, tailored to what the notice does *not* answer. |
| **On-device AI explanation** | On request, [Transformers.js](https://huggingface.co/docs/transformers.js) runs **Qwen2.5-0.5B-Instruct** in the browser (WebGPU with a WASM CPU fallback) to explain the notice simply and list what to do. The model is fetched once (~480 MB on WebGPU) and cached by the browser. |
| **Share as a link** | “Share as a link” packs the *compressed document text into the URL fragment* (`#doc=…`), which browsers never send to a server. Send it to family and they see the same analysis — with no account and no storage. |
| **Read aloud** | Uses the browser's built-in SpeechSynthesis (`ko-KR` / `en-US`) for low-vision users or when reading is tiring. |
| **Bilingual UI** | Korean and English, chosen from the browser language and switchable in the header. |
| **Bilingual sample notices** | Five clearly-labelled fictional samples (health-premium bill, check-up appointment, grant application, parking-permit renewal in English, fine notice) so you can try it in one click. |
| **Network meter** | The footer counts off-site requests the page has made. Before using AI it reads **0**; after an AI run it lists the model hosts only. |

### Supported document types (rules-based classifier)

`payment` (bill / premium), `fine` (fine or penalty), `appointment` (check-up, visit), `application` (submit / apply), `benefit` (grant / refund), `renewal`, `inspection`, `general`.

## How it works

```
src/
  lib/
    extract.ts   rules-based extractor: dates, deadlines, amounts, documents, contacts,
                 risks, doc type, gist, checklist, questions + highlight builder
    format.ts    date / money / D-day formatting (ko-KR, en-US)
    ics.ts       RFC 5545 .ics builder (all-day & timed events, VALARM reminders, line folding)
    share.ts     deflate-raw + base64url into the URL fragment (#doc=…)
    ai.ts        Transformers.js pipeline (Qwen2.5-0.5B-Instruct, WebGPU → WASM fallback)
    netlog.ts    fetch/XHR observer that powers the “0 off-site requests” meter
    storage.ts   localStorage history (last 8 documents, max 12,000 chars each)
    summary.ts   plain-text summary for the clipboard
    samples.ts   the five sample notices
    i18n.ts      ko / en UI strings
  components/    Header, Composer, ResultView, AiPanel, SourceText, Footer
  App.tsx        state, history, share links, .ics download, speech, toast
```

**Extraction is deliberately not an LLM.** Dates (`2026년 12월 31일(목)`, `2027-01-15`, `January 15, 2027`, `1/20`, `7일 이내`…), amounts (`148,320원`, `5만원`, `$45.00`), document nouns, phone numbers and risk phrases are pulled out with deterministic patterns and scored by their surrounding wording (e.g. a date followed by `까지`, or preceded by `by`, becomes the deadline; a window `A부터 B까지` resolves to `B`; an issue date is ignored). That gives:

- **verifiable evidence** — each fact is a character span in the original text,
- **instant results** — no model download needed for the core experience,
- **predictable privacy** — the core has zero network requests.

The on-device LLM is an optional layer on top: it receives the notice and the *confirmed facts* and is instructed never to invent dates, amounts or documents.

### Privacy & the “0 requests” claim

The core analysis, highlights, gist, checklist, `.ics`, share-link encoding, speech and history are all local. The only thing that ever fetches from the network after page load is the optional AI model:

- the library chunk is part of this site's own bundle,
- the model weights come from `huggingface.co` (which redirected to a Hugging Face CDN on AWS in our tests),
- nothing from the document is ever sent.

The footer meter wraps `fetch`/`XMLHttpRequest` and shows off-site requests live, so anyone can check the claim in the page itself (and in DevTools).

## Run locally

Requirements: **Node.js 24+** and npm. (The Playwright verification also needs Python 3 + `playwright`.)

```bash
npm ci --ignore-scripts     # --ignore-scripts skips the Node-only onnxruntime binary, which the browser build does not use
npm run dev                 # http://localhost:5173
npm test                    # 22 unit tests for the extractor (vitest)
npm run build               # tsc --noEmit && vite build → dist/
npm run preview             # serve dist/ on http://localhost:4173
```

### End-to-end verification (Playwright, Chromium)

The production build was verified with a 25-step Playwright script (Korean desktop, English desktop, mobile 390 px) covering:

- auto-preview sample, deadline/amount/document extraction, D-day, risk chips
- switching samples (appointment, fine), custom notice analysis, history persistence
- evidence highlight, checklist tick persistence across reload
- `.ics` download contents (`DTSTART;VALUE=DATE:20270103`, `VALARM -P1D`, filename)
- clipboard summary, share-link round-trip in a new tab, empty-input validation
- English UI + English sample, on-device AI blocked-network error state
- no horizontal overflow on a 390 px viewport

```bash
npm run preview &                                # serves dist/
python3 e2e/verify.py http://127.0.0.1:4173      # 25 checks, writes e2e/screenshots/
python3 e2e/ai_smoke.py http://127.0.0.1:4173    # optional: runs the real model (downloads ~0.5–0.8 GB)
```

Screenshots and the downloaded `.ics` are in `e2e/screenshots/`.

> **Model runtime note:** the real generation step could not be completed inside the 4 GB build sandbox used to prepare this repo (Chromium's renderer and Node both ran out of memory when loading the 0.5B model). The model download itself worked (483 MB in ~10 s) and the blocked-network error path is covered by the Playwright test. Before recording the demo, run `ai_smoke.py` — or just open the deployed site in Chrome — on a normal laptop (8 GB+ RAM, ideally WebGPU) and confirm the “Generated on your device” output appears.

## Deploy to AWS Amplify Gen 3

This repo is already shaped for the Amplify Gen 3 CLI (see [`amplify.jsonc`](amplify.jsonc) and the Amplify skill installed through the AWS Agent Toolkit: `aws agent-toolkit add-skill --skill-name aws-amplify`).

```bash
# 1. AWS CLI v2 (2.43+) and Node 24+
aws --version            # needs `aws amplifygen3` → v2.43.0 or later

# 2. Sign in with the AWS account (Free plan is enough: Amplify is a Free-plan service)
aws login

# 3. Create the app and write/confirm amplify.jsonc (already committed here)
aws amplifygen3 create --name plainly-notice

# 4. Deploy to the preview environment (public, shareable URL)
aws amplifygen3 deploy
# → prints: Visit: https://preview-<id>--plainly-notice.amplify.app/

# 5. When ready for the submission link, promote to production
aws amplifygen3 deploy -e production
# → https://plainly-notice.amplify.app/
```

No environment variables, secrets, backend, database or IAM setup are needed. `amplify.jsonc` uses `npm ci --ignore-scripts` so the build service does not download the unused Node ONNX runtime. Amplify Gen 3 hosting provides HTTPS, the `amplify.app` domain and managed AWS WAF rules by default.

### Cost to run (for the required “cost” section of the article)

| Item | Cost |
|---|---|
| AWS Amplify Hosting, Gen 3 **Basic** plan (hosting, 25 apps, 5 vCPU-hours of builds/compute, 400 GB-hours memory, 100 GB transfer, 1M CDN requests per month; allowances pause instead of billing) | **$0 / month** |
| Backend, database, API keys | none |
| AI inference | **$0** — runs on the visitor's device |
| Model hosting | Hugging Face CDN, $0 to us |
| **Total** | **$0 / month** |

At hackathon-judging traffic (a few hundred visits) the site stays far inside the Basic allowances. If the site ever became popular, the Basic allowances would pause rather than produce a surprise bill. The core bundle is about 106 kB gzipped (HTML + CSS + JS); the AI runtime adds a ~172 kB gzipped chunk and a 27 MB WASM binary that are fetched only when a visitor presses an “Explain” button, and the model weights come from Hugging Face’s CDN, not from this site.

## Repository notes

- `evidence/skill-install.txt` — record of installing the **AWS Amplify skill (v3)** through `aws agent-toolkit add-skill --skill-name aws-amplify`, the version of the AWS CLI and the skill reference files that were used to build and deploy-configure this app.
- `e2e/verify.py`, `e2e/ai_smoke.py` — Playwright checks.
- `e2e/screenshots/` — desktop (ko/en), AI error state, mobile, and the generated `.ics`.
- `docs/article-en.md` — the 500+ word Builder Center article (links to be filled in once deployed).
- `docs/demo-script.md` — the under-3-minute demo video script.

## Limitations & next ideas

- Text only: PDFs and photos are not parsed yet (copy the text and paste). A client-side OCR step is the obvious next addition.
- The rules-based extractor targets Korean and English notice phrasing; unusual layouts can miss a fact — which is why every fact is evidence-linked and missing facts are shown as “not found” rather than guessed.
- On-device 0.5B text is a helper, not an authority: the UI says so and keeps dates/amounts anchored to the confirmed facts.
- The WASM CPU fallback is slow compared with WebGPU; WebGPU (Chrome/Edge on a modern laptop) is the recommended path.

## License

MIT — see [LICENSE](LICENSE).
