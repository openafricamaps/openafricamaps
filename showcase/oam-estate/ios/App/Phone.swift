import AVFoundation
import CoreLocation
import EstateKit
import ImageIO
import Security
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Le jeton de session dans le trousseau : lisible seulement sur ce téléphone, une fois déverrouillé.
struct Keychain: Vault {
  private let query: [String: any Sendable] = [
    kSecClass as String: kSecClassGenericPassword as String,
    kSecAttrService as String: "org.openafricamaps.estate",
    kSecAttrAccount as String: "session",
  ]

  func read() -> String? {
    var found: CFTypeRef?
    let asked = query.merging([kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne as String]) { $1 }
    guard SecItemCopyMatching(asked as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }

  func write(_ token: String?) {
    SecItemDelete(query as CFDictionary)
    guard let token else { return }
    let item = query.merging([
      kSecValueData as String: Data(token.utf8),
      kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly as String,
    ]) { $1 }
    SecItemAdd(item as CFDictionary, nil)
  }
}

enum Found {
  case here(EstateKit.Point)
  case refused
  case unknown
}

/// La position, une fois, quand on la demande.
@MainActor
final class Locator: NSObject, CLLocationManagerDelegate {
  private let manager = CLLocationManager()
  private var waiting: CheckedContinuation<Found, Never>?

  func find() async -> Found {
    guard waiting == nil else { return .unknown }
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    return await withCheckedContinuation { next in
      waiting = next
      go()
    }
  }

  private func go() {
    switch manager.authorizationStatus {
    case .notDetermined: manager.requestWhenInUseAuthorization()
    case .authorizedWhenInUse, .authorizedAlways: manager.requestLocation()
    default: answer(.refused)
    }
  }

  private func answer(_ found: Found) {
    waiting?.resume(returning: found)
    waiting = nil
  }

  nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    MainActor.assumeIsolated { if waiting != nil && self.manager.authorizationStatus != .notDetermined { go() } }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    let point = locations.last.map { EstateKit.Point($0.coordinate.latitude, $0.coordinate.longitude) }
    MainActor.assumeIsolated { answer(point.map { .here($0) } ?? .unknown) }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) {
    MainActor.assumeIsolated { answer(.unknown) }
  }
}

/// Une photo prête à partir : 1600 points au plus, droite, sans la position où elle a été prise.
func shrink(_ data: Data) -> Data? {
  let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceThumbnailMaxPixelSize: 1600,
  ]
  guard let source = CGImageSourceCreateWithData(data as CFData, nil), let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
  return UIImage(cgImage: image).jpegData(compressionQuality: 0.82)
}

/// L'appareil photo du téléphone.
struct Camera: UIViewControllerRepresentable {
  static var exists: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }
  var onPhoto: (Data?) -> Void

  func makeUIViewController(context: Context) -> UIImagePickerController {
    let picker = UIImagePickerController()
    picker.sourceType = .camera
    picker.delegate = context.coordinator
    return picker
  }
  func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}
  func makeCoordinator() -> Coordinator { Coordinator(onPhoto) }

  final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    private let onPhoto: (Data?) -> Void
    init(_ onPhoto: @escaping (Data?) -> Void) { self.onPhoto = onPhoto }

    func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
      onPhoto((info[.originalImage] as? UIImage)?.jpegData(compressionQuality: 0.95))
    }
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { onPhoto(nil) }
  }
}
