# job-form-adapter

Phase 1 of the job-application project: a small adapter that reads a real
company application form, works out what it asks, fills it from a candidate
profile, and stops before submit.

One form, one profile. No dashboard, no bot.

## What it does

1. **Opens** a public application page. No login, no account.
2. **Reads** the live form: every text field, phone field, file input and custom
   dropdown question, with its label, type, required flag and options.
3. **Maps** each question onto one fixed internal schema (`schema.json`) with
   label rules in `src/map.js`. Anything the rules do not recognise is reported,
   never guessed.
4. **Fills** from `profile.json`: text, phone with country code, city
   autocomplete, dropdown answers, PDF resume and cover letter.
5. **Verifies** by reading every value back off the page.
6. **Stops** before submit.

## How to run it

```bash
npm install
npx playwright install chrome      # or point executablePath at a local Chrome
node src/run.js --url "https://job-boards.greenhouse.io/vercel/jobs/6288853004"
```

Flags: `--url`, `--out` (default `out/`), `--headless false`, `--slow` (typing
delay in ms).

Outputs land in `out/`:

| File | What it is |
|---|---|
| `01-form-filled.png` | the whole form as the adapter left it |
| `02-form-filled-top.png`, `03-form-filled-bottom.png` | the same form in two readable halves |
| `04-field-map.png` | the run report: every field, its schema path, the value written, its status |
| `report.json` | the same data as JSON |
| `extracted-fields.json` | raw field extraction |
| `run.mp4` | screen recording of the run |

## What it deliberately does not do

- **It never submits.** The submit button is located and recorded, never
  clicked.
- **It never answers consent, privacy or accuracy attestations.** Those stay
  empty for the candidate to answer.
- **It never invents a value.** Anything missing from the profile stays blank
  and is listed in the report as `empty_in_profile`.
- **No login, no CAPTCHA, no anti-bot step, no account of any kind.**

The candidate in `profile.json` and the two PDFs in `assets/` are fictional demo
data. No real application was sent anywhere.

## The run on Vercel's "Software Engineer, Full-Stack" form

20 fields read → 16 filled → 3 left for the candidate → 1 with no value in the
profile → 0 submitted, 0 failed.

## What it handles

- Public Greenhouse application forms, including the React-rendered form and its
  dropdown widgets. No login needed.
- Text, email, phone with the country dial-code picker, city autocomplete, file
  upload, and custom single-choice questions.
- Reading each dropdown's real option list before choosing, so an answer is only
  picked when the form actually offers it.
- Rules-based mapping to a fixed schema, with unmatched questions listed.
- Read-back verification of every value after it is written.

## Limits of this version

- No submit, login, CAPTCHA or anti-bot step. It stops at the last field.
- Native `<select>`, multi-select, checkbox groups and multi-file upload: code
  paths partly exist, none are exercised by this form.
- Long free-text essay questions: it fills what the profile holds, nothing more.
- No multi-step forms, no resume parsing, and it does not find the form by
  itself. The job URL is given to it.

## Layout

```
profile.json      candidate data the adapter fills from
schema.json       the fixed internal schema
src/extract.js    reads the live form
src/map.js        field -> schema rules
src/fill.js       writes values, never submits
src/report.js     renders the run report
src/run.js        runs the steps and writes out/
assets/           demo resume and cover letter (generated)
```
