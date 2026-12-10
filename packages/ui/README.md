# @hulla/ui

Build your own UI from editable source components. Install them through the `hulla` CLI, then
adapt the composition, theme, or source while keeping the interactions your app relies on.

Configure the selected library and framework once, then reuse the saved settings:

```sh
bunx hulla ui init
bunx hulla ui list
bunx hulla ui list text
bunx hulla ui add button
```

Run from the app directory, or select it with `--cwd '<app-path>'`. Setup writes `.hulla/hulla.json`;
its `configs.ui` value locates the UI config (default `.hulla/ui.json`). Agents should inspect these
files before adding families. Keep source/framework/output choices in config instead of repeating
setup flags on each add.

Without a query, `list` returns the full inventory; a query filters families, source exports and
filenames. `--source '<registry-url-or-path>'` inspects another library without saving it. Use
`hulla ui init --help` and `hulla ui add --help` for available options.

See [config locations and the config-to-CLI mapping](https://hulla.dev/docs/cli/configuration#config-values-and-cli-inputs),
[operation hooks](https://github.com/hulladev/cli/blob/master/docs/ui-hooks.md),
[UI commands](https://hulla.dev/docs/cli/ui), or [React Native components](https://hulla.dev/docs/ui/native).

## Working with coding agents

Run this in your application directory to add the [`ui` skill](https://github.com/hulladev/skills/tree/main/skills/ui).
It gives agents guidance for building and redesigning screens with the components you install.

```sh
npx skills add hulladev/skills --skill ui
```

Choose your agent in the installer and keep the installed skill in your project for other contributors.

## Authoring a registry

This npm package ships the registry generator for library authors:

```sh
uigen --help
```

See [generator authoring](https://github.com/hulladev/ui/tree/master/docs).
