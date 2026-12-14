# these get "merged" with the profile-specific list below (do *NOT* rely on the order of these)
COMMON = %w[
  ack
  diff
  emojify
  fd
  git
  grc
  grep
  httpie
  iterm2
  language-servers
  macos
  node
  tailscale
  tree
  watch
  wget
]

# these get merged with the common list above (do *NOT* rely on the order of these)
PROFILES = {}

PROFILES['personal'] = %w[
  1blocker
  apple_apps
  asimov
  aws
  claude
  claude-code
  cleanshot-x
  clipy
  code-format
  cups
  cyberduck
  docker
  download_subtitles
  dropbox
  envchain
  finicky
  firefox
  gnupg
  google-chrome
  herdr
  insomnia
  jq
  keka
  logi-options-plus
  mactracker
  mysql
  ngrok
  omnidisksweeper
  openjdk
  pixelmator
  pwgen
  python
  ripgrep
  rocket
  rust
  scapple
  sketch
  slack
  sourcetree
  ssh
  stripe-cli
  things
  tor-browser
  transmission
  tripmode
  vlc
  whatsapp
  ynab
  zed
]

PROFILES['work'] = %w[
  claude-code
  clipy
  codex
  direnv
  finicky
  google-chrome
  herdr
  jira
  jq
  keka
  logi-options-plus
  ripgrep
  rocket
  sourcetree
  ssh
  zed
]
