# Security policy

## Reporting a vulnerability

Report vulnerabilities privately through GitHub's
[security advisories](https://github.com/cousine/opencode-wireframer/security/advisories/new).
Please do not open a public issue for a security problem.

Include the version, the steps to reproduce and the impact. You can expect an
acknowledgement within a few days. This is a small project without a paid
security programme, so there is no bounty.

## Scope

The workspace server is a local development tool. It is designed for a single
user on `127.0.0.1`:

- It binds to loopback only and rejects requests whose `Host` header is not a
  loopback name, which blocks DNS rebinding.
- Non-safe methods (`POST`, `PUT`, `PATCH`, `DELETE`) are refused unless the
  request origin is the workspace itself, which blocks cross-site request
  forgery.
- JSON routes require `Content-Type: application/json`.

Out of scope:

- Exposing the workspace port through a tunnel, reverse proxy or port forward.
  The server has no authentication and must not be reachable from other hosts.
- Anything that requires an attacker to already run code as your user, read
  your filesystem or control your OpenCode session.
- Wireframe content itself. Documents are authored by your agent and rendered
  in the workspace; treat them like any other agent-produced source.

## Supported versions

Fixes land on `master` and in the latest published minor version. Older
versions are not patched.
