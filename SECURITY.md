# Security

Please report vulnerabilities privately through **Security > Report a vulnerability** on GitHub, not in a public issue. Include a sketch or file that shows the problem.

In scope:

- escaping the isolation of `grafika-agent` (reading files or environment variables, reaching the network, running commands);
- a crafted image, HDR, model, font, or shader that runs code or hangs the page;
- SVG output that runs scripts.

Not in scope: a sketch run with `--trust`, or a sketch on your own web page. Both have the same rights as any other script.

Only the latest release receives fixes.

## What has been done

- `grafika-agent` runs sketches as untrusted code, in several layers; the tests contain the attacks that once worked, such as reading environment variables, loading Node modules, and reaching the network.
- Every parser (HDR, EXR, GLB, OBJ, fonts, shaders) limits sizes before it allocates memory. `test/fuzz.mjs` feeds them damaged files before every release.
- SVG output is checked against a list of known elements and attributes.
- The library has no runtime dependencies, sends no data anywhere, and only fetches the files a sketch asks for.

## What has not been done

There has been no independent security audit. The code, its tests, and its security reviews are all written by an AI (see the README). The isolation is not equal to a virtual machine: run code you distrust in a container. The software comes without warranty, as the license says.
