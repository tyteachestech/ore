// F-new-ocr-band. Compile alongside the real Mac helper. Vision reads the first band of
// a screenshot or the first selected PDF page, then stops. No test switch in Ore.
import Vision
import Foundation

struct VNImageRequestHandler {
  let cgImage: CGImage
  static var first = true

  func perform(_ requests: [VNRequest]) throws {
    if Self.first {
      Self.first = false
      try Vision.VNImageRequestHandler(cgImage: cgImage).perform(requests)
      let request = requests.first as? VNRecognizeTextRequest
      let text = request?.results?.compactMap { $0.topCandidates(1).first?.string }.joined(separator: " ") ?? ""
      try text.write(toFile: CommandLine.arguments[0] + ".first", atomically: true, encoding: .utf8)
    } else if cgImage.height > cgImage.width {
      throw NSError(domain: "OreRecognitionTest", code: 13) // tall.png
    }
    // For wide.png leave results nil, as on a cancelled request.
  }
}
