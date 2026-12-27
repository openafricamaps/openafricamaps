import EstateKit
import SwiftUI

struct AccountView: View {
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @State private var editing = false
  @State private var leaving = false
  @State private var busy = false

  var body: some View {
    VStack(spacing: 0) {
      Bar("Compte")
      ScrollView {
        VStack(alignment: .leading, spacing: 28) {
          if let me = estate.me { known(me) } else { stranger }
          Button {
            router.open(.places)
          } label: {
            Entry(icon: .routing2, title: "Mes lieux", detail: "Le travail, l'école : chaque fiche dira le trajet")
          }.buttonStyle(Press()).boxed()
          Part("Apparence") {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible())], spacing: 8) {
              ForEach(Look.allCases, id: \.self) { look in Choice(look.name, estate.settings.look == look, icon: look.icon, wide: true) { estate.settings.look = look } }
            }
          }
          if estate.me != nil {
            VStack(spacing: 4) {
              ActButton("Me déconnecter", icon: .logout, act: .line, busy: busy) {
                Task {
                  busy = true
                  await estate.leave()
                  busy = false
                }
              }
              ActButton("Supprimer mon compte", act: .bare) { leaving = true }
            }
          }
          Text("OAM-Estate \(Setup.version), une démonstration d'OpenAfricaMaps. Cartes : © OpenStreetMap.").style(.small, .soft)
        }
        .padding(.horizontal, 20).padding(.top, 4).padding(.bottom, 32)
      }
    }
    .background(Tint.ground)
    .sheet(isPresented: $editing) { if let me = estate.me { ProfileView(me: me) } }
    .sheet(isPresented: $leaving) { LeaveView() }
  }

  private var stranger: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Vous visitez sans compte").style(.head)
      Text("Connectez-vous pour publier, écrire et retrouver vos favoris sur un autre téléphone.").style(.body, .soft)
      ActButton("Me connecter", icon: .user) { router.signingIn = true }.padding(.top, 10)
    }
    .padding(16).boxed()
  }

  @ViewBuilder private func known(_ me: Me) -> some View {
    HStack(spacing: 14) {
      SaxIcon(me.kind == "agency" ? .briefcase : .user).foregroundStyle(Tint.olive).padding(14).boxed(.oliveWash, line: nil, corner: Corner.plate)
      VStack(alignment: .leading, spacing: 0) {
        Text(me.name).style(.title).lineLimit(2)
        Text(Words.phone(me.phone)).style(.body, .soft)
      }
      Spacer(minLength: 0)
      if me.demo { Tag("Démo") }
    }
    VStack(spacing: 0) {
      Button {
        router.place = .mine
      } label: {
        Entry(icon: .house2, title: "Mes annonces", detail: "Publier, mettre en pause, conclure")
      }.buttonStyle(Press())
      Rule()
      Button {
        editing = true
      } label: {
        Entry(icon: .edit2, title: "Mon profil", detail: me.whatsapp ? "Joignable aussi sur WhatsApp" : "Nom, agence, WhatsApp")
      }.buttonStyle(Press())
    }
    .boxed()
  }
}

private struct Entry: View {
  var icon: Sax
  var title: String
  var detail: String

  var body: some View {
    HStack(spacing: 14) {
      SaxIcon(icon).foregroundStyle(Tint.olive)
      VStack(alignment: .leading, spacing: 0) {
        Text(title).style(.strong)
        Text(detail).style(.small, .soft)
      }
      .multilineTextAlignment(.leading)
      Spacer(minLength: 0)
      SaxIcon(.arrowRight3, size: 20).foregroundStyle(Tint.soft)
    }
    .padding(.horizontal, 16).padding(.vertical, 10).frame(minHeight: 64).contentShape(Rectangle())
  }
}

private struct ProfileView: View {
  @Environment(Estate.self) private var estate
  @Environment(\.dismiss) private var dismiss
  @State private var name: String
  @State private var kind: String
  @State private var whatsapp: Bool
  @State private var problem: String?
  @State private var busy = false

  init(me: Me) {
    _name = State(initialValue: me.name)
    _kind = State(initialValue: me.kind)
    _whatsapp = State(initialValue: me.whatsapp)
  }

  var body: some View {
    let clean = name.trimmingCharacters(in: .whitespaces)
    Leaf("Mon profil") {
      Field(kind == "agency" ? "Nom de l'agence" : "Votre nom", text: $name, most: 60).textInputAutocapitalization(.words)
      HStack(spacing: 8) {
        Choice("Particulier", kind == "person", wide: true) { kind = "person" }
        Choice("Agence", kind == "agency", wide: true) { kind = "agency" }
      }
      Check("Je réponds aussi sur WhatsApp", detail: "Avec le même numéro. Le bouton apparaît quand on demande votre téléphone.", isOn: $whatsapp)
      if let problem { Banner(problem, tone: .stop, icon: .warning2) }
      ActButton("Enregistrer", busy: busy) {
        Task {
          busy = true
          do {
            estate.update(try await estate.api.updateMe(name: clean, kind: kind, whatsapp: whatsapp))
            dismiss()
          } catch { problem = sentence(for: error) }
          busy = false
        }
      }
      .disabled(clean.count < 2)
    }
  }
}

private struct LeaveView: View {
  @Environment(Estate.self) private var estate
  @Environment(\.dismiss) private var dismiss
  @State private var problem: String?
  @State private var busy = false

  var body: some View {
    Leaf("Supprimer mon compte ?") {
      Text("Vos annonces, leurs photos, vos favoris et vos messages seront effacés. On ne peut pas revenir en arrière.").style(.body, .soft)
      if let problem { Banner(problem, tone: .stop, icon: .warning2) }
      ActButton("Tout supprimer", icon: .trash, act: .stop, busy: busy) {
        Task {
          busy = true
          do {
            try await estate.api.deleteMe()
            estate.forget()
            dismiss()
          } catch { problem = sentence(for: error) }
          busy = false
        }
      }
      ActButton("Garder mon compte", act: .line) { dismiss() }
    }
  }
}

/// Les lieux de la personne. Ils ne quittent le téléphone que le temps de calculer un trajet.
struct PlacesView: View {
  @Environment(Estate.self) private var estate
  @Environment(Router.self) private var router
  @State private var found: OwnPlace?
  @State private var name = ""

  var body: some View {
    VStack(spacing: 0) {
      Bar("Mes lieux", onBack: router.back)
      ScrollView {
        VStack(alignment: .leading, spacing: 24) {
          Text("Le travail, l'école des enfants, la famille : chaque fiche dira combien de minutes les séparent du bien. Ces lieux restent sur ce téléphone.").style(.body, .soft)
          if !estate.places.isEmpty { list }
          if estate.places.count >= 4 {
            Text("Quatre lieux au plus. Retirez-en un pour en ajouter un autre.").style(.body, .soft)
          } else {
            Part("Ajouter un lieu") {
              PlaceField(title: "Chercher un lieu") { place in
                found = place
                name = place.name
              }
              if let found { naming(found) }
            }
          }
        }
        .padding(.horizontal, 20).padding(.top, 4).padding(.bottom, 32)
      }
      .scrollDismissesKeyboard(.interactively)
    }
    .background(Tint.ground)
  }

  private var list: some View {
    VStack(spacing: 0) {
      ForEach(estate.places) { place in
        if place.id != estate.places.first?.id { Rule() }
        HStack(spacing: 12) {
          SaxIcon(.location).foregroundStyle(Tint.olive)
          VStack(alignment: .leading, spacing: 0) {
            Text(place.name).style(.strong)
            if !place.detail.isEmpty { Text(place.detail).style(.small, .soft) }
          }
          Spacer(minLength: 0)
          IconButton(.trash, "Retirer \(place.name)", tint: .soft) { estate.places.removeAll { $0.id == place.id } }
        }
        .padding(.leading, 16).padding(.trailing, 4).padding(.vertical, 6)
      }
    }
    .boxed()
  }

  @ViewBuilder private func naming(_ place: OwnPlace) -> some View {
    let clean = name.trimmingCharacters(in: .whitespaces)
    Flow { ForEach(["Travail", "École", "Famille"], id: \.self) { short in Choice(short, name == short) { name = short } } }
    Field("Votre nom pour ce lieu", text: $name, most: 30)
    ActButton("Garder « \(clean) »") {
      let detail = [place.name, place.detail].filter { !$0.isEmpty && $0 != clean }.joined(separator: ", ")
      estate.places = estate.places.filter { $0.name != clean } + [OwnPlace(name: clean, point: place.point, detail: detail)]
      found = nil
    }
    .disabled(clean.isEmpty)
  }
}

/// Un numéro, un code. Un nouveau numéro donne en plus un nom.
struct SignInView: View {
  @Environment(Estate.self) private var estate
  @Environment(\.dismiss) private var dismiss
  @State private var phone = ""
  @State private var code = ""
  @State private var name = ""
  @State private var kind = "person"
  @State private var sent: CodeSent?
  @State private var problem: String?
  @State private var fields: [String: String] = [:]
  @State private var busy = false
  @State private var wait = 0

  var body: some View {
    VStack(spacing: 0) {
      HStack {
        IconButton(.arrowLeft1, "Retour") { if sent == nil { dismiss() } else { sent = nil } }
        Spacer()
      }
      .padding(8)
      ScrollView {
        VStack(alignment: .leading, spacing: 18) {
          if let sent { ask(sent) } else { number }
          if let problem { Banner(problem, tone: .stop, icon: .warning2) }
        }
        .padding(.horizontal, 20)
      }
      .scrollDismissesKeyboard(.interactively)
      ActButton(sent == nil ? "Recevoir un code" : "Entrer", busy: busy) { if sent == nil { askCode() } else { enter() } }
        .disabled(!ready)
        .padding(.horizontal, 20).padding(.vertical, 12)
    }
    .background(Tint.ground)
    .task(id: wait) {
      guard wait > 0 else { return }
      try? await Task.sleep(for: .seconds(1))
      if !Task.isCancelled { wait -= 1 }
    }
  }

  private var ready: Bool {
    guard let sent else { return phone.filter(\.isNumber).count >= 8 }
    return code.count == 6 && (!sent.newcomer || name.trimmingCharacters(in: .whitespaces).count >= 2)
  }

  @ViewBuilder private var number: some View {
    Text("Votre numéro de téléphone").style(.screen).accessibilityAddTraits(.isHeader)
    Text("Il sert à vous connecter. Il n'apparaît sur vos annonces que si vous le voulez.").style(.body, .soft)
    Field("Téléphone", text: $phone, hint: "Au Mali, 8 chiffres suffisent.", error: fields["phone"], most: 20).keyboardType(.phonePad).textContentType(.telephoneNumber)
  }

  @ViewBuilder private func ask(_ sent: CodeSent) -> some View {
    Text(sent.newcomer ? "Bienvenue" : "Votre code").style(.screen).accessibilityAddTraits(.isHeader)
    Text("Un code à 6 chiffres pour le \(Words.phone(sent.phone)).").style(.body, .soft)
    // Sans envoi de SMS, le serveur de démonstration donne le code : on le dit, on ne fait pas semblant.
    if let shown = sent.screenCode {
      Banner("Démonstration : aucun SMS n'est envoyé. Votre code est \(shown).", tone: .olive, action: "Remplir le code") { code = shown }
    }
    Field("Code", text: $code, error: fields["code"], most: 6).keyboardType(.numberPad).textContentType(.oneTimeCode)
    if sent.newcomer {
      Field(kind == "agency" ? "Nom de l'agence" : "Votre nom", text: $name, error: fields["name"], most: 60).textInputAutocapitalization(.words)
      VStack(spacing: 8) {
        Choice("Je suis un particulier", kind == "person", icon: .user, wide: true) { kind = "person" }
        Choice("Je suis une agence", kind == "agency", icon: .briefcase, wide: true) { kind = "agency" }
      }
    }
    ActButton(wait > 0 ? "Nouveau code dans \(wait) s" : "Demander un nouveau code", act: .bare, wide: false, action: askCode).disabled(wait > 0)
  }

  private func askCode() {
    act {
      sent = try await estate.api.askCode(phone)
      code = ""
      wait = 60
    }
  }

  private func enter() {
    guard let sent else { return }
    act {
      await estate.enter(
        try await estate.api.signIn(
          phone: sent.phone, code: code, name: sent.newcomer ? name.trimmingCharacters(in: .whitespaces) : nil, kind: sent.newcomer ? kind : nil))
      dismiss()
    }
  }

  private func act(_ work: @escaping () async throws -> Void) {
    guard !busy else { return }
    busy = true
    fields = [:]
    problem = nil
    Task {
      do { try await work() } catch {
        fields = (error as? Refused)?.fields ?? [:]
        if fields.isEmpty { problem = sentence(for: error) }
      }
      busy = false
    }
  }
}
