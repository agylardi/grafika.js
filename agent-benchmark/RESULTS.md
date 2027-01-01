# Results

## January 2027: grafika.js 1.0.0-rc.6, p5.js 1.11.13, three.js r170

One Claude Sonnet agent per library, one run, task version 1. The raw attempts are in [results/2027-01](results/2027-01).

**All three agents solved all 30 tasks, almost always at the first attempt.** This shows that an agent that has never seen grafika.js can use it from its documentation alone. It does **not** show that grafika.js is easier than p5.js or three.js: the tasks were too easy for this model to tell the libraries apart.

What differed:

| | grafika.js | p5.js | three.js |
|---|---|---|---|
| Code for the 30 solutions | 7.8 kB | 7.4 kB | 30.7 kB |
| Tokens the agent used, including reading | 94,000 | 63,000 | 62,000 |

The grafika.js agent needed more tokens because it had to read the documentation; the others knew their library from training. The one failed attempt was task 26: the documentation did not say where the default camera stands. That passage and three others were improved in 1.0.0, so these numbers are from before the improvement.

The pictures also revealed a bug that no other test had found: a bright rim around spheres with `ortho()`, fixed in 1.0.0. All pictures had passed the grader.

To tell the libraries apart, a next version needs harder tasks, several runs, and smaller models.

| | grafika.js | p5.js | three.js |
|---|---|---|---|
| **All**: solved | 30 of 30 | 30 of 30 | 30 of 30 |
| All: solved at the first attempt | 29 of 30 | 30 of 30 | 30 of 30 |
| All: attempts per task | 1.03 | 1.00 | 1.00 |
| **2D**: solved | 14 of 14 | 14 of 14 | 14 of 14 |
| 2D: solved at the first attempt | 14 of 14 | 14 of 14 | 14 of 14 |
| 2D: attempts per task | 1.00 | 1.00 | 1.00 |
| **Motion and input**: solved | 6 of 6 | 6 of 6 | 6 of 6 |
| Motion and input: solved at the first attempt | 6 of 6 | 6 of 6 | 6 of 6 |
| Motion and input: attempts per task | 1.00 | 1.00 | 1.00 |
| **3D**: solved | 10 of 10 | 10 of 10 | 10 of 10 |
| 3D: solved at the first attempt | 9 of 10 | 10 of 10 | 10 of 10 |
| 3D: attempts per task | 1.10 | 1.00 | 1.00 |

| Task | grafika.js | p5.js | three.js |
|---|---|---|---|
| 01-circle | 1 | 1 | 1 |
| 02-checkerboard | 1 | 1 | 1 |
| 03-gradient | 1 | 1 | 1 |
| 04-transparency | 1 | 1 | 1 |
| 05-hole | 1 | 1 | 1 |
| 06-rotated | 1 | 1 | 1 |
| 07-text | 1 | 1 | 1 |
| 08-clip | 1 | 1 | 1 |
| 09-image | 1 | 1 | 1 |
| 10-random | 1 | 1 | 1 |
| 11-sunflower | 1 | 1 | 1 |
| 12-additive | 1 | 1 | 1 |
| 13-blur | 1 | 1 | 1 |
| 14-trail | 1 | 1 | 1 |
| 15-motion | 1 | 1 | 1 |
| 16-spin | 1 | 1 | 1 |
| 17-pointer | 1 | 1 | 1 |
| 18-click | 1 | 1 | 1 |
| 19-key | 1 | 1 | 1 |
| 20-hover | 1 | 1 | 1 |
| 21-lit-sphere | 1 | 1 | 1 |
| 22-textured-cube | 1 | 1 | 1 |
| 23-perspective | 1 | 1 | 1 |
| 24-depth | 1 | 1 | 1 |
| 25-shadow | 1 | 1 | 1 |
| 26-orbit | 2 | 1 | 1 |
| 27-glass | 1 | 1 | 1 |
| 28-metal | 1 | 1 | 1 |
| 29-model | 1 | 1 | 1 |
| 30-shader | 1 | 1 | 1 |
