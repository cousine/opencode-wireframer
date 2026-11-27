# opencode-wireframer

The OpenCode plugin package. It contains the plugin bundle, the review skill
and the built review workspace.

```sh
opencode plugin add opencode-wireframer
```

Or add it to `opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-wireframer"]
}
```

Agents capture the screen, propose a wireframe revision and open the review
workspace. You annotate the board and approve the revision; only then does the
agent implement it.

See the
[main README](https://github.com/cousine/opencode-wireframer#readme) for the
workflow, plugin options, the source install and limitations.

MIT licensed.
