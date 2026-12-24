# Security

## Supported version

Only the latest release gets security fixes. The top of the [changelog](CHANGELOG.md) shows which one that is.

The components are copied into your project, so a fix doesn't reach you by itself. To get it, run the install command from the [README](README.md) again. The CLI asks before it replaces a file you've edited.

## Report a problem

Please don't open a public issue. Report it privately on GitHub instead:

1. Open the [evalcn repository](https://github.com/randallawhitlock/evalcn) and go to its **Security** tab.
2. Click **Report a vulnerability**.
3. Say which component and version you're using, what goes wrong and how to make it happen.

## What counts

The components' source in `registry/evalcn/` is in scope, because that's the code that ends up in your app. For example, model output should always appear as plain text, so a response that manages to run a script or add HTML to the page is a security problem.

Blind mode is not a security boundary. It hides the response labels on screen, but the labels you pass as props still reach the browser, where a reviewer can find them. That's known and not a vulnerability. If a review has to be truly blind, don't send model identities to the browser.
