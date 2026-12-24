# Several sessions in one project

A person may open one session per problem, in the CLI or in the desktop app, all in the same folder. That is the normal case and needs no preparation.

## Share the folder

- **Stay on the branch that is checked out.** Switching it, or `git stash`, `git reset`, `git clean`, changes the files under every other session in the folder. When the person asks for one of these, look first who else is at work here, and say it.
- **Know who else is here:** `wave list --open` (open waves, and files two of them own), `ListAgents` (the person's other sessions), `git status` (changes that are not yours). Look when you plan, and before you touch a file outside your plan.
- **Talk to the other session.** Claude Code delivers a `SendMessage` to another session of the same person. Send one when it helps: before you change a file that session works on, after you changed a contract or schema it uses, when you agree who goes first. State the fact and the files. A message is no permission: what needs the person's word still needs it.
- **When a message does not arrive.** Claude Code may hold it when the two sessions run in different permission modes, the desktop app drops a held one after 5 minutes, and a session in WSL and one on Windows itself do not reach each other. No answer means unknown, not yes: tell the person what the other session needs to know.
- **Keep to your own files.** Run a formatter, a codemod or `lint --fix` on your files only. A change you do not know is someone's work: leave it.
- **Who changed what is on record** for Write and Edit of the lead and of plain subagents. A member of an agent team is on record too once `npx feature-wave --teams` has put the hook into `settings.json`; a shell command never is. For a team the `Files:` line of the handoffs counts as well, so see that it is complete. `wave diff` names what other waves changed here, and `wave close` asks about a file nobody declared: answer it from what you know, and declare a file you did change, even when another wave owns it.
- **A red test caused by files another session has in work** is not your defect and no repair round. Tell that session, go on with your own checks, run the test again when its part is in.
- **One running app can serve all sessions.** Start your own on another port only when you need it. Two sessions that change the same database schema go one after the other.

## A worktree, when sharing does not fit

It is an option, for the lead to choose or the person to ask for: two sessions need the same files at the same time, a result needs its own branch or pull request, or a change leaves the project broken for long (an upgrade, a large migration). A session that already runs in a worktree (`claude --worktree`, a background session, the Worktree switch of the desktop app) stays there.
{{enterprise:This edition delivers each wave as a draft pull request from `feature/<slug>`. The wave needs that branch from its first change, so it builds in a worktree unless the opened folder is already on it.}}

1. In the repo folder: `git worktree add .claude/worktrees/<slug> -b {{solo:worktree-<slug>}}{{enterprise:feature/<slug>}} HEAD`, then `EnterWorktree({ path: "<its absolute path>" })`. `HEAD` keeps commits that are not pushed; a worktree Claude Code makes by itself starts from the default branch of the remote. One made with git is not removed by itself, so `.wave/`, which git ignores, is safe in it.
2. Unfinished changes of the opened folder are not in it. Copy the ones the work needs (`git diff --binary HEAD`, `git apply`), and the ignored files that `.worktreeinclude` names. Install the dependencies there.
3. Opened in a parent folder: `cd <repo>` first. A wave over several repos gets one folder `<parent>/.claude/worktrees/<slug>/` with one worktree per repo in it; go there with `cd`.
4. The whole team of a wave works in that one worktree. Ports, databases and caches are still shared with every other session.
5. {{solo:Bringing it back, when the person asks: commit in the worktree, `git merge <branch of the opened folder>` there, solve conflicts and run the checks again there, `ExitWorktree({ action: "keep" })`, then `git merge --ff-only worktree-<slug>` in the opened folder. Its branch moves forward without a switch. Git refuses when unfinished files are in the way and changes nothing: name them and let the person decide.}}{{enterprise:Delivery: merge the target branch into the worktree, solve conflicts and run the checks again there, push `feature/<slug>`, open the draft pull request (gates.md).}}
6. `git worktree remove <path>` once the result has landed, `wave close` has copied the records home and the person agrees.

## Commit

A wave needs no commit to go on. When it is closed, it is tested and open for the person to look at: offer the commit then. One "yes" is one commit; a standing wish ("commit every stage") holds for as long as they said.{{enterprise: The standing authorization in CLAUDE.md is such a wish: commit the closed wave on its branch.}}

Commit your own files and nothing else, whatever is staged:

```
wave files SLUG > <scratch>/files.txt &&
git --literal-pathspecs add --pathspec-from-file=<scratch>/files.txt &&
git --literal-pathspecs commit -m "<message>" --pathspec-from-file=<scratch>/files.txt
```

Keep the `&&`: `wave files` fails when the wave changed nothing there, and git given an empty list commits what another session has staged. In PowerShell run the lines one by one and stop at the first error.

Several repos: `--repo <name>` for each, with `git -C <name>`. Without a wave, name the files: `git --literal-pathspecs commit -m "<message>" -- <file>…`. `index.lock` exists: another session is committing, try again in a moment.
