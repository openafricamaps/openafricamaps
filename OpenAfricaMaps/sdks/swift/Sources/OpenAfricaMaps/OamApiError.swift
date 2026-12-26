import Foundation

/// The API refused a request, or answered something unreadable.
///
/// Without a network, the errors are those of Foundation: `URLError`.
public struct OamApiError: Error, LocalizedError, Hashable, Sendable {
  /// Stable code such as `INVALID_API_KEY`; `HTTP_<status>` when the answer has
  /// none, `INVALID_RESPONSE` when it does not look like OpenAfricaMaps.
  public let code: String
  public let message: String
  public let status: Int
  /// Parameter at fault, when there is one.
  public let field: String?
  /// Quote it when reporting a problem to the operator of the API.
  public let requestId: String?
  /// Page describing this error code.
  public let docs: String?

  public init(
    code: String,
    message: String,
    status: Int,
    field: String? = nil,
    requestId: String? = nil,
    docs: String? = nil
  ) {
    self.code = code
    self.message = message
    self.status = status
    self.field = field
    self.requestId = requestId
    self.docs = docs
  }

  public var errorDescription: String? { message }
}
