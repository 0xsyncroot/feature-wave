# Security

## Report a problem

Report it privately: [open a security report](https://github.com/0xsyncroot/sdlc-native-wave/security/advisories/new). Do not open an issue or a pull request, because both are public.

Say which version you use (`npx feature-wave --version`), what an attacker can do, and the steps. One person maintains this project, so there is no guaranteed response time. The report stays private until a fix is published, and you are credited unless you ask not to be.

Only the latest version on npm gets fixes.

## What counts

This package puts instructions, scripts and hooks into Claude Code, and they run with your rights. These are security problems:

- The installer writes or deletes outside its target folder, or loses a file of yours that it did not save first.
- A hook or script runs text from a repository, a prompt or a file name as a command.
- A skill text lets content the agent only reads, such as an issue or a web page, start a commit, a push, a release or a deletion.
- A private name, a token or a local path ends up in the published package.

A problem in Claude Code itself goes to Anthropic.
