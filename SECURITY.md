# Security

Please report vulnerabilities privately through **Security > Report a vulnerability** on GitHub, not in a public issue. Include a sketch or file that shows the problem.

In scope:

- escaping the isolation of `grafika-agent` (reading files or environment variables, reaching the network, running commands);
- a crafted image, HDR, model, font, or shader that runs code or hangs the page;
- SVG output that runs scripts.

Not in scope: a sketch run with `--trust`, or a sketch on your own web page. Both have the same rights as any other script.

Only the latest release receives fixes.
