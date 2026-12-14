#!/usr/bin/env ruby
require_relative '../../src/helpers'

# The CLI-only build, not the `tailscale-app` cask: only this build can act as a
# Tailscale SSH server, which lets the machines of the tailnet reach each other
# with no SSH keys and with macOS Remote Login off.
brew 'tailscale'

# Not `brew services`: it cannot pass the flags that let the daemon run as the
# user, and started with sudo it makes the formula's files root-owned, after
# which `brew upgrade` cannot replace them.
FileUtils.mkdir_p "#{ENV["HOME"]}/.local/state/tailscale", mode: 0o700
launch_agent_relative 'com.dotfiles.tailscaled.plist'

link_to_home_relative 'ssh_config', '.ssh/config.d/tailscale'
bash_source_relative

SOCKET = "#{ENV["HOME"]}/.local/state/tailscale/tailscaled.sock"
TAILSCALE = "#{brew_prefix}/bin/tailscale --socket=#{SOCKET}"
SERVICE = "gui/#{Process.uid}/com.dotfiles.tailscaled"

# A daemon that has just started answers before it has read its state, and
# would look signed out.
def daemon_status
  20.times do
    out = `#{TAILSCALE} status --json 2>/dev/null`
    status = JSON.parse(out) if $?.success?
    return status if status && !%w[NoState Starting].include?(status['BackendState'])
    sleep 1
  end
  abort 'tailscale: the daemon did not settle; see ~/Library/Logs/tailscaled.log'
end

status = daemon_status

# A `brew upgrade` replaces the binary but leaves the old daemon running.
cli_version = JSON.parse(`#{TAILSCALE} version --json`)['long']
unless status['Version'] == cli_version
  system '/bin/launchctl', 'kickstart', '-k', SERVICE
  status = daemon_status
end

# The machine takes the profile name as its tailnet name, which is what
# ssh_config relies on.
unless status['BackendState'] == 'Running'
  warn "tailscale: this machine is not signed in. Run:\n  " \
       "#{TAILSCALE} up --ssh --hostname=#{_resolve_profile} --accept-dns=false --accept-routes=false"
end
