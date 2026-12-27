import SwiftUI

/// Les icônes Iconsax de l'application : fines par défaut, pleines quand elles sont actives.
/// Le même jeu que sur Android, tiré de `design/fonts/icons.json`.
enum Sax: String {
  case searchNormal1 = "search_normal_1"
  case setting4 = "setting_4"
  case heart = "heart"
  case message = "message"
  case addSquare = "add_square"
  case building = "building"
  case building4 = "building_4"
  case buildings2 = "buildings_2"
  case user = "user"
  case location = "location"
  case gps = "gps"
  case call = "call"
  case camera = "camera"
  case gallery = "gallery"
  case galleryAdd = "gallery_add"
  case trash = "trash"
  case edit2 = "edit_2"
  case export1 = "export_1"
  case flag = "flag"
  case calendar1 = "calendar_1"
  case clock = "clock"
  case closeCircle = "close_circle"
  case tickCircle = "tick_circle"
  case map1 = "map_1"
  case rowVertical = "row_vertical"
  case send1 = "send_1"
  case house2 = "house_2"
  case home2 = "home_2"
  case shop = "shop"
  case briefcase = "briefcase"
  case tree = "tree"
  case maximize3 = "maximize_3"
  case moon = "moon"
  case sun1 = "sun_1"
  case lampOn = "lamp_on"
  case logout = "logout"
  case eye = "eye"
  case pause = "pause"
  case play = "play"
  case timer1 = "timer_1"
  case routing2 = "routing_2"
  case drop = "drop"
  case flash1 = "flash_1"
  case car = "car"
  case wifi = "wifi"
  case wind = "wind"
  case securityUser = "security_user"
  case warning2 = "warning_2"
  case infoCircle = "info_circle"
  case arrowRight3 = "arrow_right_3"
  case arrowDown1 = "arrow_down_1"
  case minus = "minus"
  case add = "add"
  case brush2 = "brush_2"
  case arrowLeft1 = "arrow_left_1"
  case lock1 = "lock_1"
  case refresh2 = "refresh_2"
  case documentText = "document_text"
  case walletMoney = "wallet_money"
  case shieldTick = "shield_tick"
  case tickSquare = "tick_square"
  case key = "key"
  case more = "more"
  case slash = "slash"
  case messages2 = "messages_2"
  case box1 = "box_1"
  case mobile = "mobile"

  private var glyphs: (linear: String, bold: String) {
    switch self {
    case .searchNormal1: ("\u{ebc3}", "\u{ebc9}")
    case .setting4: ("\u{ebd7}", "\u{ebdd}")
    case .heart: ("\u{ea98}", "\u{ea9c}")
    case .message: ("\u{eaf8}", "\u{eafc}")
    case .addSquare: ("\u{e90a}", "\u{e90a}")
    case .building: ("\u{e985}", "\u{e985}")
    case .building4: ("\u{e987}", "\u{e987}")
    case .buildings2: ("\u{e989}", "\u{e989}")
    case .user: ("\u{ec4a}", "\u{ec50}")
    case .location: ("\u{ead3}", "\u{ead7}")
    case .gps: ("\u{ea80}", "\u{ea84}")
    case .call: ("\u{e998}", "\u{e998}")
    case .camera: ("\u{e9a1}", "\u{e9a1}")
    case .gallery: ("\u{ea6a}", "\u{ea6e}")
    case .galleryAdd: ("\u{ea6b}", "\u{ea6f}")
    case .trash: ("\u{ec3c}", "\u{ec42}")
    case .edit2: ("\u{ea2a}", "\u{ea2e}")
    case .export1: ("\u{ea3e}", "\u{ea42}")
    case .flag: ("\u{ea50}", "\u{ea54}")
    case .calendar1: ("\u{e990}", "\u{e990}")
    case .clock: ("\u{e9c6}", "\u{e9c6}")
    case .closeCircle: ("\u{e9c8}", "\u{e9c8}")
    case .tickCircle: ("\u{ec2a}", "\u{ec30}")
    case .map1: ("\u{eae7}", "\u{eaeb}")
    case .rowVertical: ("\u{ebaf}", "\u{ebb5}")
    case .send1: ("\u{ebd0}", "\u{ebd6}")
    case .house2: ("\u{eaaf}", "\u{eab3}")
    case .home2: ("\u{eaa8}", "\u{eaac}")
    case .shop: ("\u{ebe4}", "\u{ebea}")
    case .briefcase: ("\u{e977}", "\u{e977}")
    case .tree: ("\u{ec3e}", "\u{ec44}")
    case .maximize3: ("\u{eaef}", "\u{eaf3}")
    case .moon: ("\u{eb2c}", "\u{eb32}")
    case .sun1: ("\u{ec15}", "\u{ec1b}")
    case .lampOn: ("\u{eac1}", "\u{eac5}")
    case .logout: ("\u{eadf}", "\u{eae3}")
    case .eye: ("\u{ea42}", "\u{ea46}")
    case .pause: ("\u{eb5a}", "\u{eb60}")
    case .play: ("\u{eb68}", "\u{eb6e}")
    case .timer1: ("\u{ec32}", "\u{ec38}")
    case .routing2: ("\u{ebad}", "\u{ebb3}")
    case .drop: ("\u{ea28}", "\u{ea2c}")
    case .flash1: ("\u{ea53}", "\u{ea57}")
    case .car: ("\u{e9a5}", "\u{e9a5}")
    case .wifi: ("\u{ec7b}", "\u{ec84}")
    case .wind: ("\u{ec7d}", "\u{ec86}")
    case .securityUser: ("\u{ebce}", "\u{ebd4}")
    case .warning2: ("\u{ec76}", "\u{ec7f}")
    case .infoCircle: ("\u{eab5}", "\u{eab9}")
    case .arrowRight3: ("\u{e936}", "\u{e936}")
    case .arrowDown1: ("\u{e92d}", "\u{e92d}")
    case .minus: ("\u{eb15}", "\u{eb1b}")
    case .add: ("\u{e907}", "\u{e907}")
    case .brush2: ("\u{e97e}", "\u{e97e}")
    case .arrowLeft1: ("\u{e930}", "\u{e930}")
    case .lock1: ("\u{eada}", "\u{eade}")
    case .refresh2: ("\u{eb9d}", "\u{eba3}")
    case .documentText: ("\u{ea1f}", "\u{ea23}")
    case .walletMoney: ("\u{ec73}", "\u{ec7c}")
    case .shieldTick: ("\u{ebe2}", "\u{ebe8}")
    case .tickSquare: ("\u{ec30}", "\u{ec36}")
    case .key: ("\u{eaba}", "\u{eabe}")
    case .more: ("\u{eb2d}", "\u{eb33}")
    case .slash: ("\u{ebf3}", "\u{ebf9}")
    case .messages2: ("\u{eb06}", "\u{eb0a}")
    case .box1: ("\u{e970}", "\u{e970}")
    case .mobile: ("\u{eb1a}", "\u{eb20}")
    }
  }

  func glyph(filled: Bool) -> String { filled ? glyphs.bold : glyphs.linear }
}

/// Une icône. Sans `label`, elle est décorative et VoiceOver la passe.
struct SaxIcon: View {
  var icon: Sax
  var size: CGFloat = 24
  var filled = false
  var label: String?

  init(_ icon: Sax, size: CGFloat = 24, filled: Bool = false, label: String? = nil) {
    self.icon = icon
    self.size = size
    self.filled = filled
    self.label = label
  }

  var body: some View {
    Text(verbatim: icon.glyph(filled: filled))
      .font(.custom(filled ? "IconsaxBold" : "IconsaxLinear", fixedSize: size))
      .frame(width: size, height: size)
      .accessibilityLabel(label ?? "")
      .accessibilityHidden(label == nil)
  }
}
