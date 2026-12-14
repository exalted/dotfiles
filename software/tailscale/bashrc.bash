# The daemon runs as the user (see com.dotfiles.tailscaled.plist), so its socket
# is not where the CLI looks by default.
tailscale() {
  command tailscale --socket="$HOME/.local/state/tailscale/tailscaled.sock" "$@"
}
