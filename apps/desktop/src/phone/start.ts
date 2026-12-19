import "./env";
import { isTauri, prepareLibrary } from "./tauri-core";

// While WebKit loads React, the shell can list a known folder. The first
// command still mounts it and checks the files before anything can sync.
if (isTauri()) {
  void Promise.all([prepareLibrary(), import("./core")]).then(([folder, core]) => {
    if (folder?.root) core.prepareIndex(folder);
  }).catch(() => {});
}
void import("../main");
