import EstateKit
import SwiftUI

/// Chercher : la carte d'abord, la liste d'un geste.
struct ExploreView: View {
  var model: ExploreModel
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @State private var filters = false
  @State private var handle = MapHandle()

  var body: some View {
    VStack(spacing: 0) {
      if router.drawing { drawingBar } else { searchBar }
      ZStack(alignment: .bottom) {
        if estate.settings.list && !router.drawing {
          Results(model: model, onFilters: { filters = true })
        } else {
          ResultsMap(model: model, handle: handle)
        }
        if !router.drawing {
          ActButton(estate.settings.list ? "Carte" : "Liste", icon: estate.settings.list ? .map1 : .rowVertical, wide: false) { estate.settings.list.toggle() }
            .padding(.bottom, !estate.settings.list && model.chosen != nil ? 128 : 16)
        }
      }
    }
    .background(Tint.ground)
    .sheet(isPresented: $filters) { FiltersView(model: model) }
    .task { if model.cards == nil { await model.refresh() } }
  }

  private var searchBar: some View {
    let search = model.search
    let somewhere = search.zone != nil || search.box != nil
    return VStack(spacing: 10) {
      HStack(spacing: 8) {
        HStack(spacing: 0) {
          Button {
            router.open(.whereTo)
          } label: {
            HStack(spacing: 10) {
              SaxIcon(search.zone == nil ? .searchNormal1 : .location, size: 22, filled: search.zone != nil)
                .foregroundStyle(search.zone == nil ? Tint.soft : Tint.olive)
              Text(search.zone?.label ?? (search.box != nil ? "Dans cette partie de la carte" : "Quartier, trajet ou numéro"))
                .style(search.zone == nil ? .body : .strong, somewhere ? .ink : .soft)
                .lineLimit(2).multilineTextAlignment(.leading)
              Spacer(minLength: 0)
            }
            .padding(.leading, 14).frame(minHeight: 52).contentShape(Rectangle())
          }
          .buttonStyle(Press())
          .accessibilityHint("Choisir où chercher")
          if somewhere {
            IconButton(.closeCircle, "Chercher partout", tint: .soft) {
              var wanted = search
              wanted.zone = nil
              wanted.box = nil
              Task { await model.change(wanted) }
            }
          }
        }
        .boxed(.surface, line: .field, corner: Corner.control)
        IconButton(.setting4, search.filters == 0 ? "Filtres" : "Filtres, \(search.filters) en place", back: .surface, line: true) { filters = true }
          .overlay(alignment: .topTrailing) {
            if search.filters > 0 {
              Text("\(search.filters)").style(.smallStrong, .ground).padding(.horizontal, 6).background(Tint.banco, in: Capsule()).offset(x: 4, y: -4).accessibilityHidden(true)
            }
          }
      }
      Deals(
        deal: Binding(
          get: { model.search.deal },
          set: { deal in
            var wanted = model.search
            wanted.deal = deal
            Task { await model.change(wanted) }
          }))
    }
    .padding(.horizontal, 16).padding(.vertical, 10)
  }

  private var drawingBar: some View {
    HStack(spacing: 12) {
      VStack(alignment: .leading, spacing: 2) {
        Text("Entourez votre zone").style(.head)
        Text("Un seul trait, avec le doigt.").style(.small, .soft)
      }
      Spacer(minLength: 0)
      ActButton("Annuler", act: .line, wide: false) { router.drawing = false }
    }
    .padding(.horizontal, 20).padding(.vertical, 12)
  }
}

// MARK: La liste

private struct Results: View {
  var model: ExploreModel
  var onFilters: () -> Void
  @Environment(Router.self) private var router

  private static let sorts = [("recent", "Récentes"), ("cheap", "Moins chères"), ("dear", "Plus chères")]

  var body: some View {
    ScrollViewReader { reader in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 16) {
          if let cards = model.cards {
            if cards.isEmpty { nothing } else { list(cards) }
          } else if let problem = model.problem {
            Notice(icon: .wifi, title: "La recherche n'aboutit pas", text: problem, action: "Réessayer") { Task { await model.refresh() } }
          } else {
            ForEach(0..<3, id: \.self) { _ in CardBone() }
          }
        }
        .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 88)
        .id("haut")
      }
      .refreshable { await model.refresh() }
      .onChange(of: model.search) { reader.scrollTo("haut", anchor: .top) }
    }
  }

  @ViewBuilder private func list(_ cards: [Card]) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(Words.plural(model.total ?? cards.count, "bien")).style(.head)
      ScrollView(.horizontal) {
        HStack(spacing: 18) {
          ForEach(Self.sorts, id: \.0) { key, name in
            let on = model.search.sort == key
            Button {
              var wanted = model.search
              wanted.sort = key
              Task { await model.change(wanted) }
            } label: {
              Text(name).style(on ? .smallStrong : .small, on ? .olive : .soft).frame(minHeight: 48)
            }
            .buttonStyle(Press())
            .accessibilityAddTraits(on ? .isSelected : [])
          }
        }
      }
      .scrollIndicators(.hidden)
    }
    if let problem = model.problem {
      Banner(problem, tone: .banco, icon: .wifi, action: "Réessayer") { Task { await model.refresh() } }
    }
    ForEach(cards) { card in
      ListingCard(card: card) { router.open(.listing(card.id)) }
        .onAppear { if card.id == cards.suffix(4).first?.id || card.id == cards.last?.id { Task { await model.loadMore() } } }
    }
    if model.more { CardBone() }
  }

  /// Rien trouvé : la suite dépend de ce qui serre le plus.
  @ViewBuilder private var nothing: some View {
    let search = model.search
    let filtered = search.filters > 0
    Notice(
      icon: .house2, title: search.zone != nil || search.box != nil ? "Rien dans cette zone" : "Rien pour ces critères",
      text: filtered
        ? "Vos filtres écartent toutes les annonces. Élargissez le prix ou la surface."
        : "Aucun bien n'y est publié pour l'instant. Essayez le quartier voisin.",
      action: filtered ? "Changer les filtres" : "Chercher ailleurs"
    ) { if filtered { onFilters() } else { router.open(.whereTo) } }
    if filtered { ActButton("Retirer les filtres", act: .bare) { Task { await model.change(search.cleared) } } }
  }
}

// MARK: La carte

private struct ResultsMap: View {
  var model: ExploreModel
  var handle: MapHandle
  @Environment(Notes.self) private var notes
  @Environment(Router.self) private var router
  @State private var moved = false
  @State private var me: EstateKit.Point?
  @State private var locator = Locator()

  var body: some View {
    ZStack {
      EstateMap(
        handle: handle, zoom: 11.8,
        marks: model.pins.map { Mark(id: $0.id, point: $0.point, label: Words.shortPrice($0.price), strong: $0.id == model.chosen?.id) },
        shapes: model.search.zone?.shapes ?? [], me: me,
        onMark: { id in if !router.drawing { Task { await model.choose(id) } } },
        onTap: { Task { await model.choose(nil) } },
        onMoved: { moved = true },
        onReady: follow
      )
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Carte, \(Words.plural(model.pins.count, "bien affiché", "biens affichés")). La liste montre les mêmes biens.")
      if router.drawing {
        Finger(handle: handle) { points in
          guard let points else { return notes.say("Faites le tour de la zone avec le doigt, sans le lever.") }
          Task {
            if let problem = await model.use(zone: { try await draw(points) }) { notes.say(problem) } else { router.drawing = false }
          }
        }
      } else {
        overlay
      }
    }
    // La vue suit une nouvelle recherche, jamais un simple rafraîchissement.
    .onChange(of: model.search.zone) { follow() }
  }

  @Environment(Estate.self) private var estate
  private func draw(_ points: [EstateKit.Point]) async throws -> EstateKit.Zone { try await estate.api.drawnZone(points) }

  private func follow() {
    moved = false
    guard let zone = model.search.zone else { return }
    let points = zone.shapes.flatMap(\.outline)
    if points.count > 1 { handle.show(points, bottom: 96) } else if let center = zone.center { handle.move(to: center, zoom: 14) }
  }

  private var overlay: some View {
    VStack(spacing: 8) {
      if moved {
        ActButton("Chercher ici", icon: .searchNormal1, act: .line, wide: false) {
          guard let box = handle.visible else { return }
          var wanted = model.search
          wanted.zone = nil
          wanted.box = box
          moved = false
          Task { await model.change(wanted) }
        }
        .transition(.opacity.combined(with: .move(edge: .top)))
      }
      status
      Spacer()
      HStack {
        Spacer()
        IconButton(.gps, "Ma position", back: .surface, line: true) { Task { await locate() } }
      }
      if let card = model.chosen {
        HStack(spacing: 0) {
          Button {
            router.open(.listing(card.id))
          } label: {
            ListingLine(card: card)
          }.buttonStyle(Press())
          Heart(card: card, plain: true).padding(.trailing, 6)
        }
        .boxed()
        .frame(maxWidth: 520)
        .transition(.opacity.combined(with: .move(edge: .bottom)))
      }
    }
    .padding(12)
    .animation(.easeOut(duration: 0.2), value: moved)
    .animation(.easeOut(duration: 0.2), value: model.chosen)
  }

  /// Ce que la carte montre, ou pourquoi elle ne montre rien.
  private var status: some View {
    let text: String =
      if let problem = model.problem { problem } else if let total = model.total, !model.busy {
        total == 0
          ? "Aucun bien ici. Élargissez la recherche."
          : model.pins.count < total ? "\(Words.plural(total, "bien")), les \(model.pins.count) plus récents sur la carte" : Words.plural(total, "bien")
      } else { "Recherche…" }
    return Button {
      if model.problem != nil { Task { await model.refresh() } }
    } label: {
      HStack(spacing: 8) {
        if model.problem != nil { SaxIcon(.refresh2, size: 20).foregroundStyle(Tint.banco) }
        Text(text).style(.smallStrong)
      }
      .padding(.horizontal, 12).padding(.vertical, 6).frame(minHeight: model.problem == nil ? 36 : 48)
      .boxed(corner: Corner.control)
    }
    .buttonStyle(.plain)
    .allowsHitTesting(model.problem != nil)
    .accessibilityHint(model.problem == nil ? "" : "Réessayer")
  }

  private func locate() async {
    switch await locator.find() {
    case .here(let point):
      me = point
      handle.move(to: point, zoom: 14.5)
    case .refused: notes.say("Sans la permission de position, choisissez un quartier dans la recherche.")
    case .unknown: notes.say("Position introuvable. Activez la localisation du téléphone.")
    }
  }
}

/// Le doigt trace, l'écran convertit. Rend nil si le trait est trop court.
private struct Finger: View {
  var handle: MapHandle
  var onDone: ([EstateKit.Point]?) -> Void
  @State private var line: [CGPoint] = []

  var body: some View {
    GeometryReader { place in
      let origin = place.frame(in: .global).origin
      let trace = Path { path in if line.count > 1 { path.addLines(line) } }
      ZStack {
        Color.clear
        trace.fill(Tint.olive).opacity(0.16)
        trace.stroke(Tint.olive, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
      }
      .contentShape(Rectangle())
      .gesture(
        DragGesture(minimumDistance: 2)
          .onChanged { touch in
            guard let last = line.last else { return line = [touch.startLocation, touch.location] }
            if hypot(touch.location.x - last.x, touch.location.y - last.y) > 6 { line.append(touch.location) }
          }
          .onEnded { _ in
            let points = thin(line, most: 300).compactMap { handle.under(CGPoint(x: $0.x + origin.x, y: $0.y + origin.y)) }
            onDone(points.count >= 8 ? points : nil)
            if points.count < 8 { line = [] }
          })
    }
    .accessibilityElement()
    .accessibilityLabel("Zone de dessin. Sans dessiner, vous pouvez choisir un quartier ou un temps de trajet.")
  }
}

/// Les favoris. Ils se lisent sans réseau.
struct KeptView: View {
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @State private var problem: String?

  var body: some View {
    VStack(spacing: 0) {
      Bar("Favoris")
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 16) {
          if estate.favorites.isEmpty {
            Notice(icon: .heart, title: "Aucun bien gardé", text: "Touchez le cœur d'une annonce pour la retrouver ici, même sans réseau.", action: "Chercher un bien") {
              router.place = .explore
            }
          } else {
            if let problem { Banner("\(problem) Voici vos favoris tels que vous les avez vus.", tone: .banco, icon: .wifi) }
            if estate.me == nil {
              Banner("Ces favoris ne sont que sur ce téléphone.", action: "Me connecter pour les garder") { router.signingIn = true }
            }
            ForEach(estate.favorites) { card in
              ListingCard(card: card) { router.open(.listing(card.id)) }
                .overlay(alignment: .topLeading) { if card.status != "published" { Tag(Words.status(card.status), tone: .banco).padding(12) } }
            }
          }
        }
        .padding(16)
      }
      .refreshable { await sync() }
    }
    .background(Tint.ground)
    .task { await sync() }
  }

  private func sync() async {
    do {
      try await estate.syncFavorites()
      problem = nil
    } catch { problem = sentence(for: error) }
  }
}
