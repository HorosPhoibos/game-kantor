// Samakan bingkai foto hasil AI: <folder>/gk-<id>.png -> wajah/<id>.png (512x640), muka rapat untuk tekstur kepala 3D
// Posisi & besar mata disamakan pakai Vision (lokal). Jalankan dari folder game-kantor:
//   swift tools/wajah_ai.swift /path/ke/folder-hasil
import Foundation
import Vision
import CoreImage
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let W = 512.0, H = 640.0, eyeY = 0.46, iodT = 0.33
let inDir = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "ai"
let cs = CGColorSpace(name: CGColorSpace.sRGB)!
let ci = CIContext(options: [.workingColorSpace: cs])
try? FileManager.default.createDirectory(atPath: "wajah", withIntermediateDirectories: true)
for f in (try! FileManager.default.contentsOfDirectory(atPath: inDir)).sorted() where f.hasPrefix("gk-") && f.hasSuffix(".png") {
  let id = String(f.dropFirst(3).dropLast(4))
  guard let s = CGImageSourceCreateWithURL(URL(fileURLWithPath: "\(inDir)/\(f)") as CFURL, nil), let img = CGImageSourceCreateImageAtIndex(s, 0, nil) else { continue }
  let w = Double(img.width), h = Double(img.height)
  let req = VNDetectFaceLandmarksRequest(); try? VNImageRequestHandler(cgImage: img, options: [:]).perform([req])
  var eL = CGPoint(x: w * 0.4, y: h * 0.58), eR = CGPoint(x: w * 0.6, y: h * 0.58), ok = false
  if let face = (req.results ?? []).max(by: { $0.boundingBox.width < $1.boundingBox.width }) {
    func ctr(_ r: VNFaceLandmarkRegion2D?) -> CGPoint? { guard let r = r, r.pointCount > 0 else { return nil }; let p = r.pointsInImage(imageSize: CGSize(width: w, height: h)); return CGPoint(x: p.map { $0.x }.reduce(0, +) / Double(p.count), y: p.map { $0.y }.reduce(0, +) / Double(p.count)) }
    if let a = ctr(face.landmarks?.leftPupil) ?? ctr(face.landmarks?.leftEye), let b = ctr(face.landmarks?.rightPupil) ?? ctr(face.landmarks?.rightEye) { eL = a.x < b.x ? a : b; eR = a.x < b.x ? b : a; ok = true }
  }
  let mid = CGPoint(x: (eL.x + eR.x) / 2, y: (eL.y + eR.y) / 2), iod = hypot(eR.x - eL.x, eR.y - eL.y)
  let sc = iodT * W / max(1, iod), ang = ok ? atan2(eR.y - eL.y, eR.x - eL.x) : 0
  // geser titik tengah mata ke posisi tujuan, putar sedikit, skala; pinggiran diperpanjang
  var t = CGAffineTransform(translationX: -mid.x, y: -mid.y)
  t = t.concatenating(CGAffineTransform(rotationAngle: -ang)).concatenating(CGAffineTransform(scaleX: sc, y: sc)).concatenating(CGAffineTransform(translationX: W / 2, y: H * (1 - eyeY)))
  let out = CIImage(cgImage: img).clampedToExtent().transformed(by: t).cropped(to: CGRect(x: 0, y: 0, width: W, height: H))
  let cg = ci.createCGImage(out, from: CGRect(x: 0, y: 0, width: W, height: H))!
  let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: "wajah/\(id).jpg") as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(d, cg, [kCGImageDestinationLossyCompressionQuality: 0.88] as CFDictionary); CGImageDestinationFinalize(d)
  // ukur ulang di hasil akhir: mata kiri, mata kanan, mulut (persen) untuk FACE di real3d.js
  let r2 = VNDetectFaceLandmarksRequest(); try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([r2])
  if let fc = (r2.results ?? []).max(by: { $0.boundingBox.width < $1.boundingBox.width }), let lm = fc.landmarks {
    func c2(_ r: VNFaceLandmarkRegion2D?) -> CGPoint { guard let r = r, r.pointCount > 0 else { return .zero }; let p = r.pointsInImage(imageSize: CGSize(width: W, height: H)); return CGPoint(x: p.map { $0.x }.reduce(0, +) / Double(p.count), y: p.map { $0.y }.reduce(0, +) / Double(p.count)) }
    var a = c2(lm.leftPupil.flatMap { $0.pointCount > 0 ? $0 : nil } ?? lm.leftEye), b = c2(lm.rightPupil.flatMap { $0.pointCount > 0 ? $0 : nil } ?? lm.rightEye); if a.x > b.x { swap(&a, &b) }
    // x mulut = garis tengah muka (ujung hidung + tengah bibir): real3d.js menaruh garis ini tepat di hidung kepala 3D,
    // jadi muka yang agak nengok tidak kelihatan mencong
    let ns = c2(lm.noseCrest), lp = c2(lm.outerLips), ml = c2(lm.medianLine)
    let m = CGPoint(x: lm.noseCrest != nil ? (ns.x * 0.45 + lp.x * 0.35 + (lm.medianLine != nil ? ml.x : lp.x) * 0.2) : lp.x, y: lp.y)
    func pc(_ p: CGPoint) -> String { String(format: "%.1f, %.1f", p.x / W * 100, (1 - p.y / H) * 100) }
    print("\(id): [\(pc(a)), \(pc(b)), \(pc(m))]")
  } else { print("\(id): TIDAK TERDETEKSI") }
}
