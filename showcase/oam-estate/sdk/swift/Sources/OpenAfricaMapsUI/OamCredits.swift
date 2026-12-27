#if os(iOS)
  import OpenAfricaMaps
  import SwiftUI

  /// The credits of the map: the OpenAfricaMaps icon and "© OpenStreetMap". The
  /// text goes away after five seconds; the icon stays, and a tap opens the
  /// licences and every data source.
  ///
  /// `OamMap` shows it. Use it alone only where your own views would cover the
  /// one of the map: the licence of the data requires it.
  /// https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
  public struct OamCredits: View {
    private let client: OamClient
    private let dark: Bool
    private let compact: Bool
    private let offline: Bool
    @State private var asked = Shown.short
    @Environment(\.openURL) private var openURL

    /// - Parameters:
    ///   - compact: pass `true` after a gesture on the map: only the icon stays.
    ///   - offline: for a map without a network: a tap first shows the licence
    ///     here, since the page of the server may not open.
    public init(
      client: OamClient, dark: Bool = false, compact: Bool = false, offline: Bool = false
    ) {
      self.client = client
      self.dark = dark
      self.compact = compact
      self.offline = offline
    }

    /// The guideline of OpenStreetMap asks for five seconds, or a gesture.
    private enum Shown {
      case icon, short, licence

      var text: String {
        switch self {
        case .icon: ""
        case .short: "© OpenStreetMap"
        case .licence:
          "© OpenStreetMap contributors (ODbL 1.0)\nopenstreetmap.org/copyright\nOCHA COD-AB · OpenAfricaMaps"
        }
      }

      var seconds: UInt64 { self == .licence ? 10 : 5 }
    }

    private var shown: Shown { compact && asked == .short ? .icon : asked }

    public var body: some View {
      Button(action: tapped) {
        HStack(spacing: 5) {
          OamIcon(
            ink: ink,
            dot: dark
              ? Color(red: 0.79, green: 0.42, blue: 0.29)
              : Color(red: 0.77, green: 0.31, blue: 0.16)
          )
          .frame(width: 18, height: 18)
          if shown != .icon {
            Text(verbatim: shown.text)
              .font(.caption2)
              .foregroundColor(ink)
              .multilineTextAlignment(.leading)
              .padding(.trailing, 4)
          }
        }
        .padding(.horizontal, 6)
        .padding(.vertical, 4)
        .frame(minHeight: 30)
        .background(
          dark
            ? Color(red: 0.09, green: 0.07, blue: 0.06).opacity(0.86)
            : Color(red: 1, green: 0.99, blue: 0.97).opacity(0.9),
          in: RoundedRectangle(cornerRadius: 15)
        )
        // A finger is wider than the icon.
        .contentShape(Rectangle().inset(by: -8))
      }
      .buttonStyle(.plain)
      .accessibilityLabel(
        Text(verbatim: shown == .licence ? shown.text : "© OpenStreetMap · OpenAfricaMaps")
      )
      .accessibilityRemoveTraits(.isButton)
      .accessibilityAddTraits(.isLink)
      .task(id: shown) {
        guard shown != .icon else { return }
        do {
          try await Task.sleep(nanoseconds: shown.seconds * 1_000_000_000)
          asked = .icon
        } catch {
          // Something else is shown now.
        }
      }
    }

    private var ink: Color {
      dark
        ? Color(red: 0.93, green: 0.9, blue: 0.89) : Color(red: 0.14, green: 0.11, blue: 0.1)
    }

    private func tapped() {
      if offline && shown != .licence {
        asked = .licence
      } else {
        openURL(client.legalUrl())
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
