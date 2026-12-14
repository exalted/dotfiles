#!/usr/bin/env ruby
require_relative '../src/helpers'

# The CLI-only build, not the `tailscale-app` cask: only this build can act as a
# Tailscale SSH server, which lets the machines of the tailnet reach each other
# with no SSH keys and with macOS Remote Login off.
brew 'tailscale'

TAILSCALE = "#{brew_prefix}/bin/tailscale"

# tailscaled needs root for its network interface, so its service is a system
# daemon. `brew services info` without sudo does not see it.
unless File.exist?('/Library/LaunchDaemons/sh.brew.tailscale.plist')
  system 'sudo brew services start tailscale'
end

# This build leaves the system DNS alone. A resolver file sends only the tailnet
# names to MagicDNS; every other lookup keeps its current DNS server.
RESOLVER = '/etc/resolver/ts.net'
unless File.exist?(RESOLVER)
  system 'sudo', '/bin/mkdir', '-p', File.dirname(RESOLVER)
  system "echo 'nameserver 100.100.100.100' | sudo /usr/bin/tee #{RESOLVER} > /dev/null"
end

# The machine takes the profile name as its tailnet name, so that tracked files
# can name the machines without knowing anything about the tailnet.
profile = _resolve_profile
status = JSON.parse(`#{TAILSCALE} status --json 2>/dev/null`) rescue {}

unless status['BackendState'] == 'Running'
  warn "tailscale: this machine is not signed in. Run:\n  " \
       "sudo #{TAILSCALE} up --ssh --operator=#{ENV["USER"]} --hostname=#{profile} --accept-dns=false --accept-routes=false\n" \
       'then run bin/dotfiles again.'
  exit
end

# The tailnet's DNS suffix identifies the account, so it stays out of this
# public repo: the Host block is generated per machine.
suffix = status['MagicDNSSuffix'].to_s
abort 'tailscale: MagicDNS is off for this tailnet; turn it on in the admin console' if suffix.empty?

hosts = PROFILES.keys.sort.join(' ')
config = "#{ENV["HOME"]}/.ssh/config.d/tailnet"
content = "Host #{hosts}\n  HostName %h.#{suffix}\n"
unless File.file?(config) && File.read(config) == content
  FileUtils.mkdir_p(File.dirname(config), mode: 0o700)
  File.write(config, content)
end
