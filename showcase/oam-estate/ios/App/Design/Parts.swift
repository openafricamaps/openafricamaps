import EstateKit
import SwiftUI

/// La plaque émaillée, avec son filet : un prix, un numéro.
struct Plate: View {
  var text: String
  var big = false

  var body: some View {
    Text(text)
      .style(big ? .title : .smallStrong, .plateInk)
      .padding(.horizontal, big ? 14 : 9)
      .padding(.vertical, big ? 7 : 3)
      .overlay { RoundedRectangle(cornerRadius: 3).strokeBorder(Tint.plateLine, lineWidth: 1) }
      .padding(3)
      .background(Tint.plate)
      .clipShape(RoundedRectangle(cornerRadius: Corner.plate))
  }
}

enum Tone {
  case plain, olive, banco, stop

  var ink: Tint {
    switch self {
    case .plain: .soft
    case .olive: .olive
    case .banco: .banco
    case .stop: .stop
    }
  }
  var back: Tint {
    switch self {
    case .plain: .sunk
    case .olive: .oliveWash
    case .banco: .bancoWash
    case .stop: .stopWash
    }
  }
}

struct Tag: View {
  var text: String
  var tone = Tone.plain

  init(_ text: String, tone: Tone = .plain) {
    self.text = text
    self.tone = tone
  }

  var body: some View {
    Text(text).style(.smallStrong, tone == .plain ? .ink : tone.ink).lineLimit(1)
      .padding(.horizontal, 8).padding(.vertical, 3)
      .boxed(tone.back, line: nil, corner: Corner.plate)
  }
}

enum Act { case main, line, bare, stop }

struct ActButton: View {
  var title: String
  var icon: Sax?
  var act: Act
  var busy: Bool
  var wide: Bool
  var action: @MainActor () -> Void
  @Environment(\.isEnabled) private var isEnabled

  init(_ title: String, icon: Sax? = nil, act: Act = .main, busy: Bool = false, wide: Bool = true, action: @escaping @MainActor () -> Void) {
    self.title = title
    self.icon = icon
    self.act = act
    self.busy = busy
    self.wide = wide
    self.action = action
  }

  private var ink: Tint {
    guard isEnabled else { return .soft }
    return switch act {
    case .main: .oliveInk
    case .stop: .stopInk
    case .line: .ink
    case .bare: .olive
    }
  }

  var body: some View {
    Button {
      if !busy { action() }
    } label: {
      HStack(spacing: 10) {
        if busy { Dots(tint: ink) } else if let icon { SaxIcon(icon, size: 22).foregroundStyle(ink) }
        Text(title).style(.strong, ink).multilineTextAlignment(.center)
      }
      .padding(.horizontal, act == .bare ? 8 : 16)
      .padding(.vertical, 8)
      .frame(maxWidth: wide ? .infinity : nil, minHeight: 52)
      .background { back }
      .contentShape(Rectangle())
    }
    .buttonStyle(Press())
    .accessibilityHint(busy ? "En cours" : "")
  }

  @ViewBuilder private var back: some View {
    let shape = RoundedRectangle(cornerRadius: Corner.control)
    switch act {
    case .main: shape.fill(isEnabled ? Tint.olive : Tint.sunk)
    case .stop: shape.fill(isEnabled ? Tint.stop : Tint.sunk)
    case .line: shape.fill(Tint.surface).overlay { shape.strokeBorder(Tint.field, lineWidth: 1) }
    case .bare: Color.clear
    }
  }
}

/// La réponse au doigt : un léger recul, sans ombre.
struct Press: ButtonStyle {
  @Environment(\.accessibilityReduceMotion) private var still

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed && !still ? 0.98 : 1)
      .opacity(configuration.isPressed ? 0.85 : 1)
      .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
  }
}

/// Trois points qui respirent : le réseau travaille.
struct Dots: View {
  var tint: Tint

  var body: some View {
    TimelineView(.animation(minimumInterval: 0.1)) { time in
      let beat = time.date.timeIntervalSinceReferenceDate * 2.2
      HStack(spacing: 4) {
        ForEach(0..<3, id: \.self) { index in
          Circle().fill(tint).frame(width: 6, height: 6).opacity(0.35 + 0.65 * abs(sin(beat - Double(index) * 0.5)))
        }
      }
    }
    .accessibilityHidden(true)
  }
}

struct IconButton: View {
  var icon: Sax
  var label: String
  var filled = false
  var tint: Tint = .ink
  var back: Tint?
  var line = false
  var action: @MainActor () -> Void

  init(_ icon: Sax, _ label: String, filled: Bool = false, tint: Tint = .ink, back: Tint? = nil, line: Bool = false, action: @escaping @MainActor () -> Void) {
    self.icon = icon
    self.label = label
    self.filled = filled
    self.tint = tint
    self.back = back
    self.line = line
    self.action = action
  }

  var body: some View {
    Button(action: action) {
      SaxIcon(icon, filled: filled).foregroundStyle(tint)
        .frame(width: 48, height: 48)
        .background { if let back { RoundedRectangle(cornerRadius: Corner.control).fill(back) } }
        .overlay { if line { RoundedRectangle(cornerRadius: Corner.control).strokeBorder(Tint.line, lineWidth: 1) } }
        .contentShape(Rectangle())
    }
    .buttonStyle(Press())
    .accessibilityLabel(label)
  }
}

/// Un choix parmi d'autres : un seul (`single`) ou plusieurs.
struct Choice: View {
  var title: String
  var selected: Bool
  var icon: Sax?
  var wide: Bool
  var action: @MainActor () -> Void

  init(_ title: String, _ selected: Bool, icon: Sax? = nil, wide: Bool = false, action: @escaping @MainActor () -> Void) {
    self.title = title
    self.selected = selected
    self.icon = icon
    self.wide = wide
    self.action = action
  }

  var body: some View {
    Button(action: action) {
      HStack(spacing: 8) {
        if let icon { SaxIcon(icon, size: 20, filled: selected) }
        Text(title).font(selected ? Style.strong.font : Style.body.font)
      }
      .foregroundStyle(selected ? Tint.olive : Tint.ink)
      .padding(.horizontal, 14).padding(.vertical, 6)
      .frame(maxWidth: wide ? .infinity : nil, minHeight: 48)
      .boxed(selected ? .oliveWash : .surface, line: selected ? .olive : .line, corner: Corner.control)
    }
    .buttonStyle(Press())
    .sensoryFeedback(.selection, trigger: selected)
    .accessibilityAddTraits(selected ? .isSelected : [])
  }
}

/// Une case à cocher sur toute la largeur.
struct Check: View {
  var title: String
  var detail: String?
  @Binding var isOn: Bool

  init(_ title: String, detail: String? = nil, isOn: Binding<Bool>) {
    self.title = title
    self.detail = detail
    _isOn = isOn
  }

  var body: some View {
    Button {
      isOn.toggle()
    } label: {
      HStack(spacing: 16) {
        VStack(alignment: .leading, spacing: 2) {
          Text(title).style(.strong)
          if let detail { Text(detail).style(.small, .soft) }
        }
        .multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        if isOn {
          SaxIcon(.tickSquare, size: 32, filled: true).foregroundStyle(Tint.olive)
        } else {
          RoundedRectangle(cornerRadius: Corner.control).strokeBorder(Tint.field, lineWidth: 1.5).frame(width: 27, height: 27).frame(width: 32, height: 32)
        }
      }
      .padding(.vertical, 8).frame(minHeight: 56).contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .sensoryFeedback(.selection, trigger: isOn)
    .accessibilityRepresentation { Toggle(isOn: $isOn) { Text([title, detail].compactMap { $0 }.joined(separator: ". ")) } }
  }
}

/// Un champ : son nom au-dessus, son aide ou son erreur dessous.
struct Field: View {
  var title: String
  @Binding var text: String
  var hint: String?
  var error: String?
  var unit: String?
  var lines = 1
  var most = 4000
  @FocusState private var focused: Bool

  init(_ title: String, text: Binding<String>, hint: String? = nil, error: String? = nil, unit: String? = nil, lines: Int = 1, most: Int = 4000) {
    self.title = title
    _text = text
    self.hint = hint
    self.error = error
    self.unit = unit
    self.lines = lines
    self.most = most
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(title).style(.smallStrong, .soft).accessibilityHidden(true)
      HStack(spacing: 8) {
        TextField("", text: $text, axis: lines > 1 ? .vertical : .horizontal)
          .lineLimit(lines > 1 ? lines...(lines + 6) : 1...1)
          .font(Style.body.font).foregroundStyle(Tint.ink)
          .focused($focused)
          .accessibilityLabel(title)
          .accessibilityHint(error ?? hint ?? "")
          .onChange(of: text) { if text.count > most { text = String(text.prefix(most)) } }
        if let unit { Text(unit).style(.body, .soft).accessibilityHidden(true) }
      }
      .padding(.horizontal, 14).padding(.vertical, 12).frame(minHeight: 52)
      .boxed(.surface, line: error != nil ? .stop : focused ? .olive : .field, corner: Corner.control)
      .onTapGesture { focused = true }
      if let error { Text(error).style(.small, .stop) } else if let hint { Text(hint).style(.small, .soft) }
    }
  }
}

/// Un nombre, écrit avec ses espaces : « 1 250 000 ».
struct NumberField: View {
  var title: String
  @Binding var value: Int?
  var unit: String?
  var error: String?
  var most = 11

  init(_ title: String, value: Binding<Int?>, unit: String? = nil, error: String? = nil, most: Int = 11) {
    self.title = title
    _value = value
    self.unit = unit
    self.error = error
    self.most = most
  }

  var body: some View {
    let text = Binding(
      get: { value.map(Words.digits) ?? "" },
      set: { typed in value = Int(typed.filter { $0.isASCII && $0.isNumber }.prefix(most)) })
    Field(title, text: text, error: error, unit: unit).keyboardType(.numberPad)
  }
}

/// Un petit nombre, au doigt : pièces, mois.
struct Counter: View {
  var title: String
  @Binding var value: Int?
  var range: ClosedRange<Int>
  var error: String?
  var text: (Int) -> String

  init(_ title: String, value: Binding<Int?>, range: ClosedRange<Int> = 0...30, error: String? = nil, text: @escaping (Int) -> String = { "\($0)" }) {
    self.title = title
    _value = value
    self.range = range
    self.error = error
    self.text = text
  }

  private func add() { value = min(range.upperBound, value.map { $0 + 1 } ?? range.lowerBound) }
  /// Sous le minimum, on revient à « Non dit ».
  private func remove() { value = value.flatMap { $0 > range.lowerBound ? $0 - 1 : nil } }

  var body: some View {
    HStack(spacing: 8) {
      VStack(alignment: .leading, spacing: 2) {
        Text(title).style(.body)
        if let error { Text(error).style(.small, .stop) }
      }
      Spacer(minLength: 0)
      IconButton(.minus, "Moins", back: .surface, line: true, action: remove).disabled(value == nil)
      Text(value.map(text) ?? "Non dit").style(.strong, value == nil ? .soft : .ink).frame(minWidth: 76)
      IconButton(.add, "Plus", back: .surface, line: true, action: add).disabled(value == range.upperBound)
    }
    .frame(minHeight: 56)
    .sensoryFeedback(.selection, trigger: value)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(title)
    .accessibilityValue(value.map(text) ?? "Non dit")
    .accessibilityAdjustableAction { direction in
      switch direction {
      case .increment: add()
      case .decrement: remove()
      @unknown default: break
      }
    }
  }
}

/// La place d'un contenu qui arrive.
struct Bone: View {
  var height: CGFloat?
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var dim = false

  var body: some View {
    RoundedRectangle(cornerRadius: Corner.control).fill(Tint.sunk).frame(height: height).frame(maxWidth: .infinity)
      .opacity(dim ? 0.5 : 1)
      .onAppear {
        guard !still else { return }
        withAnimation(.easeInOut(duration: 0.8).repeatForever(autoreverses: true)) { dim = true }
      }
      .accessibilityLabel("Chargement")
  }
}

/// Un écran vide ou en panne dit pourquoi, et propose la suite.
struct Notice: View {
  var icon: Sax
  var title: String
  var text: String
  var action: String?
  var onAction: @MainActor () -> Void = {}

  var body: some View {
    VStack(spacing: 6) {
      SaxIcon(icon, size: 40).foregroundStyle(Tint.soft).padding(.bottom, 8)
      Text(title).style(.head)
      Text(text).style(.body, .soft)
      if let action { ActButton(action, act: .line, wide: false, action: onAction).padding(.top, 14) }
    }
    .multilineTextAlignment(.center)
    .padding(.horizontal, 32).padding(.vertical, 40)
    .frame(maxWidth: .infinity)
  }
}

struct Banner: View {
  var text: String
  var tone = Tone.plain
  var icon = Sax.infoCircle
  var action: String?
  var onAction: @MainActor () -> Void = {}

  init(_ text: String, tone: Tone = .plain, icon: Sax = .infoCircle, action: String? = nil, onAction: @escaping @MainActor () -> Void = {}) {
    self.text = text
    self.tone = tone
    self.icon = icon
    self.action = action
    self.onAction = onAction
  }

  var body: some View {
    HStack(alignment: .top, spacing: 10) {
      SaxIcon(icon, size: 22, filled: true).foregroundStyle(tone.ink)
      VStack(alignment: .leading, spacing: 0) {
        Text(text).style(.body)
        if let action {
          Button(action: onAction) { Text(action).style(.strong, tone.ink).frame(minHeight: 48) }.buttonStyle(Press())
        }
      }
      Spacer(minLength: 0)
    }
    .padding(12)
    .boxed(tone.back, line: nil, corner: Corner.control)
  }
}

/// La barre du haut : le même retour partout.
struct Bar<Actions: View>: View {
  var title: String
  var onBack: (@MainActor () -> Void)?
  var actions: Actions

  init(_ title: String, onBack: (@MainActor () -> Void)? = nil, @ViewBuilder actions: () -> Actions) {
    self.title = title
    self.onBack = onBack
    self.actions = actions()
  }

  var body: some View {
    HStack(spacing: 4) {
      if let onBack { IconButton(.arrowLeft1, "Retour", action: onBack) }
      Text(title).style(.title).lineLimit(2).accessibilityAddTraits(.isHeader)
      Spacer(minLength: 0)
      actions
    }
    .padding(.leading, onBack == nil ? 20 : 4).padding(.trailing, 8)
    .frame(minHeight: 60)
    .background(Tint.ground)
  }
}

extension Bar where Actions == EmptyView {
  init(_ title: String, onBack: (@MainActor () -> Void)? = nil) { self.init(title, onBack: onBack) { EmptyView() } }
}

/// Un titre, parfois un mot d'explication, puis ce dont il parle.
struct Part<Content: View>: View {
  var title: String
  var detail: String?
  var content: Content

  init(_ title: String, detail: String? = nil, @ViewBuilder content: () -> Content) {
    self.title = title
    self.detail = detail
    self.content = content()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      VStack(alignment: .leading, spacing: 2) {
        Text(title).style(.head).accessibilityAddTraits(.isHeader)
        if let detail { Text(detail).style(.small, .soft) }
      }
      content
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct Rule: View {
  var body: some View { Rectangle().fill(Tint.line).frame(height: 1) }
}

/// Des choix de largeurs différentes, qui passent à la ligne.
struct Flow: Layout {
  var spacing: CGFloat = 8

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let places = arrange(subviews, width: proposal.width ?? .infinity)
    return CGSize(width: proposal.width ?? places.width, height: places.height)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let places = arrange(subviews, width: bounds.width)
    for (index, frame) in places.frames.enumerated() {
      subviews[index].place(at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY), proposal: ProposedViewSize(frame.size))
    }
  }

  private func arrange(_ subviews: Subviews, width: CGFloat) -> (frames: [CGRect], width: CGFloat, height: CGFloat) {
    var frames: [CGRect] = []
    var x: CGFloat = 0
    var y: CGFloat = 0
    var row: CGFloat = 0
    var widest: CGFloat = 0
    for view in subviews {
      var size = view.sizeThatFits(.unspecified)
      if size.width > width { size = view.sizeThatFits(ProposedViewSize(width: width, height: nil)) }
      if x > 0 && x + size.width > width {
        x = 0
        y += row + spacing
        row = 0
      }
      frames.append(CGRect(origin: CGPoint(x: x, y: y), size: size))
      x += size.width + spacing
      row = max(row, size.height)
      widest = max(widest, x - spacing)
    }
    return (frames, widest, y + row)
  }
}

/// Un feuillet qui monte du bas, pour une seule chose à faire.
struct Leaf<Content: View>: View {
  var title: String
  var content: Content

  init(_ title: String, @ViewBuilder content: () -> Content) {
    self.title = title
    self.content = content()
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 14) {
        Text(title).style(.title).accessibilityAddTraits(.isHeader)
        content
      }
      .padding(20).padding(.top, 8)
    }
    .scrollDismissesKeyboard(.interactively)
    .background(Tint.ground)
    .presentationDetents([.medium, .large])
    .presentationDragIndicator(.visible)
  }
}
