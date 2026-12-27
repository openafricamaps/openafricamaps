import EstateKit
import SwiftUI

/// Une couleur de l'enseigne dans les trois thèmes. Aucun écran n'en écrit une autre.
struct Tint: ShapeStyle, Sendable {
  let light: UInt32
  let dark: UInt32
  let black: UInt32

  init(_ light: UInt32, _ dark: UInt32, black: UInt32? = nil) {
    self.light = light
    self.dark = dark
    self.black = black ?? dark
  }

  func resolve(in environment: EnvironmentValues) -> Color {
    let hex = environment.colorScheme == .light ? light : environment.isBlack ? black : dark
    return Color(
      .sRGB, red: Double(hex >> 16 & 0xFF) / 255, green: Double(hex >> 8 & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: 1)
  }

  /// La même couleur pour la carte, qui les veut en texte.
  func hex(_ scheme: ColorScheme) -> String { String(format: "#%06X", scheme == .light ? light : dark) }
}

extension ShapeStyle where Self == Tint {
  /// Le fond de l'écran, une surface posée dessus, et un creux.
  static var ground: Tint { Tint(0xF4F5F0, 0x14160F, black: 0x000000) }
  static var surface: Tint { Tint(0xFFFFFF, 0x1C1F16, black: 0x0E100A) }
  static var sunk: Tint { Tint(0xE9EBE2, 0x262A1E, black: 0x1B1E14) }
  static var ink: Tint { Tint(0x1E2118, 0xECEDE2) }
  static var soft: Tint { Tint(0x5A5F50, 0xA9AE9B) }
  static var line: Tint { Tint(0xD9DCCF, 0x34392A, black: 0x2C3022) }
  /// Le bord d'un champ ou d'un bouton : 3:1 sur le fond.
  static var field: Tint { Tint(0x868C78, 0x777D69) }
  /// Agir.
  static var olive: Tint { Tint(0x4F5B2A, 0xC2CE8F) }
  static var oliveInk: Tint { Tint(0xFBFBF2, 0x1A1D10) }
  static var oliveWash: Tint { Tint(0xE6EAD4, 0x2C331B) }
  /// La plaque émaillée : numéros et prix.
  static var plate: Tint { Tint(0x4F5B2A, 0x55622E) }
  static var plateInk: Tint { Tint(0xFBFBF2, 0xFBFBF2) }
  static var plateLine: Tint { Tint(0xA9B67C, 0x96A567) }
  /// Le banco : ce qui mérite un regard, comme un prix qui baisse.
  static var banco: Tint { Tint(0x9C4A24, 0xE59B75) }
  static var bancoWash: Tint { Tint(0xF7E5DA, 0x3A2418) }
  static var stop: Tint { Tint(0xA3271F, 0xF0948A) }
  static var stopInk: Tint { Tint(0xFFFFFF, 0x2A0B08) }
  static var stopWash: Tint { Tint(0xFAE3DF, 0x3D1A16) }
}

private struct BlackKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
  /// Le thème noir, pour les écrans OLED : un thème sombre au fond vraiment noir.
  var isBlack: Bool {
    get { self[BlackKey.self] }
    set { self[BlackKey.self] = newValue }
  }
}

extension Look {
  var scheme: ColorScheme? {
    switch self {
    case .system: nil
    case .light: .light
    case .dark, .black: .dark
    }
  }
  var icon: Sax {
    switch self {
    case .system: .mobile
    case .light: .sun1
    case .dark: .moon
    case .black: .lampOn
    }
  }
}

/// Overpass vient des panneaux routiers : faite pour se lire de loin, sur une plaque. Elle suit la taille de texte du téléphone.
enum Style {
  case screen, title, head, body, strong, small, smallStrong

  var font: Font {
    switch self {
    case .screen: .custom("Overpass-ExtraBold", size: 28, relativeTo: .largeTitle)
    case .title: .custom("Overpass-Bold", size: 21, relativeTo: .title2)
    case .head: .custom("Overpass-Bold", size: 17, relativeTo: .headline)
    case .body: .custom("Overpass-Regular", size: 16, relativeTo: .body)
    case .strong: .custom("Overpass-SemiBold", size: 16, relativeTo: .body)
    case .small: .custom("Overpass-Regular", size: 14, relativeTo: .subheadline)
    case .smallStrong: .custom("Overpass-SemiBold", size: 14, relativeTo: .subheadline)
    }
  }
}

extension Text {
  /// Des chiffres de même largeur : les prix s'alignent.
  func style(_ style: Style, _ tint: Tint = .ink) -> Text { font(style.font.monospacedDigit()).foregroundStyle(tint) }
}

enum Corner {
  static let plate: CGFloat = 5
  static let control: CGFloat = 8
  static let surface: CGFloat = 12
}

extension View {
  /// Une surface posée : fond et trait, jamais d'ombre.
  func boxed(_ back: Tint = .surface, line: Tint? = .line, corner: CGFloat = Corner.surface) -> some View {
    background(back)
      .clipShape(RoundedRectangle(cornerRadius: corner))
      .overlay {
        if let line { RoundedRectangle(cornerRadius: corner).strokeBorder(line, lineWidth: 1) }
      }
  }
}
