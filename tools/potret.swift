// Rapikan foto wajah: faces/<id>.png -> potret/<id>.png
// Semua dikerjakan lokal pakai Vision (macOS 14+): potong orang dari latar,
// samakan posisi & besar mata, ratakan terang, latar polos yang sama.
// Jalankan dari folder game-kantor:  swift tools/potret.swift
import Foundation
import Vision
import CoreImage
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let W = 256, H = 320
let eyeY = 0.43      // tinggi garis mata dari atas (proporsi)
let iodT = 0.30      // jarak antar mata / lebar gambar
let inDir = "faces", outDir = "potret"
try? FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)
let cs = CGColorSpace(name: CGColorSpace.sRGB)!
let ctxCI = CIContext(options: [.workingColorSpace: cs])

func load(_ p: String) -> CGImage? {
  guard let s = CGImageSourceCreateWithURL(URL(fileURLWithPath: p) as CFURL, nil) else { return nil }
  return CGImageSourceCreateImageAtIndex(s, 0, nil)
}
func save(_ img: CGImage, _ p: String) {
  let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: p) as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(d, img, nil); CGImageDestinationFinalize(d)
}
func rgba(_ w: Int, _ h: Int) -> CGContext {
  CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
}

let files = (try! FileManager.default.contentsOfDirectory(atPath: inDir)).filter { $0.hasSuffix(".png") }.sorted()
var report: [String] = []
for f in files {
  let id = String(f.dropLast(4))
  guard let src = load("\(inDir)/\(f)") else { continue }
  let w = src.width, h = src.height
  // 1) foto di atas abu-abu (bagian transparan oval jadi abu-abu) untuk Vision
  let flat = rgba(w, h); flat.setFillColor(CGColor(gray: 0.5, alpha: 1)); flat.fill(CGRect(x: 0, y: 0, width: w, height: h)); flat.draw(src, in: CGRect(x: 0, y: 0, width: w, height: h))
  let flatImg = flat.makeImage()!
  let hdl = VNImageRequestHandler(cgImage: flatImg, options: [:])
  let faceReq = VNDetectFaceLandmarksRequest(), fgReq = VNGenerateForegroundInstanceMaskRequest()
  try? hdl.perform([faceReq, fgReq])
  // 2) posisi mata (koordinat piksel, y dari bawah)
  var eL = CGPoint(x: Double(w) * 0.37, y: Double(h) * 0.55), eR = CGPoint(x: Double(w) * 0.63, y: Double(h) * 0.55), faceBox = CGRect(x: Double(w) * 0.2, y: Double(h) * 0.25, width: Double(w) * 0.6, height: Double(h) * 0.55)
  var found = false
  if let face = (faceReq.results ?? []).max(by: { $0.boundingBox.width < $1.boundingBox.width }) {
    let bb = face.boundingBox; faceBox = CGRect(x: bb.minX * Double(w), y: bb.minY * Double(h), width: bb.width * Double(w), height: bb.height * Double(h))
    func ctr(_ r: VNFaceLandmarkRegion2D?) -> CGPoint? { guard let r = r, r.pointCount > 0 else { return nil }; let ps = r.pointsInImage(imageSize: CGSize(width: w, height: h)); return CGPoint(x: ps.map { $0.x }.reduce(0, +) / Double(ps.count), y: ps.map { $0.y }.reduce(0, +) / Double(ps.count)) }
    if let a = ctr(face.landmarks?.leftPupil) ?? ctr(face.landmarks?.leftEye), let b = ctr(face.landmarks?.rightPupil) ?? ctr(face.landmarks?.rightEye) { eL = a.x < b.x ? a : b; eR = a.x < b.x ? b : a; found = true }
  }
  // 3) topeng orang (dikali alfa oval asli), sedikit dihaluskan
  var maskCI: CIImage
  if let obs = fgReq.results?.first, let pb = try? obs.generateScaledMaskForImage(forInstances: obs.allInstances, from: hdl) {
    maskCI = CIImage(cvPixelBuffer: pb)
  } else { maskCI = CIImage(color: .white).cropped(to: CGRect(x: 0, y: 0, width: w, height: h)) }
  let alphaCI = CIImage(cgImage: src).applyingFilter("CIColorMatrix", parameters: ["inputRVector": CIVector(x: 0, y: 0, z: 0, w: 1), "inputGVector": CIVector(x: 0, y: 0, z: 0, w: 1), "inputBVector": CIVector(x: 0, y: 0, z: 0, w: 1), "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1)])
  maskCI = maskCI.applyingFilter("CIMultiplyCompositing", parameters: [kCIInputBackgroundImageKey: alphaCI]).clampedToExtent().applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: 0.9]).cropped(to: CGRect(x: 0, y: 0, width: w, height: h))
  // 4) ratakan terang: ukur rata-rata terang di area wajah
  let fr = faceBox.insetBy(dx: faceBox.width * 0.2, dy: faceBox.height * 0.2)
  let avg = CIImage(cgImage: flatImg).applyingFilter("CIAreaAverage", parameters: [kCIInputExtentKey: CIVector(cgRect: fr)])
  var px = [UInt8](repeating: 0, count: 4)
  ctxCI.render(avg, toBitmap: &px, rowBytes: 4, bounds: CGRect(x: 0, y: 0, width: 1, height: 1), format: .RGBA8, colorSpace: cs)
  let lum = (0.3 * Double(px[0]) + 0.59 * Double(px[1]) + 0.11 * Double(px[2])) / 255
  let gamma = max(0.8, min(1.25, log(0.5) / log(max(0.05, lum))))
  // keseimbangan warna ringan: tarik rona wajah sedikit ke rona kulit hangat
  let r = Double(px[0]) / 255, g = Double(px[1]) / 255, b = Double(px[2]) / 255, m = (r + g + b) / 3
  let tgt = (r: 1.18, g: 0.98, b: 0.84) // perbandingan rona kulit sawo matang
  func gain(_ c: Double, _ t: Double) -> Double { max(0.88, min(1.12, pow((t * m) / max(0.02, c), 0.35))) }
  var person = CIImage(cgImage: src)
    .applyingFilter("CIGammaAdjust", parameters: ["inputPower": gamma])
    .applyingFilter("CIColorMatrix", parameters: ["inputRVector": CIVector(x: gain(r, tgt.r), y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: gain(g, tgt.g), z: 0, w: 0), "inputBVector": CIVector(x: 0, y: 0, z: gain(b, tgt.b), w: 0)])
    .applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: 1.06, kCIInputContrastKey: 1.04])
    .applyingFilter("CIUnsharpMask", parameters: [kCIInputRadiusKey: 1.2, kCIInputIntensityKey: 0.35])
  person = person.applyingFilter("CIBlendWithMask", parameters: [kCIInputBackgroundImageKey: CIImage(color: .clear).cropped(to: person.extent), kCIInputMaskImageKey: maskCI])
  let cut = ctxCI.createCGImage(person, from: CGRect(x: 0, y: 0, width: w, height: h))!
  // 5) susun ke kanvas baru: mata sejajar, besar wajah sama
  let mid = CGPoint(x: (eL.x + eR.x) / 2, y: (eL.y + eR.y) / 2)
  let iod = hypot(eR.x - eL.x, eR.y - eL.y), ang = atan2(eR.y - eL.y, eR.x - eL.x)
  let s = found ? max(0.94, min(1.14, iodT * Double(W) / max(1, iod))) : 1
  let out = rgba(W, H)
  // latar: gradasi bulat krem hangat, sama untuk semua
  let grad = CGGradient(colorsSpace: cs, colors: [CGColor(srgbRed: 0.99, green: 0.93, blue: 0.80, alpha: 1), CGColor(srgbRed: 0.93, green: 0.78, blue: 0.55, alpha: 1), CGColor(srgbRed: 0.80, green: 0.60, blue: 0.38, alpha: 1)] as CFArray, locations: [0, 0.6, 1])!
  out.drawRadialGradient(grad, startCenter: CGPoint(x: Double(W) / 2, y: Double(H) * 0.6), startRadius: 0, endCenter: CGPoint(x: Double(W) / 2, y: Double(H) * 0.5), endRadius: Double(H) * 0.62, options: [.drawsAfterEndLocation])
  out.interpolationQuality = .high
  out.saveGState()
  let dx = max(-14, min(14, Double(W) / 2 - mid.x)), dy = max(-14, min(14, Double(H) * (1 - eyeY) - mid.y))
  out.translateBy(x: mid.x + dx, y: mid.y + dy)
  out.rotate(by: found ? -max(-0.1, min(0.1, ang * 0.4)) : 0)
  out.scaleBy(x: s, y: s)
  out.translateBy(x: -mid.x, y: -mid.y)
  // bayangan lembut di belakang orang
  out.setShadow(offset: CGSize(width: 0, height: -3), blur: 10, color: CGColor(srgbRed: 0.35, green: 0.2, blue: 0.08, alpha: 0.35))
  out.draw(cut, in: CGRect(x: 0, y: 0, width: w, height: h))
  out.restoreGState()
  // bingkai oval yang sama seperti foto asli (pinggiran lembut)
  let om = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
  om.setFillColor(gray: 0, alpha: 1); om.fill(CGRect(x: 0, y: 0, width: W, height: H)); om.setFillColor(gray: 1, alpha: 1); om.fillEllipse(in: CGRect(x: 6, y: 4, width: W - 12, height: H - 8))
  let omB = CIImage(cgImage: om.makeImage()!).clampedToExtent().applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: 4]).cropped(to: CGRect(x: 0, y: 0, width: W, height: H))
  let fin = CIImage(cgImage: out.makeImage()!).applyingFilter("CIBlendWithMask", parameters: [kCIInputBackgroundImageKey: CIImage(color: .clear).cropped(to: CGRect(x: 0, y: 0, width: W, height: H)), kCIInputMaskImageKey: omB])
  save(ctxCI.createCGImage(fin, from: CGRect(x: 0, y: 0, width: W, height: H))!, "\(outDir)/\(id).png")
  report.append(String(format: "%@ mata:%@ iod:%.0f skala:%.2f miring:%.1f° terang:%.2f gamma:%.2f", id, found ? "ok" : "TIDAK", iod, s, ang * 180 / .pi, lum, gamma))
}
print(report.joined(separator: "\n"))
