import EstateKit
import SwiftUI

/// Les réglages, et combien de biens il resterait : on le sait avant de valider.
struct FiltersView: View {
  var model: ExploreModel
  @Environment(\.dismiss) private var dismiss
  @State private var draft: Search
  @State private var found: Int?

  init(model: ExploreModel) {
    self.model = model
    _draft = State(initialValue: model.search)
  }

  var body: some View {
    let rent = draft.deal == "rent"
    let lived = draft.kinds.isEmpty || draft.kinds != ["land"]
    VStack(spacing: 0) {
      HStack {
        Text("Filtres").style(.title).accessibilityAddTraits(.isHeader)
        Spacer()
        if draft.filters > 0 { ActButton("Tout retirer", act: .bare, wide: false) { draft = draft.cleared } }
      }
      .padding(.horizontal, 20).padding(.top, 14).frame(minHeight: 60)
      ScrollView {
        VStack(alignment: .leading, spacing: 26) {
          Part("Type de bien") {
            Flow { ForEach(Words.kinds) { kind in Choice(kind.name, draft.kinds.contains(kind.key), icon: kind.sax) { draft.kinds.flip(kind.key) } } }
          }
          Part(rent ? "Loyer par mois" : "Prix") {
            HStack(spacing: 10) {
              NumberField("Au moins", value: $draft.priceMin, unit: "F")
              NumberField("Au plus", value: $draft.priceMax, unit: "F")
            }
          }
          Part("Surface") {
            HStack(spacing: 10) {
              NumberField("Au moins", value: $draft.surfaceMin, unit: "m²", most: 7)
              NumberField("Au plus", value: $draft.surfaceMax, unit: "m²", most: 7)
            }
          }
          if lived {
            Part("Pièces") {
              Flow {
                Choice("Toutes", draft.rooms == nil) { draft.rooms = nil }
                ForEach(2..<6, id: \.self) { rooms in Choice("\(rooms) et plus", draft.rooms == rooms) { draft.rooms = rooms } }
              }
            }
          }
          Part("Qui publie") {
            Flow {
              Choice("Tout le monde", draft.owners == nil) { draft.owners = nil }
              Choice("Sans agence", draft.owners == "person") { draft.owners = "person" }
              Choice("Une agence", draft.owners == "agency") { draft.owners = "agency" }
            }
          }
          if rent && lived { Check("Meublé", isOn: $draft.furnished) }
          if !rent { Check("Avec titre foncier", detail: "Le papier le plus sûr. Demandez toujours à le voir.", isOn: $draft.titled) }
          Part("Équipement", detail: "Le bien doit avoir tout ce que vous cochez.") {
            Flow { ForEach(Words.features) { feature in Choice(feature.name, draft.features.contains(feature.key), icon: feature.sax) { draft.features.flip(feature.key) } } }
          }
        }
        .padding(20)
      }
      .scrollDismissesKeyboard(.interactively)
      Rule()
      ActButton(found.map { $0 == 0 ? "Aucun bien, voir quand même" : "Voir \(Words.plural($0, "bien"))" } ?? "Voir les biens") {
        let wanted = draft
        dismiss()
        Task { await model.change(wanted) }
      }
      .padding(.horizontal, 20).padding(.vertical, 12)
    }
    .background(Tint.ground)
    .presentationDragIndicator(.visible)
    .task(id: draft) {
      found = nil
      try? await Task.sleep(for: .milliseconds(350))
      guard !Task.isCancelled else { return }
      let count = await model.count(draft)
      if !Task.isCancelled { found = count }
    }
  }
}

extension Set where Element == String {
  fileprivate mutating func flip(_ key: String) { if remove(key) == nil { insert(key) } }
}

/// Où chercher : un quartier, un numéro de plaque, un temps de trajet ou une zone à dessiner.
struct WhereView: View {
  var model: ExploreModel
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @State private var typed = ""
  @State private var hits: [LocalityHit]?
  @State private var numbered: Card?
  @State private var problem: String?
  @State private var busy: String?
  @State private var all = false

  var body: some View {
    VStack(spacing: 0) {
      Bar("Où cherchez-vous ?", onBack: router.back)
      ScrollView {
        VStack(alignment: .leading, spacing: 24) {
          VStack(alignment: .leading, spacing: 10) {
            Field("Quartier ou numéro d'annonce", text: $typed, most: 80).submitLabel(.search).autocorrectionDisabled()
            if let problem { Banner(problem, tone: .stop, icon: .warning2) }
            if let numbered {
              Button {
                router.open(.listing(numbered.id))
              } label: {
                ListingLine(card: numbered).boxed()
              }.buttonStyle(Press())
            }
            if let hits { localities(hits) } else if problem == nil { ForEach(0..<4, id: \.self) { _ in Bone(height: 52) } }
          }
          Travel(busy: busy == "travel") { place, minutes, mode in
            go("travel") { try await estate.api.travelZone(from: place.point, name: place.name, minutes: minutes, mode: mode) }
          }
          Part("Dessiner la zone", detail: "Entourez au doigt les rues qui vous plaisent.") {
            ActButton("Dessiner sur la carte", icon: .brush2, act: .line) {
              router.drawing = true
              router.back()
            }
          }
        }
        .padding(.horizontal, 20).padding(.top, 4).padding(.bottom, 32)
      }
      .scrollDismissesKeyboard(.interactively)
    }
    .background(Tint.ground)
    .task(id: typed) { await look() }
  }

  @ViewBuilder private func localities(_ found: [LocalityHit]) -> some View {
    if found.isEmpty {
      if numbered == nil {
        Text(typed.isEmpty ? "Aucun quartier n'a d'annonce pour l'instant." : "Aucun quartier de ce nom n'a d'annonce. Vérifiez l'écriture, ou cherchez autour d'un lieu plus bas.")
          .style(.body, .soft)
      }
    } else {
      // Six quartiers d'abord : les autres façons de chercher restent visibles.
      let shown = typed.isEmpty && !all ? Array(found.prefix(6)) : found
      VStack(spacing: 0) {
        ForEach(shown) { hit in
          if hit.id != shown.first?.id { Rule() }
          Button {
            go(hit.id) { try await estate.api.locality(hit.id) }
          } label: {
            HStack(spacing: 12) {
              SaxIcon(.location, size: 22).foregroundStyle(Tint.soft)
              VStack(alignment: .leading, spacing: 0) {
                Text(hit.name).style(.strong)
                Text(hit.area).style(.small, .soft)
              }
              Spacer(minLength: 0)
              if busy == hit.id { Dots(tint: .soft) } else { Text(Words.plural(hit.count, "bien")).style(.small, .soft) }
            }
            .padding(.horizontal, 14).padding(.vertical, 8).frame(minHeight: 56).contentShape(Rectangle())
          }
          .buttonStyle(Press())
        }
        if shown.count < found.count {
          Rule()
          ActButton("Voir les \(found.count) quartiers", act: .bare) { all = true }
        }
      }
      .boxed()
    }
  }

  private func look() async {
    if !typed.isEmpty { try? await Task.sleep(for: .milliseconds(280)) }
    guard !Task.isCancelled else { return }
    do {
      let card: Card? = if let number = Words.listingNumber(typed) { try await estate.api.numbered(number) } else { nil }
      let found = try await estate.api.localities(typed.trimmingCharacters(in: .whitespaces), deal: model.search.deal)
      guard !Task.isCancelled else { return }
      numbered = card
      hits = found
      problem = nil
    } catch {
      if !Task.isCancelled { problem = sentence(for: error) }
    }
  }

  private func go(_ key: String, _ ask: @escaping () async throws -> EstateKit.Zone) {
    guard busy == nil else { return }
    busy = key
    Task {
      problem = await model.use(zone: ask)
      busy = nil
      if problem == nil { router.back() }
    }
  }
}

/// « À vingt minutes de moto de mon travail » : la vraie question de beaucoup de gens.
private struct Travel: View {
  var busy: Bool
  var onSearch: (OwnPlace, Int, String) -> Void
  @Environment(Estate.self) private var estate
  @State private var place: OwnPlace?
  @State private var minutes = 20
  @State private var mode = "motorcycle"
  @State private var problem: String?
  @State private var locator = Locator()

  var body: some View {
    Part("À quelques minutes d'un lieu", detail: "Le travail, l'école, la famille.") {
      Flow {
        ForEach(estate.places) { own in Choice(own.name, place == own) { place = own } }
        Choice("Ma position", place?.name == "ma position", icon: .gps) { Task { await locate() } }
      }
      PlaceField(title: "Un autre lieu") { found in
        place = found
        // Gardé sur le téléphone : la fiche d'un bien s'en sert pour dire le trajet.
        estate.places = Array(([found] + estate.places.filter { $0.name != found.name }).prefix(4))
      }
      if let problem { Text(problem).style(.small, .stop) }
      Flow {
        Choice("À moto", mode == "motorcycle") { mode = "motorcycle" }
        Choice("En voiture", mode == "driving", icon: .car) { mode = "driving" }
      }
      Flow { ForEach([10, 20, 30, 45], id: \.self) { choice in Choice("\(choice) min", minutes == choice) { minutes = choice } } }
      ActButton(place.map { "À \(minutes) min de \($0.name)" } ?? "Choisissez d'abord un lieu", busy: busy) { if let place { onSearch(place, minutes, mode) } }
        .disabled(place == nil)
    }
    .onAppear { if place == nil { place = estate.places.first } }
  }

  private func locate() async {
    if case .here(let point) = await locator.find() {
      problem = nil
      place = OwnPlace(name: "ma position", point: point)
    } else {
      problem = "Position introuvable. Cherchez plutôt le lieu par son nom."
    }
  }
}
