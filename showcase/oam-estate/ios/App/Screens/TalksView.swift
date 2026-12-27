import EstateKit
import SwiftUI

struct MessagesView: View {
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @Environment(\.scenePhase) private var phase
  @State private var talks: [Conversation]?
  @State private var problem: String?

  var body: some View {
    VStack(spacing: 0) {
      Bar("Messages")
      ScrollView {
        LazyVStack(spacing: 0) {
          if estate.me == nil {
            Notice(icon: .messages2, title: "Vos échanges seront ici", text: "Connectez-vous pour écrire aux propriétaires et organiser une visite.", action: "Me connecter") {
              router.signingIn = true
            }
          } else if let talks {
            if let problem { Banner(problem, tone: .banco, icon: .wifi).padding(16) }
            if talks.isEmpty {
              Notice(icon: .messages2, title: "Aucun échange", text: "Écrivez depuis une annonce : la réponse arrivera ici.", action: "Chercher un bien") {
                router.place = .explore
              }
            }
            ForEach(talks) { talk in
              Button {
                router.open(.exchange(talk.id))
              } label: {
                TalkLine(talk: talk)
              }.buttonStyle(Press())
              Rule().padding(.leading, 92)
            }
          } else if let problem {
            Notice(icon: .wifi, title: "Les messages n'arrivent pas", text: problem, action: "Réessayer") { Task { await load() } }
          } else {
            ForEach(0..<4, id: \.self) { _ in Bone(height: 84).padding(.horizontal, 16).padding(.bottom, 12) }
          }
        }
      }
      .refreshable { await load() }
    }
    .background(Tint.ground)
    .onChange(of: estate.me?.id) { talks = nil }
    .task(id: "\(estate.me?.id ?? "")\(phase == .active)") {
      while estate.me != nil && phase == .active && !Task.isCancelled {
        await load()
        try? await Task.sleep(for: .seconds(20))
      }
    }
  }

  private func load() async {
    do {
      talks = try await estate.api.conversations()
      problem = nil
    } catch { if !Task.isCancelled { problem = sentence(for: error) } }
    await estate.countUnread()
  }
}

private struct TalkLine: View {
  var talk: Conversation

  var body: some View {
    let fresh = talk.unread > 0
    HStack(spacing: 12) {
      Shot(path: talk.listing.photo, icon: Words.kind(talk.listing.kind).sax).frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: Corner.control))
      VStack(alignment: .leading, spacing: 2) {
        HStack {
          Text(talk.with).style(.strong).lineLimit(1)
          Spacer(minLength: 8)
          if let last = talk.last { Text(Words.when(last.createdAt)).style(.small, .soft) }
        }
        Text("n° \(talk.listing.number), \(talk.listing.title)").style(.small, .soft).lineLimit(1)
        HStack {
          Text(talk.last.map { Words.summary($0) } ?? "").style(fresh ? .smallStrong : .small).lineLimit(1)
          Spacer(minLength: 8)
          if fresh {
            Text("\(talk.unread)").style(.smallStrong, .oliveInk).padding(.horizontal, 8).padding(.vertical, 2).background(Tint.olive, in: Capsule()).accessibilityLabel(
              "\(talk.unread) non lus")
          }
        }
      }
    }
    .padding(.horizontal, 16).padding(.vertical, 12)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}

// MARK: Un échange

struct ExchangeView: View {
  var id: String
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @Environment(\.scenePhase) private var phase
  @State private var exchange: Exchange?
  @State private var text = ""
  @State private var problem: String?
  @State private var busy = false
  @State private var planning = false
  @State private var menu = false
  @State private var sent = 0

  var body: some View {
    VStack(spacing: 0) {
      Bar(exchange?.conversation.with ?? "Échange", onBack: router.back) {
        if exchange != nil { IconButton(.more, "Options de l'échange") { menu = true } }
      }
      if let exchange {
        Button {
          router.open(.listing(exchange.conversation.listing.id))
        } label: {
          ListingLine(card: exchange.conversation.listing)
        }.buttonStyle(Press())
        Rule()
        messages(exchange)
        if let problem { Banner(problem, tone: .banco, icon: .wifi).padding(.horizontal, 16).padding(.vertical, 4) }
        Rule()
        foot(exchange.conversation)
      } else if let problem {
        Notice(icon: .wifi, title: "L'échange n'arrive pas", text: problem, action: "Réessayer") { Task { await load() } }
        Spacer(minLength: 0)
      } else {
        VStack(spacing: 14) { ForEach(0..<4, id: \.self) { _ in Bone(height: 56) } }.padding(16)
        Spacer(minLength: 0)
      }
    }
    .background(Tint.ground)
    .sensoryFeedback(.success, trigger: sent)
    // On relit souvent quand l'écran est ouvert, jamais en arrière-plan.
    .task(id: phase) {
      while phase == .active && !Task.isCancelled {
        await load()
        try? await Task.sleep(for: .seconds(5))
      }
    }
    .sheet(isPresented: $planning) { VisitView { at in act { try await estate.api.askVisit(id, at: at) } } }
    .sheet(isPresented: $menu) { if let talk = exchange?.conversation { options(talk) } }
  }

  private func messages(_ exchange: Exchange) -> some View {
    ScrollViewReader { reader in
      ScrollView {
        LazyVStack(spacing: 8) {
          ForEach(exchange.messages) { message in
            Bubble(message: message, busy: busy) { yes in act { try await estate.api.answerVisit(message.id, accepted: yes) } }
              .frame(maxWidth: .infinity, alignment: message.mine ? .trailing : .leading)
              .id(message.id)
          }
        }
        .padding(16)
      }
      .defaultScrollAnchor(.bottom)
      .onChange(of: exchange.messages.last?.id) { _, last in if let last { withAnimation { reader.scrollTo(last, anchor: .bottom) } } }
    }
  }

  @ViewBuilder private func foot(_ talk: Conversation) -> some View {
    if let blocked = talk.blocked {
      Banner(
        blocked == "me" ? "Vous avez bloqué cette personne. Elle ne peut plus vous écrire." : "Cette personne ne reçoit plus vos messages.", icon: .slash,
        action: blocked == "me" ? "Débloquer" : nil
      ) { act { try await estate.api.block(id, false) } }
      .padding(16)
    } else {
      VStack(spacing: 10) {
        if text.isEmpty {
          ScrollView(.horizontal) {
            HStack(spacing: 8) {
              Choice("Proposer une visite", false, icon: .calendar1) { planning = true }
              ForEach(talk.owner ? Self.owner : Self.seeker, id: \.self) { quick in Choice(quick, false) { text = quick } }
            }
            .padding(.horizontal, 16)
          }
          .scrollIndicators(.hidden)
        }
        HStack(alignment: .bottom, spacing: 8) {
          Field("Votre message", text: $text, lines: 1, most: 2000)
          IconButton(.send1, "Envoyer", filled: true, tint: .oliveInk, back: .olive) {
            let said = text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !said.isEmpty else { return }
            act(then: { text = "" }) { try await estate.api.reply(id, said) }
          }
          .padding(.bottom, 2)
        }
        .padding(.horizontal, 16)
      }
      .padding(.vertical, 10)
    }
  }

  private static let seeker = ["Le bien est-il encore disponible ?", "Le prix est-il négociable ?", "Quels papiers avez-vous ?"]
  private static let owner = ["Oui, il est disponible.", "Quand voulez-vous visiter ?", "Désolé, il est déjà pris."]

  private func options(_ talk: Conversation) -> some View {
    Leaf(talk.with) {
      Text("Bloquer met fin à l'échange : aucun de vous deux ne pourra plus écrire à l'autre ici.").style(.body, .soft)
      let mine = talk.blocked == "me"
      ActButton(mine ? "Débloquer" : "Bloquer cette personne", icon: mine ? nil : .slash, act: mine ? .line : .stop) {
        menu = false
        act { try await estate.api.block(id, !mine) }
      }
      ActButton("Revenir", act: .line) { menu = false }
    }
  }

  private func load() async {
    do {
      exchange = try await estate.api.exchange(id)
      problem = nil
    } catch { if !Task.isCancelled { problem = sentence(for: error) } }
    await estate.countUnread()
  }

  private func act(then: @escaping () -> Void = {}, _ ask: @escaping () async throws -> Exchange) {
    guard !busy else { return }
    busy = true
    Task {
      do {
        exchange = try await ask()
        problem = nil
        sent += 1
        then()
      } catch { problem = sentence(for: error) }
      busy = false
    }
  }
}

private struct Bubble: View {
  var message: Message
  var busy: Bool
  var onAnswer: (Bool) -> Void

  var body: some View {
    if let visit = message.visitAt {
      VStack(alignment: .leading, spacing: 10) {
        HStack(alignment: .top, spacing: 10) {
          SaxIcon(.calendar1, filled: true).foregroundStyle(Tint.olive)
          VStack(alignment: .leading, spacing: 0) {
            Text(message.mine ? "Vous proposez une visite" : "Visite proposée").style(.small, .soft)
            Text(Words.visit(visit)).style(.strong)
          }
        }
        if message.visitAnswer == "accepted" {
          Text("Acceptée").style(.smallStrong, .olive)
        } else if message.visitAnswer == "declined" {
          Text("Refusée").style(.smallStrong, .stop)
        } else if visit < Date() {
          Text("Sans réponse, l'heure est passée.").style(.small, .soft)
        } else if message.mine {
          Text("En attente de réponse.").style(.small, .soft)
        } else {
          HStack(spacing: 8) {
            ActButton("Refuser", act: .line, wide: false) { onAnswer(false) }
            ActButton("Accepter", wide: false) { onAnswer(true) }
          }
          .disabled(busy)
        }
      }
      .padding(14).frame(maxWidth: 320, alignment: .leading).boxed()
    } else {
      Text(message.text).style(.body).textSelection(.enabled)
        .padding(.horizontal, 13).padding(.vertical, 9)
        .background(
          message.mine ? Tint.oliveWash : Tint.sunk,
          in: UnevenRoundedRectangle(topLeadingRadius: 12, bottomLeadingRadius: message.mine ? 12 : 3, bottomTrailingRadius: message.mine ? 3 : 12, topTrailingRadius: 12)
        )
        .frame(maxWidth: 300, alignment: message.mine ? .trailing : .leading)
    }
  }
}

/// Un jour et une heure, sans calendrier à déplier : les visites se font dans la semaine.
private struct VisitView: View {
  var onVisit: (Date) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var day = 1
  @State private var hour: Int? = 10

  private func at(_ day: Int) -> Date {
    let calendar = Calendar.current
    let start = calendar.date(byAdding: .day, value: day, to: calendar.startOfDay(for: Date())) ?? Date()
    return calendar.date(bySettingHour: hour ?? 7, minute: 0, second: 0, of: start) ?? start
  }

  private func name(_ day: Int) -> String {
    switch day {
    case 0: return "Aujourd'hui"
    case 1: return "Demain"
    default:
      let words = Words.visit(at(day)).split(separator: " ")
      return "\(words[0].capitalized) \(words[1])"
    }
  }

  var body: some View {
    let chosen = at(day)
    let late = chosen < Date().addingTimeInterval(15 * 60)
    Leaf("Proposer une visite") {
      Flow { ForEach(0..<8, id: \.self) { choice in Choice(name(choice), day == choice) { day = choice } } }
      Counter("Heure", value: $hour, range: 7...19) { "\($0) h" }
      ActButton(late ? "Cette heure est passée" : "Proposer \(Words.visit(chosen))") {
        dismiss()
        onVisit(chosen)
      }
      .disabled(late || hour == nil)
      Text("Visitez de jour, et accompagné si vous le pouvez.").style(.small, .soft)
    }
  }
}
