/// The API refused a request, or answered something unreadable.
class OamApiException implements Exception {
  const OamApiException(
    this.code,
    this.message, {
    required this.status,
    this.field,
    this.requestId,
    this.docs,
  });

  /// Stable code such as `INVALID_API_KEY`; `HTTP_<status>` when the answer has
  /// none.
  final String code;
  final String message;
  final int status;

  /// Parameter at fault, when there is one.
  final String? field;

  /// Quote it when reporting a problem to the operator of the API.
  final String? requestId;

  /// Page describing this error code.
  final String? docs;

  @override
  String toString() => 'OamApiException($code, HTTP $status): $message';
}
