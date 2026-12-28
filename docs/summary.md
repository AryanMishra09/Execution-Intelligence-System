# Summary on one page

**The problem:** decisions are made in meetings and get lost before they become finished work. People notice a delay only when somebody asks.

**What I built:** a system that reads a transcript, drafts tasks and document changes, asks the right person, and then watches the clock. The model reads, the code decides, and people commit.

## Five decisions that shaped it

| Decision | What I gave up | Record |
|---|---|---|
| The model reads, and the code decides who may do what | Flexibility. New behaviour needs a code change | [D-13](day2/01-decisions.md) |
| The Technical Lead confirms each item before it is assigned | Speed. The lead has one more thing to do | [D-09](day1/01-decisions.md) |
| A question stops the reminder. The clock runs for the person who owes the answer | Strictness. An owner can win time with a question | [D-55](day2/01-decisions.md) |
| A private matter goes to more people only after a person agrees | Time, in a matter that may be urgent | [D-47](day2/01-decisions.md) |
| The rule for a new prompt is written before the test | A version that may be better waits for new transcripts | [D-29, D-30](day2/01-decisions.md) |

## One measure

**The share of drafts that the lead confirms without a change.** If the lead has to rewrite them, the system moves work instead of saving it. It is not measured yet, because scripted people cannot answer it. See [the definition](../evaluation/baseline/kpi-definitions.md#the-one-measure-that-decides).

## Three risks

| Risk | Today | Next step |
|---|---|---|
| No real person has used it | All six scenarios pass, with scripted people. Chat and Meet are simulated | A pilot with one team |
| The Technical Lead is a bottleneck | The rules for a deputy are written and not built (L52) | Build them before the pilot |
| A wrong statement in good English | Every quote is checked. The meaning is checked by a person | New transcripts, scored by a person |

## What I can show and what I cannot

| Shown | Not shown |
|---|---|
| A decision followed from the meeting to accepted work | That a real team becomes faster |
| A missing answer found in the minute it was late | That the time limits are right for real people |
| 12 of 13 decisions and 26 of 27 actions found in eight prepared transcripts | The same quality in real meetings |

More: [evaluation report](../evaluation/performance/evaluation-report.md), [limitations](../limitations.md), [demonstration script](demonstration.md).
