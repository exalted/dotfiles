# Tailscale between the machines

Every machine joins one tailnet under its profile name (`work`, `personal`).
From any of them, `ssh <profile>` opens a shell on that machine through
Tailscale SSH: no keys, and macOS Remote Login stays off. herdr controls the
agents there with `herdr --machine <profile> …`.

`bin/dotfiles` installs Tailscale, starts its service, links the SSH config and
saves the other machines in herdr. These steps stay manual.

## Once per machine

1. Sign in. The entry script prints the command when the machine is signed out:
   `sudo tailscale up --ssh --operator=$USER --hostname=<profile> --accept-dns=false --accept-routes=false`.
   Use the same identity on every machine.
2. If the account name differs between machines, copy `users.example` to
   `~/.config/dotfiles/tailscale/users` and set the names. Otherwise create the
   file empty.
3. Run `bin/dotfiles` again on the other machines, so that herdr saves this one
   there. herdr can only save a machine whose herdr server is running; a launch
   agent starts that server at each login (`software/herdr`).

## Once per tailnet

In the admin console, under Access controls, make the SSH rule read:

```json
"ssh": [
  {
    "action": "accept",
    "src":    ["autogroup:member"],
    "dst":    ["autogroup:self"],
    "users":  ["autogroup:nonroot"]
  }
]
```

The default action is `check`, which asks for a browser login every 12 hours.
herdr runs ssh without a terminal, so that login would block it.

## After a Tailscale upgrade

The service runs as root, so Homebrew makes the running version's files
root-owned. `bin/dotfiles` restarts the service on the new version, and its
cleanup step then warns that it cannot delete the old one. Remove the path that
brew names: `sudo mv <path> ~/.Trash/`.
