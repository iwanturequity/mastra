---
'mastra': patch
---

Fixed the CLI telling `MASTRA_API_TOKEN` users "Session expired. Run: mastra auth login" when the platform rejects their token. A 401 now says that `MASTRA_API_TOKEN` was rejected and how to create a new token, and the CLI no longer retries the request with a saved browser login instead.

`mastra auth whoami` now checks `MASTRA_API_TOKEN` before reporting it as authenticated, and exits with an error when the token can't be verified. Fixes [#32507](https://github.com/mastra-ai/mastra/issues/32507).
