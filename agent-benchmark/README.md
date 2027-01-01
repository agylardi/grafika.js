# Agent benchmark

How many attempts does an AI agent need until a drawing is right? 30 tasks, the same for grafika.js, p5.js 1.11, and three.js r170: 14 in 2D, 6 with motion and input, and 10 in 3D.

- The task texts name no library, only what the picture must show.
- A program grades the rendered picture, with virtual time and simulated mouse and keyboard. It never looks at how the code is written; only the shader task also requires GLSL code in the file.
- After a failed attempt the agent gets the first thing that is wrong and the console messages of the page, then tries again, at most 5 times.

## Run it

```bash
cd agent-benchmark
npm install                 # p5.js and three.js; Playwright comes from the folder above
npm run verify              # the 90 reference solutions pass, and 120 wrong pictures do not

node bench.mjs workspace grafika /tmp/run-grafika      # also: p5, three
```

Give a fresh agent the new folder, one agent per library, and say only: *Follow TASKS.md in this folder.* Every attempt is written to `results.jsonl` there. Then:

```bash
node bench.mjs report /tmp/run-grafika/results.jsonl /tmp/run-p5/results.jsonl /tmp/run-three/results.jsonl
```

`check` runs the code of an agent in Chromium without network and without access to other files. The agent itself is not isolated: run it where you would run any agent.

## Read the results with care

- The tasks were written by the author of grafika.js, which is an AI model too. The reference solutions show that every task is possible in all three libraries, but not that all are equally natural in each.
- Agents know p5.js and three.js from training. They do not know grafika.js, so its folder contains its documentation (`AGENTS.md`, the guide, and the types); the other two folders contain none.
- three.js is made for 3D, and p5.js has no shadows. Compare the groups, not only the totals.
- One agent that solves 30 tasks in a row learns on the way, and results vary between runs. Small differences mean nothing; repeat the run.
- The grader checks pixels at chosen places. A picture can pass and still be ugly.

Keep the tasks as they are when comparing with published results. To change them, raise `VERSION` in `tasks.mjs`.
