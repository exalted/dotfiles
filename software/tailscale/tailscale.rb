#!/usr/bin/env ruby
require_relative '../../src/helpers'

# The CLI-only build, not the `tailscale-app` cask: only this build can act as a
# Tailscale SSH server, which lets the machines of the tailnet reach each other
# with no SSH keys and with macOS Remote Login off.
brew 'tailscale'

TAILSCALE = "#{brew_prefix}/bin/tailscale"

# tailscaled needs root for its network interface, so its service is a system
# daemon, which `brew services info` without sudo reports as not loaded. The
# CLI reaching the daemon is the check that needs no sudo.
status = `#{TAILSCALE} status --json 2>/dev/null`
unless $?.success?
  system 'sudo brew services start tailscale'
  status = `#{TAILSCALE} status --json 2>/dev/null`
end

link_to_home_relative 'ssh_config', '.ssh/config.d/tailscale'

# The machine takes the profile name as its tailnet name, which is what
# ssh_config relies on.
unless (JSON.parse(status)['BackendState'] rescue nil) == 'Running'
  warn "tailscale: this machine is not signed in. Run:\n  " \
       "sudo #{TAILSCALE} up --ssh --operator=#{ENV["USER"]} --hostname=#{_resolve_profile} --accept-dns=false --accept-routes=false"
end
