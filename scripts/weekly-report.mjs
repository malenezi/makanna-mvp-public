// T-11-14: prints the weekly status report skeleton (RFP reporting). Fill from the task board.
const week = new Date().toISOString().slice(0, 10);
console.log(`# MAKANNA weekly report, week of ${week}

## Milestone and progress
## Completed this week
## Planned next week
## Risks and issues
## Decisions needed (link doc 16 / doc 21 §9)
## Deviations (CF-12, CF-13, CF-14 status)
`);
