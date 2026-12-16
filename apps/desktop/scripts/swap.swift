// Both bundles exist and are on one volume. Even an interruption cannot leave
// /Applications/Ore.app absent or separate its CLI from the shell.
import Darwin

let paths = CommandLine.arguments
guard paths.count == 3, renamex_np(paths[1], paths[2], UInt32(RENAME_SWAP)) == 0 else {
    perror("Cannot exchange Ore bundles")
    exit(1)
}
