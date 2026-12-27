import EstateKit
import SwiftUI

/// La fiche d'un bien.
struct ListingView: View {
  var id: String
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @State private var listing: Listing?
  @State private var problem: String?
  @State private var gone = false

  var body: some View {
    Group {
      if let listing {
        Details(listing: listing)
      } else if let problem {
        VStack(spacing: 0) {
          Bar("Annonce", onBack: router.back)
          if gone {
            Notice(icon: .house2, title: "Cette annonce n'est plus là", text: "Le bien est peut-être déjà pris.", action: "Revenir", onAction: router.back)
          } else {
            Notice(icon: .wifi, title: "La fiche n'arrive pas", text: problem, action: "Réessayer") { Task { await load() } }
          }
          Spacer(minLength: 0)
        }
      } else {
        VStack(alignment: .leading, spacing: 16) {
          Bone().aspectRatio(4 / 3, contentMode: .fit)
            .overlay(alignment: .topLeading) { IconButton(.arrowLeft1, "Retour", back: .surface, action: router.back).padding(8) }
          Group {
            Bone(height: 40).frame(width: 180)
            Bone(height: 28)
            Bone(height: 120)
          }
          .padding(.horizontal, 20)
          Spacer(minLength: 0)
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Tint.ground)
    .task(id: estate.me?.id) { await load() }
  }

  private func load() async {
    problem = nil
    do { listing = try await estate.api.listing(id) } catch {
      gone = (error as? Refused)?.status == 404
      if listing == nil { problem = sentence(for: error) }
    }
  }
}

private struct Details: View {
  var listing: Listing
  @Environment(Router.self) private var router
  @State private var page = 0
  @State private var gallery = false
  @State private var writing = false
  @State private var reporting = false

  private var card: Card { listing.card }

  var body: some View {
    VStack(spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: 0) {
          photos
          VStack(alignment: .leading, spacing: 28) {
            head
            if listing.mine == nil { moveIn }
            Facts(listing: listing)
            if !listing.description.isEmpty { Part("Le bien") { Text(listing.description).style(.body).textSelection(.enabled) } }
            if let point = card.point { Spot(listing: listing, point: point) }
            Neighbourhood(id: card.id)
            publisher
            if listing.mine == nil {
              Banner("Ne payez rien avant d'avoir visité le bien et vu ses papiers, même pour « réserver ».", tone: .banco, icon: .shieldTick)
              ActButton("Signaler cette annonce", icon: .flag, act: .bare, wide: false) { reporting = true }
            }
          }
          .padding(.horizontal, 20).padding(.top, 18).padding(.bottom, 32)
        }
      }
      Rule()
      if listing.mine != nil {
        ActButton("Gérer mon annonce", icon: .edit2) { router.open(.editor(card.id)) }.padding(.horizontal, 16).padding(.vertical, 10)
      } else {
        Contact(listing: listing) { writing = true }
      }
    }
    .fullScreenCover(isPresented: $gallery) { Gallery(photos: listing.photos, page: $page) }
    .sheet(isPresented: $writing) { WriteView(listing: listing) }
    .sheet(isPresented: $reporting) { ReportView(listing: listing) }
  }

  private var photos: some View {
    let icon = Words.kind(card.kind).sax
    return Group {
      if listing.photos.isEmpty {
        Shot(path: nil, icon: icon)
      } else {
        TabView(selection: $page) {
          ForEach(Array(listing.photos.enumerated()), id: \.element.id) { index, photo in
            Button {
              gallery = true
            } label: {
              Shot(path: photo.url, icon: icon)
            }.buttonStyle(.plain)
              .accessibilityLabel("Photo \(index + 1) sur \(listing.photos.count) : \(card.title)")
              .accessibilityHint("Agrandir")
              .tag(index)
          }
        }
        .tabViewStyle(.page(indexDisplayMode: .never))
        .overlay(alignment: .bottomTrailing) { count.padding(12) }
      }
    }
    .aspectRatio(4 / 3, contentMode: .fit)
    .overlay(alignment: .top) {
      HStack(spacing: 8) {
        IconButton(.arrowLeft1, "Retour", back: .surface, action: router.back)
        Spacer()
        ShareLink(item: shared) {
          SaxIcon(.export1).foregroundStyle(Tint.ink).frame(width: 48, height: 48).background(Tint.surface, in: RoundedRectangle(cornerRadius: Corner.control))
        }
        .accessibilityLabel("Partager")
        if listing.mine == nil { Heart(card: card) }
      }
      .padding(8)
    }
  }

  private var count: some View {
    Text("\(page + 1) / \(listing.photos.count)").style(.smallStrong).padding(.horizontal, 9).padding(.vertical, 3)
      .background(Tint.surface, in: RoundedRectangle(cornerRadius: Corner.plate)).accessibilityHidden(true)
  }

  /// L'application n'a pas de site public, seulement un numéro de plaque à chercher.
  private var shared: String {
    "\(card.title), \(Words.price(card))\(card.locality.map { ", \($0)" } ?? ""). Annonce n° \(card.number) dans OAM-Estate."
  }

  private var head: some View {
    VStack(alignment: .leading, spacing: 12) {
      Flow {
        Plate(text: Words.price(card), big: true)
        Plate(text: "n° \(card.number)")
        if card.demo { Tag("Démo") }
      }
      if card.fell, let before = card.previousPrice { Text("Le prix a baissé : il était de \(Words.francs(before)).").style(.smallStrong, .banco) }
      VStack(alignment: .leading, spacing: 2) {
        Text(card.title).style(.screen).accessibilityAddTraits(.isHeader)
        Text(place).style(.body, .soft)
      }
      if let market = Words.market(listing) { Text(market).style(.small, .soft) }
      if let date = card.publishedAt { Text("En ligne depuis \(Words.since(date))").style(.small, .soft) }
    }
  }

  private var place: String {
    var parts = [Words.kind(card.kind).name]
    for part in [card.locality, card.area] { if let part, !parts.contains(part) { parts.append(part) } }
    return parts.joined(separator: ", ")
  }

  /// Tout ce qu'il faut réunir pour entrer. C'est la question que le loyer cache.
  @ViewBuilder private var moveIn: some View {
    if let total = listing.moveIn {
      Part("Pour entrer, il faut") {
        VStack(spacing: 10) {
          ForEach(Words.moveIn(listing), id: \.name) { part in
            HStack {
              Text(part.name).style(.body, .soft)
              Spacer(minLength: 12)
              Text(Words.francs(part.amount)).style(.body)
            }
          }
          Rule()
          HStack {
            Text("En tout").style(.strong)
            Spacer(minLength: 12)
            Text(Words.francs(total)).style(.title)
          }
        }
        .padding(16).boxed()
      }
    }
  }

  private var publisher: some View {
    let owner = listing.owner
    let agency = owner.kind == "agency"
    return Part("Qui publie") {
      HStack(spacing: 12) {
        SaxIcon(agency ? .briefcase : .user).foregroundStyle(Tint.olive).padding(12).boxed(.sunk, line: nil, corner: Corner.plate)
        VStack(alignment: .leading, spacing: 0) {
          Text(owner.name).style(.strong)
          Text("\(agency ? "Agence" : "Particulier"), inscrit depuis \(Words.since(owner.since)), \(Words.plural(owner.listings, "bien")) en ligne").style(.small, .soft)
        }
      }
    }
  }
}

private struct Facts: View {
  var listing: Listing

  private var facts: [(name: String, value: String)] {
    let card = listing.card
    let all: [(String, String?)] = [
      ("Surface", card.surface.map { "\(Words.digits($0)) m²" }),
      ("Pièces", card.rooms.map(String.init)),
      ("Chambres", card.bedrooms.map(String.init)),
      ("Salles d'eau", listing.bathrooms.map(String.init)),
      ("Étage", listing.floor.map { $0 == 0 ? "Rez-de-chaussée" : "\($0)" }),
      ("Meublé", card.furnished ? "Oui" : nil),
      ("Papiers", listing.papers.flatMap { key in Words.papers.first { $0.key == key }?.name }),
    ]
    return all.compactMap { name, value in value.map { (name, $0) } }
  }

  var body: some View {
    let features = Words.features.filter { listing.features.contains($0.key) }
    if !facts.isEmpty || !features.isEmpty {
      Part("En bref") {
        VStack(spacing: 0) {
          ForEach(facts, id: \.name) { fact in
            HStack {
              Text(fact.name).style(.body, .soft)
              Spacer(minLength: 12)
              Text(fact.value).style(.strong)
            }
            .padding(.vertical, 8)
            .accessibilityElement(children: .combine)
            Rule()
          }
        }
        if listing.card.deal == "sale" && listing.papers != "title_deed" {
          Text(
            listing.papers == "none"
              ? "Sans papier, la vente n'est pas protégée. Faites-vous accompagner par un notaire."
              : "Ce papier n'est pas un titre foncier. Vérifiez-le au bureau des domaines avant de payer."
          ).style(.small, .soft)
        }
        if !features.isEmpty {
          Flow(spacing: 16) {
            ForEach(features) { feature in
              HStack(spacing: 8) {
                SaxIcon(feature.sax, size: 20).foregroundStyle(Tint.olive)
                Text(feature.name).style(.body)
              }
            }
          }
          .padding(.top, 6)
        }
      }
    }
  }
}

// MARK: L'endroit

private struct Spot: View {
  var listing: Listing
  var point: EstateKit.Point
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @State private var handle = MapHandle()
  @State private var from: OwnPlace?
  @State private var mode = "motorcycle"
  @State private var trip: Trip?
  @State private var problem: String?

  private struct Ask: Hashable { var from: OwnPlace?, mode: String, round: Int }
  @State private var round = 0

  var body: some View {
    let card = listing.card
    let detail = [listing.landmark, listing.hint].filter { !$0.isEmpty }.joined(separator: ". ")
    Part("L'endroit", detail: detail.isEmpty ? nil : detail) {
      EstateMap(
        handle: handle, center: point, zoom: card.exact ? 15 : 14,
        marks: (card.exact ? [Mark(id: "home", point: point, strong: true)] : []) + (from.map { [Mark(id: "from", point: $0.point, label: $0.name)] } ?? []),
        shapes: card.exact ? [] : [circle(point)], line: trip?.line ?? []
      )
      .frame(height: 230)
      .boxed()
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Carte du bien, \(card.locality ?? "position indiquée")")
      Text(card.exact ? "Position exacte." : "Le bien est dans ce cercle. La personne qui publie donne l'adresse pour la visite.").style(.small, .soft)
      Text("Mon trajet").style(.strong).padding(.top, 6)
      if estate.places.isEmpty {
        Text("Enregistrez votre travail ou l'école : chaque fiche dira le temps de trajet.").style(.small, .soft)
        ActButton("Ajouter mes lieux", icon: .add, act: .line, wide: false) { router.open(.places) }
      } else {
        Flow { ForEach(estate.places) { place in Choice(place.name, from == place) { from = place } } }
        if let from { travel(from) }
      }
    }
    .task(id: Ask(from: from, mode: mode, round: round)) { await ask() }
  }

  @ViewBuilder private func travel(_ from: OwnPlace) -> some View {
    Flow {
      Choice("À moto", mode == "motorcycle") { mode = "motorcycle" }
      Choice("En voiture", mode == "driving") { mode = "driving" }
    }
    if let problem {
      Banner(problem, tone: .banco, action: "Réessayer") { round += 1 }
    } else if let trip {
      Text("\(trip.minutes) min depuis \(from.name), \(Words.meters(trip.meters)) par la route").style(.strong)
    } else {
      Bone(height: 28)
    }
    Text("Durée calculée sans les embouteillages.").style(.small, .soft)
  }

  private func ask() async {
    trip = nil
    problem = nil
    guard let from else { return }
    do {
      let found = try await estate.api.trip(listing.id, from: from.point, mode: mode)
      guard !Task.isCancelled else { return }
      trip = found
      handle.show(found.line)
    } catch {
      // Un autre lieu a été choisi pendant l'attente : sa réponse arrive.
      if !Task.isCancelled { problem = sentence(for: error) }
    }
  }
}

/// Écoles, marchés, soins : arrive après la fiche, et s'efface si la carte ne répond pas.
private struct Neighbourhood: View {
  var id: String
  @Environment(Estate.self) private var estate
  @State private var around: [Around]?
  @State private var failed = false

  var body: some View {
    Group {
      if !failed && around?.isEmpty != true {
        Part("À moins d'un kilomètre", detail: "Ce que la carte connaît. Il peut manquer des lieux.") {
          if let around {
            VStack(spacing: 0) {
              ForEach(around) { place in
                let named = Words.around(place.category)
                HStack(spacing: 12) {
                  SaxIcon(Sax(rawValue: named.icon) ?? .location, size: 22).foregroundStyle(Tint.olive)
                  VStack(alignment: .leading, spacing: 0) {
                    Text(named.name).style(.strong)
                    if let nearest = place.nearest, nearest.lowercased() != named.name.lowercased() { Text(nearest).style(.small, .soft) }
                  }
                  Spacer(minLength: 0)
                  if let meters = place.meters { Text("à \(Words.meters(meters))").style(.small) }
                }
                .padding(.vertical, 9)
                .accessibilityElement(children: .combine)
                Rule()
              }
            }
          } else {
            ForEach(0..<3, id: \.self) { _ in Bone(height: 40) }
          }
        }
      }
    }
    .task { do { around = try await estate.api.around(id) } catch { failed = !Task.isCancelled } }
  }
}

/// Les photos en grand, à pincer pour voir de près.
private struct Gallery: View {
  var photos: [Photo]
  @Binding var page: Int
  @Environment(\.dismiss) private var dismiss
  @State private var zoom: CGFloat = 1
  @State private var shift = CGSize.zero
  @GestureState private var pinch: CGFloat = 1
  @GestureState private var drag = CGSize.zero

  var body: some View {
    TabView(selection: $page) {
      ForEach(Array(photos.enumerated()), id: \.element.id) { index, photo in
        Shot(path: photo.url, whole: true)
          .scaleEffect(index == page ? min(max(zoom * pinch, 1), 4) : 1)
          .offset(index == page ? CGSize(width: shift.width + drag.width, height: shift.height + drag.height) : .zero)
          .gesture(
            MagnifyGesture().updating($pinch) { now, state, _ in state = now.magnification }.onEnded {
              zoom = min(max(zoom * $0.magnification, 1), 4); if zoom == 1 { shift = .zero }
            }
          )
          .simultaneousGesture(
            // À taille normale, le doigt tourne les pages.
            DragGesture().updating($drag) { now, state, _ in state = now.translation }
              .onEnded { shift = CGSize(width: shift.width + $0.translation.width, height: shift.height + $0.translation.height) },
            including: zoom > 1 ? .all : .subviews
          )
          .onTapGesture(count: 2) { withAnimation { if zoom > 1 { zoom = 1; shift = .zero } else { zoom = 2.5 } } }
          .accessibilityLabel("Photo \(index + 1) sur \(photos.count)")
          .tag(index)
      }
    }
    .tabViewStyle(.page(indexDisplayMode: .never))
    .background(Tint.ground)
    .overlay(alignment: .top) {
      HStack {
        IconButton(.arrowLeft1, "Retour", back: .surface) { dismiss() }
        Spacer()
        Text("\(page + 1) / \(photos.count)").style(.smallStrong).padding(.horizontal, 10).padding(.vertical, 5).background(
          Tint.surface, in: RoundedRectangle(cornerRadius: Corner.plate))
      }
      .padding(8)
    }
    .onChange(of: page) {
      zoom = 1; shift = .zero
    }
  }
}

// MARK: Joindre

private struct Contact: View {
  var listing: Listing
  var onWrite: () -> Void
  @Environment(Estate.self) private var estate
  @Environment(Notes.self) private var notes
  @Environment(Router.self) private var router
  @Environment(\.openURL) private var openURL
  @State private var phone: PhoneNumber?
  @State private var busy = false

  var body: some View {
    VStack(spacing: 10) {
      if let phone, phone.whatsapp {
        ActButton("Écrire sur WhatsApp", icon: .messages2, act: .line) { open("https://wa.me/\(phone.number.dropFirst())?text=\(greeting)") }
      }
      HStack(spacing: 10) {
        if listing.hasPhone { ActButton("Appeler", icon: .call, act: .line, busy: busy) { if estate.me == nil { router.signingIn = true } else { Task { await call() } } } }
        ActButton("Écrire", icon: .message) { if estate.me == nil { router.signingIn = true } else { onWrite() } }
      }
    }
    .padding(.horizontal, 16).padding(.vertical, 10)
    .background(Tint.ground)
  }

  private var greeting: String {
    "Bonjour, votre annonce n° \(listing.card.number) sur OAM-Estate m'intéresse.".addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
  }

  /// iOS demande toujours avant d'appeler : la personne décide.
  private func call() async {
    busy = true
    defer { busy = false }
    do {
      let found = if let phone { phone } else { try await estate.api.phone(listing.id) }
      phone = found
      open("tel:\(found.number)")
    } catch { notes.say(sentence(for: error)) }
  }

  private func open(_ address: String) {
    guard let url = URL(string: address) else { return }
    openURL(url) { accepted in if !accepted { notes.say("Aucune application ne peut faire cela sur ce téléphone.") } }
  }
}

/// Le premier message. Les suivants se lisent dans Messages.
private struct WriteView: View {
  var listing: Listing
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var text = "Bonjour, ce bien est-il encore disponible ? J'aimerais le visiter."
  @State private var problem: String?
  @State private var busy = false

  var body: some View {
    Leaf("Écrire à \(listing.owner.name)") {
      Text("À propos de l'annonce n° \(listing.card.number).").style(.small, .soft)
      Field("Votre message", text: $text, lines: 4, most: 2000)
      if let problem { Banner(problem, tone: .stop, icon: .warning2) }
      ActButton("Envoyer", icon: .send1, busy: busy) {
        Task {
          busy = true
          do {
            let exchange = try await estate.api.write(listing.id, text.trimmingCharacters(in: .whitespacesAndNewlines))
            dismiss()
            router.open(.exchange(exchange.conversation.id))
          } catch { problem = sentence(for: error) }
          busy = false
        }
      }
      .disabled(text.allSatisfy(\.isWhitespace))
    }
  }
}

private struct ReportView: View {
  var listing: Listing
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var reason: String?
  @State private var details = ""
  @State private var problem: String?
  @State private var busy = false
  @State private var sent = false

  var body: some View {
    Leaf(sent ? "Merci" : "Que se passe-t-il ?") {
      if sent {
        Text("Notre équipe va regarder cette annonce. La personne qui publie ne saura pas que cela vient de vous.").style(.body, .soft)
        ActButton("Fermer") { dismiss() }
      } else if estate.me == nil {
        Text("Un signalement se fait avec un compte, pour éviter les abus.").style(.body, .soft)
        ActButton("Me connecter", icon: .user) {
          dismiss()
          router.signingIn = true
        }
      } else {
        VStack(spacing: 8) { ForEach(Words.reasons) { choice in Choice(choice.name, reason == choice.key, wide: true) { reason = choice.key } } }
        Field("Précisions, si vous voulez", text: $details, lines: 2, most: 500)
        if let problem { Banner(problem, tone: .stop, icon: .warning2) }
        ActButton("Envoyer", busy: busy) {
          Task {
            busy = true
            do {
              try await estate.api.report(listing.id, reason: reason ?? "other", details: details.trimmingCharacters(in: .whitespacesAndNewlines))
              sent = true
            } catch { problem = sentence(for: error) }
            busy = false
          }
        }
        .disabled(reason == nil)
      }
    }
  }
}
