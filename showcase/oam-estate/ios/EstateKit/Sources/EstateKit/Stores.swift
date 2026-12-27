import Foundation
import Observation

/// Une valeur gardée dans un fichier. Un fichier abîmé ou d'une ancienne version se lit comme vide.
public struct Drawer<Value: Codable & Sendable>: Sendable {
  private let file: URL
  public init(_ file: URL) { self.file = file }

  public func read() -> Value? {
    guard let data = try? Data(contentsOf: file) else { return nil }
    return try? JSON.decoder.decode(Value.self, from: data)
  }

  public func write(_ value: Value?) {
    guard let value, let data = try? JSON.encoder.encode(value) else {
      try? FileManager.default.removeItem(at: file)
      return
    }
    try? FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    // Écrit à côté puis remplace : une coupure ne laisse pas un demi-fichier.
    try? data.write(to: file, options: .atomic)
  }
}

/// Garde le jeton de session : le trousseau du téléphone, ou la mémoire dans un test.
public protocol Vault: Sendable {
  func read() -> String?
  func write(_ token: String?)
}

public final class MemoryVault: Vault, @unchecked Sendable {
  private let lock = NSLock()
  private var token: String?
  public init(_ token: String? = nil) { self.token = token }
  public func read() -> String? { lock.withLock { token } }
  public func write(_ token: String?) { lock.withLock { self.token = token } }
}

public enum Look: String, Codable, CaseIterable, Sendable {
  case system, light, dark, black
  public var name: String {
    switch self {
    case .system: "Automatique"
    case .light: "Clair"
    case .dark: "Sombre"
    case .black: "Noir"
    }
  }
}

public struct Settings: Codable, Hashable, Sendable {
  public var look = Look.system
  public var search = Search()
  public var list = false
  public init() {}
}

/// Tout ce que les écrans partagent : la personne, ses favoris, ses réglages.
@MainActor
@Observable
public final class Estate {
  public private(set) var me: Me?
  public private(set) var favorites: [Card]
  public private(set) var unread = 0
  public var settings: Settings { didSet { if settings != oldValue { settingsFile.write(settings) } } }
  public var places: [OwnPlace] { didSet { placesFile.write(places) } }

  public let api: EstateAPI
  public let guide: any Guide
  private let vault: any Vault
  private let meFile: Drawer<Me>
  private let favoritesFile: Drawer<[Card]>
  private let settingsFile: Drawer<Settings>
  private let placesFile: Drawer<[OwnPlace]>

  public init(base: URL, folder: URL, vault: any Vault, guide: any Guide, transport: any Transport = NetworkTransport()) {
    meFile = Drawer(folder.appendingPathComponent("me.json"))
    favoritesFile = Drawer(folder.appendingPathComponent("favorites.json"))
    settingsFile = Drawer(folder.appendingPathComponent("settings.json"))
    placesFile = Drawer(folder.appendingPathComponent("places.json"))
    self.vault = vault
    self.guide = guide
    let signedOut = Signal()
    api = EstateAPI(base: base, transport: transport, token: { vault.read() }, onSignedOut: { signedOut.fire() })
    me = vault.read() == nil ? nil : meFile.read()
    favorites = favoritesFile.read() ?? []
    settings = settingsFile.read() ?? Settings()
    places = placesFile.read() ?? []
    signedOut.set { [weak self] in Task { @MainActor in self?.forget() } }
  }

  public func enter(_ signed: SignedIn) async {
    vault.write(signed.token)
    me = signed.me
    meFile.write(signed.me)
    try? await syncFavorites()
    await countUnread()
  }

  public func update(_ person: Me) {
    me = person
    meFile.write(person)
  }

  /// Quitte le compte sur ce téléphone, même sans réseau.
  public func leave() async {
    try? await api.signOut()
    forget()
  }

  public func forget() {
    vault.write(nil)
    me = nil
    meFile.write(nil)
    unread = 0
    keep([])
  }

  public func countUnread() async {
    guard me != nil, let count = try? await api.unread() else { return }
    unread = count
  }

  // MARK: Les favoris, sur le téléphone d'abord : ils se lisent sans réseau

  public func isKept(_ id: String) -> Bool { favorites.contains { $0.id == id } }

  /// Change tout de suite, puis prévient le serveur. Rend la phrase d'un échec, et remet comme avant.
  public func toggle(_ card: Card) async -> String? {
    let before = favorites
    let kept = !isKept(card.id)
    keep(kept ? [card] + favorites : favorites.filter { $0.id != card.id })
    guard me != nil else { return nil }
    do {
      try await api.favorite(card.id, kept: kept)
      return nil
    } catch {
      keep(before)
      return sentence(for: error)
    }
  }

  /// Envoie ceux d'avant la connexion, puis prend la liste du compte.
  public func syncFavorites() async throws {
    guard me != nil else { return }
    let known = try await api.favorites()
    let onlyHere = favorites.filter { card in !known.contains { $0.id == card.id } }
    // Une annonce partie entre-temps est refusée : les autres passent quand même.
    for card in onlyHere { try? await api.favorite(card.id, kept: true) }
    keep(onlyHere.isEmpty ? known : try await api.favorites())
  }

  private func keep(_ next: [Card]) {
    favorites = next
    favoritesFile.write(next)
  }
}

/// Relie le transport, créé d'abord, à l'état, créé ensuite.
private final class Signal: @unchecked Sendable {
  private let lock = NSLock()
  private var action: (@Sendable () -> Void)?
  func set(_ action: @escaping @Sendable () -> Void) { lock.withLock { self.action = action } }
  func fire() { lock.withLock { action }?() }
}
