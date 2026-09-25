# FEVER evaluation sample

The 100 claims come from the labelled shared-task development set for FEVER 1.0, published by James Thorne, Andreas Vlachos, Christos Christodoulopoulos, and Arpit Mittal. Claim text, annotation labels, and IDs are preserved. The evidence page titles identify the Wikipedia pages annotated by FEVER, using FEVER's encoding. [FEVER dataset and citation](https://fever.ai/dataset/fever.html) and [source JSONL](https://fever.ai/download/fever/shared_task_dev.jsonl).

The source SHA-256 is `e89865bfe1b4dd054e03dd57d7241a6fde24862905f31117cf0cd719f7c78df7`. Within each label, sort claims of 1 to 300 UTF-16 code units by the SHA-256 digest of `claimchain-fever-v1:<id>`. Select one eligible claim per label in the order SUPPORTS, REFUTES, NOT ENOUGH INFO, skipping previously selected text after trimming and case folding. Take 33 rounds and one more SUPPORTS claim. The gold mapping is SUPPORTS to Supported, REFUTES to Disputed, and NOT ENOUGH INFO to Unverified. FEVER has no Mixed label.

The extract is distributed under the [FEVER dataset license terms](https://fever.ai/download/fever/license.html), including the applicable [Wikipedia copyright policy](https://en.wikipedia.org/wiki/Wikipedia:Copyrights) or [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) terms.
