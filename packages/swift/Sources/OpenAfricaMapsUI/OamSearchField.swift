#if os(iOS)
  import OpenAfricaMaps
  import SwiftUI

  /// A text field that suggests addresses and places while the user types. The
  /// suggestions appear under the field: put it over the map in a `ZStack`.
  ///
  /// ```swift
  /// OamSearchField("Où allez-vous ?", client: oam, near: position) { chosen in
  ///   destination = chosen.position
  /// }
  /// ```
  public struct OamSearchField: View {
    private let title: String
    private let suggester: OamSuggester
    private let onError: ((any Error) -> Void)?
    private let onSelected: (OamSuggestion) -> Void

    @State private var text = ""
    @State private var found: [OamSuggestion] = []
    /// Text written by a choice, which must not start another search.
    @State private var chosen: String?

    /// - Parameters:
    ///   - near: closer results first.
    ///   - fallback: answers when the API cannot be reached:
    ///     `OfflineArea.suggest`.
    ///   - onError: called when a search fails and there is no `fallback`.
    public init(
      _ title: String = "",
      client: OamClient,
      near: LatLng? = nil,
      country: String? = nil,
      lang: String? = nil,
      worldwide: Bool? = nil,
      limit: Int = 6,
      fallback: OamSuggester.Fallback? = nil,
      onError: ((any Error) -> Void)? = nil,
      onSelected: @escaping (OamSuggestion) -> Void
    ) {
      self.title = title
      self.onError = onError
      self.onSelected = onSelected
      var suggester = OamSuggester(client: client)
      suggester.near = near
      suggester.country = country
      suggester.lang = lang
      suggester.worldwide = worldwide
      suggester.limit = limit
      suggester.fallback = fallback
      self.suggester = suggester
    }

    public var body: some View {
      VStack(alignment: .leading, spacing: 0) {
        HStack {
          Image(systemName: "magnifyingglass")
            .foregroundColor(.secondary)
            .accessibilityHidden(true)
          TextField(title, text: $text)
            .submitLabel(.search)
            .disableAutocorrection(true)
        }
        .padding(12)
        ForEach(found.indices, id: \.self) { i in
          Divider()
          row(found[i])
        }
      }
      .background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: 12))
      // Starts again, and cancels the search under way, when the text changes.
      .task(id: text) { await search() }
    }

    private func row(_ suggestion: OamSuggestion) -> some View {
      Button {
        chosen = suggestion.label
        text = suggestion.label
        found = []
        onSelected(suggestion)
      } label: {
        VStack(alignment: .leading, spacing: 2) {
          Text(suggestion.name).foregroundColor(.primary)
          if let detail = suggestion.detail {
            Text(detail).font(.footnote).foregroundColor(.secondary).lineLimit(1)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
    }

    private func search() async {
      if text == chosen { return }
      chosen = nil
      do {
        let suggestions = try await suggester.suggestions(for: text)
        if !Task.isCancelled { found = suggestions }
      } catch {
        // The user went on typing: the next search is already on its way.
        if Task.isCancelled { return }
        found = []
        onError?(error)
      }
    }
  }
#endif
