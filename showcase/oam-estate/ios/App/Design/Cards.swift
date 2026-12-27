import EstateKit
import SwiftUI

/// Une photo du serveur. Tant qu'elle n'est pas là, on voit le type du bien.
struct Shot: View {
  var path: String?
  var icon = Sax.gallery
  var whole = false
  @Environment(Estate.self) private var estate

  var body: some View {
    Rectangle().fill(Tint.sunk)
      .overlay { SaxIcon(icon, size: 32).foregroundStyle(Tint.soft) }
      .overlay {
        if let url = path.flatMap(estate.api.photo) {
          AsyncImage(url: url, transaction: Transaction(animation: .easeOut(duration: 0.2))) { phase in
            if let image = phase.image { image.resizable().aspectRatio(contentMode: whole ? .fit : .fill) }
          }
        }
      }
      .clipped()
  }
}

extension Named { var sax: Sax { Sax(rawValue: icon) ?? .location } }

/// Le cœur. Il répond tout de suite, le serveur suit.
struct Heart: View {
  var card: Card
  var plain = false
  @Environment(Estate.self) private var estate
  @Environment(Notes.self) private var notes

  var body: some View {
    let kept = estate.isKept(card.id)
    IconButton(.heart, "Favori : \(card.title)", filled: kept, tint: kept ? .banco : .ink, back: plain ? nil : .surface) {
      Task { if let problem = await estate.toggle(card) { notes.say(problem) } }
    }
    .accessibilityValue(kept ? "Gardé" : "Pas gardé")
    .sensoryFeedback(.impact(weight: .light), trigger: kept)
  }
}

/// Une annonce dans une liste : la photo, la plaque du prix, puis ce qui compte.
struct ListingCard: View {
  var card: Card
  var heart = true
  var onOpen: @MainActor () -> Void = {}

  var body: some View {
    Button(action: onOpen) {
      VStack(alignment: .leading, spacing: 0) {
        Shot(path: card.photo, icon: Words.kind(card.kind).sax).aspectRatio(16 / 10, contentMode: .fit)
          .overlay(alignment: .topLeading) { if card.demo { Tag("Démo").padding(12) } }
        VStack(alignment: .leading, spacing: 8) {
          HStack(spacing: 8) {
            Plate(text: Words.price(card))
            if card.fell { Tag("Prix baissé", tone: .banco) }
          }
          VStack(alignment: .leading, spacing: 2) {
            Text(card.title).style(.head).lineLimit(2)
            Text(Words.facts(card)).style(.small, .soft).lineLimit(2)
          }
          .multilineTextAlignment(.leading)
        }
        .padding(14)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .boxed()
    }
    .buttonStyle(Press())
    // Hors du bouton : deux gestes, deux cibles pour VoiceOver.
    .overlay(alignment: .topTrailing) { if heart { Heart(card: card).padding(10) } }
  }
}

/// La même annonce en une ligne : sur la carte, dans un échange.
struct ListingLine: View {
  var card: Card

  var body: some View {
    HStack(spacing: 12) {
      Shot(path: card.photo, icon: Words.kind(card.kind).sax).frame(width: 84, height: 84).clipShape(RoundedRectangle(cornerRadius: Corner.control))
      VStack(alignment: .leading, spacing: 4) {
        Plate(text: Words.price(card))
        Text(card.title.isEmpty ? "\(Words.kind(card.kind).name), sans titre" : card.title).style(.strong).lineLimit(1)
        Text(Words.facts(card)).style(.small, .soft).lineLimit(1)
      }
      Spacer(minLength: 0)
    }
    .padding(10)
    .contentShape(Rectangle())
  }
}

struct CardBone: View {
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Bone().aspectRatio(16 / 10, contentMode: .fit)
      Bone(height: 28).frame(width: 150)
      Bone(height: 20)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Chargement")
  }
}

/// Louer ou acheter : deux moitiés d'une même plaque.
struct Deals: View {
  @Binding var deal: String
  var rent = "Louer"
  var sale = "Acheter"

  var body: some View {
    HStack(spacing: 3) {
      half("rent", rent)
      half("sale", sale)
    }
    .padding(3)
    .boxed(.sunk, line: nil, corner: Corner.control)
    .sensoryFeedback(.selection, trigger: deal)
  }

  private func half(_ key: String, _ name: String) -> some View {
    let on = deal == key
    return Button {
      deal = key
    } label: {
      Text(name).style(on ? .strong : .body, on ? .olive : .soft)
        .frame(maxWidth: .infinity, minHeight: 48)
        .boxed(on ? .surface : .sunk, line: on ? .line : nil, corner: 6)
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(on ? .isSelected : [])
  }
}
