# Safeharbor

Amendable security disclosure standards. A domain links one page per requirement, GenLayer validators rule PASS, FAIL or UNCLEAR, and a registry shows who meets the current version. The contract rejects evidence that is not on the domain (or a subdomain), so third-party hosted policy pages do not count. A PASS does not prove a service is secure or authorise testing it.

Built for GenLayer Studio Next (chain 61997), GenVM v0.4, genlayer-js 2.x.

## How it works

1. **Create a standard** with up to 12 requirements (version 1), or start from one of three templates: training on user data, Researcher terms, or automated decisions. You become its maintainer.
2. **Submit evidence** for a service: one public web page per requirement. Validators read each page and rule PASS, FAIL or UNCLEAR. The attestation records the standard's version and a fingerprint of the exact rules it was judged against.
3. **Propose an amendment** (add, rewrite or remove a requirement) with a reason and an optional supporting page. Validators rule JUSTIFIED, NOT_JUSTIFIED or UNCLEAR. Only a justified change creates a new version.
4. **Registry** shows each subject's latest attestation and whether its standard has moved on since.

Every action finishes in a single transaction and nothing is escrowed, so nothing can get stuck waiting on a timeout.

## Who can fill the shared slots

The requirement set and the registry are shared spaces, so the contract (not the website) decides who may fill them:

| Rule | Value | Enforced in |
| --- | --- | --- |
| Requirement slots per version | 12 | `_apply_change` |
| Slots only the maintainer and curators may use | the last 2 | `propose_amendment` |
| Amendment proposals per outside account, per standard | 3 (rejected ones count) | `propose_amendment` |
| Close amendments to the maintainer and curators | maintainer toggle | `set_amendments_open` |
| Curators per standard | up to 3, added by the maintainer | `add_curator`, `remove_curator` |
| Registry subjects per outside account, per standard | 3 | `submit_attestation` |
| Active registry entries per standard | 24 | `submit_attestation` |
| Replacing a registry entry | only the account that claimed the subject | `submit_attestation` |
| Freeing a registry slot | maintainer or curator retires the entry | `retire_subject` |
| Clearing unwanted requirements | maintainer restores an earlier version as a new version | `revert_to_version` |

Rewriting and removing a requirement stay open at any size, so a full set can always be replaced one slot at a time.

## Transactions and fees

`src/lib/chain.ts` follows the Studio v0.123 flow: estimate the fee for the exact call (this also simulates it, so contract rules such as quotas fail with a readable message before any fee is spent), submit with the estimated fee deposit, wait for the decision, then check that the contract call itself succeeded. Writes are sent one at a time. If a transaction id exists but its result cannot be confirmed, the site tells the person not to resubmit.

## Tests

```
python -B -m unittest tests.test_contract_logic   # 39 contract logic tests, plain Python
npm test                                          # helper tests
```

The contract tests stub the GenLayer module and replace the validators' AI answer with canned replies, so they check validation, versioning, access rules, quotas and the registry views. They do not check how real validators will judge a page.

`tests/test_contract_logic.py` includes a focused test that fills a standard to all 12 requirement slots, checks the 13th is refused, then frees a slot and refills it. The starter templates live in `src/lib/templates.json`; both the contract tests and the website tests check every template against the contract's limits.

## Known limits

- Evidence pages can change after judging. The attestation keeps the links and verdicts, not a copy of the page.
- `genlayer-js` is set to `>=2.0.0-0 <3` so the 2.0.0 release candidates and the final release both install. Pin it to the exact version that works for you after the first successful deploy.
- Fee estimates are made per click with `estimateTransactionFeesForWrite`, which is the development-time path. Before a public launch, generate a `fee-profile.json` as described in the GenLayer fee docs and use it instead.
