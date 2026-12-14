#!/usr/bin/env ruby
require_relative '../../src/helpers'

# The CLI-only build, not the `tailscale-app` cask: only this build can act as a
# Tailscale SSH server, which lets the machines of the tailnet reach each other
# with no SSH keys and with macOS Remote Login off.
brew 'tailscale'

TAILSCALE = "#{brew_prefix}/bin/tailscale"

# Nil when the CLI cannot reach the daemon. A daemon that has just started
# answers before it has read its state, and would look signed out.
def daemon_status(tries)
  tries.times do
    out = `#{TAILSCALE} status --json 2>/dev/null`
    status = JSON.parse(out) if $?.success?
    return status if status && !%w[NoState Starting].include?(status['BackendState'])
    sleep 1
  end
  nil
end

# The formula's own service, which runs as root: the formula declares
# `require_root`, and tailscaled started as the user with the service's
# arguments exits with "tailscaled requires root". brew then makes the running
# version's files root-owned, so after an upgrade `brew cleanup` cannot delete
# the old version; bin/dotfiles reports that and goes on (see `cleanup`).
#
# A `brew upgrade` replaces the binary but leaves the old daemon running, and a
# restart is also what makes the new version's files root-owned.
status = daemon_status(3)
if status.nil?
  system 'sudo brew services start tailscale'
elsif status['Version'] != JSON.parse(`#{TAILSCALE} version --json`)['long']
  system 'sudo brew services restart tailscale'
end
status = daemon_status(20) or abort "tailscale: the daemon did not settle; see #{brew_prefix}/var/log/tailscaled.log"

link_to_home_relative 'ssh_config', '.ssh/config.d/tailscale'

# The account names of the other machines stay out of this public repo. The
# file holds ssh `User` lines (see users.example) and is read as it is.
USERS = "#{ENV["HOME"]}/.config/dotfiles/tailscale/users"
if File.file?(USERS)
  link USERS, "#{ENV["HOME"]}/.ssh/config.d/tailscale-users"
else
  warn "tailscale: #{USERS} is missing, so ssh to another machine uses this machine's account name. " \
       "See software/tailscale/README.md."
end

# The machine takes the profile name as its tailnet name, which is what
# ssh_config relies on.
unless status['BackendState'] == 'Running'
  warn "tailscale: this machine is not signed in. Run:\n  " \
       "sudo #{TAILSCALE} up --ssh --operator=#{ENV["USER"]} --hostname=#{_resolve_profile} --accept-dns=false --accept-routes=false"
end
