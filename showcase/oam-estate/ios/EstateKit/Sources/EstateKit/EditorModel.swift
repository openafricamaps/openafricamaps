import Foundation
import Observation

/// Les étapes, dans l'ordre où l'on décrit un bien à quelqu'un.
public enum Step: Int, CaseIterable, Sendable {
  case kind, place, details, price, photos, words, review

  public var title: String {
    switch self {
    case .kind: "Quel bien ?"
    case .place: "Où est-il ?"
    case .details: "Comment est-il ?"
    case .price: "À quel prix ?"
    case .photos: "Les photos"
    case .words: "Avec vos mots"
    case .review: "Tout est bon ?"
    }
  }

  public var fields: Set<String> {
    switch self {
    case .kind: ["deal", "kind"]
    case .place: ["spot", "hint"]
    case .details: ["surface", "rooms", "bedrooms", "bathrooms", "floor", "features", "papers"]
    case .price: ["price", "advanceMonths", "depositMonths", "feeMonths"]
    case .photos: ["photos"]
    case .words: ["title", "description"]
    case .review: []
    }
  }
}

/// Une annonce en train de s'écrire. Chaque étape s'enregistre : on peut s'arrêter et reprendre demain.
@MainActor
@Observable
public final class EditorModel {
  public static let mostPhotos = 12

  public private(set) var listing: Listing?
  public var draft = Draft()
  public private(set) var step = Step.kind
  public private(set) var problem: String?
  public private(set) var fields: [String: String] = [:]
  public private(set) var busy = false
  /// Les photos en route.
  public private(set) var sending = 0
  public private(set) var described: Described?
  public private(set) var done = false

  private let estate: Estate

  public init(_ estate: Estate) { self.estate = estate }

  /// Vrai si l'annonce est en ligne : la modifier peut la renvoyer en relecture.
  public var isOnline: Bool { ["published", "paused", "expired"].contains(listing?.card.status) }
  public var missing: [String] { listing?.mine?.missing ?? [] }
  public var canContinue: Bool {
    guard !busy, sending == 0 else { return false }
    switch step {
    case .place: return draft.spot != nil
    case .review: return missing.isEmpty
    default: return true
    }
  }

  public func load(_ id: String) async { await act { try await self.take(self.estate.api.listing(id)) } }

  public func go(_ to: Step) {
    fields = [:]
    problem = nil
    step = to
    if to == .words && draft.title.isEmpty { draft.title = draft.suggestedTitle(locality: described?.locality ?? listing?.card.locality) }
  }

  /// Le point sous l'épingle. Le nom du quartier rassure : on a visé le bon endroit.
  public func choose(spot: Point) async {
    draft.spot = spot
    let found = await estate.guide.describe(spot)
    // La carte a pu bouger pendant la réponse.
    if draft.spot == spot { described = found }
  }

  /// Enregistre, puis passe à la suite, ou envoie en relecture à la dernière étape.
  public func next() async {
    await act {
      try await self.save()
      guard self.step == .review else { return self.go(Step(rawValue: self.step.rawValue + 1)!) }
      if !self.isOnline && self.listing?.card.status != "pending" { self.listing = try await self.estate.api.act(self.listing!.id, "submit") }
      self.done = true
    }
  }

  public func addPhotos(_ photos: [Data]) async {
    guard let id = listing?.id else { return }
    sending += photos.count
    for photo in photos {
      do {
        listing = try await estate.api.addPhoto(id, jpeg: photo)
      } catch {
        problem = sentence(for: error)
      }
      sending -= 1
    }
  }

  public func makeFirst(_ photo: String) async {
    guard let known = listing else { return }
    await act { self.listing = try await self.estate.api.sortPhotos(known.id, [photo] + known.photos.map(\.id).filter { $0 != photo }) }
  }

  public func remove(_ photo: String) async {
    guard let known = listing else { return }
    await act { self.listing = try await self.estate.api.removePhoto(known.id, photo) }
  }

  private func take(_ found: Listing) {
    listing = found
    draft = Draft(found)
  }

  private func save() async throws {
    var clean = draft
    clean.title = clean.title.trimmingCharacters(in: .whitespacesAndNewlines)
    clean.description = clean.description.trimmingCharacters(in: .whitespacesAndNewlines)
    clean.hint = clean.hint.trimmingCharacters(in: .whitespacesAndNewlines)
    if let known = listing {
      if clean != Draft(known) { take(try await estate.api.edit(known.id, clean)) }
    } else {
      take(try await estate.api.create(clean))
    }
  }

  private func act(_ work: () async throws -> Void) async {
    guard !busy else { return }
    busy = true
    fields = [:]
    problem = nil
    do {
      try await work()
    } catch let refused as Refused where !refused.fields.isEmpty {
      // On revient à la première étape qui a un défaut.
      if let faulty = Step.allCases.first(where: { !$0.fields.isDisjoint(with: refused.fields.keys) }) { step = faulty }
      fields = refused.fields
    } catch {
      problem = sentence(for: error)
    }
    busy = false
  }
}
