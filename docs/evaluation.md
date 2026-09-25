# ClaimChain evaluation

The benchmark contains 100 labelled FEVER claims: 34 Supported, 33 Disputed, and 33 Unverified. See the sample manifest for the exact selection procedure and license. [FEVER sample](../eval/README.md)

## Run

```sh
npm ci
npm run eval -- --limit 100 --validate
npm run eval -- --limit 100
```

The validation command checks labels without provider access. For the live command, supply `GROQ_API_KEY` and `WIKIMEDIA_CONTACT` in the process environment. The runner uses Groq and English Wikipedia with the application provider implementations, including the Wikipedia cache, pacing, and bounded retries. It processes claims in sequence and starts with the gold claim text, so extraction quality is outside the measurement. Use a fresh process and leave the hourly Groq budget at its evaluation default of 300. The optional `GROQ_MODEL` selects a different model and is recorded in the metrics.

Each run writes timestamped JSONL and a companion metrics JSON file to `eval/results/`. The JSONL contains actual queries, retrieved evidence, decisions or errors, duration, and outbound LLM call count per claim. Rows are appended as they finish. Reaching the Groq budget saves a partial report and exits with an error.

## Metrics

- Agreement divides correct verdicts by all attempted claims. Precision divides true positives by predicted positives. Recall divides true positives by all gold examples of the class. Zero denominators appear as `null`.
- Confusion-matrix rows are gold labels. Columns are ClaimChain verdicts plus Error. Mixed is reported separately because FEVER has no equivalent. Retrieval and model errors have their own column.
- False-Supported rate divides Supported predictions on Disputed or Unverified gold claims by all attempted claims with those two gold labels.
- Sources cited counts distinct source records with excerpts cited in the assessment and averages over claims with verdicts. Median elapsed time and mean LLM calls use every attempted row. Outbound calls include provider retries.
- The report lists up to 10 mismatches for review. Compare the recorded queries and returned titles with the FEVER evidence for search misses. Check retrieved excerpts for missing context or mismatches. Compare the assessment with sufficient verbatim evidence before identifying a model error. The report's hints flag where to look, and the cause requires reading each case.

## Results and limits

The claim-set validation and metric test ran locally. The live 100-claim benchmark requires runtime credentials, so agreement, false-Supported rate, and manually reviewed failure cases are pending.

The sample is small and deliberately close to class balance. FEVER labels refer to a 2017 Wikipedia snapshot, while the runner searches current English Wikipedia. A newer page can contain different facts or evidence. Results apply to this sample, provider configuration, and run date.
