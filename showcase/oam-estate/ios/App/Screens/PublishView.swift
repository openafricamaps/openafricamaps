import EstateKit
import PhotosUI
import SwiftUI

/// Mes annonces, celles qui attendent quelque chose de moi en premier.
struct MineView: View {
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @State private var cards: [Card]?
  @State private var problem: String?
  @State private var managed: Card?

  var body: some View {
    VStack(spacing: 0) {
      Bar(estate.me == nil ? "Publier" : "Mes annonces")
      ScrollView {
        LazyVStack(spacing: 14) {
          if estate.me == nil {
            Notice(icon: .house2, title: "Louez ou vendez votre bien", text: "C'est gratuit. Votre numéro suffit pour commencer.", action: "Me connecter") {
              router.signingIn = true
            }
          } else if let cards {
            if cards.isEmpty {
              Notice(icon: .house2, title: "Rien de publié", text: "Un appartement, une boutique, un terrain : comptez cinq minutes et quelques photos.", action: "Publier un bien")
              { router.open(.editor(nil)) }
            } else {
              ActButton("Publier un bien", icon: .add) { router.open(.editor(nil)) }
              if let problem { Banner(problem, tone: .banco, icon: .wifi) }
              ForEach(cards, content: line)
            }
          } else if let problem {
            Notice(icon: .wifi, title: "Vos annonces n'arrivent pas", text: problem, action: "Réessayer") { Task { await load() } }
          } else {
            ForEach(0..<2, id: \.self) { _ in CardBone() }
          }
        }
        .padding(16)
      }
      .refreshable { await load() }
    }
    .background(Tint.ground)
    // Revenir d'une annonce relit la liste.
    .task(id: "\(estate.me?.id ?? "")\(router.paths[.mine]?.count ?? 0)") { await load() }
    .sheet(item: $managed, onDismiss: { Task { await load() } }) { ManageView(id: $0.id, number: $0.number) }
  }

  private func line(_ card: Card) -> some View {
    let draft = card.status == "draft"
    return VStack(spacing: 0) {
      Button {
        router.open(draft || card.status == "rejected" ? .editor(card.id) : .listing(card.id))
      } label: {
        ListingLine(card: card)
      }.buttonStyle(Press())
      Rule()
      HStack(spacing: 10) {
        StatusTag(status: card.status)
        Text("n° \(card.number)").style(.small, .soft)
        Spacer(minLength: 0)
        ActButton(draft ? "Reprendre" : "Gérer", act: .bare, wide: false) { if draft { router.open(.editor(card.id)) } else { managed = card } }
      }
      .padding(.leading, 14).padding(.trailing, 4)
    }
    .boxed()
  }

  private func load() async {
    guard estate.me != nil else { return cards = nil }
    func rank(_ card: Card) -> Int { ["rejected", "draft", "expired"].contains(card.status) ? 0 : card.status == "closed" ? 2 : 1 }
    do {
      let found = try await estate.api.mine()
      // Le tri de Swift ne garde pas l'ordre du serveur : on l'ajoute.
      cards = found.enumerated().sorted { (rank($0.element), $0.offset) < (rank($1.element), $1.offset) }.map(\.element)
      problem = nil
    } catch { if !Task.isCancelled { problem = sentence(for: error) } }
  }
}

private struct StatusTag: View {
  var status: String
  var body: some View {
    Tag(Words.status(status), tone: status == "published" ? .olive : ["rejected", "suspended", "expired"].contains(status) ? .banco : .plain)
  }
}

/// Ce qu'une annonce a donné, et ce qu'on peut en faire.
private struct ManageView: View {
  var id: String
  var number: Int
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var listing: Listing?
  @State private var problem: String?
  @State private var busy: String?
  @State private var deleting = false

  var body: some View {
    Leaf("Annonce n° \(number)") {
      if let problem { Banner(problem, tone: .stop, icon: .warning2) }
      if deleting {
        remove
      } else if let listing, let mine = listing.mine {
        manage(listing, mine)
      } else if problem == nil {
        ForEach(0..<3, id: \.self) { _ in Bone(height: 52) }
      }
    }
    .task { do { listing = try await estate.api.listing(id) } catch { problem = sentence(for: error) } }
  }

  @ViewBuilder private var remove: some View {
    Text("L'annonce, ses photos et ses échanges disparaissent. On ne peut pas revenir en arrière. Si le bien est pris, dites plutôt qu'il est conclu.").style(.body, .soft)
    ActButton("Supprimer pour toujours", icon: .trash, act: .stop, busy: busy == "delete") {
      Task {
        busy = "delete"
        do {
          try await estate.api.delete(id)
          dismiss()
        } catch { problem = sentence(for: error) }
        busy = nil
      }
    }
    ActButton("Garder l'annonce", act: .line) { deleting = false }
  }

  @ViewBuilder private func manage(_ listing: Listing, _ mine: Mine) -> some View {
    let status = listing.card.status
    HStack(spacing: 10) {
      StatusTag(status: status)
      if status == "published", let end = mine.expiresAt { Text("jusqu'au \(Words.day(end))").style(.small, .soft) }
    }
    if !mine.reviewNote.isEmpty { Banner("La relecture demande : \(mine.reviewNote)", tone: .banco, icon: .edit2) }
    if status != "pending" {
      HStack {
        ForEach([("lectures", mine.views), ("appels", mine.calls), ("favoris", mine.favorites)], id: \.0) { name, count in
          VStack(alignment: .leading, spacing: 0) {
            Text("\(count)").style(.screen)
            Text(name).style(.small, .soft)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .accessibilityElement(children: .combine)
        }
      }
    }
    if status == "published" || status == "expired" {
      let expired = status == "expired"
      ActButton(expired ? "Remettre en ligne" : "Prolonger", icon: .refresh2, act: expired ? .main : .line, busy: busy == "renew") { act("renew") }
    }
    if status == "published" { ActButton("Mettre en pause", icon: .pause, act: .line, busy: busy == "pause") { act("pause") } }
    if status == "paused" { ActButton("Remettre en ligne", icon: .play, busy: busy == "resume") { act("resume") } }
    if ["published", "paused", "expired"].contains(status) {
      ActButton(listing.card.deal == "rent" ? "Le bien est loué" : "Le bien est vendu", icon: .tickCircle, act: .line, busy: busy == "close") { act("close") }
    }
    if status != "closed" { ActButton("Modifier", icon: .edit2, act: .line) { leave(.editor(id)) } }
    ActButton("Voir la fiche", icon: .eye, act: .line) { leave(.listing(id)) }
    ActButton("Supprimer", act: .bare) { deleting = true }
  }

  private func leave(_ route: Route) {
    dismiss()
    router.open(route)
  }

  private func act(_ action: String) {
    guard busy == nil else { return }
    busy = action
    Task {
      do {
        listing = try await estate.api.act(id, action)
        problem = nil
      } catch { problem = sentence(for: error) }
      busy = nil
    }
  }
}

// MARK: Écrire une annonce

/// Publier, une question par écran.
struct EditorView: View {
  var id: String?
  @State private var model: EditorModel
  @Environment(Notes.self) private var notes
  @Environment(Router.self) private var router

  init(estate: Estate, id: String?) {
    self.id = id
    _model = State(initialValue: EditorModel(estate))
  }

  var body: some View {
    VStack(spacing: 0) {
      Bar(id == nil && model.listing == nil ? "Publier un bien" : "Annonce n° \(model.listing.map { "\($0.card.number)" } ?? "")", onBack: back) {
        if model.listing != nil { ActButton("Finir plus tard", act: .bare, wide: false, action: router.back) }
      }
      if id != nil && model.listing == nil {
        if let problem = model.problem {
          Notice(icon: .wifi, title: "L'annonce n'arrive pas", text: problem, action: "Revenir", onAction: router.back)
        } else {
          VStack(spacing: 14) { ForEach(0..<4, id: \.self) { _ in Bone(height: 64) } }.padding(20)
        }
        Spacer(minLength: 0)
      } else {
        form
      }
    }
    .background(Tint.ground)
    .task { if let id, model.listing == nil { await model.load(id) } }
    .onChange(of: model.done) {
      router.back()
      notes.say(model.listing?.card.status == "pending" ? "Annonce envoyée. Nous la relisons." : "C'est enregistré.")
    }
  }

  private var form: some View {
    let last = model.step == .review
    let finished = model.isOnline || model.listing?.card.status == "pending"
    return VStack(spacing: 0) {
      progress
      ScrollView {
        VStack(alignment: .leading, spacing: 22) {
          Text(model.step.title).style(.screen).accessibilityAddTraits(.isHeader)
          if let problem = model.problem { Banner(problem, tone: .stop, icon: .warning2) }
          switch model.step {
          case .kind: KindStep(model: model)
          case .place: PlaceStep(model: model)
          case .details: DetailsStep(model: model)
          case .price: PriceStep(model: model)
          case .photos: PhotosStep(model: model)
          case .words: WordsStep(model: model)
          case .review: ReviewStep(model: model)
          }
        }
        .padding(20)
        .id(model.step)
        .transition(.opacity)
      }
      .scrollDismissesKeyboard(.interactively)
      .animation(.easeOut(duration: 0.2), value: model.step)
      ActButton(!last ? "Continuer" : finished ? "Terminer" : "Envoyer en relecture", busy: model.busy) { Task { await model.next() } }
        .disabled(!model.canContinue && !model.busy)
        .padding(.horizontal, 20).padding(.vertical, 10)
    }
  }

  private func back() {
    if let before = Step(rawValue: model.step.rawValue - 1) { model.go(before) } else { router.back() }
  }

  private var progress: some View {
    GeometryReader { place in
      Capsule().fill(Tint.sunk)
      Capsule().fill(Tint.olive).frame(width: place.size.width * CGFloat(model.step.rawValue + 1) / CGFloat(Step.allCases.count))
        .animation(.easeOut(duration: 0.25), value: model.step)
    }
    .frame(height: 4).padding(.horizontal, 20)
    .accessibilityElement()
    .accessibilityLabel("Étape \(model.step.rawValue + 1) sur \(Step.allCases.count)")
  }
}

private struct KindStep: View {
  @Bindable var model: EditorModel

  var body: some View {
    Deals(deal: Binding(get: { model.draft.deal }, set: { model.draft.choose(deal: $0) }), rent: "À louer", sale: "À vendre")
    VStack(spacing: 8) {
      ForEach(Words.kinds) { kind in Choice(kind.name, model.draft.kind == kind.key, icon: kind.sax, wide: true) { model.draft.choose(kind: kind.key) } }
    }
    Text("Publier est gratuit. Une personne relit chaque annonce avant qu'elle paraisse.").style(.body, .soft)
  }
}

/// La carte bouge sous une épingle fixe : plus sûr qu'un doigt qui cache l'endroit.
private struct PlaceStep: View {
  @Bindable var model: EditorModel
  @State private var handle = MapHandle()
  @State private var locator = Locator()
  @State private var start: EstateKit.Point?
  @State private var touched = false
  @State private var problem: String?

  init(model: EditorModel) {
    self.model = model
    _start = State(initialValue: model.draft.spot)
  }

  var body: some View {
    PlaceField(title: "Un lieu tout près") { place in
      touched = true
      handle.move(to: place.point, zoom: 16.5)
    }
    EstateMap(handle: handle, center: start ?? bamako, zoom: start == nil ? 12 : 17, onMoved: { touched = true })
      .frame(height: 300)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Carte. Déplacez-la pour mettre l'épingle sur le bien.")
      .overlay {
        // La pointe de l'épingle est au centre de la carte.
        SaxIcon(.location, size: 46, filled: true).foregroundStyle(Tint.banco).padding(.bottom, 44).allowsHitTesting(false)
      }
      .overlay(alignment: .bottomTrailing) { IconButton(.gps, "Ma position", back: .surface, line: true) { Task { await locate() } }.padding(12) }
      .boxed()
      .task { await follow() }
    if let problem { Banner(problem, tone: .banco) }
    Text(model.draft.spot == nil ? "Déplacez la carte jusqu'à l'entrée du bien." : model.described?.address ?? "Épingle posée.").style(.strong)
    if let error = model.fields["spot"] { Text(error).style(.small, .stop) }
    Check("Montrer l'endroit exact", detail: model.draft.exact ? "Tout le monde verra le point." : "Les gens verront un cercle, pas votre porte.", isOn: $model.draft.exact)
    Field("Un repère, si vous voulez", text: $model.draft.hint, hint: "Par exemple : derrière la mosquée, portail bleu.", error: model.fields["hint"], most: 200)
  }

  /// Le SDK dit que la carte bouge, pas qu'elle s'arrête : on attend que son centre ne change plus.
  private func follow() async {
    var before: EstateKit.Point?
    while !Task.isCancelled {
      try? await Task.sleep(for: .milliseconds(300))
      let now = handle.center
      if touched, let now, now == before, now != model.draft.spot { await model.choose(spot: now) }
      before = now
    }
  }

  private func locate() async {
    switch await locator.find() {
    case .here(let point):
      problem = nil
      touched = true
      handle.move(to: point, zoom: 17)
    case .refused: problem = "Sans la permission de position, cherchez un lieu proche puis déplacez la carte."
    case .unknown: problem = "Position introuvable. Cherchez un lieu proche puis déplacez la carte."
    }
  }
}

private struct DetailsStep: View {
  @Bindable var model: EditorModel

  var body: some View {
    let land = model.draft.kind == "land"
    let lived = model.draft.kind == "apartment" || model.draft.kind == "house"
    NumberField(land ? "Surface du terrain" : "Surface, si vous la connaissez", value: $model.draft.surface, unit: "m²", error: model.fields["surface"], most: 8)
    if !land {
      VStack(spacing: 0) {
        Counter("Pièces", value: $model.draft.rooms, range: 1...60, error: model.fields["rooms"])
        if lived {
          Rule()
          Counter("Chambres", value: $model.draft.bedrooms, error: model.fields["bedrooms"])
        }
        Rule()
        Counter("Salles d'eau", value: $model.draft.bathrooms, error: model.fields["bathrooms"])
        Rule()
        Counter("Étage", value: $model.draft.floor, range: 0...60, error: model.fields["floor"]) { $0 == 0 ? "Rez-de-ch." : "\($0)" }
        if lived && model.draft.deal == "rent" {
          Rule()
          Check("Meublé", isOn: $model.draft.furnished)
        }
      }
    }
    if model.draft.deal == "sale" {
      Part("Les papiers", detail: "Dites la vérité : les acheteurs demanderont à les voir.") {
        ForEach(Words.papers) { paper in Choice(paper.name, model.draft.papers == paper.key, wide: true) { model.draft.papers = paper.key } }
        if let error = model.fields["papers"] { Text(error).style(.small, .stop) }
      }
    }
    Part(land ? "Ce qui arrive au terrain" : "L'équipement") {
      Flow {
        ForEach(Words.features(of: model.draft.kind)) { feature in
          let on = model.draft.features.contains(feature.key)
          Choice(feature.name, on, icon: feature.sax) { if on { model.draft.features.removeAll { $0 == feature.key } } else { model.draft.features.append(feature.key) } }
        }
      }
    }
  }
}

private struct PriceStep: View {
  @Bindable var model: EditorModel

  var body: some View {
    let draft = model.draft
    let rent = draft.deal == "rent"
    NumberField(rent ? "Loyer par mois" : "Prix de vente", value: $model.draft.price, unit: "F CFA", error: model.fields["price"], most: 12)
    if rent {
      Part("À verser à l'entrée", detail: "Une annonce claire évite les visites pour rien.") {
        VStack(spacing: 0) {
          Counter("Avance", value: $model.draft.advanceMonths, range: 0...24, error: model.fields["advanceMonths"]) { "\($0) mois" }
          Rule()
          Counter("Caution", value: $model.draft.depositMonths, range: 0...24, error: model.fields["depositMonths"]) { "\($0) mois" }
          Rule()
          Counter("Frais d'agence", value: $model.draft.feeMonths, range: 0...6, error: model.fields["feeMonths"]) { "\($0) mois" }
        }
      }
      let months = [draft.advanceMonths, draft.depositMonths, draft.feeMonths].compactMap { $0 }.reduce(0, +)
      if let price = draft.price, months > 0 {
        VStack(alignment: .leading, spacing: 0) {
          Text("Le locataire réunira").style(.body, .soft)
          Text(Words.francs(price * months)).style(.screen)
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).boxed()
      }
    } else if draft.kind == "land", let price = draft.price, let surface = draft.surface, surface > 0 {
      Text("Soit \(Words.francs(price / surface)) le m².").style(.body, .soft)
    }
    Check(
      "Montrer mon téléphone", detail: draft.showPhone ? "Seulement aux personnes connectées qui le demandent." : "On ne pourra que vous écrire ici.", isOn: $model.draft.showPhone)
  }
}

private struct PhotosStep: View {
  var model: EditorModel
  @State private var chosen: [PhotosPickerItem] = []
  @State private var taking = false
  @State private var problem: String?

  var body: some View {
    let photos = model.listing?.photos ?? []
    let room = EditorModel.mostPhotos - photos.count - model.sending
    Text("Des photos prises de jour donnent bien plus d'appels. La première sert de couverture.").style(.body, .soft)
    if let error = problem ?? model.fields["photos"] { Text(error).style(.body, .stop) }
    if room > 0 {
      HStack(spacing: 10) {
        PhotosPicker(selection: $chosen, maxSelectionCount: room, matching: .images) {
          HStack(spacing: 10) {
            SaxIcon(.galleryAdd, size: 22).foregroundStyle(Tint.oliveInk)
            Text("Choisir").style(.strong, .oliveInk)
          }
          .frame(maxWidth: .infinity, minHeight: 52)
          .background(Tint.olive, in: RoundedRectangle(cornerRadius: Corner.control))
        }
        if Camera.exists { ActButton("Photographier", icon: .camera, act: .line) { taking = true } }
      }
      .onChange(of: chosen) { _, items in
        guard !items.isEmpty else { return }
        chosen = []
        Task { await send(items) }
      }
      .fullScreenCover(isPresented: $taking) {
        Camera { photo in
          taking = false
          if let photo, let ready = shrink(photo) { Task { await model.addPhotos([ready]) } }
        }
        .ignoresSafeArea()
      }
    }
    if model.sending > 0 { Banner("Envoi de \(Words.plural(model.sending, "photo")). Restez sur cet écran.", tone: .olive, icon: .export1) }
    ForEach(Array(photos.enumerated()), id: \.element.id) { index, photo in
      VStack(spacing: 0) {
        Shot(path: photo.small).aspectRatio(16 / 9, contentMode: .fit).accessibilityLabel("Photo \(index + 1)")
        HStack {
          if index == 0 {
            Tag("Couverture", tone: .olive)
          } else {
            ActButton("En faire la couverture", act: .bare, wide: false) { Task { await model.makeFirst(photo.id) } }.disabled(model.busy)
          }
          Spacer(minLength: 0)
          IconButton(.trash, "Retirer la photo \(index + 1)", tint: .soft) { Task { await model.remove(photo.id) } }
        }
        .padding(.leading, 12).padding(.trailing, 4).frame(minHeight: 52)
      }
      .boxed()
    }
  }

  private func send(_ items: [PhotosPickerItem]) async {
    var ready: [Data] = []
    for item in items { if let data = try? await item.loadTransferable(type: Data.self), let small = shrink(data) { ready.append(small) } }
    problem = ready.count < items.count ? "\(Words.plural(items.count - ready.count, "photo illisible", "photos illisibles")). Essayez-en d'autres." : nil
    await model.addPhotos(ready)
  }
}

private struct WordsStep: View {
  @Bindable var model: EditorModel

  var body: some View {
    Field("Titre", text: $model.draft.title, hint: "\(model.draft.title.count) lettres sur 90", error: model.fields["title"], most: 90)
    Field(
      "Description", text: $model.draft.description, hint: "La lumière, le voisinage, l'état, l'eau et le courant. N'écrivez pas de numéro de téléphone ici.",
      error: model.fields["description"], lines: 7)
  }
}

private struct ReviewStep: View {
  var model: EditorModel

  var body: some View {
    if let listing = model.listing, let mine = listing.mine {
      if !mine.reviewNote.isEmpty { Banner("La relecture demande : \(mine.reviewNote)", tone: .banco, icon: .edit2) }
      if !mine.missing.isEmpty {
        Part("Il manque encore") {
          ForEach(mine.missing, id: \.self) { field in
            if let step = Step.allCases.first(where: { $0.fields.contains(field) }) {
              ActButton("\(Words.missing(field)) : \(step.title.lowercased())", act: .line) { model.go(step) }
            }
          }
        }
      }
      ListingCard(card: listing.card, heart: false).allowsHitTesting(false)
      if let total = listing.moveIn { Text("Pour entrer : \(Words.francs(total)).").style(.body, .soft) }
      Text(listing.description.isEmpty ? "\(Words.kind(listing.card.kind).name), sans description." : listing.description).style(.body)
      Text(
        listing.card.status == "pending"
          ? "Votre annonce est en relecture. Vous pouvez encore la corriger."
          : model.isOnline
            ? "Changer le prix ne demande pas de relecture. Le reste, si."
            : "La relecture prend en général moins d'une journée. Vous verrez la réponse dans Mes annonces."
      ).style(.small, .soft)
    }
  }
}
