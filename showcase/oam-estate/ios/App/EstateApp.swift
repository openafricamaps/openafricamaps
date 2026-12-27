import EstateKit
import OpenAfricaMaps
import SwiftUI

/// Les adresses des serveurs, écrites à la construction dans `Config.xcconfig`.
enum Setup {
  static let api = url("EstateAPI")
  static let maps = url("EstateMaps")
  static let mapsKey = (Bundle.main.object(forInfoDictionaryKey: "EstateMapsKey") as? String).flatMap { $0.isEmpty ? nil : $0 }
  static let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""

  private static func url(_ key: String) -> URL {
    guard let text = Bundle.main.object(forInfoDictionaryKey: key) as? String, let url = URL(string: text), url.host() != nil else {
      fatalError("\(key) manque ou n'est pas une adresse : voyez Config.xcconfig")
    }
    return url
  }
}

@main
struct EstateApp: App {
  @State private var estate: Estate
  @State private var notes = Notes()
  @State private var router = Router()

  init() {
    // Les photos déjà vues se relisent sans réseau.
    URLCache.shared = URLCache(memoryCapacity: 24 << 20, diskCapacity: 120 << 20)
    let estate = Estate(
      base: Setup.api, folder: URL.applicationSupportDirectory.appending(path: "Estate"), vault: Keychain(),
      guide: OamGuide(client: OamClient(baseUrl: Setup.maps, apiKey: Setup.mapsKey)))
    _estate = State(initialValue: estate)
  }

  var body: some Scene {
    WindowGroup {
      Root()
        .environment(estate)
        .environment(notes)
        .environment(router)
        .environment(\.isBlack, estate.settings.look == .black)
        .preferredColorScheme(estate.settings.look.scheme)
        .environment(\.locale, Locale(identifier: "fr"))
    }
  }
}

/// Un mot en bas de l'écran, pour quelques secondes.
@MainActor
@Observable
final class Notes {
  private(set) var text: String?
  @ObservationIgnored private var clearing: Task<Void, Never>?

  func say(_ text: String) {
    self.text = text
    AccessibilityNotification.Announcement(text).post()
    clearing?.cancel()
    clearing = Task {
      try? await Task.sleep(for: .seconds(4))
      if !Task.isCancelled { self.text = nil }
    }
  }
}

enum Place: String, CaseIterable {
  case explore, kept, mine, messages, account

  var name: String {
    switch self {
    case .explore: "Chercher"
    case .kept: "Favoris"
    case .mine: "Publier"
    case .messages: "Messages"
    case .account: "Compte"
    }
  }
  var icon: Sax {
    switch self {
    case .explore: .searchNormal1
    case .kept: .heart
    case .mine: .addSquare
    case .messages: .messages2
    case .account: .user
    }
  }
}

enum Route: Hashable {
  case whereTo
  case listing(String)
  case exchange(String)
  case editor(String?)
  case places
}

@MainActor
@Observable
final class Router {
  var place = Place.explore
  var paths: [Place: [Route]] = [:]
  var signingIn = false
  /// Le doigt dessine une zone sur la carte.
  var drawing = false

  func open(_ route: Route) { paths[place, default: []].append(route) }
  func back() { _ = paths[place]?.popLast() }
  func path(of place: Place) -> Binding<[Route]> {
    Binding(get: { self.paths[place] ?? [] }, set: { self.paths[place] = $0 })
  }
}

struct Root: View {
  @Environment(Estate.self) private var estate
  @Environment(Notes.self) private var notes
  @Environment(Router.self) private var router
  @Environment(\.scenePhase) private var phase
  @State private var explore: ExploreModel?

  var body: some View {
    @Bindable var router = router
    Group {
      if let explore {
        TabView(selection: $router.place) {
          ForEach(Place.allCases, id: \.self) { place in
            NavigationStack(path: router.path(of: place)) {
              page(place, explore)
                .toolbar(.hidden, for: .navigationBar, .tabBar)
                .safeAreaInset(edge: .bottom, spacing: 0) { Tabs() }
                .navigationDestination(for: Route.self) { route in
                  page(route, explore).toolbar(.hidden, for: .navigationBar, .tabBar)
                }
            }
            .tag(place)
          }
        }
      } else {
        Rectangle().fill(Tint.ground)
      }
    }
    .overlay(alignment: .bottom) { toast }
    .sheet(isPresented: $router.signingIn) { SignInView() }
    .task { if explore == nil { explore = ExploreModel(estate) } }
    // Le compte des messages se relit pendant que l'application est ouverte, jamais en arrière-plan.
    .task(id: phase) {
      while phase == .active && !Task.isCancelled {
        await estate.countUnread()
        try? await Task.sleep(for: .seconds(60))
      }
    }
  }

  @ViewBuilder private var toast: some View {
    if let text = notes.text {
      Text(text).style(.strong, .ground).padding(14).frame(maxWidth: 480, alignment: .leading)
        .boxed(.ink, line: nil, corner: Corner.control)
        .padding(.horizontal, 16).padding(.bottom, 84)
        .transition(.opacity.combined(with: .move(edge: .bottom)))
        .animation(.easeOut(duration: 0.2), value: notes.text)
        .accessibilityHidden(true)
    }
  }

  @ViewBuilder private func page(_ place: Place, _ explore: ExploreModel) -> some View {
    switch place {
    case .explore: ExploreView(model: explore)
    case .kept: KeptView()
    case .mine: MineView()
    case .messages: MessagesView()
    case .account: AccountView()
    }
  }

  @ViewBuilder private func page(_ route: Route, _ explore: ExploreModel) -> some View {
    switch route {
    case .whereTo: WhereView(model: explore)
    case .listing(let id): ListingView(id: id)
    case .exchange(let id): ExchangeView(id: id)
    case .editor(let id): EditorView(estate: estate, id: id)
    case .places: PlacesView()
    }
  }
}

/// Les cinq lieux de l'application, avec nos icônes. Les noms ne grandissent que peu : l'icône et VoiceOver suffisent.
private struct Tabs: View {
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router

  var body: some View {
    VStack(spacing: 0) {
      Rule()
      HStack(spacing: 0) {
        ForEach(Place.allCases, id: \.self) { place in
          let on = router.place == place
          Button {
            if on { router.paths[place] = [] } else { router.place = place }
          } label: {
            VStack(spacing: 3) {
              SaxIcon(place.icon, filled: on)
                .overlay(alignment: .topTrailing) {
                  if place == .messages && estate.unread > 0 { Circle().fill(Tint.banco).frame(width: 9, height: 9).offset(x: 3, y: -1) }
                }
              Text(place.name).font(on ? Style.smallStrong.font : Style.small.font).lineLimit(1).minimumScaleFactor(0.8).dynamicTypeSize(...DynamicTypeSize.large)
            }
            .foregroundStyle(on ? Tint.olive : Tint.soft)
            .frame(maxWidth: .infinity, minHeight: 60)
            .contentShape(Rectangle())
          }
          .buttonStyle(Press())
          .accessibilityLabel(place.name)
          .accessibilityValue(place == .messages && estate.unread > 0 ? "\(estate.unread) non lus" : "")
          .accessibilityAddTraits(on ? [.isSelected] : [])
        }
      }
    }
    .background(Tint.surface)
    .sensoryFeedback(.selection, trigger: router.place)
  }
}

/// La barre du système est remplacée par la nôtre : le geste de retour depuis le bord doit continuer de marcher.
extension UINavigationController: @retroactive UIGestureRecognizerDelegate {
  override open func viewDidLoad() {
    super.viewDidLoad()
    interactivePopGestureRecognizer?.delegate = self
  }

  public func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool { viewControllers.count > 1 }
}
