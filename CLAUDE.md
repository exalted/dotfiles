# dotfiles

Personal machine setup. `bin/dotfiles` reads `~/.config/dotfiles/profile` (`work`
or `personal`), runs the `software/<name>` entry scripts listed for that profile
in `profiles.rb`, and **regenerates `~/.bashrc` and `~/.bash_profile` from
scratch on every run**.

That last point drives most of the design: anything appended to `~/.bashrc` from
outside this repo is erased on the next run. The only durable place for shell
config is a `software/<tool>/bashrc.bash` fragment inside this repo.

## This repo is public

It is on GitHub. Before you add or change any file (skills, scripts, `CLAUDE.md`,
settings), check that it holds none of these:

- secrets, tokens, passwords or API keys;
- personal data: names combined with contact details, email addresses, phone
  numbers, user or account IDs;
- organization-internal identifiers: tenant, client or application IDs, internal
  hostnames, URLs, IP addresses, Jira sites or project keys, GitLab repo paths,
  Slack channel links;
- a description of an organization's security setup, such as which permissions
  are or are not granted.

Write instructions generically. Put organization-specific values in untracked
config under `~/.config/dotfiles/`, as `jira` and `pairing-candidates` do.

## Load-bearing things that look like bugs

Each of these was flagged by a review, re-investigated, and kept. Read the
comment above the code before "fixing" one:

- **`prompt.bash` sets `PS1` once, and that is enough.** A garbled `❯` in
  IntelliJ was chased for a whole session with a per-prompt `PS1` rebuild and a
  `TERMINAL_EMULATOR` check; both were wrong. The cause was `software/iterm2/`'s
  shell integration being loaded in IntelliJ's terminal by a guard that excluded
  only Zed — it `export`s an OSC-133-wrapped `PS1` that comes back mojibaked.
  Fixed at the source: iTerm2 now loads the integration itself (its profile
  setting "Load shell integration automatically"), so no other terminal gets
  it. Do not source it from `~/.bashrc` again, and do not reintroduce a
  per-prompt rebuild: it costs a prompt hook and silently reverts
  `conda activate` or any ad-hoc `PS1=`.
- **`shellenv.sh` skips `brew shellenv` only when `HOMEBREW_PREFIX` *and* PATH
  agree.** Each single-proxy guard broke something real: PATH-only re-prepended
  Homebrew ahead of an nvm-selected Node; `HOMEBREW_PREFIX`-only lost Homebrew
  entirely when a GUI app exported a stale prefix, silently falling back to
  macOS bash 3.2 (the `git hist` / `emojify` failure).

## Machine-written files that must stay tracked

These look generated, but `bin/dotfiles` does not create them, so a fresh clone
needs the committed copy. Do not untrack or ignore them:

- `software/claude-code/plugins/common/lsp-servers/package-lock.json`: the
  plugin's `install-node-modules.sh` hook runs `npm ci`, which fails without it.
- `software/claude-code/skills/common/claude-code-levers/references/levers.md`:
  only the `work` profile's weekly refresh job writes it; every other machine
  gets the map from Git, and the skill has nothing to read without it.

Do not make `bin/dotfiles` generate or download files into the repo: a run
then leaves diffs nobody wrote. Make a tracked file the source (the brew pty
wrapper), or read what is already installed (grc's `etc/grc.sh`, iTerm2's own
shell integration). The accepted exception is settings you change in an app's
UI and want synced: iTerm2 writes its plist into `software/iterm2/` on quit,
and `vlc.rb` copies `vlcrc` back.

## Entry scripts: link tracked files, check state with commands

- **Config that a tool reads is a tracked file** in `software/<tool>/`, linked
  into place with `link_to_home_relative` (a `<name>.<profile>.<ext>` sibling
  gives a per-profile variant). Do not write script code that generates such a
  file: every profile then needs that code maintained. Generate only when a
  value differs per machine and may not be tracked, and first look for a way to
  not need the value (`software/tailscale/ssh_config` reaches the machines
  through `tailscale nc`, so it needs neither DNS setup nor the tailnet's name).
- **To learn the state of a tool or a service (installed, running, signed in),
  ask it with a command**, such as `brew list`, `tailscale status --json` or
  `launchctl print`. Do not test for a file that the tool or Homebrew writes:
  those names change (Homebrew renamed its launchd files from `homebrew.mxcl.*`
  to `sh.brew.*`). A file test is right only for a file the script itself
  makes or links.
- **Run the command once as the script will run it before you rely on it.**
  `brew services info` without sudo reports a root service as not loaded.
- **A service is the formula's own `brew services` definition, run as the
  user** (`brew_service`). Do not write a launch agent or daemon of our own for
  a tool whose formula ships a service. `sudo brew services` is allowed only
  with evidence that the service needs root: the formula declares
  `require_root` (`brew info --json=v2 <formula>`), and a run as the user with
  the service's arguments fails. Put that evidence in the comment above the
  call, as `software/tailscale/tailscale.rb` does.
- **A root service makes its formula's files root-owned**, so `brew cleanup`
  cannot delete the old version after an upgrade. `bin/dotfiles` prints brew's
  message and goes on; the user removes the named paths by hand. Do not add
  code that works around this.
- **Stay out of system paths** (`/etc`, `/Library`) when the tool or a
  user-level file can do the job.

## Writing tests and hooks in this repo

Interactive shells here alias some standard commands (`env` is `env | sort`), and
a hook inherits the user's profile. In scripts, use `"$BASH"` and
`/usr/bin/env` rather than bare `bash`/`env`, and prefix wrapped builtins with
`command`. Anything the bootstrap runs must also parse under stock
`/usr/bin/ruby` (2.6) — rbenv does not exist yet at that point.

## User-scoped Claude Code skills (`software/claude-code/skills/`)

`claude-code.rb` links each skill directory whole into `~/.claude/skills/`:
`common/` on every profile that installs claude-code, `<profile>/` only on that
profile. Never link `~/.claude/skills` itself: Claude Code writes the skills it syncs from claude.ai
into it (`synced/`), and those are not ours to track.

This repo is public, so the rules above apply to skills too: bare repo names and
public company and product names may appear; anything internal may not: GitLab
repo paths, an Atlassian site, colleagues' names and internal IDs (Slack
channels, …). A skill that needs them reads them from an untracked
`~/.config/dotfiles/<skill>/` and ships a placeholder `*.example.*` beside it —
see `pairing-candidates`.
