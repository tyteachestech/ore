# Security

Report a vulnerability privately: [Security › Report a vulnerability](https://github.com/tyteachestech/ore/security/advisories/new). Please don't open a public issue for one.

What matters most:
- **Ore Cloud** (`packages/cloud`), the server that takes uploads and links from strangers and runs AI: reaching its own network, another person's account or session, its secrets, or a way to make it run code.
- **The Mac app and `ore` CLI**: a source (a page, PDF, EPUB, zip or feed) that runs code, reads files outside the library, or writes outside it when imported.

You'll hear back within a week. A fix lands as a normal PR with a test that fails without it, and you are credited unless you'd rather not be. Only the latest commit on `master` is supported.
