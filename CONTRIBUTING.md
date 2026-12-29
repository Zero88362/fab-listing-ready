# Contributing

Thanks for your interest in improving `fab-listing-ready`.

## Getting started

- Node.js 20 or newer is required. There are no dependencies to install.
- Run the test suite with `npm test`.
- Try the CLI against the bundled example:
  `node ./src/cli.js examples/sample-listing`

## Guidelines

- Keep the tool zero-dependency and fully offline; audits must never upload
  listing materials anywhere.
- New checks need a clear `advice` string and a test with a fixture.
- Recommended sizes/counts must be labelled as recommendations. Do not state
  Fab platform limits as fact unless they are verified against the official
  Fab documentation; link the source in your pull request.
- Match the existing code style (ES modules, `node:` imports).

## Reporting issues

Use the issue templates. Include the folder layout you audited (file names
only, no proprietary assets), the command you ran, and the report output.
