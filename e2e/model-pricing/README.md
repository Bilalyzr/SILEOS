# 3D model pricing end-to-end suite

Drives two real students in separate browsers against the dev site (`https://sileos.sashainfinity.com`). Student A is a plain
learner; student B is a member of a throwaway campus. Four library models are made in four states and each is used by a lesson in
the test course (default course 23, set `PRICING_COURSE_ID` to change it). Every step is recorded PASS, FAIL or SKIP with
evidence, and the run keeps going after a failure so one problem does not hide the next.

| Step | Checks |
|---|---|
| P01–P02 | A locked paid model shows a card with the discounted price, the old price, "GST included" and a Buy button; a student outside any campus does not see the campus price |
| P03 | A campus member is told what a campus licence costs and to ask the campus administrator |
| P04 | A model that is off sale shows "not on sale" and has no Buy button |
| P05–P06 | A free model, and a model an admin gave the student, open in the viewer with no card |
| P07–P08 | My 3D models lists only the model that was given; it is empty for a student with nothing |
| P09 | The server refuses the files the pages locked (403), opens the ones they opened (200), and returns the right offers and purchases |
| P10 | Buy opens Razorpay's payment window when the server has payment keys; with no keys the card shows its clear error and stays locked (recorded SKIP) |

## Running it

```bash
bash e2e/model-pricing/run.sh
```

It creates the throwaway models, lessons, students and campus (`setup.py`), runs the suite in the Playwright image, copies
`report.json` to `/tmp/pricing_report.json` (failure screenshots to `/tmp/pricing_shots/`), and then removes everything it made
(`cleanup.py`: library models named `PRICING E2E ...`, their lessons, the campus and its tenant, and users
`pricing-e2e-...@example.com`). It never prints passwords. Exit code 0 means no step failed.

The site allows 5 sign-ins per address per 5 minutes and the suite uses 2, so leave a gap between runs.

## What it does not cover (check by hand)

- **The admin pricing screen** (Admin, Content Libraries, 3D Assets): admin sign-in needs two-factor, so a script cannot open it.
  Set a price, a discount, a campus price and the on-sale switch, press Create campus licence offer, and check the sales column.
- **Paying**: with Razorpay *test* keys on the server, buy a model with the test card `4111 1111 1111 1111`, any future expiry and
  any CVV, check the model opens and My 3D models lists it, then refund the order from Admin and check access is gone at once.
- **A campus licence**: the paid licence workflow (offer, contract, invoice, payment, delivery, refund) is covered by
  `backend/tests/test_three_d_licence.py` against the real workflow. It is left out of this suite so it leaves no financial
  records on dev.
