#if os(iOS)
  import OpenAfricaMaps
  import SwiftUI

  /// The credits of the map: the OpenAfricaMaps icon and an "i". A tap opens a
  /// window with the sources of the data: OpenStreetMap first, whose licence
  /// asks to be named. The window also works without a network.
  ///
  /// `OamMap` shows it. Use it alone only where your own views would cover the
  /// one of the map: the licence of the data requires it.
  public struct OamCredits: View {
    private let client: OamClient
    private let colors: CreditsColors
    private let words: CreditsWords
    @State private var open = false

    /// - Parameter lang: of the window: French, or else English. The one of the
    ///   phone by default.
    public init(client: OamClient, dark: Bool = false, lang: String? = nil) {
      self.client = client
      colors = CreditsColors(dark: dark)
      let language = (lang ?? Locale.current.identifier).split { $0 == "-" || $0 == "_" }.first
      words = language?.lowercased() == "fr" ? .french : .english
    }

    public var body: some View {
      Button {
        open = true
      } label: {
        HStack(spacing: 5) {
          OamIcon(ink: colors.ink, dot: colors.dot).frame(width: 18, height: 18)
          Image(systemName: "info.circle").font(.system(size: 15)).foregroundColor(colors.ink)
        }
        .padding(.horizontal, 7)
        .frame(height: 30)
        .background(colors.badge, in: RoundedRectangle(cornerRadius: 15))
        // A finger is wider than the icon.
        .contentShape(Rectangle().inset(by: -8))
      }
      .buttonStyle(.plain)
      .accessibilityLabel(
        Text(verbatim: "© OpenStreetMap · OpenAfricaMaps — \(words.title)")
      )
      .sheet(isPresented: $open) {
        CreditsWindow(legalUrl: client.legalUrl(), colors: colors, words: words) { open = false }
      }
    }
  }

  private struct CreditsWords {
    let title: String
    let places: String
    let borders: String
    let all: String
    let close: String

    static let french = CreditsWords(
      title: "Données et licences", places: "Rues et lieux", borders: "Limites administratives",
      all: "Toutes les licences", close: "Fermer")
    static let english = CreditsWords(
      title: "Data and licences", places: "Streets and places", borders: "Administrative borders",
      all: "All licences", close: "Close")
  }

  private struct CreditsColors {
    let badge: Color
    let surface: Color
    let ink: Color
    let muted: Color
    let dot: Color

    init(dark: Bool) {
      if dark {
        badge = Color(red: 0.09, green: 0.07, blue: 0.06).opacity(0.86)
        surface = Color(red: 0.14, green: 0.11, blue: 0.1)
        ink = Color(red: 0.93, green: 0.9, blue: 0.89)
        muted = Color(red: 0.78, green: 0.75, blue: 0.73)
        dot = Color(red: 0.79, green: 0.42, blue: 0.29)
      } else {
        badge = Color(red: 1, green: 0.99, blue: 0.97).opacity(0.9)
        surface = Color(red: 1, green: 0.99, blue: 0.97)
        ink = Color(red: 0.14, green: 0.11, blue: 0.1)
        muted = Color(red: 0.42, green: 0.38, blue: 0.35)
        dot = Color(red: 0.77, green: 0.31, blue: 0.16)
      }
    }
  }

  /// Where the data comes from.
  private struct CreditsWindow: View {
    let legalUrl: URL
    let colors: CreditsColors
    let words: CreditsWords
    let onClose: () -> Void

    var body: some View {
      ScrollView {
        VStack(alignment: .leading, spacing: 14) {
          HStack(spacing: 10) {
            OamIcon(ink: colors.ink, dot: colors.dot).frame(width: 28, height: 28)
            Text(verbatim: "OpenAfricaMaps").font(.headline)
              .accessibilityAddTraits(.isHeader)
          }
          Divider()
          source(
            words.places, "© OpenStreetMap contributors · ODbL 1.0",
            "https://www.openstreetmap.org/copyright")
          Divider()
          source(
            words.borders, "OCHA COD-AB · CC BY-IGO", "https://data.humdata.org/dashboards/cod")
          Divider()
          HStack(spacing: 12) {
            link(words.all, to: legalUrl)
            Spacer()
            Button(action: onClose) {
              Text(verbatim: words.close)
                .fontWeight(.semibold)
                .foregroundColor(colors.surface)
                .padding(.horizontal, 20)
                .frame(minHeight: 44)
                .background(colors.ink, in: Capsule())
            }
            .buttonStyle(.plain)
          }
        }
        .foregroundColor(colors.ink)
        .padding(24)
      }
      .background(colors.surface.ignoresSafeArea())
      .halfHeight()
    }

    private func source(_ about: String, _ name: String, _ url: String) -> some View {
      VStack(alignment: .leading, spacing: 6) {
        Text(verbatim: about).font(.footnote).foregroundColor(colors.muted)
        if let url = URL(string: url) { link(name, to: url) }
      }
    }

    private func link(_ text: String, to url: URL) -> some View {
      Link(destination: url) {
        Text(verbatim: text).underline().foregroundColor(colors.ink)
          .multilineTextAlignment(.leading)
      }
    }
  }

  extension View {
    /// The map stays in sight behind the window. iOS 15 shows it full height.
    @ViewBuilder fileprivate func halfHeight() -> some View {
      if #available(iOS 16, *) {
        presentationDetents([.medium, .large])
      } else {
        self
      }
    }
  }

  /// The OpenAfricaMaps icon: a frame, and a dot in its hole.
  private struct OamIcon: View {
    let ink: Color
    let dot: Color

    var body: some View {
      ZStack {
        Frame().fill(ink, style: FillStyle(eoFill: true))
        Dot().fill(dot)
      }
    }

    /// The drawing is 7.45 wide; brings it to the size of the view.
    private static func fitted(_ path: Path, in rect: CGRect) -> Path {
      let scale = rect.width / 7.45
      return path.applying(
        CGAffineTransform(scaleX: scale, y: scale).translatedBy(x: -0.3725, y: -0.2442))
    }

    private static func circle(_ radius: CGFloat) -> CGRect {
      CGRect(x: 4.5 - radius, y: 4.2 - radius, width: 2 * radius, height: 2 * radius)
    }

    private struct Frame: Shape {
      func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: 4.601, y: 0.894))
        path.addQuadCurve(to: CGPoint(x: 4.95, y: 0.962), control: CGPoint(x: 4.8, y: 0.8))
        path.addLine(to: CGPoint(x: 7.084, y: 3.275))
        path.addQuadCurve(to: CGPoint(x: 7.151, y: 3.564), control: CGPoint(x: 7.2, y: 3.4))
        path.addLine(to: CGPoint(x: 6.171, y: 6.86))
        path.addQuadCurve(to: CGPoint(x: 5.851, y: 7.072), control: CGPoint(x: 6.1, y: 7.1))
        path.addLine(to: CGPoint(x: 1.829, y: 6.625))
        path.addQuadCurve(to: CGPoint(x: 1.566, y: 6.372), control: CGPoint(x: 1.6, y: 6.6))
        path.addLine(to: CGPoint(x: 1.033, y: 2.82))
        path.addQuadCurve(to: CGPoint(x: 1.201, y: 2.505), control: CGPoint(x: 1, y: 2.6))
        path.closeSubpath()
        path.addEllipse(in: OamIcon.circle(1.45))
        return OamIcon.fitted(path, in: rect)
      }
    }

    private struct Dot: Shape {
      func path(in rect: CGRect) -> Path {
        OamIcon.fitted(Path(ellipseIn: OamIcon.circle(1.1)), in: rect)
      }
    }
  }
#endif
