# Troubleshooting

## macOS: "The account service is unavailable. Check your connection and try again."

**Symptom:** On first launch after installing the macOS `.dmg`, the sign-in screen
shows this error even though your internet works. Retrying does not help.

**Cause:** The app bundles its own copy of OpenSSL (from Python 3.12). That copy
looks for trusted certificates in
`/Library/Frameworks/Python.framework/Versions/3.12/etc/openssl/`, which does not
exist on a normal Mac, and the app does not ship its own certificate bundle
(e.g. `certifi`). It therefore cannot verify the HTTPS certificate of the
account server and reports the service as unavailable. The server itself is
healthy.

**Workaround (confirmed on macOS, Apple Silicon):** point the app at the
system certificate list.

One-off, from Terminal:

```sh
SSL_CERT_FILE=/etc/ssl/cert.pem open -a "The Quintessential Tutors"
```

(If the app is already running, quit it first.)

Permanent, for every login:

```sh
cat > ~/Library/LaunchAgents/com.user.sslcertfile.plist <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.user.sslcertfile</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/launchctl</string><string>setenv</string>
    <string>SSL_CERT_FILE</string><string>/etc/ssl/cert.pem</string>
  </array>
  <key>RunAtLoad</key><true/>
</dict>
</plist>
EOF
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.user.sslcertfile.plist
```

To undo: `launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.user.sslcertfile.plist; rm ~/Library/LaunchAgents/com.user.sslcertfile.plist; launchctl unsetenv SSL_CERT_FILE`

**Proper fix (for the app build, not this repo):** bundle `certifi` in the
PyInstaller build and set `SSL_CERT_FILE` to its `cacert.pem` before any network
call (or, less robustly, default it to `/etc/ssl/cert.pem` at startup).
