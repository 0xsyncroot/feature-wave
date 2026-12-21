# Requirement checklist: <slug>
Spec: spec.md · Written: <yyyy-mm-dd> · Items: <n> · Open: <n>

Unit tests for the wording of spec.md, not for the product. Each item asks whether the requirement is written well enough to design, build and test from: complete, clear, consistent, measurable, covering its scenarios and edge cases. Write items as questions in the spec's language and adapt them to this spec; drop an item that cannot apply and add the ones this spec needs.
- Never start an item with Verify, Test, Confirm or Check (or a translation): those test the product, not the writing.
- Each item has one `[dimension]` tag and says where it looks: `[spec.md:<n>]` for a line, `[Gap]` when the spec has no line for it. At least 80% of the items cite one of the two.
- Answer every item. Holds → `- [x] … → yes: spec.md:<n>`. Fails → fix spec.md first (research the missing fact; new behaviour goes back to req.md and Gate 2), then `[x]` citing the new line. Cannot be settled → keep `- [ ]` and add `→ open: <why>`; it goes to the plan check and the close report.

Dimensions: [Completeness] [Clarity] [Consistency] [Measurability] [Scenario coverage] [Edge case] [Non-functional] [Dependency] [Ambiguity] [Conflict]

## Completeness
- [ ] CHK-01 · Does every place of the approved prototype have its states in the states table? [Completeness] [spec.md:<n>]
- [ ] CHK-02 · Is the behaviour defined for when a source of data or another system fails? [Completeness] [Gap]

## Clarity
- [ ] CHK-03 · Is every vague word (fast, simple, many, recent) given a number or a condition with a source? [Clarity] [spec.md:<n>]
- [ ] CHK-04 · Is product wording (labels, messages) quoted from the product or its help pages, not invented? [Clarity] [spec.md:<n>]

## Consistency
- [ ] CHK-05 · Do the rules, the scenarios and the states table use one term for one thing? [Consistency] [spec.md:<n>]
- [ ] CHK-06 · Do the rules agree with the approved intent and with the decisions recorded? [Conflict] [spec.md:<n>]

## Measurability
- [ ] CHK-07 · Can each scenario be judged pass or fail by someone who did not write it? [Measurability] [spec.md:<n>]
- [ ] CHK-08 · Does each rule that computes, matches or limits carry a worked example (input → output)? [Measurability] [spec.md:<n>]

## Scenario coverage
- [ ] CHK-09 · Are the main, alternate, error and recovery paths each covered by a scenario? [Scenario coverage] [spec.md:<n>]

## Edge cases
- [ ] CHK-10 · Is the behaviour for zero records, many or very long records and no permission specified for each place? [Edge case] [spec.md:<n>]

## Non-functional
- [ ] CHK-11 · Are performance, privacy and security expectations stated where the request touches them, with a source? [Non-functional] [Gap]

## Dependencies and assumptions
- [ ] CHK-12 · Is every LEAD assumption and external system the spec relies on named, with what the person sees when it fails? [Dependency] [spec.md:<n>]
