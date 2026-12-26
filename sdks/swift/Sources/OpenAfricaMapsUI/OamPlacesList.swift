#if os(iOS)
  import OpenAfricaMaps
  import SwiftUI

  /// A list of places: name, category and address, distance, open or closed.
  public struct OamPlacesList: View {
    private let places: [Place]
    private let openLabel: String
    private let closedLabel: String
    private let onTap: ((Place) -> Void)?

    /// - Parameter openLabel: shown, like `closedLabel`, only when the opening
    ///   hours are known.
    public init(
      places: [Place], openLabel: String = "Open", closedLabel: String = "Closed",
      onTap: ((Place) -> Void)? = nil
    ) {
      self.places = places
      self.openLabel = openLabel
      self.closedLabel = closedLabel
      self.onTap = onTap
    }

    public var body: some View {
      List(places) { place in
        if let onTap {
          Button {
            onTap(place)
          } label: {
            row(place).contentShape(Rectangle())
          }
          .buttonStyle(.plain)
        } else {
          row(place)
        }
      }
      .listStyle(.plain)
    }

    private func row(_ place: Place) -> some View {
      let summary = place.summary(open: openLabel, closed: closedLabel)
      return HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text(place.name)
          if !summary.isEmpty {
            Text(summary).font(.footnote).foregroundColor(.secondary)
          }
        }
        Spacer()
        if let meters = place.distanceMeters {
          Text(formatDistance(meters)).font(.footnote).foregroundColor(.secondary)
        }
      }
      .accessibilityElement(children: .combine)
    }
  }
#endif
