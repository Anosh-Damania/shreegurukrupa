# Optional build-time CA bundle

This folder is mounted read-only into the `deps` stage of the `Dockerfile` during `npm ci`.
It exists so that builds on networks with a TLS-inspecting corporate proxy can trust the
proxy's root certificate **without disabling TLS verification**.

* Normal networks: leave this folder as it is (only this README). `npm ci` uses its bundled
  CA certificates and nothing here is read.
* TLS-inspecting proxy (build fails with `SELF_SIGNED_CERT_IN_CHAIN`): put the combined PEM
  bundle at `.docker-ca/extra-ca.pem`. The Dockerfile detects the file during the build
  only and exports `NODE_EXTRA_CA_CERTS` for `npm ci`. `*.pem` files in this folder are
  gitignored and never copied into any image.

Do not commit certificate files here.
