import { unzipSync, type UnzipFileFilter, type Unzipped } from "fflate";

/** More than any book, document, deck or workbook unpacks to: past it, a zip is a zip bomb (F760),
 *  which unpacked a 1.5 MB Word file into 6.6 GB of memory. Reopen if a real source is refused by it. */
export const MAX_UNZIPPED = 1024 ** 3;

/** fflate's `unzipSync`, refusing before anything is unpacked when the parts it keeps declare more than
 *  `max` bytes. fflate unpacks each part into a buffer of its declared size and stops there, so a part that
 *  lies about its size can't unpack past it either. */
export function unzip(data: Uint8Array, filter?: UnzipFileFilter, max = MAX_UNZIPPED): Unzipped {
  let total = 0;
  const files = unzipSync(data, {
    filter: (f) => {
      if (filter && !filter(f)) return false;
      total += f.originalSize;
      if (total > max) throw new Error(`That file unpacks to more than ${Math.round(max / 1024 ** 3)} GB, far more than a book or document holds, so Ore won’t open it. Export the part you want as a PDF and add that.`);
      return true;
    },
  });
  // A zip that does not say its names are UTF-8 has them read letter per byte. Some writers store UTF-8 anyway
  // (Asciidoctor's EPUBs), so a chapter named in Japanese was never found under the name the book calls it by,
  // and the book was refused as damaged (F-new-zip-names). A name whose bytes read as UTF-8 is taken as UTF-8:
  // a guess, since the flag is not handed over, but Latin-1 letters that spell valid UTF-8 are not a name anyone gives.
  for (const name of Object.keys(files)) {
    if (!/[\x80-\xff]/.test(name) || /[^\x00-\xff]/.test(name)) continue;
    try {
      const utf8 = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(name, (c) => c.charCodeAt(0)));
      if (!(utf8 in files)) {
        files[utf8] = files[name]!;
        delete files[name];
      }
    } catch {
      // not UTF-8: the name stays as read
    }
  }
  return files;
}
