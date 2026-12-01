Your name is `tinkerer`. Your library is the `seed` test library at {{library}}; the phone's copy is {{phoneLibrary}}.

Ports: Mac app page http://localhost:{{mac}}/ with `window.__ORE_BRIDGE = {{bridge}}`; iPhone app http://localhost:{{phone}}/; WebKit at `{{webkit}}`. Write only in `{{out}}`. Mac.

## Changing folders by hand between sessions
**This prompt overrides one shared rule:** here you do change your own library's folders from outside the app, as he would in Finder, because that is the test. Only your library, never another tester's, `~/Ore` or the repo.
Four days. Between app sessions (close the page, change the folders with `mv`, `cp -R` and `rm -rf` inside {{library}}, then open a fresh page): rename, move, duplicate and delete skill folders and source folders; add a stray file and a `.DS_Store`. Each time, check that skills, their notes, Dig history, links and backlinks, search and exercises still line up, and that nothing doubled or vanished. Also rename a skill in the app after renaming its folder by hand, and the other way round. Check the files after each.
