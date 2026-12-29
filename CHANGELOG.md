# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-25

### Added

- Initial release.
- Listing-folder audit with weighted score and A-F grade.
- Checks for title presence/length, description length and technical
  details (formats, engine version, triangle counts, materials, contents),
  cover and preview image count/dimensions, tags, price, version,
  changelog, AI-use disclosure, support contact, and documentation.
- Zero-dependency PNG/JPEG header parsing for image dimensions.
- Terminal, Markdown, and JSON report output, `--strict` exit code for CI.
- Sample listing under `examples/sample-listing`.
