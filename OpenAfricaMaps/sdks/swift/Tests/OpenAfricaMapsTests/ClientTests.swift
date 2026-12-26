import Foundation
import Testing

@testable import OpenAfricaMaps

#if canImport(FoundationNetworking)
  import FoundationNetworking
#endif

struct ClientTests {
  private let busy = #"{"error":{"code":"RATE_LIMITED","message":"Slow down","requestId":"req_1"}}"#

  @Test(arguments: [
    "https://maps.test", "https://maps.test/", "https://maps.test/v1", "https://maps.test/v1//",
  ])
  func acceptsTheAddressWithOrWithoutV1(_ address: String) {
    #expect(
      FakeServer([]).client(baseUrl: address).baseUrl.absoluteString == "https://maps.test/v1")
  }

  @Test func keepsTheFolderAndThePortOfTheAddress() {
    let client = FakeServer([]).client(baseUrl: "http://localhost:3005/maps/?x=1#top")
    #expect(client.baseUrl.absoluteString == "http://localhost:3005/maps/v1")
    #expect(client.legalUrl().absoluteString == "http://localhost:3005/legal")
  }

  @Test func escapesEverythingThatIsNotALetterOrADigit() async throws {
    let server = FakeServer([.data("[]")])
    let client = server.client()
    _ = try await client.geocode(q: "Ségou + a&b=c?/#%", at: LatLng(-1.5, 0.000001))
    #expect(
      server.requests[0].url?.absoluteString
        == "https://maps.test/v1/places/geocode?q=S%C3%A9gou%20%2B%20a%26b%3Dc%3F%2F%23%25&at=-1.5%2C0.000001"
    )
    _ = try? await client.place("../../admin?x")
    #expect(
      server.requests[1].url?.absoluteString
        == "https://maps.test/v1/places/..%2F..%2Fadmin%3Fx")
  }

  @Test func leavesOutWhatIsNotSet() async throws {
    let server = FakeServer([.data("[]")])
    _ = try await server.client(apiKey: "  ").places(q: "", openNow: false)
    #expect(server.requests[0].url?.query == "openNow=false")
    #expect(server.requests[0].value(forHTTPHeaderField: "Authorization") == nil)
  }

  @Test func readsTheEnvelope() async throws {
    let server = FakeServer([
      .json(
        """
        {"data":[],"requestId":"req_9",
         "meta":{"count":2,"nextCursor":"abc","counts":{"places":1,"addresses":2},"later":{"x":1},
           "modeFallback":{"requested":"motorcycle","used":"driving","message":"No motorcycle here."}},
         "attribution":[{"source":"OpenStreetMap","license":"ODbL","url":"https://osm.org"}],
         "new":true}
        """)
    ])
    let answer = try await server.client().categories()
    #expect(answer.requestId == "req_9")
    #expect(answer.meta.count == 2)
    #expect(answer.meta.nextCursor == "abc")
    #expect(answer.meta.counts?.addresses == 2)
    #expect(answer.meta.modeFallback?.requested == .motorcycle)
    #expect(answer.meta.modeFallback?.used == .driving)
    #expect(answer.meta.json["later"]["x"].int == 1)
    #expect(answer.attribution.first?.source == "OpenStreetMap")
  }

  @Test(arguments: [429, 503])
  func triesAgainWhenTheServiceIsBusy(_ status: Int) async throws {
    let server = FakeServer([
      .json(busy, status: status, headers: ["Retry-After": "3"]),
      .json(busy, status: status, headers: ["Retry-After": "120"]),
      .data("[]"),
    ])
    #expect(try await server.client().countries().data.isEmpty)
    #expect(server.requests.count == 3)
    #expect(server.pauses == [3, 10], "at most 10 seconds")
  }

  @Test func waitsABitLongerEachTimeWithoutRetryAfter() async throws {
    let server = FakeServer([.json(busy, status: 429)])
    await #expect(throws: OamApiError.self) { try await server.client(maxRetries: 3).countries() }
    #expect(server.pauses == [0.2, 0.4, 0.8])
  }

  @Test func givesTheErrorOfTheAPIAfterTwoRetries() async throws {
    let server = FakeServer([
      .json(
        """
        {"error":{"code":"RATE_LIMITED","message":"Slow down","field":"q","requestId":"req_1",
          "docs":"https://maps.test/docs"}}
        """, status: 429)
    ])
    let error = try #require(
      await #expect(throws: OamApiError.self) { try await server.client().countries() })
    #expect(error.code == "RATE_LIMITED")
    #expect(error.message == "Slow down")
    #expect(error.status == 429)
    #expect(error.field == "q")
    #expect(error.requestId == "req_1")
    #expect(error.docs == "https://maps.test/docs")
    #expect(error.localizedDescription.contains("Slow down"))
    #expect(server.requests.count == 3)
  }

  @Test(arguments: [400, 401, 404, 500, 502])
  func doesNotTryAgainForOtherErrors(_ status: Int) async throws {
    let server = FakeServer([.json("<html>Bad gateway</html>", status: status)])
    let error = try #require(
      await #expect(throws: OamApiError.self) { try await server.client().countries() })
    #expect(error.code == "HTTP_\(status)")
    #expect(error.status == status)
    #expect(server.requests.count == 1)
  }

  @Test func recognizesAWiFiLoginPage() async throws {
    let server = FakeServer([.json("<html>Wi-Fi login</html>")])
    let error = try #require(
      await #expect(throws: OamApiError.self) { try await server.client().countries() })
    #expect(error.code == "INVALID_RESPONSE")
  }

  @Test func saysWhichFieldCouldNotBeRead() async throws {
    let server = FakeServer([.data(#"[{"id":"1","slug":"a"}]"#)])
    let error = try #require(
      await #expect(throws: OamApiError.self) { try await server.client().categories() })
    #expect(error.message.contains("data.0.name"))
  }

  @Test func passesOnNetworkErrors() async throws {
    let server = FakeServer([FakeAnswer(error: URLError(.notConnectedToInternet))])
    let error = try #require(
      await #expect(throws: URLError.self) { try await server.client().countries() })
    #expect(error.code == .notConnectedToInternet)
    #expect(server.requests.count == 1)
  }

  @Test func stopsAfterTheTimeout() async throws {
    let client = OamClient(
      baseUrl: URL(string: "https://maps.test")!, timeout: 0.05, transport: SilentTransport())
    let error = try #require(await #expect(throws: URLError.self) { try await client.countries() })
    #expect(error.code == .timedOut)
  }

  @Test func stopsWhenTheTaskIsCancelled() async throws {
    let client = OamClient(
      baseUrl: URL(string: "https://maps.test")!, transport: SilentTransport())
    let task = Task { try await client.countries() }
    task.cancel()
    await #expect(throws: CancellationError.self) { try await task.value }
  }
}
